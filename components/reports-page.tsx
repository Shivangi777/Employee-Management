'use client';
import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { ChevronLeft, ChevronRight, ClipboardList, Copy, Download, FileText, Paperclip, Pencil, Plus } from 'lucide-react';
import { toast } from 'sonner';
import { useHr } from './hr-provider';
import { AttachmentField } from './attachment-field';
import { Avatar, Button, EmptyState, IconButton, Modal, Skeleton, Tag } from './ui';
import { PageHeader, Stat, Tabs } from './bits';
import { getSupabase } from '@/lib/supabase/client';
import { openPortalFile, removePortalFile, uploadPortalFile, type UploadedFile } from '@/lib/files';
import { addDays, companyToday, downloadCsv, fmtBytes, fmtDate, fmtDateTime, fmtTime, fmtWeek, weekStartOf } from '@/lib/utils';
import type { Employee, WeeklyReport } from '@/lib/types';

export function ReportsPage() {
  const hr = useHr();
  if (hr.isAdmin) return <AdminReports />;
  if (!hr.myEmployee) return <div className="surface mx-auto max-w-lg"><EmptyState icon={FileText} title="No staff record linked" body="Ask the admin to link your login to your staff record." /></div>;
  return <MyReports employee={hr.myEmployee} />;
}

/* =============================== staff =============================== */
function MyReports({ employee }: { employee: Employee }) {
  const sb = getSupabase();
  const thisWeek = weekStartOf(companyToday());
  const [reports, setReports] = useState<WeeklyReport[]>([]);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState<{ week: string; existing?: WeeklyReport } | null>(null);
  const [viewing, setViewing] = useState<WeeklyReport | null>(null);

  const load = useCallback(async () => {
    const { data, error } = await sb.from('weekly_reports').select('*').eq('employee_id', employee.id).order('week_start', { ascending: false }).limit(200);
    if (error) toast.error(error.message); else setReports((data ?? []) as WeeklyReport[]);
    setLoading(false);
  }, [sb, employee.id]);
  useEffect(() => { load(); }, [load]);

  const byWeek = useMemo(() => new Map(reports.map(r => [r.week_start, r])), [reports]);
  const current = byWeek.get(thisWeek);
  const weeks = Array.from({ length: 12 }, (_, i) => addDays(thisWeek, -7 * i));
  const openEditor = (week: string) => setEditing({ week, existing: byWeek.get(week) });

  return (
    <div className="mx-auto max-w-[900px]">
      <PageHeader title="Weekly report" subtitle="Write your report, upload a file in any format, or do both."
        actions={<Button variant="primary" onClick={() => openEditor(thisWeek)}>{current ? <><Pencil className="h-4 w-4" />Edit this week</> : <><Plus className="h-4 w-4" />Submit this week</>}</Button>} />

      {loading ? <Skeleton className="h-48" /> : (
        <>
          <div className="surface p-5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[11.5px] font-semibold tracking-wider text-ink-3 uppercase">This week</span>
              <SubmitChip submitted={!!current} />
            </div>
            <div className="mt-1 font-display text-[18px] font-bold text-navy-900">{fmtWeek(thisWeek)}</div>
            {current ? (
              <ReportPreview report={current} onOpen={() => setViewing(current)} />
            ) : (
              <p className="mt-3 text-[13.5px] text-ink-3">Nothing submitted for this week yet. Write a few lines, attach a file, or both.</p>
            )}
          </div>

          <Card title="Last 12 weeks">
            <ul className="divide-y divide-line">
              {weeks.map(w => {
                const r = byWeek.get(w);
                return (
                  <li key={w} className="flex flex-wrap items-center gap-3 px-5 py-3">
                    <div className="min-w-0 flex-1">
                      <div className="text-[13.5px] font-medium text-navy-900">{fmtWeek(w)}</div>
                      <div className="text-[12px] text-ink-3">{r ? `Submitted ${fmtDateTime(r.submitted_at)}` : w === thisWeek ? 'Not submitted yet' : 'Missing'}</div>
                    </div>
                    <SubmitChip submitted={!!r} />
                    {r && <Button size="sm" onClick={() => setViewing(r)}>View</Button>}
                    <Button size="sm" onClick={() => openEditor(w)}>{r ? 'Edit' : 'Submit'}</Button>
                  </li>
                );
              })}
            </ul>
          </Card>
        </>
      )}

      {editing && <ReportEditor employeeId={employee.id} weekStart={editing.week} existing={editing.existing} onSaved={load} onClose={() => setEditing(null)} />}
      {viewing && <ReportViewer report={viewing} onClose={() => setViewing(null)} onEdit={() => { const w = viewing.week_start; setViewing(null); openEditor(w); }} />}
    </div>
  );
}

