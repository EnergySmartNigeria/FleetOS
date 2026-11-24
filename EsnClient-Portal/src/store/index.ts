import { configureStore, combineReducers } from '@reduxjs/toolkit';
import { useDispatch, useSelector, type TypedUseSelectorHook } from 'react-redux';
import {
  persistStore,
  persistReducer,
  FLUSH,
  REHYDRATE,
  PAUSE,
  PERSIST,
  PURGE,
  REGISTER,
} from 'redux-persist';
import storage from 'redux-persist/lib/storage';
import authSlice from './slices/authSlice';
import uiSlice from './slices/uiSlice';
import userSlice from './slices/userSlice';
import vehiclesSlice from './slices/vehiclesSlice';
import odometerSlice from './slices/odometerSlice';
import cardsSlice from './slices/cardsSlice';
import transactionsSlice from './slices/transactionsSlice';
import fuelStatusSlice from './slices/fuelStatusSlice';
import fuelForecastSlice from './slices/fuelForecastSlice';
import fuelLogsSlice from './slices/fuelLogsSlice';
import tripManagementSlice from './slices/tripManagementSlice';
import vehicleMaintenanceSlice from './slices/vehicleMaintenanceSlice';
import reportsSlice from './slices/reportsSlice';
import walletSlice from './slices/walletSlice';
import dashboardSlice from './slices/dashboardSlice';
import driverIntelligenceSlice from './slices/driverIntelligenceSlice';

// Combine all reducers
const rootReducer = combineReducers({
  auth: authSlice,
  ui: uiSlice,
  user: userSlice,
  vehicles: vehiclesSlice,
  odometer: odometerSlice,
  cards: cardsSlice,
  transactions: transactionsSlice,
  fuelStatus: fuelStatusSlice,
  fuelForecast: fuelForecastSlice,
  fuelLogs: fuelLogsSlice,
  tripManagement: tripManagementSlice,
  vehicleMaintenance: vehicleMaintenanceSlice,
  reports: reportsSlice,
  wallet: walletSlice,
  dashboard: dashboardSlice,
  driverIntelligence: driverIntelligenceSlice,
});

// Persist configuration
const persistConfig = {
  key: 'root',
  version: 1,
  storage,
  whitelist: ['auth'], // Only persist auth
  blacklist: ['ui'], // Don't persist UI state
};

const persistedReducer = persistReducer(persistConfig, rootReducer);

export const store = configureStore({
  reducer: persistedReducer,
  middleware: (getDefaultMiddleware) =>
    getDefaultMiddleware({
      serializableCheck: {
        ignoredActions: [FLUSH, REHYDRATE, PAUSE, PERSIST, PURGE, REGISTER],
        ignoredActionPaths: ['meta.arg', 'payload.timestamp'],
        ignoredPaths: ['items.dates'],
      },
    }),
  devTools: import.meta.env.DEV,
});

export const persistor = persistStore(store);

export type RootState = ReturnType<typeof rootReducer>;
export type AppDispatch = typeof store.dispatch;

// Typed hooks for better TypeScript support
export const useAppDispatch = () => useDispatch<AppDispatch>();
export const useAppSelector: TypedUseSelectorHook<RootState> = useSelector;

export default store;
