'use client';
import { useState } from 'react';
import { deleteAccount, removePhotos, rpc, sb, uploadPhoto } from '@/lib/api';
import { LANGS, go, useApp, useErrorText, usePrefs, useProfile, useT } from '@/lib/app';
import { PURPOSES, SCHOOLS, STYLES, TAGS, type Profile } from '@/lib/types';
import { Bup } from '@/components/Bup';
import { Icon } from '@/components/Icon';
import { Avatar, Chips, Header, LangPick, Photo, Row, Sheet, Switch, useWhere } from '@/components/ui';
import { PassSheet } from '@/components/Password';
import { SeekPick } from './Start';

export function ProfileScreen() {
  const t = useT(), me = useProfile(), { me: acc, refresh, fail } = useApp(), { dark, setDark } = usePrefs(), where = useWhere();
  const [del, setDel] = useState(false), [pass, setPass] = useState(false), [busy, setBusy] = useState(false);
  const todo = [!me.photos.length && 'photos', !me.tags.length && 'interests', !me.a1 && !me.a2 && 'prompts', !me.style && 'style'].filter(Boolean) as string[];
  const save = (p: Partial<Profile>) => rpc('save_profile', { p }).then(refresh, fail);
  return <><Header title={t('tab_hoso')}><button className="ib" onClick={() => go('edit')} aria-label={t('edit')}><Icon n="edit" /></button></Header>
    <div className="pad">{todo.length > 0 && <button className="card filled" onClick={() => go('edit')}><span><b>{t('filled', { n: 100 - todo.length * 20 })}</b><small>{t('fill_next', { what: todo.map((x) => t(x)).join(', ') })}</small></span><span className="prog"><i style={{ width: 100 - todo.length * 20 + '%' }} /></span></button>}
      <div className="card" style={{ padding: 16, display: 'flex', gap: 14, alignItems: 'center' }}><Avatar c={me} s={76} /><div style={{ flex: 1 }}><b style={{ fontSize: 19 }}>{me.name}, {me.age}</b><p className="muted" style={{ fontSize: 14 }}>{where(me)}</p>
      <button className="btn b-soft b-sm" style={{ marginTop: 8 }} onClick={() => go('edit')}>{t('edit')}</button></div></div>
      {acc.admin && <div className="grp"><Row icon="star" title="Trang quản trị" sub="Đọc góp ý và xử lý báo cáo" onClick={() => go('admin')} /></div>}
      <p className="grp-t">{t('fb_about')}</p><div className="grp"><Row icon="edit" color="var(--pri)" title={t('fb')} sub={t('fb_d')} onClick={() => go('feedback')} right={acc.replies ? <span className="badge bd-plum" style={{ paddingLeft: 10 }}>{t('fb_reply')}</span> : undefined} /></div>
      <p className="grp-t">{t('privacy')}</p><div className="grp">
        <Row icon="user" title={t('preview')} onClick={() => go('preview')} />
        <Row icon="cap" title={t(me.role === 'work' ? 'v_work' : 'v_school')} sub={t('v_school_d')} right={<Switch on={me.hide_school} set={(v) => save({ hide_school: v })} label={t('v_school')} />} />
        <Row icon="pause" title={t('v_pause')} sub={t('v_pause_d')} right={<Switch on={me.paused} set={(v) => save({ paused: v })} label={t('v_pause')} />} />
        <Row icon="eye" title={t('v_hide')} sub={t('v_hide_d')} right={<Switch on={me.hidden} set={(v) => save({ hidden: v })} label={t('v_hide')} />} />
        <Row icon="lock" title={t('pol_t')} onClick={() => go('policy')} /></div>
      <p className="grp-t">{t('look')}</p><div className="grp"><Row icon="moon" title={t('dark')} right={<Switch on={dark} set={setDark} label={t('dark')} />} />
        <div className="set" style={{ flexWrap: 'wrap' }}><span className="ico"><Icon n="globe" s={20} /></span><LangPick /></div></div>
      <p className="grp-t">{t('safety')}</p><div className="grp"><Row icon="shield" color="var(--safe)" title={t('safety_t')} sub={t('safety_d')} onClick={() => go('safety')} />
        <Row icon="lock" title={t('pass')} sub={t('pass_d')} onClick={() => setPass(true)} />
        <Row icon="out" title={t('logout')} onClick={() => { go(''); void sb().auth.signOut(); }} />
        <Row icon="trash" color="var(--dan)" title={t('del')} onClick={() => setDel(true)} /></div></div>
    {pass && <PassSheet onClose={() => setPass(false)} />}
    {del && <Sheet label={t('del_q')} onClose={() => setDel(false)}><p>{t('del_d')}</p><div className="stack" style={{ marginTop: 14, gap: 8 }}>
      <button className="btn b-soft full" onClick={() => setDel(false)}>{t('del_no')}</button>
      <button className="btn b-dan full" disabled={busy} onClick={async () => { setBusy(true); try { await deleteAccount(acc.id); go(''); } catch (e) { fail(e); setBusy(false); } }}>{t('del_go')}</button></div></Sheet>}</>;
}

