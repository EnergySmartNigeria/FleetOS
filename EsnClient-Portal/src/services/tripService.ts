import api from './api';

export interface TripStop {
    id: string;
    order: number;
    location: string;
    type: 'dropoff' | 'pickup' | 'fuel' | 'checkpoint';
    notes?: string | null;
    plannedDwellMins?: number;
    lat?: number | null;
    lng?: number | null;
    legDistanceKm?: number | null;
    eta?: string | null;
    status: 'pending' | 'arrived' | 'completed' | 'skipped';
    arrivedAt?: string | null;
    completedAt?: string | null;
    autoDetected?: boolean;
}

export interface TripStopInput {
    location: string;
    type?: 'dropoff' | 'pickup' | 'fuel' | 'checkpoint';
    notes?: string;
    plannedDwellMins?: number;
}

export interface Trip {
    id: string;
    vehicleId: string;
    plateNumber?: string;
    driverName?: string;
    status: 'scheduled' | 'in-progress' | 'paused' | 'completed' | 'cancelled';
    startTime?: string;
    endTime?: string;
    scheduledStartTime?: string;
    startLocation?: string;
    endLocation?: string;
    currentLocation?: string;
    distance: number;
    plannedDistance?: number;
    progressPercent?: number;
    eta?: string;
    estimatedFuel?: number;
    estimatedCost?: number;
    fuelConsumption?: number;
    fuelEfficiency?: number;
    tripName?: string;
    startMileage?: number;
    endMileage?: number;
    idlingDuration?: number;
    maxSpeed?: number;
    avgSpeed?: number;
    stops?: TripStop[];
    createdAt?: string;
    updatedAt?: string;
}

export interface TripSummary {
    activeTrips: number;
    completedToday: number;
    scheduledUpcoming: number;
    scheduledToday?: number;
    averageFuelEfficiency: number;
    routeOptimizationScore?: number;
}

export interface ScheduleTripDto {
    vehicleId: string;
    startTime: string;
    startLocation?: string;
    endLocation?: string;
    tripName?: string;
    driverName?: string;
    maxSpeed?: number;
    stops?: TripStopInput[];
}

export interface UpdateTripStatusDto {
    action: 'start' | 'pause' | 'cancel';
}

export interface PlanTripFuelDto {
    fromLocation: string;
    toLocation: string;
    vehicle: string;
    departureTime?: string;
    cargoWeight?: number;
    currentTankLevel?: number;
    includeReturn?: boolean;
    safetyBuffer?: number;
}

export interface TripFuelPlanResponse {
    estimatedDistance: number;
    estimatedFuel: number;
    estimatedCost: number;
    optimalSpeed: string;
    suggestedStops: { location: string; reason: string }[];
    baseFuel?: number;
    efficiencyL100km?: number;
    trafficAdjustmentFuel?: number;
    trafficAdjustmentPercent?: number;
    trafficCondition?: string;
    trafficFactor?: number;
    cargoImpactFuel?: number;
    safetyBufferFuel?: number;
    safetyBufferPercent?: number;
    currentTankLevel?: number;
    sufficientFuel?: boolean;
    estimatedDurationMins?: number;
    includeReturn?: boolean;
    recommendedStations?: {
        name: string;
        brand: string;
        detourKm: number;
        detourMins: number;
        rating: number;
        hours: string;
    }[];
}

/**
 * Get Trip Management KPI summary.
 * GET /client/trips/summary
 */
export const getTripSummary = async (): Promise<TripSummary> => {
    const response = await api.get<TripSummary>('/client/trips/summary');
    return response.data;
};

/**
 * Get all currently active (in-progress) trips.
 * GET /client/trips/active
 */
export const getActiveTrips = async (): Promise<Trip[]> => {
    const response = await api.get<Trip[]>('/client/trips/active');
    return response.data;
};

/**
 * Get all scheduled and completed trips.
 * GET /client/trips
 */
export const getAllTrips = async (): Promise<Trip[]> => {
    const response = await api.get<Trip[]>('/client/trips');
    return response.data;
};

/**
 * Update the status of an intermediate stop on a multi-stop trip.
 * PATCH /client/trips/:id/stops/:stopId
 */
export const updateTripStopStatus = async (
    tripId: string,
    stopId: string,
    status: 'pending' | 'arrived' | 'completed' | 'skipped',
): Promise<Trip> => {
    const response = await api.patch<Trip>(`/client/trips/${tripId}/stops/${stopId}`, { status });
    return response.data;
};

/**
 * Schedule a new trip.
 * POST /client/trips
 */
export const scheduleTrip = async (data: ScheduleTripDto): Promise<Trip> => {
    const response = await api.post<Trip>('/client/trips', data);
    return response.data;
};

/**
 * Update trip status.
 * PATCH /client/trips/:id/status
 */
export const updateTripStatus = async (id: string, action: 'start' | 'pause' | 'cancel'): Promise<Trip> => {
    const response = await api.patch<Trip>(`/client/trips/${id}/status`, { action });
    return response.data;
};

/**
 * Complete a trip.
 * PATCH /client/trips/:id/complete
 */
export const completeTrip = async (id: string, data: { distance: number; endOdometer?: number }): Promise<Trip> => {
    const response = await api.patch<Trip>(`/client/trips/${id}/complete`, data);
    return response.data;
};

/**
 * Delete a trip.
 * DELETE /client/trips/:id
 */
export const deleteTrip = async (id: string): Promise<{ success: boolean }> => {
    const response = await api.delete<{ success: boolean }>(`/client/trips/${id}`);
    return response.data;
};

/**
 * Calculate fuel requirements for a planned trip.
 * POST /client/trips/plan-fuel
 */
export const planTripFuel = async (data: PlanTripFuelDto): Promise<TripFuelPlanResponse> => {
    const response = await api.post<TripFuelPlanResponse>('/client/trips/plan-fuel', data);
    return response.data;
};
