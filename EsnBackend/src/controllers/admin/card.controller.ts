import { Controller, Get, Post, Patch, Delete, Param, Body, UseGuards, UseInterceptors, UploadedFile, BadRequestException, Request } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiConsumes } from '@nestjs/swagger';
import { ApiTags, ApiOperation, ApiBearerAuth, ApiResponse, ApiParam, ApiBody } from '@nestjs/swagger';
import { OnafriqService } from '../../onafriq/onafriq.service';
import { IssueCardDto } from '../../onafriq/dto/issue-card.dto';
import { RequestCardDto } from '../../onafriq/dto/request-card.dto';
import { ChangePinDto } from '../../onafriq/dto/change-pin.dto';
import { InstantCardRegistrationResponseDto } from '../../onafriq/dto/onafriq-response.dto';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../../auth/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { Role } from '../../common/enums/role.enum';
import { OnafriqCard } from '../../onafriq/entities/onafriq-card.entity';
import { CardStatus } from '../../common/enums/card-status.enum';

@ApiTags('Admin Card')
@ApiBearerAuth()
@Controller('api/v1/admin/card')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Role.ADMIN)
export class AdminCardController {
  constructor(private readonly onafriqService: OnafriqService) { }

  @Get()
  @ApiOperation({ summary: 'Get all fuel cards' })
  @ApiResponse({ status: 200, description: 'Returns list of all cards', type: [OnafriqCard] })
  async getAllCards() {
    return this.onafriqService.getAllCards();
  }

  @Get('requested')
  @ApiOperation({ summary: 'Get all requested (not yet issued) cards' })
  @ApiResponse({ status: 200, description: 'Returns list of requested cards', type: [OnafriqCard] })
  async getRequestedCards() {
    return this.onafriqService.getRequestedCards();
  }

  @Get(':cardReference/status')
  @ApiOperation({
    summary: 'Check real-time status of a fuel card',
    description: 'Retrieves the current status of the card directly from the Onafriq payment provider API.'
  })
  @ApiParam({ name: 'cardReference', description: 'The Onafriq card reference ID (e.g., CRD-123456)' })
  @ApiResponse({ status: 200, description: 'Returns card status from Onafriq' })
  @ApiResponse({ status: 404, description: 'Card not found' })
  @ApiResponse({ status: 502, description: 'Failed to check card status – payment provider error' })
  async getCardStatus(@Param('cardReference') cardReference: string) {
    return this.onafriqService.checkCardStatus(cardReference);
  }

  @Post(':accountId/pin-change')
  @ApiOperation({
    summary: 'Change card PIN',
    description: 'Updates the PIN for a specific card account via the Onafriq API.'
  })
  @ApiParam({ name: 'accountId', description: 'The unique card account ID' })
  @ApiResponse({
    status: 200,
    description: 'PIN changed successfully',
    schema: { properties: { success: { type: 'boolean' } } }
  })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  @ApiResponse({ status: 502, description: 'PIN change failed – payment provider error' })
  async changePin(
    @Param('accountId') accountId: string,
    @Body() changePinDto: ChangePinDto,
  ) {
    return this.onafriqService.changePin(accountId, changePinDto);
  }

