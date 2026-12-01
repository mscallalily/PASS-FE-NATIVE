import React from 'react';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { api } from '../src/api/client';
import GuestRegistrationForm from '../src/components/GuestRegistrationForm';
import AccountProfilePanel from '../src/components/AccountProfilePanel';
import { toUploadFile } from '../src/api/upload';
import VehicleDocumentReview from '../src/components/VehicleDocumentReview';

const mockRefresh = jest.fn();
const mockFile = { exists: true, size: 4 };
jest.mock('../src/api/client', () => ({ ...jest.requireActual('../src/api/client'), api: jest.fn() }));
jest.mock('../src/context/AuthContext', () => ({ useAuth: () => ({ token: 'test-token', user: { role: 'guest' }, refreshUser: mockRefresh }) }));
jest.mock('expo-image-picker', () => ({}));
jest.mock('expo-document-picker', () => ({}));
jest.mock('expo-file-system', () => ({ File: function() { return { ...mockFile }; } }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
const apiMock = api as jest.Mock;
beforeEach(() => { apiMock.mockReset(); mockRefresh.mockReset(); mockFile.exists = true; mockFile.size = 4; });

it.each(['', 'Santos'])('submits explicit compound names with optional middle name %s', async middle => {
  apiMock.mockResolvedValue({ message: 'Verification sent.' });
  await render(<GuestRegistrationForm onBack={() => {}} />);
  await fireEvent.changeText(screen.getByLabelText('First Name'), 'Maria Elena');
  await fireEvent.changeText(screen.getByLabelText('Middle Name (optional)'), middle);
  await fireEvent.changeText(screen.getByLabelText('Last Name'), 'De La Cruz');
  await fireEvent.changeText(screen.getByLabelText('Email Address'), 'maria@example.com');
  await fireEvent.changeText(screen.getByLabelText('Contact Number'), '09171234567');
  await fireEvent.changeText(screen.getByLabelText('Password'), 'Visitor2026pass');
  await fireEvent.changeText(screen.getByLabelText('Confirm Password'), 'Visitor2026pass');
  await fireEvent.press(screen.getByRole('checkbox'));
  await fireEvent.press(screen.getByRole('button', { name: 'Create Guest Account' }));
  await waitFor(() => expect(apiMock).toHaveBeenCalledWith('/guest/register', expect.objectContaining({ json: expect.objectContaining({ first_name: 'Maria Elena', middle_name: middle, last_name: 'De La Cruz' }) })));
});

it('edits guest name parts and refreshes the authenticated user from the server', async () => {
  const profile = { first_name: 'MARIA ELENA', middle_name: 'SANTOS', last_name: 'DE LA CRUZ', full_name: 'MARIA ELENA SANTOS DE LA CRUZ', contact_number: '09171234567' };
  apiMock.mockImplementation(async (_path: string, opts: any) => opts?.method === 'PATCH' ? { message: 'Profile updated.' } : profile);
  await render(<AccountProfilePanel onPasswordChanged={() => {}} />);
  await screen.findByText('First name: MARIA ELENA');
  await fireEvent.press(screen.getByRole('button', { name: 'Edit contact and school details' }));
  await fireEvent.changeText(screen.getByLabelText('Middle name (optional)'), '');
  await fireEvent.press(screen.getByRole('button', { name: 'Save profile' }));
  await waitFor(() => expect(mockRefresh).toHaveBeenCalled());
  expect(apiMock).toHaveBeenCalledWith('/guest/profile', expect.objectContaining({ method: 'PATCH', json: expect.objectContaining({ first_name: 'MARIA ELENA', middle_name: '', last_name: 'DE LA CRUZ' }) }));
});

it('rejects missing, empty and oversized local documents even when picker size is absent', () => {
  const picked = { uri: 'file:///cache/id.jpg', name: 'id.jpg', type: 'image/jpeg', size: 0 };
  mockFile.size = 6 * 1024 * 1024;
  expect(() => toUploadFile(picked)).toThrow('5 MB');
  mockFile.size = 0;
  expect(() => toUploadFile(picked)).toThrow('empty');
  mockFile.exists = false;
  expect(() => toUploadFile(picked)).toThrow('no longer available');
});

it('reports a missing CR file without crashing the mounted review screen', async () => {
  mockFile.exists = false;
  const onError = jest.fn();
  await render(<VehicleDocumentReview kind="CR" file={{ uri: 'file:///cache/cr.jpg', name: 'cr.jpg', type: 'image/jpeg', size: 4 }} disabled={false} onChange={() => {}} onReading={() => {}} onError={onError} />);
  await waitFor(() => expect(onError).toHaveBeenCalledWith(expect.stringContaining('no longer available')));
  expect(apiMock).not.toHaveBeenCalled();
});
