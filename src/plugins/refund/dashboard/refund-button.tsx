import {
  api,
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  MoneyInput,
  PermissionGuard,
  Textarea,
  toast,
  useLocalFormat,
  useQueryClient,
} from '@vendure/dashboard';
import { useState } from 'react';

import { refundPaymentMutation } from './refund.graphql';

interface RefundButtonProps {
  paymentId: string;
  orderCode: string;
  currencyCode: string;
  refundableAmount: number;
}

export function RefundButton({ paymentId, orderCode, currencyCode, refundableAmount }: RefundButtonProps) {
  const queryClient = useQueryClient();
  const { formatCurrency } = useLocalFormat();
  const [isOpen, setIsOpen] = useState(false);
  const [amount, setAmount] = useState(refundableAmount);
  const [reason, setReason] = useState('');
  const [isRefunding, setIsRefunding] = useState(false);
  const isAmountValid = amount > 0 && amount <= refundableAmount;

  const openDialog = () => {
    setAmount(refundableAmount);
    setReason('');
    setIsOpen(true);
  };

  const refund = async () => {
    setIsRefunding(true);
    try {
      const { refundOrder } = await api.mutate(refundPaymentMutation, {
        input: { paymentId, reason, targets: [{ paymentId, amount }] },
      });
      if (refundOrder.__typename !== 'Refund') {
        throw new Error('message' in refundOrder ? refundOrder.message : 'The payment could not be refunded');
      }
      if (refundOrder.state === 'Failed') {
        throw new Error(refundOrder.metadata?.errorMessage ?? 'The payment could not be refunded');
      }
      toast.success(
        refundOrder.state === 'Settled'
          ? `Refunded ${formatCurrency(amount, currencyCode)} for order ${orderCode}`
          : `Refund of ${formatCurrency(amount, currencyCode)} for order ${orderCode} has started`,
      );
      setIsOpen(false);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'The payment could not be refunded');
    } finally {
      await queryClient.invalidateQueries();
      setIsRefunding(false);
    }
  };

  return (
    <PermissionGuard requires={['UpdateOrder']}>
      <Button type="button" size="sm" onClick={openDialog}>
        Refund
      </Button>
      <Dialog open={isOpen} onOpenChange={setIsOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Refund order {orderCode}</DialogTitle>
            <DialogDescription>
              The money goes back the way the customer paid. You can refund up to{' '}
              {formatCurrency(refundableAmount, currencyCode)}.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <label className="block space-y-2 text-sm font-medium">
              <span>Amount</span>
              <MoneyInput
                name="refund-amount"
                ref={() => undefined}
                onBlur={() => undefined}
                value={amount}
                currency={currencyCode}
                onChange={setAmount}
              />
            </label>
            <div className="space-y-2">
              <label htmlFor="refund-reason" className="text-sm font-medium">
                Reason
              </label>
              <Textarea
                id="refund-reason"
                rows={3}
                value={reason}
                onChange={event => setReason(event.target.value)}
              />
            </div>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" disabled={isRefunding} onClick={() => setIsOpen(false)}>
              Go back
            </Button>
            <Button type="button" disabled={isRefunding || !isAmountValid || !reason.trim()} onClick={refund}>
              Refund {formatCurrency(amount, currencyCode)}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </PermissionGuard>
  );
}
