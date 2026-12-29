import {
  api,
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Textarea,
  toast,
  useQueryClient,
} from '@vendure/dashboard';
import { useState } from 'react';

import { CANCELLABLE_ORDER_STATES } from '../constants';
import { cancelWholeOrderMutation } from './order-cancel-request.graphql';

interface CancelOrderButtonProps {
  order?: { id: string; code: string; state: string; payments?: Array<{ state: string }> | null };
}

export function CancelOrderButton({ order }: CancelOrderButtonProps) {
  const queryClient = useQueryClient();
  const [isOpen, setIsOpen] = useState(false);
  const [reason, setReason] = useState('');
  const [isCancelling, setIsCancelling] = useState(false);
  if (!order || !CANCELLABLE_ORDER_STATES.some(state => state === order.state)) {
    return null;
  }
  const isPaid = (order.payments ?? []).some(payment => payment.state === 'Settled');

  const cancelOrder = async () => {
    setIsCancelling(true);
    try {
      await api.mutate(cancelWholeOrderMutation, { input: { orderId: order.id, reason } });
      toast.success(`Order ${order.code} was cancelled`);
      setIsOpen(false);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'The order could not be cancelled');
    } finally {
      await queryClient.invalidateQueries();
      setIsCancelling(false);
    }
  };

  return (
    <>
      <Button type="button" variant="destructive" onClick={() => setIsOpen(true)}>
        Cancel order
      </Button>
      <Dialog open={isOpen} onOpenChange={setIsOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Cancel order {order.code}?</DialogTitle>
            <DialogDescription>
              This cancels the whole order and puts its stock back. A cancelled order cannot be opened again.
              {isPaid ? ' Check the refund in the Refunds tab.' : ''}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            <label htmlFor="cancel-order-reason" className="text-sm font-medium">
              Reason
            </label>
            <Textarea
              id="cancel-order-reason"
              rows={3}
              value={reason}
              onChange={event => setReason(event.target.value)}
            />
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" disabled={isCancelling} onClick={() => setIsOpen(false)}>
              Go back
            </Button>
            <Button
              type="button"
              variant="destructive"
              disabled={isCancelling || !reason.trim()}
              onClick={cancelOrder}
            >
              Cancel the order
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