  @Post(':cardId/issue')
  @ApiOperation({
    summary: 'Issue a previously requested card',
    description: 'Triggers the Onafriq card issuance process for a card record that is currently in REQUESTED status. Optionally pass the Onafriq accountId and contractId (obtained from the card request details) to link the card to the correct customer account.'
  })
  @ApiParam({ name: 'cardId', description: 'The local database UUID of the card record to issue' })
  @ApiBody({ type: IssueCardDto })
  @ApiResponse({ status: 201, description: 'Card issued successfully and status updated to ACTIVE', type: OnafriqCard })
  @ApiResponse({ status: 400, description: 'Card has no printDetails — submit a card request first' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  @ApiResponse({ status: 404, description: 'Card record not found' })
  @ApiResponse({ status: 502, description: 'Issuance failed — payment provider error' })
  async issueCard(
    @Param('cardId') cardId: string,
    @Body() issueCardDto: IssueCardDto,
  ) {
    return this.onafriqService.issueNewCard(cardId, issueCardDto.accountId, issueCardDto.contractId);
  }

  @Post(':cardId/register-instant')
  @ApiOperation({
    summary: 'Register an Instant Issue card (Double Duty)',
    description:
      'Reads the printDetails from the stored card record, maps them to the Onafriq format, ' +
      'and registers the physical blank card via the Onafriq /api/v1/accounts/instant endpoint. ' +
      'Only the physical card\'s accountId (printed on the back of the card) is required in the body.',
  })
  @ApiParam({ name: 'cardId', description: 'The local database ID of the card record (from POST /api/v1/admin/card/request)' })
  @ApiBody({
    schema: {
      type: 'object',
      required: ['accountId'],
      properties: {
        accountId: {
          type: 'number',
          example: 2147483647,
          description: 'The blank card\'s account ID found on the back of the physical card',
        },
      },
    },
  })
  @ApiResponse({ status: 201, description: 'Card registered and linked successfully', type: InstantCardRegistrationResponseDto })
  @ApiResponse({ status: 404, description: 'Card record not found' })
  @ApiResponse({ status: 400, description: 'Card record has no printDetails - submit a card request first' })
  @ApiResponse({ status: 502, description: 'Onafriq registration failed' })
  async registerInstantCard(
    @Param('cardId') cardId: string,
    @Body('accountId') accountId: number,
  ) {
    return this.onafriqService.registerInstantCardFromRecord(cardId, accountId);
  }

  @Post('import')
  @ApiOperation({
    summary: 'Directly import a registered Onafriq card',
    description: 'Pulls an already registered/active card from Onafriq and assigns it directly to a company in the ACTIVE status. This bypasses the normal Request -> Issue flow.'
  })
  @ApiBody({
    schema: {
      type: 'object',
      required: ['accountId', 'companyId'],
      properties: {
        accountId: { type: 'string', description: 'The Onafriq account ID of the registered card' },
        companyId: { type: 'string', description: 'The UUID of the company to assign this card to' },
        contractId: { type: 'string', description: 'Optional 4-digit last-4 card ID' },
        contract: { type: 'string', description: 'Optional client/lessee contract name (e.g. IHS Towers)' }
      }
    }
  })
  @ApiResponse({ status: 201, description: 'Card successfully imported and activated', type: OnafriqCard })
  @ApiResponse({ status: 400, description: 'Card is already registered locally' })
  async importRegisteredCard(@Body() body: { accountId: string; companyId: string; contractId?: string; contract?: string }) {
    return this.onafriqService.importRegisteredCard(body.accountId, body.companyId, body.contractId, body.contract);
  }

  @Post('import-csv')
  @UseInterceptors(FileInterceptor('file'))
  @ApiConsumes('multipart/form-data')
  @ApiOperation({
    summary: 'Bulk import registered Onafriq cards via CSV',
    description: 'Upload a CSV file with columns: accountId, contractId. Each row is imported and assigned to the given companyId. Processing happens asynchronously in the background with a 10-second delay between calls to avoid rate limits.'
  })
  @ApiBody({
    schema: {
      type: 'object',
      required: ['file', 'companyId'],
      properties: {
        file: { type: 'string', format: 'binary', description: 'CSV file with headers: accountId, contractId' },
        companyId: { type: 'string', description: 'UUID of the company to assign all imported cards to' }
      }
    }
  })
  @ApiResponse({ status: 202, description: 'Bulk import accepted and processing in background' })
  @ApiResponse({ status: 400, description: 'No file uploaded or CSV is empty' })
  async bulkImportCards(
    @UploadedFile() file: any,
    @Body('companyId') companyId: string,
    @Request() req: any,
  ) {
    if (!file) throw new BadRequestException('No file uploaded. Use field name "file".');
    if (!companyId) throw new BadRequestException('companyId is required.');
    return this.onafriqService.processBulkImport(companyId, file.buffer, req.user.email);
  }

  @Get('failed-imports/:companyId')
  @ApiOperation({
    summary: 'Get failed bulk import ledger',
    description: 'Retrieves all failed card import attempts for a specific company.'
  })
  @ApiParam({ name: 'companyId', description: 'UUID of the company' })
  @ApiResponse({ status: 200, description: 'List of failed imports' })
  async getFailedBulkImports(@Param('companyId') companyId: string) {
    return this.onafriqService.getFailedBulkImports(companyId);
  }

  @Post('request')
  @ApiOperation({
    summary: 'Request a new fuel card',

    description: 'Creates a local card record in REQUESTED status.'
  })
  @ApiResponse({ status: 201, description: 'Card requested successfully', type: OnafriqCard })
  async requestCard(@Body() requestCardDto: RequestCardDto) {
    return this.onafriqService.requestCard(
      requestCardDto.companyId,
      requestCardDto.printDetails || {},
      requestCardDto.cid,
      requestCardDto.contractId
    );
  }

  @Get('ping')
  @ApiOperation({ summary: 'Ping the Onafriq service' })
  @ApiResponse({ status: 200, description: 'Onafriq service is reachable' })
  @ApiResponse({ status: 503, description: 'Payment provider connectivity test failed' })
  async ping() {
    return this.onafriqService.ping();
  }

  @Patch(':cardReference/toggle-status')
  @ApiOperation({ summary: 'Toggle card status (Suspend/Activate)' })
  @ApiParam({ name: 'cardReference', description: 'The Onafriq card reference ID' })
  @ApiBody({ schema: { type: 'object', properties: { action: { type: 'string', enum: ['LOCK', 'UNLOCK'] } } } })
  @ApiResponse({ status: 200, description: 'Card status updated successfully' })
  async toggleCardStatus(
    @Param('cardReference') cardReference: string,
    @Body('action') action: 'LOCK' | 'UNLOCK',
  ) {
    return this.onafriqService.updateCardStatus(cardReference, action);
  }

  @Post(':cardReference/load')
  @ApiOperation({ summary: 'Load funds to a card (Top-up)' })
  @ApiParam({ name: 'cardReference', description: 'The Onafriq card reference ID' })
  @ApiBody({ schema: { type: 'object', properties: { amount: { type: 'number', example: 5000 } } } })
  @ApiResponse({ status: 200, description: 'Funds loaded successfully' })
  async loadCard(
    @Param('cardReference') cardReference: string,
    @Body('amount') amount: number,
  ) {
    // We pass 'admin' as the user ID to simplify tracking since this is an admin action
    return this.onafriqService.loadCard('admin', cardReference, amount);
  }

  @Get(':cardReference/transactions')
  @ApiOperation({ summary: 'Get transaction history for a card' })
  @ApiParam({ name: 'cardReference', description: 'The Onafriq card reference ID' })
  @ApiResponse({ status: 200, description: 'Returns list of card transactions' })
  async getCardTransactions(@Param('cardReference') cardReference: string) {
    return this.onafriqService.getCardUsage(cardReference);
  }

  @Patch(':cardId/edit')
  @ApiOperation({
    summary: 'Edit a card record',
    description: 'Allows admin to reassign a card to a different company, change its status, or unassign it from a vehicle.',
  })
  @ApiParam({ name: 'cardId', description: 'The local UUID of the card record' })
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        companyId: { type: 'string', description: 'New company UUID to reassign this card to' },
        status: {
          type: 'string',
          enum: ['requested', 'pending', 'active', 'locked', 'expired', 'cancelled'],
          description: 'New card status',
        },
        vehicleId: { type: 'string', nullable: true, description: 'Vehicle UUID to assign, or null to unassign from vehicle' },
        contractId: { type: 'string', nullable: true, description: '4-digit card last-4 ID' },
        contract: { type: 'string', nullable: true, description: 'Client/lessee contract name (e.g. IHS Towers)' },
      },
    },
  })
  @ApiResponse({ status: 200, description: 'Card updated successfully', type: OnafriqCard })
  @ApiResponse({ status: 404, description: 'Card not found' })
  async editCard(
    @Param('cardId') cardId: string,
    @Body() body: { companyId?: string; status?: CardStatus; vehicleId?: string | null; contractId?: string | null; contract?: string | null },
  ) {
    return this.onafriqService.updateCardAdmin(cardId, body);
  }

  @Delete(':cardId')
  @ApiOperation({
    summary: 'Delete a card record',
    description: 'Permanently removes a fuel card record from the database and safely unlinks associated records.',
  })
  @ApiParam({ name: 'cardId', description: 'The local UUID or card reference of the card record to delete' })
  @ApiResponse({ status: 200, description: 'Card deleted successfully' })
  @ApiResponse({ status: 404, description: 'Card not found' })
  async deleteCard(@Param('cardId') cardId: string) {
    return this.onafriqService.deleteCard(cardId);
  }
}
