import { Injectable } from '@nestjs/common';
import { Logger } from '@vendure/core';
import { createSign, randomUUID } from 'crypto';
import { readFile } from 'fs/promises';

import { loggerCtx } from './constants';
import { GatewayPayment, GatewayRefund, ServiceKey } from './types';

const REQUEST_TIMEOUT_MS = 15_000;
const REFUND_REASON_MAX_LENGTH = 500;
const ASSERTION_LIFETIME_SECONDS = 300;
const TOKEN_RENEW_MARGIN_SECONDS = 60;

export interface NewGatewayPayment {
    storeId: string;
    paymentMethodCode: string;
    orderCode: string;
    amount: number;
    currency: string;
    returnUrl: string;
    customer: { name: string; email: string; phone: string | null } | null;
}

export interface NewGatewayRefund {
    refundId: string;
    paymentId: string;
    amount: number;
    reason: string | null;
    requestedBy: string | null;
}

export class PaymentServerError extends Error {
    constructor(
        message: string,
        readonly code: string | null,
        readonly reason: string | null,
    ) {
        super(message);
    }
}

/** Calls the Wisko payment server as the wisko-vendure-payments service user. */
@Injectable()
export class PaymentServerClient {
    private accessToken: { value: string; renewAt: number } | null = null;

    createPayment(input: NewGatewayPayment): Promise<GatewayPayment> {
        return this.call<GatewayPayment>('POST', '/payments', {
            source: 'vendure',
            store_id: input.storeId,
            payment_method_code: input.paymentMethodCode,
            order_ref: input.orderCode,
            amount: input.amount,
            currency: input.currency,
            description: `Order ${input.orderCode}`,
            return_url: input.returnUrl,
            ...(input.customer
                ? {
                      requested_by: input.customer.email,
                      customer_name: input.customer.name,
                      customer_email: input.customer.email,
                      ...(input.customer.phone ? { customer_phone: input.customer.phone } : {}),
                  }
                : {}),
        });
    }

    cancelOpenPayments(
        storeId: string,
        orderCode: string,
    ): Promise<{ cancelled_payment_ids: string[]; paid_payment_ids: string[] }> {
        return this.call('POST', '/payments/cancel-open', { store_id: storeId, order_ref: orderCode });
    }

    isConfigured(): boolean {
        return Boolean(
            process.env.PAYMENT_SERVER_URL && (process.env.PAYMENTS_KEY_BASE64 || process.env.PAYMENTS_KEY_FILE),
        );
    }

    voidPayment(paymentId: string): Promise<GatewayPayment> {
        return this.call<GatewayPayment>('POST', `/payments/${encodeURIComponent(paymentId)}/void`, {});
    }

    /** The same Vendure refund always sends the same key, so asking twice never refunds twice. */
    createRefund(input: NewGatewayRefund): Promise<GatewayRefund> {
        return this.call<GatewayRefund>(
            'POST',
            `/payments/${encodeURIComponent(input.paymentId)}/refunds`,
            {
                amount: input.amount,
                caller_ref: input.refundId,
                ...(input.reason ? { reason: input.reason.slice(0, REFUND_REASON_MAX_LENGTH) } : {}),
                ...(input.requestedBy ? { requested_by: input.requestedBy } : {}),
            },
            `vendure-refund-${input.paymentId}-${input.refundId}`,
        );
    }

    getPayment(paymentId: string): Promise<GatewayPayment> {
        return this.call<GatewayPayment>('GET', `/payments/${encodeURIComponent(paymentId)}`);
    }

    listRefunds(paymentId: string): Promise<GatewayRefund[]> {
        return this.call<GatewayRefund[]>('GET', `/payments/${encodeURIComponent(paymentId)}/refunds`);
    }

