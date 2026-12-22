export const RABBITMQ_EXCHANGE = "wisko.sync";
export const RABBITMQ_QUEUE = "wisko.sync.vendure";
export const RABBITMQ_DLX_EXCHANGE = "wisko.sync.dlx";
export const RABBITMQ_DLQ = "wisko.sync.vendure.dlq";

// The payment server's exchange. It declares and binds the routes queue too, so messages wait for Vendure.
export const PAYMENT_EXCHANGE = "wisko.payment";
export const PAYMENT_ROUTE_QUEUE = "wisko.payment.vendure.routes";
export const PAYMENT_ROUTE_DEAD_QUEUE = "wisko.payment.vendure.routes.dlq";
export const PAYMENT_ROUTE_RETRY_DELAYS_SECONDS = [5, 30, 120, 300];

export const ROUTING_KEYS = {
  COMPANY_CREATED: "company.created",
  COMPANY_UPDATED: "company.updated",
  COMPANY_DELETED: "company.deleted",

  TENANT_CREATED: "tenant.created",
  TENANT_UPDATED: "tenant.updated",
  TENANT_DELETED: "tenant.deleted",

  CHANNEL_CREATED: "channel.created",
  CHANNEL_UPDATED: "channel.updated",
  CHANNEL_DELETED: "channel.deleted",

  ADMIN_CREATED: "admin.created",
  ADMIN_UPDATED: "admin.updated",
  ADMIN_DEACTIVATED: "admin.deactivated",

  PRODUCT_CREATED: "product.created",
  PRODUCT_UPDATED: "product.updated",
  PRODUCT_DELETED: "product.deleted",
  PRODUCT_ASSIGNED: "product.assigned",
  PRODUCT_REMOVED: "product.removed",

  PRODUCT_CONTENT_PUBLISHED: "product_content.published",

  STOCK_LEVEL_CHANGED: "stock.level_changed",

  ORDER_PLACED: "order.placed",
  ORDER_PAYMENT_AUTHORIZED: "order.payment_authorized",
  ORDER_PAYMENT_SETTLED: "order.payment_settled",
  ORDER_SHIPPED: "order.shipped",
  ORDER_DELIVERED: "order.delivered",
  ORDER_CANCELLED: "order.cancelled",

  GIFT_CARD_REFUNDED: "gift_card.refunded",
  GIFT_CARD_EXPIRED: "gift_card.expired",

  CUSTOMER_REGISTERED: "customer.registered",
  CUSTOMER_UPDATED: "customer.updated",
  CUSTOMER_DELETED: "customer.deleted",
  CUSTOMER_ADDRESS_CREATED: "customer.address_created",
  CUSTOMER_ADDRESS_UPDATED: "customer.address_updated",

  // Inbound only. Deliberately NOT under `order.*`: Vendure publishes its own
  // order events to this same exchange, so binding `order.*` would feed them back in.
  INVOICE_CREATED: "invoice.created",
  INVOICE_STATUS_CHANGED: "invoice.status_changed",
  INVOICE_CANCELLED: "invoice.cancelled",

  SHIPPING_METHOD_CREATED: "shipping_method.created",
  SHIPPING_METHOD_UPDATED: "shipping_method.updated",
  SHIPPING_METHOD_DELETED: "shipping_method.deleted",
  PAYMENT_METHOD_CREATED: "payment_method.created",
  PAYMENT_METHOD_UPDATED: "payment_method.updated",
  PAYMENT_METHOD_DELETED: "payment_method.deleted",

  // Inbound from the payment server (wisko.payment), read by PaymentRouteConsumer.
  PAYMENT_ROUTE_ACTIVATED: "payment_route.activated",
  PAYMENT_ROUTE_DEACTIVATED: "payment_route.deactivated",

  TAX_CATEGORY_UPDATED: "tax_category.updated",

  B2B_CUSTOMER_UPSERTED: "b2b_customer.upserted",

  PROMOTION_UPSERTED: "promotion.upserted",
  PROMOTION_DISABLED: "promotion.disabled",
  PROMOTION_RECONCILE: "promotion.reconcile",

  // Outbound only: ids Vendure created, written back onto the ERP records (drained by the ERP's
  // wisko.integrations.vendure_sync.drain_vendure_reply_queue).
  ERP_SYNC_REPLY: "vendure.erp-sync.reply",

  SYNC_FULL: "sync.full",

  // Outbound only: an active order left idle (events/abandoned-cart.publisher.ts).
  CART_ABANDONED: "cart.abandoned",

  // Outbound only: today's birthday promotion of a store (services/birthday-promotion.service.ts).
  BIRTHDAY_PROMOTION_CREATED: "birthday.promotion_created",

  // Inbound erasure_requested; outbound erasure_completed. Bound by exact key so the replies do not loop back.
  PRIVACY_ERASURE_REQUESTED: "privacy.erasure_requested",
  PRIVACY_ERASURE_COMPLETED: "privacy.erasure_completed",
} as const;
