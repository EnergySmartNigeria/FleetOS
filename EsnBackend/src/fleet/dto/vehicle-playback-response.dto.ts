import { ApiProperty } from '@nestjs/swagger';

export class TrackPointDto {
    @ApiProperty({ example: 6.59388, description: 'Latitude coordinate' })
    lat: number;

    @ApiProperty({ example: 3.344664, description: 'Longitude coordinate' })
    lng: number;

    @ApiProperty({ example: '2026-04-13 10:55:05', description: 'GPS reporting time (Jimi format: YYYY-MM-DD HH:mm:ss)' })
    gpsTime: string;

    @ApiProperty({ example: 285, description: 'Direction/Heading in degrees' })
    direction: number;

    @ApiProperty({ example: 33, description: 'Current speed in km/h' })
    gpsSpeed: number;

    @ApiProperty({ example: 'ON', description: 'Ignition status' })
    ignition: string;

    @ApiProperty({ example: 'ON', description: 'ACC status' })
    accStatus: string;

    @ApiProperty({ example: 20, description: 'Number of satellites visible' })
    satellite?: number;

    @ApiProperty({ example: 0, description: 'GPS Mode' })
    gpsMode?: number;

    @ApiProperty({ example: 127779.87, description: 'Odometer reading in KM at this telemetry point', required: false })
    mileage?: number | null;
}

export class VehiclePlaybackResponseDto {
    @ApiProperty({ example: '861234567890123', description: 'Device IMEI' })
    imei: string;

    @ApiProperty({ type: [TrackPointDto], description: 'List of GPS breadcrumbs' })
    points: TrackPointDto[];

    @ApiProperty({ example: 12450.5, description: 'Current odometer reading in KM', required: false })
    currentMileage?: number;

    @ApiProperty({ example: 'LND-123-AB', description: 'Vehicle plate number' })
    plateNumber: string;
}
