import React, { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import { api } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { isAdmin } from '../permissions';
import { Btn, Card, T } from './ui';
import { C } from '../theme';

type Report = { checked_at: string; truncated: boolean; note: string; summary: { tag_records: number; inventory_records: number; active_assignments: number; issue_groups: number }; issues: { code: string; message: string; tag_ids?: number[]; assignment_ids?: number[]; rfid_id?: number; vehicle_id?: number; assignment_id?: number; uids?: string[] }[] };

export default function RfidAuditPanel() {
  const { user, token } = useAuth();
  const scope = String(user?.id ?? '') + '|' + token;
  const current = useRef(scope); current.current = scope;
  const request = useRef<AbortController | null>(null);
  const [report, setReport] = useState<{ scope: string; data: Report } | null>(null);
  const [busy, setBusy] = useState(false), [error, setError] = useState('');
  useEffect(() => { setReport(null); setBusy(false); setError(''); return () => request.current?.abort(); }, [scope]);
  const run = async () => {
    if (busy || !token || !isAdmin(user?.role ?? null)) return;
    request.current?.abort(); const controller = new AbortController(); request.current = controller;
    setBusy(true); setError('');
    try {
      const result = await api<{ data: Report }>('/rfid/inventory/audit', { token, signal: controller.signal });
      if (!controller.signal.aborted && current.current === scope) setReport({ scope, data: result.data });
    } catch (e) {
      if (!controller.signal.aborted && current.current === scope) setError(e instanceof Error ? e.message : 'Could not check the records.');
    } finally { if (!controller.signal.aborted && current.current === scope) setBusy(false); }
  };
  if (!isAdmin(user?.role ?? null)) return null;
  const data = report?.scope === scope ? report.data : null;
  return <Card style={{ gap: 10 }}><T s={15} w="bold">RFID record check</T><T s={12}>Check complete UIDs and active assignments. Records and history are preserved.</T><Btn label={busy ? 'Checking records…' : 'Check RFID records'} disabled={busy} onPress={() => void run()} bg={C.blue50} color={C.royal}/>
    {!!error && <T s={12} c={C.red700}>{error}</T>}
    {data && <View style={{ gap: 8 }}><T s={12}>Checked {new Date(data.checked_at).toLocaleString('en-PH', {timeZone: 'Asia/Manila'})} · {data.summary.tag_records} tags · {data.summary.inventory_records} inventory stickers · {data.summary.active_assignments} active assignments</T><T s={13} w="bold">{data.summary.issue_groups ? `${data.summary.issue_groups} issue group(s) need administrator review.` : 'No consistency issues detected in this audit.'}</T>
      {data.issues.map((issue, index) => <View key={issue.code + index} style={{ gap: 3 }}><T s={12} c={C.amber800}>{issue.message}</T><T s={11}>{issue.tag_ids?.length ? 'Tags #' + issue.tag_ids.join(', #') : issue.rfid_id ? 'Tag #' + issue.rfid_id : ''}{issue.vehicle_id ? ' · Vehicle #' + issue.vehicle_id : ''}{issue.assignment_id ? ' · Assignment #' + issue.assignment_id : ''}{issue.assignment_ids?.length ? ' · Assignments #' + issue.assignment_ids.join(', #') : ''}</T>{issue.uids?.map(uid => <T key={uid} s={11}>{uid}</T>)}</View>)}
      {data.truncated && <T s={12}>Showing the first 100 issue groups.</T>}<T s={11} c={C.slate500}>{data.note}</T>
    </View>}
  </Card>;
}
