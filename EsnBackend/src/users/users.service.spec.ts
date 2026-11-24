import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { UsersService } from './users.service';
import { User } from './entities/user.entity';
import { CompaniesService } from './companies.service';
import { EmailService } from '../email/email.service';
import { ConflictException } from '@nestjs/common';
import { Role } from '../common/enums/role.enum';

describe('UsersService', () => {
  let service: UsersService;
  let userRepository: any;
  let emailService: any;
  let companiesService: any;

  const mockUserRepository = {
    findOne: jest.fn(),
    create: jest.fn(),
    save: jest.fn(),
  };

  const mockEmailService = {
    sendWelcomeEmail: jest.fn(),
  };

  const mockCompaniesService = {
    findOne: jest.fn(),
  };

  beforeEach(async () => {
    jest.clearAllMocks();
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        UsersService,
        {
          provide: getRepositoryToken(User),
          useValue: mockUserRepository,
        },
        {
          provide: EmailService,
          useValue: mockEmailService,
        },
        {
          provide: CompaniesService,
          useValue: mockCompaniesService,
        },
      ],
    }).compile();

    service = module.get<UsersService>(UsersService);
    userRepository = module.get(getRepositoryToken(User));
    emailService = module.get(EmailService);
    companiesService = module.get(CompaniesService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('create', () => {
    const createUserDto = {
      email: 'test@example.com',
      password: 'password123',
      firstName: 'Test',
      lastName: 'User',
      role: Role.CLIENT,
      companyId: 'company-123',
    };

    it('should create a user and send a welcome email', async () => {
      // Mock existing user check
      mockUserRepository.findOne.mockResolvedValue(null);
      // Mock company check
      mockCompaniesService.findOne.mockResolvedValue({ id: 'company-123' });
      // Mock user creation
      const userInstance = { ...createUserDto, id: 'user-123' };
      mockUserRepository.create.mockReturnValue(userInstance);
      mockUserRepository.save.mockResolvedValue(userInstance);
      // Mock email sending
      mockEmailService.sendWelcomeEmail.mockResolvedValue({ messageId: '123' });

      const result = await service.create(createUserDto as any);

      expect(result).toEqual(userInstance);
      expect(mockUserRepository.findOne).toHaveBeenCalledWith({ where: { email: createUserDto.email } });
      expect(mockUserRepository.save).toHaveBeenCalled();
      
      // CRITICAL TEST: Verify sendWelcomeEmail was called with the correct plaintext password
      expect(mockEmailService.sendWelcomeEmail).toHaveBeenCalledWith(
        createUserDto.email,
        createUserDto.password,
      );
    });

    it('should throw ConflictException if user email already exists', async () => {
      mockUserRepository.findOne.mockResolvedValue({ id: 'existing-id' });

      await expect(service.create(createUserDto as any)).rejects.toThrow(ConflictException);
      expect(mockEmailService.sendWelcomeEmail).not.toHaveBeenCalled();
    });

    it('should log an error but not fail if email sending fails', async () => {
       // Mock existing user check
       mockUserRepository.findOne.mockResolvedValue(null);
       mockCompaniesService.findOne.mockResolvedValue({ id: 'company-123' });
       const userInstance = { ...createUserDto, id: 'user-123' };
       mockUserRepository.create.mockReturnValue(userInstance);
       mockUserRepository.save.mockResolvedValue(userInstance);
       
       // Mock email sending FAILURE
       mockEmailService.sendWelcomeEmail.mockRejectedValue(new Error('SMTP Error'));
       const consoleSpy = jest.spyOn(console, 'error').mockImplementation();

       const result = await service.create(createUserDto as any);

       expect(result).toEqual(userInstance);
       expect(mockEmailService.sendWelcomeEmail).toHaveBeenCalled();
       expect(consoleSpy).toHaveBeenCalledWith(
         expect.stringContaining('Failed to send welcome email'),
         expect.any(Error)
       );
       
       consoleSpy.mockRestore();
    });
  });
});
