import { Injectable, Logger, NotFoundException, BadRequestException, OnModuleInit } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DataSource } from 'typeorm';
import * as fs from 'fs';
import * as path from 'path';
import { VehicleDocument, VehicleDocumentType } from './entities/vehicle-document.entity';
import { Vehicle } from './entities/vehicle.entity';
import { Driver } from './entities/driver.entity';

export const STATUTORY_DOCUMENT_CATALOG: Array<{
  type: VehicleDocumentType;
  label: string;
  core: boolean;
  hasExpiry: boolean;
}> = [
  { type: 'VEHICLE_LICENSE', label: 'Vehicle License', core: true, hasExpiry: true },
  { type: 'INSURANCE', label: 'Insurance Certificate', core: true, hasExpiry: true },
  { type: 'ROADWORTHINESS', label: 'Roadworthiness', core: true, hasExpiry: true },
  { type: 'HACKNEY_PERMIT', label: 'Hackney Permit', core: true, hasExpiry: true },
  { type: 'CMR', label: 'CMR Certificate', core: true, hasExpiry: true },
  { type: 'PROOF_OF_OWNERSHIP', label: 'Proof of Ownership', core: false, hasExpiry: false },
  { type: 'HEAVY_DUTY_PERMIT', label: 'Heavy Duty / Interstate', core: false, hasExpiry: true },
  { type: 'TINTED_PERMIT', label: 'Tinted Glass Permit', core: false, hasExpiry: true },
  { type: 'TRACKER_CERT', label: 'Tracker / Speed Limiter', core: false, hasExpiry: true },
  { type: 'CUSTOM', label: 'Custom Document', core: false, hasExpiry: true },
];

export interface UpsertVehicleDocumentPayload {
  vehicleId: string;
  documentType: VehicleDocumentType;
  customTitle?: string;
  documentNumber?: string;
  issueDate?: string;
  expiryDate?: string;
  renewalCost?: number;
  notes?: string;
  fileDataUrl?: string;
  fileName?: string;
}

function computeDocStatus(expiryDate?: string | null, hasExpiry = true): {
  status: 'VALID' | 'EXPIRING_SOON' | 'EXPIRED' | 'NO_EXPIRY';
  daysRemaining: number | null;
} {
  if (!hasExpiry) return { status: 'NO_EXPIRY', daysRemaining: null };
  if (!expiryDate) return { status: 'NO_EXPIRY', daysRemaining: null };
  const parsed = new Date(expiryDate);
  if (Number.isNaN(parsed.getTime())) return { status: 'NO_EXPIRY', daysRemaining: null };
  const diffDays = Math.ceil((parsed.getTime() - Date.now()) / (1000 * 60 * 60 * 24));
  if (diffDays < 0) return { status: 'EXPIRED', daysRemaining: diffDays };
  if (diffDays <= 30) return { status: 'EXPIRING_SOON', daysRemaining: diffDays };
  return { status: 'VALID', daysRemaining: diffDays };
}

@Injectable()
export class ComplianceService implements OnModuleInit {
  private readonly logger = new Logger(ComplianceService.name);

  constructor(
    @InjectRepository(VehicleDocument)
    private readonly docRepo: Repository<VehicleDocument>,
    @InjectRepository(Vehicle)
    private readonly vehicleRepo: Repository<Vehicle>,
    @InjectRepository(Driver)
    private readonly driverRepo: Repository<Driver>,
    private readonly dataSource: DataSource,
  ) {}

  async onModuleInit() {
    try {
      await this.dataSource.query(`
        CREATE TABLE IF NOT EXISTS "vehicle_documents" (
          "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
          "companyId" uuid NOT NULL,
          "vehicleId" uuid NOT NULL,
          "documentType" varchar(64) NOT NULL,
          "customTitle" varchar(160),
          "documentNumber" varchar(120),
          "issueDate" varchar(32),
          "expiryDate" varchar(32),
          "fileUrl" varchar(500),
          "fileName" varchar(200),
          "renewalCost" numeric(12,2),
          "notes" text,
          "uploadedBy" varchar(160),
          "createdAt" timestamp NOT NULL DEFAULT now(),
          "updatedAt" timestamp NOT NULL DEFAULT now()
        );
      `);
      await this.dataSource.query(`CREATE INDEX IF NOT EXISTS "idx_vdocs_company" ON "vehicle_documents" ("companyId");`);
      await this.dataSource.query(`CREATE INDEX IF NOT EXISTS "idx_vdocs_vehicle" ON "vehicle_documents" ("vehicleId");`);
    } catch (err: any) {
      this.logger.warn(`vehicle_documents auto-migration notice: ${err?.message}`);
    }
  }

