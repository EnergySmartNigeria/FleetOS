import { Controller, Get, Post, Patch, Param, Body, UseGuards, Query, Logger } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth, ApiResponse, ApiParam, ApiQuery, ApiBody } from '@nestjs/swagger';
import { JimiClient } from '../common/clients/jimi.client';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { Role } from '../common/enums/role.enum';
import { CreateChildAccountDto, SendInstructionDto, UpdateDeviceDto } from './dto/jimi-requests.dto';
import { JimiDeviceInfo, JimiLocationResponse, JimiObdData, JimiChildAccount, JimiHistoricalTrackPoint, JimiMileageReportItem } from './dto/jimi-responses.dto';

@ApiTags('Jimi')
@ApiBearerAuth()
@Controller('api/v1/jimi')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Role.ADMIN, Role.CLIENT)
export class JimiController {
    private readonly logger = new Logger(JimiController.name);

    constructor(private readonly jimiClient: JimiClient) { }

    @Get('devices')
    @ApiOperation({ summary: 'List all devices for the account or a sub-account' })
    @ApiQuery({ name: 'account', required: false, description: 'Target account ID' })
    @ApiResponse({ status: 200, description: 'Returns list of devices', type: [JimiDeviceInfo] })
    async getDevices(@Query('account') account?: string): Promise<any> {
        this.logger.log(`GET /api/v1/jimi/devices - Account: ${account || 'default'}`);
        return this.jimiClient.getDeviceList(account);
    }

    @Get('location/:imeis')
    @ApiOperation({ summary: 'Get real-time location for one or more IMEIs' })
    @ApiParam({ name: 'imeis', description: 'Comma-separated IMEIs' })
    @ApiResponse({ status: 200, description: 'Returns real-time location data', type: [JimiLocationResponse] })
    async getLocation(@Param('imeis') imeis: string): Promise<any> {
        this.logger.log(`GET /api/v1/jimi/location/${imeis}`);
        return this.jimiClient.getLocation(imeis);
    }

    @Get('obd/:imeis')
    @ApiOperation({ summary: 'Get Odometer and VIN data for specific IMEIs' })
    @ApiParam({ name: 'imeis', description: 'Comma-separated IMEIs' })
    @ApiResponse({ status: 200, description: 'Returns OBD/Odometer data', type: [JimiObdData] })
    async getObdData(@Param('imeis') imeis: string): Promise<any> {
        this.logger.log(`GET /api/v1/jimi/obd/${imeis}`);
        return this.jimiClient.getObdData(imeis);
    }

    @Post('instruction')
    @ApiOperation({ summary: 'Send remote instruction to a device' })
    @ApiBody({ type: SendInstructionDto })
    @ApiResponse({ status: 200, description: 'Instruction sent successfully' })
    async sendInstruction(
        @Body() instructionDto: SendInstructionDto,
    ): Promise<any> {
        this.logger.log(`POST /api/v1/jimi/instruction - IMEI: ${instructionDto.imei}`);
        return this.jimiClient.sendInstruction(instructionDto.imei, instructionDto.content);
    }

    @Get('children')
    @ApiOperation({ summary: 'Get all sub-accounts (child accounts)' })
    @ApiResponse({ status: 200, description: 'Returns list of child accounts', type: [JimiChildAccount] })
    async getChildAccounts(): Promise<any> {
        this.logger.log('GET /api/v1/jimi/children');
        return this.jimiClient.getChildAccounts();
    }

    @Post('child')
    @ApiOperation({ summary: 'Create a new sub-account' })
    @ApiBody({ type: CreateChildAccountDto })
    @ApiResponse({ status: 201, description: 'Child account created successfully' })
    async createChildAccount(@Body() data: CreateChildAccountDto): Promise<any> {
        this.logger.log(`POST /api/v1/jimi/child - Account: ${data.account_id}`);
        return this.jimiClient.createChildAccount(data);
    }

