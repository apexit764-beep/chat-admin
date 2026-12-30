import { useState } from 'react';
import { Gift, Power } from 'lucide-react';
import { useUIStore } from '@/store/useUIStore';
import { PERMS, useCan, useNumbersAdminStore, type ClientNumber } from '@/store/useNumbersAdminStore';
import { Button } from '@/components/ui/button';
import { ReasonDialog } from './shared';

/** the row actions of one number: end the subscription, or add free balance to the number */
export function NumberActions({ n }: { n: ClientNumber }): JSX.Element | null {
  const endNumber = useNumbersAdminStore((s) => s.endNumber);
  const giftCredit = useNumbersAdminStore((s) => s.giftCredit);
  const showToast = useUIStore((s) => s.showToast);
  const can = useCan();
  const [dlg, setDlg] = useState<'end' | 'gift' | null>(null);
  const ok = can(PERMS.control);
  const stop = (e: React.MouseEvent): void => e.stopPropagation();

  if (n.status === 'ended') return null;

  return (
    <div className="flex flex-col items-stretch gap-1.5" onClick={stop}>
      <Button variant="outline" size="sm" className="h-8 gap-1 whitespace-nowrap text-xs" disabled={!ok} onClick={() => setDlg('gift')}>
        <Gift className="h-3 w-3" />
        رصيد مجاني
      </Button>
      <Button variant="outline" size="sm" className="h-8 gap-1 whitespace-nowrap text-xs text-destructive" disabled={!ok} onClick={() => setDlg('end')}>
        <Power className="h-3 w-3" />
        إنهاء الاشتراك
      </Button>
      <ReasonDialog
        open={dlg === 'end'}
        onOpenChange={(o) => !o && setDlg(null)}
        title="إنهاء الاشتراك"
        description={<>سينتهي اشتراك الرقم <b dir="ltr">{n.e164}</b> ويرجع للمزوّد. القرار نهائي ولا يمكن التراجع عنه، ولا يوجد استرداد لأي مبلغ.</>}
        confirmLabel="تأكيد إنهاء الاشتراك"
        onConfirm={(r) => {
          const res = endNumber(n.id, r);
          showToast(res.ok ? 'تم إنهاء الاشتراك' : (res.message ?? 'تعذّر إنهاء الاشتراك'), res.ok ? 'success' : 'error');
        }}
      />
      <ReasonDialog
        open={dlg === 'gift'}
        onOpenChange={(o) => !o && setDlg(null)}
        title="رصيد مجاني"
        description={<>يُضاف لرصيد الرقم <b dir="ltr">{n.e164}</b> كحركة شحن بعنوان «رصيد مجاني من الإدارة». المبلغ من 1 إلى 500 دولار.</>}
        confirmLabel="إضافة الرصيد"
        destructive={false}
        amount={{ label: 'المبلغ ($)', max: 500 }}
        onConfirm={(r, amount) => {
          if (amount === undefined) return;
          const res = giftCredit(n.id, amount, r);
          showToast(res.ok ? 'تمت إضافة الرصيد' : (res.message ?? 'تعذّرت إضافة الرصيد'), res.ok ? 'success' : 'error');
        }}
      />
    </div>
  );
}
