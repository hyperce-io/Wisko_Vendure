import { LanguageCode, PromotionCondition, idsAreEqual } from "@vendure/core";

/** Not Vendure's customer_group condition: it caches a customer's groups for a week, and creating a group does not clear that. */
export const erpCustomerCondition = new PromotionCondition({
  code: "erp_customer",
  description: [
    { languageCode: LanguageCode.en, value: "Order belongs to one customer" },
  ],
  args: {
    customerId: {
      type: "ID",
      label: [{ languageCode: LanguageCode.en, value: "Customer ID" }],
    },
  },
  check(ctx, order, args) {
    return idsAreEqual(order.customer?.id, args.customerId);
  },
});
