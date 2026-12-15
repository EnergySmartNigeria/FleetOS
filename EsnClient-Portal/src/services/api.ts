import axios from 'axios';

// Create an Axios instance with base configuration
const resolvedBaseUrl =
    import.meta.env['VITE_API_BASE_URL'] ||
    (typeof window !== 'undefined' && window.location.hostname.startsWith('staging-')
        ? 'https://staging-api.energysmartng.com/api/v1'
        : typeof window !== 'undefined' && window.location.hostname.endsWith('energysmartng.com')
            ? 'https://api.energysmartng.com/api/v1'
            : 'http://localhost:3000/api/v1');

const api = axios.create({
    baseURL: resolvedBaseUrl,
    timeout: 30000,
    headers: {
        'Content-Type': 'application/json',
    },
});

// Request interceptor for adding authorization token or other headers
api.interceptors.request.use(
    (config) => {
        // You can retrieve the token from localStorage, Redux, or cookies
        const token = localStorage.getItem('token');
        if (token && token !== 'undefined' && token !== 'null') {
            config.headers['Authorization'] = `Bearer ${token}`;
        }
        return config;
    },
    (error) => {
        return Promise.reject(error);
    }
);

// FleetOS Lite isolation: Full Suite company vehicles/telemetry must NOT bleed into FleetOS Lite
// until a company is explicitly onboarded as FLEETOS_LITE.
const isUnonboardedLitePreview = (): boolean => {
    try {
        return (
            localStorage.getItem('fleetos_selected_platform') === 'fleetos_lite' &&
            localStorage.getItem('fleetos_company_tier') !== 'FLEETOS_LITE'
        );
    } catch {
        return false;
    }
};

const LITE_FLEET_URL_RE =
    /\/(client\/)?(dashboard|vehicles|fleet|command-center|trips|fuel|drivers|driver-intelligence|camera|geofences|compliance|maintenance|work-orders|reports|fraud|alerts|telemetry)/i;

const sanitizeForEmptyLiteWorkspace = (url: string, data: any): any => {
    if (!data) return data;
    // Keep static report template catalog in Lite preview (strip only Full Suite lastGenerated dates)
    if (/\/reports\/templates(\?|$)/i.test(url) && Array.isArray(data)) {
        return data.map((t: any) => ({ ...t, lastGenerated: null }));
    }
    if (Array.isArray(data)) return [];
    if (typeof data !== 'object') return data;

    if (/\/dashboard(\?|$)/i.test(url)) {
        return {
            ...data,
            summary: {
                vehicleCount: 0,
                cardsIssued: 0,
                lowBalanceCards: 0,
                runningBalance: 0,
            },
            fuelSpendOvertime: [],
            topVehiclesByFuelUsage: [],
            topUpVsConsumptionTrend: [],
            physicalTopUpVsConsumptionTrend: [],
            recentTransactions: [],
            lowBalanceCards: [],
        };
    }

    const out: Record<string, any> = { ...data };
    const arrayKeys = [
        'data',
        'items',
        'vehicles',
        'drivers',
        'trips',
        'logs',
        'alerts',
        'geofences',
        'documents',
        'workOrders',
        'records',
        'events',
        'devices',
        'cameras',
        'rows',
        'list',
    ];
    for (const k of arrayKeys) {
        if (Array.isArray(out[k])) out[k] = [];
    }
    if (typeof out['total'] === 'number') out['total'] = 0;
    if (typeof out['totalCount'] === 'number') out['totalCount'] = 0;
    if (typeof out['count'] === 'number') out['count'] = 0;
    if (out['summary'] && typeof out['summary'] === 'object' && !Array.isArray(out['summary'])) {
        const s: Record<string, any> = { ...out['summary'] };
        for (const sk of Object.keys(s)) {
            if (typeof s[sk] === 'number') s[sk] = 0;
        }
        out['summary'] = s;
    }
    return out;
};

// Response interceptor for handling global errors or token refresh
api.interceptors.response.use(
    (response) => {
        const reqUrl = String(response.config?.url || '');
        if (isUnonboardedLitePreview() && LITE_FLEET_URL_RE.test(reqUrl)) {
            response.data = sanitizeForEmptyLiteWorkspace(reqUrl, response.data);
        }
        return response;
    },
    (error) => {
        // Handle specific status codes (e.g., 401 Unauthorized, 403 Forbidden)
        if (error.response) {
            if (error.response.status === 401) {
                // Clear token and redirect to login on unauthorized
                localStorage.removeItem('token');
                if (window.location.pathname !== '/auth') {
                    window.location.href = '/auth';
                }
            } else if (error.response.status === 403) {
                // Handle forbidden access
            } else if (error.response.status >= 500) {
                // Handle server errors
            }
        } else if (error.request) {
            // Network errors (no response received)
            console.error('Network error. Please check your connection.');
        }

        return Promise.reject(error);
    }
);

export default api;