  async getOverview(companyId: string, effectiveRegion?: string | null) {
    const [allVehicles, allDocs, allDrivers] = await Promise.all([
      this.vehicleRepo.find({ where: { companyId }, order: { plateNumber: 'ASC' } }),
      this.docRepo.find({ where: { companyId }, order: { updatedAt: 'DESC' } }),
      this.driverRepo.find({ where: { companyId }, relations: ['vehicles'], order: { firstName: 'ASC' } }),
    ]);

    const vehicles = effectiveRegion
      ? allVehicles.filter((v) => String(v.region || '').toLowerCase() === effectiveRegion.toLowerCase())
      : allVehicles;

    const drivers = effectiveRegion
      ? allDrivers.filter((d) => {
          if (String(d.region || '').toLowerCase() === effectiveRegion.toLowerCase()) return true;
          return Array.isArray(d.vehicles) && d.vehicles.some((v) => String(v.region || '').toLowerCase() === effectiveRegion.toLowerCase());
        })
      : allDrivers;

    const docsByVehicle = new Map<string, VehicleDocument[]>();
    for (const d of allDocs) {
      const list = docsByVehicle.get(d.vehicleId) || [];
      list.push(d);
      docsByVehicle.set(d.vehicleId, list);
    }

    const coreTypes = STATUTORY_DOCUMENT_CATALOG.filter((c) => c.core);
    let compliantVehicles = 0;
    let expiring30Days = 0;
    let expiredCount = 0;
    let missingDocsCount = 0;

    const vehicleMatrix = vehicles.map((v) => {
      const vDocs = docsByVehicle.get(v.id) || [];
      const docMap: Record<string, any> = {};
      let vHasExpired = false;
      let vHasExpiring = false;
      let vHasMissing = false;

      for (const spec of STATUTORY_DOCUMENT_CATALOG) {
        if (spec.type === 'CUSTOM') continue;
        const found = vDocs.find((d) => d.documentType === spec.type);
        if (!found) {
          if (spec.core) {
            missingDocsCount++;
            vHasMissing = true;
          }
          docMap[spec.type] = { status: 'MISSING', document: null, daysRemaining: null };
        } else {
          const st = computeDocStatus(found.expiryDate, spec.hasExpiry);
          if (st.status === 'EXPIRED') {
            expiredCount++;
            vHasExpired = true;
          } else if (st.status === 'EXPIRING_SOON') {
            expiring30Days++;
            vHasExpiring = true;
          }
          docMap[spec.type] = {
            status: st.status,
            daysRemaining: st.daysRemaining,
            document: found,
          };
        }
      }

      const customDocs = vDocs
        .filter((d) => d.documentType === 'CUSTOM')
        .map((d) => {
          const st = computeDocStatus(d.expiryDate, true);
          if (st.status === 'EXPIRED') {
            expiredCount++;
            vHasExpired = true;
          } else if (st.status === 'EXPIRING_SOON') {
            expiring30Days++;
            vHasExpiring = true;
          }
          return { ...d, ...st };
        });

      const overallStatus = vHasExpired
        ? 'EXPIRED'
        : vHasExpiring
        ? 'EXPIRING_SOON'
        : vHasMissing
        ? 'INCOMPLETE'
        : 'COMPLIANT';

      if (overallStatus === 'COMPLIANT') compliantVehicles++;

      return {
        vehicleId: v.id,
        plateNumber: v.plateNumber,
        make: v.make || '',
        model: v.model || '',
        year: v.year || null,
        region: v.region || null,
        assignedDriver: v.assignedDriver || null,
        overallStatus,
        documents: docMap,
        customDocuments: customDocs,
        coreTotal: coreTypes.length,
        corePresent: coreTypes.filter((c) => docMap[c.type]?.status !== 'MISSING').length,
      };
    });

    const driverLicenses = drivers.map((d) => {
      const st = d.licenseExpiry ? computeDocStatus(d.licenseExpiry, true) : { status: 'MISSING' as const, daysRemaining: null };
      if (st.status === 'EXPIRED') expiredCount++;
      else if (st.status === 'EXPIRING_SOON') expiring30Days++;
      return {
        driverId: d.id,
        fullName: `${d.firstName || ''} ${d.lastName === '-' ? '' : (d.lastName || '')}`.trim(),
        staffId: d.staffId || null,
        phoneNumber: d.phoneNumber || null,
        region: d.region || null,
        licenseNumber: d.licenseNumber || null,
        licenseExpiry: d.licenseExpiry || null,
        assignedVehicle: d.vehicles && d.vehicles.length > 0 ? d.vehicles[0].plateNumber : null,
        status: st.status,
        daysRemaining: st.daysRemaining,
      };
    });

    return {
      catalog: STATUTORY_DOCUMENT_CATALOG,
      summary: {
        totalVehicles: vehicles.length,
        compliantVehicles,
        expiring30Days,
        expiredCount,
        missingDocsCount,
        totalDrivers: drivers.length,
      },
      vehicles: vehicleMatrix,
      driverLicenses,
    };
  }

