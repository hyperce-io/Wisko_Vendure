import {MigrationInterface, QueryRunner} from "typeorm";

export class GiftCards1797332142737 implements MigrationInterface {

   public async up(queryRunner: QueryRunner): Promise<any> {
        await queryRunner.query(`CREATE TABLE "gift_card_transaction" ("createdAt" TIMESTAMP NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP NOT NULL DEFAULT now(), "type" character varying NOT NULL, "note" text, "id" SERIAL NOT NULL, "giftCardId" integer NOT NULL, "orderId" integer, "paymentId" integer, "amount" integer NOT NULL, "balanceAfter" integer NOT NULL, CONSTRAINT "PK_cfb5b4ba5447a507aef87d73fe7" PRIMARY KEY ("id"))`, undefined);
        await queryRunner.query(`CREATE INDEX "IDX_e730c55eb01ed58cc9ee65ac14" ON "gift_card_transaction" ("giftCardId") `, undefined);
        await queryRunner.query(`CREATE TABLE "gift_card" ("createdAt" TIMESTAMP NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP NOT NULL DEFAULT now(), "codeHash" character varying NOT NULL, "codeLast4" character varying NOT NULL, "currencyCode" character varying NOT NULL, "status" character varying NOT NULL, "expiresAt" TIMESTAMP NOT NULL, "recipientName" character varying, "recipientEmail" character varying NOT NULL, "message" text, "id" SERIAL NOT NULL, "channelId" integer NOT NULL, "orderId" integer, "orderLineId" integer, "initialValue" integer NOT NULL, "balance" integer NOT NULL, "purchaserId" integer, CONSTRAINT "PK_af4e338d2d41035042843ad641f" PRIMARY KEY ("id"))`, undefined);
        await queryRunner.query(`CREATE UNIQUE INDEX "IDX_36892df95f9f8a22a0409002ff" ON "gift_card" ("codeHash") `, undefined);
        await queryRunner.query(`CREATE INDEX "IDX_6d344abc007baff68ce56732ce" ON "gift_card" ("channelId") `, undefined);
        await queryRunner.query(`ALTER TABLE "order_line" ADD "customFieldsGiftcardrecipientname" character varying(255)`, undefined);
        await queryRunner.query(`ALTER TABLE "order_line" ADD "customFieldsGiftcardrecipientemail" character varying(255)`, undefined);
        await queryRunner.query(`ALTER TABLE "order_line" ADD "customFieldsGiftcardmessage" text`, undefined);
        await queryRunner.query(`ALTER TABLE "product_variant" ADD "customFieldsIsgiftcard" boolean NOT NULL DEFAULT false`, undefined);
        await queryRunner.query(`ALTER TABLE "gift_card_transaction" ADD CONSTRAINT "FK_e730c55eb01ed58cc9ee65ac14c" FOREIGN KEY ("giftCardId") REFERENCES "gift_card"("id") ON DELETE CASCADE ON UPDATE NO ACTION`, undefined);
        await queryRunner.query(`ALTER TABLE "gift_card_transaction" ADD CONSTRAINT "FK_dcf5cdacc114ba5087eda7c4317" FOREIGN KEY ("orderId") REFERENCES "order"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`, undefined);
        await queryRunner.query(`ALTER TABLE "gift_card_transaction" ADD CONSTRAINT "FK_4306026df2b6e2cb01411258579" FOREIGN KEY ("paymentId") REFERENCES "payment"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`, undefined);
        await queryRunner.query(`ALTER TABLE "gift_card" ADD CONSTRAINT "FK_6d344abc007baff68ce56732cea" FOREIGN KEY ("channelId") REFERENCES "channel"("id") ON DELETE CASCADE ON UPDATE NO ACTION`, undefined);
        await queryRunner.query(`ALTER TABLE "gift_card" ADD CONSTRAINT "FK_97f44262644702b50309d9dc8b2" FOREIGN KEY ("orderId") REFERENCES "order"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`, undefined);
        await queryRunner.query(`ALTER TABLE "gift_card" ADD CONSTRAINT "FK_35cab0c6f8afac46dd0711a4658" FOREIGN KEY ("orderLineId") REFERENCES "order_line"("id") ON DELETE SET NULL ON UPDATE NO ACTION`, undefined);
        await queryRunner.query(`ALTER TABLE "gift_card" ADD CONSTRAINT "FK_a06241ec1ed27b82bab7d612af1" FOREIGN KEY ("purchaserId") REFERENCES "customer"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`, undefined);
   }

   public async down(queryRunner: QueryRunner): Promise<any> {
        await queryRunner.query(`ALTER TABLE "gift_card" DROP CONSTRAINT "FK_a06241ec1ed27b82bab7d612af1"`, undefined);
        await queryRunner.query(`ALTER TABLE "gift_card" DROP CONSTRAINT "FK_35cab0c6f8afac46dd0711a4658"`, undefined);
        await queryRunner.query(`ALTER TABLE "gift_card" DROP CONSTRAINT "FK_97f44262644702b50309d9dc8b2"`, undefined);
        await queryRunner.query(`ALTER TABLE "gift_card" DROP CONSTRAINT "FK_6d344abc007baff68ce56732cea"`, undefined);
        await queryRunner.query(`ALTER TABLE "gift_card_transaction" DROP CONSTRAINT "FK_4306026df2b6e2cb01411258579"`, undefined);
        await queryRunner.query(`ALTER TABLE "gift_card_transaction" DROP CONSTRAINT "FK_dcf5cdacc114ba5087eda7c4317"`, undefined);
        await queryRunner.query(`ALTER TABLE "gift_card_transaction" DROP CONSTRAINT "FK_e730c55eb01ed58cc9ee65ac14c"`, undefined);
        await queryRunner.query(`ALTER TABLE "product_variant" DROP COLUMN "customFieldsIsgiftcard"`, undefined);
        await queryRunner.query(`ALTER TABLE "order_line" DROP COLUMN "customFieldsGiftcardmessage"`, undefined);
        await queryRunner.query(`ALTER TABLE "order_line" DROP COLUMN "customFieldsGiftcardrecipientemail"`, undefined);
        await queryRunner.query(`ALTER TABLE "order_line" DROP COLUMN "customFieldsGiftcardrecipientname"`, undefined);
        await queryRunner.query(`DROP INDEX "public"."IDX_6d344abc007baff68ce56732ce"`, undefined);
        await queryRunner.query(`DROP INDEX "public"."IDX_36892df95f9f8a22a0409002ff"`, undefined);
        await queryRunner.query(`DROP TABLE "gift_card"`, undefined);
        await queryRunner.query(`DROP INDEX "public"."IDX_e730c55eb01ed58cc9ee65ac14"`, undefined);
        await queryRunner.query(`DROP TABLE "gift_card_transaction"`, undefined);
   }

}
