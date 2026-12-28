import {
  Asset,
  LanguageCode,
  OrderLevelTaxCalculationStrategy,
  PluginCommonModule,
  RuntimeVendureConfig,
  VendurePlugin,
} from "@vendure/core";
import { adminApiExtensions } from "./api/api-extensions";
import { shopApiExtensions } from "./api/shop-api-extensions";
import { TenantAdminResolver } from "./api/tenant-admin.resolver";
import { TenantShopResolver } from "./api/tenant-shop.resolver";
import { Company } from "./entities/company.entity";
import { Tenant } from "./entities/tenant.entity";
import {
  AbandonedCartPublisher,
  abandonedCartTask,
} from "./events/abandoned-cart.publisher";
import { CustomerEventPublisher } from "./events/customer-event.publisher";
import { GiftCardEventPublisher } from "./events/gift-card-event.publisher";
import { OrderEventPublisher } from "./events/order-event.publisher";
import { TenantChannelHandler } from "./events/tenant-channel.handler";
import { TenantBoundaryGuard } from "./guards/tenant-boundary.guard";
import { wiskoErpPaymentHandler } from "./payment/wisko-erp-payment-handler";
import { wiskoGatewayPaymentHandler } from "./payment/wisko-gateway-payment-handler";
import { erpCustomerCondition } from "./promotion/erp-customer-condition";
import {
  erpItemsCondition,
  erpItemsDiscountAction,
} from "./promotion/erp-items-promotion";
import { RabbitMQConsumer } from "./rabbitmq/rabbitmq.consumer";
import { PaymentRouteConsumer } from "./rabbitmq/payment-route.consumer";
import { RabbitMQMessageHandler } from "./rabbitmq/rabbitmq.handler";
import { RabbitMQPublisher } from "./rabbitmq/rabbitmq.publisher";
import { B2bCustomerSyncService } from "./services/b2b-customer-sync.service";
import { BirthdayPromotionService, birthdayPromotionTask, expiredCouponCleanupTask } from "./services/birthday-promotion.service";
import { InvoiceSyncService } from "./services/invoice-sync.service";
import { PaymentMethodSyncService } from "./services/payment-method-sync.service";
import { PrivacyErasureService } from "./services/privacy-erasure.service";
import { ProductContentSyncService } from "./services/product-content-sync.service";
import { ProductSyncService } from "./services/product-sync.service";
import { PromotionSyncService } from "./services/promotion-sync.service";
import { ShippingMethodSyncService } from "./services/shipping-method-sync.service";
import { TaxCategorySyncService } from "./services/tax-category-sync.service";
import { TenantService } from "./services/tenant.service";
import { gstinError } from "./tax/gstin";
import "./types";

