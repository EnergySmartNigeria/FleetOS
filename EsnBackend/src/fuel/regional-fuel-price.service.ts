import { Injectable, Logger, NotFoundException, BadRequestException, OnModuleInit } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, MoreThanOrEqual, Between } from 'typeorm';
import { Cron, CronExpression } from '@nestjs/schedule';
import { ConfigService } from '@nestjs/config';
import { RegionalFuelPrice, RegionalFuelType } from './entities/regional-fuel-price.entity';
import { FuelStation } from './entities/fuel-station.entity';
import { FuelStationBrand } from './entities/fuel-station-brand.entity';
import { NIGERIA_EV_STATIONS_SEED } from './data/nigeria-ev-stations.seed';
import { StationPriceObservation } from './entities/station-price-observation.entity';
import { FuelLog } from './entities/fuel-log.entity';
import { Transaction } from '../transactions/entities/transaction.entity';
import { TelemetryLog } from '../fleet/entities/telemetry-log.entity';
import { Vehicle } from '../fleet/entities/vehicle.entity';
import { GeocodingService } from '../fleet/geocoding.service';

// December 2026 Nigeria Regional Fuel Benchmarks (36 States + FCT Abuja + National Default)
// Anchored to Dangote Refinery / coastal depot ex-gantry rates (PMS ~₦1,070–₦1,090/L, AGO ~₦1,500–₦1,570/L)
// plus NBS zonal retail logistics differentials across Nigeria's 6 geopolitical zones.
const DEFAULT_NIGERIA_BENCHMARKS: Array<{
    state: string;
    city: string | null;
    pms: number;
    ago: number;
}> = [
    { state: 'National Default', city: 'Nigeria Average', pms: 1320, ago: 1820 },

    // ── South-West (6 states) ──
    { state: 'Lagos', city: 'Ikeja / Lekki / VI', pms: 1195, ago: 1660 },
    { state: 'Ogun', city: 'Abeokuta / Sagamu', pms: 1220, ago: 1685 },
    { state: 'Oyo', city: 'Ibadan', pms: 1245, ago: 1710 },
    { state: 'Osun', city: 'Osogbo', pms: 1260, ago: 1725 },
    { state: 'Ondo', city: 'Akure', pms: 1265, ago: 1730 },
    { state: 'Ekiti', city: 'Ado-Ekiti', pms: 1275, ago: 1740 },

    // ── South-South (6 states) ──
    { state: 'Delta', city: 'Warri / Asaba', pms: 1270, ago: 1760 },
    { state: 'Rivers', city: 'Port Harcourt', pms: 1290, ago: 1785 },
    { state: 'Edo', city: 'Benin City', pms: 1295, ago: 1790 },
    { state: 'Akwa Ibom', city: 'Uyo', pms: 1315, ago: 1810 },
    { state: 'Cross River', city: 'Calabar', pms: 1325, ago: 1825 },
    { state: 'Bayelsa', city: 'Yenagoa', pms: 1355, ago: 1860 },

    // ── South-East (5 states) ──
    { state: 'Abia', city: 'Aba / Umuahia', pms: 1295, ago: 1790 },
    { state: 'Anambra', city: 'Onitsha / Awka', pms: 1300, ago: 1795 },
    { state: 'Imo', city: 'Owerri', pms: 1310, ago: 1810 },
    { state: 'Enugu', city: 'Enugu', pms: 1315, ago: 1815 },
    { state: 'Ebonyi', city: 'Abakaliki', pms: 1330, ago: 1835 },

    // ── North-Central & FCT (7) ──
    { state: 'Kwara', city: 'Ilorin', pms: 1265, ago: 1745 },
    { state: 'Kogi', city: 'Lokoja', pms: 1280, ago: 1765 },
    { state: 'FCT Abuja', city: 'Abuja', pms: 1295, ago: 1800 },
    { state: 'Niger', city: 'Minna / Suleja', pms: 1315, ago: 1815 },
    { state: 'Nasarawa', city: 'Lafia / Karu', pms: 1330, ago: 1835 },
    { state: 'Plateau', city: 'Jos', pms: 1345, ago: 1850 },
    { state: 'Benue', city: 'Makurdi', pms: 1355, ago: 1860 },

    // ── North-West (7 states) ──
    { state: 'Kaduna', city: 'Kaduna / Zaria', pms: 1320, ago: 1830 },
    { state: 'Kano', city: 'Kano', pms: 1335, ago: 1850 },
    { state: 'Katsina', city: 'Katsina', pms: 1350, ago: 1870 },
    { state: 'Jigawa', city: 'Dutse', pms: 1355, ago: 1875 },
    { state: 'Zamfara', city: 'Gusau', pms: 1365, ago: 1890 },
    { state: 'Kebbi', city: 'Birnin Kebbi', pms: 1370, ago: 1895 },
    { state: 'Sokoto', city: 'Sokoto', pms: 1375, ago: 1905 },

    // ── North-East (6 states) ──
    { state: 'Bauchi', city: 'Bauchi', pms: 1360, ago: 1895 },
    { state: 'Gombe', city: 'Gombe', pms: 1370, ago: 1910 },
    { state: 'Adamawa', city: 'Yola', pms: 1385, ago: 1930 },
    { state: 'Taraba', city: 'Jalingo', pms: 1390, ago: 1945 },
    { state: 'Yobe', city: 'Damaturu', pms: 1400, ago: 1955 },
    { state: 'Borno', city: 'Maiduguri', pms: 1410, ago: 1970 },
];

// Common city -> state aliases across all 36 states + FCT so reverse-geocoded addresses match reliably
const CITY_STATE_ALIASES: Record<string, string> = {
    ibadan: 'Oyo',
    ogbomoso: 'Oyo',
    ikeja: 'Lagos',
    lekki: 'Lagos',
    ikoyi: 'Lagos',
    apapa: 'Lagos',
    surulere: 'Lagos',
    victoria_island: 'Lagos',
    abeokuta: 'Ogun',
    sagamu: 'Ogun',
    ota: 'Ogun',
    ijebu: 'Ogun',
    ado_ekiti: 'Ekiti',
    abuja: 'FCT Abuja',
    garki: 'FCT Abuja',
    wuse: 'FCT Abuja',
    maitama: 'FCT Abuja',
    port_harcourt: 'Rivers',
    woji: 'Rivers',
    yenagoa: 'Bayelsa',
    benin: 'Edo',
    warri: 'Delta',
    asaba: 'Delta',
    onitsha: 'Anambra',
    awka: 'Anambra',
    nnewi: 'Anambra',
    aba: 'Abia',
    umuahia: 'Abia',
    owerri: 'Imo',
    abakaliki: 'Ebonyi',
    uyo: 'Akwa Ibom',
    calabar: 'Cross River',
    ilorin: 'Kwara',
    lokoja: 'Kogi',
    minna: 'Niger',
    suleja: 'Niger',
    lafia: 'Nasarawa',
    makurdi: 'Benue',
    akure: 'Ondo',
    osogbo: 'Osun',
    jos: 'Plateau',
    zaria: 'Kaduna',
    dutse: 'Jigawa',
    gusau: 'Zamfara',
    birnin_kebbi: 'Kebbi',
    yola: 'Adamawa',
    jalingo: 'Taraba',
    damaturu: 'Yobe',
    maiduguri: 'Borno',
};

@Injectable()
export class RegionalFuelPriceService implements OnModuleInit {
    private readonly logger = new Logger(RegionalFuelPriceService.name);
    private priceCache: RegionalFuelPrice[] | null = null;
    private cacheLoadedAt = 0;
    private stationCache: FuelStation[] | null = null;
    private stationCacheLoadedAt = 0;
    private readonly CACHE_TTL_MS = 60_000;

    constructor(
        @InjectRepository(RegionalFuelPrice)
        private readonly repo: Repository<RegionalFuelPrice>,
        @InjectRepository(FuelStation)
        private readonly stationRepo: Repository<FuelStation>,
        @InjectRepository(FuelStationBrand)
        private readonly brandRepo: Repository<FuelStationBrand>,
        @InjectRepository(StationPriceObservation)
        private readonly observationRepo: Repository<StationPriceObservation>,
        @InjectRepository(FuelLog)
        private readonly fuelLogRepo: Repository<FuelLog>,
        @InjectRepository(Transaction)
        private readonly txRepo: Repository<Transaction>,
        @InjectRepository(TelemetryLog)
        private readonly telemetryRepo: Repository<TelemetryLog>,
        @InjectRepository(Vehicle)
        private readonly vehicleRepo: Repository<Vehicle>,
        private readonly geocodingService: GeocodingService,
        private readonly configService: ConfigService,
    ) {}

