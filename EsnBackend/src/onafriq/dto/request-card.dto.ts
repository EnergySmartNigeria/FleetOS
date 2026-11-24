import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsObject, IsOptional, IsString, IsNotEmpty, ValidateNested, IsNumber, IsEmail } from 'class-validator';
import { Type } from 'class-transformer';

export class CardPrintDetailsDto {
    @ApiProperty({ example: 'John', description: 'First name of the cardholder' })
    @IsString()
    @IsNotEmpty()
    firstName: string;

    @ApiProperty({ example: 'Doe', description: 'Last name of the cardholder' })
    @IsString()
    @IsNotEmpty()
    lastName: string;

    @ApiProperty({ example: '1990-01-01', description: 'Date of birth in YYYY-MM-DD format' })
    @IsString()
    @IsNotEmpty()
    birthDate: string;

    @ApiProperty({ example: 'john.doe@example.com', description: 'Contact email address' })
    @IsEmail()
    @IsNotEmpty()
    emailAddress: string;

    @ApiProperty({ example: '+2348012345678', description: 'Mobile phone number including country code' })
    @IsString()
    @IsNotEmpty()
    mobilePhoneNumber: string;

    @ApiProperty({
        example: 1,
        description: 'Type of identification document (e.g., 1 for Passport, 2 for Voter ID, 3 for Driver License)'
    })
    @IsNumber()
    @IsNotEmpty()
    idType: number;

    @ApiProperty({ example: 'A12345678', description: 'Identification document number' })
    @IsString()
    @IsNotEmpty()
    idValue: string;

    @ApiProperty({ example: 'LND-123-AB', description: 'Vehicle plate number associated with the card' })
    @IsString()
    @IsNotEmpty()
    plateNumber: string;

    @ApiProperty({ example: 'NG', description: 'Two-letter country code' })
    @IsString()
    @IsNotEmpty()
    country: string;

    @ApiProperty({ example: 'Lagos', description: 'State or region' })
    @IsString()
    @IsNotEmpty()
    stateRegion: string;

    @ApiProperty({ example: 'ikeja', description: 'City' })
    @IsString()
    @IsNotEmpty()
    city: string;

    @ApiProperty({ example: '123 Main St', description: 'Primary residential address' })
    @IsString()
    @IsNotEmpty()
    address1: string;
}

export class RequestCardDto {
    @ApiProperty({ description: 'The ID of the company this card belongs to', example: 'uuid-company-id' })
    @IsString()
    @IsNotEmpty()
    companyId: string;

    @ApiPropertyOptional({ description: 'The Onafriq account ID (CID) if already known' })
    @IsOptional()
    @IsString()
    cid?: string;

    @ApiPropertyOptional({ description: 'The contract ID associated with this card' })
    @IsOptional()
    @IsString()
    contractId?: string;

    @ApiPropertyOptional({
        description: 'Detailed information for the card request',
        type: CardPrintDetailsDto
    })
    @IsObject()
    @IsOptional()
    @ValidateNested()
    @Type(() => CardPrintDetailsDto)
    printDetails?: CardPrintDetailsDto;
}
