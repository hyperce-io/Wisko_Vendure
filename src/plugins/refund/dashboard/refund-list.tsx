import {
  AnyRoute,
  DashboardRouteDefinition,
  DetailPageButton,
  ListPage,
  Money,
  Tabs,
  TabsList,
  TabsTrigger,
} from '@vendure/dashboard';
import { useState } from 'react';

import { RefundButton } from './refund-button';
import { RefundStatusBadge } from './refund-status-badge';
import { getRefundablePaymentListQuery } from './refund.graphql';

const STATUS_TABS = [
  { id: 'to-refund', label: 'To refund', statuses: ['WAITING', 'FAILED'] },
  { id: 'in-progress', label: 'In progress', statuses: ['IN_PROGRESS'] },
  { id: 'refunded', label: 'Refunded', statuses: ['REFUNDED'] },
  { id: 'all', label: 'All', statuses: [] },
];

export const refundList: DashboardRouteDefinition = {
  path: '/refunds',
  navMenuItem: {
    sectionId: 'sales',
    id: 'refunds',
    url: '/refunds',
    title: 'Refunds',
    requiresPermission: 'ReadOrder',
  },
  loader: () => ({ breadcrumb: 'Refunds' }),
  component: route => <RefundListPage route={route as AnyRoute} />,
};

function RefundListPage({ route }: { route: AnyRoute }) {
  const navigate = route.useNavigate();
  const search = route.useSearch();
  const [activeTab, setActiveTab] = useState(STATUS_TABS[0]);

  const showTab = (tabId: string) => {
    setActiveTab(STATUS_TABS.find(({ id }) => id === tabId) ?? STATUS_TABS[0]);
    void navigate({ search: { ...search, page: 1 } });
  };

  return (
    <ListPage
      pageId="refund-list"
      title="Refunds"
      listQuery={getRefundablePaymentListQuery}
      route={route}
      transformVariables={variables => ({ ...variables, statuses: activeTab.statuses })}
      transformQueryKey={queryKey => [...queryKey, activeTab.id]}
      onSearchTermChange={searchTerm => ({ orderCode: { contains: searchTerm } })}
      searchPlaceholder="Search by order code"
      defaultSort={[{ id: 'createdAt', desc: true }]}
      defaultVisibility={{
        order: true,
        methodName: true,
        amount: true,
        refunds: true,
        refundStatus: true,
        refundableAmount: true,
      }}
      defaultColumnOrder={['order', 'methodName', 'amount', 'refunds', 'refundStatus', 'refundableAmount']}
      customizeColumns={{
        order: {
          header: 'Order',
          cell: ({ row }) => {
            const { id, code, customer } = row.original.order;
            return (
              <div>
                <DetailPageButton href={`/orders/${id}`} label={code} />
                {customer ? (
                  <div className="text-sm text-muted-foreground">
                    {customer.firstName} {customer.lastName}
                  </div>
                ) : null}
              </div>
            );
          },
        },
        methodName: { header: 'Paid with', enableSorting: false },
        amount: {
          header: 'Paid',
          cell: ({ row }) => <Money value={row.original.amount} currency={row.original.order.currencyCode} />,
        },
        refunds: {
          header: 'Refunded',
          cell: ({ row }) => {
            const refundedTotal = row.original.refunds
              .filter(refund => refund.state === 'Settled')
              .reduce((settledTotal, refund) => settledTotal + refund.total, 0);
            return refundedTotal ? <Money value={refundedTotal} currency={row.original.order.currencyCode} /> : '—';
          },
        },
        refundStatus: {
          header: 'Status',
          enableSorting: false,
          cell: ({ row }) => {
            const { refundStatus, refunds } = row.original;
            const lastFailure = refunds.filter(refund => refund.state === 'Failed').pop();
            return (
              <div>
                <RefundStatusBadge
                  status={refundStatus}
                  isPaidByHand={refunds.some(
                    refund => refund.state === 'Pending' && !refund.metadata?.gatewayPaymentId,
                  )}
                />
                {refundStatus === 'FAILED' && lastFailure?.metadata?.errorMessage ? (
                  <div className="text-sm text-muted-foreground">{lastFailure.metadata.errorMessage}</div>
                ) : null}
              </div>
            );
          },
        },
        refundableAmount: {
          header: 'Action',
          enableSorting: false,
          cell: ({ row }) => {
            const { id, order, refundStatus, refundableAmount } = row.original;
            return ['WAITING', 'FAILED'].includes(refundStatus) ? (
              <RefundButton
                paymentId={id}
                orderCode={order.code}
                currencyCode={order.currencyCode}
                refundableAmount={refundableAmount}
              />
            ) : null;
          },
        },
      }}
    >
      <Tabs value={activeTab.id} onValueChange={showTab}>
        <TabsList>
          {STATUS_TABS.map(({ id, label }) => (
            <TabsTrigger key={id} value={id}>
              {label}
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>
    </ListPage>
  );
}
