import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Pressable, View } from 'react-native';
import { api } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useForegroundRefresh } from '../hooks/useForegroundRefresh';
import { useMountedRef } from '../hooks/useMountedRef';
import { useGateNotice } from '../hooks/useGateNotice';
import GateNoticePanel from './GateNoticePanel';
import { Btn, Card, Field, T } from './ui';
import { Select } from './Select';
import { listMeta, listPath, type ListMeta } from '../services/listPage';
import type { GateTicket } from '../services/barrier';
import { C } from '../theme';

type Vehicle = { name: string | null; vehicle: string; plate: string; parked: boolean; restriction: string | null; manual_target: string };
type Owner = { name: string | null; vehicles: Vehicle[] };
type Decision = { status: string; message: string; passage_id?: string; expires_at?: string };

export default function StaffVehicleRecords() {
  const { token, user } = useAuth();
  const allowed = user?.role === 'parking_staff' || user?.role === 'security';
  const [rows, setRows] = useState<Owner[]>([]), [meta, setMeta] = useState<ListMeta | null>(null);
  const [page, setPage] = useState(1), [search, setSearch] = useState(''), [query, setQuery] = useState('');
  const [error, setError] = useState(''), [loading, setLoading] = useState(false), [selected, setSelected] = useState<Vehicle | null>(null);
  const [choices, setChoices] = useState<Record<string, string>>({});
  const request = useRef<AbortController | null>(null), alive = useMountedRef();
  useEffect(() => { const timer = setTimeout(() => { setQuery(search.trim()); setPage(1); }, 300); return () => clearTimeout(timer); }, [search]);
  const load = useCallback(async () => {
    if (!token || !allowed) return;
    request.current?.abort(); const controller = new AbortController(); request.current = controller;
    setLoading(true);
    try {
      const result = await api<{data: Owner[]; meta: ListMeta}>(listPath('/staff/access-records/vehicles', page, {search: query, group:'owner',per_page:10}), {token,signal:controller.signal});
      if (!controller.signal.aborted && alive.current) { setRows(result.data); setMeta(listMeta(result.meta)); setError(''); }
    } catch (e) { if (!controller.signal.aborted && alive.current) setError(e instanceof Error ? e.message : 'Could not load vehicles.'); }
    finally { if (!controller.signal.aborted && alive.current) setLoading(false); }
  }, [token, allowed, page, query]);
  useEffect(() => { void load(); return () => request.current?.abort(); }, [load]);
  useForegroundRefresh(load, {enabled:allowed && !selected,intervalMs:15000});
  if (!allowed) return null;
  return <View style={{gap:12}}>
    <T s={18} w="bold" c={C.navy}>Registered Vehicles</T>
    <Field label="Search registered vehicles" value={search} onChangeText={setSearch} placeholder="Name or plate number"/>
    {!!error && <T s={13} c={C.red600}>{error}</T>}{loading && <T s={12}>Checking vehicle records…</T>}
    {!error && rows.map((owner,index) => {
      const key=owner.vehicles.map(v=>v.plate).join('|');
      const vehicle=owner.vehicles.find(v=>v.parked) ?? (owner.vehicles.length===1 ? owner.vehicles[0] : owner.vehicles.find(v=>v.plate===choices[key]));
      return <Card key={key || index} style={{gap:9}}>
        <T s={15} w="bold">{owner.name || 'Registered owner'}</T>
        {!vehicle && <Select label="Vehicle presented" value={choices[key] ?? ''} onChange={value=>setChoices(previous=>({...previous,[key]:value}))}
          options={owner.vehicles.map(v=>({label:`${v.plate} · ${v.vehicle}`,value:v.plate}))}/>}
        {vehicle && <><T s={14}>{vehicle.plate} · {vehicle.vehicle}</T><T s={13}>{vehicle.parked?'Inside':'Outside'} · {vehicle.restriction?'Restricted':'Eligible'}</T>
          {!!vehicle.restriction && <T s={12} c={C.red600}>{vehicle.restriction}</T>}
          <Btn label={vehicle.parked?'Manual Exit':'Manual Entry'} disabled={!vehicle.manual_target || !vehicle.parked && !!vehicle.restriction}
            onPress={()=>setSelected(vehicle)}/></>}
      </Card>;
    })}
    {!loading && !error && !rows.length && <T s={13}>No registered vehicles match this search.</T>}
    <View style={{flexDirection:'row',gap:10}}><Btn label="Previous" disabled={loading || page<=1} onPress={()=>setPage(value=>value-1)}/>
      <Btn label="Next" disabled={loading || !meta || page>=meta.last_page} onPress={()=>setPage(value=>value+1)}/></View>
    <Btn label="Refresh vehicles" onPress={()=>void load()} disabled={loading}/>
    {selected && <ManualPassage key={selected.plate} vehicle={selected} close={()=>setSelected(null)} changed={()=>void load()}/>}
  </View>;
}

