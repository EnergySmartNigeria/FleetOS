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

// Response interceptor for handling global errors or token refresh
api.interceptors.response.use(
    (response) => {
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