    async onModuleInit() {
        await this.ensureStationEnergyColumns().catch((err) => {
            this.logger.warn(`Fuel station EV/CNG column migration notice: ${err.message}`);
        });
        await this.seedDefaultsIfEmpty().catch((err) => {
            this.logger.warn(`Regional fuel price seed skipped: ${err.message}`);
        });
        await this.seedDefaultBrandsIfEmpty().catch((err) => {
            this.logger.warn(`Fuel station brands seed skipped: ${err.message}`);
        });
        await this.seedDefaultStationsIfEmpty().catch((err) => {
            this.logger.warn(`Fuel station directory seed skipped: ${err.message}`);
        });
        await this.ensureAdditionalCorridorEntries().catch((err) => {
            this.logger.warn(`Fuel station addition sync skipped: ${err.message}`);
        });
        await this.ensureDefaultEvStationsIfEmpty().catch((err) => {
            this.logger.warn(`EV charging stations seed skipped: ${err.message}`);
        });
    }

    private async ensureStationEnergyColumns(): Promise<void> {
        await this.stationRepo.manager.query(`ALTER TABLE "fuel_stations" ADD COLUMN IF NOT EXISTS "stationType" varchar(20) NOT NULL DEFAULT 'FUEL'`);
        await this.stationRepo.manager.query(`ALTER TABLE "fuel_stations" ADD COLUMN IF NOT EXISTS "cngPrice" numeric(10,2)`);
        await this.stationRepo.manager.query(`ALTER TABLE "fuel_stations" ADD COLUMN IF NOT EXISTS "evTariffPerKwh" numeric(10,2)`);
        await this.stationRepo.manager.query(`ALTER TABLE "fuel_stations" ADD COLUMN IF NOT EXISTS "connectorTypes" varchar(160)`);
        await this.stationRepo.manager.query(`ALTER TABLE "fuel_stations" ADD COLUMN IF NOT EXISTS "chargerPowerKw" numeric(8,2)`);
        await this.stationRepo.manager.query(`ALTER TABLE "fuel_stations" ADD COLUMN IF NOT EXISTS "powerStatus" varchar(40)`);
    }

    async ensureDefaultEvStationsIfEmpty(): Promise<void> {
        // Remove the 5 earlier placeholder EV records if present so the verified 47-station Nigeria EV directory is authoritative
        const legacyPlaceholderIds = ['seed-ev-lag-01', 'seed-ev-lag-02', 'seed-ev-lag-03', 'seed-ev-abj-01', 'seed-ev-riv-01'];
        await this.stationRepo
            .createQueryBuilder()
            .delete()
            .from(FuelStation)
            .where('"externalStationId" IN (:...ids)', { ids: legacyPlaceholderIds })
            .execute()
            .catch(() => {});

        const existingRows = await this.stationRepo
            .createQueryBuilder('s')
            .select(['s.externalStationId'])
            .where('s."externalStationId" LIKE :prefix', { prefix: 'ng-ev-%' })
            .getMany();
        const existingSet = new Set(existingRows.map((r) => r.externalStationId).filter(Boolean));

        const missing = NIGERIA_EV_STATIONS_SEED.filter((s) => !existingSet.has(s.externalStationId));
        if (missing.length === 0) return;

        const now = new Date();
        const entities = missing.map((s) =>
            this.stationRepo.create({
                ...s,
                stationType: 'EV',
                source: 'Admin Verified EV Network',
                lastUpdated: now,
            }),
        );
        await this.stationRepo.save(entities);
        this.stationCache = null;
        this.logger.log(`Synced ${entities.length} verified Nigerian EV charging & swap stations.`);
    }

    async ensureAdditionalCorridorEntries(): Promise<void> {
        const nepalBrand = await this.brandRepo
            .createQueryBuilder('b')
            .where('LOWER(b.name) = LOWER(:name)', { name: 'Nepal Energies' })
            .getOne();
        if (!nepalBrand) {
            await this.brandRepo.save(
                this.brandRepo.create({
                    name: 'Nepal Energies',
                    website: 'https://nepalgroupng.com',
                    notes: 'Nepal Energies / Nepal Oil retail stations',
                    isActive: true,
                }),
            );
        }
        const nepalAlcon = await this.stationRepo.findOne({ where: { externalStationId: 'seed-riv-03' } });
        if (!nepalAlcon) {
            await this.stationRepo.save(
                this.stationRepo.create({
                    externalStationId: 'seed-riv-03',
                    name: 'Nepal Energies (Alcon Road, Woji)',
                    brand: 'Nepal Energies',
                    state: 'Rivers',
                    city: 'Port Harcourt',
                    location: 'Alcon Road, near Alcon Gate, Woji, Port Harcourt, Rivers',
                    latitude: 4.810684,
                    longitude: 7.059325,
                    pmsPrice: 1432,
                    agoPrice: null,
                    dpkPrice: null,
                    source: 'Verified Corridor Directory',
                    lastUpdated: new Date(),
                }),
            );
        }
    }

    invalidateStationCache() {
        this.stationCache = null;
    }

    async seedDefaultBrandsIfEmpty(): Promise<void> {
        const count = await this.brandRepo.count();
        if (count > 0) return;
        const defaults: Array<Partial<FuelStationBrand>> = [
            { name: 'TotalEnergies', website: 'https://totalenergies.ng', notes: 'Major national retail network' },
            { name: 'NNPC Retail', website: 'https://nnpcretail.com', notes: 'NNPC Mega & retail outlets nationwide' },
            { name: 'Mobil (11Plc)', website: 'https://11plc.com', notes: '11Plc / Mobil service stations' },
            { name: 'Conoil', website: 'https://conoilplc.com', notes: 'National downstream marketer' },
            { name: 'Ardova (AP)', website: 'https://ardovaplc.com', notes: 'Ardova Plc / AP filling stations' },
            { name: 'MRS', website: 'https://mrsoilnigplc.net', notes: 'MRS Oil Nigeria retail network' },
            { name: 'Rainoil', website: 'https://rainoil.com.ng', notes: 'Rainoil retail stations' },
            { name: 'Bovas', website: 'https://bovas.com.ng', notes: 'South-West & national retail network' },
            { name: 'Oando', website: 'https://oandoplc.com', notes: 'Oando / OVH retail network' },
            { name: 'Enyo', website: 'https://enyoretail.com', notes: 'Enyo Retail & Supply' },
            { name: 'NIPCO', website: 'https://nipcoplc.com', notes: 'NIPCO Plc stations' },
            { name: 'Nepal Energies', website: 'https://nepalgroupng.com', notes: 'Nepal Energies / Nepal Oil retail stations' },
        ];
        await this.brandRepo.save(this.brandRepo.create(defaults));
        this.logger.log(`Seeded ${defaults.length} Nigerian filling station brands.`);
    }

    async listBrands() {
        await this.seedDefaultBrandsIfEmpty();
        const [brands, stations] = await Promise.all([
            this.brandRepo.find({ order: { name: 'ASC' } }),
            this.stationRepo.find(),
        ]);
        const counts = new Map<string, number>();
        for (const st of stations) {
            const key = (st.brand || '').trim().toLowerCase();
            counts.set(key, (counts.get(key) || 0) + 1);
        }
        return brands.map((b) => ({
            ...b,
            stationCount: counts.get(b.name.trim().toLowerCase()) || 0,
        }));
    }

    async createBrand(dto: {
        name: string;
        logoUrl?: string | null;
        website?: string | null;
        notes?: string | null;
        isActive?: boolean;
    }): Promise<FuelStationBrand> {
        const name = (dto.name || '').trim();
        if (!name) throw new BadRequestException('Brand name is required');
        const existing = await this.brandRepo
            .createQueryBuilder('b')
            .where('LOWER(b.name) = LOWER(:name)', { name })
            .getOne();
        if (existing) {
            throw new BadRequestException(`Brand "${name}" already exists.`);
        }
        const saved = await this.brandRepo.save(
            this.brandRepo.create({
                name,
                logoUrl: dto.logoUrl?.trim() || null,
                website: dto.website?.trim() || null,
                notes: dto.notes?.trim() || null,
                isActive: dto.isActive ?? true,
            }),
        );
        if (saved.logoUrl) {
            await this.stationRepo
                .createQueryBuilder()
                .update(FuelStation)
                .set({ logoUrl: saved.logoUrl })
                .where('LOWER(brand) = LOWER(:brand)', { brand: saved.name })
                .execute();
        }
        return saved;
    }

