import api from './api';

export interface FleetVehicle {
    id?: string;
    vehicleId: string;
    plateNumber: string;
    make: string;
    model: string;
    year: number;
    assignedDriver: string;
    department: string;
    cardId: string;
    cardReference: string;
    cardStatus: string;
    runningBalance: number;
    litres: number;
    currentRPM?: number;
    coolantTemp?: number;
    batteryVoltage?: number;
    remainingFuel?: number;
    fuelLevel?: number;
    remainingFuelPercentage?: number;
    trackerOil?: number;
    timeSinceEngineStart?: number;
    airFlow?: number;
    intakeAirTemp?: number;
    acceleratorPedalPosition?: number;
    relativeThrottleOpening?: number;
    absoluteThrottleOpening?: number;
    currentFuelConsumption?: number | null;
    currentConsumptionMethod?: string | null;
    fuelBaseline?: number;
    deviceAccumulatedMileage?: number;
    currentMileage?: number;
    baseOdometer?: number;
    imei?: string;
    iccid?: string;
    trackerModel?: string;
    serviceExpiry?: string;
    activationDate?: string;
    activatedAt?: string;
    ignitionStatus?: boolean;
    isOnline?: boolean;
    lastHeartbeat?: string;
    lastLocationUpdate?: string;
    lat?: number | null;
    lng?: number | null;
    lastLatitude?: number | null;
    lastLongitude?: number | null;
    currentSpeed?: number;
    onafriqAccountId?: string;
    status?: string;
    contractId?: string;
    usedToday?: number;
    metadata?: Record<string, any>;
    useVirtualFuelTracking?: boolean;
    isVirtualFuelTracking?: boolean;
    baseFuelLevel?: number;
    tankCapacity?: number;
    isImmobilized?: boolean;
    immobilizationMode?: EngineControlMode | null;
    relaySupported?: boolean;
}

export type EngineControlMode = 'SAFE_STOP' | 'ACC_OFF' | 'PROGRESSIVE' | 'IMMEDIATE';

export interface EngineControlModeOption {
    value: EngineControlMode;
    label: string;
    hint: string;
    danger?: boolean;
}

export const ENGINE_CONTROL_MODES: EngineControlModeOption[] = [
    {
        value: 'SAFE_STOP',
        label: 'Safe Stop',
        hint: 'Cuts power once speed drops to 10 km/h or below',
    },
    {
        value: 'ACC_OFF',
        label: 'After Ignition Off',
        hint: 'Prevents restart once ignition is turned off',
    },
    {
        value: 'PROGRESSIVE',
        label: 'Progressive Slowdown',
        hint: 'Cycles power pulses to gradually slow a moving vehicle',
    },
    {
        value: 'IMMEDIATE',
        label: 'Immediate Cut-Off',
        hint: 'Cuts power right away without waiting for lower speed',
        danger: true,
    },
];

export interface SafetyIncident {
    id: string;
    type: string;
    severity: string;
    timestamp: string;
    description: string;
    vehicleId: string;
    driverId?: string;
}

export interface CreateVehicleRequest {
    imei?: string;
    plateNumber: string;
    cardId: string;
    make: string;
    model: string;
    year: number;
    vin: string;
    contractId?: string;
    department?: string;
    assignedDriver?: string;
    tankCapacity?: number;
    baseOdometer?: number;
    baseFuelLevel?: number;
}

/**
 * Add a new vehicle and link it to a card.
 * POST /client/vehicles
 */
export const addVehicleApi = async (data: CreateVehicleRequest): Promise<FleetVehicle> => {
    const response = await api.post<FleetVehicle>('/client/vehicles', data);
    return response.data;
};

/**
 * Update vehicle properties.
 * PUT /client/vehicles/:id
 */
export const updateVehicleApi = async (id: string, data: Partial<FleetVehicle>): Promise<FleetVehicle> => {
    const response = await api.put<FleetVehicle>(`/client/vehicles/${id}`, data);
    return response.data;
};

/**
 * Delete a vehicle.
 * DELETE /client/vehicles/:id
 */
export const deleteVehicleApi = async (id: string): Promise<void> => {
    await api.delete(`/client/vehicles/${id}`);
};

/**
 * Get fleet summary with assigned card details.
 * GET /client/vehicles/fleet-summary
 */
export const getFleetSummary = async (): Promise<FleetVehicle[]> => {
    const response = await api.get<FleetVehicle[]>('/client/vehicles/fleet-summary');
    return response.data;
};

