import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddObdFieldsToVehiclesAndTelemetry1744118400000 implements MigrationInterface {
    name = 'AddObdFieldsToVehiclesAndTelemetry1744118400000';

    public async up(queryRunner: QueryRunner): Promise<void> {
        // vehicles table
        await queryRunner.query(`ALTER TABLE "vehicles" ADD COLUMN IF NOT EXISTS "timeSinceEngineStart" float`);
        await queryRunner.query(`ALTER TABLE "vehicles" ADD COLUMN IF NOT EXISTS "airFlow" float`);
        await queryRunner.query(`ALTER TABLE "vehicles" ADD COLUMN IF NOT EXISTS "intakeAirTemp" float`);
        await queryRunner.query(`ALTER TABLE "vehicles" ADD COLUMN IF NOT EXISTS "acceleratorPedalPosition" float`);
        await queryRunner.query(`ALTER TABLE "vehicles" ADD COLUMN IF NOT EXISTS "relativeThrottleOpening" float`);
        await queryRunner.query(`ALTER TABLE "vehicles" ADD COLUMN IF NOT EXISTS "absoluteThrottleOpening" float`);

        // telemetry_logs table
        await queryRunner.query(`ALTER TABLE "telemetry_logs" ADD COLUMN IF NOT EXISTS "timeSinceEngineStart" decimal(10,2)`);
        await queryRunner.query(`ALTER TABLE "telemetry_logs" ADD COLUMN IF NOT EXISTS "airFlow" decimal(10,2)`);
        await queryRunner.query(`ALTER TABLE "telemetry_logs" ADD COLUMN IF NOT EXISTS "intakeAirTemp" decimal(10,2)`);
        await queryRunner.query(`ALTER TABLE "telemetry_logs" ADD COLUMN IF NOT EXISTS "acceleratorPedalPosition" decimal(10,2)`);
        await queryRunner.query(`ALTER TABLE "telemetry_logs" ADD COLUMN IF NOT EXISTS "relativeThrottleOpening" decimal(10,2)`);
        await queryRunner.query(`ALTER TABLE "telemetry_logs" ADD COLUMN IF NOT EXISTS "absoluteThrottleOpening" decimal(10,2)`);

        // safety_incidents: add ENGINE_OVERHEATING enum value
        await queryRunner.query(`ALTER TYPE "safety_incidents_type_enum" ADD VALUE IF NOT EXISTS 'Engine Overheating'`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        // telemetry_logs
        await queryRunner.query(`ALTER TABLE "telemetry_logs" DROP COLUMN IF EXISTS "absoluteThrottleOpening"`);
        await queryRunner.query(`ALTER TABLE "telemetry_logs" DROP COLUMN IF EXISTS "relativeThrottleOpening"`);
        await queryRunner.query(`ALTER TABLE "telemetry_logs" DROP COLUMN IF EXISTS "acceleratorPedalPosition"`);
        await queryRunner.query(`ALTER TABLE "telemetry_logs" DROP COLUMN IF EXISTS "intakeAirTemp"`);
        await queryRunner.query(`ALTER TABLE "telemetry_logs" DROP COLUMN IF EXISTS "airFlow"`);
        await queryRunner.query(`ALTER TABLE "telemetry_logs" DROP COLUMN IF EXISTS "timeSinceEngineStart"`);

        // vehicles
        await queryRunner.query(`ALTER TABLE "vehicles" DROP COLUMN IF EXISTS "absoluteThrottleOpening"`);
        await queryRunner.query(`ALTER TABLE "vehicles" DROP COLUMN IF EXISTS "relativeThrottleOpening"`);
        await queryRunner.query(`ALTER TABLE "vehicles" DROP COLUMN IF EXISTS "acceleratorPedalPosition"`);
        await queryRunner.query(`ALTER TABLE "vehicles" DROP COLUMN IF EXISTS "intakeAirTemp"`);
        await queryRunner.query(`ALTER TABLE "vehicles" DROP COLUMN IF EXISTS "airFlow"`);
        await queryRunner.query(`ALTER TABLE "vehicles" DROP COLUMN IF EXISTS "timeSinceEngineStart"`);

        // Note: PostgreSQL does not support DROP VALUE from an enum.
        // To revert the enum change, recreate the type manually if needed.
    }
}
