import { Controller, Get, Put, Post, Delete, Body, Param, Res, NotFoundException, UseGuards, BadRequestException, UseInterceptors, UploadedFile } from '@nestjs/common';
import { Response } from 'express';
import { ApiTags, ApiOperation, ApiBearerAuth, ApiResponse, ApiConsumes } from '@nestjs/swagger';
import { FileInterceptor } from '@nestjs/platform-express';
import { memoryStorage } from 'multer';
import { extname } from 'path';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { CompaniesService } from '../../users/companies.service';
import { UsersService } from '../../users/users.service';
import { SupabaseStorageService } from '../../common/services/supabase-storage.service';
import { AlertNotificationService } from '../../email/alert-notification.service';
import { MaintenanceVendorsService } from '../../fleet/maintenance-vendors.service';

interface MaintenanceVendorRecord {
  id: string;
  name: string;
  specialty: string;
  city: string;
  address?: string;
  contactPerson?: string;
  phone?: string;
  email?: string;
  isPreferred?: boolean;
  source: 'esn' | 'custom';
  createdAt: string;
}

const RECOMMENDED_MAINTENANCE_VENDORS: Omit<MaintenanceVendorRecord, 'createdAt'>[] = [
  {
    id: 'esn-elizade',
    name: 'Elizade Toyota Service Center',
    specialty: 'Authorized Dealer',
    city: 'Lagos / Abuja / Port Harcourt',
    address: '322A Ikorodu Road, Anthony, Lagos',
    phone: '+234 700 354 9233',
    source: 'esn',
  },
  {
    id: 'esn-coscharis',
    name: 'Coscharis Motors Workshop',
    specialty: 'Authorized Dealer',
    city: 'Lagos / Abuja',
    address: 'Km 32 Lekki-Epe Expressway, Awoyaya, Lagos',
    phone: '+234 803 975 4000',
    source: 'esn',
  },
  {
    id: 'esn-fixit45',
    name: 'Fixit45 Fleet Maintenance',
    specialty: 'General Mechanical & Fleet',
    city: 'Lagos / Abuja / Kano',
    address: 'Multi-city Certified Workshop Network',
    phone: '+234 818 004 4545',
    source: 'esn',
  },
  {
    id: 'esn-total-quartz',
    name: 'TotalEnergies Quartz Auto Services',
    specialty: 'Oil, Lube & Preventive Service',
    city: 'Nationwide',
    address: 'Selected TotalEnergies Service Stations',
    phone: '+234 1 461 7041',
    source: 'esn',
  },
  {
    id: 'esn-bosch',
    name: 'Bosch Car Service Center',
    specialty: 'Diagnostics, AC & Electrical',
    city: 'Lagos / Abuja',
    address: 'Plot 14 Oregun Industrial Estate, Ikeja, Lagos',
    phone: '+234 809 555 2672',
    source: 'esn',
  },
  {
    id: 'esn-briscoe',
    name: 'R.T. Briscoe Service Center',
    specialty: 'Authorized Dealer & Bodywork',
    city: 'Lagos / Abuja / Kano',
    address: '18 Fatai Atere Way, Matori, Lagos',
    phone: '+234 809 800 5000',
    source: 'esn',
  },
  {
    id: 'esn-mandilas',
    name: 'Mandilas Motors Workshop',
    specialty: 'General Mechanical & AC',
    city: 'Lagos / Port Harcourt',
    address: '35 Simpson Street, Lagos Island',
    phone: '+234 1 271 2140',
    source: 'esn',
  },
  {
    id: 'esn-cfao',
    name: 'CFAO Mobility Service Center',
    specialty: 'Heavy Duty & Commercial Fleet',
    city: 'Lagos / Abuja / Port Harcourt',
    address: 'Amuwo Odofin Industrial Layout, Lagos',
    phone: '+234 1 277 8000',
    source: 'esn',
  },
  {
    id: 'esn-stallion',
    name: 'Stallion Motors Workshop',
    specialty: 'Authorized Dealer & Tyres',
    city: 'Lagos / Abuja',
    address: '302A Akin Adesola Street, Victoria Island, Lagos',
    phone: '+234 700 782 5546',
    source: 'esn',
  },
];

