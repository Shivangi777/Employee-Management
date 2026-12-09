'use client';
import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { CheckCheck, Download, Plus, Receipt, RotateCcw, Trash2, Wallet } from 'lucide-react';
import { toast } from 'sonner';
import { useHr } from './hr-provider';
import { AttachmentField } from './attachment-field';
import { Avatar, Button, EmptyState, Modal, Skeleton, Tag } from './ui';
import { PageHeader, SearchInput, Stat, Tabs, TextField } from './bits';
import { DatePicker, Picker } from './pickers';
import { getSupabase } from '@/lib/supabase/client';
import { openPortalFile, removePortalFile, uploadPortalFile, type UploadedFile } from '@/lib/files';
import { BILLING_CYCLES, CLAIM_KINDS, CURRENCIES } from '@/lib/constants';
import { cn, companyToday, downloadCsv, fmtBytes, fmtDate, fmtDateTime } from '@/lib/utils';
import type { BillingClaim, Employee } from '@/lib/types';

const money = (amount: number, currency: string) =>
  `${currency} ${Number(amount).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const kindLabel = (k: string) => CLAIM_KINDS.find(x => x.value === k)?.label ?? k;
const cycleLabel = (c: string) => BILLING_CYCLES.find(x => x.value === c)?.label ?? c;

export function BillingPage() {
  const hr = useHr();
  if (hr.isAdmin) return <AdminBilling />;
  if (!hr.myEmployee) return <div className="surface mx-auto max-w-lg"><EmptyState icon={Receipt} title="No staff record linked" body="Ask the admin to link your login to your staff record." /></div>;
  return <MyBilling employee={hr.myEmployee} />;
}

function useClaims(scope: 'mine' | 'all', employeeId?: string) {
  const sb = getSupabase();
  const [claims, setClaims] = useState<BillingClaim[]>([]);
  const [loading, setLoading] = useState(true);
  const load = useCallback(async () => {
    let q = sb.from('billing_claims').select('*').order('created_at', { ascending: false }).limit(1000);
    if (scope === 'mine' && employeeId) q = q.eq('employee_id', employeeId);
    const { data, error } = await q;
    if (error) toast.error(error.message); else setClaims((data ?? []) as BillingClaim[]);
    setLoading(false);
  }, [sb, scope, employeeId]);
  useEffect(() => { load(); }, [load]);
  return { claims, loading, reload: load };
}

/* =============================== staff =============================== */
function MyBilling({ employee }: { employee: Employee }) {
  const { claims, loading, reload } = useClaims('mine', employee.id);
  const [creating, setCreating] = useState(false);
  const [open, setOpen] = useState<BillingClaim | null>(null);
  const awaiting = claims.filter(c => c.status === 'submitted').length;
  const totals = useMemo(() => totalsByCurrency(claims), [claims]);

  return (
    <div className="mx-auto max-w-[1000px]">
      <PageHeader title="Billing" subtitle="Subscriptions, software and invoices. Upload the receipt with each claim — any file format works."
        actions={<Button variant="primary" onClick={() => setCreating(true)}><Plus className="h-4 w-4" />New claim</Button>} />

      <div className="grid gap-3 sm:grid-cols-3">
        <Stat label="Claims" value={claims.length} icon={Receipt} tone="brand" sub="All time" />
        <Stat label="Awaiting review" value={awaiting} icon={Wallet} tone={awaiting ? 'amber' : 'navy'} sub={awaiting ? 'The admin will review these' : 'Nothing pending'} />
        <Stat label="Total claimed" value={totals.length ? totals.map(([c, v]) => money(v, c)).join(' · ') : '—'} icon={Wallet} tone="emerald" sub="Per currency" />
      </div>

      <div className="mt-6">
        {loading ? <Skeleton className="h-64" /> : !claims.length ? (
          <div className="surface"><EmptyState icon={Receipt} title="No claims yet" body="When you take a subscription or buy something for work, submit it here with the receipt." action={<Button variant="primary" onClick={() => setCreating(true)}><Plus className="h-4 w-4" />New claim</Button>} /></div>
        ) : (
          <div className="surface overflow-hidden">
            <ul className="divide-y divide-line">
              {claims.map(c => (
                <li key={c.id}>
                  <button onClick={() => setOpen(c)} className="flex w-full flex-wrap items-center gap-3 px-4 py-3.5 text-left transition-colors hover:bg-[#f8fafc] sm:px-5">
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-semibold text-navy-900">{c.title}</span>
                      <span className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[12px] text-ink-3">
                        {c.vendor && <span>{c.vendor} ·</span>}<span>{kindLabel(c.kind)}</span><span>· {cycleLabel(c.billing_cycle)}</span><span>· {fmtDate(c.purchased_on)}</span>
                      </span>
                    </span>
                    <span className="text-right font-semibold text-navy-900 tabular">{money(c.amount, c.currency)}</span>
                    <StatusTag status={c.status} />
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>

      {creating && <ClaimForm employeeId={employee.id} onSaved={reload} onClose={() => setCreating(false)} />}
      {open && <ClaimDetail claim={open} name={employee.full_name} onChanged={reload} onClose={() => setOpen(null)} />}
    </div>
  );
}

/* =============================== admin =============================== */
function AdminBilling() {
  const hr = useHr();
  const { claims, loading, reload } = useClaims('all');
  const [tab, setTab] = useState<'awaiting' | 'all'>('awaiting');
  const [q, setQ] = useState('');
  const [kind, setKind] = useState<string | null>(null);
  const [open, setOpen] = useState<BillingClaim | null>(null);

  const awaiting = claims.filter(c => c.status === 'submitted');
  const base = tab === 'awaiting' ? awaiting : claims;
  const s = q.trim().toLowerCase();
  const rows = base.filter(c => (!kind || c.kind === kind) && (!s || c.title.toLowerCase().includes(s) || (c.vendor ?? '').toLowerCase().includes(s) || (hr.emp(c.employee_id)?.full_name ?? '').toLowerCase().includes(s)));
  const totals = useMemo(() => totalsByCurrency(awaiting), [awaiting]);

  const exportCsv = () => downloadCsv(`billing-claims-${companyToday()}.csv`, [
    ['Name', 'Employee code', 'Claim', 'Vendor', 'Kind', 'Billing cycle', 'Amount', 'Currency', 'Purchased on', 'Status', 'Submitted', 'Receipt', 'Note'],
    ...rows.map(c => { const e = hr.emp(c.employee_id); return [e?.full_name, e?.employee_code, c.title, c.vendor, kindLabel(c.kind), cycleLabel(c.billing_cycle), c.amount, c.currency,
      c.purchased_on, c.status === 'reviewed' ? 'Reviewed' : 'Awaiting review', fmtDateTime(c.created_at), c.file_name, c.note]; }),
  ]);

  return (
    <div className="mx-auto max-w-[1200px]">
      <PageHeader title="Billing" subtitle={`${awaiting.length} claim${awaiting.length === 1 ? '' : 's'} awaiting review${totals.length ? ` · ${totals.map(([c, v]) => money(v, c)).join(' · ')}` : ''}`}
        actions={<Button variant="primary" onClick={exportCsv} disabled={!rows.length}><Download className="h-4 w-4" />Export CSV</Button>} />

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <Tabs value={tab} onChange={setTab} options={[{ value: 'awaiting', label: 'Awaiting review', count: awaiting.length }, { value: 'all', label: 'All claims', count: claims.length }]} />
        <SearchInput value={q} onChange={setQ} placeholder="Search person, claim or vendor…" className="w-full sm:w-72" />
        <Picker variant="chip" value={kind} onChange={setKind} placeholder="All kinds" clearable options={CLAIM_KINDS.map(k => ({ value: k.value, label: k.label }))} />
      </div>

      {loading ? <Skeleton className="h-80" /> : !rows.length ? (
        <div className="surface"><EmptyState icon={Receipt} title={tab === 'awaiting' ? 'Nothing waiting for review' : 'No claims match'} body={tab === 'awaiting' ? 'All submitted claims have been reviewed.' : undefined} /></div>
      ) : (
        <div className="surface overflow-hidden">
          <div className="thin-scroll overflow-x-auto">
            <table className="w-full min-w-[820px] text-left text-[13.5px]">
              <thead className="border-b border-line bg-[#f8fafc] text-[11.5px] font-semibold tracking-wide text-ink-3 uppercase">
                <tr><th className="py-3 pl-5">Person</th><th className="px-3 py-3">Claim</th><th className="px-3 py-3">Purchased</th><th className="px-3 py-3 text-right">Amount</th><th className="py-3 pr-5 pl-3">Status</th></tr>
              </thead>
              <tbody className="divide-y divide-line">
                {rows.map(c => {
                  const e = hr.emp(c.employee_id);
                  return (
                    <tr key={c.id} onClick={() => setOpen(c)} className="cursor-pointer hover:bg-[#f8fafc]">
                      <td className="py-2.5 pl-5"><span className="flex items-center gap-2.5"><Avatar name={e?.full_name} size={28} /><span className="min-w-0"><span className="block truncate font-medium text-navy-900">{e?.full_name ?? 'Unknown'}</span><Link href={`/people/${c.employee_id}`} onClick={ev => ev.stopPropagation()} className="block text-[11.5px] text-ink-3 hover:text-brand-700 hover:underline">Profile</Link></span></span></td>
                      <td className="px-3 py-2.5"><span className="block font-medium text-ink">{c.title}</span><span className="text-[12px] text-ink-3">{kindLabel(c.kind)}{c.vendor ? ` · ${c.vendor}` : ''}</span></td>
                      <td className="px-3 py-2.5 text-ink-2">{fmtDate(c.purchased_on)}</td>
                      <td className="px-3 py-2.5 text-right font-semibold whitespace-nowrap text-navy-900 tabular">{money(c.amount, c.currency)}</td>
                      <td className="py-2.5 pr-5 pl-3"><StatusTag status={c.status} /></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {open && <ClaimDetail claim={open} name={hr.emp(open.employee_id)?.full_name} onChanged={reload} onClose={() => setOpen(null)} />}
    </div>
  );
}

/* =============================== shared =============================== */
function StatusTag({ status }: { status: BillingClaim['status'] }) {
  return status === 'reviewed'
    ? <Tag className="h-6 bg-emerald-50 px-2 text-[12px] text-emerald-700">Reviewed</Tag>
    : <Tag className="h-6 bg-amber-50 px-2 text-[12px] text-amber-700">Awaiting review</Tag>;
}

function totalsByCurrency(list: BillingClaim[]) {
  const m = new Map<string, number>();
  list.forEach(c => m.set(c.currency, (m.get(c.currency) ?? 0) + Number(c.amount)));
  return [...m.entries()].sort((a, b) => b[1] - a[1]);
}

/** Detail + receipt. Admins can review, reopen or delete; staff can delete while it is still awaiting review. */
function ClaimDetail({ claim, name, onChanged, onClose }: { claim: BillingClaim; name?: string; onChanged: () => void; onClose: () => void }) {
  const hr = useHr();
  const sb = getSupabase();
  const [busy, setBusy] = useState(false);
  const canDelete = hr.isAdmin || claim.status === 'submitted';

  const setStatus = async (status: BillingClaim['status']) => {
    setBusy(true);
    const { error } = await sb.from('billing_claims').update({ status }).eq('id', claim.id);
    setBusy(false);
    if (error) { toast.error(error.message); return; }
    toast.success(status === 'reviewed' ? 'Marked as reviewed' : 'Moved back to awaiting review');
    onChanged(); onClose();
  };

  const remove = async () => {
    const ok = await hr.confirm({ title: 'Delete this claim?', body: 'The claim and its receipt will be removed permanently.', danger: true, confirm: 'Delete' });
    if (!ok) return;
    setBusy(true);
    const { error } = await sb.from('billing_claims').delete().eq('id', claim.id);
    if (error) { setBusy(false); toast.error(error.message); return; }
    await removePortalFile(sb, claim.file_path);
    setBusy(false);
    toast.success('Claim deleted');
    onChanged(); onClose();
  };

  const download = async () => {
    try { await openPortalFile(sb, claim.file_path, claim.file_name); } catch (e) { toast.error(e instanceof Error ? e.message : 'Couldn’t open that file.'); }
  };

  return (
    <Modal title={claim.title} subtitle={name ? `${name} · submitted ${fmtDateTime(claim.created_at)}` : `Submitted ${fmtDateTime(claim.created_at)}`} onClose={onClose} width={560}
      footer={<>
        {canDelete && <Button className="mr-auto text-red-700" onClick={remove} disabled={busy}><Trash2 className="h-4 w-4" />Delete</Button>}
        {hr.isAdmin && claim.status === 'submitted' && <Button variant="primary" onClick={() => setStatus('reviewed')} disabled={busy}><CheckCheck className="h-4 w-4" />Mark as reviewed</Button>}
        {hr.isAdmin && claim.status === 'reviewed' && <Button onClick={() => setStatus('submitted')} disabled={busy}><RotateCcw className="h-4 w-4" />Reopen</Button>}
        <Button onClick={onClose}>Close</Button>
      </>}>
      <div className="space-y-5">
        <div className="flex items-center justify-between gap-3 rounded-xl bg-canvas px-4 py-3.5">
          <div><div className="font-display text-[22px] font-bold text-navy-900 tabular">{money(claim.amount, claim.currency)}</div>
            <div className="text-[12.5px] text-ink-3">{cycleLabel(claim.billing_cycle)} · {kindLabel(claim.kind)}</div></div>
          <StatusTag status={claim.status} />
        </div>
        <dl className="grid gap-4 text-[13.5px] sm:grid-cols-2">
          <div><dt className="label">Vendor</dt><dd className="text-ink">{claim.vendor || '—'}</dd></div>
          <div><dt className="label">Purchased on</dt><dd className="text-ink">{fmtDate(claim.purchased_on)}</dd></div>
          {claim.reviewed_at && <div className="sm:col-span-2"><dt className="label">Reviewed</dt><dd className="text-ink-2">{fmtDateTime(claim.reviewed_at)}</dd></div>}
        </dl>
        {claim.note && <div><div className="label">Note</div><p className="whitespace-pre-wrap text-[13.5px] text-ink">{claim.note}</p></div>}
        <div>
          <div className="label">Receipt</div>
          <button type="button" onClick={download} className="flex w-full items-center gap-3 rounded-xl border border-line bg-canvas px-3.5 py-2.5 text-left hover:bg-hover">
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-white text-brand-700 shadow-xs"><Receipt className="h-4 w-4" /></span>
            <span className="min-w-0 flex-1"><span className="block truncate text-[13.5px] font-medium text-ink">{claim.file_name}</span><span className="text-[12px] text-ink-3">{fmtBytes(claim.file_size)}</span></span>
            <span className="inline-flex items-center gap-1 text-[12.5px] font-medium text-brand-700"><Download className="h-3.5 w-3.5" />Download</span>
          </button>
        </div>
      </div>
    </Modal>
  );
}

function ClaimForm({ employeeId, onSaved, onClose }: { employeeId: string; onSaved: () => void; onClose: () => void }) {
  const sb = getSupabase();
  const [title, setTitle] = useState('');
  const [vendor, setVendor] = useState('');
  const [kind, setKind] = useState<string>('subscription');
  const [amount, setAmount] = useState('');
  const [currency, setCurrency] = useState<string>('NPR');
  const [cycle, setCycle] = useState<string>('one_time');
  const [date, setDate] = useState<string | null>(companyToday());
  const [note, setNote] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [saving, setSaving] = useState(false);

  const amt = Number(amount);
  const amountOk = amount.trim() !== '' && Number.isFinite(amt) && amt >= 0;
  const missing = !title.trim() ? 'Add a title' : !amountOk ? 'Enter the amount' : !date ? 'Pick the purchase date' : !file ? 'Attach the receipt' : '';

  const save = async () => {
    if (missing) { toast.error(missing); return; }
    setSaving(true);
    let uploaded: UploadedFile | null = null;
    try {
      uploaded = await uploadPortalFile(sb, employeeId, 'billing', file!);
      const { error } = await sb.from('billing_claims').insert({
        employee_id: employeeId,
        title: title.trim(),
        vendor: vendor.trim() || null,
        kind,
        amount: amt,
        currency,
        billing_cycle: cycle,
        purchased_on: date,
        note: note.trim() || null,
        file_path: uploaded.path,
        file_name: uploaded.name,
        file_type: uploaded.type,
        file_size: uploaded.size,
      });
      if (error) throw new Error(error.message);
      toast.success('Claim submitted with receipt');
      onSaved();
      onClose();
    } catch (e) {
      if (uploaded) await removePortalFile(sb, uploaded.path);
      toast.error(e instanceof Error ? e.message : 'Couldn’t submit the claim');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal title="New billing claim" subtitle="Subscriptions, software, invoices — attach the receipt." onClose={onClose} width={600}
      footer={<><Button onClick={onClose}>Cancel</Button><Button variant="primary" onClick={save} disabled={saving || !!missing}>{saving ? 'Uploading…' : 'Submit claim'}</Button></>}>
      <div className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField label="Title" value={title} onChange={setTitle} placeholder="e.g. Figma Professional" required maxLength={160} />
          <TextField label="Vendor (optional)" value={vendor} onChange={setVendor} placeholder="e.g. Figma Inc." maxLength={160} />
        </div>
        <div className="grid gap-4 sm:grid-cols-3">
          <div><span className="label">Kind</span><Picker value={kind} onChange={v => setKind(v ?? 'other')} options={CLAIM_KINDS.map(k => ({ value: k.value, label: k.label }))} width="anchor" /></div>
          <div><span className="label">Billing</span><Picker value={cycle} onChange={v => setCycle(v ?? 'one_time')} options={BILLING_CYCLES.map(c => ({ value: c.value, label: c.label }))} width="anchor" /></div>
          <div><span className="label">Currency</span><Picker value={currency} onChange={v => setCurrency(v ?? 'NPR')} options={CURRENCIES.map(c => ({ value: c, label: c }))} width="anchor" /></div>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="claim-amount" className="label">Amount <span className="text-red-500">*</span></label>
            <input id="claim-amount" inputMode="decimal" value={amount} onChange={e => setAmount(e.target.value.replace(/[^\d.]/g, ''))} className="input tabular" placeholder="0.00" />
          </div>
          <div><span className="label">Purchased on</span><DatePicker value={date} onChange={setDate} showBs /></div>
        </div>
        <div>
          <label htmlFor="claim-note" className="label">Note (optional)</label>
          <textarea id="claim-note" value={note} onChange={e => setNote(e.target.value)} rows={2} maxLength={1000} className="input resize-none" placeholder="Why it’s needed, the billing account, etc." />
        </div>
        <AttachmentField label="Receipt / invoice" required file={file} onFile={setFile} hint="Any format — PDF, photo, screenshot, Word, Excel… up to 15 MB" />
        {missing && <p className={cn('text-[12.5px] text-ink-3')}>{missing}.</p>}
      </div>
    </Modal>
  );
}
