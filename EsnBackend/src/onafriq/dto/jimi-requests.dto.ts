import { IsString, IsNumber, IsOptional, IsEnum, IsEmail, Length, Matches } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class CreateChildAccountDto {
    @ApiProperty({ example: 'sub_account_01', description: 'Unique account ID (3-30 chars)' })
    @IsString()
    @Length(3, 30)
    account_id: string;

    @ApiProperty({ example: 'Branch Office B', description: 'Display name for the account' })
    @IsString()
    nick_name: string;

    @ApiProperty({ example: 2, description: '1 for Distributor, 2 for End User', enum: [1, 2] })
    @IsNumber()
    @IsEnum([1, 2])
    account_type: 1 | 2;

    @ApiProperty({ example: 'e10adc3949ba59abbe56e057f20f883e', description: 'MD5 hashed password' })
    @IsString()
    password_md5: string;

    @ApiProperty({ example: 'branch@example.com', description: 'Contact email' })
    @IsEmail()
    @IsOptional()
    email?: string;

    @ApiProperty({ example: '111000', description: '6-digit permission string' })
    @IsString()
    @Length(6, 6)
    @Matches(/^[01]{6}$/, { message: 'Permissions must be a 6-digit string of 0s and 1s' })
    @IsOptional()
    permissions?: string;
}

export class SendInstructionDto {
    @ApiProperty({ example: '123456789012345', description: 'Device IMEI' })
    @IsString()
    @Length(15, 15)
    imei: string;

    @ApiProperty({ example: 'DYD,000000#', description: 'Command content' })
    @IsString()
    content: string;
}

export class UpdateDeviceDto {
    @ApiProperty({ example: 'Truck-05', description: 'Vehicle display name' })
    @IsString()
    @IsOptional()
    vehicle_name?: string;

    @ApiProperty({ example: 'ABC-1234', description: 'Plate number' })
    @IsString()
    @IsOptional()
    vehicle_number?: string;

    @ApiProperty({ example: 'truck', description: 'Icon name (e.g., automobile, truck)' })
    @IsString()
    @IsOptional()
    vehicle_icon?: string;

    @ApiProperty({ example: 'John Doe', description: 'Driver name' })
    @IsString()
    @IsOptional()
    driver_name?: string;

    @ApiProperty({ example: 450.5, description: 'Current mileage in KM' })
    @IsNumber()
    @IsOptional()
    mileage?: number;

    @ApiProperty({ example: 10.5, description: 'Fuel efficiency baseline (L/100km) (oilWear)', required: false })
    @IsNumber()
    @IsOptional()
    oil_wear?: number;
}
