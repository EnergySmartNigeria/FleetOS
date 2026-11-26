import { ApiProperty } from '@nestjs/swagger';
import { IsString, IsNotEmpty, IsOptional, IsEmail, IsBoolean } from 'class-validator';

export class CreateDriverDto {
    @ApiProperty({ example: 'John' })
    @IsString()
    @IsNotEmpty()
    firstName: string;

    @ApiProperty({ example: 'Doe' })
    @IsString()
    @IsNotEmpty()
    lastName: string;

    @ApiProperty({ example: 'john.doe@example.com' })
    @IsEmail()
    @IsNotEmpty()
    email: string;

    @ApiProperty({ example: '+2348012345678' })
    @IsString()
    @IsNotEmpty()
    phoneNumber: string;

    @ApiProperty({ example: 'A1234567' })
    @IsString()
    @IsNotEmpty()
    licenseNumber: string;

    @ApiProperty({ example: '2027-06-30', required: false })
    @IsString()
    @IsOptional()
    licenseExpiry?: string;

    @ApiProperty({ example: 'EMP-0412', required: false })
    @IsString()
    @IsOptional()
    staffId?: string;

    @ApiProperty({ example: 'Lagos', required: false })
    @IsString()
    @IsOptional()
    region?: string;

    @ApiProperty({ example: false, required: false })
    @IsBoolean()
    @IsOptional()
    isPoolDriver?: boolean;

    @ApiProperty({ example: 'uuid-of-company' })
    @IsString()
    @IsOptional()
    companyId?: string;
}

export class UpdateDriverDto {
    @ApiProperty({ example: 'John', required: false })
    @IsString()
    @IsOptional()
    firstName?: string;

    @ApiProperty({ example: 'Doe', required: false })
    @IsString()
    @IsOptional()
    lastName?: string;

    @ApiProperty({ example: 'john.doe@example.com', required: false })
    @IsEmail()
    @IsOptional()
    email?: string;

    @ApiProperty({ example: '+2348012345678', required: false })
    @IsString()
    @IsOptional()
    phoneNumber?: string;

    @ApiProperty({ example: 'A1234567', required: false })
    @IsString()
    @IsOptional()
    licenseNumber?: string;

    @ApiProperty({ example: '2027-06-30', required: false })
    @IsString()
    @IsOptional()
    licenseExpiry?: string;

    @ApiProperty({ example: 'EMP-0412', required: false })
    @IsString()
    @IsOptional()
    staffId?: string;

    @ApiProperty({ example: 'Lagos', required: false })
    @IsString()
    @IsOptional()
    region?: string;

    @ApiProperty({ example: false, required: false })
    @IsBoolean()
    @IsOptional()
    isPoolDriver?: boolean;
}
