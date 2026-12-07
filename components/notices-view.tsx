'use client';
import { useState } from 'react';
import { Megaphone, MoreHorizontal, Pencil, Pin, PinOff, Plus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { useHr } from './hr-provider';
import { Button, Checkbox, EmptyState, IconButton, Menu, Modal, Skeleton } from './ui';
import { PageHeader, TextField } from './bits';
import { fmtDate, timeAgo } from '@/lib/utils';
import type { Notice } from '@/lib/types';

export function NoticesView() {
  const hr = useHr();
  const [edit, setEdit] = useState<Notice | 'new' | null>(null);
  return (
    <div className="mx-auto max-w-[820px]">
      <PageHeader title="Notices" subtitle={hr.isAdmin ? 'Announcements for the whole team. Everyone gets a notification when you post.' : 'Announcements from the admin.'}
        actions={hr.isAdmin && <Button variant="primary" onClick={() => setEdit('new')}><Plus className="h-4 w-4" />New notice</Button>} />
      {hr.loading ? <Skeleton className="h-48" /> : !hr.db.notices.length ? (
        <div className="surface"><EmptyState icon={Megaphone} title="No notices yet" body={hr.isAdmin ? 'Post office news, policy changes or reminders here.' : undefined} /></div>
      ) : (
        <div className="space-y-3">
          {hr.db.notices.map(n => (
            <article key={n.id} className="surface group p-5">
              <div className="flex items-start gap-3">
                <div className="min-w-0 flex-1">
                  <h2 className="flex items-center gap-2 text-[16px]">{n.pinned && <Pin className="h-4 w-4 text-brand-600" aria-label="Pinned" />}{n.title}</h2>
                  <p className="mt-0.5 text-[12px] text-ink-3" title={fmtDate(n.created_at)}>{hr.userName(n.created_by) ?? 'Admin'} · {timeAgo(n.created_at)}</p>
                </div>
                {hr.isAdmin && (
                  <Menu trigger={open => <IconButton onClick={open} aria-label="Notice options" className="opacity-60 group-hover:opacity-100"><MoreHorizontal className="h-4 w-4" /></IconButton>} items={[
                    { label: 'Edit', icon: Pencil, onClick: () => setEdit(n) },
                    { label: n.pinned ? 'Unpin' : 'Pin to top', icon: n.pinned ? PinOff : Pin, onClick: () => hr.notices.save({ pinned: !n.pinned }, n.id) },
                    { label: 'Delete', icon: Trash2, danger: true, onClick: async () => { if (await hr.confirm({ title: 'Delete this notice?', danger: true, confirm: 'Delete' })) hr.notices.remove(n.id); } },
                  ]} />
                )}
              </div>
              {n.body && <p className="mt-3 text-[14px] leading-relaxed whitespace-pre-wrap text-ink-2">{n.body}</p>}
            </article>
          ))}
        </div>
      )}
      {edit && <NoticeForm n={edit === 'new' ? undefined : edit} onClose={() => setEdit(null)} />}
    </div>
  );
}

function NoticeForm({ n, onClose }: { n?: Notice; onClose: () => void }) {
  const hr = useHr();
  const [title, setTitle] = useState(n?.title ?? '');
  const [body, setBody] = useState(n?.body ?? '');
  const [pinned, setPinned] = useState(n?.pinned ?? false);
  const save = async () => {
    if (!title.trim()) return toast.error('Add a title');
    if ((await hr.notices.save({ title: title.trim(), body: body.trim(), pinned, ...(n ? {} : { created_by: hr.me.id }) }, n?.id)).ok) { toast.success(n ? 'Notice updated' : 'Notice posted'); onClose(); }
  };
  return (
    <Modal title={n ? 'Edit notice' : 'New notice'} onClose={onClose} width={560} footer={<><Button onClick={onClose}>Cancel</Button><Button variant="primary" onClick={save}>{n ? 'Save' : 'Post notice'}</Button></>}>
      <div className="space-y-4">
        <TextField label="Title" value={title} onChange={setTitle} maxLength={160} autoFocus />
        <div><label htmlFor="notice-body" className="label">Message</label>
          <textarea id="notice-body" value={body} onChange={e => setBody(e.target.value)} rows={6} maxLength={5000} className="input resize-y" /></div>
        <label className="flex items-center gap-2 text-[13px] text-ink-2"><Checkbox checked={pinned} onChange={setPinned} label="Pin" />Pin to the top</label>
      </div>
    </Modal>
  );
}
