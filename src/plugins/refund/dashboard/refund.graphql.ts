import { graphql } from '@/gql';

export const getRefundablePaymentListQuery = graphql(`
    query GetRefundablePaymentList($options: RefundablePaymentListOptions, $statuses: [PaymentRefundStatus!]) {
        refundablePayments(options: $options, statuses: $statuses) {
            items {
                id
                createdAt
                updatedAt
                methodName
                amount
                refundStatus
                refundableAmount
                refunds {
                    id
                    createdAt
                    total
                    state
                    metadata
                }
                order {
                    id
                    code
                    state
                    currencyCode
                    customer {
                        id
                        firstName
                        lastName
                    }
                }
            }
            totalItems
        }
    }
`);

export const refundPaymentMutation = graphql(`
    mutation RefundPayment($input: RefundOrderInput!) {
        refundOrder(input: $input) {
            __typename
            ... on Refund {
                id
                state
                metadata
            }
            ... on ErrorResult {
                errorCode
                message
            }
        }
    }
`);
