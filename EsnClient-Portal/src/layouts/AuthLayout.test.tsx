import { describe, it, expect, vi } from 'vitest';
import { screen, fireEvent, waitFor } from '@testing-library/react';
import { renderWithProviders } from '@/test/test-utils';
import AuthLayout from './AuthLayout';

// Mock localStorage
const localStorageMock = {
  getItem: vi.fn(),
  setItem: vi.fn(),
  removeItem: vi.fn(),
  clear: vi.fn(),
};
Object.defineProperty(window, 'localStorage', {
  value: localStorageMock
});

describe('AuthLayout', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders sign in form by default', () => {
    renderWithProviders(<AuthLayout />);
    
    expect(screen.getByText('Fuel Card Admin Panel')).toBeInTheDocument();
    expect(screen.getByText('Welcome')).toBeInTheDocument();
    expect(screen.getByText('Sign In')).toBeInTheDocument();
    expect(screen.getByText('Sign Up')).toBeInTheDocument();
    
    // Check if sign in form is active
    expect(screen.getByPlaceholderText('admin@energysmart.ng')).toBeInTheDocument();
    expect(screen.getByPlaceholderText('Enter your password')).toBeInTheDocument();
  });

  it('switches to sign up form when Sign Up tab is clicked', () => {
    renderWithProviders(<AuthLayout />);
    
    const signUpTab = screen.getAllByText('Sign Up')[1]; // Get the button, not the tab label
    fireEvent.click(signUpTab);
    
    // Check if sign up form is now visible
    expect(screen.getByPlaceholderText('Chukwuemeka Okafor')).toBeInTheDocument();
    expect(screen.getByPlaceholderText('you@company.com')).toBeInTheDocument();
    expect(screen.getByPlaceholderText('+234 800 000 0000')).toBeInTheDocument();
    expect(screen.getByPlaceholderText('Your Company Ltd')).toBeInTheDocument();
  });

  it('handles sign in form submission', async () => {
    const { store } = renderWithProviders(<AuthLayout />);
    
    const emailInput = screen.getByPlaceholderText('admin@energysmart.ng');
    const passwordInput = screen.getByPlaceholderText('Enter your password');
    const signInButton = screen.getByRole('button', { name: /sign in/i });
    
    // Fill in the form
    fireEvent.change(emailInput, { target: { value: 'admin@energysmart.ng' } });
    fireEvent.change(passwordInput, { target: { value: 'password' } });
    
    // Submit the form
    fireEvent.click(signInButton);
    
    // Check if loading state is shown
    await waitFor(() => {
      expect(store.getState().auth.isLoading).toBe(true);
    });
  });

  it('shows password when eye icon is clicked', () => {
    renderWithProviders(<AuthLayout />);
    
    const passwordInput = screen.getByPlaceholderText('Enter your password');
    const eyeButton = passwordInput.parentElement?.querySelector('button');
    
    expect(passwordInput).toHaveAttribute('type', 'password');
    
    if (eyeButton) {
      fireEvent.click(eyeButton);
      expect(passwordInput).toHaveAttribute('type', 'text');
    }
  });

  it('displays features section', () => {
    renderWithProviders(<AuthLayout />);
    
    expect(screen.getByText('Card Management')).toBeInTheDocument();
    expect(screen.getByText('Fraud Detection')).toBeInTheDocument();
    expect(screen.getByText('Company Analytics')).toBeInTheDocument();
    
    expect(screen.getByText('Manage fuel cards and accounts')).toBeInTheDocument();
    expect(screen.getByText('Advanced security monitoring')).toBeInTheDocument();
    expect(screen.getByText('Detailed reporting and insights')).toBeInTheDocument();
  });
});
