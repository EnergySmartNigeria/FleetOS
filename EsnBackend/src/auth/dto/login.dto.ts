import { IsEmail, IsNotEmpty, IsOptional, IsString } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class LoginDto {
  @ApiProperty({ example: 'user@example.com', description: 'User email address' })
  @IsEmail()
  @IsNotEmpty()
  email: string;

  @ApiProperty({ example: 'password123', description: 'User password' })
  @IsString()
  @IsNotEmpty()
  password: string;

  @ApiProperty({ example: '482910', description: 'Optional 6-digit Email 2FA OTP code', required: false })
  @IsOptional()
  @IsString()
  otpCode?: string;

  @ApiProperty({ enum: ['FLEETOS', 'FLEETOS_LITE'], description: 'Portal tier selected on the Client Login screen', required: false })
  @IsOptional()
  @IsString()
  portalTier?: 'FLEETOS' | 'FLEETOS_LITE';
}