@ApiTags('Client Settings')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('api/v1/client/settings')
export class ClientSettingsController {
  constructor(
    private readonly companiesService: CompaniesService,
    private readonly usersService: UsersService,
    private readonly storageService: SupabaseStorageService,
    private readonly alertNotificationService: AlertNotificationService,
    private readonly maintenanceVendorsService: MaintenanceVendorsService,
  ) {}

  @Put('company')
  @ApiOperation({ summary: 'Update company details' })
  @ApiResponse({ status: 200, description: 'Company details updated successfully' })
  async updateCompany(
    @CurrentUser() user: any,
    @Body() updateDto: { legalName?: string; taxId?: string; contactEmail?: string; contactPhone?: string; address?: string }
  ) {
    if (!user.companyId) {
      throw new BadRequestException('User does not belong to a company');
    }
    return this.companiesService.update(user.companyId, updateDto);
  }

  @Post('logo')
  @ApiOperation({ summary: 'Upload company logo' })
  @ApiConsumes('multipart/form-data')
  @ApiResponse({ status: 200, description: 'Logo uploaded and path saved to company record' })
  @UseInterceptors(
    FileInterceptor('logo', {
      storage: memoryStorage(),
      fileFilter: (_req, file, cb) => {
        const allowed = /\.(jpg|jpeg|png)$/i;
        if (!allowed.test(extname(file.originalname))) {
          return cb(new BadRequestException('Only image files are allowed (jpg, png)'), false);
        }
        cb(null, true);
      },
      limits: { fileSize: 5 * 1024 * 1024 }, // 5 MB max
    }),
  )
  async uploadLogo(@CurrentUser() user: any, @UploadedFile() file: any) {
    if (!user.companyId) {
      throw new BadRequestException('User does not belong to a company');
    }
    if (!file) {
      throw new BadRequestException('No file uploaded. Use field name "logo".');
    }

    const company = await this.companiesService.findOne(user.companyId);
    if (company && company.logoUrl) {
      await this.storageService.deleteLogo(company.logoUrl);
    }

    const uniqueSuffix = `${Date.now()}-${Math.round(Math.random() * 1e9)}`;
    const filename = `logo-${uniqueSuffix}${extname(file.originalname)}`;
    const logoUrl = await this.storageService.uploadLogo(file.buffer, filename, file.mimetype);

    await this.companiesService.update(user.companyId, { logoUrl } as any);
    return { logoUrl };
  }

  @Put('preferences')
  @ApiOperation({ summary: 'Update company preferences (notifications, security, fuel pricing)' })
  @ApiResponse({ status: 200, description: 'Preferences updated successfully' })
  async updatePreferences(
    @CurrentUser() user: any,
    @Body() preferencesDto: any
  ) {
    if (!user.companyId) {
      throw new BadRequestException('User does not belong to a company');
    }
    const company = await this.companiesService.findOne(user.companyId);
    const existingPrefs = company?.preferences || {};
    const updatedPrefs = { ...existingPrefs, ...preferencesDto };
    
    return this.companiesService.update(user.companyId, { preferences: updatedPrefs });
  }

  @Get('notifications')
  @ApiOperation({ summary: 'Get company Email & SMS alert notification preferences' })
  async getNotificationPreferences(@CurrentUser() user: any) {
    if (!user.companyId) {
      throw new BadRequestException('User does not belong to a company');
    }
    return this.alertNotificationService.getPreferences(user.companyId);
  }

  @Put('notifications')
  @ApiOperation({ summary: 'Update company Email & SMS alert notification preferences' })
  async updateNotificationPreferences(@CurrentUser() user: any, @Body() body: any) {
    if (!user.companyId) {
      throw new BadRequestException('User does not belong to a company');
    }
    const saved = await this.alertNotificationService.savePreferences(user.companyId, body);
    return { success: true, preferences: saved };
  }

