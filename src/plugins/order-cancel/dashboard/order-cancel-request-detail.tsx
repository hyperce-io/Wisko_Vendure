import {
  AnyRoute,
  api,
  Button,
  ConfirmationDialog,
  DashboardRouteDefinition,
  DetailPageButton,
  detailPageRouteLoader,
  Page,
  PageBlock,
  PageLayout,
  PageTitle,
  PermissionGuard,
  Textarea,
  toast,
  useLocalFormat,
  useSuspenseQuery,
} from '@vendure/dashboard';
import { useState } from 'react';

import { OrderCancelRequestStatusBadge } from './order-cancel-request-status-badge';
import {
  acceptOrderCancelRequestMutation,
  getOrderCancelRequestDetailQuery,
  rejectOrderCancelRequestMutation,
} from './order-cancel-request.graphql';

export const orderCancelRequestDetail: DashboardRouteDefinition = {
  path: '/order-cancel-requests/$id',
  loader: detailPageRouteLoader({
    queryDocument: getOrderCancelRequestDetailQuery,
    breadcrumb: (_isNew, entity) => [
      { path: '/order-cancel-requests', label: 'Cancel requests' },
      entity?.order.code ?? 'Cancel request',
    ],
  }),
  component: route => <OrderCancelRequestDetailPage route={route as AnyRoute} />,
};

function OrderCancelRequestDetailPage({ route }: { route: AnyRoute }) {
  const params = route.useParams();
  const { formatCurrency, formatDate } = useLocalFormat();
  const [rejectionReason, setRejectionReason] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const { data, refetch } = useSuspenseQuery({
    queryKey: ['order-cancel-request', params.id],
    queryFn: () => api.query(getOrderCancelRequestDetailQuery, { id: params.id }),
  });
  const cancelRequest = data?.orderCancelRequest;
  if (!cancelRequest) {
    throw new Error(`Cancel request ${params.id} was not found`);
  }
  const { order } = cancelRequest;
  const paidAmount = (order.payments ?? [])
    .filter(payment => payment.state === 'Settled')
    .reduce((paidTotal, payment) => paidTotal + payment.amount, 0);

  const answer = async (action: () => Promise<unknown>, success: string) => {
    setIsSaving(true);
    try {
      await action();
      toast.success(success);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'The request could not be answered');
    } finally {
      await refetch();
      setIsSaving(false);
    }
  };

  return (
    <Page pageId="order-cancel-request-detail">
      <PageTitle>Cancel request for {order.code}</PageTitle>
      <PageLayout>
        <PageBlock column="side" blockId="order-cancel-request-info" title="Request">
          <dl className="space-y-2 text-sm">
            {[
              ['Status', <OrderCancelRequestStatusBadge status={cancelRequest.status} />],
              ['Asked on', formatDate(cancelRequest.createdAt)],
              ['Order', <DetailPageButton className="border" href={`/orders/${order.id}`} label={order.code} />],
              ['Customer', order.customer ? `${order.customer.firstName} ${order.customer.lastName}` : '—'],
              ['Email', order.customer?.emailAddress ?? '—'],
              ['Paid', formatCurrency(paidAmount, order.currencyCode)],
            ].map(([label, value]) => (
              <div key={String(label)} className="flex justify-between gap-2">
                <dt className="text-muted-foreground">{label}</dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>
        </PageBlock>
        <PageBlock column="main" blockId="order-cancel-request-reason" title="Why the customer wants to cancel">
          <p className="text-sm whitespace-pre-wrap">{cancelRequest.reason}</p>
        </PageBlock>
        {cancelRequest.rejectionReason ? (
          <PageBlock column="main" blockId="order-cancel-request-rejection" title="Why it was rejected">
            <p className="text-sm whitespace-pre-wrap">{cancelRequest.rejectionReason}</p>
          </PageBlock>
        ) : null}
        {cancelRequest.status === 'REQUESTED' ? (
          <PageBlock column="main" blockId="order-cancel-request-answer" title="Answer">
            <PermissionGuard requires={['UpdateOrder']}>
              <div className="space-y-6">
                <div className="space-y-2">
                  <p className="text-sm">
                    Accepting cancels the whole order, puts its stock back and e-mails the customer.
                    {paidAmount > 0 ? ' It does not send the money back: refund the payment separately.' : ''}
                  </p>
                  <ConfirmationDialog
                    title={`Cancel order ${order.code}?`}
                    description="A cancelled order cannot be opened again."
                    confirmText="Cancel the order"
                    cancelText="Go back"
                    onConfirm={() =>
                      answer(
                        () => api.mutate(acceptOrderCancelRequestMutation, { id: cancelRequest.id }),
                        `Order ${order.code} was cancelled`,
                      )
                    }
                  >
                    <Button variant="destructive" disabled={isSaving}>
                      Accept and cancel order
                    </Button>
                  </ConfirmationDialog>
                </div>
                <div className="space-y-2">
                  <label htmlFor="rejection-reason" className="text-sm font-medium">
                    Reason for rejecting (the customer sees this)
                  </label>
                  <Textarea
                    id="rejection-reason"
                    rows={3}
                    value={rejectionReason}
                    onChange={event => setRejectionReason(event.target.value)}
                  />
                  <Button
                    variant="secondary"
                    disabled={isSaving || !rejectionReason.trim()}
                    onClick={() =>
                      answer(
                        () =>
                          api.mutate(rejectOrderCancelRequestMutation, {
                            input: { id: cancelRequest.id, rejectionReason },
                          }),
                        'The request was rejected',
                      )
                    }
                  >
                    Reject request
                  </Button>
                </div>
              </div>
            </PermissionGuard>
          </PageBlock>
        ) : null}
      </PageLayout>
    </Page>
  );
}