/* =============================== admin =============================== */
function AdminReports() {
  const hr = useHr();
  const sb = getSupabase();
  const today = companyToday();
  const thisWeek = weekStartOf(today);
  const [week, setWeek] = useState(thisWeek);
  const [tab, setTab] = useState<'submitted' | 'missing'>('missing');
  const [reports, setReports] = useState<WeeklyReport[]>([]);
  const [loading, setLoading] = useState(true);
  const [viewing, setViewing] = useState<WeeklyReport | null>(null);

  const active = useMemo(() => hr.db.employees.filter(e => e.status !== 'former').sort((a, b) => a.full_name.localeCompare(b.full_name)), [hr.db.employees]);

  const load = useCallback(async () => {
    setLoading(true);
    const { data, error } = await sb.from('weekly_reports').select('*').eq('week_start', week);
    if (error) toast.error(error.message); else setReports((data ?? []) as WeeklyReport[]);
    setLoading(false);
  }, [sb, week]);
  useEffect(() => { load(); }, [load]);
  useEffect(() => {
    const onFocus = () => load();
    window.addEventListener('focus', onFocus);
    return () => window.removeEventListener('focus', onFocus);
  }, [load]);

  const byEmp = useMemo(() => new Map(reports.map(r => [r.employee_id, r])), [reports]);
  const submitted = active.filter(e => byEmp.has(e.id));
  const missing = active.filter(e => !byEmp.has(e.id));
  const pct = active.length ? Math.round((submitted.length / active.length) * 100) : 0;
  const isCurrent = week === thisWeek;

  const exportCsv = () => downloadCsv(`weekly-reports-${week}.csv`, [
    ['Name', 'Employee code', 'Type', 'Job title', 'Submitted', 'Submitted at', 'Report', 'Attached file'],
    ...active.map(e => {
      const r = byEmp.get(e.id);
      return [e.full_name, e.employee_code, e.category === 'staff' ? 'Staff' : 'AI Intern', e.job_title, r ? 'Yes' : 'No',
        r ? fmtDateTime(r.submitted_at) : '', r?.body ?? '', r?.file_name ?? ''];
    }),
  ]);

  const copyMissing = async () => {
    try { await navigator.clipboard.writeText(missing.map(e => e.full_name).join('\n')); toast.success(`Copied ${missing.length} name${missing.length === 1 ? '' : 's'}`); }
    catch { toast.error('Couldn’t copy'); }
  };

  return (
    <div className="mx-auto max-w-[1100px]">
      <PageHeader title="Weekly reports" subtitle={`${fmtWeek(week)} · ${submitted.length} of ${active.length} submitted`}
        actions={<>
          <Button onClick={copyMissing} disabled={!missing.length || loading}><Copy className="h-4 w-4" />Copy missing names</Button>
          <Button variant="primary" onClick={exportCsv} disabled={loading}><Download className="h-4 w-4" />Export week</Button>
        </>} />

      <div className="mb-5 flex flex-wrap items-center gap-3">
        <div className="flex items-center gap-1 rounded-xl border border-line bg-white p-1 shadow-xs">
          <IconButton aria-label="Previous week" onClick={() => setWeek(w => addDays(w, -7))}><ChevronLeft className="h-4 w-4" /></IconButton>
          <div className="min-w-[200px] px-2 text-center text-[13.5px] font-semibold text-navy-900">{fmtWeek(week)}</div>
          <IconButton aria-label="Next week" disabled={isCurrent} onClick={() => setWeek(w => addDays(w, 7))}><ChevronRight className="h-4 w-4" /></IconButton>
        </div>
        {!isCurrent && <Button size="sm" onClick={() => setWeek(thisWeek)}>This week</Button>}
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <Stat label="Submitted" value={submitted.length} icon={ClipboardList} tone="emerald" sub={`${pct}% of the team`} />
        <Stat label="Not submitted" value={missing.length} icon={ClipboardList} tone={missing.length ? 'amber' : 'navy'} sub={isCurrent ? 'So far this week' : 'For this week'} />
        <Stat label="Team size" value={active.length} icon={ClipboardList} tone="brand" sub="Active staff and interns" />
      </div>

      <div className="mt-6 mb-3"><Tabs value={tab} onChange={setTab} options={[
        { value: 'missing', label: 'Not submitted', count: missing.length },
        { value: 'submitted', label: 'Submitted', count: submitted.length },
      ]} /></div>

      {loading ? <Skeleton className="h-80" /> : tab === 'submitted' ? (
        !submitted.length ? <div className="surface"><EmptyState icon={FileText} title="No reports submitted for this week" /></div> : (
          <div className="surface overflow-hidden">
            <ul className="divide-y divide-line">
              {submitted.map(e => {
                const r = byEmp.get(e.id)!;
                return (
                  <li key={e.id}>
                    <button onClick={() => setViewing(r)} className="flex w-full flex-wrap items-start gap-3 px-4 py-3.5 text-left transition-colors hover:bg-[#f8fafc] sm:px-5">
                      <Avatar name={e.full_name} size={34} className="mt-0.5" />
                      <span className="min-w-0 flex-1">
                        <span className="flex flex-wrap items-center gap-2"><span className="font-semibold text-navy-900">{e.full_name}</span><Tag>{e.category === 'staff' ? 'Staff' : 'AI Intern'}</Tag></span>
                        {r.body && <span className="mt-0.5 line-clamp-2 block text-[13px] text-ink-2">{r.body}</span>}
                        <span className="mt-1 flex flex-wrap items-center gap-2 text-[12px] text-ink-3">
                          <span>Submitted {fmtDateTime(r.submitted_at)}</span>
                          {r.file_name && <span className="inline-flex items-center gap-1 text-brand-700"><Paperclip className="h-3 w-3" />{r.file_name}</span>}
                        </span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        )
      ) : (
        !missing.length ? <div className="surface"><EmptyState icon={ClipboardList} title="Everyone has submitted" body="Nice work — the whole team is up to date for this week." /></div> : (
          <div className="surface overflow-hidden">
            <ul className="divide-y divide-line">
              {missing.map(e => (
                <li key={e.id} className="flex items-center gap-3 px-4 py-3 sm:px-5">
                  <Avatar name={e.full_name} size={32} />
                  <div className="min-w-0 flex-1">
                    <div className="truncate font-medium text-navy-900">{e.full_name}</div>
                    <div className="truncate text-[12px] text-ink-3">{e.job_title || (e.category === 'staff' ? 'Staff' : 'AI Intern')}</div>
                  </div>
                  <Link href={`/people/${e.id}`} className="text-[12.5px] font-medium text-brand-700 hover:underline">Profile</Link>
                </li>
              ))}
            </ul>
          </div>
        )
      )}

      {viewing && <ReportViewer report={viewing} name={hr.emp(viewing.employee_id)?.full_name} onClose={() => setViewing(null)} />}
    </div>
  );
}

/* =============================== shared =============================== */
function Card({ title, children }: { title: string; children: React.ReactNode }) {
  return <section className="surface mt-5 overflow-hidden"><header className="border-b border-line px-5 py-3"><h2 className="text-[15px]">{title}</h2></header>{children}</section>;
}

function SubmitChip({ submitted }: { submitted: boolean }) {
  return submitted
    ? <Tag className="h-6 bg-emerald-50 px-2 text-[12px] text-emerald-700">Submitted</Tag>
    : <Tag className="h-6 bg-amber-50 px-2 text-[12px] text-amber-700">Not submitted</Tag>;
}

function FileRow({ path, name, size, onOpen }: { path: string; name: string; size?: number | null; onOpen: (path: string, name: string) => void }) {
  return (
    <button type="button" onClick={() => onOpen(path, name)} className="group flex w-full items-center gap-3 rounded-xl border border-line bg-canvas px-3.5 py-2.5 text-left hover:bg-hover">
      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-white text-brand-700 shadow-xs"><Paperclip className="h-4 w-4" /></span>
      <span className="min-w-0 flex-1"><span className="block truncate text-[13.5px] font-medium text-ink">{name}</span><span className="text-[12px] text-ink-3">{fmtBytes(size)}</span></span>
      <span className="inline-flex items-center gap-1 text-[12.5px] font-medium text-brand-700"><Download className="h-3.5 w-3.5" />Download</span>
    </button>
  );
}

function ReportPreview({ report, onOpen }: { report: WeeklyReport; onOpen: () => void }) {
  return (
    <div className="mt-3 space-y-3">
      {report.body && <p className="line-clamp-4 whitespace-pre-wrap text-[13.5px] leading-relaxed text-ink-2">{report.body}</p>}
      <div className="flex flex-wrap items-center gap-3">
        <span className="text-[12px] text-ink-3">Submitted {fmtDateTime(report.submitted_at)}{report.updated_at !== report.submitted_at ? ` · updated ${fmtTime(report.updated_at)}` : ''}</span>
        <Button size="sm" onClick={onOpen} className="ml-auto">Open</Button>
      </div>
    </div>
  );
}

function ReportViewer({ report, name, onClose, onEdit }: { report: WeeklyReport; name?: string; onClose: () => void; onEdit?: () => void }) {
  const sb = getSupabase();
  const open = async (path: string, fileName: string) => {
    try { await openPortalFile(sb, path, fileName); } catch (e) { toast.error(e instanceof Error ? e.message : 'Couldn’t open that file.'); }
  };
  return (
    <Modal title={`Week of ${fmtDate(report.week_start)}`} subtitle={`${name ? `${name} · ` : ''}Submitted ${fmtDateTime(report.submitted_at)}`} onClose={onClose} width={640}
      footer={<>{onEdit && <Button className="mr-auto" onClick={onEdit}><Pencil className="h-4 w-4" />Edit</Button>}<Button onClick={onClose}>Close</Button></>}>
      <div className="space-y-5">
        {report.body
          ? <p className="whitespace-pre-wrap text-[14px] leading-relaxed text-ink">{report.body}</p>
          : <p className="text-[13px] text-ink-3">No written text — the report is in the attached file.</p>}
        {report.file_path && report.file_name && <FileRow path={report.file_path} name={report.file_name} size={report.file_size} onOpen={open} />}
      </div>
    </Modal>
  );
}

export function ReportEditor({ employeeId, weekStart, existing, onSaved, onClose }: { employeeId: string; weekStart: string; existing?: WeeklyReport; onSaved: () => void; onClose: () => void }) {
  const sb = getSupabase();
  const [body, setBody] = useState(existing?.body ?? '');
  const [file, setFile] = useState<File | null>(null);
  const [removeOld, setRemoveOld] = useState(false);
  const [saving, setSaving] = useState(false);
  const hasOld = !!existing?.file_path && !removeOld;
  const canSave = !!body.trim() || !!file || hasOld;

  const save = async () => {
    if (!canSave) { toast.error('Write something or attach a file first'); return; }
    setSaving(true);
    let uploaded: UploadedFile | null = null;
    try {
      if (file) uploaded = await uploadPortalFile(sb, employeeId, 'weekly', file);
      const keep: UploadedFile | null = uploaded
        ?? (hasOld && existing?.file_path ? { path: existing.file_path, name: existing.file_name ?? 'file', type: existing.file_type, size: existing.file_size ?? 0 } : null);
      const { error } = await sb.from('weekly_reports').upsert({
        employee_id: employeeId,
        week_start: weekStart,
        body: body.trim(),
        file_path: keep?.path ?? null,
        file_name: keep?.name ?? null,
        file_type: keep?.type ?? null,
        file_size: keep?.size ?? null,
      }, { onConflict: 'employee_id,week_start' });
      if (error) throw new Error(error.message);
      if (existing?.file_path && existing.file_path !== keep?.path) await removePortalFile(sb, existing.file_path);
      toast.success('Weekly report saved');
      onSaved();
      onClose();
    } catch (e) {
      if (uploaded) await removePortalFile(sb, uploaded.path);
      toast.error(e instanceof Error ? e.message : 'Couldn’t save the report');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal title={existing ? 'Edit weekly report' : 'Weekly report'} subtitle={fmtWeek(weekStart)} onClose={onClose} width={580}
      footer={<><Button onClick={onClose}>Cancel</Button><Button variant="primary" onClick={save} disabled={saving || !canSave}>{saving ? 'Saving…' : 'Save report'}</Button></>}>
      <div className="space-y-5">
        <div>
          <label htmlFor="report-body" className="label">What did you work on this week?</label>
          <textarea id="report-body" value={body} onChange={e => setBody(e.target.value)} rows={8} maxLength={10000} className="input resize-y"
            placeholder="Highlights, progress, blockers, and the plan for next week…" />
          <div className="mt-1 text-right text-[11.5px] text-ink-3 tabular">{body.length}/10000</div>
        </div>
        <AttachmentField label="Attach a file (optional)" file={file} onFile={setFile}
          existing={hasOld && existing?.file_name ? { name: existing.file_name, size: existing.file_size } : null}
          onRemoveExisting={() => setRemoveOld(true)}
          hint="Any format — PDF, Word, Excel, slides, images… up to 15 MB" />
        {!canSave && <p className="text-[12.5px] text-ink-3">Add some text or a file to submit.</p>}
      </div>
    </Modal>
  );
}
