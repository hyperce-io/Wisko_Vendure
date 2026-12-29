import { gql } from 'graphql-tag';

const commonApiExtensions = gql`
    enum OrderCancelRequestStatus {
        REQUESTED
        ACCEPTED
        REJECTED
    }

    type OrderCancelRequest implements Node {
        id: ID!
        createdAt: DateTime!
        updatedAt: DateTime!
        order: Order!
        reason: String!
        status: OrderCancelRequestStatus!
        rejectionReason: String
    }

    extend type Order {
        "The customer's request to cancel this order, or null when there is none"
        cancelRequest: OrderCancelRequest
    }
`;

export const adminApiExtensions = gql`
    ${commonApiExtensions}

    type OrderCancelRequestList implements PaginatedList {
        items: [OrderCancelRequest!]!
        totalItems: Int!
    }

    input OrderCancelRequestListOptions

    input OrderCancelRequestSortParameter {
        status: SortOrder
    }

    input RejectOrderCancelRequestInput {
        id: ID!
        rejectionReason: String!
    }

    input CancelWholeOrderInput {
        orderId: ID!
        reason: String!
    }

    extend type Query {
        orderCancelRequests(options: OrderCancelRequestListOptions): OrderCancelRequestList!
        orderCancelRequest(id: ID!): OrderCancelRequest
    }

    extend type Mutation {
        "Cancels the whole order"
        acceptOrderCancelRequest(id: ID!): OrderCancelRequest!
        rejectOrderCancelRequest(input: RejectOrderCancelRequestInput!): OrderCancelRequest!
        "Cancels a placed order that has not shipped, without a request from the customer"
        cancelWholeOrder(input: CancelWholeOrderInput!): Order!
    }
`;

export const shopApiExtensions = gql`
    ${commonApiExtensions}

    input RequestOrderCancelInput {
        orderId: ID!
        reason: String!
    }

    extend type Mutation {
        "Asks the store to cancel a placed order that has not shipped. One request per order"
        requestOrderCancel(input: RequestOrderCancelInput!): OrderCancelRequest!
    }
`;
