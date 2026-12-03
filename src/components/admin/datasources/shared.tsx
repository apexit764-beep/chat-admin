import { useState } from 'react';
import { ShieldAlert } from 'lucide-react';
import { useAdminStore } from '@/store/useAdminStore';
import { useUIStore } from '@/store/useUIStore';
import {
  PLATFORM_NAME,
  STATUS_LABEL,
  effectiveStatus,
  useDataSourcesStore,
  type ConnStatus,
  type Connection,
  type KillLevel,
} from '@/store/useDataSourcesStore';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { FieldHint } from '@/components/ui/field-hint';

export const fmtNum = (n: number): string => n.toLocaleString('en-US');

const VARIANT: Record<ConnStatus, 'success' | 'destructive' | 'warning' | 'secondary'> = {
  connected: 'success',
  error: 'destructive',
  paused: 'warning',
  disconnected: 'secondary',
};

export function StatusBadge({ status }: { status: ConnStatus }): JSX.Element {
  return <Badge variant={VARIANT[status]}>{STATUS_LABEL[status]}</Badge>;
}

/** the status a connection really has right now, with the «موقوف من الإدارة» note when the admin stopped it */
export function ConnStatusCell({ c }: { c: Connection }): JSX.Element {
  const platforms = useDataSourcesStore((s) => s.platforms);
  const privateApi = useDataSourcesStore((s) => s.privateApiEnabled);
  const st = effectiveStatus(c, platforms, privateApi);
  return (
    <div className="space-y-0.5">
      <StatusBadge status={st} />
      {c.hold && <p className="text-[11px] text-amber-700">موقوف من الإدارة</p>}
    </div>
  );
}

export function useClientName(): (id: string) => string {
  const clients = useAdminStore((s) => s.clients);
  return (id) => clients.find((c) => c.id === id)?.companyName ?? '—';
}

const LEVEL_TEXT: Record<KillLevel, { title: string; what: string }> = {
  connection: { title: 'إيقاف ربط واحد', what: 'هذا الربط' },
  client: { title: 'إيقاف كل ربطات العميل', what: 'كل ربطات هذا العميل' },
  platform: { title: 'إيقاف كل ربطات المنصة', what: 'كل ربطات هذه المنصة عند كل العملاء' },
};

export const MIN_REASON = 5;

/** the emergency stop: confirmation, a mandatory reason, and an audit entry (written by the store) */
export function KillDialog({
  open,
  onOpenChange,
  level,
  targetId,
  label,
  count,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  level: KillLevel;
  targetId: string;
  label: string;
  /** how many live connections the stop will touch */
  count: number;
}): JSX.Element {
  const kill = useDataSourcesStore((s) => s.kill);
  const showToast = useUIStore((s) => s.showToast);
  const [reason, setReason] = useState('');
  const [err, setErr] = useState('');

  const close = (o: boolean): void => {
    if (!o) {
      setReason('');
      setErr('');
    }
    onOpenChange(o);
  };

  const submit = (): void => {
    const r = reason.trim();
    if (r.length < MIN_REASON) return setErr(`السبب إجباري (${MIN_REASON} أحرف على الأقل)`);
    const n = kill({ level, targetId, reason: r });
    showToast(n ? `تم الإيقاف (${n} ${n === 1 ? 'ربط' : 'ربطات'})` : 'لا توجد ربطات لإيقافها', n ? 'success' : 'error');
    close(false);
  };

  return (
    <Dialog open={open} onOpenChange={close}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-danger">
            <ShieldAlert className="h-5 w-5" />
            {LEVEL_TEXT[level].title}
          </DialogTitle>
          <DialogDescription>
            سيتم إيقاف <b>{LEVEL_TEXT[level].what}</b>
            {label ? <> ({label})</> : null}: {count} {count === 1 ? 'ربط' : 'ربطات'} حاليًا. يرى العميل «موقوف من الإدارة» والسبب، ولا يستطيع تفعيله بنفسه.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-1.5">
          <Label>سبب الإيقاف *</Label>
          <Textarea rows={3} value={reason} onChange={(e) => { setReason(e.target.value); setErr(''); }} placeholder="مثلاً: اشتباه في إساءة استخدام، أو طلب من العميل" />
          {err ? <p className="text-xs text-destructive">{err}</p> : <FieldHint>مطلوب. يظهر للعميل ويُسجَّل في سجل التدقيق.</FieldHint>}
        </div>
        <DialogFooter className="gap-2 sm:gap-0">
          <Button variant="outline" onClick={() => close(false)}>إلغاء</Button>
          <Button variant="destructive" onClick={submit}>تأكيد الإيقاف</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export const sourceName = (id: string): string => PLATFORM_NAME[id as keyof typeof PLATFORM_NAME] ?? id;
