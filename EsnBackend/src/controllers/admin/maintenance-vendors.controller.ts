import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Body,
  Param,
  UseGuards,
  UseInterceptors,
  UploadedFile,
  BadRequestException,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth, ApiConsumes } from '@nestjs/swagger';
import { FileInterceptor } from '@nestjs/platform-express';
import { memoryStorage } from 'multer';
import { extname } from 'path';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../../auth/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { Role } from '../../common/enums/role.enum';
import {
  MaintenanceVendorsService,
  CreateMaintenanceVendorDto,
} from '../../fleet/maintenance-vendors.service';
import { VendorPortalService } from '../../fleet/vendor-portal.service';

@ApiTags('Admin Maintenance Vendors')
@ApiBearerAuth()
@Controller('api/v1/admin/maintenance-vendors')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Role.ADMIN)
export class AdminMaintenanceVendorsController {
  constructor(
    private readonly vendorsService: MaintenanceVendorsService,
    private readonly vendorPortalService: VendorPortalService,
  ) {}

  @Get()
  @ApiOperation({ summary: 'List all ESN-onboarded maintenance vendors' })
  findAll() {
    return this.vendorsService.findAll(true);
  }

  @Post()
  @ApiOperation({ summary: 'Onboard a new official maintenance vendor partner' })
  create(@Body() dto: CreateMaintenanceVendorDto) {
    return this.vendorsService.create(dto);
  }

  @Put(':id')
  @ApiOperation({ summary: 'Update a maintenance vendor partner' })
  update(@Param('id') id: string, @Body() dto: Partial<CreateMaintenanceVendorDto>) {
    return this.vendorsService.update(id, dto);
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Remove a maintenance vendor partner' })
  remove(@Param('id') id: string) {
    return this.vendorsService.remove(id);
  }

  @Post(':id/logo')
  @ApiOperation({ summary: 'Upload logo for a maintenance vendor' })
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(
    FileInterceptor('logo', {
      storage: memoryStorage(),
      fileFilter: (_req, file, cb) => {
        const allowed = /\.(jpg|jpeg|png|svg|webp)$/i;
        if (!allowed.test(extname(file.originalname))) {
          return cb(new BadRequestException('Only image files are allowed (jpg, png, svg, webp)'), false);
        }
        cb(null, true);
      },
      limits: { fileSize: 5 * 1024 * 1024 },
    }),
  )
  uploadLogo(@Param('id') id: string, @UploadedFile() file: any) {
    if (!file) throw new BadRequestException('No file uploaded. Use field name "logo".');
    return this.vendorsService.uploadLogo(id, file);
  }

  @Post(':id/portal-account')
  @ApiOperation({ summary: 'Provision or reset a Maintenance Vendor Portal login' })
  provisionPortalAccount(
    @Param('id') id: string,
    @Body() body: { email: string; password: string; contactName?: string; branchCity?: string },
  ) {
    return this.vendorPortalService.provisionVendorAccount(id, body);
  }

  @Get(':id/portal-accounts')
  @ApiOperation({ summary: 'List Vendor Portal logins for a maintenance vendor' })
  listPortalAccounts(@Param('id') id: string) {
    return this.vendorPortalService.listVendorAccounts(id);
  }

  @Get('payouts')
  @ApiOperation({ summary: 'List ESN Managed maintenance work orders for workshop payout disbursement' })
  listPayouts() {
    return this.vendorPortalService.listAdminPayoutQueue();
  }

  @Post('work-orders/:workOrderId/settle')
  @ApiOperation({ summary: 'ESN Admin marks an ESN-managed maintenance work order as PAID' })
  settleWorkOrder(
    @Param('workOrderId') workOrderId: string,
    @Body() body: { paymentReference: string },
  ) {
    return this.vendorPortalService.markWorkOrderPaid(workOrderId, body);
  }
}
