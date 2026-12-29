import { Badge } from '@vendure/dashboard';

export function OrderCancelRequestStatusBadge({ status }: { status: string }) {
  if (status === 'ACCEPTED') {
    return <Badge variant="success">Accepted</Badge>;
  }
  if (status === 'REJECTED') {
    return <Badge variant="secondary">Rejected</Badge>;
  }
  return <Badge variant="destructive">Waiting</Badge>;
}
