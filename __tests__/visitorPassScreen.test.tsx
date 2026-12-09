import React from 'react';
import { fireEvent, render } from '@testing-library/react-native';
import { api } from '../src/api/client';
import VisitorPassVerifier from '../src/components/VisitorPassVerifier';

const passCode = '45109880-5ced-457e-9982-35f4b5567635';

const mockGate = {state:{busy:false,pending:false,reviewing:false},begin:jest.fn(()=>({generation:1})),approved:jest.fn(),failed:jest.fn(),finish:jest.fn()};
jest.mock('../src/hooks/useGateNotice', () => ({useGateNotice:()=>mockGate}));
jest.mock('../src/components/GateNoticePanel',()=>()=>null);
jest.mock('../src/api/client', () => ({ api: jest.fn() }));
jest.mock('expo-camera', () => {
  const React = require('react');
  const { Pressable, Text } = require('react-native');
  return {
    useCameraPermissions: () => [{ granted: true }, jest.fn()],
    CameraView: ({ onBarcodeScanned }: { onBarcodeScanned: (scan: { data: string }) => void }) =>
      React.createElement(Pressable, { testID: 'camera', onPress: () => onBarcodeScanned?.({ data: '45109880-5ced-457e-9982-35f4b5567635' }) },
        React.createElement(Text, null, 'Camera test surface')),
  };
});

  beforeEach(() => {
    jest.clearAllMocks();
    (api as jest.Mock).mockResolvedValue({
      qr_pass_id: 12, pass_code: passCode, status: 'active', stored_status: 'active',
      visitor_name: 'Approved Visitor', plate_number: 'ABC 1234', vehicle_type: 'Car',
      valid_from: null, valid_until: null, entry_allowed: true, entry_problem: null, inside: null,
    });
  });

  it('looks up a manually entered pass in Laravel', async () => {
    const view = await render(<VisitorPassVerifier token="user-session" />);
    await fireEvent.changeText(view.getByLabelText('Visitor QR pass code'), passCode);
    await fireEvent.press(view.getByText('Look up pass'));
    expect(api).toHaveBeenCalledWith(`/visitors/passes/lookup?code=${passCode}`, { token: 'user-session' });
    expect(view.getByText('Valid for entry')).toBeTruthy();
  });

  it('scans from the camera and looks up the same code only once', async () => {
    const view = await render(<VisitorPassVerifier token="user-session" />);
    await fireEvent.press(view.getByText('Scan QR code'));
    await fireEvent.press(view.getByTestId('camera'));
    expect(api).toHaveBeenCalledTimes(1);
    expect(api).toHaveBeenCalledWith(`/visitors/passes/lookup?code=${passCode}`, { token: 'user-session' });
    expect(view.getByText('Valid for entry')).toBeTruthy();
  });

test('valid manual code records an authorized visitor entry and follows the servo command once', async () => {
  const view=await render(<VisitorPassVerifier token="user-session"/>);
  await fireEvent.changeText(view.getByLabelText('Visitor QR pass code'),passCode);
  await fireEvent.press(view.getByText('Look up pass'));
  (api as jest.Mock).mockResolvedValueOnce({status:'granted',message:'Entry granted.',barrier_status:'pending',barrier_command_id:42});
  await fireEvent.press(view.getByText('Record Entry & Open Barrier'));
  expect(api).toHaveBeenLastCalledWith('/parking/entry',{token:'user-session',json:{qr_pass_code:passCode}});
  expect(mockGate.approved).toHaveBeenCalledWith({generation:1},expect.objectContaining({status:'granted',barrier_command_id:42}),'entry');
  expect(view.getByText('Record Entry & Open Barrier')).toBeDisabled();
});
test('a visitor already inside can record exit and the same bridge receives the exit command', async () => {
  (api as jest.Mock).mockResolvedValueOnce({qr_pass_id:12,pass_code:passCode,status:'active',entry_allowed:false,inside:{transaction_id:7,slot_code:'C-01'},visitor_name:'Visitor',plate_number:'TEST 123'});
  const view=await render(<VisitorPassVerifier token="user-session"/>);
  await fireEvent.changeText(view.getByLabelText('Visitor QR pass code'),passCode);
  await fireEvent.press(view.getByText('Look up pass'));
  expect(view.getByText('Record Entry & Open Barrier')).toBeDisabled();
  (api as jest.Mock).mockResolvedValueOnce({status:'completed',message:'Exit recorded.',barrier_status:'pending',barrier_command_id:43});
  await fireEvent.press(view.getByText('Record Exit & Open Barrier'));
  expect(api).toHaveBeenLastCalledWith('/parking/exit',{token:'user-session',json:{qr_pass_code:passCode}});
  expect(mockGate.approved).toHaveBeenCalledWith({generation:1},expect.objectContaining({status:'completed',barrier_command_id:43}),'exit');
});
test('an invalid visitor QR cannot request entry or exit', async () => {
  (api as jest.Mock).mockResolvedValueOnce({qr_pass_id:12,pass_code:passCode,status:'expired',entry_allowed:false,entry_problem:'Expired pass.',inside:null});
  const view=await render(<VisitorPassVerifier token="user-session"/>);
  await fireEvent.changeText(view.getByLabelText('Visitor QR pass code'),passCode);
  await fireEvent.press(view.getByText('Look up pass'));
  expect(view.getByText('Record Entry & Open Barrier')).toBeDisabled();
  expect(view.getByText('Record Exit & Open Barrier')).toBeDisabled();
});
