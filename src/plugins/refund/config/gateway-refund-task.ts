import { ScheduledTask } from '@vendure/core';

import { GatewayRefundService } from '../services/gateway-refund.service';

export const gatewayRefundTask = new ScheduledTask({
    id: 'wisko-gateway-refund-recheck',
    description: 'Check online refunds still waiting for an answer from the payment server',
    schedule: cron => cron.every(5).minutes(),
    async execute({ injector }) {
        const checkedCount = await injector.get(GatewayRefundService).recheckPending();
        return { checkedCount };
    },
});
