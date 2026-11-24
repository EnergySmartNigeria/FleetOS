import { createSlice, createAsyncThunk } from '@reduxjs/toolkit';
import { getDriverIntelligence, enrolDriversApi, type DriverIntelligenceResponse } from '@/services/vehicleService';

interface DriverIntelligenceState {
  data: DriverIntelligenceResponse | null;
  isLoading: boolean;
  error: string | null;
}

const initialState: DriverIntelligenceState = {
  data: null,
  isLoading: false,
  error: null,
};

export const fetchDriverIntelligence = createAsyncThunk(
  'driverIntelligence/fetch',
  async (_, { rejectWithValue }) => {
    try {
      const data = await getDriverIntelligence();
      return data;
    } catch (error: any) {
      return rejectWithValue(error.response?.data?.message || 'Failed to load driver intelligence data');
    }
  }
);

export const enrolDriversThunk = createAsyncThunk(
  'driverIntelligence/enrol',
  async (driverIds: string[], { rejectWithValue, dispatch }) => {
    try {
      await enrolDriversApi(driverIds);
      // Refresh the data to show updated training status
      dispatch(fetchDriverIntelligence());
      return driverIds;
    } catch (error: any) {
      return rejectWithValue(error.response?.data?.message || 'Failed to enrol drivers');
    }
  }
);

const driverIntelligenceSlice = createSlice({
  name: 'driverIntelligence',
  initialState,
  reducers: {},
  extraReducers: (builder) => {
    builder
      .addCase(fetchDriverIntelligence.pending, (state) => {
        state.isLoading = true;
        state.error = null;
      })
      .addCase(fetchDriverIntelligence.fulfilled, (state, action) => {
        state.isLoading = false;
        state.data = action.payload;
      })
      .addCase(fetchDriverIntelligence.rejected, (state, action) => {
        state.isLoading = false;
        state.error = action.payload as string;
      });
  },
});

export default driverIntelligenceSlice.reducer;
