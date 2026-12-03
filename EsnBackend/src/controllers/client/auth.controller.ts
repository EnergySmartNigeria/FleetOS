import { Controller, Post, Body, HttpCode, HttpStatus, Get, UseGuards, Req } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth, ApiResponse } from '@nestjs/swagger';
import { AuthService } from '../../auth/auth.service';
import { UserAuditService } from '../../users/user-audit.service';
import { RegisterDto } from '../../auth/dto/register.dto';
import { LoginDto } from '../../auth/dto/login.dto';
import { AuthResponseDto } from '../../auth/dto/auth-response.dto';
import { Role } from '../../common/enums/role.enum';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { User } from '../../users/entities/user.entity';

@ApiTags('Client Auth')
@Controller('api/v1/client/auth')
export class ClientAuthController {
  constructor(private readonly authService: AuthService) { }

  @Post('login')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Login client user' })
  @ApiResponse({
    status: 200,
    description: 'Login successful',
    type: AuthResponseDto,
  })
  @ApiResponse({ status: 401, description: 'Invalid credentials' })
  async login(@Body() loginDto: LoginDto, @Req() req: any) {
    return this.authService.login(loginDto, Role.CLIENT, {
      ip: UserAuditService.extractIp(req) || undefined,
      userAgent: req?.headers?.['user-agent'] || undefined,
    });
  }

  @Post('logout')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Logout client user (clear session)' })
  @ApiResponse({ status: 200, description: 'Logout successful' })
  async logout() {
    return { success: true, message: 'Logout successful' };
  }

  @Get('me')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  @ApiOperation({ summary: 'Get current authenticated user profile including company, wallet & transactions' })
  @ApiResponse({
    status: 200,
    description: 'Returns the full user profile including companyId, company details, wallet, and transaction history',
    schema: {
      type: 'object',
      properties: {
        id: { type: 'string', example: 'a1b2c3d4-e5f6-7890-abcd-ef1234567890' },
        email: { type: 'string', example: 'user@company.com' },
        firstName: { type: 'string', example: 'John' },
        lastName: { type: 'string', example: 'Doe' },
        phoneNumber: { type: 'string', example: '+234 800 000 0000' },
        role: { type: 'string', example: 'client' },
        status: { type: 'string', example: 'active' },
        companyId: { type: 'string', description: 'ID of the company the user belongs to – use this for card requests', example: 'c1d2e3f4-a5b6-7890-abcd-ef1234567890' },
        company: {
          type: 'object',
          properties: {
            id: { type: 'string', example: 'c1d2e3f4-a5b6-7890-abcd-ef1234567890' },
            legalName: { type: 'string', example: 'ABC Logistics Ltd' },
            contactEmail: { type: 'string', example: 'contact@abclogistics.com' },
            address: { type: 'string', example: '123 Business St, Lagos' },
          }
        },
        wallet: {
          type: 'object',
          properties: {
            id: { type: 'string' },
            balance: { type: 'number', example: 25000.00 },
          }
        },
        createdAt: { type: 'string', format: 'date-time' },
      }
    }
  })
  @ApiResponse({ status: 401, description: 'Unauthorized – invalid or missing JWT token' })
  async getProfile(@CurrentUser() user: any) {
    return this.authService.getProfile(user.id);
  }
}
