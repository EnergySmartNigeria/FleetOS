import { Controller, Get, Post, Query, UseGuards, UseInterceptors, UploadedFile, BadRequestException } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiTags, ApiOperation, ApiBearerAuth, ApiResponse, ApiQuery } from '@nestjs/swagger';
import { TransactionsService } from '../../transactions/transactions.service';
import { TransactionQueryDto } from '../../transactions/dto/transaction-query.dto';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../../auth/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { Role } from '../../common/enums/role.enum';
import { Transaction } from '../../transactions/entities/transaction.entity';
import { TransactionType } from '../../common/enums/transaction-type.enum';

@ApiTags('Admin Transactions')
@ApiBearerAuth()
@Controller('api/v1/admin/transactions')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Role.ADMIN)
export class AdminTransactionsController {
    constructor(private readonly transactionsService: TransactionsService) { }

    @Get()
    @ApiOperation({ summary: 'Get all transactions across all companies' })
    @ApiQuery({ name: 'page', required: false, type: Number })
    @ApiQuery({ name: 'limit', required: false, type: Number })
    @ApiQuery({ name: 'startDate', required: false, type: String })
    @ApiQuery({ name: 'endDate', required: false, type: String })
    @ApiQuery({ name: 'type', required: false, enum: ['card_spend', 'wallet_funding', 'withdrawal', 'card_load', 'fee'] })
    @ApiResponse({ status: 200, description: 'Return all transactions ordered by most recent', type: [Transaction] })
    async getAllTransactions(@Query() query: TransactionQueryDto) {
        return this.transactionsService.findAllTransactions(query);
    }

    @Get('card-activity')
    @ApiOperation({ summary: 'Get all card-related activity (Loads and Spends) across the system' })
    @ApiQuery({ name: 'page', required: false, type: Number })
    @ApiQuery({ name: 'limit', required: false, type: Number })
    @ApiQuery({ name: 'startDate', required: false, type: String })
    @ApiQuery({ name: 'endDate', required: false, type: String })
    @ApiResponse({ status: 200, description: 'Return all card-related transactions' })
    async getCardActivity(@Query() query: TransactionQueryDto) {
        // Force the service to only return card loads and card spends
        return this.transactionsService.findAllCardActivity(query);
    }

    @Post('upload-csv')
    @ApiOperation({ summary: 'Upload previous transactions via CSV' })
    @UseInterceptors(FileInterceptor('file'))
    async uploadCsv(@UploadedFile() file: any) {
        if (!file || !file.buffer) {
            throw new BadRequestException('No CSV file provided in the "file" field');
        }
        return this.transactionsService.uploadTransactionsCsv(file.buffer);
    }
}
