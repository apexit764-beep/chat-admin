import { useState } from 'react';
import { Ban, PlayCircle, Trash2 } from 'lucide-react';
import { useConfirm } from '@components/ui';
import { useUIStore } from '@/store/useUIStore';
import { PERMS, useCan, useNumbersAdminStore, type ClientNumber } from '@/store/useNumbersAdminStore';
import { Button } from '@/components/ui/button';
import { ReasonDialog, useClientName } from './shared';

/** the row actions of one number: suspend / re-enable / release (used in the clients drawer and the client tab) */
export function NumberActions({ n }: { n: ClientNumber }): JSX.Element {
  const suspend = useNumbersAdminStore((s) => s.suspend);
  const reactivate = useNumbersAdminStore((s) => s.reactivate);
  const release = useNumbersAdminStore((s) => s.release);
  const showToast = useUIStore((s) => s.showToast);
  const { confirm } = useConfirm();
  const can = useCan();
  const clientName = useClientName();
  const [dlg, setDlg] = useState<'suspend' | 'release' | null>(null);
  const ok = can(PERMS.control);
  const stop = (e: React.MouseEvent): void => e.stopPropagation();

  const doReactivate = async (): Promise<void> => {
    const yes = await confirm({ title: 'إعادة تفعيل الرقم؟', message: `${n.e164} للعميل ${clientName(n.clientId)}. يعود للعمل فورًا.`, confirmText: 'إعادة التفعيل', variant: 'info' });
    if (!yes) return;
    reactivate(n.id);
    showToast('تمت إعادة التفعيل');
  };

  return (
    <div className="flex items-center gap-1.5" onClick={stop}>
      {n.status === 'active' && (
        <Button variant="outline" size="sm" className="h-8 gap-1 text-xs text-destructive" disabled={!ok} onClick={() => setDlg('suspend')}>
          <Ban className="h-3 w-3" />
          تعليق
        </Button>
      )}
      {n.status === 'suspended' && (
        <Button variant="outline" size="sm" className="h-8 gap-1 text-xs" disabled={!ok} onClick={doReactivate}>
          <PlayCircle className="h-3 w-3" />
          إعادة تفعيل
        </Button>
      )}
      {n.status !== 'released' && (
        <Button variant="ghost" size="icon" className="h-8 w-8 text-destructive" aria-label="إلغاء الرقم" title="إلغاء الرقم" disabled={!ok} onClick={() => setDlg('release')}>
          <Trash2 className="h-3.5 w-3.5" />
        </Button>
      )}
      <ReasonDialog
        open={dlg === 'suspend'}
        onOpenChange={(o) => !o && setDlg(null)}
        title="تعليق الرقم"
        description={<>سيتوقف الرقم <b dir="ltr">{n.e164}</b> عن الاستقبال والإرسال، ويرى العميل «موقوف» والسبب.</>}
        confirmLabel="تأكيد التعليق"
        onConfirm={(r) => { suspend(n.id, r); showToast('تم تعليق الرقم'); }}
      />
      <ReasonDialog
        open={dlg === 'release'}
        onOpenChange={(o) => !o && setDlg(null)}
        title="إلغاء الرقم"
        description={<>سيُلغى الرقم <b dir="ltr">{n.e164}</b> نهائيًا ويتوقف تجديده. لا يمكن التراجع.</>}
        confirmLabel="تأكيد الإلغاء"
        onConfirm={(r) => { release(n.id, r); showToast('تم إلغاء الرقم'); }}
      />
    </div>
  );
}
