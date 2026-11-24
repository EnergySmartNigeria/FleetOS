import { Controller, Get, Post, Patch, Param, Body, Query, UseGuards } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth, ApiResponse, ApiParam, ApiQuery, ApiBody } from '@nestjs/swagger';
import { OnafriqService } from '../../onafriq/onafriq.service';
import { UpdateCardStatusDto } from '../../onafriq/dto/update-card-status.dto';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../../auth/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Role } from '../../common/enums/role.enum';
import { SensitiveCardInfoDto } from '../../onafriq/dto/sensitive-card-info.dto';
import { GetCardDataDto } from '../../onafriq/dto/get-card-data.dto';
import { ReplaceCardDto } from '../../onafriq/dto/replace-card.dto';
import { TransferFundsDto } from '../../onafriq/dto/transfer-funds.dto';
import { TransactionHistoryQueryDto } from '../../onafriq/dto/transaction-history-query.dto';
import { OnafriqUpdateCardStatusDto } from '../../onafriq/dto/onafriq-update-card-status.dto';
import { ReverseTransactionDto } from '../../onafriq/dto/reverse-transaction.dto';
import { RequestCardDto } from '../../onafriq/dto/request-card.dto';
import {
  CardBalanceResponseDto,
  TransferFundsResponseDto,
  TransactionHistoryResponseDto,
  SensitiveCardInfoResponseDto,
  CardDataResponseDto,
  InstantCardRegistrationResponseDto,
  ReverseTransactionResponseDto,
} from '../../onafriq/dto/onafriq-response.dto';
import { OnafriqCard } from '../../onafriq/entities/onafriq-card.entity';
import { FleetService } from '../../fleet/fleet.service';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Company } from '../../users/entities/company.entity';
import { CardStatus } from '../../common/enums/card-status.enum';

@ApiTags('Client Card')
@ApiBearerAuth()
@Controller('api/v1/client/card')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Role.ADMIN, Role.CLIENT)
export class ClientCardController {
  constructor(
    private readonly onafriqService: OnafriqService,
    private readonly fleetService: FleetService,
    @InjectRepository(OnafriqCard)
    private readonly cardRepo: Repository<OnafriqCard>,
    @InjectRepository(Company)
    private readonly companyRepo: Repository<Company>,
  ) { }

  @Get()
  @ApiOperation({ summary: 'Get all cards for the company' })
  @ApiResponse({ status: 200, description: 'Returns list of company cards', type: [OnafriqCard] })
  async getCompanyCards(@CurrentUser() user: any) {
    return this.onafriqService.getCardsByCompanyId(user.companyId);
  }

  @Get('low-balance')
  @ApiOperation({ summary: 'Get all company cards at or below the company low balance threshold' })
  async getLowBalanceCards(@CurrentUser() user: any) {
    const [company, cards] = await Promise.all([
      this.companyRepo.findOne({ where: { id: user.companyId } }),
      this.cardRepo.find({
        where: { companyId: user.companyId },
        relations: ['vehicle'],
        order: { updatedAt: 'DESC' },
      }),
    ]);

    const threshold = Number(company?.lowBalanceThreshold ?? 5000);
    const activeCards = cards.filter((c) => c.status !== CardStatus.CANCELLED);

    const lowBalanceCards = activeCards
      .map((c) => {
        const rawBal = c.metadata?.balance;
        const balance = rawBal !== undefined && !isNaN(Number(rawBal)) ? Number(rawBal) : null;
        return {
          id: c.id,
          cardReference: c.cardReference,
          maskedCardNumber: c.maskedCardNumber || c.cardReference || 'Unassigned Card',
          status: c.status,
          balance,
          threshold,
          deficit: balance !== null ? Math.max(0, threshold - balance) : threshold,
          vehicleId: c.vehicleId || null,
          vehiclePlate: c.vehicle?.plateNumber || null,
          vehicleName: c.vehicle
            ? [c.vehicle.make, c.vehicle.model].filter(Boolean).join(' ') || c.vehicle.plateNumber
            : null,
          fuelType: (c.vehicle as any)?.fuelType || c.metadata?.fuelType || null,
          lastSyncAt: c.lastSyncAt || c.updatedAt,
        };
      })
      .filter((c) => c.balance !== null && c.balance <= threshold)
      .sort((a, b) => (a.balance ?? 0) - (b.balance ?? 0));

    const totalDeficit = lowBalanceCards.reduce((sum, c) => sum + c.deficit, 0);

    return {
      threshold,
      totalCards: activeCards.length,
      lowBalanceCount: lowBalanceCards.length,
      totalDeficit,
      cards: lowBalanceCards,
    };
  }

  @Get('unassigned')
  @ApiOperation({ summary: 'Get all issued but unassigned cards for the company' })
  @ApiResponse({ status: 200, description: 'Returns list of unassigned cards', type: [OnafriqCard] })
  async getUnassignedCards(@CurrentUser() user: any) {
    return this.onafriqService.getUnassignedCards(user.companyId);
  }

