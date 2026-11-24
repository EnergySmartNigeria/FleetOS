import { Injectable, UnauthorizedException, ConflictException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { UsersService } from '../users/users.service';
import { WalletService } from '../wallet/wallet.service';
import { LoginDto } from './dto/login.dto';
import { Role } from '../common/enums/role.enum';
import { UserStatus } from '../common/enums/user-status.enum';

@Injectable()
export class AuthService {
  constructor(
    private readonly usersService: UsersService,
    private readonly walletService: WalletService,
    private readonly jwtService: JwtService,
  ) { }

  async login(loginDto: LoginDto, role?: Role) {
    const user = await this.usersService.validateUser(loginDto.email, loginDto.password);

    if (!user) {
      throw new UnauthorizedException('Invalid credentials');
    }

    // Check if user is approved/active
    if (user.status !== UserStatus.ACTIVE) {
      throw new UnauthorizedException('Your account is pending approval or has been blocked. Please contact support.');
    }

    // If role is specified, verify user has that role
    if (role && user.role !== role) {
      throw new UnauthorizedException('Invalid credentials for this portal');
    }

    const payload = { email: user.email, sub: user.id, role: user.role };
    const access_token = this.jwtService.sign(payload);

    return {
      access_token,
      accessToken: access_token,
      token: access_token,
      user: {
        id: user.id,
        email: user.email,
        role: user.role,
        firstName: user.firstName,
        lastName: user.lastName,
        companyId: user.companyId,
        company: user.company,
        companyName: user.company?.legalName,
      },
    };
  }

  async getProfile(userId: string) {
    const user = await this.usersService.findOne(userId);
    if (!user) {
      throw new UnauthorizedException();
    }
    // Return user without password (password is already excluded in entity)
    return user;
  }

  async validateUser(email: string, password: string) {
    return this.usersService.validateUser(email, password);
  }
}
