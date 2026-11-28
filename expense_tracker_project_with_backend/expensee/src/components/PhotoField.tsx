import { useRef, useState } from 'react';
import { toast } from 'sonner';
import { ImagePlus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Avatar } from '@/components/erp';
import { AVATAR_ACCEPT, toAvatarDataUrl } from '@/lib/avatarImage';
import { cn } from '@/lib/utils';

interface PhotoFieldProps {
  /** The person's name, for the initials shown while there is no photo. */
  name: string;
  value: string | null;
  onChange: (value: string | null) => void;
}

/** A person's photo: preview, upload or change (button, click or drop), and remove. */
export default function PhotoField({ name, value, onChange }: PhotoFieldProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [dragging, setDragging] = useState(false);

  const choose = () => inputRef.current?.click();

  const take = async (file: File | undefined) => {
    if (!file) return;
    setBusy(true);
    try {
      onChange(await toAvatarDataUrl(file));
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not use that image.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="flex items-center gap-4"
      onDragOver={e => { e.preventDefault(); setDragging(true); }}
      onDragLeave={() => setDragging(false)}
      onDrop={e => { e.preventDefault(); setDragging(false); take(e.dataTransfer.files?.[0]); }}
    >
      {/* Clicking the picture also opens the file picker; the labelled button is the keyboard control. */}
      <button
        type="button"
        tabIndex={-1}
        aria-hidden
        onClick={choose}
        className={cn('shrink-0 rounded-full transition-shadow', dragging && 'ring-2 ring-primary ring-offset-2 ring-offset-background')}
      >
        <Avatar name={name.trim() || '?'} src={value} size="xl" />
      </button>
      <div className="space-y-1.5">
        <div className="flex flex-wrap gap-2">
          <Button type="button" variant="secondary" size="sm" onClick={choose} disabled={busy}>
            <ImagePlus className="h-4 w-4" aria-hidden />
            {value ? 'Change photo' : 'Upload photo'}
          </Button>
          {value && (
            <Button type="button" variant="ghost" size="sm" onClick={() => onChange(null)} disabled={busy}>
              Remove
            </Button>
          )}
        </div>
        <p className="text-xs text-muted-foreground">JPG, PNG or WebP.</p>
      </div>
      <input
        ref={inputRef}
        type="file"
        accept={AVATAR_ACCEPT}
        className="hidden"
        onChange={e => {
          const file = e.target.files?.[0];
          e.target.value = '';
          take(file);
        }}
      />
    </div>
  );
}
