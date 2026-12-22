'use client';
import { useState } from 'react';
import { rpc } from '@/lib/api';
import { useApp, useT } from '@/lib/app';
import { REASONS, type Card } from '@/lib/types';
import { Sheet } from '@/components/ui';

export function ReportSheet({ who, onClose, onDone }: { who: Card; onClose: () => void; onDone: () => void }) {
  const t = useT(), { toast, fail } = useApp();
  const [reason, setReason] = useState(''), [note, setNote] = useState(''), [busy, setBusy] = useState(false);
  const run = async (f: () => Promise<unknown>, ok: string) => {
    setBusy(true);
    try { await f(); toast(t(ok)); onClose(); onDone(); } catch (e) { fail(e); setBusy(false); }
  };
  return <Sheet label={`${t('report_t')} · ${who.name}`} onClose={onClose}><p className="muted" style={{ fontSize: 14 }}>{t('report_d')}</p>
    <button className="btn b-soft full" style={{ margin: '10px 0 4px' }} disabled={busy} onClick={() => run(() => rpc('block_user', { target: who.id }), 'block_ok')}>{t('block_only')}</button>
    <div role="radiogroup" aria-label={t('report')}>{REASONS.map((r) => <button key={r} role="radio" aria-checked={reason === r} className={'opt' + (reason === r ? ' on' : '')} onClick={() => setReason(r)}><span className="dot" />{t('r_' + r)}</button>)}</div>
    {reason && <textarea className="rtext" style={{ marginTop: 10 }} maxLength={1000} placeholder={t('note_ph')} aria-label={t('note_ph')} value={note} onChange={(e) => setNote(e.target.value)} />}
    <button className="btn b-dan full" style={{ marginTop: 14 }} disabled={!reason || busy} onClick={() => run(() => rpc('report_user', { target: who.id, reason, note }), 'report_ok')}>{t('report_go')}</button></Sheet>;
}