  @Post('request')
  @ApiOperation({ summary: 'Request a new fuel card for the company' })
  @ApiResponse({ status: 201, description: 'Card request submitted', type: OnafriqCard })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  async requestCard(@CurrentUser() user: any, @Body() requestDto: RequestCardDto) {
    return this.onafriqService.requestCard(
      user.companyId,
      requestDto.printDetails,
      requestDto.cid,
      requestDto.contractId
    );
  }

  @Post('get-card-data')
  @ApiOperation({ summary: 'Get encrypted card data block' })
  @ApiResponse({ status: 201, description: 'Returns encrypted card data', type: CardDataResponseDto })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  @ApiResponse({ status: 502, description: 'Failed to retrieve card data – payment provider error' })
  async getCardData(@Body() getCardDataDto: GetCardDataDto) {
    return this.onafriqService.getCardData(getCardDataDto);
  }

  @Get(':vehicleId')
  @ApiOperation({ summary: 'Get card details for a specific vehicle' })
  @ApiParam({ name: 'vehicleId', description: 'The ID of the vehicle' })
  @ApiResponse({ status: 200, description: 'Returns vehicle card details', type: OnafriqCard })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  @ApiResponse({ status: 404, description: 'No card found for this vehicle' })
  async getCard(@Param('vehicleId') vehicleId: string) {
    return this.onafriqService.getCardByVehicleId(vehicleId);
  }

  @Post(':vehicleId/activate')
  @ApiOperation({ summary: 'Activate card for a specific vehicle' })
  @ApiParam({ name: 'vehicleId', description: 'The ID of the vehicle' })
  @ApiResponse({ status: 201, description: 'Card activated successfully', type: OnafriqCard })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  @ApiResponse({ status: 404, description: 'No card found for this vehicle' })
  @ApiResponse({ status: 502, description: 'Card activation failed – payment provider error' })
  async activateCard(@Param('vehicleId') vehicleId: string) {
    return this.onafriqService.activateCard(vehicleId);
  }


  @Post(':accountId/pci-info')
  @ApiOperation({ summary: 'Retrieve sensitive card info (PCI)' })
  @ApiParam({ name: 'accountId', description: 'The card account ID' })
  @ApiResponse({ status: 201, description: 'Returns sensitive card information', type: SensitiveCardInfoResponseDto })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  @ApiResponse({ status: 502, description: 'Failed to retrieve sensitive card info – payment provider error' })
  async getSensitiveInfo(
    @Param('accountId') accountId: string,
    @Body() sensitiveInfoDto: SensitiveCardInfoDto,
  ) {
    return this.onafriqService.getSensitiveCardInfo(accountId, sensitiveInfoDto);
  }


  @Get(':accountId/balance')
  @ApiOperation({ summary: 'Get card balance from Onafriq' })
  @ApiParam({ name: 'accountId', description: 'The card account ID' })
  @ApiResponse({
    status: 200,
    description: 'Returns card balance',
    type: CardBalanceResponseDto
  })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  @ApiResponse({ status: 502, description: 'Failed to retrieve card balance – payment provider error' })
  async getBalance(@Param('accountId') accountId: string) {
    return this.onafriqService.getCardBalance(accountId);
  }

