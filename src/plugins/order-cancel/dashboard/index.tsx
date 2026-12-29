import { api, defineDashboardExtension } from '@vendure/dashboard';

import { CancelOrderButton } from './cancel-order-button';
import { orderCancelRequestDetail } from './order-cancel-request-detail';
import { orderCancelRequestList } from './order-cancel-request-list';
import { cancelRequestViewerPermissionsQuery, waitingOrderCancelRequestCountQuery } from './order-cancel-request.graphql';

// `null` == cannot read orders, or the check failed. Either way the alert stays hidden.
type WaitingRequestCount = number | null;

export default defineDashboardExtension({
  alerts: [
    {
      id: 'waiting-order-cancel-request-alert',
      check: async (): Promise<WaitingRequestCount> => {
        try {
          const viewer = await api.query(cancelRequestViewerPermissionsQuery);
          const canReadOrders = (viewer.me?.channels ?? []).some(channel =>
            channel.permissions.includes('ReadOrder'),
          );
          if (!canReadOrders) {
            return null;
          }
          const waiting = await api.query(waitingOrderCancelRequestCountQuery, {
            options: { take: 1, filter: { status: { eq: 'REQUESTED' } } },
          });
          return waiting.orderCancelRequests.totalItems;
        } catch {
          return null;
        }
      },
      recheckInterval: 300_000, // 5 min
      shouldShow: (count: WaitingRequestCount) => typeof count === 'number' && count > 0,
      title: (count: WaitingRequestCount) => `${count} order cancel request${count === 1 ? '' : 's'} waiting`,
      description: () => 'Accept or reject them before the orders ship.',
      severity: () => 'warning',
      actions: [
        {
          label: 'View requests',
          onClick: () => window.location.assign('/dashboard/order-cancel-requests'),
        },
      ],
    },
  ],
  actionBarItems: [
    {
      id: 'cancel-order-button',
      pageId: 'order-detail',
      requiresPermission: ['UpdateOrder'],
      component: ({ context }) => <CancelOrderButton order={context.entity} />,
    },
  ],
  routes: [orderCancelRequestList, orderCancelRequestDetail],
});
