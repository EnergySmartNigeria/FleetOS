import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';

export type AdminProductMode = 'ALL' | 'FLEETOS' | 'FLEETOS_LITE';

const STORAGE_KEY = 'esn_admin_product_mode';

interface AdminProductContextValue {
  productMode: AdminProductMode;
  setProductMode: (mode: AdminProductMode) => void;
  isLiteMode: boolean;
  isFullMode: boolean;
  isAllMode: boolean;
}

const AdminProductContext = createContext<AdminProductContextValue | undefined>(undefined);

const readStoredMode = (): AdminProductMode => {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw === 'FLEETOS' || raw === 'FLEETOS_LITE' || raw === 'ALL') {
      return raw;
    }
  } catch {
    // ignore storage errors
  }
  return 'ALL';
};

export const AdminProductProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [productMode, setProductModeState] = useState<AdminProductMode>(() => readStoredMode());

  const setProductMode = (mode: AdminProductMode) => {
    setProductModeState(mode);
    try {
      localStorage.setItem(STORAGE_KEY, mode);
    } catch {
      // ignore storage errors
    }
  };

  useEffect(() => {
    document.documentElement.setAttribute('data-admin-product', productMode.toLowerCase());
  }, [productMode]);

  const value = useMemo<AdminProductContextValue>(
    () => ({
      productMode,
      setProductMode,
      isLiteMode: productMode === 'FLEETOS_LITE',
      isFullMode: productMode === 'FLEETOS',
      isAllMode: productMode === 'ALL',
    }),
    [productMode]
  );

  return <AdminProductContext.Provider value={value}>{children}</AdminProductContext.Provider>;
};

export const useAdminProduct = (): AdminProductContextValue => {
  const ctx = useContext(AdminProductContext);
  if (!ctx) {
    throw new Error('useAdminProduct must be used within AdminProductProvider');
  }
  return ctx;
};
