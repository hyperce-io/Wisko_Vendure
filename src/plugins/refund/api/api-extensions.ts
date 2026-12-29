import { gql } from 'graphql-tag';

export const adminApiExtensions = gql`
    enum PaymentRefundStatus {
        WAITING
        IN_PROGRESS
        REFUNDED
        FAILED
    }

    "A payment of a cancelled order, or one with a refund"
    type RefundablePayment implements Node {
        id: ID!
        createdAt: DateTime!
        updatedAt: DateTime!
        methodName: String!
        amount: Money!
        refundStatus: PaymentRefundStatus!
        "What can still be refunded"
        refundableAmount: Money!
        refunds: [Refund!]!
        order: Order!
    }

    type RefundablePaymentList implements PaginatedList {
        items: [RefundablePayment!]!
        totalItems: Int!
    }

    input RefundablePaymentListOptions

    input RefundablePaymentFilterParameter {
        orderCode: StringOperators
    }

    extend type Query {
        "Refund one of them with refundOrder"
        refundablePayments(
            statuses: [PaymentRefundStatus!]
            options: RefundablePaymentListOptions
        ): RefundablePaymentList!
    }
`;
