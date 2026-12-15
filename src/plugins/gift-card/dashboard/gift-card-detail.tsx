import {
  AnyRoute,
  api,
  Button,
  DashboardRouteDefinition,
  DetailPageButton,
  detailPageRouteLoader,
  Page,
  PageActionBar,
  PageActionBarRight,
  PageBlock,
  PageLayout,
  PageTitle,
  PermissionGuard,
  toast,
  useLocalFormat,
  useSuspenseQuery,
} from '@vendure/dashboard';

import { GiftCardStatusBadge } from './gift-card-status-badge';
import {
  blockGiftCardMutation,
  getGiftCardDetailQuery,
  replaceGiftCardCodeMutation,
  unblockGiftCardMutation,
} from './gift-card.graphql';

const TRANSACTION_LABELS: Record<string, string> = {
  ISSUED: 'Issued',
  REDEEMED: 'Spent',
  RELEASED: 'Put back (order not placed)',
  REFUNDED: 'Refunded onto card',
  EXPIRED: 'Expired',
  CANCELLED: 'Cancelled with its order',
};

export const giftCardDetail: DashboardRouteDefinition = {
  path: '/gift-cards/$id',
  loader: detailPageRouteLoader({
    queryDocument: getGiftCardDetailQuery,
    breadcrumb: (_isNew, entity) => [
      { path: '/gift-cards', label: 'Gift cards' },
      entity ? `•••• ${entity.codeLast4}` : 'Gift card',
    ],
  }),
  component: route => <GiftCardDetailPage route={route as AnyRoute} />,
};

function GiftCardDetailPage({ route }: { route: AnyRoute }) {
  const params = route.useParams();
  const { formatCurrency, formatDate } = useLocalFormat();
  const { data, refetch } = useSuspenseQuery({
    queryKey: ['gift-card', params.id],
    queryFn: () => api.query(getGiftCardDetailQuery, { id: params.id }),
  });
  const giftCard = data?.giftCard;
  if (!giftCard) {
    throw new Error(`Gift card ${params.id} was not found`);
  }
  const money = (value: number) => formatCurrency(value, giftCard.currencyCode);
  const isClosed = giftCard.status === 'EXPIRED' || giftCard.status === 'CANCELLED';

  const run = async (action: () => Promise<unknown>, success: string) => {
    try {
      await action();
      toast.success(success);
      await refetch();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'The gift card could not be changed');
    }
  };

  return (
    <Page pageId="gift-card-detail">
      <PageTitle>Gift card •••• {giftCard.codeLast4}</PageTitle>
      <PageActionBar>
        <PageActionBarRight>
          <PermissionGuard requires={['UpdateOrder']}>
            {giftCard.status === 'BLOCKED' ? (
              <Button
                variant="secondary"
                onClick={() => run(() => api.mutate(unblockGiftCardMutation, { id: giftCard.id }), 'Gift card unblocked')}
              >
                Unblock
              </Button>
            ) : (
              <Button
                variant="destructive"
                disabled={isClosed}
                onClick={() => run(() => api.mutate(blockGiftCardMutation, { id: giftCard.id }), 'Gift card blocked')}
              >
                Block
              </Button>
            )}
            <Button
              variant="secondary"
              disabled={isClosed}
              onClick={() =>
                run(
                  () => api.mutate(replaceGiftCardCodeMutation, { id: giftCard.id }),
                  `A new code was e-mailed to ${giftCard.recipientEmail}`,
                )
              }
            >
              Replace code
            </Button>
          </PermissionGuard>
        </PageActionBarRight>
      </PageActionBar>
      <PageLayout>
        <PageBlock column="side" blockId="gift-card-info" title="Gift card">
          <dl className="space-y-2 text-sm">
            {[
              ['Status', <GiftCardStatusBadge status={giftCard.status} />],
              ['Balance', money(giftCard.balance)],
              ['Value', money(giftCard.initialValue)],
              ['Valid until', formatDate(giftCard.expiresAt)],
              ['Recipient', `${giftCard.recipientName ?? ''} ${giftCard.recipientEmail}`.trim()],
              [
                'Bought by',
                giftCard.purchaser ? `${giftCard.purchaser.firstName} ${giftCard.purchaser.lastName}` : '—',
              ],
              [
                'Bought in order',
                giftCard.order ? (
                  <DetailPageButton className="border" href={`/orders/${giftCard.order.id}`} label={giftCard.order.code} />
                ) : (
                  '—'
                ),
              ],
            ].map(([label, value]) => (
              <div key={String(label)} className="flex justify-between gap-2">
                <dt className="text-muted-foreground">{label}</dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>
          {giftCard.message ? <p className="mt-4 text-sm italic whitespace-pre-wrap">"{giftCard.message}"</p> : null}
        </PageBlock>
        <PageBlock column="main" blockId="gift-card-history" title="History">
          <table className="w-full text-sm">
            <thead className="text-left text-muted-foreground">
              <tr>
                <th className="py-2">Date</th>
                <th>What happened</th>
                <th>Order</th>
                <th className="text-right">Amount</th>
                <th className="text-right">Balance after</th>
              </tr>
            </thead>
            <tbody>
              {giftCard.transactions.map(transaction => (
                <tr key={transaction.id} className="border-t">
                  <td className="py-2">{formatDate(transaction.createdAt)}</td>
                  <td>{TRANSACTION_LABELS[transaction.type] ?? transaction.type}</td>
                  <td>{transaction.order?.code ?? '—'}</td>
                  <td className="text-right">{money(transaction.amount)}</td>
                  <td className="text-right">{money(transaction.balanceAfter)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </PageBlock>
      </PageLayout>
    </Page>
  );
}
