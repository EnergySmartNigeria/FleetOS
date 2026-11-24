import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsNumber, IsDateString, ValidateNested } from 'class-validator';
import { Type } from 'class-transformer';

export class TelemetrySnapshotDto {
    @ApiProperty({ description: 'Total odometer reading in kilometers', example: 125000.5 })
    @IsNotEmpty()
    @IsNumber()
    odometerReading: number;

    @ApiProperty({ description: 'Remaining fuel in liters', example: 45.2 })
    @IsNotEmpty()
    @IsNumber()
    remainingFuel: number;

    @ApiProperty({ description: 'Current speed in km/h', example: 45.5 })
    @IsNotEmpty()
    @IsNumber()
    currentSpeed: number;

    @ApiProperty({ description: 'Current engine RPM', example: 2200 })
    @IsNotEmpty()
    @IsNumber()
    currentRPM: number;

    @ApiProperty({ description: 'The timestamp of the report', example: '2026-06-02T01:45:00.000Z' })
    @IsNotEmpty()
    @IsDateString()
    dataReportTime: string;
}

export class CalculateFuelConsumptionDto {
    @ApiProperty({ type: TelemetrySnapshotDto, description: 'First (older) telemetry snapshot' })
    @IsNotEmpty()
    @ValidateNested()
    @Type(() => TelemetrySnapshotDto)
    snapshotA: TelemetrySnapshotDto;

    @ApiProperty({ type: TelemetrySnapshotDto, description: 'Second (newer) telemetry snapshot' })
    @IsNotEmpty()
    @ValidateNested()
    @Type(() => TelemetrySnapshotDto)
    snapshotB: TelemetrySnapshotDto;
}

export class FuelConsumptionResultDto {
    @ApiProperty({ description: 'Calculated fuel consumption value (or null if refuel/off)', example: 8.5, nullable: true })
    consumption: number | null;

    @ApiProperty({ description: 'The calculation method used ("L/100KM" or "L/Hour" or null)', example: 'L/100KM', nullable: true })
    method: 'L/100KM' | 'L/Hour' | null;

    @ApiProperty({ description: 'Whether this interval represents a refuel event (> 1L increase)', example: false })
    isRefuelEvent: boolean;

    @ApiProperty({ description: 'Whether the calculated consumption is an anomaly (>30 L/100KM or >5 L/Hour)', example: false })
    isAnomaly: boolean;
}
