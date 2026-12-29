import {MigrationInterface, QueryRunner} from "typeorm";

export class OrderCancelRequest1798535403793 implements MigrationInterface {

   public async up(queryRunner: QueryRunner): Promise<any> {
        await queryRunner.query(`CREATE TABLE "order_cancel_request" ("createdAt" TIMESTAMP NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP NOT NULL DEFAULT now(), "reason" text NOT NULL, "status" character varying NOT NULL DEFAULT 'REQUESTED', "rejectionReason" text, "id" SERIAL NOT NULL, "orderId" integer NOT NULL, CONSTRAINT "REL_9107979d627d535e7774ffee75" UNIQUE ("orderId"), CONSTRAINT "PK_3be09cce442f32f38bdb4c8de40" PRIMARY KEY ("id"))`, undefined);
        await queryRunner.query(`ALTER TABLE "order_cancel_request" ADD CONSTRAINT "FK_9107979d627d535e7774ffee758" FOREIGN KEY ("orderId") REFERENCES "order"("id") ON DELETE CASCADE ON UPDATE NO ACTION`, undefined);
   }

   public async down(queryRunner: QueryRunner): Promise<any> {
        await queryRunner.query(`ALTER TABLE "order_cancel_request" DROP CONSTRAINT "FK_9107979d627d535e7774ffee758"`, undefined);
        await queryRunner.query(`DROP TABLE "order_cancel_request"`, undefined);
   }

}