function ManualPassage({vehicle,close,changed}:{vehicle:Vehicle;close:()=>void;changed:()=>void}) {
  const {token}=useAuth(), gate=useGateNotice(), alive=useMountedRef(), lock=useRef(false);
  const [reason,setReason]=useState(''),[justification,setJustification]=useState(''),[verified,setVerified]=useState(false),[observed,setObserved]=useState(false);
  const [passage,setPassage]=useState<Decision|null>(null),[result,setResult]=useState<Decision|null>(null),[requested,setRequested]=useState(false);
  const [busy,setBusy]=useState(false),[error,setError]=useState('');
  const enter=!vehicle.parked, blocked=busy || gate.state.busy || gate.state.pending || gate.state.reviewing;
  async function action(kind:'check'|'confirm'|'cancel'|'open') {
    if(lock.current || !token || (kind!=='cancel' && blocked))return;
    lock.current=true;setBusy(true);setError(''); let ticket:GateTicket|undefined;
    try {
      if(kind==='cancel') {
        if(passage && !result)await api(`/staff/manual-passages/${passage.passage_id}/cancel`,{token,method:'POST'});
        if(alive.current){changed();close();}return;
      }
      if(kind==='open') {
        if(!passage || requested || !result || !['granted','completed'].includes(result.status))return;
        ticket=gate.begin();
        const command=await api(`/staff/manual-passages/${passage.passage_id}/open-barrier`,{token,json:{open_barrier:true}});
        if(alive.current)setRequested(true);
        gate.approved(ticket,command,enter?'entry':'exit');return;
      }
      const decision=kind==='confirm'
        ? await api<Decision>(`/staff/manual-passages/${passage!.passage_id}/confirm`,{token,json:{passage_observed:observed}})
        : await api<Decision>('/staff/manual-passages',{token,json:{target:vehicle.manual_target,direction:enter?'in':'out',identity_verified:verified,reason,...(reason==='other'?{justification:justification.trim()}:{})}});
      if(alive.current){if(decision.status==='prepared')setPassage(decision);else{setResult(decision);changed();}}
    }catch(e){if(ticket)gate.failed(ticket,e);if(alive.current)setError(e instanceof Error?e.message:'The gate request could not be verified.');}
    finally{if(ticket)gate.finish(ticket);lock.current=false;if(alive.current)setBusy(false);}
  }
  const check=(label:string,value:boolean,change:(v:boolean)=>void)=><Pressable accessibilityRole="checkbox" accessibilityLabel={label}
    accessibilityState={{checked:value,disabled:busy}} disabled={busy} onPress={()=>change(!value)} style={{padding:12,borderWidth:1,borderColor:C.slate200,borderRadius:10}}><T s={13}>{value?'✓ ':'○ '}{label}</T></Pressable>;
  return <Card style={{gap:12}}><T s={18} w="bold">Manual {enter?'Entry':'Exit'} · {vehicle.plate}</T>
    {!passage && !result && <><Select label="Manual access reason" value={reason} onChange={setReason} options={[
      {label:'RFID scanner unavailable',value:'scanner_unavailable'},{label:'RFID scan failure',value:'scan_failure'},{label:'Other authorized reason',value:'other'}]}/>
      {reason==='other' && <Field label="Brief justification" value={justification} onChangeText={setJustification} maxLength={240} editable={!busy}/>}
      {check('I checked the authorized physical ID and matched the vehicle and plate.',verified,setVerified)}
      <Btn label="Check access" onPress={()=>void action('check')} disabled={blocked || !verified || !reason || reason==='other' && justification.trim().length<5}/></>}
    {passage && !result && <><T s={13}>{passage.message}</T>{check(`I observed this vehicle cross the ${enter?'entrance':'exit'}.`,observed,setObserved)}
      <Btn label={`Confirm ${enter?'Entry':'Exit'}`} onPress={()=>void action('confirm')} disabled={blocked || !observed}/></>}
    {result && <T s={13}>{result.message}</T>}
    {result && passage && ['granted','completed'].includes(result.status) && <Btn label={requested?'Open requested':'Open boom barrier'}
      onPress={()=>void action('open')} disabled={blocked || requested}/>}
    {!!error && <T s={13} c={C.red600}>{error}</T>}<GateNoticePanel/>
    <Btn label={result?'Close manual passage':'Cancel manual passage'} onPress={()=>void action('cancel')} disabled={busy}/>
  </Card>;
}
