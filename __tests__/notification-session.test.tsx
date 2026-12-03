import React from 'react';
import { act, render, screen } from '@testing-library/react-native';
import { NotificationScreen } from '../src/screens/NotificationScreen';
import { notificationApi } from '../src/services/notifications';
let mockToken = 'first-account';
jest.mock('../src/context/AuthContext', () => ({ useAuth: () => ({ token: mockToken, user: { id: mockToken, role: 'student' } }) }));
jest.mock('../src/services/notifications', () => ({ ...jest.requireActual('../src/services/notifications'), notificationApi: { list: jest.fn(), count: jest.fn(), read: jest.fn(), readAll: jest.fn() } }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 24, bottom: 24, left: 0, right: 0 }) }));
jest.mock('expo-image-picker', () => ({}));
jest.mock('expo-document-picker', () => ({}));
const note = (title: string) => ({ notification_id: 1, notification_type: 'general', title, body: 'Synthetic notification', payload: null, related_type: null, related_id: null, is_read: false, read_at: null, created_at: '2026-12-01T00:00:00Z' });

test('a late inbox response cannot replace another account notifications or unread badge', async () => {
  mockToken = 'first-account';
  let finish!: (value: unknown) => void;
  const old = new Promise(resolve => { finish = resolve; });
  (notificationApi.list as jest.Mock).mockImplementation((token: string) => token === 'first-account' ? old : Promise.resolve({ data: [note('Current account update')], unread_count: 1 }));
  const unread = jest.fn();
  const view = await render(<NotificationScreen onUnreadChange={unread}/>);
  mockToken = 'second-account';
  await view.rerender(<NotificationScreen onUnreadChange={unread}/>);
  expect(await screen.findByText('Current account update')).toBeTruthy();
  await act(async () => { finish({ data: [note('PRIVATE OLD ACCOUNT')], unread_count: 99 }); });
  expect(screen.queryByText('PRIVATE OLD ACCOUNT')).toBeNull();
  expect(unread).toHaveBeenLastCalledWith(1);
});