    private async call<T>(
        method: 'GET' | 'POST',
        path: string,
        body?: object,
        idempotencyKey: string = randomUUID(),
    ): Promise<T> {
        const response = await fetch(`${this.setting('PAYMENT_SERVER_URL').replace(/\/$/, '')}${path}`, {
            method,
            headers: {
                Authorization: `Bearer ${await this.token()}`,
                Accept: 'application/json',
                ...(body ? { 'Content-Type': 'application/json', 'Idempotency-Key': idempotencyKey } : {}),
            },
            body: body ? JSON.stringify(body) : undefined,
            signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
        });
        if (response.status === 401) this.accessToken = null;
        const payload: unknown = await response.json().catch(() => null);
        if (!response.ok) {
            const error = errorOf(payload);
            throw new PaymentServerError(
                `Payment server ${method} ${path}: ${error ? JSON.stringify(error) : `answered ${response.status}`}`,
                error?.code ?? null,
                error?.message ?? null,
            );
        }
        return payload as T;
    }

    /** ZITADEL's JWT profile grant with the service key, kept until shortly before it expires. */
    private async token(): Promise<string> {
        if (this.accessToken && Date.now() < this.accessToken.renewAt) return this.accessToken.value;
        const issuer = this.setting('ZITADEL_ISSUER').replace(/\/$/, '');
        const serviceKey = await this.serviceKey();
        const response = await fetch(`${issuer}/oauth/v2/token`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
            body: new URLSearchParams({
                grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
                scope: `openid urn:zitadel:iam:org:project:id:${this.setting('PAYMENT_SERVER_PROJECT_ID')}:aud`,
                assertion: signedAssertion(serviceKey, issuer),
            }),
            signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
        });
        const payload: unknown = await response.json().catch(() => null);
        if (!response.ok || typeof payload !== 'object' || payload === null || !('access_token' in payload)) {
            Logger.error(`ZITADEL refused the payments service key (${response.status})`, loggerCtx);
            throw new Error('Could not sign in to the payment server');
        }
        const expiresInSeconds = 'expires_in' in payload ? Number(payload.expires_in) : 0;
        this.accessToken = {
            value: String(payload.access_token),
            renewAt: Date.now() + Math.max(expiresInSeconds - TOKEN_RENEW_MARGIN_SECONDS, 1) * 1000,
        };
        return this.accessToken.value;
    }

    private async serviceKey(): Promise<ServiceKey> {
        const encodedKey = process.env.PAYMENTS_KEY_BASE64;
        const keyJson = encodedKey
            ? Buffer.from(encodedKey, 'base64').toString('utf8')
            : await readFile(this.setting('PAYMENTS_KEY_FILE'), 'utf8');
        try {
            return JSON.parse(keyJson) as ServiceKey;
        } catch {
            throw new Error(`${encodedKey ? 'PAYMENTS_KEY_BASE64' : 'PAYMENTS_KEY_FILE'} does not hold a valid service key`);
        }
    }

    private setting(name: 'PAYMENT_SERVER_URL' | 'PAYMENT_SERVER_PROJECT_ID' | 'PAYMENTS_KEY_FILE' | 'ZITADEL_ISSUER'): string {
        const value = process.env[name];
        if (!value) throw new Error(`${name} is not set: online gateway payments are off`);
        return value;
    }
}

function errorOf(payload: unknown): { code?: string; message?: string } | null {
    return typeof payload === 'object' && payload !== null && 'error' in payload && typeof payload.error === 'object'
        ? payload.error
        : null;
}

function base64url(text: string): string {
    return Buffer.from(text).toString('base64url');
}

function signedAssertion(serviceKey: ServiceKey, issuer: string): string {
    const now = Math.floor(Date.now() / 1000);
    const header = base64url(JSON.stringify({ alg: 'RS256', kid: serviceKey.keyId }));
    const claims = base64url(
        JSON.stringify({ iss: serviceKey.userId, sub: serviceKey.userId, aud: issuer, iat: now, exp: now + ASSERTION_LIFETIME_SECONDS }),
    );
    const signature = createSign('RSA-SHA256').update(`${header}.${claims}`).sign(serviceKey.key, 'base64url');
    return `${header}.${claims}.${signature}`;
}
