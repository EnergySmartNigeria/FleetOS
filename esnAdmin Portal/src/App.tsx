import React, { useEffect } from 'react';
import { Provider } from 'react-redux';
import { PersistGate } from 'redux-persist/integration/react';
import { store, persistor } from './store';
import AppRouter from './routes/AppRouter';
import ErrorBoundary from './components/ErrorBoundary';
import AppUpdateBanner from './components/AppUpdateBanner';
import { AdminProductProvider } from './context/AdminProductContext';
import { useAuth } from './hooks/useAuth';
import './App.css';

// App content component that uses Redux
const AppContent: React.FC = () => {
  const { checkAuth } = useAuth();

  // Check authentication status on app start
  useEffect(() => {
    checkAuth();
  }, [checkAuth]);

  return (
    <ErrorBoundary>
      <AppUpdateBanner />
      <AppRouter />
    </ErrorBoundary>
  );
};

// Main App component with Redux Provider
function App() {
  return (
    <Provider store={store}>
      <PersistGate loading={null} persistor={persistor}>
        <AdminProductProvider>
          <AppContent />
        </AdminProductProvider>
      </PersistGate>
    </Provider>
  );
}

export default App;
