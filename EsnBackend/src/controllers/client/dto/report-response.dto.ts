import { ApiProperty } from '@nestjs/swagger';

export class ReportResponseDto {
    @ApiProperty({ example: 'string' })
    id: string;

    @ApiProperty({ example: 'Fleet Overview Report - 2026-04-01' })
    title: string;

    @ApiProperty({ example: 'fleet-overview' })
    type: string;

    @ApiProperty({ example: 'Dashboard' })
    category: string;

    @ApiProperty({ example: 'PDF' })
    format: string;

    @ApiProperty({ example: 'completed' })
    status: string;

    @ApiProperty({ example: 'https://storage.supabase.co/reports/demo.pdf' })
    url: string;

    @ApiProperty({ example: 0 })
    downloadCount: number;

    @ApiProperty({ example: 102400 })
    fileSizeBytes: number;

    @ApiProperty({ example: '2026-01-01' })
    dateFrom: string;

    @ApiProperty({ example: '2026-01-31' })
    dateTo: string;

    @ApiProperty({ example: '2026-04-10T11:41:25.272Z', nullable: true })
    scheduledAt: string | null;

    @ApiProperty({ example: 'string' })
    userId: string;

    @ApiProperty({ example: '2026-04-10T11:41:25.272Z' })
    createdAt: string;
}

export class ReportsDashboardResponseDto {
    @ApiProperty({ example: 125 })
    reportsGenerated: number;

    @ApiProperty({ example: 12 })
    reportsThisMonth: number;

    @ApiProperty({ example: 34 })
    totalDownloads: number;

    @ApiProperty({ example: 5 })
    scheduledReports: number;

    @ApiProperty({ example: 4 })
    scheduledActive: number;

    @ApiProperty({ example: 0.1524 })
    storageUsedGb: number;
}
