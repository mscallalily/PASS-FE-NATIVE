import DocumentAssistancePanel, { type AssistanceReport } from "./DocumentAssistancePanel";
import * as SecureStore from 'expo-secure-store';
import DateTimeField from './DateTimeField';
import { isCollegeDepartment } from '../services/registrationDepartments';
import RegistrationVehicleForm from './RegistrationVehicleForm';
import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, AppState, Image, Pressable, Share, View } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import QRCode from 'react-native-qrcode-svg';
import { api, ApiError } from '../api/client';
import { toUploadFile } from '../api/upload';
import { API_URL } from '../config';
import { C } from '../theme';
import { Btn, ErrorBox, Field, PickedFile, T } from './ui';
import { Select } from './Select';

export const REGISTRATION_STEPS = ['Institutional ID', 'Verify email', 'Driver’s license', 'Vehicle & OR/CR', 'Review & submit'] as const;
type Category = 'college' | 'employee' | 'shs';
type Draft = { email: string; registration_category: Category; first_name: string; middle_initial: string; middle_name: string; last_name: string; suffix: string; birth_date: string; user_code: string; department: string; contact_number: string; year_level: string; section: string };
type IdCheck = { status: 'passed' | 'retake' | 'unavailable' | 'pending_review'; message: string; fields: Record<string, string>; profile_fields: Record<string, string>; receipt: string | null };
const ID_LABELS: Record<string, string> = { first_name: 'First name', last_name: 'Surname', middle_initial: 'Middle initial', middle_name: 'Middle name (optional)', suffix: 'Suffix', user_code: 'Institutional ID number' };
type License = { status: 'passed' | 'blocked' | 'retake' | 'unavailable' | 'pending_review'; message: string; fields: Record<string, string | null>; reasons: string[] };
type Status = { document_assistance?: AssistanceReport; license_revision?: string; draft_fields?: Partial<Draft>; confirmed_license_fields?: Record<string,string>;  vehicle?: any; vehicle_types?: string[]; email_verified: boolean; completed: boolean; school_id_status?: 'matched' | 'pending_review'; expires_at: string; license_processing: boolean; license: License | null };
type Session = { id: string; key: string };
type Department = { department_id: number; department_code: string; department_name: string };
const INITIAL: Draft = { email: '', registration_category: 'college', first_name: '', middle_initial: '', middle_name: '', last_name: '', suffix: '', birth_date: '', user_code: '', department: '', contact_number: '', year_level: '', section: '' };
const LABELS: Record<string, string> = { full_name: 'Full printed name', license_number: 'License number', birth_date: 'Birth date', expiry_date: 'Expiration date' };

