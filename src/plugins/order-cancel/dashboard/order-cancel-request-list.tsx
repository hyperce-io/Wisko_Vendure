import { DashboardRouteDefinition, DetailPageButton, ListPage } from '@vendure/dashboard';

import { OrderCancelRequestStatusBadge } from './order-cancel-request-status-badge';
import { getOrderCancelRequestListQuery } from './order-cancel-request.graphql';

export const orderCancelRequestList: DashboardRouteDefinition = {
  path: '/order-cancel-requests',
  navMenuItem: {
    sectionId: 'sales',
    id: 'order-cancel-requests',
    url: '/order-cancel-requests',
    title: 'Cancel requests',
    requiresPermission: 'ReadOrder',
  },
  loader: () => ({ breadcrumb: 'Cancel requests' }),
  component: route => (
    <ListPage
      pageId="order-cancel-request-list"
      title="Cancel requests"
      listQuery={getOrderCancelRequestListQuery}
      route={route}
      onSearchTermChange={searchTerm => ({
        reason: { contains: searchTerm },
      })}
      defaultSort={[{ id: 'createdAt', desc: true }]}
      defaultVisibility={{
        order: true,
        reason: true,
        status: true,
        createdAt: true,
      }}
      customizeColumns={{
        order: {
          header: 'Order',
          cell: ({ row }) => {
            const { code, customer } = row.original.order;
            return (
              <div>
                <DetailPageButton id={row.original.id} label={code} />
                {customer ? (
                  <div className="text-sm text-muted-foreground">
                    {customer.firstName} {customer.lastName}
                  </div>
                ) : null}
              </div>
            );
          },
        },
        status: {
          header: 'Status',
          cell: ({ row }) => <OrderCancelRequestStatusBadge status={row.original.status} />,
        },
      }}
    />
  ),
};