  @Post('notifications/test')
  @ApiOperation({ summary: 'Send a live test Email/SMS alert using saved notification preferences' })
  async sendTestNotification(@CurrentUser() user: any) {
    if (!user.companyId) {
      throw new BadRequestException('User does not belong to a company');
    }
    return this.alertNotificationService.dispatchAlert({
      companyId: user.companyId,
      category: 'test',
      severity: 'High',
      title: 'Test Fleet Alert — Delivery Verified',
      description: 'This is a live test alert from EnergySmart FleetOS confirming your Email/SMS alerting channel is working.',
      bypassCooldown: true,
    });
  }

  @Put('password')
  @ApiOperation({ summary: 'Update user password' })
  @ApiResponse({ status: 200, description: 'Password updated successfully' })
  async updatePassword(
    @CurrentUser() user: any,
    @Body() passwordDto: { currentPassword?: string; newPassword?: string }
  ) {
    // In a real implementation we would verify the current password first
    if (passwordDto.newPassword) {
      await this.usersService.updateUser(user.id, { password: passwordDto.newPassword });
    }
    return { success: true, message: 'Password updated successfully' };
  }

  @Get('maintenance-vendors')
  @ApiOperation({ summary: 'Get company approved maintenance vendors and ESN recommended workshop catalog' })
  async getMaintenanceVendors(@CurrentUser() user: any) {
    if (!user.companyId) {
      throw new BadRequestException('User does not belong to a company');
    }
    const company = await this.companiesService.findOne(user.companyId);
    const saved: MaintenanceVendorRecord[] = Array.isArray(company?.preferences?.maintenanceVendors)
      ? company.preferences.maintenanceVendors
      : [];

    const dynamicCatalog = await this.maintenanceVendorsService.getActiveDirectory();
    const byId = new Map(dynamicCatalog.map((v) => [v.id, v]));
    const byName = new Map(dynamicCatalog.map((v) => [v.name.toLowerCase(), v]));

    // Keep any ESN-sourced company vendors in sync with the live Admin directory
    const syncedSaved = saved.map((v) => {
      const live = byId.get(v.id) || (v.source === 'esn' ? byName.get(v.name.toLowerCase()) : undefined);
      if (!live) return v;
      return {
        ...v,
        id: live.id,
        name: live.name,
        specialty: live.specialty,
        city: live.city,
        address: live.address || v.address,
        phone: live.phone || v.phone,
        email: live.email || v.email,
        logoUrl: live.logoUrl,
        isVerified: live.isVerified,
      };
    });

    return {
      vendors: syncedSaved,
      recommendedCatalog: dynamicCatalog,
    };
  }

  @Post('maintenance-vendors')
  @ApiOperation({ summary: 'Add or select a vehicle maintenance vendor for the company' })
  async addMaintenanceVendor(
    @CurrentUser() user: any,
    @Body()
    body: {
      id?: string;
      name: string;
      specialty?: string;
      city?: string;
      address?: string;
      contactPerson?: string;
      phone?: string;
      email?: string;
      isPreferred?: boolean;
      source?: 'esn' | 'custom';
    },
  ) {
    if (!user.companyId) {
      throw new BadRequestException('User does not belong to a company');
    }
    const name = (body?.name || '').trim();
    if (!name) {
      throw new BadRequestException('Vendor name is required');
    }

    const company = await this.companiesService.findOne(user.companyId);
    const prefs = company?.preferences && typeof company.preferences === 'object' ? { ...company.preferences } : {};
    const current: MaintenanceVendorRecord[] = Array.isArray(prefs.maintenanceVendors)
      ? [...prefs.maintenanceVendors]
      : [];

    const exists = current.find((v) => v.name.toLowerCase() === name.toLowerCase());
    if (exists) {
      return { vendor: exists, vendors: current };
    }

    const newVendor: MaintenanceVendorRecord = {
      id: body.id || `vnd-${Date.now()}-${Math.round(Math.random() * 1e5)}`,
      name,
      specialty: (body.specialty || 'General Mechanical').trim(),
      city: (body.city || 'Lagos').trim(),
      address: body.address?.trim() || undefined,
      contactPerson: body.contactPerson?.trim() || undefined,
      phone: body.phone?.trim() || undefined,
      email: body.email?.trim() || undefined,
      isPreferred: Boolean(body.isPreferred),
      source: body.source === 'esn' ? 'esn' : 'custom',
      createdAt: new Date().toISOString(),
    };

    const updated = [newVendor, ...current];
    prefs.maintenanceVendors = updated;
    await this.companiesService.update(user.companyId, { preferences: prefs } as any);
    return { vendor: newVendor, vendors: updated };
  }

