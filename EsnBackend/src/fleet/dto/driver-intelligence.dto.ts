import { ApiProperty } from '@nestjs/swagger';

export class DriverIntelligenceItemDto {
    @ApiProperty()
    id: string;

    @ApiProperty()
    initials: string;

    @ApiProperty()
    name: string;

    @ApiProperty()
    vehiclePlate: string;

    @ApiProperty({ required: false, nullable: true })
    efficiency: number | null;

    @ApiProperty()
    harshBraking: number;

    @ApiProperty()
    idlingMin: number;

    @ApiProperty({ required: false, nullable: true })
    consumption: number | null;

    @ApiProperty({ required: false })
    hasIot?: boolean;

    @ApiProperty()
    score: number;

    @ApiProperty()
    trainingStatus: string;

    @ApiProperty({ required: false })
    enrollmentReason?: string;
}

export class EnrolDriversDto {
    @ApiProperty({ type: [String] })
    driverIds: string[];
}

export class DriverIntelligenceResponseDto {
    @ApiProperty()
    averageDriverScore: number;

    @ApiProperty()
    flaggedDriversCount: number;

    @ApiProperty()
    totalDriversCount: number;

    @ApiProperty()
    estimatedMonthlyWaste: number;

    @ApiProperty({ type: [DriverIntelligenceItemDto] })
    drivers: DriverIntelligenceItemDto[];
}
