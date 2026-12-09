import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import EmailCodeVerification from '../src/components/EmailCodeVerification';
import RegistrationForm, { REGISTRATION_STEPS } from '../src/components/RegistrationForm';
import { api, ApiError } from '../src/api/client';
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 24, bottom: 24, left: 0, right: 0 }) }));

jest.mock('expo-image-picker', () => ({
  requestCameraPermissionsAsync: jest.fn(async () => ({ granted: true })),
  launchCameraAsync: jest.fn(async () => ({ canceled: false, assets: [{ uri: 'file:///synthetic-license.jpg', mimeType: 'image/jpeg', fileName: 'license.jpg', fileSize: 1000 }] })),
  launchImageLibraryAsync: jest.fn(async () => ({ canceled: true })),
}));
jest.mock('expo-document-picker', () => ({}));
jest.mock('react-native-qrcode-svg', () => () => null);
jest.mock('../src/api/upload', () => ({ toUploadFile: () => new (require('buffer').Blob)(['synthetic'], { type: 'image/jpeg' }) }));
jest.mock('expo-secure-store', () => ({ getItemAsync: jest.fn(async()=>null), setItemAsync: jest.fn(async()=>{}), deleteItemAsync: jest.fn(async()=>{}) }));
jest.mock('../src/components/RegistrationVehicleForm', () => {
  const React=require('react'), {Pressable,Text}=require('react-native');
  return ({session,onSaved}:any)=>React.createElement(Pressable,{onPress:async()=>{const r=await require('../src/api/client').api('/registration/sessions/'+session.id+'/vehicle',{headers:{'X-Registration-Key':session.key},json:{}});onSaved(r.data);}},React.createElement(Text,null,'Save vehicle and continue'));
});
const response = (data: unknown, status = 200) => ({ ok: status < 400, status, json: async () => data });
beforeEach(() => { jest.clearAllMocks(); require('expo-secure-store').getItemAsync.mockReset().mockResolvedValue(null); (global as any).fetch = jest.fn(); });

describe('email code verification', () => {
  it('blocks invalid verification and sends exactly six digits to the public verification endpoint', async () => {
    (global.fetch as jest.Mock).mockResolvedValue(response({ message: 'Email verified; account active.' }));
    await render(<EmailCodeVerification initialEmail="juan@example.com" onBack={() => {}} />);
    await fireEvent.press(screen.getByRole('button', { name: 'Verify email' }));
    expect(screen.getByText(/6-digit code/)).toBeTruthy();
    expect(global.fetch).not.toHaveBeenCalled();
    await fireEvent.changeText(screen.getByPlaceholderText('000000'), '12ab3456');
    await fireEvent.press(screen.getByRole('button', { name: 'Verify email' }));
    await waitFor(() => expect(screen.getByText(/account active/)).toBeTruthy());
    expect((global.fetch as jest.Mock).mock.calls[0][0]).toContain('/api/email/verify-code');
    expect(JSON.parse((global.fetch as jest.Mock).mock.calls[0][1].body)).toEqual({ email: 'juan@example.com', code: '123456' });
  });

  it('resends code and enforces a cooldown locally', async () => {
    (global.fetch as jest.Mock).mockResolvedValue(response({ message: 'Code sent.' }));
    await render(<EmailCodeVerification initialEmail="juan@example.com" onBack={() => {}} />);
    await fireEvent.press(screen.getByRole('button', { name: 'Send / resend code' }));
    await waitFor(() => expect(screen.getByText('Code sent.')).toBeTruthy());
    expect(screen.getByText(/Resend code in/)).toBeDisabled();
    expect((global.fetch as jest.Mock).mock.calls[0][0]).toContain('/api/email/verification-notification');
  });

  it('preserves structured Laravel field errors for form highlighting', async () => {
    (global.fetch as jest.Mock).mockResolvedValue(response({ message: 'Validation failed', errors: { user_code: ['Already in use.'] } }, 422));
    await expect(api('/register', { json: {} })).rejects.toMatchObject({ status: 422, errors: { user_code: ['Already in use.'] } });
    expect(new ApiError('problem', 409).status).toBe(409);
  });
});