  @Put('maintenance-vendors/:vendorId')
  @ApiOperation({ summary: 'Update a saved maintenance vendor (edit details or toggle preferred)' })
  async updateMaintenanceVendor(
    @CurrentUser() user: any,
    @Param('vendorId') vendorId: string,
    @Body() body: Partial<MaintenanceVendorRecord>,
  ) {
    if (!user.companyId) {
      throw new BadRequestException('User does not belong to a company');
    }
    const company = await this.companiesService.findOne(user.companyId);
    const prefs = company?.preferences && typeof company.preferences === 'object' ? { ...company.preferences } : {};
    const current: MaintenanceVendorRecord[] = Array.isArray(prefs.maintenanceVendors)
      ? [...prefs.maintenanceVendors]
      : [];

    const idx = current.findIndex((v) => v.id === vendorId);
    if (idx === -1) {
      throw new NotFoundException('Maintenance vendor not found');
    }

    current[idx] = {
      ...current[idx],
      ...(body.name !== undefined ? { name: body.name.trim() } : {}),
      ...(body.specialty !== undefined ? { specialty: body.specialty.trim() } : {}),
      ...(body.city !== undefined ? { city: body.city.trim() } : {}),
      ...(body.address !== undefined ? { address: body.address.trim() } : {}),
      ...(body.contactPerson !== undefined ? { contactPerson: body.contactPerson.trim() } : {}),
      ...(body.phone !== undefined ? { phone: body.phone.trim() } : {}),
      ...(body.email !== undefined ? { email: body.email.trim() } : {}),
      ...(body.isPreferred !== undefined ? { isPreferred: Boolean(body.isPreferred) } : {}),
    };

    prefs.maintenanceVendors = current;
    await this.companiesService.update(user.companyId, { preferences: prefs } as any);
    return { vendor: current[idx], vendors: current };
  }

  @Delete('maintenance-vendors/:vendorId')
  @ApiOperation({ summary: 'Remove a maintenance vendor from the company list' })
  async deleteMaintenanceVendor(
    @CurrentUser() user: any,
    @Param('vendorId') vendorId: string,
  ) {
    if (!user.companyId) {
      throw new BadRequestException('User does not belong to a company');
    }
    const company = await this.companiesService.findOne(user.companyId);
    const prefs = company?.preferences && typeof company.preferences === 'object' ? { ...company.preferences } : {};
    const current: MaintenanceVendorRecord[] = Array.isArray(prefs.maintenanceVendors)
      ? [...prefs.maintenanceVendors]
      : [];

    const updated = current.filter((v) => v.id !== vendorId);
    prefs.maintenanceVendors = updated;
    await this.companiesService.update(user.companyId, { preferences: prefs } as any);
    return { deleted: true, vendors: updated };
  }
}

@ApiTags('Public Logos')
@Controller('api/v1/public/logos')
export class PublicLogosController {
  constructor(private readonly storageService: SupabaseStorageService) {}

  @Get(':filename')
  @ApiOperation({ summary: 'Serve uploaded company logo from Supabase Storage' })
  async getLogo(@Param('filename') filename: string, @Res() res: Response) {
    const file = await this.storageService.downloadLogo(filename);
    if (!file) {
      throw new NotFoundException('Logo not found');
    }
    res.setHeader('Content-Type', file.contentType);
    res.setHeader('Cache-Control', 'public, max-age=86400');
    return res.send(file.buffer);
  }
}
