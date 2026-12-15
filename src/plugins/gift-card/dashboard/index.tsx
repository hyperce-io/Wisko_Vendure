import { defineDashboardExtension } from '@vendure/dashboard';

import { giftCardDetail } from './gift-card-detail';
import { giftCardList } from './gift-card-list';

export default defineDashboardExtension({
  routes: [giftCardList, giftCardDetail],
});