export interface LiveVehiclePosition {
    id: string;
    vehicleId: string;
    plateNumber: string;
    region?: string | null;
    lat: number | null;
    lng: number | null;
    lastLatitude: number | null;
    lastLongitude: number | null;
    currentSpeed: number;
    heading: number | null;
    ignitionStatus: boolean;
    isOnline: boolean;
    lastHeartbeat: string | null;
    lastLocationUpdate: string | null;
    source?: 'jimi-live' | 'db-cache';
}

/**
 * Get lightweight 10-second cached real-time positions & headings for Command Center.
 * GET /client/vehicles/live-positions
 */
export const getLiveVehiclePositions = async (): Promise<LiveVehiclePosition[]> => {
    const response = await api.get<LiveVehiclePosition[]>('/client/vehicles/live-positions');
    return response.data;
};

export interface AdminCreateVehicleRequest {
    imei?: string;
    cardId: string;
    companyId: string;
    plateNumber?: string;
    make?: string;
    model?: string;
    year?: number;
    vin?: string;
    contractId?: string;
    department?: string;
    assignedDriver?: string;
    tankCapacity?: number;
    baseOdometer?: number;
    baseFuelLevel?: number;
}

export interface AdminVehicleUser {
    id: string;
    email: string;
    role: string;
    status: string;
    firstName: string;
    lastName: string;
    phoneNumber: string;
    isActive: boolean;
    companyId: string;
    createdAt: string;
    updatedAt: string;
}

export interface AdminVehicleCompany {
    id: string;
    legalName: string;
    taxId: string;
    address: string;
    contactEmail: string;
    createdAt: string;
    updatedAt: string;
}

export interface AdminVehicleCard {
    id: string;
    cardReference: string;
    card_token: string;
    onafriqAccountId: string;
    maskedCardNumber: string;
    status: string;
    metadata: Record<string, any>;
    printDetails: Record<string, any>;
    activatedAt: string;
    vehicleId: string;
    companyId: string;
    createdAt: string;
    updatedAt: string;
}

export interface AdminVehicleResponse {
    id: string;
    imei: string;
    plateNumber: string;
    make: string;
    model: string;
    year: number;
    vin: string;
    contractId: string;
    department: string;
    assignedDriver: string;
    tankCapacity: number;
    user: AdminVehicleUser;
    userId: string;
    company: AdminVehicleCompany;
    companyId: string;
    cards: AdminVehicleCard[];
    currentMileage: number;
    lastLatitude: number;
    lastLongitude: number;
    lastLocationUpdate: string;
    fuelLevel: number;
    batteryVoltage: number;
    createdAt: string;
    updatedAt: string;
}

export interface VehiclePerformance {
    fuelEfficiency: number;
    costPerKm: number;
    averageDailyMileage: number;
    fuelConsumptionRate: number;
    utilizationRate: number;
    totalFuelCost: number;
    totalFuelConsumed: number;
    averageFuelPrice: number;
    currentOdometer?: number;
    totalDistance?: number;
    fleetAverageEfficiency: number;
    efficiencyStatus: string;
    efficiencyMessage: string;
    potentialSavings: number;
}

/**
 * Add a new vehicle as an admin.
 * POST /client/vehicles
 */
export const createAdminVehicleApi = async (data: AdminCreateVehicleRequest): Promise<AdminVehicleResponse> => {
    const response = await api.post<AdminVehicleResponse>('/client/vehicles', data);
    return response.data;
};

/**
 * Get vehicle performance metrics.
 * GET /client/vehicles/:id/performance
 */
export const getVehiclePerformance = async (id: string): Promise<VehiclePerformance> => {
    const response = await api.get<VehiclePerformance>(`/client/vehicles/${id}/performance`);
    return response.data;
};

export interface VehicleMaintenance {
    lastServiceOdometer: number;
    currentOdometer: number;
    distanceSinceService: number;
    serviceInterval: number;
    kilometersUntilService: number;
    estimatedDaysUntilService: number;
    averageDailyMileage: number;
}

/**
 * Get vehicle maintenance metrics.
 * GET /client/vehicles/:id/maintenance
 */
export const getVehicleMaintenance = async (id: string): Promise<VehicleMaintenance> => {
    const response = await api.get<VehicleMaintenance>(`/client/vehicles/${id}/maintenance`);
    return response.data;
};

