import { createSlice, createAsyncThunk, type PayloadAction } from '@reduxjs/toolkit';
import type { User } from '@/types';
import { loginClient, registerClient, getMe, type RegisterRequest, type LoginRequest } from '@/services/authService';
import type { AxiosError } from 'axios';
import api from '@/services/api';

/** Map the API auth user to the local User shape */
const toUser = (u: any): User => {
  console.log('DEBUG: toUser raw input:', u);
  const result = {
    id: u.id || '',
    fullName: u.fullName || `${u.firstName || ''} ${u.lastName || ''}`.trim() || 'User',
    firstName: u.firstName || undefined,
    lastName: u.lastName || undefined,
    email: u.email || '',
    role: u.role || 'user',
    accessRole: u.accessRole || null,
    region: u.region || null,
    status: u.status || 'active',
    phoneNumber: u.phoneNumber || u.phone_number || 'N/A',
    companyName: u.company?.legalName || u.companyName || u.company_name || 'N/A',
    companyId: u.companyId || u.company?.id || u.company_id || undefined,
    companyAddress: u.company?.address || undefined,
    companyLogoUrl: u.company?.logoUrl || undefined,
    companyTaxId: u.company?.taxId || undefined,
    companyContactEmail: u.company?.contactEmail || u.email || undefined,
    companyContactPhone: u.company?.contactPhone || u.phoneNumber || undefined,
    companyPreferences: u.company?.preferences || undefined,
    walletBalance: u.wallet?.balance ?? undefined,
    walletId: u.wallet?.id || undefined,
    createdAt: u.createdAt ? new Date(u.createdAt) : new Date(),
    updatedAt: u.updatedAt ? new Date(u.updatedAt) : new Date(),
    test_key_exists: true, // HARDCODED TEST
  } as any;
  try {
    const tier = u.company?.preferences?.productTier === 'FLEETOS_LITE' || u.productTier === 'FLEETOS_LITE'
      ? 'FLEETOS_LITE'
      : 'FLEETOS';
    localStorage.setItem('fleetos_company_tier', tier);
    localStorage.setItem('fleetos_platform_mode', tier === 'FLEETOS_LITE' ? 'fleetos_lite' : 'fleetos');
  } catch {
    // ignore storage errors
  }
  console.log('DEBUG: toUser resulting object:', result);
  return result;
};

interface AuthState {
  user: User | null;
  token: string | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  error: string | null;
}

const getInitialToken = () => {
  const token = localStorage.getItem('token');
  if (token === 'undefined' || token === 'null' || !token) return null;
  return token;
};

const initialState: AuthState = {
  user: null,
  token: getInitialToken(),
  isAuthenticated: !!getInitialToken(),
  isLoading: false,
  error: null,
};

// Async thunks for API calls
export const loginUser = createAsyncThunk(
  'auth/loginUser',
  async (credentials: LoginRequest, { rejectWithValue }) => {
    try {
      const data = await loginClient(credentials);
      console.log('DEBUG: loginClient raw data:', data);

      // Robustly extract token
      const token = (data as any).accessToken || (data as any).token || (data as any).access_token;

      if (token) {
        localStorage.setItem('token', token);
      } else {
        console.warn('DEBUG: No token found in login response', data);
      }

      const mappedUser = toUser(data.user);
      console.log('DEBUG: loginUser mapped user:', mappedUser);
      return { user: mappedUser, token };
    } catch (error) {
      const axiosError = error as AxiosError<{ message?: string }>;
      return rejectWithValue(
        axiosError.response?.data?.message || axiosError.message || 'Login failed'
      );
    }
  }
);

export const registerUser = createAsyncThunk(
  'auth/registerUser',
  async (data: RegisterRequest, { rejectWithValue }) => {
    try {
      const result = await registerClient(data);

      // Robustly extract token
      const token = (result as any).accessToken || (result as any).token || (result as any).access_token;

      if (token) {
        localStorage.setItem('token', token);
      }

      return { user: toUser(result.user), token };
    } catch (error) {
      const axiosError = error as AxiosError<{ message?: string }>;
      return rejectWithValue(
        axiosError.response?.data?.message || axiosError.message || 'Registration failed'
      );
    }
  }
);

