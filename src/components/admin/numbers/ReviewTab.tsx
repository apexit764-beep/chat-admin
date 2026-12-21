import { useState } from 'react';
import { CheckCircle2, ClipboardCheck, FileText, XCircle } from 'lucide-react';
import { useConfirm } from '@components/ui';
import { useUIStore } from '@/store/useUIStore';
import { DOC_LABEL, PERMS, TYPE_LABEL, useCan, useNumbersAdminStore, type ClientNumber } from '@/store/useNumbersAdminStore';
import { formatDate } from '@/utils/format';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { NumStatus, ReasonDialog, useClientName } from './shared';

export function ReviewTab(): JSX.Element {
  const numbers = useNumbersAdminStore((s) => s.numbers);
  const pricing = useNumbersAdminStore((s) => s.pricing);
  const approve = useNumbersAdminStore((s) => s.approveDocs);
  const reject = useNumbersAdminStore((s) => s.rejectDocs);
  const showToast = useUIStore((s) => s.showToast);
  const { confirm } = useConfirm();
  const can = useCan();
  const clientName = useClientName();
  const [rejecting, setRejecting] = useState<ClientNumber | null>(null);

  const queue = numbers.filter((n) => n.status === 'in_review');
  const waiting = numbers.filter((n) => n.status === 'pending_docs' || n.status === 'pending_payment');
  const country = (code: string): string => pricing.countries.find((c) => c.code === code)?.nameAr ?? code;

  const doApprove = async (n: ClientNumber): Promise<void> => {
    const ok = await confirm({
      title: 'اعتماد المستندات؟',
      message: `بعد الاعتماد يدفع العميل ${clientName(n.clientId)} الشهر الأول ويتفعّل الرقم ${n.e164}.`,
      confirmText: 'اعتماد',
      variant: 'success',
    });
    if (!ok) return;
    approve(n.id);
    showToast('تم الاعتماد، والرقم بانتظار دفع العميل');
  };

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2 text-base"><ClipboardCheck className="h-4 w-4 text-primary" />مستندات قيد المراجعة ({queue.length})</CardTitle>
          <p className="text-xs text-muted-foreground">العميل يحجز الرقم ويرفع المستندات المطلوبة للدولة، وبعد اعتمادها يدفع الشهر الأول ويتفعّل. الرفض يعيد الرقم لـ«بانتظار المستندات» مع السبب.</p>
        </CardHeader>
        <CardContent className="p-0">
          {queue.length === 0 ? (
            <p className="p-8 text-center text-sm text-muted-foreground">لا توجد مستندات بانتظار المراجعة.</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>{['الرقم', 'العميل', 'الدولة', 'المستندات المرفوعة', 'حُجز في', 'الإجراء'].map((h) => <TableHead key={h} className="text-start">{h}</TableHead>)}</TableRow>
              </TableHeader>
              <TableBody>
                {queue.map((n) => (
                  <TableRow key={n.id}>
                    <TableCell><bdi dir="ltr" className="font-mono font-semibold">{n.e164}</bdi><p className="text-[11px] text-muted-foreground">{TYPE_LABEL[n.type]}</p></TableCell>
                    <TableCell className="font-medium">{clientName(n.clientId)}</TableCell>
                    <TableCell>{country(n.country)}</TableCell>
                    <TableCell>
                      <div className="flex flex-wrap gap-1.5">
                        {n.docs.map((d) => (
                          <span key={d.key} className="inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-xs"><FileText className="h-3 w-3 text-muted-foreground" />{DOC_LABEL[d.key]}</span>
                        ))}
                      </div>
                    </TableCell>
                    <TableCell className="whitespace-nowrap text-xs text-muted-foreground">{formatDate(n.boughtAt)}</TableCell>
                    <TableCell>
                      <div className="flex items-center gap-1.5">
                        <Button size="sm" className="h-8 gap-1 text-xs" disabled={!can(PERMS.control)} onClick={() => doApprove(n)}><CheckCircle2 className="h-3 w-3" />اعتماد</Button>
                        <Button size="sm" variant="outline" className="h-8 gap-1 text-xs text-destructive" disabled={!can(PERMS.control)} onClick={() => setRejecting(n)}><XCircle className="h-3 w-3" />رفض</Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-3"><CardTitle className="text-base">بانتظار العميل ({waiting.length})</CardTitle></CardHeader>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>{['الرقم', 'العميل', 'الحالة', 'ملاحظة'].map((h) => <TableHead key={h} className="text-start">{h}</TableHead>)}</TableRow>
            </TableHeader>
            <TableBody>
              {waiting.map((n) => (
                <TableRow key={n.id}>
                  <TableCell><bdi dir="ltr" className="font-mono">{n.e164}</bdi></TableCell>
                  <TableCell>{clientName(n.clientId)}</TableCell>
                  <TableCell><NumStatus status={n.status} /></TableCell>
                  <TableCell className="text-xs text-muted-foreground">{n.status === 'pending_payment' ? 'اعتُمدت المستندات، بانتظار دفع الشهر الأول' : n.rejectReason ?? 'لم يرفع المستندات بعد'}</TableCell>
                </TableRow>
              ))}
              {waiting.length === 0 && <TableRow><TableCell colSpan={4} className="py-6 text-center text-sm text-muted-foreground">لا شيء.</TableCell></TableRow>}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <ReasonDialog
        open={!!rejecting}
        onOpenChange={(o) => !o && setRejecting(null)}
        title="رفض المستندات"
        description={rejecting ? <>سيُطلب من {clientName(rejecting.clientId)} رفع المستندات من جديد للرقم <b dir="ltr">{rejecting.e164}</b>، ويرى السبب.</> : undefined}
        confirmLabel="تأكيد الرفض"
        onConfirm={(r) => { if (rejecting) { reject(rejecting.id, r); showToast('تم رفض المستندات'); } }}
      />
    </div>
  );
}
