import React, { useRef, useState } from 'react';
import { View } from 'react-native';
import { api } from '../api/client';
import { toUploadFile } from '../api/upload';
import { useAuth } from '../context/AuthContext';
import { useLicense, LICENSE_STATUS_LABEL } from '../context/LicenseContext';
import { useMountedRef } from '../hooks/useMountedRef';
import { Btn, Card, FileUpload, T, type PickedFile } from './ui';
import { C } from '../theme';
import { campusDateKey } from '../services/datetime';

export default function DocumentUpdates() {
  const { token, refreshUser } = useAuth();
  const { status, submission, refresh, loading, error: loadError } = useLicense();
  const [file, setFile] = useState<PickedFile | null>(null), [busy, setBusy] = useState(false);
  const [message, setMessage] = useState(''), [error, setError] = useState('');
  const lock = useRef(false), alive = useMountedRef();
  const expired = !!submission?.expiry_date && submission.expiry_date.slice(0, 10) < campusDateKey();
  const canUpdate = !loading && !loadError && status !== 'pending' && expired && submission?.can_resubmit === true;
  async function update() {
    if (lock.current || !token || !file || !canUpdate) return;
    lock.current = true; setBusy(true); setError(''); setMessage('');
    try {
      const form = new FormData(); form.append('license_file', toUploadFile(file) as unknown as Blob, file.name);
      const response = await api<{ message: string }>('/my/documents/license', { token, form, timeoutMs: 120000 });
      if (!alive.current) return;
      setMessage(response.message); setFile(null);
      await Promise.all([refresh(), refreshUser()]);
    } catch (e) { if (alive.current) setError(e instanceof Error ? e.message : 'The document could not be updated.'); }
    finally { lock.current = false; if (alive.current) setBusy(false); }
  }
  return <View style={{ gap: 14 }}>
    <T s={22} w="head" c={C.navy}>My documents</T>
    <Card style={{ gap: 9 }}><T s={15} w="bold">Driver’s license</T><T s={13}>Status: {expired && status === 'verified' ? 'Expired — update your license' : LICENSE_STATUS_LABEL[status]}</T>
      {submission && <><T s={13}>Number: {submission.license_number}</T><T s={13}>Expires: {submission.expiry_date}</T></>}
      <T s={13} c={C.slate600}>When your license expires, upload its current replacement. PASS reads and checks the details automatically; no separate renewal request is needed.</T>
      {!!loadError && <T s={13} c={C.red600}>{loadError}</T>}
      {loading && <T s={13}>Loading document status…</T>}
      {canUpdate && <><FileUpload label="Updated driver’s license" file={file} imagesOnly disabled={busy} onChange={setFile} onError={setError}/>
      <Btn label="Update license" disabled={!file || busy} loading={busy} onPress={() => void update()}/></>}
    </Card>
    <Card style={{ gap: 8 }}><T s={15} w="bold">Vehicle OR/CR</T><T s={13}>Open My Vehicles from your profile, select the vehicle and choose Update OR/CR after its registration expires.</T></Card>
    {!!message && <T s={13} c={C.green700}>{message}</T>}{!!error && <T s={13} c={C.red600}>{error}</T>}
    <Btn label="Refresh document status" onPress={() => void refresh().catch(e => setError(e.message))} disabled={busy}/>
  </View>;
}
