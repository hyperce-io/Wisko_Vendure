import { graphql } from '@/gql';

export const getGiftCardListQuery = graphql(`
    query GetGiftCards($options: GiftCardListOptions) {
        giftCards(options: $options) {
            items {
                id
                createdAt
                codeLast4
                currencyCode
                initialValue
                balance
                status
                expiresAt
                recipientEmail
                order {
                    id
                    code
                }
            }
            totalItems
        }
    }
`);

export const getGiftCardDetailQuery = graphql(`
    query GetGiftCard($id: ID!) {
        giftCard(id: $id) {
            id
            createdAt
            codeLast4
            currencyCode
            initialValue
            balance
            status
            expiresAt
            recipientName
            recipientEmail
            message
            order {
                id
                code
            }
            purchaser {
                id
                firstName
                lastName
                emailAddress
            }
            transactions {
                id
                createdAt
                type
                amount
                balanceAfter
                order {
                    id
                    code
                }
            }
        }
    }
`);

export const blockGiftCardMutation = graphql(`
    mutation BlockGiftCard($id: ID!) {
        blockGiftCard(id: $id) {
            id
            status
        }
    }
`);

export const unblockGiftCardMutation = graphql(`
    mutation UnblockGiftCard($id: ID!) {
        unblockGiftCard(id: $id) {
            id
            status
        }
    }
`);

export const replaceGiftCardCodeMutation = graphql(`
    mutation ReplaceGiftCardCode($id: ID!) {
        replaceGiftCardCode(id: $id) {
            id
            codeLast4
        }
    }
`);
