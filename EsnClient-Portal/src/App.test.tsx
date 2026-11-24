import { describe, it } from 'vitest';
import { renderWithProviders } from '@/test/test-utils';
import App from './App';

describe('App Integration', () => {
  it('renders the main application', () => {
    // Basic smoke test to ensure App renders without crashing
    renderWithProviders(<App />);
  });
});