export interface AnalyticsSummary {
    todaysDistance: number;
    vehiclesActive: string;
    averageEfficiency: number;
    highMileageAlertCount: number;
    monthlyTotalDistance: number;
    lastMonthTotalDistance: number;
    monthlyFuelCost: number;
    lastMonthFuelCost: number;
    efficiencyImprovement: number;
}

/**
 * Get fleet analytics summary.
 * GET /client/vehicles/analytics-summary
 */
export const getAnalyticsSummary = async (): Promise<AnalyticsSummary> => {
    const response = await api.get<AnalyticsSummary>('/client/vehicles/analytics-summary');
    return response.data;
};

export interface VehicleAlarm {
    id: string;
    vehicleId: string;
    imei: string;
    alertTypeId: string;
    alertTypeName: string;
    alarmType: string;
    alarmTime: string;
    positioningTime: string;
    geoid: string;
    latitude: number;
    longitude: number;
    speed: number;
    rawPayload: Record<string, any>;
    status: string;
    createdAt: string;
}

/**
 * Get fleet-wide telemetry alarms.
 * GET /client/vehicles/alarms
 */
export const getFleetAlarms = async (): Promise<VehicleAlarm[]> => {
    const response = await api.get<VehicleAlarm[]>('/client/vehicles/alarms');
    return response.data;
};

/**
 * Get vehicle alarms.
 * GET /client/vehicles/:id/alarms
 */
export const getVehicleAlarms = async (id: string): Promise<VehicleAlarm[]> => {
    const response = await api.get<VehicleAlarm[]>(`/client/vehicles/${id}/alarms`);
    return response.data;
};

/**
 * Get fleet-wide safety incidents.
 * GET /client/vehicles/incidents
 */
export const getFleetIncidents = async (): Promise<SafetyIncident[]> => {
    const response = await api.get<SafetyIncident[]>('/client/vehicles/incidents');
    return response.data;
};

/**
 * Get safety incidents for a specific vehicle.
 * GET /client/vehicles/:id/incidents
 */
export const getVehicleIncidents = async (id: string): Promise<SafetyIncident[]> => {
    const response = await api.get<SafetyIncident[]>(`/client/vehicles/${id}/incidents`);
    return response.data;
};

/**
 * Send remote engine shutdown (cutoff) or restore command via tracker relay.
 * POST /client/vehicles/:id/engine-control
 */
export const controlVehicleEngine = async (
    id: string,
    action: 'cutoff' | 'restore',
    mode?: EngineControlMode,
): Promise<{
    success: boolean;
    action: 'cutoff' | 'restore';
    isImmobilized?: boolean;
    immobilizationMode?: EngineControlMode | null;
    commandSent?: string;
    message: string;
}> => {
    const response = await api.post(`/client/vehicles/${id}/engine-control`, {
        action,
        ...(mode ? { mode } : {}),
    });
    return response.data;
};

export interface VehicleDashboardVehicle {
    id: string;
    imei: string;
    plateNumber: string;
    make: string;
    model: string;
    year: number;
    vin: string;
    contractId: string;
    department: string;
    assignedDriver: string;
    tankCapacity: number;
    fuelBaseline: number;
    user: AdminVehicleUser;
    userId: string;
    company: AdminVehicleCompany;
    companyId: string;
    cards: AdminVehicleCard[];
    currentMileage: number;
    baseOdometer: number;
    initialDeviceMileage: number;
    lastLatitude: number;
    lastLongitude: number;
    lastLocationUpdate: string;
    fuelLevel: number;
    remainingFuelPercentage: number;
    batteryVoltage: number;
    currentRPM: number;
    coolantTemp: number;
    remainingFuel: number;
    deviceAccumulatedMileage: number;
    lastServiceOdometer: number;
    trackerOil: number;
    timeSinceEngineStart: number;
    airFlow: number;
    intakeAirTemp: number;
    acceleratorPedalPosition: number;
    relativeThrottleOpening: number;
    absoluteThrottleOpening: number;
    currentFuelConsumption: number | null;
    currentConsumptionMethod: string | null;
    serviceInterval: number;
    driverId: string;
    plannedDistance: number;
    replacementThresholdKm: number;
    createdAt: string;
    updatedAt: string;
    iccid: string;
    trackerModel: string;
    lastAddress: string;
    serviceExpiry: string;
    activationDate: string;
    ignitionStatus: boolean;
    isOnline: boolean;
    lastHeartbeat: string;
    useVirtualFuelTracking?: boolean;
    isVirtualFuelTracking?: boolean;
    baseFuelLevel?: number;
    isImmobilized?: boolean;
    immobilizationMode?: EngineControlMode | null;
    relaySupported?: boolean;
}

