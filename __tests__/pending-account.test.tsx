import React from 'react';
import { Text } from 'react-native';
import { fireEvent, render, screen } from '@testing-library/react-native';
import PendingAccountScreen from '../src/components/PendingAccountScreen';
let mockStep = 'license_correction';
const mockRefresh = jest.fn(async () => {}), mockLogout = jest.fn(async () => {});
jest.mock('../src/context/AuthContext', () => ({ useAuth: () => ({ user: { id: '1', name: 'Synthetic Applicant', role: 'student', approvalStep: mockStep }, refreshUser: mockRefresh, logout: mockLogout }) }));
jest.mock('../src/screens/MoreScreens', () => ({ LicenseScreen: () => require('react').createElement(require('react-native').Text, null, 'Protected license correction form') }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 24, bottom: 24, left: 0, right: 0 }) }));
jest.mock('expo-image-picker', () => ({}));
jest.mock('expo-document-picker', () => ({}));

test('pending applicants can open the returned-license correction flow', async () => {
  mockStep = 'license_correction';
  await render(<PendingAccountScreen/>);
  expect(screen.getByText('License correction needed')).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'Correct license submission' }));
  expect(screen.getByText('Protected license correction form')).toBeTruthy();
});
test('ID review is explicit and does not claim automatic activation', async () => {
  mockStep = 'institutional_id';
  await render(<PendingAccountScreen/>);
  expect(screen.getByText('Institutional ID awaiting Admin review')).toBeTruthy();
  expect(screen.queryByText('Correct license submission')).toBeNull();
  await fireEvent.press(screen.getByRole('button', { name: 'Check approval status' }));
  expect(mockRefresh).toHaveBeenCalled();
});
test('pending license review remains reviewable without granting parking access', async () => {
  mockStep = 'license_review';
  await render(<PendingAccountScreen/>);
  expect(screen.getByText('License awaiting Admin review')).toBeTruthy();
  expect(screen.getByRole('button', { name: 'View license submission' })).toBeTruthy();
  expect(screen.queryByText('My Vehicles & RFID')).toBeNull();
});
