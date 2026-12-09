import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, AppState, Pressable, View } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import { ApiError } from '../api/client';
import { Btn, ErrorBox, Field, FileUpload, T, type PickedFile } from './ui';
import { C } from '../theme';
import { completeRegistration, documentsReady, REGISTRATION_DRAFT_KEY, sessionRequest, startRegistration,
  uploadRegistrationDocument, type DocumentKind, type RegistrationStatus, type Session } from '../services/schoolRegistration';

export const REGISTRATION_STEPS = ['Identity verification', 'Document upload', 'Review & submit'] as const;
const DOCUMENTS: Record<DocumentKind, string> = { license: 'Driver’s license', or: 'Official Receipt (OR)', cr: 'Certificate of Registration (CR)' };
const title = (key: string) => key.replace(/_/g, ' ').replace(/^./, char => char.toUpperCase());
function Details({ values }: { values: Record<string, string | number | null> }) {
  return <View style={{ padding: 14, gap: 9, backgroundColor: C.slate50, borderRadius: 12 }}>
    {Object.entries(values).filter(([, value]) => value !== null && value !== '').map(([key, value]) =>
      <View key={key}><T s={12} c={C.slate500}>{title(key)}</T><T s={14} c={C.navy}>{String(value)}</T></View>)}
  </View>;
}
function Consent({ label, value, change, disabled }: { label: string; value: boolean; change: (value: boolean) => void; disabled: boolean }) {
  return <Pressable accessibilityRole="checkbox" accessibilityLabel={label} accessibilityState={{ checked: value, disabled }}
    disabled={disabled} onPress={() => change(!value)} style={{ padding: 12, borderWidth: 1, borderColor: value ? C.royal : C.slate200, borderRadius: 12 }}>
    <T s={13} c={C.slate600}>{value ? '✓ ' : '○ '}{label}</T>
  </Pressable>;
}

