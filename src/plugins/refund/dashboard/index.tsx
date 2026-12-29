import { defineDashboardExtension } from '@vendure/dashboard';

import { refundList } from './refund-list';

export default defineDashboardExtension({
  routes: [refundList],
});
