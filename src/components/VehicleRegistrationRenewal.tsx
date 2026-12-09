import React, { useRef, useState } from 'react';
import { api } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { toUploadFile } from '../api/upload';
import { useMountedRef } from '../hooks/useMountedRef';
import { Btn, Card, FileUpload, T, type PickedFile } from './ui';

export default function VehicleRegistrationRenewal({ id, plate, onSaved, onClose }: {
  id: string; plate: string; onSaved: () => void; onClose: () => void;
}) {
  const { token } = useAuth();
  const [or, setOr] = useState<PickedFile | null>(null), [cr, setCr] = useState<PickedFile | null>(null);
  const [busy, setBusy] = useState(false), [error, setError] = useState('');
  const lock = useRef(false), alive = useMountedRef();
  async function update() {
    if (lock.current || !token || (!or && !cr)) return;
    lock.current = true; setBusy(true); setError('');
    try {
      const form = new FormData(); form.append('vehicle_id', id);
      if (or) form.append('or_file', toUploadFile(or) as unknown as Blob, or.name);
      if (cr) form.append('cr_file', toUploadFile(cr) as unknown as Blob, cr.name);
      await api('/my/documents/vehicle', { token, form, timeoutMs: 120000 });
      if (alive.current) onSaved();
    } catch (e) { if (alive.current) setError(e instanceof Error ? e.message : 'The documents could not be updated.'); }
    finally { lock.current = false; if (alive.current) setBusy(false); }
  }
  return <Card style={{ gap: 12 }}>
    <T s={18} w="bold">Update OR/CR · {plate}</T>
    <T s={13}>After registration expires, upload the current OR, CR or both. PASS checks their printed details and validity automatically. No typed coverage dates or separate renewal request are needed.</T>
    <FileUpload label="Updated Official Receipt (OR)" imagesOnly file={or} onChange={setOr} onError={setError} disabled={busy}/>
    <FileUpload label="Updated Certificate of Registration (CR)" imagesOnly file={cr} onChange={setCr} onError={setError} disabled={busy}/>
    {!!error && <T s={13}>{error}</T>}
    <Btn label="Update documents" loading={busy} disabled={busy || (!or && !cr)} onPress={() => void update()}/>
    <Btn label="Cancel" disabled={busy} onPress={onClose}/>
  </Card>;
}
