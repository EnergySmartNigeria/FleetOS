import { Controller, Get, Post, Body, Put, Param, Delete, UseGuards, UseInterceptors, UploadedFile, BadRequestException } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth, ApiResponse, ApiParam, ApiConsumes } from '@nestjs/swagger';
import { FileInterceptor } from '@nestjs/platform-express';
import { memoryStorage } from 'multer';
import { extname } from 'path';
import { CompaniesService } from '../../users/companies.service';
import { DataIntelligenceService } from '../../admin/data-intelligence.service';
import { SupabaseStorageService } from '../../common/services/supabase-storage.service';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../../auth/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { Role } from '../../common/enums/role.enum';
import { Company } from '../../users/entities/company.entity';
import { CreateCompanyDto } from '../../users/dto/create-company.dto';

import { UpdateCompanyDto } from '../../users/dto/update-company.dto';

@ApiTags('Admin Companies')
@ApiBearerAuth()
@Controller('api/v1/admin/companies')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Role.ADMIN)
export class AdminCompaniesController {
    constructor(
        private readonly companiesService: CompaniesService,
        private readonly dataIntelligenceService: DataIntelligenceService,
        private readonly storageService: SupabaseStorageService,
    ) { }

    @Post()
    @ApiOperation({
        summary: 'Create a new client company',
        description: 'Creates a company and automatically provisions an initial admin user account using the contactEmail and provided password.'
    })
    @ApiResponse({ status: 201, description: 'Company and initial user created successfully', type: Company })
    @ApiResponse({ status: 400, description: 'Bad Request' })
    create(@Body() createCompanyDto: CreateCompanyDto) {
        return this.companiesService.create(createCompanyDto);
    }

    @Get()
    @ApiOperation({ summary: 'Get all client companies' })
    @ApiResponse({ status: 200, description: 'Returns list of all companies', type: [Company] })
    findAll() {
        return this.companiesService.findAll();
    }

    @Get('intelligence')
    @ApiOperation({ summary: 'Get portfolio-wide data science & health intelligence for all companies' })
    @ApiResponse({ status: 200, description: 'Returns health scores, churn risk, 30d forecasts, runway, and IoT upsell signals' })
    getPortfolioIntelligence() {
        return this.dataIntelligenceService.getCompanyPortfolioIntelligence();
    }

    @Get(':id/intelligence')
    @ApiOperation({ summary: 'Get deep data science & outlier intelligence for a single company' })
    @ApiParam({ name: 'id', description: 'The unique identifier of the company' })
    getCompanyIntelligence(@Param('id') id: string) {
        return this.dataIntelligenceService.getCompanyDeepIntelligence(id);
    }

    @Get(':id/details')
    @ApiOperation({ summary: 'Get complete 360° details for a company (IoTs, vehicles, cards, users, integrations, transactions)' })
    @ApiParam({ name: 'id', description: 'The unique identifier of the company' })
    @ApiResponse({ status: 200, description: 'Returns complete company details' })
    getFullDetails(@Param('id') id: string) {
        return this.companiesService.getFullDetails(id);
    }

    @Get(':id')
    @ApiOperation({ summary: 'Get a company by ID' })
    @ApiParam({ name: 'id', description: 'The unique identifier of the company' })
    @ApiResponse({ status: 200, description: 'Returns company details', type: Company })
    findOne(@Param('id') id: string) {
        return this.companiesService.findOne(id);
    }

    @Put(':id')
    @ApiOperation({ summary: 'Update a company' })
    @ApiParam({ name: 'id', description: 'The unique identifier of the company' })
    @ApiResponse({ status: 200, description: 'Company updated successfully', type: Company })
    @ApiResponse({ status: 400, description: 'Bad Request' })
    update(@Param('id') id: string, @Body() updateCompanyDto: UpdateCompanyDto) {
        return this.companiesService.update(id, updateCompanyDto);
    }

    @Post(':id/logo')
    @ApiOperation({ summary: 'Upload or replace a company logo (Admin)' })
    @ApiParam({ name: 'id', description: 'The unique identifier of the company' })
    @ApiConsumes('multipart/form-data')
    @ApiResponse({ status: 200, description: 'Logo uploaded and path saved', type: Company })
    @UseInterceptors(
        FileInterceptor('logo', {
            storage: memoryStorage(),
            fileFilter: (_req, file, cb) => {
                const allowed = /\.(jpg|jpeg|png|gif|svg|webp)$/i;
                if (!allowed.test(extname(file.originalname))) {
                    return cb(new BadRequestException('Only image files are allowed (jpg, png, gif, svg, webp)'), false);
                }
                cb(null, true);
            },
            limits: { fileSize: 5 * 1024 * 1024 }, // 5 MB max
        }),
    )
    async uploadLogo(@Param('id') id: string, @UploadedFile() file: any) {
        if (!file) {
            throw new BadRequestException('No file uploaded. Use field name "logo".');
        }

        const company = await this.companiesService.findOne(id);
        if (company && company.logoUrl) {
            await this.storageService.deleteLogo(company.logoUrl);
        }

        const uniqueSuffix = `${Date.now()}-${Math.round(Math.random() * 1e9)}`;
        const filename = `logo-${uniqueSuffix}${extname(file.originalname)}`;
        const logoUrl = await this.storageService.uploadLogo(file.buffer, filename, file.mimetype);
        return this.companiesService.update(id, { logoUrl } as any);
    }

    @Delete(':id')
    @ApiOperation({ summary: 'Delete a company' })
    @ApiParam({ name: 'id', description: 'The unique identifier of the company' })
    @ApiResponse({ status: 200, description: 'Company deleted successfully' })
    remove(@Param('id') id: string) {
        return this.companiesService.remove(id);
    }
}
