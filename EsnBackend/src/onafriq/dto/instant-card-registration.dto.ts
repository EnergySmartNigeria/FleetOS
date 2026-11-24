import { IsString, IsOptional, IsEmail, IsObject, ValidateNested, IsNumber } from 'class-validator';
import { Type } from 'class-transformer';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

class PhoneNumberDto {
    @ApiProperty({ example: '234', description: 'Country code for the phone number' })
    @IsString()
    countryCode: string;

    @ApiProperty({ example: '8012345678', description: 'Subscriber number' })
    @IsString()
    number: string;
}

export class InstantCardRegistrationDto {
    @ApiProperty({ example: 2147483647, description: 'Unique account ID for the instant card' })
    @IsNumber()
    accountId: number;

    @ApiProperty({ example: 'John', description: 'Cardholder first name' })
    @IsString()
    firstName: string;

    @ApiPropertyOptional({ example: 'Quincy', description: 'Cardholder middle name' })
    @IsOptional()
    @IsString()
    middleName?: string;

    @ApiProperty({ example: 'Doe', description: 'Cardholder last name' })
    @IsString()
    lastName: string;

    @ApiPropertyOptional({ example: 'Johnny', description: 'Preferred name to be printed on the card' })
    @IsOptional()
    @IsString()
    preferredName?: string;

    @ApiPropertyOptional({ example: 'ACC-999', description: 'Secondary account ID in external systems' })
    @IsOptional()
    @IsString()
    otherAccountId?: string;

    @ApiPropertyOptional({ example: 'Energy Smart', description: 'Secondary company name or brand' })
    @IsOptional()
    @IsString()
    otherCompanyName?: string;

    @ApiProperty({ example: '123 Main St', description: 'Primary residential or business address line' })
    @IsString()
    address1: string;

    @ApiPropertyOptional({ example: 'Apt 4B', description: 'Secondary address line' })
    @IsOptional()
    @IsString()
    address2?: string;

    @ApiPropertyOptional({ description: 'Tertiary address line' })
    @IsOptional()
    @IsString()
    address3?: string;

    @ApiProperty({ example: 'Lagos', description: 'City' })
    @IsString()
    city: string;

    @ApiProperty({ example: 'NG', description: 'Two-letter country code' })
    @IsString()
    country: string;

    @ApiProperty({ example: 'Lagos State', description: 'State, province, or region' })
    @IsString()
    stateRegion: string;

    @ApiProperty({ example: '100001', description: 'Postal or ZIP code' })
    @IsString()
    postalCode: string;

    @ApiProperty({ example: '1990-01-01', description: 'Date of birth in YYYY-MM-DD format' })
    @IsString()
    birthDate: string;

    @ApiProperty({
        example: 1,
        description: 'Type of identification document (e.g., 1 for Passport, 2 for Voter ID, 3 for Driver License)'
    })
    @IsNumber()
    idType: number;

    @ApiProperty({ example: 'A12345678', description: 'Identification document number' })
    @IsString()
    idValue: string;

    @ApiProperty({ type: PhoneNumberDto, description: 'Primary mobile phone number' })
    @IsObject()
    @ValidateNested()
    @Type(() => PhoneNumberDto)
    mobilePhoneNumber: PhoneNumberDto;

    @ApiPropertyOptional({ type: PhoneNumberDto, description: 'Alternative contact phone number' })
    @IsOptional()
    @IsObject()
    @ValidateNested()
    @Type(() => PhoneNumberDto)
    alternatePhoneNumber?: PhoneNumberDto;

    @ApiProperty({ example: 'john.doe@example.com', description: 'Primary email address' })
    @IsEmail()
    emailAddress: string;

    @ApiProperty({ example: 'DIRECT', description: 'Identifier for the source of the account' })
    @IsString()
    accountSource: string;

    @ApiPropertyOptional({ example: 1234, description: 'ID of the referring entity or user' })
    @IsOptional()
    @IsNumber()
    referredBy?: number;

    @ApiPropertyOptional({ example: 5678, description: 'ID of a sub-company if applicable' })
    @IsOptional()
    @IsNumber()
    subCompany?: number;

    @ApiPropertyOptional({ example: 'accountid', description: 'Comma-separated fields to return in the response' })
    @IsOptional()
    @IsString()
    return?: string;

    @ApiPropertyOptional({ example: 'SOL-123', description: 'Solicitor or distributor ID' })
    @IsOptional()
    @IsString()
    solId?: string;

    @ApiProperty({ example: '22222222222', description: 'Bank Verification Number (BVN) mandatory for many jurisdictions' })
    @IsString()
    bvn: string;
}
