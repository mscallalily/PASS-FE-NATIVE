import React from 'react';
import { render } from '@testing-library/react-native';
import { LicenseScreen } from '../src/screens/MoreScreens';

const mockLicense: any = {
  status: 'verified', submission: null, loading: false, error: '', rejectReason: '',
  refresh: jest.fn(), submit: jest.fn(), recheck: jest.fn(),
};
jest.mock('../src/context/LicenseContext', () => ({
  useLicense: () => mockLicense,
  LICENSE_STATUS_LABEL: { verified: 'Verified', pending: 'Pending review', not_submitted: 'Not submitted' },
}));
jest.mock('../src/context/AuthContext', () => ({ useAuth: () => ({ token: 'test', user: { role: 'student' } }) }));
jest.mock('expo-image-picker', () => ({}));
jest.mock('expo-document-picker', () => ({}));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));

beforeEach(() => {
  mockLicense.status = 'verified'; mockLicense.loading = false; mockLicense.error = '';
  mockLicense.submission = { license_number: 'TEST-123456', expiry_date: '2020-01-01', verification_status: 'verified', verification_source: 'staff', can_resubmit: true };
});
const screen = () => render(<LicenseScreen user={{ role: 'student' } as any} onBack={() => {}} />);
test('an expired approved license offers renewal using the server permission', async () => {
  const view = await screen();
  expect(view.getByText('Update license')).toBeTruthy();
  expect(view.getByText('Status: Expired — update your license')).toBeTruthy();
  expect(view.getByText('Update license')).toBeTruthy();
});
test('server denial hides renewal even when the date has expired', async () => {
  mockLicense.submission.can_resubmit = false;
  const view = await screen();
  expect(view.queryByText('Update license')).toBeNull();
});
test('a processing submission does not offer another upload', async () => {
  mockLicense.status = 'pending'; mockLicense.submission.verification_status = 'processing';
  delete mockLicense.submission.can_resubmit;
  const view = await screen();
  expect(view.queryByText('Update license')).toBeNull();
});
test('loading and API failures do not expose a submission form based on stale state', async () => {
  mockLicense.loading = true;
  const view = await screen();
  expect(view.queryByText('Update license')).toBeNull();
  mockLicense.loading = false; mockLicense.error = 'Unable to load license';
  await view.rerender(<LicenseScreen user={{ role: 'student' } as any} onBack={() => {}} />);
  expect(view.queryByText('Update license')).toBeNull();
  expect(view.getByText('Unable to load license')).toBeTruthy();
});
