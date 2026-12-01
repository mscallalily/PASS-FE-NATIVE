import React from 'react';
import { render, screen } from '@testing-library/react-native';
import { HomeScreen } from '../src/screens/MainScreens';
import { api } from '../src/api/client';
jest.mock('../src/api/client', () => ({ api: jest.fn() }));
jest.mock('../src/services/history', () => ({ getParkingHistory: jest.fn(async () => []) }));
jest.mock('../src/context/AuthContext', () => ({ useAuth: () => ({ token: 'test-token', user: { id: '1', role: 'student' } }) }));
jest.mock('../src/context/LicenseContext', () => ({ useLicense: () => ({ status: 'not_submitted' }), LICENSE_STATUS_LABEL: { not_submitted: 'Not submitted' } }));
jest.mock('../src/hooks/useParkingSnapshot', () => ({ useParkingSnapshot: () => ({ data: null, loading: false, error: '', fresh: false, updatedAt: null, refresh: jest.fn() }) }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 24, bottom: 24, left: 0, right: 0 }) }));
jest.mock('expo-image-picker', () => ({}));
jest.mock('expo-document-picker', () => ({}));
const user = { id: '1', name: 'Synthetic Campus User', email: 'user@dyci.edu.ph', role: 'student' as const };
test('a failed parking-session read is not presented as Not Parked', async () => {
  (api as jest.Mock).mockRejectedValue(new Error('Offline'));
  await render(<HomeScreen user={user} onNavigate={() => {}}/>);
  expect(await screen.findByText('Status unavailable')).toBeTruthy();
  expect(screen.queryByText('Not Parked')).toBeNull();
});
test('Not Parked is shown only after a valid empty server response', async () => {
  (api as jest.Mock).mockResolvedValue({ data: [] });
  await render(<HomeScreen user={user} onNavigate={() => {}}/>);
  expect(await screen.findByText('Not Parked')).toBeTruthy();
});
