import { ApiProperty } from '@nestjs/swagger';
import { Vehicle } from '../entities/vehicle.entity';
import { OnafriqCard } from '../../onafriq/entities/onafriq-card.entity';
import { CardBalanceResponseDto } from '../../onafriq/dto/onafriq-response.dto';
import { VehicleLocationResponseDto } from './vehicle-response.dto';
import { Transaction } from '../../transactions/entities/transaction.entity';
import { TelemetryAlarm } from '../entities/telemetry-alarm.entity';
import { Trip } from '../../trips/entities/trip.entity';
import { OdometerReading } from '../../trips/entities/odometer-reading.entity';

export class VehicleDashboardResponseDto {
    @ApiProperty({ type: Vehicle })
    vehicle: Vehicle;

    @ApiProperty({ type: OnafriqCard, nullable: true })
    card: OnafriqCard | null;

    @ApiProperty({ type: CardBalanceResponseDto, nullable: true })
    balance: CardBalanceResponseDto | null;

    @ApiProperty({ type: [Transaction] })
    transactions: Transaction[];

    @ApiProperty({ type: VehicleLocationResponseDto, nullable: true })
    location: VehicleLocationResponseDto | null;

    @ApiProperty({ type: [TelemetryAlarm] })
    recentAlarms: TelemetryAlarm[];

    @ApiProperty({ type: [Trip] })
    recentTrips: Trip[];

    @ApiProperty({ type: [OdometerReading] })
    odometerHistory: OdometerReading[];
}
