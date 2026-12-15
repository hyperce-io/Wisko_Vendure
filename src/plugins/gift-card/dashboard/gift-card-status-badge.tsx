import { Badge } from '@vendure/dashboard';

const STATUS_LABELS: Record<string, string> = {
  ACTIVE: 'Active',
  BLOCKED: 'Blocked',
  USED: 'Used up',
  EXPIRED: 'Expired',
  CANCELLED: 'Cancelled',
};

export function GiftCardStatusBadge({ status }: { status?: string }) {
  const label = STATUS_LABELS[status ?? ''] ?? status ?? '—';
  if (status === 'ACTIVE') {
    return <Badge variant="success">{label}</Badge>;
  }
  if (status === 'BLOCKED' || status === 'CANCELLED') {
    return <Badge variant="destructive">{label}</Badge>;
  }
  return <Badge variant="secondary">{label}</Badge>;
}
