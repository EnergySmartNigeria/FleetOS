import { Controller, Get, Param, UseGuards, Post, Body, Put, Delete, Query, Req } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth, ApiResponse, ApiParam } from '@nestjs/swagger';
import { UsersService } from '../../users/users.service';
import { UserAuditService } from '../../users/user-audit.service';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../../auth/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Role } from '../../common/enums/role.enum';
import { CreateUserDto } from '../../users/dto/create-user.dto';
import { User } from '../../users/entities/user.entity';

import { UpdateUserDto } from '../../users/dto/update-user.dto';

@ApiTags('Admin Users')
@ApiBearerAuth()
@Controller('api/v1/admin/users')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Role.ADMIN)
export class AdminUsersController {
  constructor(
    private readonly usersService: UsersService,
    private readonly userAuditService: UserAuditService,
  ) { }

  @Get('audit-trail')
  @ApiOperation({ summary: 'Get user registration & lifecycle audit trail (who added each user, process, IP, device, location)' })
  async getAuditTrail(
    @Query('search') search?: string,
    @Query('source') source?: string,
    @Query('action') action?: string,
    @Query('limit') limit?: string,
  ) {
    return this.userAuditService.listAuditTrail({
      search,
      source,
      action,
      limit: limit ? Number(limit) : 150,
    });
  }

  @Get(':id/audit-trail')
  @ApiOperation({ summary: 'Get audit trail for a specific user' })
  async getUserAuditTrail(@Param('id') id: string) {
    return this.userAuditService.listAuditTrail({ targetUserId: id, limit: 100 });
  }

  @Get()
  @ApiOperation({ summary: 'Get all users' })
  @ApiResponse({ status: 200, description: 'Returns list of all client users', type: [User] })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  async getAllUsers() {
    return this.usersService.findAll();
  }

  @Post()
  @ApiOperation({
    summary: 'Create a new user (Admin or Client)',
    description: 'Creates a new user account. Set the role to ADMIN to create a global administrator (companyId is optional for Admins). Defaults to CLIENT role (companyId is required for Clients).'
  })
  @ApiResponse({ status: 201, description: 'User created successfully', type: User })
  @ApiResponse({ status: 400, description: 'Bad Request' })
  @ApiResponse({ status: 409, description: 'User with this email already exists' })
  async createUser(@Body() createUserDto: CreateUserDto, @CurrentUser() actor: any, @Req() req: any) {
    return this.usersService.create(
      createUserDto,
      UserAuditService.extractRequestContext(req, actor, 'ADMIN_PORTAL'),
    );
  }

  @Get('pending')
  @ApiOperation({
    summary: 'Get all pending approval users',
    description: 'Returns a list of users who have signed up but are awaiting administrative activation.'
  })
  @ApiResponse({ status: 200, description: 'Returns list of pending users', type: [User] })
  async getPendingUsers() {
    return this.usersService.findPending();
  }

  @Post(':id/approve')
  @ApiOperation({
    summary: 'Approve and activate a pending user',
    description: 'Changes a user status from PENDING to ACTIVE, allowing them to log into the application.'
  })
  @ApiParam({ name: 'id', description: 'The unique identifier of the user' })
  @ApiResponse({ status: 200, description: 'User approved successfully', type: User })
  @ApiResponse({ status: 404, description: 'User not found' })
  async approveUser(@Param('id') id: string, @CurrentUser() actor: any, @Req() req: any) {
    return this.usersService.approve(
      id,
      UserAuditService.extractRequestContext(req, actor, 'ADMIN_PORTAL'),
    );
  }

  @Post(':id/reject')
  @ApiOperation({
    summary: 'Reject and block a pending user',
    description: 'Changes a user status from PENDING to REJECTED, preventing them from logging in.'
  })
  @ApiParam({ name: 'id', description: 'The unique identifier of the user' })
  @ApiResponse({ status: 200, description: 'User rejected successfully', type: User })
  @ApiResponse({ status: 404, description: 'User not found' })
  async rejectUser(@Param('id') id: string, @CurrentUser() actor: any, @Req() req: any) {
    return this.usersService.reject(
      id,
      UserAuditService.extractRequestContext(req, actor, 'ADMIN_PORTAL'),
    );
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get user details by ID' })
  @ApiParam({ name: 'id', description: 'The unique identifier of the user' })
  @ApiResponse({ status: 200, description: 'Returns user details', type: User })
  @ApiResponse({ status: 404, description: 'User not found' })
  async getUserById(@Param('id') id: string) {
    return this.usersService.findOne(id);
  }

  @Put(':id')
  @ApiOperation({ summary: 'Update user details' })
  @ApiParam({ name: 'id', description: 'The unique identifier of the user' })
  @ApiResponse({ status: 200, description: 'User updated successfully', type: User })
  @ApiResponse({ status: 400, description: 'Bad Request' })
  @ApiResponse({ status: 404, description: 'User not found' })
  async updateUser(@Param('id') id: string, @Body() updateData: UpdateUserDto) {
    return this.usersService.updateUser(id, updateData);
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Delete a user' })
  @ApiParam({ name: 'id', description: 'The unique identifier of the user' })
  @ApiResponse({ status: 200, description: 'User deleted successfully' })
  @ApiResponse({ status: 404, description: 'User not found' })
  async removeUser(@Param('id') id: string) {
    return this.usersService.remove(id);
  }
}
