import { DashboardRouteDefinition, DetailPageButton, ListPage, useLocalFormat } from '@vendure/dashboard';

import { GiftCardStatusBadge } from './gift-card-status-badge';
import { getGiftCardListQuery } from './gift-card.graphql';

function Money({ value, currencyCode }: { value: number; currencyCode: string }) {
  const { formatCurrency } = useLocalFormat();
  return <span>{formatCurrency(value, currencyCode)}</span>;
}

export const giftCardList: DashboardRouteDefinition = {
  path: '/gift-cards',
  navMenuItem: {
    sectionId: 'sales',
    id: 'gift-cards',
    url: '/gift-cards',
    title: 'Gift cards',
    requiresPermission: 'ReadOrder',
  },
  loader: () => ({ breadcrumb: 'Gift cards' }),
  component: route => (
    <ListPage
      pageId="gift-card-list"
      title="Gift cards"
      listQuery={getGiftCardListQuery}
      route={route}
      onSearchTermChange={searchTerm => ({
        recipientEmail: { contains: searchTerm },
      })}
      defaultSort={[{ id: 'createdAt', desc: true }]}
      defaultVisibility={{
        codeLast4: true,
        recipientEmail: true,
        balance: true,
        initialValue: true,
        status: true,
        expiresAt: true,
        order: true,
      }}
      customizeColumns={{
        codeLast4: {
          header: 'Code',
          cell: ({ row }) => <DetailPageButton id={row.original.id} label={`•••• ${row.original.codeLast4}`} />,
        },
        recipientEmail: { header: 'Recipient' },
        initialValue: {
          header: 'Value',
          cell: ({ row }) => <Money value={row.original.initialValue} currencyCode={row.original.currencyCode} />,
        },
        balance: {
          header: 'Balance',
          cell: ({ row }) => <Money value={row.original.balance} currencyCode={row.original.currencyCode} />,
        },
        status: {
          header: 'Status',
          cell: ({ row }) => <GiftCardStatusBadge status={row.original.status} />,
        },
        expiresAt: {
          header: 'Valid until',
          cell: ({ row }) => new Date(row.original.expiresAt).toLocaleDateString(),
        },
        order: {
          header: 'Bought in order',
          cell: ({ row }) =>
            row.original.order ? (
              <DetailPageButton href={`/orders/${row.original.order.id}`} label={row.original.order.code} />
            ) : (
              <span>—</span>
            ),
        },
      }}
    />
  ),
};