    async updateBrand(
        id: string,
        dto: {
            name?: string;
            logoUrl?: string | null;
            website?: string | null;
            notes?: string | null;
            isActive?: boolean;
        },
    ): Promise<FuelStationBrand> {
        const brand = await this.brandRepo.findOne({ where: { id } });
        if (!brand) throw new NotFoundException('Filling station brand not found');
        const prevName = brand.name;
        if (dto.name != null && dto.name.trim()) brand.name = dto.name.trim();
        if (dto.logoUrl !== undefined) brand.logoUrl = dto.logoUrl?.trim() || null;
        if (dto.website !== undefined) brand.website = dto.website?.trim() || null;
        if (dto.notes !== undefined) brand.notes = dto.notes?.trim() || null;
        if (dto.isActive !== undefined) brand.isActive = Boolean(dto.isActive);

        const saved = await this.brandRepo.save(brand);

        // Propagate brand name & logo changes to all stations matching the brand
        await this.stationRepo
            .createQueryBuilder()
            .update(FuelStation)
            .set({ brand: saved.name, logoUrl: saved.logoUrl })
            .where('LOWER(brand) = LOWER(:prev) OR LOWER(brand) = LOWER(:curr)', {
                prev: prevName,
                curr: saved.name,
            })
            .execute();

        return saved;
    }

    async deleteBrand(id: string): Promise<{ success: boolean }> {
        const brand = await this.brandRepo.findOne({ where: { id } });
        if (!brand) throw new NotFoundException('Filling station brand not found');
        await this.brandRepo.remove(brand);
        return { success: true };
    }

    async seedDefaultStationsIfEmpty(): Promise<void> {
        const count = await this.stationRepo.count();
        if (count > 0) return;

        const now = new Date();
        const seedStations: Array<Partial<FuelStation>> = [
            { externalStationId: 'seed-lag-01', name: 'TotalEnergies Victoria Island', brand: 'TotalEnergies', state: 'Lagos', city: 'Victoria Island', location: 'Ahmadu Bello Way, Victoria Island, Lagos', latitude: 6.4281, longitude: 3.4219, pmsPrice: 1345, agoPrice: 1455, dpkPrice: 1240, source: 'Verified Corridor Directory', lastUpdated: now },
            { externalStationId: 'seed-lag-02', name: 'NNPC Retail Ikeja', brand: 'NNPC Retail', state: 'Lagos', city: 'Ikeja', location: 'Obafemi Awolowo Way, Ikeja, Lagos', latitude: 6.6018, longitude: 3.3515, pmsPrice: 1335, agoPrice: 1445, dpkPrice: 1230, source: 'Verified Corridor Directory', lastUpdated: now },
            { externalStationId: 'seed-lag-03', name: 'Mobil (11Plc) Lekki Phase 1', brand: 'Mobil (11Plc)', state: 'Lagos', city: 'Lekki', location: 'Admiralty Way, Lekki Phase 1, Lagos', latitude: 6.4474, longitude: 3.4723, pmsPrice: 1350, agoPrice: 1460, dpkPrice: 1250, source: 'Verified Corridor Directory', lastUpdated: now },
            { externalStationId: 'seed-lag-04', name: 'Conoil Apapa Expressway', brand: 'Conoil', state: 'Lagos', city: 'Apapa', location: 'Oshodi-Apapa Expressway, Lagos', latitude: 6.4698, longitude: 3.3621, pmsPrice: 1355, agoPrice: 1465, dpkPrice: null, source: 'Verified Corridor Directory', lastUpdated: now },
            { externalStationId: 'seed-lag-05', name: 'Ardova (AP) Ikoyi', brand: 'Ardova (AP)', state: 'Lagos', city: 'Ikoyi', location: 'Awolowo Road, Ikoyi, Lagos', latitude: 6.4452, longitude: 3.4245, pmsPrice: 1350, agoPrice: 1460, dpkPrice: null, source: 'Verified Corridor Directory', lastUpdated: now },
            { externalStationId: 'seed-ogu-01', name: 'NNPC Mega Station Sagamu', brand: 'NNPC Retail', state: 'Ogun', city: 'Sagamu', location: 'Lagos-Ibadan Expressway, Sagamu Interchange, Ogun', latitude: 6.8322, longitude: 3.6319, pmsPrice: 1355, agoPrice: 1465, dpkPrice: 1245, source: 'Verified Corridor Directory', lastUpdated: now },
            { externalStationId: 'seed-ogu-02', name: 'TotalEnergies Abeokuta', brand: 'TotalEnergies', state: 'Ogun', city: 'Abeokuta', location: 'Kuto Road, Abeokuta, Ogun State', latitude: 7.1475, longitude: 3.3619, pmsPrice: 1370, agoPrice: 1480, dpkPrice: null, source: 'Verified Corridor Directory', lastUpdated: now },
            { externalStationId: 'seed-oyo-01', name: 'TotalEnergies Ring Road Ibadan', brand: 'TotalEnergies', state: 'Oyo', city: 'Ibadan', location: 'MKO Abiola Way (Ring Road), Ibadan, Oyo', latitude: 7.3629, longitude: 3.8643, pmsPrice: 1380, agoPrice: 1490, dpkPrice: 1270, source: 'Verified Corridor Directory', lastUpdated: now },
            { externalStationId: 'seed-oyo-02', name: 'NNPC Retail Bodija Ibadan', brand: 'NNPC Retail', state: 'Oyo', city: 'Ibadan', location: 'UI-Secretariat Road, Bodija, Ibadan, Oyo', latitude: 7.4201, longitude: 3.9102, pmsPrice: 1370, agoPrice: 1485, dpkPrice: 1260, source: 'Verified Corridor Directory', lastUpdated: now },
            { externalStationId: 'seed-oyo-03', name: 'Bovas Filling Station Challenge', brand: 'Bovas', state: 'Oyo', city: 'Ibadan', location: 'Challenge Roundabout, Ibadan, Oyo', latitude: 7.3458, longitude: 3.8781, pmsPrice: 1365, agoPrice: 1480, dpkPrice: null, source: 'Verified Corridor Directory', lastUpdated: now },
            { externalStationId: 'seed-abj-01', name: 'NNPC Mega Station Central Area', brand: 'NNPC Retail', state: 'FCT Abuja', city: 'Abuja', location: 'Olusegun Obasanjo Way, Central Business District, Abuja', latitude: 9.0579, longitude: 7.4951, pmsPrice: 1395, agoPrice: 1505, dpkPrice: 1280, source: 'Verified Corridor Directory', lastUpdated: now },
            { externalStationId: 'seed-abj-02', name: 'TotalEnergies Wuse II', brand: 'TotalEnergies', state: 'FCT Abuja', city: 'Abuja', location: 'Aminu Kano Crescent, Wuse II, Abuja', latitude: 9.0765, longitude: 7.476, pmsPrice: 1410, agoPrice: 1520, dpkPrice: null, source: 'Verified Corridor Directory', lastUpdated: now },
            { externalStationId: 'seed-abj-03', name: 'Conoil Airport Road Abuja', brand: 'Conoil', state: 'FCT Abuja', city: 'Abuja', location: 'Umaru Musa Yar\'Adua Way (Airport Rd), Abuja', latitude: 9.0124, longitude: 7.3672, pmsPrice: 1415, agoPrice: 1525, dpkPrice: null, source: 'Verified Corridor Directory', lastUpdated: now },
            { externalStationId: 'seed-riv-01', name: 'TotalEnergies Aba Road PH', brand: 'TotalEnergies', state: 'Rivers', city: 'Port Harcourt', location: 'Port Harcourt-Aba Expressway, GRA, Port Harcourt, Rivers', latitude: 4.8156, longitude: 7.0498, pmsPrice: 1375, agoPrice: 1480, dpkPrice: 1255, source: 'Verified Corridor Directory', lastUpdated: now },
            { externalStationId: 'seed-riv-02', name: 'NNPC Retail Trans-Amadi', brand: 'NNPC Retail', state: 'Rivers', city: 'Port Harcourt', location: 'Trans-Amadi Industrial Layout, Port Harcourt, Rivers', latitude: 4.8087, longitude: 7.0391, pmsPrice: 1365, agoPrice: 1475, dpkPrice: null, source: 'Verified Corridor Directory', lastUpdated: now },
            { externalStationId: 'seed-riv-03', name: 'Nepal Energies (Alcon Road, Woji)', brand: 'Nepal Energies', state: 'Rivers', city: 'Port Harcourt', location: 'Alcon Road, near Alcon Gate, Woji, Port Harcourt, Rivers', latitude: 4.810684, longitude: 7.059325, pmsPrice: 1432, agoPrice: null, dpkPrice: null, source: 'Verified Corridor Directory', lastUpdated: now },
            { externalStationId: 'seed-kan-01', name: 'NNPC Mega Station Zaria Road', brand: 'NNPC Retail', state: 'Kano', city: 'Kano', location: 'Zaria Road, Gyadi-Gyadi, Kano', latitude: 11.9765, longitude: 8.5417, pmsPrice: 1425, agoPrice: 1535, dpkPrice: 1300, source: 'Verified Corridor Directory', lastUpdated: now },
            { externalStationId: 'seed-kad-01', name: 'TotalEnergies Ahmadu Bello Way', brand: 'TotalEnergies', state: 'Kaduna', city: 'Kaduna', location: 'Ahmadu Bello Way, Kaduna Central, Kaduna', latitude: 10.5222, longitude: 7.4383, pmsPrice: 1420, agoPrice: 1530, dpkPrice: null, source: 'Verified Corridor Directory', lastUpdated: now },
            { externalStationId: 'seed-enu-01', name: 'Rainoil Independence Layout', brand: 'Rainoil', state: 'Enugu', city: 'Enugu', location: 'Independence Layout, Enugu', latitude: 6.4402, longitude: 7.5159, pmsPrice: 1400, agoPrice: 1510, dpkPrice: null, source: 'Verified Corridor Directory', lastUpdated: now },
        ];
        await this.stationRepo.save(this.stationRepo.create(seedStations));
        this.logger.log(`Seeded ${seedStations.length} initial Nigerian corridor filling stations.`);
    }

