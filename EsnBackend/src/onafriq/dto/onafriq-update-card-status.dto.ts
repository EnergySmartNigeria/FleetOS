import { IsString, Length } from 'class-validator';

export class OnafriqUpdateCardStatusDto {
    @IsString()
    @Length(4, 4)
    last4Digits: string;

    @IsString()
    mobilePhoneNumber: string;

    @IsString()
    newCardStatus: string;
}
