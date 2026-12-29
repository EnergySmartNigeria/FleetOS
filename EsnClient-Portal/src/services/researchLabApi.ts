import api from './api';

export const researchLabApi = {
  getEvCngReadiness: async (months = 6) => {
    const { data } = await api.get(`/client/research-lab/ev-cng-readiness?months=${months}`);
    return data;
  },

  getDepotEnergy: async () => {
    const { data } = await api.get('/client/research-lab/depot-energy');
    return data;
  },

  createDepotCharger: async (payload: {
    name: string;
    ocppChargePointId?: string;
    location?: string;
    connectorType?: 'CCS2' | 'Type 2' | 'GB/T' | 'CHAdeMO';
    maxPowerKw?: number;
    inverterCapKw?: number;
  }) => {
    const { data } = await api.post('/client/research-lab/depot-energy/chargers', payload);
    return data;
  },

  startChargingSession: async (
    chargerId: string,
    payload: { vehiclePlate: string; driverName?: string; authMethod: 'RFID' | 'QR'; authTag?: string },
  ) => {
    const { data } = await api.post(`/client/research-lab/depot-energy/chargers/${chargerId}/start`, payload);
    return data;
  },

  stopChargingSession: async (chargerId: string, kwhDelivered?: number) => {
    const { data } = await api.post(`/client/research-lab/depot-energy/chargers/${chargerId}/stop`, {
      kwhDelivered,
    });
    return data;
  },

  updateDepotPowerMix: async (payload: {
    solarSharePct: number;
    bessSharePct: number;
    gridSharePct: number;
    genSharePct: number;
    inverterCapKw?: number;
  }) => {
    const { data } = await api.patch('/client/research-lab/depot-energy/power-mix', payload);
    return data;
  },

  getSimulatorBridge: async () => {
    const { data } = await api.get('/client/research-lab/simulator-bridge');
    return data;
  },

  autoAssignSimulator: async () => {
    const { data } = await api.post('/client/research-lab/simulator-bridge/auto-assign', {});
    return data;
  },

  completeSimulatorAssignment: async (id: string) => {
    const { data } = await api.patch(`/client/research-lab/simulator-bridge/assignments/${id}/complete`, {});
    return data;
  },

  getCarbonMrv: async (months = 6) => {
    const { data } = await api.get(`/client/research-lab/carbon-mrv?months=${months}`);
    return data;
  },

  getEdgeKalman: async (vehicleId?: string) => {
    const q = vehicleId ? `?vehicleId=${encodeURIComponent(vehicleId)}` : '';
    const { data } = await api.get(`/client/research-lab/edge-kalman${q}`);
    return data;
  },

  getFuelPurity: async () => {
    const { data } = await api.get('/client/research-lab/fuel-purity');
    return data;
  },

  recordFuelQuality: async (payload: {
    stationName: string;
    brand?: string;
    state?: string;
    fuelType: 'PMS' | 'AGO';
    vehiclePlate?: string;
    sensorType: 'INLINE_DIELECTRIC' | 'OPTICAL_DENSITY' | 'EMPIRICAL_KML';
    dielectricConstant?: number;
    waterContentPpm?: number;
    impliedKmPerL?: number;
    baselineKmPerL?: number;
    notes?: string;
  }) => {
    const { data } = await api.post('/client/research-lab/fuel-purity/observations', payload);
    return data;
  },

  getTropicalBattery: async () => {
    const { data } = await api.get('/client/research-lab/tropical-ev-battery');
    return data;
  },

  getOptimizationDefaults: async () => {
    const { data } = await api.get('/client/research-lab/optimize/defaults');
    return data;
  },

  solveVehicleTripAssignment: async (payload: { vehicles?: any[]; trips?: any[] }) => {
    const { data } = await api.post('/client/research-lab/optimize/assignment', payload);
    return data;
  },

  solveTransportDistribution: async (payload: {
    sources: Array<{ name: string; supply: number }>;
    destinations: Array<{ name: string; demand: number }>;
    costMatrix: number[][];
    unitLabel?: string;
  }) => {
    const { data } = await api.post('/client/research-lab/optimize/transport', payload);
    return data;
  },

  dispatchOptimalPlan: async (assignments: any[]) => {
    const { data } = await api.post('/client/research-lab/optimize/dispatch', { assignments });
    return data;
  },

  getDriverVehicleAssignment: async () => {
    const { data } = await api.get('/client/research-lab/optimize/driver-assignment');
    return data;
  },

  solveMultiStopVrp: async (payload: {
    depot: { name: string; lat: number; lng: number };
    stops: Array<{ name: string; lat: number; lng: number }>;
    consumptionPer100km?: number;
    fuelPricePerLitre?: number;
    returnToDepot?: boolean;
  }) => {
    const { data } = await api.post('/client/research-lab/optimize/vrp', payload);
    return data;
  },

  recordBatterySample: async (payload: {
    vehiclePlate: string;
    chemistry: 'LFP' | 'NMC';
    packCapacityKwh: number;
    socPct: number;
    sohPct: number;
    ambientTempC: number;
    packTempC: number;
    chargeCRate: number;
    cycleCount: number;
    acLoadKw: number;
    vibrationG: number;
  }) => {
    const { data } = await api.post('/client/research-lab/tropical-ev-battery/samples', payload);
    return data;
  },
};
