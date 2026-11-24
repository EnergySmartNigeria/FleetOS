import { Controller, Get, Post, Param, Body } from '@nestjs/common';
import { ApiTags, ApiOperation } from '@nestjs/swagger';
import {
  MaintenanceVendorsService,
  VendorJobResponseDto,
} from './maintenance-vendors.service';

@ApiTags('Public Vendor Job Cards')
@Controller('api/v1/public/vendor-jobs')
export class PublicVendorJobsController {
  constructor(private readonly vendorsService: MaintenanceVendorsService) {}

  @Get(':token')
  @ApiOperation({ summary: 'View a dispatched maintenance work order job card via magic link' })
  getJobCard(@Param('token') token: string) {
    return this.vendorsService.getPublicVendorJob(token);
  }

  @Post(':token/respond')
  @ApiOperation({ summary: 'Vendor responds to a dispatched job card (ACCEPT, START, COMPLETE, DECLINE)' })
  respond(@Param('token') token: string, @Body() dto: VendorJobResponseDto) {
    return this.vendorsService.respondToVendorJob(token, dto);
  }
}
