import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth, ApiResponse } from '@nestjs/swagger';
import { TransactionsService } from '../../transactions/transactions.service';
import { TransactionQueryDto } from '../../transactions/dto/transaction-query.dto';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../../auth/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Role } from '../../common/enums/role.enum';
import { Transaction } from '../../transactions/entities/transaction.entity';

@ApiTags('Client Transactions')
@ApiBearerAuth()
@Controller('api/v1/client/transactions')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Role.CLIENT)
export class ClientTransactionsController {
  constructor(private readonly transactionsService: TransactionsService) { }

  @Get()
  @ApiOperation({ summary: 'Get paginated list of aggregated user transactions' })
  @ApiResponse({
    status: 200,
    description: 'Returns paginated transaction list including synced card transactions',
    schema: {
      type: 'object',
      properties: {
        data: {
          type: 'array',
          items: { $ref: '#/components/schemas/Transaction' }
        },
        total: { type: 'number', example: 50 },
        page: { type: 'number', example: 1 },
        limit: { type: 'number', example: 10 }
      }
    }
  })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  async getTransactions(
    @CurrentUser() user: any,
    @Query() query: TransactionQueryDto,
  ) {
    return this.transactionsService.getAggregatedTransactions(user.id, query, user.companyId);
  }
}
