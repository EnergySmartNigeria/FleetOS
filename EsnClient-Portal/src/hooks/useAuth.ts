import { useCallback } from 'react';
import { useAppDispatch, useAppSelector } from '@/store';
import { loginUser, clearError as clearAuthError } from '@/store/slices/authSlice';

interface Credentials {
  email: string;
  password: string;
}

export function useAuth() {
  const dispatch = useAppDispatch();
  const { user, token, isAuthenticated, isLoading, error } = useAppSelector((state) => state.auth);

  const login = useCallback(async (credentials: Credentials) => {
    // unwrap will throw on reject, allowing callers to catch
    await dispatch(loginUser(credentials)).unwrap();
  }, [dispatch]);

  const clearError = useCallback(() => {
    dispatch(clearAuthError());
  }, [dispatch]);

  return {
    user,
    token,
    isAuthenticated,
    isLoading,
    error,
    login,
    clearError,
  } as const;
}
