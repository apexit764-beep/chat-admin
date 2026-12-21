import { ClipboardCheck, FileText, RefreshCw } from 'lucide-react';
import { useUIStore } from '@/store/useUIStore';
import { DOC_LABEL, PERMS, TYPE_LABEL, useCan, useNumbersAdminStore } from '@/store/useNumbersAdminStore';
import { formatDate } from '@/utils/format';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { NumStatus, useClientName } from './shared';

/**
 * Documents status. Twilio reviews the documents (regulatory bundles), so the admin
 * only follows the status that comes back: there is no approve or reject here.
 */
export function ReviewTab(): JSX.Element {
  const numbers = useNumbersAdminStore((s) => s.numbers);
  const pricing = useNumbersAdminStore((s) => s.pricing);
  const sync = useNumbersAdminStore((s) => s.syncDocs);
  const showToast = useUIStore((s) => s.showToast);
  const can = useCan();
  const clientName = useClientName();

  const queue = numbers.filter((n) => n.status === 'in_review');
  const waiting = numbers.filter((n) => n.status === 'pending_docs' || n.status === 'pending_payment');
  const country = (code: string): string => pricing.countries.find((c) => c.code === code)?.nameAr ?? code;

  const doSync = (): void => {
    const n = sync();
    showToast(n ? `Twilio اعتمدت مستندات ${n} رقم` : 'لا توجد تغييرات جديدة من Twilio', n ? 'success' : 'info');
  };

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader className="pb-3">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <CardTitle className="flex items-center gap-2 text-base"><ClipboardCheck className="h-4 w-4 text-primary" />قيد مراجعة Twilio ({queue.length})</CardTitle>
              <p className="mt-1 text-xs text-muted-foreground">
                العميل يرفع المستندات المطلوبة للدولة، وتُرسل إلى Twilio وهي التي تراجعها وتعتمدها أو ترفضها. تصل الحالة تلقائيًا، ولا يوجد اعتماد أو رفض من الأدمن.
              </p>
            </div>
            <Button variant="outline" size="sm" className="h-9 gap-1.5" disabled={!can(PERMS.control)} onClick={doSync}>
              <RefreshCw className="h-4 w-4" />
              تحديث الحالات من Twilio
            </Button>
          </div>
        </CardHeader>
        <CardContent className="p-0">
          {queue.length === 0 ? (
            <p className="p-8 text-center text-sm text-muted-foreground">لا توجد مستندات قيد مراجعة Twilio.</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>{['الرقم', 'العميل', 'الدولة', 'المستندات المرسلة', 'أُرسلت في', 'الحالة'].map((h) => <TableHead key={h} className="text-start">{h}</TableHead>)}</TableRow>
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
                    <TableCell><Badge variant="warning">بانتظار Twilio</Badge></TableCell>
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
                  <TableCell className="text-xs text-muted-foreground">{n.status === 'pending_payment' ? 'اعتمدت Twilio المستندات، بانتظار دفع الشهر الأول' : n.rejectReason ?? 'لم يرفع المستندات بعد'}</TableCell>
                </TableRow>
              ))}
              {waiting.length === 0 && <TableRow><TableCell colSpan={4} className="py-6 text-center text-sm text-muted-foreground">لا شيء.</TableCell></TableRow>}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}
