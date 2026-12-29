import { graphql } from '@/gql';

export const getOrderCancelRequestListQuery = graphql(`
    query GetOrderCancelRequestList($options: OrderCancelRequestListOptions) {
        orderCancelRequests(options: $options) {
            items {
                id
                createdAt
                updatedAt
                reason
                status
                order {
                    id
                    code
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

export const getOrderCancelRequestDetailQuery = graphql(`
    query GetOrderCancelRequestDetail($id: ID!) {
        orderCancelRequest(id: $id) {
            id
            createdAt
            updatedAt
            reason
            status
            rejectionReason
            order {
                id
                code
                currencyCode
                customer {
                    id
                    firstName
                    lastName
                    emailAddress
                }
                payments {
                    id
                    method
                    amount
                    state
                }
            }
        }
    }
`);

export const acceptOrderCancelRequestMutation = graphql(`
    mutation AcceptOrderCancelRequest($id: ID!) {
        acceptOrderCancelRequest(id: $id) {
            id
            status
        }
    }
`);

export const rejectOrderCancelRequestMutation = graphql(`
    mutation RejectOrderCancelRequest($input: RejectOrderCancelRequestInput!) {
        rejectOrderCancelRequest(input: $input) {
            id
            status
        }
    }
`);

export const cancelWholeOrderMutation = graphql(`
    mutation CancelWholeOrder($input: CancelWholeOrderInput!) {
        cancelWholeOrder(input: $input) {
            id
            state
        }
    }
`);

export const cancelRequestViewerPermissionsQuery = graphql(`
    query GetCancelRequestViewerPermissions {
        me {
            channels {
                permissions
            }
        }
    }
`);

export const waitingOrderCancelRequestCountQuery = graphql(`
    query GetWaitingOrderCancelRequestCount($options: OrderCancelRequestListOptions) {
        orderCancelRequests(options: $options) {
            totalItems
        }
    }
`);
