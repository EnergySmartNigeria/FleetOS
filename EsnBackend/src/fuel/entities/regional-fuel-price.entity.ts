import {
    Entity,
    PrimaryGeneratedColumn,
    Column,
    CreateDateColumn,
    UpdateDateColumn,
    Unique,
} from 'typeorm';
import { ApiProperty } from '@nestjs/swagger';

export type RegionalFuelType = 'PMS' | 'AGO' | 'DPK';

@Entity('regional_fuel_prices')
@Unique(['state', 'fuelType'])
export class RegionalFuelPrice {
    @ApiProperty()
    @PrimaryGeneratedColumn('uuid')
    id: string;

    @ApiProperty({ example: 'Oyo' })
    @Column({ type: 'varchar', length: 80 })
    state: string;

    @ApiProperty({ example: 'Ibadan', required: false })
    @Column({ type: 'varchar', length: 100, nullable: true })
    city: string | null;

    @ApiProperty({ enum: ['PMS', 'AGO', 'DPK'], example: 'PMS' })
    @Column({ type: 'varchar', length: 16, default: 'PMS' })
    fuelType: RegionalFuelType;

    @ApiProperty({ example: 1380 })
    @Column('decimal', { precision: 10, scale: 2 })
    pricePerLitre: number;

    @ApiProperty({ example: 'Admin Benchmark' })
    @Column({ type: 'varchar', length: 80, default: 'Admin Benchmark' })
    source: string;

    @ApiProperty({ required: false })
    @Column({ type: 'varchar', length: 120, nullable: true })
    updatedBy: string | null;

    @CreateDateColumn()
    createdAt: Date;

    @UpdateDateColumn()
    updatedAt: Date;
}
