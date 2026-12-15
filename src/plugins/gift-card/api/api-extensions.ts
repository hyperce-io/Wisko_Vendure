import { gql } from 'graphql-tag';

const commonApiExtensions = gql`
    enum GiftCardStatus {
        ACTIVE
        BLOCKED
        USED
        EXPIRED
        CANCELLED
    }
`;

export const shopApiExtensions = gql`
    ${commonApiExtensions}

    type GiftCardBalance {
        last4: String!
        balance: Money!
        currencyCode: CurrencyCode!
        expiresAt: DateTime!
        status: GiftCardStatus!
    }

    extend type Query {
        giftCardBalance(code: String!): GiftCardBalance!
    }
`;

export const adminApiExtensions = gql`
    ${commonApiExtensions}

    enum GiftCardTransactionType {
        ISSUED
        REDEEMED
        RELEASED
        REFUNDED
        EXPIRED
        CANCELLED
    }

    type GiftCardTransaction implements Node {
        id: ID!
        createdAt: DateTime!
        type: GiftCardTransactionType!
        amount: Money!
        balanceAfter: Money!
        order: Order
    }

    type GiftCard implements Node {
        id: ID!
        createdAt: DateTime!
        updatedAt: DateTime!
        codeLast4: String!
        currencyCode: CurrencyCode!
        initialValue: Money!
        balance: Money!
        status: GiftCardStatus!
        expiresAt: DateTime!
        recipientName: String
        recipientEmail: String!
        message: String
        order: Order
        purchaser: Customer
        transactions: [GiftCardTransaction!]!
    }

    type GiftCardList implements PaginatedList {
        items: [GiftCard!]!
        totalItems: Int!
    }

    input GiftCardListOptions

    extend type Query {
        giftCards(options: GiftCardListOptions): GiftCardList!
        giftCard(id: ID!): GiftCard
    }

    extend type Mutation {
        blockGiftCard(id: ID!): GiftCard!
        unblockGiftCard(id: ID!): GiftCard!
        "Replaces the card's code and e-mails the new one to the recipient; the old code stops working."
        replaceGiftCardCode(id: ID!): GiftCard!
    }
`;