    async listStations(filters?: { state?: string; brand?: string; search?: string; approvedOnly?: boolean; stationType?: string }) {
        await this.seedDefaultBrandsIfEmpty();
        await this.seedDefaultStationsIfEmpty();
        await this.ensureDefaultEvStationsIfEmpty();
        const [allStations, benchmarks, allBrands, approvedObs] = await Promise.all([
            this.stationRepo.find({ order: { state: 'ASC', pmsPrice: 'ASC', name: 'ASC' } }),
            this.getCachedPrices(),
            this.brandRepo.find(),
            this.observationRepo.find({ where: { status: 'APPROVED' as any }, select: ['stationId'] }),
        ]);

        const approvedStationIds = new Set(
            approvedObs.map((o) => o.stationId).filter((id): id is string => Boolean(id)),
        );
        const isStationApproved = (st: FuelStation): boolean =>
            approvedStationIds.has(st.id) || /^admin\s*(verified|directory)/i.test(st.source || '');

        const typeFilter = (filters?.stationType || '').trim().toUpperCase();
        const matchesType = (st: FuelStation): boolean => {
            const stType = (st.stationType || 'FUEL').toUpperCase();
            if (!typeFilter || typeFilter === 'ALL') return true;
            if (typeFilter === 'EV') return stType === 'EV' || stType === 'HYBRID';
            if (typeFilter === 'FUEL') return stType === 'FUEL' || stType === 'HYBRID';
            return stType === typeFilter;
        };

        const typeScopedStations = allStations.filter(matchesType);
        const baseStations = filters?.approvedOnly ? typeScopedStations.filter(isStationApproved) : typeScopedStations;

        const brandLogoMap = new Map<string, string | null>();
        for (const b of allBrands) {
            brandLogoMap.set(b.name.trim().toLowerCase(), b.logoUrl || null);
        }

        const q = (filters?.search || '').trim().toLowerCase();
        const filtered = baseStations.filter((st) => {
            if (filters?.state && filters.state !== 'All' && st.state.toLowerCase() !== filters.state.toLowerCase()) {
                return false;
            }
            if (filters?.brand && filters.brand !== 'All' && st.brand.toLowerCase() !== filters.brand.toLowerCase()) {
                return false;
            }
            if (q) {
                const hay = `${st.name} ${st.brand} ${st.state} ${st.city || ''} ${st.location}`.toLowerCase();
                if (!hay.includes(q)) return false;
            }
            return true;
        });

        const pmsBenchmarks = new Map<string, number>();
        const agoBenchmarks = new Map<string, number>();
        for (const b of benchmarks) {
            if (b.fuelType === 'PMS') pmsBenchmarks.set(b.state.toLowerCase(), Number(b.pricePerLitre));
            if (b.fuelType === 'AGO') agoBenchmarks.set(b.state.toLowerCase(), Number(b.pricePerLitre));
        }

        const enriched = filtered.map((st) => {
            const statePmsAvg = pmsBenchmarks.get(st.state.toLowerCase()) ?? pmsBenchmarks.get('national default') ?? 1350;
            const stateAgoAvg = agoBenchmarks.get(st.state.toLowerCase()) ?? agoBenchmarks.get('national default') ?? 1480;
            return {
                ...st,
                stationType: (st.stationType || 'FUEL').toUpperCase(),
                isApproved: isStationApproved(st),
                logoUrl: brandLogoMap.get((st.brand || '').trim().toLowerCase()) || st.logoUrl || null,
                pmsPrice: st.pmsPrice != null ? Number(st.pmsPrice) : null,
                agoPrice: st.agoPrice != null ? Number(st.agoPrice) : null,
                dpkPrice: st.dpkPrice != null ? Number(st.dpkPrice) : null,
                cngPrice: st.cngPrice != null ? Number(st.cngPrice) : null,
                evTariffPerKwh: st.evTariffPerKwh != null ? Number(st.evTariffPerKwh) : null,
                chargerPowerKw: st.chargerPowerKw != null ? Number(st.chargerPowerKw) : null,
                connectorTypes: st.connectorTypes || null,
                powerStatus: st.powerStatus || null,
                latitude: st.latitude != null ? Number(st.latitude) : null,
                longitude: st.longitude != null ? Number(st.longitude) : null,
                statePmsBenchmark: statePmsAvg,
                stateAgoBenchmark: stateAgoAvg,
                pmsDiffFromState: st.pmsPrice != null ? Math.round(Number(st.pmsPrice) - statePmsAvg) : null,
                agoDiffFromState: st.agoPrice != null ? Math.round(Number(st.agoPrice) - stateAgoAvg) : null,
            };
        });

        return {
            stations: enriched,
            states: Array.from(new Set(baseStations.map((s) => s.state))).sort(),
            brands: Array.from(new Set(baseStations.map((s) => s.brand))).sort(),
            approvedCount: allStations.filter(isStationApproved).length,
            hasLiveFeed: baseStations.some(
                (s) =>
                    isStationApproved(s) ||
                    s.source.toLowerCase().includes('fuel price watch') ||
                    s.source.toLowerCase().includes('external'),
            ),
        };
    }

