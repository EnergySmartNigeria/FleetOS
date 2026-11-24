import { ApiProperty } from '@nestjs/swagger';

export class JimiDeviceInfo {
    @ApiProperty({ example: '123456789012345' })
    imei: string;
    @ApiProperty({ example: 'Truck-01' })
    deviceName: string;
    @ApiProperty({ example: 'ABC-123' })
    plateNumber: string;
    @ApiProperty({ example: 'In Use' })
    status: string;
}

export class JimiLocationResponse {
    @ApiProperty({ example: '123456789012345' })
    imei: string;
    @ApiProperty({ example: 6.5244 })
    lat: number;
    @ApiProperty({ example: 3.3792 })
    lng: number;
    @ApiProperty({ example: 45 })
    speed: number;
    @ApiProperty({ example: 180 })
    course: number;
    @ApiProperty({ example: '2026-03-15 10:10:48' })
    gpsTime: string;
}

export class JimiObdData {
    @ApiProperty({ example: '123456789012345' })
    imei: string;
    @ApiProperty({ example: 12500.5, description: 'Actual vehicle meter mileage in KM' })
    odometerReading: number;
    @ApiProperty({ example: 500.25, description: 'Mileage counted specifically by the hardware tracker' })
    deviceAccumulatedMileage: number;
    @ApiProperty({ example: 'VIN1234567890' })
    vin: string;
}

export class JimiChildAccount {
    @ApiProperty({ example: 'sub_user_01' })
    userId: string;
    @ApiProperty({ example: 'Branch Managed' })
    nickName: string;
    @ApiProperty({ example: '111000' })
    permissions: string;
}

export class JimiHistoricalTrackPoint {
    @ApiProperty({ example: 6.5244 })
    lat: number;
    @ApiProperty({ example: 3.3792 })
    lng: number;
    @ApiProperty({ example: '2026-03-15 08:00:00' })
    gpsTime: string;
}

export class JimiMileageReportItem {
    @ApiProperty({ example: '123456789012345' })
    imei: string;
    @ApiProperty({ example: 150.25, description: 'Total mileage in KM for the period' })
    totalMileage: number;
}
