import { Injector, LanguageCode, PaymentMethodHandler } from "@vendure/core";

import { GatewayRefundService } from "../../refund/services/gateway-refund.service";

export const WISKO_GATEWAY_PAYMENT_HANDLER_CODE =
  "wisko-gateway-payment-handler";

let gatewayRefundService: GatewayRefundService;

export const wiskoGatewayPaymentHandler = new PaymentMethodHandler({
  code: WISKO_GATEWAY_PAYMENT_HANDLER_CODE,
  description: [
    {
      languageCode: LanguageCode.en,
      value: "Wisko online gateway (payment server)",
    },
  ],
  args: {
    provider: {
      type: "string",
      required: true,
      label: [{ languageCode: LanguageCode.en, value: "Gateway provider" }],
      description: [
        {
          languageCode: LanguageCode.en,
          value: "Set by ERP sync, e.g. razorpay.",
        },
      ],
    },
  },

  init(injector: Injector) {
    gatewayRefundService = injector.get(GatewayRefundService);
  },

  createPayment: (ctx, order, amount) => ({
    amount,
    state: "Declined" as const,
    errorMessage: "Cannot Pay Sorry !",
  }),
  settlePayment: () => ({ success: true }),
  cancelPayment: async () => {
    return { success: false };
  },
  createRefund: (ctx, input, amount, order, payment) =>
    gatewayRefundService.start(payment),
});
