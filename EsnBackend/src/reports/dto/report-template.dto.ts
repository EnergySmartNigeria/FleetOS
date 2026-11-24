import { ApiProperty } from '@nestjs/swagger';

export class ReportTemplateDto {
    @ApiProperty({ example: 'fleet-overview' })
    id: string;

    @ApiProperty({ example: 'Fleet Overview Report' })
    name: string;

    @ApiProperty({ example: 'Comprehensive dashboard metrics and KPIs' })
    description: string;

    @ApiProperty({ example: 'Dashboard' })
    category: string;

    @ApiProperty({ example: '2024-01-15', nullable: true })
    lastGenerated: string | null;
}
