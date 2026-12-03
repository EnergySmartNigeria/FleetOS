import { Injectable, ConflictException, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import * as bcrypt from 'bcrypt';
import { User } from './entities/user.entity';
import { CreateUserDto } from './dto/create-user.dto';
import { Role } from '../common/enums/role.enum';

import { CompaniesService } from './companies.service';
import { UserStatus } from '../common/enums/user-status.enum';
import { EmailService } from '../email/email.service';
import { UserAuditService, AuditRequestContext } from './user-audit.service';

@Injectable()
export class UsersService {
  constructor(
    @InjectRepository(User)
    private readonly userRepository: Repository<User>,
    private readonly companiesService: CompaniesService,
    private readonly emailService: EmailService,
    private readonly userAuditService: UserAuditService,
  ) { }

  async create(createUserDto: CreateUserDto, auditContext?: AuditRequestContext): Promise<User> {
    const existingUser = await this.userRepository.findOne({
      where: { email: createUserDto.email },
    });

    if (existingUser) {
      throw new ConflictException('User with this email already exists');
    }

    const hashedPassword = await bcrypt.hash(createUserDto.password, 10);
    const role = createUserDto.role || Role.CLIENT;

    let company = null;
    if (createUserDto.companyId) {
      company = await this.companiesService.findOne(createUserDto.companyId);
      if (!company) {
        throw new NotFoundException(`Company with ID ${createUserDto.companyId} not found`);
      }
    } else if (role === Role.CLIENT) {
      throw new ConflictException('Company ID is required for client users');
    }

    const user = this.userRepository.create({
      ...createUserDto,
      password: hashedPassword,
      role,
      status: createUserDto.status || (role === Role.ADMIN ? UserStatus.ACTIVE : UserStatus.PENDING),
      company,
    });

    const savedUser = await this.userRepository.save(user);

    await this.userAuditService.recordEvent({
      action: 'USER_CREATED',
      targetUserId: savedUser.id,
      targetEmail: savedUser.email,
      targetRole: savedUser.role,
      companyId: savedUser.companyId || null,
      context: {
        source: auditContext?.source || 'SYSTEM_PROCESS',
        ...auditContext,
        metadata: {
          ...(auditContext?.metadata || {}),
          firstName: savedUser.firstName,
          lastName: savedUser.lastName,
          accessRole: (savedUser as any).accessRole || null,
          region: (savedUser as any).region || null,
          status: savedUser.status,
        },
      },
    });

    // Send welcome email with plaintext password BEFORE hashing (hashed in create logic above)
    // Wait, the hashing happens at line 29: const hashedPassword = await bcrypt.hash(createUserDto.password, 10);
    // So we use createUserDto.password which is the plaintext one.
    try {
      await this.emailService.sendWelcomeEmail(createUserDto.email, createUserDto.password);
    } catch (error) {
      // We don't want to fail the user creation if the email fails, but we should log it
      console.error(`Failed to send welcome email to ${createUserDto.email}:`, error);
    }

    return savedUser;
  }

  async findAll(): Promise<User[]> {
    return this.userRepository.find({
      where: { role: Role.CLIENT },
      relations: ['wallet', 'company'],
      order: { createdAt: 'DESC' },
    });
  }

  async findPending(): Promise<User[]> {
    return this.userRepository.find({
      where: { status: UserStatus.PENDING },
      relations: ['company'],
      order: { createdAt: 'DESC' },
    });
  }

  async approve(id: string, auditContext?: AuditRequestContext): Promise<User> {
    const user = await this.findOne(id);
    user.status = UserStatus.ACTIVE;
    const saved = await this.userRepository.save(user);
    await this.userAuditService.recordEvent({
      action: 'USER_APPROVED',
      targetUserId: saved.id,
      targetEmail: saved.email,
      targetRole: saved.role,
      companyId: saved.companyId || null,
      context: { source: 'ADMIN_PORTAL', ...auditContext },
    });
    return saved;
  }

  async reject(id: string, auditContext?: AuditRequestContext): Promise<User> {
    const user = await this.findOne(id);
    user.status = UserStatus.REJECTED;
    const saved = await this.userRepository.save(user);
    await this.userAuditService.recordEvent({
      action: 'USER_REJECTED',
      targetUserId: saved.id,
      targetEmail: saved.email,
      targetRole: saved.role,
      companyId: saved.companyId || null,
      context: { source: 'ADMIN_PORTAL', ...auditContext },
    });
    return saved;
  }

  async findForAuth(id: string): Promise<User | null> {
    return this.userRepository.findOne({
      where: { id },
      select: ['id', 'email', 'role', 'status', 'companyId', 'region', 'accessRole'],
    });
  }

  async findOne(id: string): Promise<User> {
    const user = await this.userRepository.findOne({
      where: { id },
      relations: ['wallet', 'company'],
    });

    if (!user) {
      throw new NotFoundException(`User with ID ${id} not found`);
    }

    return user;
  }

  async findByEmail(email: string): Promise<User | null> {
    return this.userRepository.findOne({
      where: { email },
      relations: ['wallet', 'company'],
    });
  }

  async validateUser(email: string, password: string): Promise<User | null> {
    const user = await this.findByEmail(email);

    if (user && (await bcrypt.compare(password, user.password))) {
      return user;
    }

    return null;
  }

  async updateUser(id: string, updateData: Partial<User>): Promise<User> {
    const user = await this.findOne(id);
    if (updateData.password) {
      updateData.password = await bcrypt.hash(updateData.password, 10);
    }
    Object.assign(user, updateData);
    return this.userRepository.save(user);
  }

  async remove(id: string): Promise<void> {
    const user = await this.findOne(id);
    await this.userRepository.remove(user);
  }
}
