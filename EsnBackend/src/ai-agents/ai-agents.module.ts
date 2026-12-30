import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AiAgentProposal } from './entities/ai-agent-proposal.entity';
import { AiUsageLog } from './entities/ai-usage-log.entity';
import { AiCreditRequest } from './entities/ai-credit-request.entity';
import { AiSchemaService } from './ai-schema.service';
import { AiBillingService } from './ai-billing.service';
import { AiClaudeService } from './ai-claude.service';
import { AiMultimodalService } from './ai-multimodal.service';
import { MultimodalPipelineService } from './multimodal-pipeline.service';
import { AiAgentsService } from './ai-agents.service';
import { AiAgentsController } from './ai-agents.controller';
import { AiAdminController } from './ai-admin.controller';
import { Company } from '../users/entities/company.entity';
import { Vehicle } from '../fleet/entities/vehicle.entity';
import { WorkOrder } from '../fleet/entities/work-order.entity';
import { TelemetryAlarm } from '../fleet/entities/telemetry-alarm.entity';
import { SafetyIncident } from '../fleet/entities/safety-incident.entity';
import { Driver } from '../fleet/entities/driver.entity';
import { OnafriqCard } from '../onafriq/entities/onafriq-card.entity';
import { Trip } from '../trips/entities/trip.entity';
import { Transaction } from '../transactions/entities/transaction.entity';
import { FuelTransaction } from '../transactions/entities/fuel-transaction.entity';
import { EmailModule } from '../email/email.module';

@Module({
    imports: [
        TypeOrmModule.forFeature([
            AiAgentProposal,
            AiUsageLog,
            AiCreditRequest,
            Company,
            Vehicle,
            WorkOrder,
            TelemetryAlarm,
            SafetyIncident,
            Driver,
            OnafriqCard,
            Trip,
            Transaction,
            FuelTransaction,
        ]),
        EmailModule,
    ],
    controllers: [AiAgentsController, AiAdminController],
    providers: [
        AiSchemaService,
        AiBillingService,
        AiClaudeService,
        AiMultimodalService,
        MultimodalPipelineService,
        AiAgentsService,
    ],
    exports: [AiAgentsService, AiBillingService, AiClaudeService, AiMultimodalService, MultimodalPipelineService],
})
export class AiAgentsModule {}