export const logoutUser = createAsyncThunk(
  'auth/logoutUser',
  async (_, { rejectWithValue }) => {
    try {
      await api.post('/client/auth/logout');
      localStorage.removeItem('token');
      localStorage.removeItem('fleetos_company_tier');
      return null;
    } catch (error) {
      localStorage.removeItem('token'); // Remove token even if API call fails
      localStorage.removeItem('fleetos_company_tier');
      return rejectWithValue(error instanceof Error ? error.message : 'Logout failed');
    }
  }
);

export const getCurrentUser = createAsyncThunk(
  'auth/getCurrentUser',
  async (_, { rejectWithValue }) => {
    try {
      const token = localStorage.getItem('token');
      if (!token) {
        throw new Error('No token found');
      }

      const authUser = await getMe();
      console.log('DEBUG: getMe raw authUser:', authUser);
      const mappedUser = toUser(authUser);
      console.log('DEBUG: getCurrentUser mapped user:', mappedUser);
      return mappedUser;
    } catch (error) {
      localStorage.removeItem('token');
      const axiosError = error as AxiosError<{ message?: string }>;
      return rejectWithValue(
        axiosError.response?.data?.message || axiosError.message || 'Failed to get user'
      );
    }
  }
);

const authSlice = createSlice({
  name: 'auth',
  initialState,
  reducers: {
    clearError: (state) => {
      state.error = null;
    },
    setToken: (state, action: PayloadAction<string>) => {
      state.token = action.payload;
      localStorage.setItem('token', action.payload);
    },
    clearAuth: (state) => {
      state.user = null;
      state.token = null;
      state.isAuthenticated = false;
      state.error = null;
      localStorage.removeItem('token');
    },
  },
  extraReducers: (builder) => {
    // Login
    builder
      .addCase(loginUser.pending, (state) => {
        state.isLoading = true;
        state.error = null;
      })
      .addCase(loginUser.fulfilled, (state, action) => {
        state.isLoading = false;
        state.user = action.payload.user;
        state.token = action.payload.token;
        state.isAuthenticated = true;
        state.error = null;
      })
      .addCase(loginUser.rejected, (state, action) => {
        state.isLoading = false;
        state.error = action.payload as string;
        state.isAuthenticated = false;
      });

    // Register
    builder
      .addCase(registerUser.pending, (state) => {
        state.isLoading = true;
        state.error = null;
      })
      .addCase(registerUser.fulfilled, (state, action) => {
        state.isLoading = false;
        state.user = action.payload.user;
        state.token = action.payload.token;
        state.isAuthenticated = true;
        state.error = null;
      })
      .addCase(registerUser.rejected, (state, action) => {
        state.isLoading = false;
        state.error = action.payload as string;
        state.isAuthenticated = false;
      });

    // Logout
    builder
      .addCase(logoutUser.pending, (state) => {
        state.isLoading = true;
      })
      .addCase(logoutUser.fulfilled, (state) => {
        state.isLoading = false;
        state.user = null;
        state.token = null;
        state.isAuthenticated = false;
        state.error = null;
      })
      .addCase(logoutUser.rejected, (state, action) => {
        state.isLoading = false;
        state.error = action.payload as string;
        // Still clear auth data even if logout API fails
        state.user = null;
        state.token = null;
        state.isAuthenticated = false;
      });

    // Get current user
    builder
      .addCase(getCurrentUser.pending, (state) => {
        // Only set isLoading to true if we don't have a user yet
        // This prevents infinite unmount/remount loops in ProtectedRoute
        // when components like SettingsPage request fresh user data
        if (!state.user) {
          state.isLoading = true;
        }
      })
      .addCase(getCurrentUser.fulfilled, (state, action) => {
        state.isLoading = false;
        state.user = action.payload;
        state.isAuthenticated = true;
        state.error = null;
      })
      .addCase(getCurrentUser.rejected, (state) => {
        state.isLoading = false;
        state.error = null;
        state.user = null;
        state.token = null;
        state.isAuthenticated = false;
      })
      // Ensure state consistency after rehydration
      .addMatcher(
        (action) => action.type === 'persist/REHYDRATE',
        (state, action: any) => {
          state.error = null;
          state.isLoading = false;
          const payload = action.payload;
          if (payload && payload.auth) {
            const token = payload.auth.token;
            if (!token || token === 'undefined' || token === 'null') {
              state.token = null;
              state.isAuthenticated = false;
              state.user = null;
            }
          }
        }
      );
  },
});

export const { clearError, setToken, clearAuth } = authSlice.actions;
export default authSlice.reducer;