export default function RegistrationForm({ onBackToLogin, onExit }: { onBackToLogin: () => void; onExit?: () => void }) {
  const [email, setEmail] = useState(''), [code, setCode] = useState(''), [step, setStep] = useState(0);
  const [session, setSession] = useState<Session | null>(null), [status, setStatus] = useState<RegistrationStatus | null>(null);
  const [password, setPassword] = useState(''), [confirmation, setConfirmation] = useState('');
  const [agree, setAgree] = useState(false), [confirmDocuments, setConfirmDocuments] = useState(false);
  const [busy, setBusy] = useState(false), [restoring, setRestoring] = useState(true), [restoreError, setRestoreError] = useState('');
  const [error, setError] = useState(''), [message, setMessage] = useState(''), [done, setDone] = useState(false), [expired, setExpired] = useState(false);
  const [files, setFiles] = useState<Partial<Record<DocumentKind, PickedFile>>>({});
  const [retry, setRetry] = useState<Partial<Record<DocumentKind, boolean>>>({}), [uploading, setUploading] = useState<DocumentKind | null>(null);
  const [resume, setResume] = useState(0), [now, setNow] = useState(Date.now());
  const alive = useRef(true), lock = useRef(false), generation = useRef(0);
  useEffect(() => { alive.current = true; return () => { alive.current = false; generation.current++; }; }, []);
  useEffect(() => { const timer = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(timer); }, []);
  const timedOut = expired || !!status && Date.parse(status.expires_at) <= now;
  const working = busy || restoring || timedOut;
  const ready = documentsReady(status) && !Object.values(retry).some(Boolean) && !working;

  useEffect(() => {
    let current = true;
    setRestoring(true); setRestoreError('');
    void (async () => {
      try {
        const raw = await SecureStore.getItemAsync(REGISTRATION_DRAFT_KEY);
        if (!raw || !current) return;
        const saved: Session = JSON.parse(raw);
        if (typeof saved.id !== 'string' || typeof saved.key !== 'string' || saved.key.length !== 64) {
          await SecureStore.deleteItemAsync(REGISTRATION_DRAFT_KEY); return;
        }
        const response = await sessionRequest<{ data: RegistrationStatus }>(saved);
        if (!current) return;
        if (response.data.completed) { await SecureStore.deleteItemAsync(REGISTRATION_DRAFT_KEY); return; }
        setSession(saved); setStatus(response.data); setEmail(response.data.email);
        setStep(response.data.email_verified ? documentsReady(response.data) ? 2 : 1 : 0);
        setMessage('Your saved registration was restored. Review it before submitting.');
      } catch (e) {
        if (current) {
          if (e instanceof ApiError && [404, 410].includes(e.status)) await SecureStore.deleteItemAsync(REGISTRATION_DRAFT_KEY).catch(() => {});
          else setRestoreError('Your saved draft could not be loaded. Retry before starting another registration.');
        }
      } finally { if (current) setRestoring(false); }
    })();
    return () => { current = false; };
  }, [resume]);

  useEffect(() => {
    if (!session || done || timedOut) return;
    let current = true, pending = false;
    const poll = async () => {
      if (pending || lock.current || AppState.currentState !== 'active') return;
      pending = true; const revision = generation.current;
      try {
        const response = await sessionRequest<{ data: RegistrationStatus }>(session);
        if (current && revision === generation.current) setStatus(response.data);
      } catch (e) {
        if (current && revision === generation.current && e instanceof ApiError && [404, 410].includes(e.status)) {
          setExpired(true); setError(e.message);
        }
      } finally { pending = false; }
    };
    const timer = setInterval(() => void poll(), 5000);
    const listener = AppState.addEventListener('change', value => { if (value === 'active') void poll(); });
    return () => { current = false; clearInterval(timer); listener.remove(); };
  }, [session, done, timedOut]);

  async function run(action: () => Promise<void>) {
    if (lock.current || restoring) return;
    lock.current = true; generation.current++; setBusy(true); setError('');
    try { await action(); }
    catch (e) { if (alive.current) {
      setError(e instanceof Error ? e.message : 'The request could not complete. Check your connection.');
      if (e instanceof ApiError && [404, 410].includes(e.status)) setExpired(true);
    } }
    finally { lock.current = false; if (alive.current) setBusy(false); }
  }
  const start = () => run(async () => {
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) throw new Error('Enter the email registered with your school or HR office.');
    const response = await startRegistration(email);
    if (!alive.current) return;
    const next = { id: response.session_id, key: response.owner_key };
    setSession(next); setStatus(response.data); setMessage(response.message);
    await SecureStore.setItemAsync(REGISTRATION_DRAFT_KEY, JSON.stringify(next));
  });
  const verify = () => run(async () => {
    if (!session) return;
    const response = await sessionRequest<{ data: RegistrationStatus; message: string }>(session, '/verify', { json: { code } });
    if (!alive.current) return;
    setStatus(response.data); setMessage(response.message); setCode('');
    if (response.data.email_verified && response.data.identity?.status === 'ready') setStep(1);
  });
  const resend = () => run(async () => {
    if (!session) return;
    const response = await sessionRequest<{ message: string }>(session, '/resend', { json: {} });
    if (alive.current) setMessage(response.message);
  });
  const upload = (kind: DocumentKind, file: PickedFile | null) => run(async () => {
    if (!session || !file) return;
    setFiles(previous => ({ ...previous, [kind]: file })); setUploading(kind); setRetry(previous => ({ ...previous, [kind]: true }));
    try {
      const response = await uploadRegistrationDocument(session, kind, file);
      if (alive.current) { setStatus(response.data); setRetry(previous => ({ ...previous, [kind]: false })); setMessage(`${DOCUMENTS[kind]} check finished.`); }
    } finally { if (alive.current) setUploading(null); }
  });
  const restart = () => run(async () => {
    if (session && !timedOut) await sessionRequest(session, '', { method: 'DELETE' });
    await SecureStore.deleteItemAsync(REGISTRATION_DRAFT_KEY);
    if (!alive.current) return;
    setSession(null); setStatus(null); setFiles({}); setRetry({}); setStep(0); setExpired(false);
    setPassword(''); setConfirmation(''); setAgree(false); setConfirmDocuments(false); setCode(''); setMessage('Enter your school-registered email to start again.');
  });
  const submit = () => run(async () => {
    if (!session || !ready || !agree || !confirmDocuments) return;
    const response = await completeRegistration(session, password, confirmation, agree, confirmDocuments);
    if (!alive.current) return;
    setPassword(''); setConfirmation(''); setDone(true);
    setMessage(response.registration?.rfid_message || 'Visit the PASS Admin office to claim your RFID sticker.');
    await SecureStore.deleteItemAsync(REGISTRATION_DRAFT_KEY).catch(() => {});
  });

  if (restoring) return <View style={{ padding: 20, gap: 10 }}><ActivityIndicator/><T s={13}>Restoring registration…</T></View>;
  if (restoreError) return <View style={{ gap: 12 }}><ErrorBox>{restoreError}</ErrorBox><Btn label="Retry saved registration" onPress={() => setResume(value => value + 1)}/><Btn label="Back to sign in" onPress={onBackToLogin}/></View>;
  if (done || status?.completed) return <View style={{ gap: 14 }}><T s={22} w="bold" c={C.navy}>Registration Successful</T><T s={13}>{message || 'Sign in to your PASS account.'}</T><Btn label="Back to sign in" onPress={onBackToLogin}/></View>;
  return <View style={{ gap: 16 }}>
    <View style={{ flexDirection: 'row', gap: 6 }}>{REGISTRATION_STEPS.map((label, index) => <View key={label} style={{ flex: 1, gap: 5 }}>
      <View style={{ height: 4, borderRadius: 4, backgroundColor: index <= step ? C.royal : C.slate200 }}/><T s={11} c={index === step ? C.navy : C.slate500}>{index + 1}. {label}</T>
    </View>)}</View>
    {!!message && <T s={13} c={C.slate600}>{message}</T>}
    {!!error && <ErrorBox>{error}</ErrorBox>}
    {timedOut ? <><T s={13}>Your registration session expired. Start again to verify your current school record.</T><Btn label="Start again" onPress={restart} disabled={busy}/></> : <>
      {step === 0 && <View style={{ gap: 12 }}>
        <T s={20} w="bold" c={C.navy}>Identity verification</T>
        <T s={13} c={C.slate600}>Use the email in your school or HR record. Your name and school details come directly from SIS after verification.</T>
        <Field label="School-registered email" accessibilityLabel="School-registered email" value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" editable={!working && !session}/>
        <Btn label={session ? 'Resend OTP' : 'Send OTP'} onPress={session ? resend : start} disabled={working} loading={busy}/>
        {session && <><Field label="Verification code" accessibilityLabel="Verification code" value={code} onChangeText={setCode} keyboardType="number-pad" maxLength={6} editable={!working}/>
          <Btn label="Next" onPress={verify} disabled={working || !/^\d{6}$/.test(code)}/></>}
      </View>}
      {step === 1 && <View style={{ gap: 16 }}>
        <T s={20} w="bold" c={C.navy}>Document upload</T>
        <T s={13} c={C.slate600}>Upload the license, OR and CR in any order. Each photo is checked automatically. Keep all corners visible without glare.</T>
        {(Object.keys(DOCUMENTS) as DocumentKind[]).map(kind => <View key={kind} style={{ gap: 7 }}>
          <FileUpload label={DOCUMENTS[kind]} imagesOnly disabled={working} file={files[kind] ?? null} onChange={file => void upload(kind, file)} onError={setError}/>
          <T s={12} c={C.slate600}>{uploading === kind ? 'Uploading and checking…' : kind === 'license'
            ? status?.license_processing ? 'License check running…' : status?.license?.message || 'No photo checked yet.'
            : status?.vehicle?.documents[kind]?.message || (status?.vehicle?.documents[kind] ? 'Photo read. Waiting for matching documents.' : 'No photo checked yet.')}</T>
          {retry[kind] && !busy && files[kind] && <Btn label={`Retry ${DOCUMENTS[kind]}`} onPress={() => void upload(kind, files[kind]!)}/>}
        </View>)}
        {status?.license?.reasons?.map(reason => <T key={reason} s={12} c={C.red600}>{reason}</T>)}
        {status?.vehicle?.problems?.map(problem => <T key={problem} s={12} c={C.red600}>{problem}</T>)}
        <T s={12} c={C.slate500}>JPG or PNG, up to 5 MB each. Extracted details are read-only. Retake unclear photos or contact the PASS office for assistance.</T>
        <Btn label="Next" disabled={!ready} onPress={() => setStep(2)}/>
      </View>}
      {step === 2 && <View style={{ gap: 14 }}>
        <T s={20} w="bold" c={C.navy}>Review & submit</T>
        <T s={14} w="semibold">School record</T><Details values={{ email, ...(status?.identity?.record ?? {}) }}/>
        <T s={14} w="semibold">Driver’s license</T><Details values={status?.license?.fields ?? {}}/>
        <T s={14} w="semibold">Vehicle registration</T><Details values={status?.vehicle?.summary ?? {}}/>
        <Btn label="Back to document upload" bg={C.blue50} color={C.royal} onPress={() => setStep(1)} disabled={working}/>
        <Field label="Choose password" accessibilityLabel="Choose password" secureTextEntry autoComplete="new-password" value={password} onChangeText={setPassword} editable={!working}/>
        <Field label="Confirm password" accessibilityLabel="Confirm password" secureTextEntry autoComplete="new-password" value={confirmation} onChangeText={setConfirmation} editable={!working}/>
        <Consent label="I confirm the uploaded license, OR and CR are genuine and current." value={confirmDocuments} change={setConfirmDocuments} disabled={working}/>
        <Consent label="I agree to the use of my information for PASS registration and parking access." value={agree} change={setAgree} disabled={working}/>
        <Btn label="Submit registration" onPress={submit} loading={busy} disabled={!ready || !agree || !confirmDocuments || password.length < 8 || password !== confirmation}/>
        <T s={12} c={C.slate500}>PASS rechecks your school record and documents before activation. Claim your RFID sticker at the PASS Admin office after registration.</T>
      </View>}
      {session && <Btn label="Change email / start again" bg={C.slate50} color={C.slate600} onPress={restart} disabled={working}/>}
    </>}
    <Btn label="Back to sign in" bg={C.blue50} color={C.royal} onPress={onBackToLogin} disabled={busy}/>
    {onExit && <Btn label="Exit" onPress={onExit} disabled={busy}/>}
  </View>;
}