  async getVehicleDocuments(companyId: string, vehicleId: string) {
    const vehicle = await this.vehicleRepo.findOne({ where: { id: vehicleId, companyId } });
    if (!vehicle) throw new NotFoundException('Vehicle not found');
    const docs = await this.docRepo.find({ where: { companyId, vehicleId }, order: { updatedAt: 'DESC' } });
    return docs.map((d) => {
      const spec = STATUTORY_DOCUMENT_CATALOG.find((c) => c.type === d.documentType);
      const st = computeDocStatus(d.expiryDate, spec ? spec.hasExpiry : true);
      return { ...d, ...st };
    });
  }

  async upsertDocument(companyId: string, payload: UpsertVehicleDocumentPayload, uploadedByEmail?: string) {
    if (!payload.vehicleId || !payload.documentType) {
      throw new BadRequestException('vehicleId and documentType are required.');
    }
    const vehicle = await this.vehicleRepo.findOne({ where: { id: payload.vehicleId, companyId } });
    if (!vehicle) throw new NotFoundException('Vehicle not found in your company');

    let savedFileUrl: string | null = null;
    if (payload.fileDataUrl && typeof payload.fileDataUrl === 'string') {
      const match = payload.fileDataUrl.match(/^data:(application\/pdf|image\/(?:png|jpeg|jpg|webp));base64,([A-Za-z0-9+/=]+)$/);
      if (!match) {
        throw new BadRequestException('Unsupported file format. Upload PDF, PNG, JPG, or WEBP.');
      }
      const mime = match[1];
      const ext = mime === 'application/pdf' ? 'pdf' : mime.split('/')[1] === 'jpeg' ? 'jpg' : mime.split('/')[1];
      const buf = Buffer.from(match[2], 'base64');
      if (buf.length > 5 * 1024 * 1024) {
        throw new BadRequestException('Document file must be under 5 MB.');
      }
      const dir = path.join(process.cwd(), 'uploads', 'documents');
      fs.mkdirSync(dir, { recursive: true });
      const fileName = `doc-${vehicle.id}-${payload.documentType.toLowerCase()}-${Date.now()}.${ext}`;
      fs.writeFileSync(path.join(dir, fileName), buf);
      savedFileUrl = `/uploads/documents/${fileName}`;
    }

    // For statutory types (non-CUSTOM), update existing record for that vehicle+type so renewals stay clean
    let existing: VehicleDocument | null = null;
    if (payload.documentType !== 'CUSTOM') {
      existing = await this.docRepo.findOne({
        where: { companyId, vehicleId: payload.vehicleId, documentType: payload.documentType },
      });
    }

    if (existing) {
      existing.documentNumber = payload.documentNumber?.trim() || existing.documentNumber;
      existing.issueDate = payload.issueDate?.trim() || existing.issueDate;
      existing.expiryDate = payload.expiryDate?.trim() || existing.expiryDate;
      existing.renewalCost = payload.renewalCost !== undefined && payload.renewalCost !== null ? Number(payload.renewalCost) : existing.renewalCost;
      existing.notes = payload.notes !== undefined ? payload.notes.trim() || null : existing.notes;
      if (savedFileUrl) {
        existing.fileUrl = savedFileUrl;
        existing.fileName = payload.fileName?.trim() || existing.fileName;
      }
      existing.uploadedBy = uploadedByEmail || existing.uploadedBy;
      return this.docRepo.save(existing);
    }

    const created = this.docRepo.create({
      companyId,
      vehicleId: payload.vehicleId,
      documentType: payload.documentType,
      customTitle: payload.documentType === 'CUSTOM' ? (payload.customTitle?.trim() || 'Custom Document') : null,
      documentNumber: payload.documentNumber?.trim() || null,
      issueDate: payload.issueDate?.trim() || null,
      expiryDate: payload.expiryDate?.trim() || null,
      fileUrl: savedFileUrl,
      fileName: payload.fileName?.trim() || null,
      renewalCost: payload.renewalCost !== undefined && payload.renewalCost !== null ? Number(payload.renewalCost) : null,
      notes: payload.notes?.trim() || null,
      uploadedBy: uploadedByEmail || null,
    });
    return this.docRepo.save(created);
  }

  async deleteDocument(companyId: string, id: string) {
    const doc = await this.docRepo.findOne({ where: { id, companyId } });
    if (!doc) throw new NotFoundException('Document not found');
    await this.docRepo.remove(doc);
    return { success: true };
  }
}