export function EditProfile() {
  const t = useT(), me = useProfile(), { me: acc, refresh, toast, fail } = useApp(), text = useErrorText();
  const [f, setF] = useState<Profile>(me), [agree, setAgree] = useState(me.seek.length < 3), [busy, setBusy] = useState(false), [err, setErr] = useState('');
  const set = (p: Partial<Profile>) => setF((o) => ({ ...o, ...p }));
  const toggle = <V,>(a: V[], v: V, max = 99) => (a.includes(v) ? a.filter((x) => x !== v) : a.length < max ? [...a, v] : a);
  const picky = f.seek.length < 3;
  // Ảnh lưu ngay khi thêm hoặc xoá, để kho ảnh và hồ sơ luôn khớp nhau.
  const photos = async (next: string[], gone: string[] = []) => {
    await rpc('save_profile', { p: { photos: next } });
    set({ photos: next });
    await refresh();
    await removePhotos(gone);
  };
  const photoJob = async (job: () => Promise<void>) => { setBusy(true); try { await job(); } catch (e) { fail(e); } setBusy(false); };
  const prompt = (q: 'q1' | 'q2', a: 'a1' | 'a2') => <div className="stack" style={{ gap: 6 }}><select className="sel" aria-label={t('prompts')} value={f[q]} onChange={(e) => set({ [q]: Number(e.target.value) })}>{[0, 1, 2, 3, 4, 5, 6, 7].map((i) => <option key={i} value={i}>{t('q' + i)}</option>)}</select>
    <textarea className="rtext" style={{ minHeight: 64 }} maxLength={200} value={f[a]} onChange={(e) => set({ [a]: e.target.value })} placeholder={t('answer_ph')} aria-label={t('q' + f[q])} /></div>;
  const ages = Array.from({ length: 43 }, (_, i) => i + 18);
  return <><Header title={t('edit')} back="hoso" /><form className="pad stack" style={{ gap: 18 }} onSubmit={async (e) => {
    e.preventDefault(); setBusy(true); setErr('');
    const { photos: _p, birth: _b, age: _a, zodiac: _z, id: _i, ...rest } = f;
    try { await rpc('save_profile', { p: { ...rest, consent_sensitive: agree } }); await refresh(); toast(t('saved')); go('hoso'); } catch (x) { setErr(text(x)); setBusy(false); }
  }}>
    <div><p className="lab">{t('photos')}</p><div className="pgrid">{[0, 1, 2].map((i) => <div className="pslot" key={i}>{f.photos[i] ? <><Photo path={f.photos[i]} fallback={null} />
      <button type="button" className="ib" disabled={busy} aria-label={t('remove')} onClick={() => photoJob(() => photos(f.photos.filter((_, k) => k !== i), [f.photos[i]]))}><Icon n="x" s={18} /></button></>
      : i === f.photos.length ? <label><Icon n="plus" />{t('add_photo')}<input type="file" accept="image/*" disabled={busy} onChange={(e) => { const file = e.target.files?.[0]; e.target.value = ''; if (file) void photoJob(async () => photos([...f.photos, await uploadPhoto(acc.id, file)])); }} /></label> : null}</div>)}</div><p className="hint">{t('photo_note')}</p></div>
    <div><label className="lab" htmlFor="en">{t('name')}</label><input id="en" className="input" required maxLength={40} value={f.name} onChange={(e) => set({ name: e.target.value })} /></div>
    <div><p className="lab">{t('gender')}</p><Chips label={t('gender')} list={[['f', t('g_f')], ['m', t('g_m')], ['x', t('g_x')]]} on={(v) => v === f.gender} pick={(gender) => set({ gender })} /></div>
    <div><p className="lab">{t('you_are')}</p><Chips label={t('you_are')} list={[['stu', t('stu')], ['work', t('work')]]} on={(v) => v === f.role} pick={(role) => set({ role })} /></div>
    {f.role === 'stu' ? <div><p className="lab">{t('school')}</p><Chips label={t('school')} list={SCHOOLS.map((s) => [s as string, s === 'other' ? t('other') : s])} on={(v) => v === f.school} pick={(school) => set({ school })} /></div>
      : <div><label className="lab" htmlFor="ew">{t('job')} <small>{t('optional')}</small></label><input id="ew" className="input" maxLength={60} value={f.work} onChange={(e) => set({ work: e.target.value })} /></div>}
    <div><label className="lab" htmlFor="eh">{t('home')} <small>{t('optional')}</small></label><input id="eh" className="input" maxLength={40} placeholder={t('home_ph')} value={f.home} onChange={(e) => set({ home: e.target.value })} /></div>
    <div><p className="lab">{t('purpose')}</p><Chips label={t('purpose')} list={PURPOSES.map((p) => [p, t('p_' + p)])} on={(v) => v === f.purpose} pick={(purpose) => set({ purpose })} /></div>
    <SeekPick seek={f.seek} set={(seek) => set({ seek })} />
    {picky && me.seek.length === 3 && <label className="agree"><input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} /><span>{t('agree2')}</span></label>}
    <div><p className="lab">{t('agerange')}</p><div style={{ display: 'flex', gap: 10, alignItems: 'center' }}><select className="sel" aria-label={t('agerange')} value={f.age_min} onChange={(e) => set({ age_min: +e.target.value, age_max: Math.max(f.age_max, +e.target.value) })}>{ages.map((n) => <option key={n}>{n}</option>)}</select>{t('to')}
      <select className="sel" aria-label={`${t('agerange')}, ${t('to')}`} value={f.age_max} onChange={(e) => set({ age_max: +e.target.value, age_min: Math.min(f.age_min, +e.target.value) })}>{ages.map((n) => <option key={n}>{n}</option>)}</select></div></div>
    <div className="stack"><p className="lab" style={{ margin: 0 }}>{t('prompts')}</p>{prompt('q1', 'a1')}{prompt('q2', 'a2')}</div>
    <div><p className="lab">{t('interests')} <small>{t('upto', { n: 6 })}</small></p><Chips label={t('interests')} list={TAGS.map((x) => [x, t('t_' + x)])} on={(v) => f.tags.includes(v)} pick={(v) => set({ tags: toggle(f.tags, v, 6) })} /></div>
    <div><p className="lab">{t('style')}</p><Chips label={t('style')} list={STYLES.map((x) => [x, t('s_' + x)])} on={(v) => f.style === v} pick={(v) => set({ style: f.style === v ? '' : v })} /></div>
    <div><p className="lab">{t('langs')}</p><Chips label={t('langs')} list={LANGS} on={(v) => f.langs.includes(v)} pick={(v) => set({ langs: toggle(f.langs, v) })} /></div>
    <div><p className="lab">{t('addr')}</p><Chips label={t('addr')} list={[['auto', t('addr_auto')], ['minh', t('addr_minh')]]} on={(v) => v === f.xh} pick={(xh) => set({ xh })} /></div>
    <div className="savebar">{err && <p className="err" role="alert">{err}</p>}
      <button className="btn b-pri full" disabled={busy || !f.name.trim() || (picky && !agree)}>{t('save')}</button></div></form></>;
}

export function Safety() {
  const t = useT();
  return <><Header title={t('safety_t')} back="hoso" /><div className="pad stack" style={{ gap: 10 }}>
    <div className="warnc"><h4>{t('scam_t')}</h4><p><b><a href="tel:113" style={{ color: 'inherit' }}>{t('scam_b')}</a></b> {t('scam_d')}</p></div>
    {[0, 1, 2, 3, 4].map((i) => <div key={i} className="card" style={{ padding: 14, display: 'flex', gap: 12 }}><span style={{ color: 'var(--safe)' }}><Icon n="check" w={2.5} /></span><div><b>{t('tip' + i)}</b><p className="muted" style={{ fontSize: 14 }}>{t(`tip${i}d`)}</p></div></div>)}
    <div className="fill"><Bup mood="anui" size={90} /></div></div></>;
}
