import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { DataSource } from 'typeorm';

@Injectable()
export class AiSchemaService implements OnModuleInit {
    private readonly logger = new Logger(AiSchemaService.name);

    constructor(private readonly dataSource: DataSource) {}

    async onModuleInit(): Promise<void> {
        try {
            // Non-destructive additive DDL (never DROP COLUMN)
            await this.dataSource.query(`
                ALTER TABLE companies
                ADD COLUMN IF NOT EXISTS "aiCreditsBalance" integer NOT NULL DEFAULT 0,
                ADD COLUMN IF NOT EXISTS "aiCreditsTotalPurchased" integer NOT NULL DEFAULT 0,
                ADD COLUMN IF NOT EXISTS "aiByokEnabled" boolean NOT NULL DEFAULT false,
                ADD COLUMN IF NOT EXISTS "aiByokEncryptedKey" text NULL,
                ADD COLUMN IF NOT EXISTS "aiByokKeyLast4" varchar(16) NULL;
            `);

            await this.dataSource.query(`
                CREATE TABLE IF NOT EXISTS ai_agent_proposals (
                    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
                    "companyId" uuid NOT NULL,
                    "agentName" varchar(64) NOT NULL,
                    severity varchar(16) NOT NULL DEFAULT 'MEDIUM',
                    title varchar(255) NOT NULL,
                    summary text NOT NULL,
                    evidence jsonb NULL,
                    "proposedAction" jsonb NULL,
                    status varchar(24) NOT NULL DEFAULT 'PENDING',
                    "decidedByUserId" uuid NULL,
                    "decidedAt" timestamp NULL,
                    "createdAt" timestamp NOT NULL DEFAULT now()
                );
            `);
            await this.dataSource.query(`
                CREATE INDEX IF NOT EXISTS "IDX_ai_agent_proposals_company"
                ON ai_agent_proposals ("companyId", status, "createdAt" DESC);
            `);

            await this.dataSource.query(`
                CREATE TABLE IF NOT EXISTS ai_usage_logs (
                    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
                    "companyId" uuid NOT NULL,
                    "userId" uuid NULL,
                    "agentName" varchar(64) NOT NULL,
                    model varchar(64) NOT NULL,
                    "inputTokens" integer NOT NULL DEFAULT 0,
                    "outputTokens" integer NOT NULL DEFAULT 0,
                    "creditsDeducted" integer NOT NULL DEFAULT 0,
                    "usedByok" boolean NOT NULL DEFAULT false,
                    "estimatedCostUsd" decimal(10,6) NOT NULL DEFAULT 0,
                    "createdAt" timestamp NOT NULL DEFAULT now()
                );
            `);
            await this.dataSource.query(`
                CREATE INDEX IF NOT EXISTS "IDX_ai_usage_logs_company"
                ON ai_usage_logs ("companyId", "createdAt" DESC);
            `);

            await this.dataSource.query(`
                CREATE TABLE IF NOT EXISTS ai_credit_requests (
                    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
                    "companyId" uuid NOT NULL,
                    "requestedByUserId" uuid NOT NULL,
                    "packCode" varchar(32) NOT NULL,
                    credits integer NOT NULL,
                    "amountNgn" numeric(12,2) NOT NULL,
                    "paymentMethod" varchar(24) NOT NULL,
                    reference varchar(128) NULL,
                    "receiptUrl" text NULL,
                    status varchar(24) NOT NULL DEFAULT 'PENDING',
                    "reviewedByAdminId" uuid NULL,
                    "reviewedAt" timestamp NULL,
                    "createdAt" timestamp NOT NULL DEFAULT now()
                );
            `);
            await this.dataSource.query(`
                CREATE INDEX IF NOT EXISTS "IDX_ai_credit_requests_company"
                ON ai_credit_requests ("companyId", status, "createdAt" DESC);
            `);

            this.logger.log('AI Agents schema verified/initialized safely.');
        } catch (err: any) {
            this.logger.error(`AI Agents schema init error: ${err?.message}`);
        }
    }
}