export default function RegistrationForm({ onBackToLogin, onExit }: { onBackToLogin: () => void; onExit?: () => void }) {
  const [draft, setDraft] = useState<Draft>(INITIAL), [step, setStep] = useState(0);
  const [licenseEdits, setLicenseEdits] = useState<Record<string, string>>({});
  const [session, setSession] = useState<Session | null>(null), [status, setStatus] = useState<Status | null>(null), [departments, setDepartments] = useState<Department[]>([]);
  const [code, setCode] = useState(''), [password, setPassword] = useState(''), [confirmation, setConfirmation] = useState(''), [agree, setAgree] = useState(false);
  const [busy, setBusy] = useState(false), [uploading, setUploading] = useState(false), [message, setMessage] = useState(''), [error, setError] = useState('');
  const [errors, setErrors] = useState<Record<string, string[]>>({}), [file, setFile] = useState<PickedFile | null>(null), [handoff, setHandoff] = useState<{ url: string; expires: string } | null>(null);
  const [pendingAccount, setPendingAccount] = useState(false);
  const [done, setDone] = useState(false), [expired, setExpired] = useState(false), [now, setNow] = useState(Date.now());
  const [idFile, setIdFile] = useState<PickedFile | null>(null), [idCheck, setIdCheck] = useState<IdCheck | null>(null), [readingId, setReadingId] = useState(false);
  const autoIdChecked = useRef<PickedFile | null>(null);
  const autoChecked = useRef<PickedFile | null>(null);
  const alive = useRef(true), generation = useRef(0), busyRef = useRef(false), selectedRef = useRef(false);
  useEffect(() => { alive.current = true; return () => { alive.current = false; generation.current++; }; }, []);
  useEffect(() => { let current = true; api<{ data: Department[] }>('/departments').then(r => { if (current) setDepartments(r.data); }).catch(() => { if (current) setError('Departments could not be loaded. Check the server connection, then restart registration.'); }); return () => { current = false; }; }, []);
  useEffect(() => { const timer = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(timer); }, []);
  useEffect(() => {
    if (!session || done || expired) return;
    let current = true, pending = false;
    const poll = async () => {
      if (pending || busyRef.current || selectedRef.current || AppState.currentState !== 'active') return;
      pending = true; const g = generation.current;
      try {
        const r = await api<{ data: Status }>(`/registration/sessions/${session.id}`, { headers: { 'X-Registration-Key': session.key } });
        if (current && g === generation.current) { setStatus(r.data); if (r.data.license?.status === 'pending_review') setHandoff(null); }
      } catch (e) { if (current && e instanceof ApiError && [404, 410].includes(e.status)) { setExpired(true); setError(e.message); } }
      finally { pending = false; }
    };
    const timer = setInterval(() => { void poll(); }, 3000); return () => { current = false; clearInterval(timer); };
  }, [session, done, expired]);
  const act = async (action: () => Promise<void>) => {
    if (busyRef.current) return; busyRef.current = true; generation.current++; setBusy(true); setError(''); setErrors({});
    try { await action(); } catch (e) { if (alive.current) { setError(e instanceof Error ? e.message : 'The action could not complete. Try again.'); if (e instanceof ApiError) { setErrors(e.errors); const fieldMessage = Object.values(e.errors).flat().filter(Boolean).join(' '); if (fieldMessage) setError(fieldMessage); if ([404, 410].includes(e.status)) setExpired(true); } } }
    finally { busyRef.current = false; if (alive.current) setBusy(false); }
  };
  const call = <T,>(suffix: string, options: Parameters<typeof api>[1] = {}) => {
    if (!session) return Promise.reject(new Error('Start registration first.')) as Promise<T>;
    return api<T>(`/registration/sessions/${session.id}${suffix}`, { ...options, headers: { ...options.headers, 'X-Registration-Key': session.key } });
  };
  const chooseId = (camera: boolean) => act(async () => {
    if (camera && !(await ImagePicker.requestCameraPermissionsAsync()).granted) throw new Error('Allow camera access to photograph your ID, or choose a photo from your library.');
    const options = { mediaTypes: ['images'] as ImagePicker.MediaType[], quality: 0.9, allowsEditing: false };
    const result = camera ? await ImagePicker.launchCameraAsync(options) : await ImagePicker.launchImageLibraryAsync(options);
    if (result.canceled || !result.assets[0]) return;
    const a = result.assets[0], type = a.mimeType || 'image/jpeg';
    if (!['image/jpeg', 'image/png'].includes(type) || (a.fileSize || 0) > 5 * 1024 * 1024) throw new Error('Choose a JPG or PNG ID photo of 5 MB or smaller.');
    setIdFile({ uri: a.uri, name: a.fileName || `institutional-id.${type === 'image/png' ? 'png' : 'jpg'}`, type, size: a.fileSize || 0 });
    setIdCheck(null); setDraft(d => ({ ...INITIAL, email: d.email, registration_category: d.registration_category, department: d.registration_category === 'shs' ? 'Senior High School' : '', contact_number: d.contact_number }));
  });
  const readId = () => act(async () => {
    if (!idFile) throw new Error('Upload your institutional ID first.');
    const form = new FormData(); form.append('registration_category', draft.registration_category); form.append('school_id_file', toUploadFile(idFile) as unknown as Blob, idFile.name); setReadingId(true);
    try {
      const r = await api<{ data: IdCheck }>('/registration/institutional-id', { form, timeoutMs: 110000 });
      setIdCheck(r.data); setMessage(r.data.message);
      if (r.data.receipt) setDraft(d => ({ ...d, ...r.data.fields, ...r.data.profile_fields }));
    } finally { setReadingId(false); }
  });
  useEffect(() => {
    if (idFile && !busy && autoIdChecked.current !== idFile) { autoIdChecked.current = idFile; void readId(); }
    // Read each new ID photo once. Explicit retry is available after a network error.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [idFile, busy]);
  const start = () => act(async () => {
    if (!/^[^@\s]+@dyci\.edu\.ph$/i.test(draft.email.trim())) throw new Error('Use your institutional email ending exactly in @dyci.edu.ph.');
    if (!idFile || !idCheck?.receipt) throw new Error('Upload and read a clear institutional ID first.');
    const form = new FormData();
    for (const key of Object.keys(ID_LABELS)) form.append('identity[' + key + ']', String(draft[key as keyof Draft] ?? '').trim());
    for (const key of ['email', 'registration_category', 'department', 'contact_number'] as const) form.append(key, draft[key]);
    if (draft.registration_category === 'shs') { form.append('year_level', draft.year_level); form.append('section', draft.section); }
    form.append('school_id_file', toUploadFile(idFile) as unknown as Blob, idFile.name); form.append('id_check_receipt', idCheck.receipt);
    const r = await api<{ session_id: string; owner_key: string; data: Status; message: string }>('/registration/sessions', { form });
    if (!alive.current) return;
    setSession({ id: r.session_id, key: r.owner_key }); setStatus(r.data); setStep(1); setMessage(r.message); setIdFile(null);
  });
  const verify = () => act(async () => { const r = await call<{ data: Status; message: string }>('/verify', { json: { code } }); setStatus(r.data); setCode(''); setStep(2); setMessage(r.message); });
  const choose = (camera: boolean) => act(async () => {
    if (camera && !(await ImagePicker.requestCameraPermissionsAsync()).granted) throw new Error('Allow camera access to photograph your license, or choose a photo from your library.');
    const options = { mediaTypes: ['images'] as ImagePicker.MediaType[], quality: 0.9, allowsEditing: false };
    const result = camera ? await ImagePicker.launchCameraAsync(options) : await ImagePicker.launchImageLibraryAsync(options);
    if (result.canceled || !result.assets[0]) return;
    const a = result.assets[0], type = a.mimeType || 'image/jpeg';
    if (!['image/jpeg', 'image/png'].includes(type) || (a.fileSize || 0) > 5 * 1024 * 1024) throw new Error('Choose a JPG or PNG photo of 5 MB or smaller.');
    setLicenseEdits({}); setFile({ uri: a.uri, name: a.fileName || `license.${type === 'image/png' ? 'png' : 'jpg'}`, type, size: a.fileSize || 0 }); selectedRef.current = true;
    setStatus(s => s ? { ...s, license: null } : s); setMessage('Photo selected. Check this photo to read and validate it.');
  });
  const checkPhoto = () => act(async () => {
    if (!file) throw new Error('Take or choose a photo first.');
    const form = new FormData(); form.append('license_file', toUploadFile(file) as unknown as Blob, file.name); setUploading(true); setHandoff(null);
    try { const r = await call<{ data: Status }>('/license', { form, timeoutMs: 110000 }); setStatus(r.data); setMessage(r.data.license?.message || 'License check finished.'); setFile(null); selectedRef.current = false; }
    finally { setUploading(false); }
  });
  useEffect(() => {
    if (file && !busy && autoChecked.current !== file) {
      autoChecked.current = file;
      void checkPhoto();
    }
    // Check each newly captured/selected photo once; retries remain an explicit action.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [file, busy]);
  const createLink = () => act(async () => {
    const r = await call<{ capture_key: string; capture_path: string; expires_at: string }>('/handoff', { json: {} });
    const url = `${API_URL}${r.capture_path}#${new URLSearchParams({ id: session!.id, key: r.capture_key }).toString()}`;
    setStatus(s => s ? { ...s, license: null, license_processing: false } : s);
    setHandoff({ url, expires: r.expires_at }); setMessage('Scan this QR on your other device. Keep this registration open.');
  });
  const restart = () => act(async () => {
    if (session && !expired) await call('', { method: 'DELETE' });
    void SecureStore.deleteItemAsync('pass-registration-draft-v2').catch(() => {}); setLicenseEdits({}); setSession(null); setStatus(null); setIdFile(null); setIdCheck(null); setDraft(d => ({ ...INITIAL, email: d.email })); setStep(0); setHandoff(null); setExpired(false); setFile(null); selectedRef.current = false; setPassword(''); setConfirmation(''); setAgree(false); setCode(''); setMessage('Upload your institutional ID again, then verify your email and license.');
  });
  const submit = () => act(async () => {
    if (!session || !status?.vehicle || status?.license?.status !== 'pending_review' || file) throw new Error('Check the current license photo first.');
    const result = await api<{ user: { accountStatus: string } }>('/register', { headers: { 'X-Registration-Key': session.key }, json: { session_id: session.id, password, password_confirmation: confirmation, agree, workflow_version: 'unified-v1', license_revision: status?.license_revision, license_fields: licenseFields } });
    setPendingAccount(result.user.accountStatus === 'pending');
    setPassword(''); setConfirmation(''); setHandoff(null); setFile(null); setDone(true);
  });

  const [restoringDraft,setRestoringDraft]=useState(true),[restoreError,setRestoreError]=useState(''),[resumeAttempt,setResumeAttempt]=useState(0);
  useEffect(() => {
    let current = true;
    const restore = async () => {
      setRestoringDraft(true);setRestoreError('');
      try {
        const raw = await SecureStore.getItemAsync('pass-registration-draft-v2'); if (!raw || !current) return;
        const saved = JSON.parse(raw);
        if (typeof saved.id !== 'string' || typeof saved.key !== 'string' || saved.key.length !== 64) return;
        const result = await api<{data: Status}>(`/registration/sessions/${saved.id}`, {headers: {'X-Registration-Key': saved.key}});
        if (!current) return;
        if (result.data.completed) { void SecureStore.deleteItemAsync('pass-registration-draft-v2').catch(() => {}); return; }
        setSession(saved); setStatus(result.data); setDraft(p => ({...p, ...result.data.draft_fields}));
        setLicenseEdits(result.data.confirmed_license_fields ?? {});
        setStep(result.data.vehicle ? 4 : result.data.confirmed_license_fields ? 3 : result.data.email_verified ? 2 : 1);
        setMessage('Your saved registration was restored. Review the details before submitting.');
      } catch (e) { if(current) { if(e instanceof ApiError && [404,410].includes(e.status)) { void SecureStore.deleteItemAsync('pass-registration-draft-v2').catch(() => {}); } else setRestoreError('Your saved draft could not be loaded. Retry before starting again.'); } }
      finally {if(current)setRestoringDraft(false);}
    };
    void restore(); return () => {current=false;};
  }, [resumeAttempt]);
  useEffect(() => { if (session && !done && !expired) { try { void SecureStore.setItemAsync('pass-registration-draft-v2', JSON.stringify(session)).catch(() => {}); } catch {} } }, [session, done, expired]);
  useEffect(() => { if (done || expired) { try { void SecureStore.deleteItemAsync('pass-registration-draft-v2').catch(() => {}); } catch {} } }, [done, expired]);
  useEffect(() => { if (status?.license_revision) setLicenseEdits(status.confirmed_license_fields ?? {}); }, [status?.license_revision]);
  const saveLicenseDetails = () => act(async () => {
    const result = await call<{data: Status}>('/license-details', {json: {...licenseFields, license_revision: status?.license_revision}});
    setStatus(result.data); setStep(3); setMessage('License details saved. Add your vehicle and current OR/CR.');
  });
  const field = (key: keyof Draft, label: string, placeholder = '', keyboardType: React.ComponentProps<typeof Field>['keyboardType'] = 'default') => <Field key={key} label={label} accessibilityLabel={label} placeholder={placeholder} value={draft[key]} onChangeText={value => setDraft(d => ({ ...d, [key]: value }))} error={(errors['identity.' + key] ?? errors[key])?.[0]} keyboardType={keyboardType} autoCapitalize={key === 'email' ? 'none' : 'words'} autoCorrect={false} editable={!busy} />;
  const licenseFields: Record<string, string> = Object.fromEntries(Object.keys(LABELS).map(key => [key, licenseEdits[key] ?? status?.license?.fields[key] ?? '']));
  const working = busy || !!status?.license_processing, license = status?.license, canContinue = license?.status === 'pending_review' && !file && !working && !expired && Object.values(licenseFields).every(value => value.trim());
  const details = () => <View style={{ gap: 12, padding: 16, backgroundColor: C.slate50, borderRadius: 12 }}><T s={13} c={C.slate600}>OCR suggestions are editable. Admin will compare these details with your license photo.</T>{Object.entries(LABELS).map(([key, label]) => key.endsWith('date') ? <DateTimeField key={key} label={label} value={licenseFields[key]} disabled={working} onChange={value => setLicenseEdits(previous => ({ ...previous, [key]: value }))}/> : <Field key={key} label={label} accessibilityLabel={label} value={licenseFields[key]} editable={!working} onChangeText={value => setLicenseEdits(previous => ({ ...previous, [key]: value }))} error={errors['license_fields.' + key]?.[0]}/>)}</View>;

  if(restoringDraft)return <T s={14}>Checking saved registration…</T>;
  if(restoreError)return <View style={{gap:14}}><ErrorBox>{restoreError}</ErrorBox><Btn label="Retry saved registration" onPress={()=>setResumeAttempt(v=>v+1)}/><Btn label="Start a new draft" onPress={()=>{try{void SecureStore.deleteItemAsync('pass-registration-draft-v2').catch(() => {});}catch{}setRestoreError('');}} bg={C.blue50} color={C.royal}/></View>;
  if (done || status?.completed) return <View style={{ gap: 18 }}><T s={22} w="head" c={C.navy}>{pendingAccount || status?.school_id_status === 'pending_review' || license?.status === 'pending_review' ? 'Registration pending review' : 'Your PASS account is ready'}</T><T s={14} c={C.slate600}>{pendingAccount || status?.school_id_status === 'pending_review' || license?.status === 'pending_review' ? 'Your complete application receives one review. Sign in to follow its status; parking access starts after approval and RFID issuance.' : 'Your application is saved. Sign in to track its review and any requested corrections.'}</T><Btn label="Go to sign in" onPress={onBackToLogin} /></View>;
  return <View style={{ gap: 16 }}>
    <View style={{ flexDirection: 'row', gap: 6 }}>{REGISTRATION_STEPS.map((label, i) => <View key={label} style={{ flex: 1 }}><View style={{ height: 5, borderRadius: 4, marginBottom: 6, backgroundColor: i <= step ? C.royal : C.slate200 }} /><T s={10} w={i === step ? 'bold' : 'regular'} c={i === step ? C.royal : C.slate500}>{i + 1}. {label}</T></View>)}</View>
    {!!error && <ErrorBox>{error}</ErrorBox>}
    {!!message && <View accessibilityLiveRegion="polite" style={{ padding: 12, borderRadius: 12, backgroundColor: C.blue50 }}><T s={13} c={C.navy}>{message}</T></View>}
    {expired ? <Btn label="Start a new registration" onPress={restart} disabled={busy} /> : <>
    {step === 0 && <View style={{ gap: 14 }} pointerEvents={busy ? 'none' : 'auto'}>
      <T s={13} c={C.slate600}>Upload your institutional ID to fill your name and ID number automatically. Review and correct the suggestions before continuing. Admin verifies the original documents.</T>
      {field('email', 'Institutional email', 'yourname@dyci.edu.ph', 'email-address')}
      <Select label="Profile type" value={draft.registration_category} options={[{ value: 'college', label: 'College student' }, { value: 'employee', label: 'Employee' }, { value: 'shs', label: 'SHS student' }]} onChange={value => { setIdFile(null); setIdCheck(null); setDraft(d => ({ ...INITIAL, email: d.email, contact_number: d.contact_number, registration_category: value as Category, department: value === 'shs' ? 'Senior High School' : '' })); setMessage('Upload the ID for this profile type.'); }} />
      <T s={11} c={C.slate500}>Choose the type of ID you will upload. Your DYCI inbox is verified separately.</T>
      <View style={{ flexDirection: 'row', gap: 10 }}><Btn label="Take ID photo" onPress={() => chooseId(true)} disabled={busy} style={{ flex: 1 }} /><Btn label="Upload institutional ID" onPress={() => chooseId(false)} disabled={busy} bg={C.blue50} color={C.royal} style={{ flex: 1 }} /></View>
      <T s={11} c={C.slate500}>JPG/PNG front · up to 5 MB. Frame the full card upright, close to its edges, without glare.</T>
      {idFile && <Image source={{ uri: idFile.uri }} style={{ width: '100%', height: 230, borderRadius: 12 }} resizeMode="contain" accessibilityLabel="Selected institutional ID" />}
      {readingId && <View accessibilityLiveRegion="polite" style={{ gap: 8, flexDirection: 'row', alignItems: 'center' }}><ActivityIndicator color={C.royal} /><T s={13} c={C.royal} style={{ flex: 1 }}>Uploading and reading your ID… Keep this screen open.</T></View>}
      {idFile && !busy && <Btn label="Read ID again" onPress={readId} bg={C.blue50} color={C.royal} />}
      {idCheck && <View accessibilityLiveRegion="polite" style={{ gap: 10, padding: 16, borderWidth: 1, borderColor: idCheck.status === 'passed' ? C.green200 : C.slate200, borderRadius: 12 }}><T s={16} w="bold" c={C.navy}>{idCheck.status === 'passed' ? 'ID details filled automatically' : idCheck.status === 'unavailable' ? 'ID reader unavailable' : 'Review and correct your ID details'}</T><T s={13} c={C.slate600}>{idCheck.message}</T>{idCheck.status === 'passed' && Object.entries(ID_LABELS).map(([key, label]) => <View key={key}><T s={12} c={C.slate500}>{label}</T><T s={15} w="semibold" c={C.navy}>{idCheck.fields[key] || 'Not printed'}</T></View>)}</View>}
      {idCheck?.receipt && <View style={{ gap: 14 }}>
        <T s={13} c={C.slate600}>Check and correct every field against your ID. Admin reviews the original photo before account approval.</T>{Object.entries(ID_LABELS).map(([key, label]) => field(key as keyof Draft, label))}
        {draft.registration_category === 'college' ? <Select label="College department" value={draft.department} options={departments.filter(isCollegeDepartment).map(d => ({ value: d.department_name, label: d.department_name }))} onChange={value => setDraft(d => ({ ...d, department: value }))} error={errors.department?.[0]}/> : draft.registration_category === 'employee' ? field('department', 'Department or office') : <T s={13}>Senior High School</T>}
        {draft.registration_category === 'shs' && <><Select label="Grade" value={draft.year_level} options={[{ value: '11', label: 'Grade 11' }, { value: '12', label: 'Grade 12' }]} onChange={value => setDraft(d => ({ ...d, year_level: value }))}/>{field('section', 'Section')}</>}
        {field('contact_number', 'Your contact number', '', 'phone-pad')}
        <T s={11} c={C.slate500}>Use your own number. Emergency contacts on an ID are not used as your number.</T>
      </View>}
      <Btn label="Send verification code" onPress={start} loading={busy} disabled={!idCheck?.receipt || !/^[^@\s]+@dyci\.edu\.ph$/i.test(draft.email.trim())} />
    </View>}
    {step === 1 && <View style={{ gap: 14 }}><T s={18} w="bold" c={C.navy}>Verify your institutional email</T><T s={13} c={C.slate600}>Enter the 6-digit code sent to {draft.email}. It expires after 10 minutes.</T><Field accessibilityLabel="Verification code" label="Verification code" value={code} onChangeText={v => setCode(v.replace(/\D/g, '').slice(0, 6))} keyboardType="number-pad" autoComplete="one-time-code" error={errors.code?.[0]} maxLength={6} editable={!busy} /><Btn label="Verify email" onPress={verify} loading={busy} disabled={code.length !== 6} /><Btn label="Send / resend code" bg={C.blue50} color={C.royal} disabled={busy} onPress={() => act(async () => { const r = await call<{ message: string }>('/code', { json: {} }); setMessage(r.message); })} /></View>}
    {step === 2 && <View style={{ gap: 14 }}><T s={18} w="bold" c={C.navy}>Driver’s license front</T><T s={13} c={C.slate600}>Keep all four corners visible. Hold the camera parallel to the card, in good light and without glare. The extracted details can be corrected before submission.</T>
      <View style={{ flexDirection: 'row', gap: 10 }}><Btn label="Take photo" onPress={() => choose(true)} disabled={working} style={{ flex: 1 }} /><Btn label="Choose photo" onPress={() => choose(false)} disabled={working} bg={C.blue50} color={C.royal} style={{ flex: 1 }} /></View>
      {file && <><Image source={{ uri: file.uri }} style={{ width: '100%', height: 210, borderRadius: 12 }} resizeMode="contain" accessibilityLabel="Selected license photo" /><Btn label="Check this photo" onPress={checkPhoto} disabled={working} /></>}
      {working && <View accessibilityLiveRegion="polite" style={{ gap: 8, flexDirection: 'row', alignItems: 'center' }}><ActivityIndicator color={C.royal} /><T s={13} c={C.royal} style={{ flex: 1 }}>{uploading ? 'Uploading and checking your license… This can take up to 90 seconds.' : 'Please wait for the current check…'}</T></View>}
      <Btn label="Continue on another device" bg={C.blue50} color={C.royal} disabled={working || !!file} onPress={createLink} />
      {handoff && <View style={{ gap: 12, padding: 16, backgroundColor: C.slate50, borderRadius: 12 }}><T s={13} c={C.slate600}>Scan using the camera on your other device. The photo will return to this registration.</T><View style={{ alignSelf: 'center', padding: 8, backgroundColor: C.white }}><QRCode value={handoff.url} size={190} /></View><T s={12} c={C.slate500}>{Date.parse(handoff.expires) > now ? `Expires in ${Math.ceil((Date.parse(handoff.expires) - now) / 60000)} minute(s).` : 'The link expired. Generate a new one.'}</T>{/https?:\/\/(localhost|127\.0\.0\.1|10\.0\.2\.2)(:|\/)/i.test(API_URL) && <T s={12} c={C.red500}>This server address works only on this device. Use your laptop’s Wi-Fi IP in EXPO_PUBLIC_API_URL for a phone link.</T>}<Btn label="Share temporary link" onPress={() => act(async () => { await Share.share({ message: handoff.url }); })} disabled={busy} /><Btn label="Cancel phone link" bg={C.blue50} color={C.royal} disabled={busy} onPress={() => act(async () => { await call('/handoff', { method: 'DELETE' }); setHandoff(null); })} /></View>}
      {license && <View accessibilityLiveRegion="polite" style={{ gap: 10, borderWidth: 1, borderColor: license.status === 'passed' ? C.green200 : C.slate200, borderRadius: 12, padding: 14 }}><T s={16} w="bold" c={C.navy}>{license.status === 'passed' ? 'License checks passed' : license.status === 'blocked' ? 'Registration blocked' : license.status === 'unavailable' ? 'Reader unavailable' : license.status === 'pending_review' ? 'License awaiting Admin review' : 'Retake your photo'}</T><T s={13} c={C.slate600}>{license.message}</T>{license.reasons.map(r => <T s={12} c={C.slate600} key={r}>{r}</T>)}{details()}</View>}
      <T s={11} c={C.slate500}>JPG or PNG · up to 5 MB. Correct any unreadable or misread fields before submitting. Admin verifies the original documents before approval.</T>
      <Btn label="Continue to vehicle & OR/CR" disabled={!canContinue} onPress={saveLicenseDetails} />
    </View>}
    {step === 3 && session && <RegistrationVehicleForm session={session} initial={status?.vehicle ?? undefined} types={status?.vehicle_types} onKeepSaved={status?.vehicle ? () => setStep(4) : undefined} onBack={() => setStep(2)} onSaved={data => { setStatus(data); setStep(4); }} />}
    {step === 4 && <View style={{ gap: 14 }}><T s={18} w="bold" c={C.navy}>Review your submitted details</T><View style={{ gap: 10, padding: 16, backgroundColor: C.slate50, borderRadius: 12 }}>{Object.entries(ID_LABELS).map(([key, label]) => <View key={key}><T s={12} c={C.slate500}>{label} · from institutional ID</T><T s={15} c={C.navy}>{draft[key as keyof Draft] || 'Not provided'}</T></View>)}</View><T s={13} c={C.slate600}>{draft.email} · verified</T><T s={13}>Vehicle: {status?.vehicle?.plate_number} · Registration valid until {status?.vehicle?.registration_valid_until}</T><Btn label="Edit vehicle and OR/CR" onPress={() => setStep(3)} bg={C.blue50} color={C.royal}/>{details()}<DocumentAssistancePanel report={status?.document_assistance} claims={{identity: draft, license: licenseFields}}/><T s={11} c={C.slate500}>Review your corrected details. Admin must verify the uploaded documents before approval.</T><Field accessibilityLabel="Choose password" label="Choose password" secureTextEntry value={password} onChangeText={setPassword} autoComplete="new-password" editable={!busy} /><Field accessibilityLabel="Confirm password" label="Confirm password" secureTextEntry value={confirmation} onChangeText={setConfirmation} autoComplete="new-password" editable={!busy} /><Pressable accessibilityRole="checkbox" accessibilityState={{ checked: agree }} disabled={busy} onPress={() => setAgree(v => !v)} style={{ padding: 12, borderWidth: 1, borderColor: agree ? C.royal : C.slate200, borderRadius: 12 }}><T s={13} c={C.slate600}>{agree ? '✓ ' : '○ '}I confirm these are my details and license, and agree to their use for PASS registration and parking access checks.</T></Pressable><Btn label="Submit registration" onPress={submit} loading={busy} disabled={!canContinue || !agree || password.length < 8 || password !== confirmation} /><Btn label="Retake license photo" onPress={() => setStep(2)} bg={C.blue50} color={C.royal} disabled={busy} /></View>}
    {session && <Btn label="Change ID / restart verification" bg={C.slate50} color={C.slate600} onPress={restart} disabled={busy || !!status?.license_processing} />}
    </>}
    <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}><Pressable onPress={onBackToLogin} disabled={busy}><T s={13} c={C.royal}>Back to sign in</T></Pressable>{onExit && <Pressable onPress={onExit} disabled={busy}><T s={13} c={C.slate500}>Exit</T></Pressable>}</View>
  </View>;
}
