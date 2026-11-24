import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddCardVehicleAuditTrigger1760565600000 implements MigrationInterface {
    name = 'AddCardVehicleAuditTrigger1760565600000';

    public async up(queryRunner: QueryRunner): Promise<void> {
        // 1. Create the audit log table
        await queryRunner.query(`
            CREATE TABLE IF NOT EXISTS "card_vehicle_audit_log" (
                "id"             SERIAL        PRIMARY KEY,
                "cardId"         UUID          NOT NULL,
                "cardReference"  VARCHAR,
                "oldVehicleId"   UUID,
                "newVehicleId"   UUID,
                "changedAt"      TIMESTAMPTZ   NOT NULL DEFAULT NOW(),
                "changedBy"      TEXT
            )
        `);

        await queryRunner.query(`
            CREATE INDEX IF NOT EXISTS "IDX_card_audit_card_id"
            ON "card_vehicle_audit_log" ("cardId")
        `);

        // 2. Create the trigger function
        await queryRunner.query(`
            CREATE OR REPLACE FUNCTION fn_log_card_vehicle_changes()
            RETURNS TRIGGER AS $$
            BEGIN
                IF OLD."vehicleId" IS DISTINCT FROM NEW."vehicleId" THEN
                    INSERT INTO "card_vehicle_audit_log"
                        ("cardId", "cardReference", "oldVehicleId", "newVehicleId", "changedBy")
                    VALUES
                        (NEW.id, NEW."cardReference", OLD."vehicleId", NEW."vehicleId",
                         current_setting('application_name', true));
                END IF;
                RETURN NEW;
            END;
            $$ LANGUAGE plpgsql
        `);

        // 3. Attach the trigger to onafriq_cards
        await queryRunner.query(`
            DROP TRIGGER IF EXISTS trg_card_vehicle_audit ON "onafriq_cards"
        `);

        await queryRunner.query(`
            CREATE TRIGGER trg_card_vehicle_audit
            AFTER UPDATE ON "onafriq_cards"
            FOR EACH ROW
            EXECUTE FUNCTION fn_log_card_vehicle_changes()
        `);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`DROP TRIGGER IF EXISTS trg_card_vehicle_audit ON "onafriq_cards"`);
        await queryRunner.query(`DROP FUNCTION IF EXISTS fn_log_card_vehicle_changes()`);
        await queryRunner.query(`DROP TABLE IF EXISTS "card_vehicle_audit_log"`);
    }
}
