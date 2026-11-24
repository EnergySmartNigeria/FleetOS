import { describe, it, expect } from 'vitest';
import uiReducer, {
  setTheme,
  toggleSidebar,
  setSidebarOpen,
  addNotification,
  removeNotification,
  clearNotifications,
  setGlobalLoading,
} from './uiSlice';

describe('uiSlice', () => {
  const initialState = {
    theme: 'light' as const,
    sidebarOpen: true,
    loading: {
      global: false,
    },
    notifications: [],
    modals: [],
    breadcrumbs: [{ label: 'Home', href: '/' }],
  };

  it('should return the initial state', () => {
    expect(uiReducer(undefined, { type: 'unknown' })).toEqual(initialState);
  });

  it('should handle setTheme', () => {
    const actual = uiReducer(initialState, setTheme('dark'));
    expect(actual.theme).toEqual('dark');
  });

  it('should handle toggleSidebar', () => {
    const actual = uiReducer(initialState, toggleSidebar());
    expect(actual.sidebarOpen).toEqual(false);
  });

  it('should handle setSidebarOpen', () => {
    const actual = uiReducer(initialState, setSidebarOpen(false));
    expect(actual.sidebarOpen).toEqual(false);
  });

  it('should handle setGlobalLoading', () => {
    const actual = uiReducer(initialState, setGlobalLoading(true));
    expect(actual.loading.global).toEqual(true);
  });

  it('should handle addNotification', () => {
    const notification = {
      type: 'success' as const,
      title: 'Test Notification',
      message: 'This is a test',
      duration: 5000,
    };

    const actual = uiReducer(initialState, addNotification(notification));
    expect(actual.notifications).toHaveLength(1);
    expect(actual.notifications[0]).toMatchObject(notification);
    expect(actual.notifications[0].id).toBeDefined();
  });

  it('should handle removeNotification', () => {
    const stateWithNotification = {
      ...initialState,
      notifications: [
        {
          id: 'test-id',
          type: 'success' as const,
          title: 'Test',
          message: 'Test message',
        },
      ],
    };

    const actual = uiReducer(stateWithNotification, removeNotification('test-id'));
    expect(actual.notifications).toHaveLength(0);
  });

  it('should handle clearNotifications', () => {
    const stateWithNotifications = {
      ...initialState,
      notifications: [
        {
          id: 'test-id-1',
          type: 'success' as const,
          title: 'Test 1',
        },
        {
          id: 'test-id-2',
          type: 'error' as const,
          title: 'Test 2',
        },
      ],
    };

    const actual = uiReducer(stateWithNotifications, clearNotifications());
    expect(actual.notifications).toHaveLength(0);
  });
});