export interface VehicleDashboardCard {
    id: string;
    cardReference: string;
    card_token: string;
    onafriqAccountId: string;
    maskedCardNumber: string;
    status: string;
    metadata: Record<string, unknown>;
    printDetails: Record<string, unknown>;
    activatedAt: string;
    vehicleId: string;
    userId: string;
    companyId: string;
    createdAt: string;
    updatedAt: string;
}

export interface VehicleDashboardBalance {
    balance: number;
    currencyCode: string;
}

export interface VehicleDashboardTransaction {
    id: string;
    userId: string;
    amount: number;
    currency: string;
    type: string;
    status: string;
    reference: string;
    onafriqAccountId: string;
    onafriqTransactionId: string;
    transactionDate: string;
    transactionTime: string;
    fee: number;
    totalAmount: number;
    runningBalance: number;
    merchantName: string;
    metadata: Record<string, unknown>;
    vehicleId: string;
    description: string;
    createdAt: string;
}

export interface VehicleDashboardLocation {
    imei: string;
    lat: number;
    lng: number;
    speed: number;
    lastUpdate: string;
    status: string;
    ignitionStatus: boolean;
    isOnline: boolean;
}

export interface VehicleDashboardTrip {
    id: string;
    vehicleId: string;
    startTime: string;
    endTime: string;
    startLocation: string;
    endLocation: string;
    distance: number;
    status: string;
    driverName: string;
    scheduledStartTime: string;
    eta: string;
    plannedDistance: number;
    currentLocation: string;
    estimatedCost: number;
    estimatedFuel: number;
    tripName: string;
    createdAt: string;
    updatedAt: string;
    startMileage: number;
    endMileage: number;
    idlingDuration: number;
    fuelConsumption: number;
    fuelEfficiency: number;
    maxSpeed: number;
    avgSpeed: number;
}

export interface VehicleDashboardOdometerReading {
    id: string;
    vehicleId: string;
    reading: number;
    createdAt: string;
}

export interface VehicleDashboardResponse {
    vehicle: VehicleDashboardVehicle;
    card: VehicleDashboardCard;
    balance: VehicleDashboardBalance;
    transactions: VehicleDashboardTransaction[];
    location: VehicleDashboardLocation;
    recentAlarms: VehicleAlarm[];
    recentTrips: VehicleDashboardTrip[];
    odometerHistory: VehicleDashboardOdometerReading[];
}

/**
 * Get vehicle dashboard data.
 * GET /client/vehicles/:id/dashboard
 */
export const getVehicleDashboard = async (id: string): Promise<VehicleDashboardResponse> => {
    const response = await api.get<VehicleDashboardResponse>(`/client/vehicles/${id}/dashboard`);
    return response.data;
};

export interface RefuelingEvent {
    timestamp: string;
    location: string;
    previousOdometer: number;
    currentOdometer: number;
    distanceTraveled: number;
    fuelConsumed: number;
    cost: number;
    kmPerLitre: number;
    costPerKm: number;
    litresPer100Km: number;
}

/**
 * Get refueling history for a vehicle.
 * GET /client/vehicles/:id/refueling-history
 */
export const getRefuelingHistory = async (id: string): Promise<RefuelingEvent[]> => {
    const response = await api.get<{ events: RefuelingEvent[] }>(`/client/vehicles/${id}/refueling-history`);
    return response.data.events;
};

export interface TrackPoint {
    lat: number;
    lng: number;
    gpsTime: string;
    direction: number;
    gpsSpeed: number;
    ignition: string;
    accStatus: string;
    satellite: number;
    gpsMode: number;
    remainingFuel?: number | null;
    fuelLevel?: number | null;
    fuelConsumption?: number | null;
    mileage?: number | null;
    consumptionMethod?: string | null;
    isRefuelEvent?: boolean;
    isAnomaly?: boolean;
}

export interface VehiclePlaybackResponse {
    imei: string;
    points: TrackPoint[];
    currentMileage: number;
    plateNumber: string;
}

/**
 * Get vehicle historical playback data.
 * GET /client/vehicles/:id/playback
 */
