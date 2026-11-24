import {
    Entity,
    PrimaryGeneratedColumn,
    Column,
    CreateDateColumn,
    UpdateDateColumn,
} from 'typeorm';
import { ApiProperty } from '@nestjs/swagger';

@Entity('fuel_station_brands')
export class FuelStationBrand {
    @ApiProperty()
    @PrimaryGeneratedColumn('uuid')
    id: string;

    @ApiProperty({ example: 'TotalEnergies' })
    @Column({ type: 'varchar', length: 100, unique: true })
    name: string;

    @ApiProperty({ required: false, description: 'Brand logo image URL or base64 data URI' })
    @Column({ type: 'text', nullable: true })
    logoUrl: string | null;

    @ApiProperty({ required: false, example: 'https://totalenergies.ng' })
    @Column({ type: 'varchar', length: 200, nullable: true })
    website: string | null;

    @ApiProperty({ required: false, example: 'Major national retail network' })
    @Column({ type: 'varchar', length: 255, nullable: true })
    notes: string | null;

    @ApiProperty({ default: true })
    @Column({ type: 'boolean', default: true })
    isActive: boolean;

    @CreateDateColumn()
    createdAt: Date;

    @UpdateDateColumn()
    updatedAt: Date;
}