    @Get('locations/:account')
    @ApiOperation({ summary: 'Get latest location for all devices under an account' })
    @ApiParam({ name: 'account', description: 'Account ID' })
    @ApiResponse({ status: 200, description: 'Returns bulk location data', type: [JimiLocationResponse] })
    async getDeviceLocationList(@Param('account') account: string): Promise<any> {
        this.logger.log(`GET /api/v1/jimi/locations/${account}`);
        return this.jimiClient.getDeviceLocationList(account);
    }

    @Get('track/:imei')
    @ApiOperation({ summary: 'Get historical track data for a device (Max 7 days range, last 3 months)' })
    @ApiParam({ name: 'imei', description: 'Device IMEI' })
    @ApiQuery({ name: 'beginTime', description: 'Format: yyyy-MM-dd HH:mm:ss' })
    @ApiQuery({ name: 'endTime', description: 'Format: yyyy-MM-dd HH:mm:ss' })
    @ApiResponse({ status: 200, description: 'Returns historical track data', type: [JimiHistoricalTrackPoint] })
    async getTrackList(
        @Param('imei') imei: string,
        @Query('beginTime') beginTime: string,
        @Query('endTime') endTime: string,
    ): Promise<any> {
        this.logger.log(`GET /api/v1/jimi/track/${imei} - From: ${beginTime} To: ${endTime}`);
        return this.jimiClient.getTrackList(imei, beginTime, endTime);
    }

    @Get('mileage')
    @ApiOperation({ summary: 'Get mileage report for multiple devices' })
    @ApiQuery({ name: 'imeis', description: 'Comma-separated IMEIs' })
    @ApiQuery({ name: 'beginTime', description: 'Format: yyyy-MM-dd HH:mm:ss' })
    @ApiQuery({ name: 'endTime', description: 'Format: yyyy-MM-dd HH:mm:ss' })
    @ApiResponse({ status: 200, description: 'Returns mileage report data', type: [JimiMileageReportItem] })
    async getMileageReport(
        @Query('imeis') imeis: string,
        @Query('beginTime') beginTime: string,
        @Query('endTime') endTime: string,
    ): Promise<any> {
        this.logger.log(`GET /api/v1/jimi/mileage - IMEIs: ${imeis}`);
        return this.jimiClient.getMileageReport(imeis, beginTime, endTime);
    }

    @Get('alarms')
    @ApiOperation({ summary: 'Get alarm list for multiple devices directly from Jimi IoT' })
    @ApiQuery({ name: 'imeis', description: 'Comma-separated IMEIs' })
    @ApiQuery({ name: 'beginTime', description: 'Format: yyyy-MM-dd HH:mm:ss' })
    @ApiQuery({ name: 'endTime', description: 'Format: yyyy-MM-dd HH:mm:ss' })
    @ApiResponse({ status: 200, description: 'Returns alarm list from Jimi IoT' })
    async getAlarmList(
        @Query('imeis') imeis: string,
        @Query('beginTime') beginTime: string,
        @Query('endTime') endTime: string,
    ): Promise<any> {
        this.logger.log(`GET /api/v1/jimi/alarms - IMEIs: ${imeis} from ${beginTime} to ${endTime}`);
        return this.jimiClient.getAlarmList(imeis, beginTime, endTime);
    }

    @Patch('device/:imei')
    @ApiOperation({ summary: 'Update device/vehicle information' })
    @ApiParam({ name: 'imei', description: 'Device IMEI' })
    @ApiBody({ type: UpdateDeviceDto })
    @ApiResponse({ status: 200, description: 'Device information updated successfully' })
    async updateDevice(
        @Param('imei') imei: string,
        @Body() updateData: UpdateDeviceDto,
    ): Promise<any> {
        this.logger.log(`PATCH /api/v1/jimi/device/${imei}`);
        return this.jimiClient.updateDevice(imei, updateData);
    }
}
