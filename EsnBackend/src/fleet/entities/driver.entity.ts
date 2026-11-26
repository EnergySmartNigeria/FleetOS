import {
    Entity,
    PrimaryGeneratedColumn,
    Column,
    CreateDateColumn,
    UpdateDateColumn,
    ManyToOne,
    OneToMany,
} from 'typeorm';
import { ApiProperty } from '@nestjs/swagger';
import { Company } from '../../users/entities/company.entity';
import { Vehicle } from './vehicle.entity';
import { SafetyIncident } from './safety-incident.entity';

@Entity('drivers')
export class Driver {
    @ApiProperty({ example: 'a1b2c3d4-e5f6-7890-abcd-ef1234567890' })
    @PrimaryGeneratedColumn('uuid')
    id: string;

    @ApiProperty({ example: 'John' })
    @Column()
    firstName: string;

    @ApiProperty({ example: 'Doe' })
    @Column()
    lastName: string;

    @ApiProperty({ example: 'john.doe@example.com' })
    @Column({ unique: true })
    email: string;

    @ApiProperty({ example: '+2348012345678' })
    @Column()
    phoneNumber: string;

    @ApiProperty({ example: 'DL-12345678' })
    @Column({ unique: true })
    licenseNumber: string;

    @ApiProperty({ example: '2027-06-30', required: false })
    @Column({ type: 'varchar', nullable: true })
    licenseExpiry?: string | null;

    @ApiProperty({ example: 'EMP-0412', required: false })
    @Column({ type: 'varchar', nullable: true })
    staffId?: string | null;

    @ApiProperty({ example: 'Lagos', required: false })
    @Column({ type: 'varchar', nullable: true })
    region?: string | null;

    @ApiProperty({ example: false, required: false })
    @Column({ default: false })
    isPoolDriver: boolean;

    @ApiProperty({ example: '2024-01-15T00:00:00Z' })
    @Column({ default: () => 'CURRENT_TIMESTAMP' })
    joinDate: Date;

    @ApiProperty({ example: false })
    @Column({ default: false })
    isEnrolledInTraining: boolean;

    @ManyToOne(() => Company)
    company: Company;

    @Column()
    companyId: string;

    @OneToMany(() => Vehicle, (vehicle) => vehicle.driver)
    vehicles: Vehicle[];

    @OneToMany(() => SafetyIncident, (incident) => incident.driver)
    incidents: SafetyIncident[];

    @CreateDateColumn()
    createdAt: Date;

    @UpdateDateColumn()
    updatedAt: Date;
}
