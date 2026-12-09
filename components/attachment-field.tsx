'use client';
import { useRef, useState } from 'react';
import { FileUp, Paperclip, X } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from './ui';
import { MAX_FILE_BYTES, MAX_FILE_MB } from '@/lib/files';
import { cn, fmtBytes } from '@/lib/utils';

/** Any-format file picker with drag & drop. Shows a saved file, or the newly chosen one. */
export function AttachmentField({ label, file, onFile, existing, onRemoveExisting, required, hint }: {
  label: string;
  file: File | null;
  onFile: (f: File | null) => void;
  existing?: { name: string; size?: number | null } | null;
  onRemoveExisting?: () => void;
  required?: boolean;
  hint?: string;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  const pick = (f?: File | null) => {
    if (!f) return;
    if (f.size > MAX_FILE_BYTES) { toast.error(`That file is larger than ${MAX_FILE_MB} MB.`); return; }
    onFile(f);
  };
  const shown = file ? { name: file.name, size: file.size } : existing ? { name: existing.name, size: existing.size } : null;

  return (
    <div>
      <span className="label">{label}{required && <span className="text-red-500"> *</span>}</span>
      <input ref={inputRef} type="file" className="hidden" aria-label={label}
        onChange={e => { pick(e.target.files?.[0]); e.target.value = ''; }} />
      {shown ? (
        <div className="flex items-center gap-3 rounded-xl border border-line bg-canvas px-3.5 py-3">
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-white text-brand-700 shadow-xs"><Paperclip className="h-4 w-4" /></span>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-[13.5px] font-medium text-ink">{shown.name}</span>
            <span className="text-[12px] text-ink-3">{file ? 'New file' : 'Saved'}{shown.size ? ` · ${fmtBytes(shown.size)}` : ''}</span>
          </span>
          <Button size="sm" onClick={() => inputRef.current?.click()}>Replace</Button>
          <Button size="sm" variant="ghost" aria-label="Remove file" onClick={() => (file ? onFile(null) : onRemoveExisting?.())}><X className="h-3.5 w-3.5" /></Button>
        </div>
      ) : (
        <button type="button" onClick={() => inputRef.current?.click()}
          onDragOver={e => { e.preventDefault(); setOver(true); }}
          onDragLeave={() => setOver(false)}
          onDrop={e => { e.preventDefault(); setOver(false); pick(e.dataTransfer.files?.[0]); }}
          className={cn('flex w-full flex-col items-center justify-center gap-1 rounded-xl border border-dashed px-4 py-6 text-center transition',
            over ? 'border-brand-400 bg-brand-50' : 'border-line-strong bg-white hover:bg-hover')}>
          <FileUp className="h-5 w-5 text-ink-3" />
          <span className="text-[13.5px] font-medium text-ink">Drop a file here or <span className="text-brand-700 underline underline-offset-2">browse</span></span>
          <span className="text-[12px] text-ink-3">{hint ?? `Any format · up to ${MAX_FILE_MB} MB`}</span>
        </button>
      )}
    </div>
  );
}
