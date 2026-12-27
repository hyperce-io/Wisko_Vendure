import { bootstrap, runMigrations } from '@vendure/core';
import { PaymentResultConsumer } from './plugins/payment-gateway/payment-result.consumer';
import { config } from './vendure-config';

process.on('uncaughtException', (err) => {
    console.error('[UNCAUGHT EXCEPTION]', err.message, err.stack);
});
process.on('unhandledRejection', (reason) => {
    console.error('[UNHANDLED REJECTION]', reason);
});

runMigrations(config)
    .then(() => bootstrap(config))
    .then(app =>
        app
            .get(PaymentResultConsumer)
            .startConsuming()
            .catch(err => console.error('[PAYMENT RESULTS NOT CONSUMED]', err)),
    )
    .catch(err => {
        console.error('[BOOTSTRAP ERROR]', err);
        process.exit(1);
    });
