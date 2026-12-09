import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import * as SecureStore from 'expo-secure-store';
import RegistrationForm, { REGISTRATION_STEPS } from '../src/components/RegistrationForm';
import { api, ApiError } from '../src/api/client';
import { completeRegistration, documentsReady, REGISTRATION_DRAFT_KEY, startRegistration, uploadRegistrationDocument, type RegistrationStatus } from '../src/services/schoolRegistration';

jest.mock('../src/api/client', () => ({ api: jest.fn(), ApiError: class extends Error { status: number; constructor(message: string, httpStatus: number) { super(message); this.status = httpStatus; } } }));
jest.mock('expo-secure-store', () => ({ getItemAsync: jest.fn(async () => null), setItemAsync: jest.fn(async () => {}), deleteItemAsync: jest.fn(async () => {}) }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('../src/api/upload', () => ({ toUploadFile: () => new (require('buffer').Blob)(['fixture'], { type: 'image/jpeg' }) }));
jest.mock('../src/components/ui', () => {
  const actual = jest.requireActual('../src/components/ui'), React = require('react'), { Pressable, Text } = require('react-native');
  return { ...actual, FileUpload: ({ label, onChange, disabled }: any) => React.createElement(Pressable, { disabled, onPress: () => onChange({ uri: 'file:///fixture.jpg', name: 'fixture.jpg', size: 100, type: 'image/jpeg' }) }, React.createElement(Text, null, 'Upload ' + label)) };
});
const session = { id: 'fixture-session', key: 'a'.repeat(64) };
const base: RegistrationStatus = { email: 'employee@example.com', email_verified: false, completed: false, expires_at: '2099-01-01T00:00:00Z', identity: null, license_processing: false, license: null, vehicle: null };
const verified: RegistrationStatus = { ...base, email_verified: true, identity: { status: 'ready', message: 'School record found.', record: { full_name: 'TEST EMPLOYEE', employee_number: 'EMP-001' } } };
const checked: RegistrationStatus = { ...verified, license: { status: 'passed', message: 'License passed.', fields: { full_name: 'TEST EMPLOYEE' }, reasons: [] }, vehicle: { ready: true, documents: { or: {status:'read',message:'OR read.'}, cr: {status:'read',message:'CR read.'} }, summary: { plate_number: 'TEST 123' }, problems: [] } };
beforeEach(() => {
  jest.clearAllMocks(); (SecureStore.getItemAsync as jest.Mock).mockResolvedValue(null);
  (api as jest.Mock).mockImplementation(async (path: string) => {
    if (path === '/registration/sessions') return {session_id:session.id,owner_key:session.key,data:base,message:'If eligible, a code has been sent.'};
    if (path.endsWith('/verify')) return {data:verified,message:'Email verified.'};
    if (path.endsWith('/license') || path.endsWith('/vehicle-documents')) return {data:checked};
    if (path === '/register') return {message:'Registration Successful',registration:{rfid_message:'Claim your sticker at PASS Admin.'},user:{accountStatus:'active'}};
    return {data:verified};
  });
});

test('email-only lookup accepts an HR email without sending applicant identity or a school ID', async () => {
  await startRegistration(' EMPLOYEE@example.com ');
  expect(api).toHaveBeenCalledWith('/registration/sessions', {json:{email:'employee@example.com'}});
  await render(<RegistrationForm onBackToLogin={() => {}}/>);
  expect(await screen.findByLabelText('School-registered email')).toBeTruthy();
  expect(REGISTRATION_STEPS).toEqual(['Identity verification','Document upload','Review & submit']);
  expect(screen.queryByText('Take ID photo')).toBeNull();
  await fireEvent.changeText(screen.getByLabelText('School-registered email'), 'employee@example.com');
  await fireEvent.press(screen.getByText('Send OTP'));
  expect(await screen.findByLabelText('Verification code')).toBeTruthy();
  expect(SecureStore.setItemAsync).toHaveBeenCalledWith(REGISTRATION_DRAFT_KEY, JSON.stringify(session));
  expect(screen.queryByText('TEST EMPLOYEE')).toBeNull();
});

test('OTP is required before documents and details stay read-only through automatic activation', async () => {
  await render(<RegistrationForm onBackToLogin={() => {}}/>);
  await fireEvent.changeText(await screen.findByLabelText('School-registered email'), 'employee@example.com');
  await fireEvent.press(screen.getByText('Send OTP'));
  expect(await screen.findByText('Next')).toBeDisabled();
  await fireEvent.changeText(screen.getByLabelText('Verification code'), '123456');
  await fireEvent.press(screen.getByText('Next'));
  expect(await screen.findByText('Upload Official Receipt (OR)')).toBeTruthy();
  expect(screen.getByText('Next')).toBeDisabled();
  await fireEvent.press(screen.getByText('Upload Official Receipt (OR)'));
  await waitFor(() => expect(screen.getByText('Next')).not.toBeDisabled());
  await fireEvent.press(screen.getByText('Next'));
  expect(await screen.findByText('TEST 123')).toBeTruthy();
  expect(screen.queryByDisplayValue('TEST 123')).toBeNull();
  await fireEvent.changeText(screen.getByLabelText('Choose password'), 'test-password-123');
  await fireEvent.changeText(screen.getByLabelText('Confirm password'), 'test-password-123');
  await fireEvent.press(screen.getByLabelText('I confirm the uploaded license, OR and CR are genuine and current.'));
  await fireEvent.press(screen.getByLabelText('I agree to the use of my information for PASS registration and parking access.'));
  await fireEvent.press(screen.getByText('Submit registration'));
  expect(await screen.findByText('Registration Successful')).toBeTruthy();
  expect(screen.getByText('Claim your sticker at PASS Admin.')).toBeTruthy();
  expect((api as jest.Mock).mock.calls.find(([path]) => path === '/register')[1].json).toEqual({session_id:session.id,workflow_version:'school-directory-v1',password:'test-password-123',password_confirmation:'test-password-123',agree:true,confirm_documents:true});
});

test.each(['expired','name_mismatch','duplicate','retake','unavailable','pending_review'])('license %s cannot advance registration', status => {
  expect(documentsReady({...checked,license:{...checked.license!,status}})).toBe(false);
});
test('vehicle ready, current identity and verified email are all mandatory', () => {
  expect(documentsReady(checked)).toBe(true);
  expect(documentsReady({...checked,email_verified:false})).toBe(false);
  expect(documentsReady({...checked,identity:{...verified.identity!,status:'inactive'}})).toBe(false);
  expect(documentsReady({...checked,vehicle:{...checked.vehicle!,ready:false}})).toBe(false);
});
test('a failed replacement cannot silently reuse the old passed document or allow Next', async () => {
  (SecureStore.getItemAsync as jest.Mock).mockResolvedValue(JSON.stringify(session));
  (api as jest.Mock).mockResolvedValue({data:checked});
  await render(<RegistrationForm onBackToLogin={() => {}}/>);
  await fireEvent.press(await screen.findByText('Back to document upload'));
  (api as jest.Mock).mockRejectedValueOnce(new ApiError('Upload failed.',503));
  await fireEvent.press(screen.getByText('Upload Driver’s license'));
  expect(await screen.findByText('Upload failed.')).toBeTruthy();
  expect(screen.getByText('Next')).toBeDisabled();
  await fireEvent.press(screen.getByText('Upload Official Receipt (OR)'));
  expect(screen.getByText('Next')).toBeDisabled();
});
test('offline restoration offers retry without creating a second session', async () => {
  (SecureStore.getItemAsync as jest.Mock).mockResolvedValue(JSON.stringify(session));
  (api as jest.Mock).mockRejectedValue(new Error('Offline'));
  await render(<RegistrationForm onBackToLogin={() => {}}/>);
  expect(await screen.findByText('Retry saved registration')).toBeTruthy();
  expect((api as jest.Mock).mock.calls.some(([path]) => path === '/registration/sessions')).toBe(false);
});
test('each document uses its supported endpoint and sends no editable extracted values', async () => {
  const file={uri:'file:///fixture.jpg',name:'fixture.jpg',type:'image/jpeg',size:100};
  await uploadRegistrationDocument(session,'cr',file);
  expect((api as jest.Mock).mock.calls[0][0]).toBe('/registration/sessions/fixture-session/vehicle-documents');
  await uploadRegistrationDocument(session,'license',file);
  expect((api as jest.Mock).mock.calls[1][0]).toBe('/registration/sessions/fixture-session/license');
  await completeRegistration(session,'password','password',true,true);
  expect((api as jest.Mock).mock.calls[2][1].json).not.toHaveProperty('license_fields');
});