  @Post(':accountId/details')
  @ApiOperation({
    summary: 'Get full account / card holder profile from Onafriq',
    description: 'Returns the complete card holder profile including personal details, card status, and last 4 digits. If companyId/contractId are provided, the system will auto-link or update the local card record.',
  })
  @ApiParam({ name: 'accountId', description: 'The card account ID' })
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        companyId: { type: 'string', description: 'Optional UUID of the company to link/update' },
        contractId: { type: 'string', description: 'Optional contract ID to assign' },
      },
    },
  })
  @ApiResponse({
    status: 200,
    description: 'Returns full account details',
    schema: {
      type: 'object',
      properties: {
        firstName: { type: 'string', example: 'John' },
        middleName: { type: 'string', example: 'Jane' },
        lastName: { type: 'string', example: 'Doe' },
        preferredName: { type: 'string', example: 'John Doe' },
        otherCustomerID: { type: 'string' },
        address1: { type: 'string' },
        address2: { type: 'string' },
        address3: { type: 'string' },
        city: { type: 'string' },
        country: { type: 'string' },
        stateRegion: { type: 'string' },
        postalCode: { type: 'string' },
        birthDate: { type: 'string' },
        idType: { type: 'string' },
        idValue: { type: 'string' },
        mobilePhoneNumber: { type: 'string' },
        alternatePhoneNumber: { type: 'string' },
        emailAddress: { type: 'string' },
        solId: { type: 'string' },
        subCompany: { type: 'string' },
        cardStatus: { type: 'string', example: 'ACTIVE' },
        cardHash: { type: 'string' },
        l4: { type: 'string', example: '1244', description: 'Last 4 digits of the card' },
      },
    },
  })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  @ApiResponse({ status: 502, description: 'Failed to retrieve account details – payment provider error' })
  async getAccountDetails(
    @Param('accountId') accountId: string,
    @Body('companyId') companyId?: string,
    @Body('contractId') contractId?: string,
  ) {
    return this.onafriqService.getAccountDetails(accountId, contractId, companyId);
  }


  @Patch(':accountId/status')
  @ApiOperation({ summary: 'Update card status on Onafriq' })
  @ApiParam({ name: 'accountId', description: 'The card account ID' })
  @ApiResponse({
    status: 200,
    description: 'Card status updated on Onafriq',
    schema: { properties: { success: { type: 'boolean' } } }
  })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  @ApiResponse({ status: 502, description: 'Card status update failed – payment provider error' })
  async updateOnafriqStatus(
    @Param('accountId') accountId: string,
    @Body() updateCardStatusDto: OnafriqUpdateCardStatusDto,
  ) {
    return this.onafriqService.updateOnafriqCardStatus(accountId, updateCardStatusDto);
  }

  @Post(':accountId/replace')
  @ApiOperation({ summary: 'Request card replacement' })
  @ApiParam({ name: 'accountId', description: 'The card account ID' })
  @ApiResponse({ status: 201, description: 'Card replacement request submitted', type: InstantCardRegistrationResponseDto })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  @ApiResponse({ status: 502, description: 'Card replacement failed – payment provider error' })
  async replaceCard(
    @Param('accountId') accountId: string,
    @Body() replaceCardDto: ReplaceCardDto,
  ) {
    return this.onafriqService.replaceCard(accountId, replaceCardDto);
  }

  @Post(':accountId/transfer')
  @ApiOperation({ summary: 'Transfer funds to another card' })
  @ApiParam({ name: 'accountId', description: 'The source card account ID' })
  @ApiResponse({ status: 201, description: 'Transfer successful', type: TransferFundsResponseDto })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  @ApiResponse({ status: 502, description: 'Fund transfer failed – payment provider error' })
  async transferFunds(
    @Param('accountId') accountId: string,
    @Body() transferFundsDto: TransferFundsDto,
  ) {
    return this.onafriqService.transferFunds(accountId, transferFundsDto);
  }

  @Get(':accountId/transactions')
  @ApiOperation({ summary: 'Get recent transaction history directly from Onafriq' })
  @ApiParam({ name: 'accountId', description: 'The card account ID' })
  @ApiResponse({ status: 200, description: 'Returns transaction history', type: TransactionHistoryResponseDto })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  @ApiResponse({ status: 502, description: 'Failed to retrieve transaction history – payment provider error' })
  async getTransactionHistory(
    @Param('accountId') accountId: string,
    @Query() query: TransactionHistoryQueryDto,
  ) {
    return this.onafriqService.getTransactionHistory(accountId, query);
  }

  @Post('transactions/reverse')
  @ApiOperation({
    summary: 'Request a transaction reversal',
    description: 'Submits a request to reverse a specific transaction. Subject to payment provider approval and rules.'
  })
  @ApiResponse({ status: 201, description: 'Transaction reversal request submitted', type: ReverseTransactionResponseDto })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  @ApiResponse({ status: 502, description: 'Transaction reversal failed – payment provider error' })
  async reverseTransaction(@Body() reverseTransactionDto: ReverseTransactionDto) {
    return this.onafriqService.reverseTransaction(reverseTransactionDto);
  }

  @Patch(':vehicleId/status')
  @ApiOperation({
    summary: 'Update card tracking status by vehicle',
    description: 'Updates the active tracking status (e.g., ACTIVE, FROZEN) for the card associated with a specific vehicle.'
  })
  @ApiParam({ name: 'vehicleId', description: 'The unique vehicle ID' })
  @ApiResponse({ status: 200, description: 'Card tracking status updated', type: OnafriqCard })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  @ApiResponse({ status: 404, description: 'No card found for this vehicle' })
  @ApiResponse({ status: 502, description: 'Failed to update tracking status – payment provider error' })
  async updateCardStatus(
    @Param('vehicleId') vehicleId: string,
    @Body() updateCardStatusDto: UpdateCardStatusDto,
  ) {
    const card = await this.onafriqService.getCardByVehicleId(vehicleId);
    return this.onafriqService.updateCardStatus(
      card.cardReference,
      updateCardStatusDto.action,
    );
  }

  @Post(':cardId/assign')
  @ApiOperation({ summary: 'Assign an unassigned card to a vehicle' })
  @ApiParam({ name: 'cardId', description: 'The card ID to assign' })
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        vehicleId: { type: 'string', description: 'The vehicle ID to bind to' },
      },
    },
  })
  @ApiResponse({ status: 200, description: 'Card assigned successfully' })
  async assignCard(
    @CurrentUser() user: any,
    @Param('cardId') cardId: string,
    @Body('vehicleId') vehicleId: string
  ) {
    return this.fleetService.bindCardById(vehicleId, cardId, user.companyId);
  }

  @Post(':cardId/unassign')
  @ApiOperation({ summary: 'Unassign a card from a vehicle' })
  @ApiParam({ name: 'cardId', description: 'The card ID to unassign' })
  @ApiResponse({ status: 200, description: 'Card unassigned successfully' })
  async unassignCard(
    @CurrentUser() user: any,
    @Param('cardId') cardId: string
  ) {
    return this.fleetService.unbindCardById(cardId, user.companyId);
  }
}
