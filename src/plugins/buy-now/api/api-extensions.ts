import { gql } from 'graphql-tag';

export const shopApiExtensions = gql`
    extend type Mutation {
        buyNow(productVariantId: ID!, quantity: Int!): UpdateOrderItemsResult!
        cancelBuyNow: Order
    }
`;