    async createStation(dto: {
        name: string;
        brand?: string;
        stationType?: string;
        state: string;
        city?: string | null;
        location: string;
        latitude?: number | null;
        longitude?: number | null;
        pmsPrice?: number | null;
        agoPrice?: number | null;
        dpkPrice?: number | null;
        cngPrice?: number | null;
        evTariffPerKwh?: number | null;
        connectorTypes?: string | null;
        chargerPowerKw?: number | null;
        powerStatus?: string | null;
        logoUrl?: string | null;
        source?: string;
    }): Promise<FuelStation> {
        const brand = (dto.brand || 'Independent').trim();
        const stationType = ['EV', 'HYBRID', 'FUEL'].includes(String(dto.stationType || '').toUpperCase())
            ? String(dto.stationType).toUpperCase()
            : 'FUEL';
        // If no logoUrl passed, inherit existing brand logo if any station of this brand already has one
        let resolvedLogo = dto.logoUrl ?? null;
        if (!resolvedLogo && brand) {
            const sibling = await this.stationRepo.findOne({
                where: { brand },
                order: { updatedAt: 'DESC' },
            });
            if (sibling?.logoUrl) resolvedLogo = sibling.logoUrl;
        }
        const entity = this.stationRepo.create({
            externalStationId: `admin-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            name: dto.name.trim(),
            brand,
            stationType,
            state: dto.state.trim(),
            city: dto.city ? dto.city.trim() : null,
            location: dto.location.trim(),
            latitude: dto.latitude != null ? Number(dto.latitude) : null,
            longitude: dto.longitude != null ? Number(dto.longitude) : null,
            pmsPrice: dto.pmsPrice != null && !isNaN(Number(dto.pmsPrice)) ? Number(dto.pmsPrice) : null,
            agoPrice: dto.agoPrice != null && !isNaN(Number(dto.agoPrice)) ? Number(dto.agoPrice) : null,
            dpkPrice: dto.dpkPrice != null && !isNaN(Number(dto.dpkPrice)) ? Number(dto.dpkPrice) : null,
            cngPrice: dto.cngPrice != null && !isNaN(Number(dto.cngPrice)) ? Number(dto.cngPrice) : null,
            evTariffPerKwh: dto.evTariffPerKwh != null && !isNaN(Number(dto.evTariffPerKwh)) ? Number(dto.evTariffPerKwh) : null,
            connectorTypes: dto.connectorTypes ? dto.connectorTypes.trim() : null,
            chargerPowerKw: dto.chargerPowerKw != null && !isNaN(Number(dto.chargerPowerKw)) ? Number(dto.chargerPowerKw) : null,
            powerStatus: dto.powerStatus ? dto.powerStatus.trim() : null,
            logoUrl: resolvedLogo,
            source: dto.source || 'Admin Directory',
            lastUpdated: new Date(),
        });
        const saved = await this.stationRepo.save(entity);
        this.stationCache = null;
        return saved;
    }

    async updateStation(
        id: string,
        dto: {
            name?: string;
            brand?: string;
            stationType?: string;
            state?: string;
            city?: string | null;
            location?: string;
            latitude?: number | null;
            longitude?: number | null;
            pmsPrice?: number | null;
            agoPrice?: number | null;
            dpkPrice?: number | null;
            cngPrice?: number | null;
            evTariffPerKwh?: number | null;
            connectorTypes?: string | null;
            chargerPowerKw?: number | null;
            powerStatus?: string | null;
            logoUrl?: string | null;
            source?: string;
            applyLogoToBrand?: boolean;
        },
    ): Promise<FuelStation> {
        const station = await this.stationRepo.findOne({ where: { id } });
        if (!station) throw new NotFoundException('Station not found');

        if (dto.name != null && dto.name.trim()) station.name = dto.name.trim();
        if (dto.brand != null && dto.brand.trim()) station.brand = dto.brand.trim();
        if (dto.stationType != null && ['EV', 'HYBRID', 'FUEL'].includes(String(dto.stationType).toUpperCase())) {
            station.stationType = String(dto.stationType).toUpperCase();
        }
        if (dto.state != null && dto.state.trim()) station.state = dto.state.trim();
        if (dto.city !== undefined) station.city = dto.city ? dto.city.trim() : null;
        if (dto.location != null && dto.location.trim()) station.location = dto.location.trim();
        if (dto.latitude !== undefined) station.latitude = dto.latitude != null ? Number(dto.latitude) : null;
        if (dto.longitude !== undefined) station.longitude = dto.longitude != null ? Number(dto.longitude) : null;
        if (dto.pmsPrice !== undefined) station.pmsPrice = dto.pmsPrice != null && !isNaN(Number(dto.pmsPrice)) ? Number(dto.pmsPrice) : null;
        if (dto.agoPrice !== undefined) station.agoPrice = dto.agoPrice != null && !isNaN(Number(dto.agoPrice)) ? Number(dto.agoPrice) : null;
        if (dto.dpkPrice !== undefined) station.dpkPrice = dto.dpkPrice != null && !isNaN(Number(dto.dpkPrice)) ? Number(dto.dpkPrice) : null;
        if (dto.cngPrice !== undefined) station.cngPrice = dto.cngPrice != null && !isNaN(Number(dto.cngPrice)) ? Number(dto.cngPrice) : null;
        if (dto.evTariffPerKwh !== undefined) station.evTariffPerKwh = dto.evTariffPerKwh != null && !isNaN(Number(dto.evTariffPerKwh)) ? Number(dto.evTariffPerKwh) : null;
        if (dto.connectorTypes !== undefined) station.connectorTypes = dto.connectorTypes ? dto.connectorTypes.trim() : null;
        if (dto.chargerPowerKw !== undefined) station.chargerPowerKw = dto.chargerPowerKw != null && !isNaN(Number(dto.chargerPowerKw)) ? Number(dto.chargerPowerKw) : null;
        if (dto.powerStatus !== undefined) station.powerStatus = dto.powerStatus ? dto.powerStatus.trim() : null;
        if (dto.logoUrl !== undefined) station.logoUrl = dto.logoUrl || null;
        if (dto.source != null && dto.source.trim()) station.source = dto.source.trim();
        station.lastUpdated = new Date();

        const saved = await this.stationRepo.save(station);
        this.stationCache = null;

        // Optionally propagate the uploaded logo to all stations sharing this brand
        if (dto.applyLogoToBrand && dto.logoUrl !== undefined && saved.brand) {
            await this.stationRepo
                .createQueryBuilder()
                .update(FuelStation)
                .set({ logoUrl: saved.logoUrl })
                .where('LOWER(brand) = LOWER(:brand)', { brand: saved.brand })
                .execute();
        }

        return saved;
    }

    async deleteStation(id: string): Promise<{ success: boolean }> {
        const station = await this.stationRepo.findOne({ where: { id } });
        if (!station) throw new NotFoundException('Filling station not found');
        await this.stationRepo.remove(station);
        this.stationCache = null;
        return { success: true };
    }

    /**
     * Hard price ceiling per state & fuel type anchored to DEFAULT_NIGERIA_BENCHMARKS.
     * State benchmarks may move downward with market drops, but must never exceed their ceiling.
     */
    getBenchmarkCeiling(state: string, fuelType: RegionalFuelType): number | null {
        const normalizedState = (state || '').trim().toLowerCase();
        const ft = String(fuelType || 'PMS').toUpperCase();
        if (ft !== 'PMS' && ft !== 'AGO') return null;

        const match =
            DEFAULT_NIGERIA_BENCHMARKS.find((b) => b.state.trim().toLowerCase() === normalizedState) ||
            DEFAULT_NIGERIA_BENCHMARKS.find((b) => b.state.trim().toLowerCase() === 'national default');

        if (!match) return null;
        return ft === 'AGO' ? match.ago : match.pms;
    }

    private clampToBenchmarkCeiling(state: string, fuelType: RegionalFuelType, price: number): number {
        const ceiling = this.getBenchmarkCeiling(state, fuelType);
        if (ceiling != null && price > ceiling) {
            return ceiling;
        }
        return price;
    }

    async seedDefaultsIfEmpty(): Promise<void> {
        const existing = await this.repo.find();
        const existingMap = new Map<string, RegionalFuelPrice>();
        for (const r of existing) {
            existingMap.set(`${r.state.trim().toLowerCase()}|${String(r.fuelType).toUpperCase()}`, r);
        }

        const toSave: RegionalFuelPrice[] = [];
        const savedIds = new Set<string>();
        for (const item of DEFAULT_NIGERIA_BENCHMARKS) {
            for (const fuelType of ['PMS', 'AGO'] as const) {
                const targetPrice = fuelType === 'PMS' ? item.pms : item.ago;
                const key = `${item.state.trim().toLowerCase()}|${fuelType}`;
                const found = existingMap.get(key);
                if (!found) {
                    toSave.push(
                        this.repo.create({
                            state: item.state,
                            city: item.city,
                            fuelType,
                            pricePerLitre: targetPrice,
                            source: 'System Default (Dec 2026)',
                            updatedBy: 'System',
                        }),
                    );
                } else if (
                    /^System Default/i.test(found.source || '') &&
                    (Number(found.pricePerLitre) !== targetPrice || found.source !== 'System Default (Dec 2026)')
                ) {
                    found.pricePerLitre = targetPrice;
                    found.city = item.city;
                    found.source = 'System Default (Dec 2026)';
                    found.updatedBy = 'System';
                    toSave.push(found);
                    savedIds.add(found.id);
                }
            }
        }

        // Enforce state benchmark ceiling on any existing rows (e.g. from previous auto-learn or external syncs)
        for (const row of existing) {
            if (savedIds.has(row.id)) continue;
            const ceiling = this.getBenchmarkCeiling(row.state, row.fuelType);
            if (ceiling != null && Number(row.pricePerLitre) > ceiling) {
                row.pricePerLitre = ceiling;
                row.updatedBy = 'System (Ceiling Cap)';
                toSave.push(row);
                savedIds.add(row.id);
            }
        }

        if (toSave.length > 0) {
            await this.repo.save(toSave);
            this.priceCache = null;
            this.logger.log(`Synced/capped ${toSave.length} regional Nigerian fuel price benchmarks (ceiling enforced).`);
        }
    }

    private async getCachedPrices(): Promise<RegionalFuelPrice[]> {
        if (this.priceCache && Date.now() - this.cacheLoadedAt < this.CACHE_TTL_MS) {
            return this.priceCache;
        }
        const rows = await this.repo.find({
            order: { state: 'ASC', fuelType: 'ASC' },
        });
        this.priceCache = rows;
        this.cacheLoadedAt = Date.now();
        return rows;
    }

    async findAll(): Promise<RegionalFuelPrice[]> {
        await this.seedDefaultsIfEmpty();
        return this.repo.find({ order: { state: 'ASC', fuelType: 'ASC' } });
    }

    async upsert(
        dto: {
            state: string;
            city?: string | null;
            fuelType?: RegionalFuelType;
            pricePerLitre: number;
            source?: string;
        },
        updatedBy?: string,
    ): Promise<RegionalFuelPrice> {
        const state = (dto.state || '').trim();
        const fuelType: RegionalFuelType = (dto.fuelType || 'PMS').toUpperCase() as RegionalFuelType;
        const requestedPrice = Number(dto.pricePerLitre);
        const ceiling = this.getBenchmarkCeiling(state, fuelType);
        if (ceiling != null && requestedPrice > ceiling) {
            throw new BadRequestException(
                `State benchmark for ${state} (${fuelType}) cannot exceed the ceiling of ₦${ceiling.toLocaleString()}/L.`,
            );
        }
        let existing = await this.repo.findOne({ where: { state, fuelType } });
        if (existing) {
            existing.pricePerLitre = requestedPrice;
            if (dto.city !== undefined) existing.city = dto.city ? dto.city.trim() : null;
            if (dto.source) existing.source = dto.source;
            existing.updatedBy = updatedBy || 'Admin';
        } else {
            existing = this.repo.create({
                state,
                city: dto.city ? dto.city.trim() : null,
                fuelType,
                pricePerLitre: requestedPrice,
                source: dto.source || 'Admin Benchmark',
                updatedBy: updatedBy || 'Admin',
            });
        }
        const saved = await this.repo.save(existing);
        this.priceCache = null;
        return saved;
    }

    async updateById(
        id: string,
        dto: {
            state?: string;
            city?: string | null;
            fuelType?: RegionalFuelType;
            pricePerLitre?: number;
            source?: string;
        },
        updatedBy?: string,
    ): Promise<RegionalFuelPrice> {
        const record = await this.repo.findOne({ where: { id } });
        if (!record) throw new NotFoundException('Regional fuel price not found');
        if (dto.state != null && dto.state.trim()) record.state = dto.state.trim();
        if (dto.city !== undefined) record.city = dto.city ? dto.city.trim() : null;
        if (dto.fuelType) record.fuelType = dto.fuelType;
        if (dto.pricePerLitre != null && !isNaN(Number(dto.pricePerLitre))) {
            const requestedPrice = Number(dto.pricePerLitre);
            const ceiling = this.getBenchmarkCeiling(record.state, record.fuelType);
            if (ceiling != null && requestedPrice > ceiling) {
                throw new BadRequestException(
                    `State benchmark for ${record.state} (${record.fuelType}) cannot exceed the ceiling of ₦${ceiling.toLocaleString()}/L.`,
                );
            }
            record.pricePerLitre = requestedPrice;
        }
        if (dto.source) record.source = dto.source;
        record.updatedBy = updatedBy || 'Admin';
        const saved = await this.repo.save(record);
        this.priceCache = null;
        return saved;
    }

    async remove(id: string): Promise<{ success: boolean }> {
        const record = await this.repo.findOne({ where: { id } });
        if (!record) throw new NotFoundException('Regional fuel price not found');
        await this.repo.remove(record);
        this.priceCache = null;
        return { success: true };
    }

    /**
     * Resolve the benchmark price per litre for a given address/state string and fuel type.
     */
    async resolvePriceForLocation(
        addressOrState?: string | null,
        fuelType: RegionalFuelType = 'PMS',
    ): Promise<{ state: string; city: string | null; fuelType: RegionalFuelType; pricePerLitre: number; matched: boolean }> {
        const all = await this.getCachedPrices();
        const byFuel = all.filter((r) => r.fuelType === fuelType);
        const fallbackRow = byFuel.find((r) => r.state.toLowerCase() === 'national default');
        const fallbackPrice = fallbackRow ? Number(fallbackRow.pricePerLitre) : (fuelType === 'AGO' ? 1480 : 1350);

        const text = (addressOrState || '').toLowerCase();
        if (text) {
            for (const row of byFuel) {
                if (row.state.toLowerCase() === 'national default') continue;
                const stateNeedle = row.state.toLowerCase().replace(/^fct\s+/, '');
                if (text.includes(stateNeedle)) {
                    return {
                        state: row.state,
                        city: row.city,
                        fuelType,
                        pricePerLitre: Number(row.pricePerLitre),
                        matched: true,
                    };
                }
            }
            const normalized = text.replace(/\s+/g, '_');
            for (const [alias, targetState] of Object.entries(CITY_STATE_ALIASES)) {
                if (text.includes(alias.replace(/_/g, ' ')) || normalized.includes(alias)) {
                    const row = byFuel.find((r) => r.state.toLowerCase() === targetState.toLowerCase());
                    if (row) {
                        return {
                            state: row.state,
                            city: row.city,
                            fuelType,
                            pricePerLitre: Number(row.pricePerLitre),
                            matched: true,
                        };
                    }
                }
            }
        }

        return {
            state: 'National Default',
            city: fallbackRow?.city || 'Nigeria Average',
            fuelType,
            pricePerLitre: fallbackPrice,
            matched: false,
        };
    }

    /**
     * Reverse-geocode GPS coordinates and resolve the active regional fuel price.
     */
    async resolvePriceForCoordinates(
        lat: number,
        lng: number,
        fuelType: RegionalFuelType = 'PMS',
    ) {
        const address = await this.geocodingService.reverseGeocode(lat, lng).catch(() => null);
        const resolved = await this.resolvePriceForLocation(address, fuelType);
        return {
            latitude: lat,
            longitude: lng,
            address: address || `${lat.toFixed(4)}, ${lng.toFixed(4)}`,
            ...resolved,
        };
    }

    /**
     * Normalize any free-text fuel type string ('petrol', 'diesel', 'AGO', 'PMS', etc.)
     * into a canonical RegionalFuelType.
     */
    normalizeFuelType(raw?: string | null): RegionalFuelType {
        const s = (raw || '').trim().toUpperCase();
        if (s === 'AGO' || s.includes('DIESEL')) return 'AGO';
        if (s === 'DPK' || s.includes('KERO')) return 'DPK';
        return 'PMS';
    }

    /**
     * Tier 4 fallback: return the active ESN National Default price per litre
     * from regional_fuel_prices (cached 60s, Admin-managed).
     */
    async getNationalDefaultPrice(fuelType: RegionalFuelType = 'PMS'): Promise<number> {
        const all = await this.getCachedPrices();
        const row = all.find(
            (r) => r.fuelType === fuelType && r.state.toLowerCase() === 'national default',
        );
        if (row && Number(row.pricePerLitre) > 200) {
            return Number(row.pricePerLitre);
        }
        const lagosRow = all.find(
            (r) => r.fuelType === fuelType && r.state.toLowerCase() === 'lagos',
        );
        if (lagosRow && Number(lagosRow.pricePerLitre) > 200) {
            return Number(lagosRow.pricePerLitre);
        }
        return fuelType === 'AGO' ? 1480 : 1350;
    }

    private async getCachedStations(): Promise<FuelStation[]> {
        if (this.stationCache && Date.now() - this.stationCacheLoadedAt < this.CACHE_TTL_MS) {
            return this.stationCache;
        }
        const rows = await this.stationRepo.find();
        this.stationCache = rows;
        this.stationCacheLoadedAt = Date.now();
        return rows;
    }

    /**
     * FleetOS Unified Fuel Price Resolution Waterfall (Tier 1 -> Tier 3 -> Tier 4):
     *   1. Verified Receipt / Station Pump Price (exact receipt ₦/L or matched station price)
     *   3. ESN Regional Benchmark (by State / GPS + Fuel Type, Admin-managed + auto-learned)
     *   4. ESN National Default (Admin-managed fallback — no scattered hardcoded constants)
     */
    async resolveEffectiveFuelPrice(opts?: {
        fuelType?: string | null;
        receiptPricePerLitre?: number | null;
        receiptAmount?: number | null;
        receiptLitres?: number | null;
        stationName?: string | null;
        addressOrState?: string | null;
        lat?: number | null;
        lng?: number | null;
    }): Promise<{
        pricePerLitre: number;
        tier: 1 | 3 | 4;
        source: string;
        state: string;
        fuelType: RegionalFuelType;
    }> {
        const ft = this.normalizeFuelType(opts?.fuelType);

        // Tier 1A: Explicit verified receipt price per litre
        if (opts?.receiptPricePerLitre != null) {
            const p = Number(opts.receiptPricePerLitre);
            if (Number.isFinite(p) && p >= 300 && p <= 5000) {
                return {
                    pricePerLitre: Math.round(p * 100) / 100,
                    tier: 1,
                    source: 'Verified Receipt',
                    state: 'Receipt',
                    fuelType: ft,
                };
            }
        }

        // Tier 1B: Derived from verified receipt amount / litres
        if (opts?.receiptAmount != null && opts?.receiptLitres != null) {
            const amt = Number(opts.receiptAmount);
            const lit = Number(opts.receiptLitres);
            if (Number.isFinite(amt) && Number.isFinite(lit) && amt > 0 && lit > 0) {
                const implied = amt / lit;
                if (implied >= 300 && implied <= 5000) {
                    return {
                        pricePerLitre: Math.round(implied * 100) / 100,
                        tier: 1,
                        source: 'Verified Receipt',
                        state: 'Receipt',
                        fuelType: ft,
                    };
                }
            }
        }

        // Tier 1C: Matched filling station pump price from directory
        if (opts?.stationName && opts.stationName.trim().length >= 3) {
            const needle = opts.stationName.trim().toLowerCase();
            const stations = await this.getCachedStations();
            const matchedStation = stations.find((st) => {
                const n = (st.name || '').toLowerCase();
                return n && (needle.includes(n) || n.includes(needle));
            });
            if (matchedStation) {
                const rawPump =
                    ft === 'AGO'
                        ? matchedStation.agoPrice
                        : ft === 'DPK'
                            ? matchedStation.dpkPrice
                            : matchedStation.pmsPrice;
                const pumpPrice = rawPump != null ? Number(rawPump) : NaN;
                if (Number.isFinite(pumpPrice) && pumpPrice >= 300 && pumpPrice <= 5000) {
                    return {
                        pricePerLitre: pumpPrice,
                        tier: 1,
                        source: `Station Pump (${matchedStation.name})`,
                        state: matchedStation.state || 'Station',
                        fuelType: ft,
                    };
                }
            }
        }

        // Tier 3: ESN Regional Benchmark (State / Address / GPS)
        if (opts?.addressOrState && opts.addressOrState.trim()) {
            const loc = await this.resolvePriceForLocation(opts.addressOrState, ft);
            if (loc.matched) {
                return {
                    pricePerLitre: loc.pricePerLitre,
                    tier: 3,
                    source: `${loc.state} Benchmark`,
                    state: loc.state,
                    fuelType: ft,
                };
            }
        }

        if (
            opts?.lat != null &&
            opts?.lng != null &&
            Number.isFinite(Number(opts.lat)) &&
            Number.isFinite(Number(opts.lng)) &&
            (Number(opts.lat) !== 0 || Number(opts.lng) !== 0)
        ) {
            const geo = await this.resolvePriceForCoordinates(Number(opts.lat), Number(opts.lng), ft);
            if (geo.matched) {
                return {
                    pricePerLitre: geo.pricePerLitre,
                    tier: 3,
                    source: `${geo.state} Benchmark`,
                    state: geo.state,
                    fuelType: ft,
                };
            }
        }

        // Tier 4: ESN National Default fallback
        const national = await this.getNationalDefaultPrice(ft);
        return {
            pricePerLitre: national,
            tier: 4,
            source: 'ESN National Default',
            state: 'National Default',
            fuelType: ft,
        };
    }

    private computeMedian(values: number[]): number {
        const sorted = [...values].sort((a, b) => a - b);
        const mid = Math.floor(sorted.length / 2);
        return sorted.length % 2 !== 0
            ? sorted[mid]
            : (sorted[mid - 1] + sorted[mid]) / 2;
    }

    /**
     * Daily Self-Learning Fleet Benchmark (3:00 AM):
     * Computes rolling median ₦/L per Nigerian state from verified fleet refuels
     * (FuelLogs + Onafriq card spend ÷ OBD tank-level jump ΔL) tagged by GPS state.
     */
    @Cron(CronExpression.EVERY_DAY_AT_3AM)
    async handleScheduledFleetLearning() {
        try {
            const res = await this.recalculateFromFleetRefuels(30, 'Auto-Learn Cron');
            this.logger.log(
                `Self-learning fuel benchmark complete: ${res.samplesAnalyzed} refuels analyzed, ${res.statesUpdated} state(s) updated.`,
            );
        } catch (err) {
            this.logger.warn(`Self-learning fuel benchmark failed: ${err.message}`);
        }
    }

    async recalculateFromFleetRefuels(
        days = 30,
        triggeredBy = 'Admin',
    ): Promise<{
        samplesAnalyzed: number;
        statesUpdated: number;
        updated: Array<{ state: string; fuelType: RegionalFuelType; medianPrice: number; sampleCount: number }>;
    }> {
        const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
        const buckets = new Map<string, { state: string; fuelType: RegionalFuelType; prices: number[] }>();
        let samplesAnalyzed = 0;

        const addSample = (state: string, fuelType: RegionalFuelType, price: number) => {
            if (!state || state === 'National Default') return;
            if (!Number.isFinite(price) || price < 700 || price > 2500) return;
            samplesAnalyzed++;
            const key = `${state}__${fuelType}`;
            const bucket = buckets.get(key) || { state, fuelType, prices: [] };
            bucket.prices.push(price);
            buckets.set(key, bucket);
        };

        const resolveVehicleStateAt = async (vehicleId: string, at: Date): Promise<string | null> => {
            const winStart = new Date(at.getTime() - 30 * 60 * 1000);
            const winEnd = new Date(at.getTime() + 30 * 60 * 1000);
            const nearLog = await this.telemetryRepo.findOne({
                where: { vehicleId, timestamp: Between(winStart, winEnd) },
                order: { timestamp: 'DESC' },
            });
            let lat = nearLog?.latitude != null ? Number(nearLog.latitude) : null;
            let lng = nearLog?.longitude != null ? Number(nearLog.longitude) : null;
            if (lat == null || lng == null || (lat === 0 && lng === 0)) {
                const v = await this.vehicleRepo.findOne({ where: { id: vehicleId } });
                if (v?.lastLatitude != null && v?.lastLongitude != null) {
                    lat = Number(v.lastLatitude);
                    lng = Number(v.lastLongitude);
                }
            }
            if (lat == null || lng == null || (lat === 0 && lng === 0)) return null;
            const resolved = await this.resolvePriceForCoordinates(lat, lng, 'PMS');
            return resolved.matched ? resolved.state : null;
        };

        // 1. Source A (Primary): Admin-APPROVED station price observations (exact state + PMS/AGO/DPK)
        const approvedObs = await this.observationRepo.find({
            where: {
                status: 'APPROVED',
                detectedAt: MoreThanOrEqual(since),
            },
            take: 500,
            order: { detectedAt: 'DESC' },
        });
        for (const obs of approvedObs) {
            const p = Number(obs.calculatedPricePerLitre || 0);
            if (obs.stationState && p >= 700 && p <= 2500) {
                addSample(obs.stationState, this.normalizeFuelType(obs.fuelType), p);
            }
        }

        // 2. Source B (Secondary): Verified manual FuelLogs (excluding unverified auto-detected rows)
        const logs = await this.fuelLogRepo.find({
            where: { createdAt: MoreThanOrEqual(since) },
            take: 300,
            order: { createdAt: 'DESC' },
        });
        for (const log of logs) {
            const noteStr = String((log as any).notes || '').toLowerCase();
            if (noteStr.includes('queued for admin verification') || noteStr.includes('no matching onafriq card spend')) {
                continue;
            }
            const litres = Number(log.amount || 0);
            const cost = Number(log.cost || 0);
            if (litres < 5 || cost <= 0) continue;
            const implied = cost / litres;
            if (implied < 700 || implied > 2500) continue;
            const state = await resolveVehicleStateAt(log.vehicleId, log.createdAt);
            if (state) addSample(state, 'PMS', implied);
        }

        const updated: Array<{ state: string; fuelType: RegionalFuelType; medianPrice: number; sampleCount: number }> = [];
        for (const bucket of buckets.values()) {
            if (bucket.prices.length < 2) continue;
            const rawMedian = Math.round(this.computeMedian(bucket.prices));
            const medianPrice = this.clampToBenchmarkCeiling(bucket.state, bucket.fuelType, rawMedian);
            await this.upsert(
                {
                    state: bucket.state,
                    fuelType: bucket.fuelType,
                    pricePerLitre: medianPrice,
                    source: `Fleet Verified (${bucket.prices.length} refuels)`,
                },
                triggeredBy,
            );
            updated.push({
                state: bucket.state,
                fuelType: bucket.fuelType,
                medianPrice,
                sampleCount: bucket.prices.length,
            });
        }

        return {
            samplesAnalyzed,
            statesUpdated: updated.length,
            updated,
        };
    }

    /**
     * Daily External Fuel Price Feed Sync (4:00 AM) — active when FUEL_PRICE_FEED_URL is set in .env,
     * or triggered on-demand from the Admin Portal with any Fuel Price Watch / PetroleumPrice JSON endpoint.
     */
    @Cron(CronExpression.EVERY_DAY_AT_4AM)
    async handleScheduledExternalSync() {
        const feedUrl = this.configService.get<string>('FUEL_PRICE_FEED_URL');
        if (!feedUrl) return;
        try {
            const apiKey = this.configService.get<string>('FUEL_PRICE_FEED_API_KEY');
            const res = await this.syncFromExternalFeed(feedUrl, apiKey, 'External Feed Cron');
            this.logger.log(`External fuel price feed synced: ${res.updatedCount} regional entries updated.`);
        } catch (err) {
            this.logger.warn(`External fuel price feed sync failed: ${err.message}`);
        }
    }

    async syncFromExternalFeed(
        feedUrl?: string,
        apiKey?: string,
        triggeredBy = 'Admin',
    ): Promise<{ updatedCount: number; sourceUrl: string }> {
        const url = (feedUrl || this.configService.get<string>('FUEL_PRICE_FEED_URL') || '').trim();
        if (!url) {
            throw new BadRequestException(
                'No external feed URL provided. Enter a Fuel Price Watch / PetroleumPrice JSON API URL or set FUEL_PRICE_FEED_URL in backend .env.',
            );
        }
        const key = (apiKey || this.configService.get<string>('FUEL_PRICE_FEED_API_KEY') || '').trim();
        const headers: Record<string, string> = { Accept: 'application/json' };
        if (key) {
            headers['Authorization'] = `Bearer ${key}`;
            headers['X-API-Key'] = key;
        }

        const resp = await fetch(url, { headers });
        if (!resp.ok) {
            throw new BadRequestException(`External fuel price feed returned HTTP ${resp.status}.`);
        }
        const payload: any = await resp.json();
        const items: any[] = Array.isArray(payload)
            ? payload
            : Array.isArray(payload?.data)
                ? payload.data
                : Array.isArray(payload?.prices)
                    ? payload.prices
                    : [];

        let updatedCount = 0;
        // Group station-level records by (state, fuelType) so we compute a clean state median
        // rather than letting a single station overwrite the entire state.
        const stateBuckets = new Map<string, { state: string; city: string | null; fuelType: RegionalFuelType; prices: number[] }>();

        const pushPrice = (state: string, city: string | null, fuelType: RegionalFuelType, val: number) => {
            if (!state || !Number.isFinite(val) || val <= 0) return;
            const key = `${state.toLowerCase()}__${fuelType}`;
            const b = stateBuckets.get(key) || { state, city, fuelType, prices: [] };
            b.prices.push(val);
            if (!b.city && city) b.city = city;
            stateBuckets.set(key, b);
        };

        for (const item of items) {
            let state = String(item.state || item.region || '').trim();
            const locationText = String(item.location || item.city || '').trim();
            let city: string | null = item.city ? String(item.city).trim() : (locationText || null);

            // If API returns "Victoria Island, Lagos" in `location` without a `state` field (e.g. Fuel Price Watch),
            // resolve the state using our state/city matcher or the last comma-separated segment.
            if (!state && locationText) {
                const matched = await this.resolvePriceForLocation(locationText, 'PMS');
                if (matched.matched) {
                    state = matched.state;
                    city = matched.city || locationText.split(',')[0].trim();
                } else {
                    const parts = locationText.split(',').map((s) => s.trim()).filter(Boolean);
                    state = parts.length > 1 ? parts[parts.length - 1] : parts[0] || '';
                    city = parts.length > 1 ? parts[0] : null;
                }
            }
            if (!state) continue;

            // Supports both Fuel Price Watch (`prices.petrol / diesel / kerosene`) and generic (`products.pms / ago / dpk`)
            const pmsVal = Number(item.prices?.petrol ?? item.prices?.pms ?? item.products?.pms ?? item.pms ?? item.petrol ?? 0);
            const agoVal = Number(item.prices?.diesel ?? item.prices?.ago ?? item.products?.ago ?? item.ago ?? item.diesel ?? 0);
            const dpkVal = Number(item.prices?.kerosene ?? item.prices?.dpk ?? item.products?.dpk ?? item.dpk ?? item.kerosene ?? 0);

            if (pmsVal > 0) pushPrice(state, city, 'PMS', pmsVal);
            if (agoVal > 0) pushPrice(state, city, 'AGO', agoVal);
            if (dpkVal > 0) pushPrice(state, city, 'DPK', dpkVal);

            // Direct single-product format: { state, fuelType, pricePerLitre }
            const directPrice = Number(item.pricePerLitre ?? item.price ?? 0);
            if (directPrice > 0 && !pmsVal && !agoVal && !dpkVal) {
                const ft = (String(item.fuelType || 'PMS').toUpperCase() as RegionalFuelType);
                pushPrice(state, city, ft, directPrice);
            }

            // Persist individual station record if feed provides station name / station_id (e.g. Fuel Price Watch)
            const stationName = String(item.name || item.station_name || '').trim();
            if (stationName && (pmsVal > 0 || agoVal > 0 || dpkVal > 0)) {
                const extId = item.station_id ? String(item.station_id) : `${state.toLowerCase()}-${stationName.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`;
                const knownBrands = ['TotalEnergies', 'Total', 'NNPC', 'Mobil', '11Plc', 'Conoil', 'Ardova', 'MRS', 'Rainoil', 'Bovas', 'Enyo', 'Oando', 'NIPCO'];
                const detectedBrand =
                    String(item.brand || '').trim() ||
                    knownBrands.find((b) => stationName.toLowerCase().includes(b.toLowerCase())) ||
                    'Independent';
                const existingStation = await this.stationRepo.findOne({ where: { externalStationId: extId } });
                const stationData: Partial<FuelStation> = {
                    externalStationId: extId,
                    name: stationName,
                    brand: detectedBrand === 'Total' ? 'TotalEnergies' : detectedBrand,
                    state,
                    city,
                    location: locationText || `${city ? `${city}, ` : ''}${state}`,
                    latitude: item.latitude ?? item.lat ?? existingStation?.latitude ?? null,
                    longitude: item.longitude ?? item.lng ?? existingStation?.longitude ?? null,
                    pmsPrice: pmsVal > 0 ? pmsVal : (existingStation?.pmsPrice ?? null),
                    agoPrice: agoVal > 0 ? agoVal : (existingStation?.agoPrice ?? null),
                    dpkPrice: dpkVal > 0 ? dpkVal : (existingStation?.dpkPrice ?? null),
                    source: url.toLowerCase().includes('fuelpricewatch') ? 'Fuel Price Watch' : 'External API Feed',
                    lastUpdated: item.last_updated ? new Date(item.last_updated) : new Date(),
                };
                if (existingStation) {
                    Object.assign(existingStation, stationData);
                    await this.stationRepo.save(existingStation);
                } else {
                    await this.stationRepo.save(this.stationRepo.create(stationData));
                }
            }
        }

        for (const bucket of stateBuckets.values()) {
            const rawMedian = Math.round(this.computeMedian(bucket.prices));
            const median = this.clampToBenchmarkCeiling(bucket.state, bucket.fuelType, rawMedian);
            const sourceLabel =
                bucket.prices.length > 1
                    ? `External API (${bucket.prices.length} stations)`
                    : 'External API Feed';
            await this.upsert(
                {
                    state: bucket.state,
                    city: bucket.city,
                    fuelType: bucket.fuelType,
                    pricePerLitre: median,
                    source: sourceLabel,
                },
                triggeredBy,
            );
            updatedCount++;
        }

        return { updatedCount, sourceUrl: url };
    }
}
