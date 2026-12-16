import { IsArray, IsEmail, IsNotEmpty, IsNumber, IsOptional, IsString, Min, MinLength } from 'class-validator';
import { Type } from 'class-transformer';
import { ApiProperty } from '@nestjs/swagger';

export class CreateCompanyDto {
    @ApiProperty({ example: 'Acme Corp Ltd', description: 'Legal name of the company' })
    @IsString()
    @IsNotEmpty()
    legalName: string;

    @ApiProperty({ example: 'admin@acme.com', description: 'Primary contact email for the company and initial login account' })
    @IsEmail()
    @IsNotEmpty()
    contactEmail: string;

    @ApiProperty({ example: '08012345678', description: 'Primary contact phone number for SMS fleet alerts', required: false })
    @IsOptional()
    @IsString()
    contactPhone?: string;

    @ApiProperty({ example: 'password123', description: 'Password for the initial company admin account, minimum 8 characters' })
    @IsString()
    @IsNotEmpty()
    @MinLength(8)
    password: string;

    @ApiProperty({ example: 10000, description: 'Predetermined low balance threshold per fuel card in NGN', required: false })
    @IsOptional()
    @Type(() => Number)
    @IsNumber()
    @Min(0)
    lowBalanceThreshold?: number;

    @ApiProperty({ enum: ['esn_partner', 'in_house', 'custom'], description: 'Preferred vehicle maintenance setup', required: false })
    @IsOptional()
    @IsString()
    maintenanceMode?: 'esn_partner' | 'in_house' | 'custom';

    @ApiProperty({ description: 'Selected ESN Maintenance Vendor ID when maintenanceMode is esn_partner', required: false })
    @IsOptional()
    @IsString()
    preferredMaintenanceVendorId?: string;

    @ApiProperty({ example: 'Automedics Limited', description: 'Preferred maintenance partner name (or In-House Workshop)', required: false })
    @IsOptional()
    @IsString()
    preferredMaintenancePartnerName?: string;

    @ApiProperty({ example: '+234 809 049 0490', description: 'Preferred maintenance partner or in-house workshop phone', required: false })
    @IsOptional()
    @IsString()
    preferredMaintenancePartnerPhone?: string;

    @ApiProperty({ example: 'fleet@automedicsafrica.com', description: 'Preferred maintenance partner or in-house workshop email', required: false })
    @IsOptional()
    @IsString()
    preferredMaintenancePartnerEmail?: string;

    @ApiProperty({ example: 'Plot 14 Ikeja Industrial Estate, Lagos', description: 'Preferred maintenance workshop address', required: false })
    @IsOptional()
    @IsString()
    preferredMaintenancePartnerAddress?: string;

    @ApiProperty({ example: ['Lagos', 'Abuja / FCT', 'Port Harcourt'], description: 'Operating regions/hubs for this client company', required: false })
    @IsOptional()
    @IsArray()
    @IsString({ each: true })
    regions?: string[];

    @ApiProperty({ enum: ['FLEETOS', 'FLEETOS_LITE'], description: 'Product tier: FleetOS Full Suite or FleetOS Lite (Telemetry-Only)', required: false })
    @IsOptional()
    @IsString()
    productTier?: 'FLEETOS' | 'FLEETOS_LITE';
}
