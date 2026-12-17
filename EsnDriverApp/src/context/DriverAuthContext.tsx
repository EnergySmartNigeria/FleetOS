import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import {
  clearSession,
  driverApi,
  loadSession,
  saveSession,
  type DriverProfile,
} from '../services/api';

interface DriverAuthContextValue {
  driver: DriverProfile | null;
  isRestoring: boolean;
  isLite: boolean;
  accentColor: string;
  signIn: (identifier: string, pin: string) => Promise<void>;
  signOut: () => Promise<void>;
}

const DriverAuthContext = createContext<DriverAuthContextValue | undefined>(undefined);

export const DriverAuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [driver, setDriver] = useState<DriverProfile | null>(null);
  const [isRestoring, setIsRestoring] = useState(true);

  useEffect(() => {
    loadSession()
      .then((sess) => {
        if (sess) setDriver(sess.driver);
      })
      .finally(() => setIsRestoring(false));
  }, []);

  const signIn = async (identifier: string, pin: string) => {
    const res = await driverApi.login(identifier, pin);
    await saveSession(res.accessToken, res.driver);
    setDriver(res.driver);
  };

  const signOut = async () => {
    await clearSession();
    setDriver(null);
  };

  const isLite = driver?.productTier === 'FLEETOS_LITE';
  const accentColor = isLite ? '#0d9488' : '#ea580c';

  const value = useMemo(
    () => ({ driver, isRestoring, isLite, accentColor, signIn, signOut }),
    [driver, isRestoring, isLite, accentColor]
  );

  return <DriverAuthContext.Provider value={value}>{children}</DriverAuthContext.Provider>;
};

export const useDriverAuth = (): DriverAuthContextValue => {
  const ctx = useContext(DriverAuthContext);
  if (!ctx) throw new Error('useDriverAuth must be used inside DriverAuthProvider');
  return ctx;
};