export const getVehiclePlayback = async (id: string, startTime?: string, endTime?: string, fuelOnly = false): Promise<VehiclePlaybackResponse> => {
    const params: any = {};
    if (startTime) params.startTime = startTime;
    if (endTime) params.endTime = endTime;
    if (fuelOnly) params.fuelOnly = 'true';
    
    const response = await api.get<VehiclePlaybackResponse>(`/client/vehicles/${id}/playback`, { params });
    return response.data;
};
export interface PredictiveAnalytics {
    maintenance: {
        nextServiceDate: string;
        basis: string;
        recommendedAction: string;
        valueProp: string;
    };
    fuelBudget: {
        projectedMonthlyCost: number;
        basis: string;
        recommendedBudget: number;
        bufferBasis: string;
    };
    lifecycle: {
        optimalReplacementDate: string;
        monthsRemaining: number;
        basis: string;
    };
    routeEfficiency: {
        plannedDistance: number;
        actualDistance: number;
        reductionPotentialKm: number;
        potentialMonthlySavings: number;
    };
}

/**
 * Get predictive analytics for a vehicle.
 * GET /client/vehicles/:id/predictive-analytics
 */
export const getVehiclePredictiveAnalytics = async (id: string): Promise<PredictiveAnalytics> => {
    const response = await api.get<PredictiveAnalytics>(`/client/vehicles/${id}/predictive-analytics`);
    return response.data;
};

export interface DriverPerformance {
    name: string;
    score: number;
    rankLabel: string;
    totalDistance: number;
    fuelEfficiency: number;
    costPerKm: number;
    maintenanceIssues: number;
    safetyIncidents: number;
    message: string;
    actionLabel: string;
}

export interface DriverScorecardResponse {
    drivers: DriverPerformance[];
}

/**
 * Get driver scorecard for the fleet.
 * GET /client/vehicles/driver-scorecard
 */
export const getDriverScorecard = async (): Promise<DriverScorecardResponse> => {
    const response = await api.get<DriverScorecardResponse>('/client/vehicles/driver-scorecard');
    return response.data;
};

export interface VehicleEfficiency {
    vehicleId: string;
    plateNumber: string;
    efficiencyScore: number;
    fuelEconomy: string;
    avgFuelEfficiency: number;
    totalDistance30Days: number;
    currentOdometer: number;
}

/**
 * Get vehicle efficiencies for the fleet.
 * GET /client/vehicle-efficiencies
 */
export const getVehicleEfficiencies = async (): Promise<VehicleEfficiency[]> => {
    const response = await api.get<VehicleEfficiency[]>('/client/vehicle-efficiencies');
    return response.data;
};

export interface RawOdometerReading {
    id: string;
    vehicleId: string;
    reading: number;
    createdAt: string;
}

/**
 * Get raw odometer readings for the fleet.
 * GET /client/odometer-readings
 */
export const getOdometerReadings = async (): Promise<RawOdometerReading[]> => {
    const response = await api.get<RawOdometerReading[]>('/client/odometer-readings');
    return response.data;
};
export interface MaintenanceOverview {
    fleetHealthScore: number;
    maintenanceDue: number;
    overdueCount: number;
    activeWorkOrders: number;
    preventiveRatio: number;
    monthlyMaintenanceCost: number;
    estimatedCostSavings: number;
    totalVehicles: number;
    recentActivity: Array<{
        id: string;
        title: string;
        type: string;
        status: string;
        date: string;
        cost: number | null;
        vehiclePlate: string;
    }>;
}

/**
 * Get fleet maintenance overview.
 * GET /client/vehicles/maintenance/overview
 */
export const getMaintenanceOverview = async (): Promise<MaintenanceOverview> => {
    const response = await api.get<MaintenanceOverview>('/client/vehicles/maintenance/overview');
    return response.data;
};

export interface WorkOrder {
    id: string;
    vehicleId: string;
    companyId: string;
    type: 'PREVENTIVE' | 'CORRECTIVE' | 'INSPECTION' | 'BREAKDOWN';
    status: 'PENDING' | 'IN_PROGRESS' | 'COMPLETED' | 'CANCELLED';
    title: string;
    description: string;
    serviceCenter: string;
    scheduledDate: string;
    completedDate: string | null;
    cost: number;
    odometer: number;
    createdAt: string;
    updatedAt: string;
    vehiclePlate?: string;
    vendorToken?: string | null;
    vendorStatus?: string | null;
    vendorEmail?: string | null;
    vendorPhone?: string | null;
    vendorQuotedCost?: number | null;
    vendorNotes?: string | null;
    vendorInvoiceRef?: string | null;
    vendorDispatchedAt?: string | null;
    vendorRespondedAt?: string | null;
    isBreakdown?: boolean;
    breakdownCategory?: string | null;
    breakdownLat?: number | null;
    breakdownLng?: number | null;
    breakdownAddress?: string | null;
    requiresTowing?: boolean;
    towStatus?: string | null;
    dropoffWorkshop?: string | null;
    dropoffAddress?: string | null;
    driverPhone?: string | null;
    towDeliveredAt?: string | null;
    linkedRepairWorkOrderId?: string | null;
}

