import React from 'react';
import {fireEvent,render,screen,waitFor} from '@testing-library/react-native';
import StaffVehicleRecords from '../src/components/StaffVehicleRecords';
import {api} from '../src/api/client';
let mockRole='parking_staff';
const mockGate={state:{busy:false,pending:false,reviewing:false},begin:jest.fn(()=>({generation:1})),approved:jest.fn(),failed:jest.fn(),finish:jest.fn()};
jest.mock('../src/api/client',()=>({api:jest.fn()}));
jest.mock('../src/context/AuthContext',()=>({useAuth:()=>({token:'staff-token',user:{role:mockRole}})}));
jest.mock('../src/hooks/useGateNotice',()=>({useGateNotice:()=>mockGate}));
jest.mock('../src/components/GateNoticePanel',()=>()=>null);
jest.mock('../src/components/Select',()=>{const React=require('react'),{Pressable,Text}=require('react-native');return {Select:({label,onChange,options}:any)=>React.createElement(Pressable,{onPress:()=>onChange(options[0].value)},React.createElement(Text,null,label))};});
jest.mock('react-native-safe-area-context',()=>({useSafeAreaInsets:()=>({top:0,bottom:0,left:0,right:0})}));
beforeEach(()=>{
 jest.clearAllMocks();mockRole='parking_staff';
 (api as jest.Mock).mockImplementation(async(path:string)=>{
  if(path.startsWith('/staff/access-records/vehicles'))return {data:[{name:'Fixture Driver',vehicles:[{name:'Fixture Driver',vehicle:'Test motorcycle',plate:'TEST 123',parked:false,restriction:null,manual_target:'signed-selection'}]}],meta:{current_page:1,per_page:10,last_page:1,total:1}};
  if(path==='/staff/manual-passages')return {status:'prepared',message:'Check passage.',passage_id:'passage-1',expires_at:'2099-01-01T00:00:00Z'};
  if(path.endsWith('/confirm'))return {status:'granted',message:'Entry recorded.'};
  if(path.endsWith('/open-barrier'))return {status:'granted',barrier_status:'pending',barrier_command_id:123};
  return {};
 });
});
test('manual entry requires identity and observed passage before the one-time Open button',async()=>{
 await render(<StaffVehicleRecords/>);
 await fireEvent.press(await screen.findByText('Manual Entry'));
 expect(screen.getByText('Check access')).toBeDisabled();
 await fireEvent.press(screen.getByText('Manual access reason'));
 await fireEvent.press(screen.getByLabelText('I checked the authorized physical ID and matched the vehicle and plate.'));
 await fireEvent.press(screen.getByText('Check access'));
 expect(await screen.findByText('Confirm Entry')).toBeDisabled();
 expect(screen.queryByText('Open boom barrier')).toBeNull();
 await fireEvent.press(screen.getByLabelText('I observed this vehicle cross the entrance.'));
 await fireEvent.press(screen.getByText('Confirm Entry'));
 await fireEvent.press(await screen.findByText('Open boom barrier'));
 await waitFor(()=>expect(mockGate.approved).toHaveBeenCalledWith({generation:1},{status:'granted',barrier_status:'pending',barrier_command_id:123},'entry'));
 expect(screen.getByText('Open requested')).toBeDisabled();
 const request=(api as jest.Mock).mock.calls.find(([path])=>path.endsWith('/open-barrier'));
 expect(request[0]).toBe('/staff/manual-passages/passage-1/open-barrier');
 expect(request[1]).toEqual({token:'staff-token',json:{open_barrier:true}});
});
test('regular accounts cannot load or operate staff manual passages',async()=>{
 mockRole='student';await render(<StaffVehicleRecords/>);
 expect(screen.queryByText('Registered Vehicles')).toBeNull();expect(api).not.toHaveBeenCalled();
});
