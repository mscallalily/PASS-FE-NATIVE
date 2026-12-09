import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import RfidAuditPanel from '../src/components/RfidAuditPanel';
import { api } from '../src/api/client';

let mockRole = 'admin';
jest.mock('../src/context/AuthContext', () => ({useAuth: () => ({user:{id:1,role:mockRole}, token:'audit-token'})}));
jest.mock('../src/api/client', () => ({api: jest.fn()}));
jest.mock('react-native-safe-area-context', () => ({useSafeAreaInsets: () => ({top:0,bottom:0,left:0,right:0})}));
beforeEach(() => {mockRole='admin'; jest.clearAllMocks();});

test('the RFID audit is explicitly requested and does not send a mutation', async () => {
  (api as jest.Mock).mockResolvedValue({data:{checked_at:'2026-12-03T10:00:00+08:00',summary:{tag_records:9,inventory_records:5,active_assignments:5,issue_groups:0},issues:[],truncated:false,note:'No records were changed.'}});
  await render(<RfidAuditPanel/>);
  expect(api).not.toHaveBeenCalled();
  await fireEvent.press(screen.getByText('Check RFID records'));
  await screen.findByText('No consistency issues detected in this audit.');
  expect((api as jest.Mock).mock.calls[0][0]).toBe('/rfid/inventory/audit');
  expect((api as jest.Mock).mock.calls[0][1].method).toBeUndefined();
  expect((api as jest.Mock).mock.calls[0][1].json).toBeUndefined();
});

test('staff cannot launch the administrator RFID audit', async () => {
  mockRole='security';
  await render(<RfidAuditPanel/>);
  expect(screen.queryByText('Check RFID records')).toBeNull();
  await waitFor(() => expect(api).not.toHaveBeenCalled());
});
