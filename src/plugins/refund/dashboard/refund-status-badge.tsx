import { Badge } from '@vendure/dashboard';

export function RefundStatusBadge({ status, isPaidByHand }: { status: string; isPaidByHand: boolean }) {
  if (status === 'REFUNDED') {
    return <Badge variant="success">Refunded</Badge>;
  }
  if (status === 'IN_PROGRESS') {
    return <Badge variant="warning">{isPaidByHand ? 'Pay back by hand' : 'In progress'}</Badge>;
  }
  if (status === 'FAILED') {
    return <Badge variant="destructive">Failed</Badge>;
  }
  return <Badge variant="destructive">To refund</Badge>;
}