@VendurePlugin({
  imports: [PluginCommonModule],
  entities: [Tenant, Company],
  compatibility: "^3.0.0",
  providers: [
    TenantService,
    ProductSyncService,
    ProductContentSyncService,
    InvoiceSyncService,
    ShippingMethodSyncService,
    PaymentMethodSyncService,
    TaxCategorySyncService,
    B2bCustomerSyncService,
    PromotionSyncService,
    BirthdayPromotionService,
    PrivacyErasureService,
    TenantChannelHandler,
    OrderEventPublisher,
    GiftCardEventPublisher,
    CustomerEventPublisher,
    AbandonedCartPublisher,
    TenantBoundaryGuard,
    RabbitMQConsumer,
    PaymentRouteConsumer,
    RabbitMQPublisher,
    RabbitMQMessageHandler,
  ],
  adminApiExtensions: {
    schema: adminApiExtensions,
    resolvers: [TenantAdminResolver],
  },
  shopApiExtensions: {
    schema: shopApiExtensions,
    resolvers: [TenantShopResolver],
  },
  dashboard: "./dashboard/index.tsx",
  configuration: (config: RuntimeVendureConfig) => {
    config.paymentOptions.paymentMethodHandlers.push(wiskoErpPaymentHandler, wiskoGatewayPaymentHandler);
    config.promotionOptions.promotionConditions.push(
      erpItemsCondition,
      erpCustomerCondition,
    );
    config.promotionOptions.promotionActions.push(erpItemsDiscountAction);
    config.schedulerOptions.tasks.push(abandonedCartTask);
    config.schedulerOptions.tasks.push(birthdayPromotionTask, expiredCouponCleanupTask);

    config.taxOptions.orderTaxCalculationStrategy =
      new OrderLevelTaxCalculationStrategy();
    config.customFields.Channel.push(
      {
        name: "tenant",
        type: "relation",
        entity: Tenant,
        nullable: true,
        internal: true,
      },
      {
        name: "erpChannelId",
        type: "string",
        unique: true,
        nullable: true,
        internal: false,
        readonly: true,
        label: [{ languageCode: "en" as any, value: "ERP Channel ID" }],
      },
      {
        name: "birthdayDiscountPercent",
        type: "int",
        nullable: true,
        min: 0,
        max: 100,
        label: [{ languageCode: LanguageCode.en, value: "Birthday discount (%)" }],
        description: [
          {
            languageCode: LanguageCode.en,
            value: "Percent off for customers on their birthday, that day only. Empty or 0: no birthday discount.",
          },
        ],
      },
    );
    config.customFields.Order.push(
      {
        // The ERP invoice PDF, downloaded from ERP's expiring SAS link
        // and stored permanently. See InvoiceSyncService.
        name: "erpInvoice",
        type: "relation",
        entity: Asset,
        nullable: true,
        readonly: true,
        label: [{ languageCode: "en" as any, value: "ERP Invoice" }],
        // Rendered as a download link; see ErpInvoiceLink in the dashboard extension.
        ui: { component: "wisko.erp-invoice-link", tab: "Invoice" },
      },
      {
        // Dedupe key from ERP, so a redelivered message is not re-downloaded.
        name: "erpInvoiceKey",
        type: "string",
        nullable: true,
        internal: true,
      },
      {
        // The ERP Sales Invoice number, date and status (Unpaid, Paid, Cancelled...),
        // set from invoice.* messages. See InvoiceSyncService.
        name: "erpInvoiceNumber",
        type: "string",
        nullable: true,
        readonly: true,
        label: [{ languageCode: LanguageCode.en, value: "ERP Invoice Number" }],
        ui: { tab: "Invoice" },
      },
      {
        name: "erpInvoiceDate",
        type: "datetime",
        nullable: true,
        readonly: true,
        label: [{ languageCode: LanguageCode.en, value: "ERP Invoice Date" }],
        // Date only; see ErpInvoiceDate in the dashboard extension.
        ui: { component: "wisko.erp-invoice-date", tab: "Invoice" },
      },
      {
        name: "erpInvoiceStatus",
        type: "string",
        nullable: true,
        readonly: true,
        label: [{ languageCode: LanguageCode.en, value: "ERP Invoice Status" }],
        ui: { tab: "Invoice" },
      },
      {
        // Optional GSTIN a customer enters at checkout for a GST invoice. ERP puts it on
        // this order's invoice only, and takes the place of supply from its state.
        name: "gstin",
        type: "string",
        nullable: true,
        length: 15,
        label: [{ languageCode: LanguageCode.en, value: "Customer GSTIN" }],
        validate: (value: string | null) =>
          value ? gstinError(value) : undefined,
      },
      {
        name: "utmSource",
        type: "string",
        nullable: true,
        label: [{ languageCode: LanguageCode.en, value: "UTM source" }],
        ui: { tab: "Marketing" },
      },
      {
        name: "utmMedium",
        type: "string",
        nullable: true,
        label: [{ languageCode: LanguageCode.en, value: "UTM medium" }],
        ui: { tab: "Marketing" },
      },
      {
        name: "utmCampaign",
        type: "string",
        nullable: true,
        label: [{ languageCode: LanguageCode.en, value: "UTM campaign" }],
        ui: { tab: "Marketing" },
      },
      {
        name: "utmContent",
        type: "string",
        nullable: true,
        label: [{ languageCode: LanguageCode.en, value: "UTM content" }],
        ui: { tab: "Marketing" },
      },
      {
        name: "utmTerm",
        type: "string",
        nullable: true,
        label: [{ languageCode: LanguageCode.en, value: "UTM term" }],
        ui: { tab: "Marketing" },
      },
    );
    config.customFields.ProductVariant.push(
      {
        name: "isGiftCard",
        type: "boolean",
        defaultValue: false,
        nullable: false,
        readonly: true,
        public: true,
        label: [{ languageCode: LanguageCode.en, value: "Gift card" }],
        description: [
          {
            languageCode: LanguageCode.en,
            value: "Set by the ERP. Buying it issues a gift card worth what was paid, e-mailed to the recipient.",
          },
        ],
      },
      {
        name: "weight",
        type: "float",
        nullable: true,
        readonly: true,
        label: [{ languageCode: LanguageCode.en, value: "Weight (kg)" }],
      },
      {
        name: "erpItemGroups",
        type: "string",
        list: true,
        nullable: true,
        readonly: true,
        label: [{ languageCode: LanguageCode.en, value: "ERP item groups" }],
      },
      {
        name: "erpBrand",
        type: "string",
        nullable: true,
        readonly: true,
        label: [{ languageCode: LanguageCode.en, value: "ERP brand" }],
      },
      {
        name: "description",
        type: "localeText",
        nullable: true,
        readonly: true,
        label: [{ languageCode: LanguageCode.en, value: "Full description" }],
        ui: { component: "rich-text-form-input", tab: "Content" },
      },
      {
        name: "shortDescription",
        type: "localeText",
        nullable: true,
        readonly: true,
        label: [{ languageCode: LanguageCode.en, value: "Short description" }],
        ui: { component: "textarea-form-input", tab: "Content" },
      },
      {
        name: "specs",
        type: "text",
        nullable: true,
        readonly: true,
        label: [{ languageCode: LanguageCode.en, value: "Specifications" }],
        ui: { component: "json-editor-form-input", tab: "Specifications" },
      },
      {
        name: "seoTitle",
        type: "localeString",
        nullable: true,
        readonly: true,
        label: [{ languageCode: LanguageCode.en, value: "SEO title" }],
        ui: { tab: "SEO" },
      },
      {
        name: "seoDescription",
        type: "localeText",
        nullable: true,
        readonly: true,
        label: [{ languageCode: LanguageCode.en, value: "SEO description" }],
        ui: { component: "textarea-form-input", tab: "SEO" },
      },
      {
        name: "seoSchema",
        type: "localeText",
        nullable: true,
        readonly: true,
        label: [
          { languageCode: LanguageCode.en, value: "SEO schema (JSON-LD)" },
        ],
        ui: { component: "json-editor-form-input", tab: "SEO" },
      },
    );
    config.customFields.Product.push(
      {
        name: "shortDescription",
        type: "localeText",
        nullable: true,
        readonly: true,
        label: [{ languageCode: LanguageCode.en, value: "Short description" }],
        ui: { component: "textarea-form-input", tab: "Content" },
      },
      {
        name: "specs",
        type: "text",
        nullable: true,
        readonly: true,
        label: [{ languageCode: LanguageCode.en, value: "Specifications" }],
        ui: { component: "json-editor-form-input", tab: "Specifications" },
      },
      {
        name: "seoTitle",
        type: "localeString",
        nullable: true,
        readonly: true,
        label: [{ languageCode: LanguageCode.en, value: "SEO title" }],
        ui: { tab: "SEO" },
      },
      {
        name: "seoDescription",
        type: "localeText",
        nullable: true,
        readonly: true,
        label: [{ languageCode: LanguageCode.en, value: "SEO description" }],
        ui: { component: "textarea-form-input", tab: "SEO" },
      },
      {
        name: "seoSchema",
        type: "localeText",
        nullable: true,
        readonly: true,
        label: [
          { languageCode: LanguageCode.en, value: "SEO schema (JSON-LD)" },
        ],
        ui: { component: "json-editor-form-input", tab: "SEO" },
      },
    );
    config.customFields.Asset.push({
      name: "sourceUrl",
      type: "text",
      nullable: true,
      internal: true,
    });
    config.customFields.Promotion.push(
      {
        name: "erpPromotionId",
        type: "string",
        unique: true,
        nullable: true,
        readonly: true,
        label: [{ languageCode: LanguageCode.en, value: "ERP promotion" }],
      },
      {
        name: "erpModifiedAt",
        type: "datetime",
        nullable: true,
        internal: true,
      },
      {
        // birthday:date:channelId of a birthday promotion; see BirthdayPromotionService.
        name: "couponRequestKey",
        type: "string",
        unique: true,
        nullable: true,
        internal: true,
      },
    );
    config.customFields.Customer.push({
      name: "erpCustomerId",
      type: "string",
      nullable: true,
      readonly: true,
      label: [{ languageCode: LanguageCode.en, value: "ERP Customer ID" }],
    });
    config.customFields.Customer.push(
      {
        name: "dateOfBirth",
        type: "datetime",
        nullable: true,
        label: [{ languageCode: LanguageCode.en, value: "Date of birth" }],
        ui: { component: "date-form-input" },
      },
      {
        // The privacy.erasure_requested that erased this customer; see PrivacyErasureService.
        name: "erasureRequestId",
        type: "string",
        nullable: true,
        internal: true,
      },
    );
    config.customFields.Administrator.push({
      name: "tenant",
      type: "relation",
      entity: Tenant,
      nullable: true,
      internal: true,
    });
    return config;
  },
})
export class TenantPlugin {}