export interface DispatchWorkOrderPayload {
    vendorName?: string;
    vendorEmail?: string;
    vendorPhone?: string;
    sendEmail?: boolean;
}

export interface DispatchWorkOrderResponse {
    workOrder: WorkOrder;
    magicLink: string;
    emailSent: boolean;
    vendorEmail: string | null;
    vendorPhone: string | null;
}

export const dispatchWorkOrderToVendor = async (
    id: string,
    data: DispatchWorkOrderPayload
): Promise<DispatchWorkOrderResponse> => {
    const response = await api.post<DispatchWorkOrderResponse>(
        `/client/vehicles/work-orders/${id}/dispatch`,
        data
    );
    return response.data;
};

/**
 * Get all work orders for the fleet.
 * GET /client/vehicles/work-orders
 */
export const getWorkOrders = async (): Promise<WorkOrder[]> => {
    const response = await api.get<WorkOrder[]>('/client/vehicles/work-orders');
    return response.data;
};

export interface CreateWorkOrderDto {
    vehicleId: string;
    type: 'PREVENTIVE' | 'CORRECTIVE' | 'INSPECTION' | 'BREAKDOWN';
    title: string;
    description?: string;
    serviceCenter?: string;
    scheduledDate?: string;
    cost?: number;
    odometer?: number;
    isBreakdown?: boolean;
    breakdownCategory?: string;
    breakdownLat?: number;
    breakdownLng?: number;
    breakdownAddress?: string;
    requiresTowing?: boolean;
    dropoffWorkshop?: string;
    dropoffAddress?: string;
    driverPhone?: string;
    vendorEmail?: string;
    vendorPhone?: string;
}

/**
 * Create a new work order.
 * POST /client/vehicles/work-orders
 */
export const createWorkOrder = async (data: CreateWorkOrderDto): Promise<WorkOrder> => {
    const response = await api.post<WorkOrder>('/client/vehicles/work-orders', data);
    return response.data;
};

/**
 * Update an existing work order.
 * PATCH /client/vehicles/work-orders/:id
 */
export const updateWorkOrder = async (id: string, data: { status: string }): Promise<WorkOrder> => {
    const response = await api.patch<WorkOrder>(`/client/vehicles/work-orders/${id}`, data);
    return response.data;
};

export interface DriverIntelligenceItem {
    id: string;
    initials: string;
    name: string;
    vehiclePlate: string;
    efficiency?: number | null;
    harshBraking: number;
    idlingMin: number;
    consumption?: number | null;
    hasIot?: boolean;
    score: number;
    trainingStatus: string;
    enrollmentReason?: string;
}

export interface DriverIntelligenceResponse {
    averageDriverScore: number;
    flaggedDriversCount: number;
    totalDriversCount: number;
    estimatedMonthlyWaste: number;
    drivers: DriverIntelligenceItem[];
}

/**
 * Get driver intelligence data.
 * GET /client/vehicles/driver-intelligence
 */
export const getDriverIntelligence = async (): Promise<DriverIntelligenceResponse> => {
    const response = await api.get<DriverIntelligenceResponse>('/client/vehicles/driver-intelligence');
    return response.data;
};

/**
 * Enrol drivers in training programs.
 * POST /client/vehicles/driver-intelligence/enrol
 */
export const enrolDriversApi = async (driverIds: string[]): Promise<void> => {
    await api.post('/client/vehicles/driver-intelligence/enrol', { driverIds });
};

/**
 * Swap (assign) a card to a vehicle.
 * If the vehicle already has a card it is automatically detached first.
 * PATCH /client/vehicles/:vehicleId/assign-card
 */
export const assignCardToVehicleApi = async (vehicleId: string, cardId: string): Promise<void> => {
    await api.patch(`/client/vehicles/${vehicleId}/assign-card`, { cardId });
};
