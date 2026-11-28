import { Controller, Get, Post, Put, Body, Param, Headers } from '@nestjs/common';
import { ApiTags, ApiOperation } from '@nestjs/swagger';
import { VendorPortalService } from './vendor-portal.service';

@ApiTags('Maintenance Vendor Portal')
@Controller('api/v1/vendor')
export class VendorPortalController {
  constructor(private readonly vendorPortalService: VendorPortalService) {}

  @Post('auth/login')
  @ApiOperation({ summary: 'Login for ESN-provisioned Maintenance Service Provider Portal' })
  login(@Body() body: { email: string; password: string }) {
    return this.vendorPortalService.login(body.email, body.password);
  }

  @Get('dashboard')
  @ApiOperation({ summary: 'Get vendor dashboard KPIs, profile, and assigned work orders' })
  getDashboard(@Headers('authorization') authHeader: string) {
    const auth = this.vendorPortalService.verifyVendorToken(authHeader);
    return this.vendorPortalService.getDashboard(auth);
  }

  @Put('bank-details')
  @ApiOperation({ summary: 'Save workshop bank account details for ESN Managed payouts' })
  updateBankDetails(
    @Headers('authorization') authHeader: string,
    @Body() body: { bankName: string; bankAccountNumber: string; bankAccountName: string },
  ) {
    const auth = this.vendorPortalService.verifyVendorToken(authHeader);
    return this.vendorPortalService.updateBankDetails(auth, body);
  }

  @Post('jobs/:id/quote')
  @ApiOperation({ summary: 'Submit itemized parts & labor quote for client approval' })
  submitQuote(
    @Headers('authorization') authHeader: string,
    @Param('id') id: string,
    @Body()
    body: {
      quoteItems: Array<{ description: string; category: 'PARTS' | 'LABOR'; qty: number; unitPrice: number }>;
      notes?: string;
      settlementMode?: 'DIRECT_CLIENT' | 'ESN_MANAGED';
    },
  ) {
    const auth = this.vendorPortalService.verifyVendorToken(authHeader);
    return this.vendorPortalService.submitQuote(auth, id, body);
  }

  @Post('jobs/:id/photos')
  @ApiOperation({ summary: 'Upload check-in, diagnostic, or completion photo for a work order' })
  uploadPhoto(
    @Headers('authorization') authHeader: string,
    @Param('id') id: string,
    @Body() body: { fileDataUrl: string; label?: string; stage?: 'CHECK_IN' | 'DIAGNOSTIC' | 'COMPLETED' },
  ) {
    const auth = this.vendorPortalService.verifyVendorToken(authHeader);
    return this.vendorPortalService.uploadPhoto(auth, id, body);
  }

  @Post('jobs/:id/activity')
  @ApiOperation({ summary: 'Log a repair activity update or part replacement for client visibility' })
  logActivity(
    @Headers('authorization') authHeader: string,
    @Param('id') id: string,
    @Body() body: { title: string; details?: string; partChanged?: string; cost?: number },
  ) {
    const auth = this.vendorPortalService.verifyVendorToken(authHeader);
    return this.vendorPortalService.logActivity(auth, id, body);
  }

  @Post('jobs/:id/status')
  @ApiOperation({ summary: 'Update work order status (ACCEPT, START, READY_FOR_PICKUP, COMPLETE, DECLINE)' })
  updateStatus(
    @Headers('authorization') authHeader: string,
    @Param('id') id: string,
    @Body()
    body: {
      action: 'ACCEPT' | 'START' | 'READY_FOR_PICKUP' | 'COMPLETE' | 'DECLINE';
      finalCost?: number;
      invoiceRef?: string;
      invoiceFileDataUrl?: string;
      notes?: string;
    },
  ) {
    const auth = this.vendorPortalService.verifyVendorToken(authHeader);
    return this.vendorPortalService.updateJobStatus(auth, id, body);
  }
}
