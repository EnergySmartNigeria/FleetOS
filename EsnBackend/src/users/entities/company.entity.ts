import { ApiProperty } from '@nestjs/swagger';
import {
    Entity,
    PrimaryGeneratedColumn,
    Column,
    CreateDateColumn,
    UpdateDateColumn,
    OneToMany,
} from 'typeorm';
import { User } from './user.entity';

@Entity('companies')
export class Company {
    @ApiProperty({ example: 'a1b2c3d4-e5f6-7890-abcd-ef1234567890', description: 'Unique company ID' })
    @PrimaryGeneratedColumn('uuid')
    id: string;

    @ApiProperty({ example: 'Acme Corp Ltd', description: 'Legal name of the company' })
    @Column({ unique: true })
    legalName: string;

    @ApiProperty({ example: 'Logistics & Haulage', description: 'Client industry vertical for market & energy segmentation', required: false })
    @Column({ type: 'varchar', length: 120, nullable: true })
    industry: string | null;

    @ApiProperty({ example: 'CARDS_AND_IOT', description: 'Service deployment tier (CARDS_ONLY, CARDS_AND_IOT, IOT_ONLY)', required: false })
    @Column({ type: 'varchar', length: 40, nullable: true })
    serviceTier: string | null;

    @ApiProperty({ example: 'TAX-123456', description: 'Tax Identification Number', required: false })
    @Column({ nullable: true })
    taxId: string;

    @ApiProperty({ example: '123 Business St, Lagos', description: 'Physical address', required: false })
    @Column({ nullable: true })
    address: string;

    @ApiProperty({ example: 'contact@acme.com', description: 'Main contact email' })
    @Column()
    contactEmail: string;

    @ApiProperty({ example: '+2348000000000', description: 'Main contact phone number', required: false })
    @Column({ nullable: true })
    contactPhone: string;

    @ApiProperty({ description: 'Company settings and preferences stored as JSONB', required: false })
    @Column({ type: 'jsonb', nullable: true, default: {} })
    preferences: any;

    @ApiProperty({ description: 'Configured operating regions/hubs for multi-region fleets', example: ['Lagos', 'Abuja / FCT', 'Port Harcourt'], required: false })
    @Column({ type: 'jsonb', default: () => "'[]'::jsonb" })
    regions: string[];

    @ApiProperty({ example: '/uploads/logos/logo-abc.png', description: 'URL path to the company logo', required: false })
    @Column({ nullable: true })
    logoUrl: string;

    @ApiProperty({ example: 25000, description: 'Low balance alert threshold per card in NGN (set at onboarding, default 25,000)', required: false })
    @Column({ type: 'decimal', precision: 12, scale: 2, default: 25000 })
    lowBalanceThreshold: number;

    @ApiProperty({ description: 'Remaining prepaid AI credits (1 credit = 1,000 tokens)', default: 0 })
    @Column({ type: 'int', default: 0 })
    aiCreditsBalance: number;

    @ApiProperty({ description: 'Cumulative lifetime AI credits purchased/granted', default: 0 })
    @Column({ type: 'int', default: 0 })
    aiCreditsTotalPurchased: number;

    @ApiProperty({ description: 'Enables company-supplied Anthropic API key (BYOK)', default: false })
    @Column({ type: 'boolean', default: false })
    aiByokEnabled: boolean;

    @Column({ type: 'text', nullable: true })
    aiByokEncryptedKey: string | null;

    @ApiProperty({ description: 'Last 4 characters of BYOK Anthropic key for masked UI display', required: false })
    @Column({ type: 'varchar', length: 16, nullable: true })
    aiByokKeyLast4: string | null;

    @OneToMany(() => User, (user) => user.company)
    users: User[];

    @ApiProperty({ description: 'Company creation timestamp' })
    @CreateDateColumn()
    createdAt: Date;

    @ApiProperty({ description: 'Last company update timestamp' })
    @UpdateDateColumn()
    updatedAt: Date;

    @ApiProperty({ description: 'Total number of cards assigned to the company', required: false, example: 5 })
    cardCount?: number;

    @ApiProperty({ description: 'Total wallet balance for the company', required: false, example: 895000 })
    walletBalance?: number;

    @ApiProperty({ description: 'Total balance loaded across company cards', required: false, example: 105000 })
    cardBalance?: number;

    @ApiProperty({ description: 'Total company balance (wallet + cards)', required: false, example: 1000000 })
    balance?: number;

    @ApiProperty({ description: 'Current calendar month card spend', required: false, example: 0 })
    monthlySpend?: number;

    @ApiProperty({ description: 'All-time total card spend', required: false, example: 205230 })
    totalSpend?: number;
}
