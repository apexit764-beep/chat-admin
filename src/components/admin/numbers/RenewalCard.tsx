import { useMemo, useState } from 'react';
import { CalendarClock, Save } from 'lucide-react';
import { useUIStore } from '@/store/useUIStore';
import { PERMS, monthlyPrice, renewalError, upcomingRenewals, usd, useCan, useNumbersAdminStore, type RenewalSettings } from '@/store/useNumbersAdminStore';
import { formatDate, formatTime } from '@/utils/format';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { NumField, useClientName } from './shared';

const when = (iso: string): string => `${formatDate(iso)} · ${formatTime(iso)}`;
const same = (a: RenewalSettings, b: RenewalSettings): boolean => a.noticeDays[0] === b.noticeDays[0] && a.noticeDays[1] === b.noticeDays[1] && a.chargeHoursBefore === b.chargeHoursBefore && a.retryAfterHours === b.retryAfterHours;

/** «التجديد الشهري»: the rules of the renewal at the client, and the renewals of the next 7 days */
export function RenewalCard(): JSX.Element {
  const stored = useNumbersAdminStore((s) => s.renewal);
  const numbers = useNumbersAdminStore((s) => s.numbers);
  const pricing = useNumbersAdminStore((s) => s.pricing);
  const save = useNumbersAdminStore((s) => s.saveRenewal);
  const showToast = useUIStore((s) => s.showToast);
  const canEdit = useCan()(PERMS.pricing);
  const clientName = useClientName();

  const [draft, setDraft] = useState<RenewalSettings>(stored);
  const [seen, setSeen] = useState(stored);
  if (seen !== stored) {
    setSeen(stored);
    setDraft(stored);
  }
  const [failedOnly, setFailedOnly] = useState(false);

  const error = renewalError(draft);
  const dirty = !same(draft, stored);
  const rows = useMemo(() => upcomingRenewals(numbers, stored, 7), [numbers, stored]);
  const shown = failedOnly ? rows.filter((r) => r.status === 'payment_failed') : rows;

  const onSave = (): void => {
    if (error) return;
    const r = save(draft);
    if (!r.ok) return showToast(r.message ?? 'تعذّر الحفظ', 'error');
    showToast('تم حفظ إعدادات التجديد الشهري');
  };

  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center gap-2 text-base"><CalendarClock className="h-4 w-4 text-primary" />التجديد الشهري</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="flex flex-wrap items-end gap-5">
          <div className="space-y-1.5">
            <Label>التذكير قبل التجديد (أيام)</Label>
            <div className="flex items-center gap-2">
              <NumField value={draft.noticeDays[0]} className="w-20" disabled={!canEdit} onChange={(v) => setDraft((d) => ({ ...d, noticeDays: [v ?? 0, d.noticeDays[1]] }))} />
              <span className="text-xs text-muted-foreground">و</span>
              <NumField value={draft.noticeDays[1]} className="w-20" disabled={!canEdit} onChange={(v) => setDraft((d) => ({ ...d, noticeDays: [d.noticeDays[0], v ?? 0] }))} />
            </div>
          </div>
          <div className="space-y-1.5">
            <Label>خصم البطاقة قبل التجديد (ساعة)</Label>
            <NumField value={draft.chargeHoursBefore} className="w-28" disabled={!canEdit} onChange={(v) => setDraft((d) => ({ ...d, chargeHoursBefore: v ?? 0 }))} />
          </div>
          <div className="space-y-1.5">
            <Label>المحاولة الثانية بعد (ساعة)</Label>
            <NumField value={draft.retryAfterHours} className="w-28" disabled={!canEdit} onChange={(v) => setDraft((d) => ({ ...d, retryAfterHours: v ?? 0 }))} />
          </div>
          <Button size="sm" className="h-9 gap-1.5" disabled={!canEdit || !dirty || !!error} onClick={onSave}>
            <Save className="h-4 w-4" />
            حفظ
          </Button>
        </div>
        {error && <p className="text-xs text-destructive">{error}</p>}
        <p className="text-xs text-muted-foreground">ينتهي الاشتراك قبل موعد فوترة المزوّد، حتى لا تدفع Qhub شهرًا لم يدفعه العميل.</p>

        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h4 className="text-sm font-semibold">تجديدات الأيام السبعة القادمة</h4>
            <Button variant={failedOnly ? 'default' : 'outline'} size="sm" className="h-8" onClick={() => setFailedOnly((v) => !v)}>
              فشل الدفع
            </Button>
          </div>
          <div className="overflow-x-auto rounded-lg border">
            <Table>
              <TableHeader>
                <TableRow>
                  {['العميل', 'الرقم', 'السعر', 'موعد الخصم', 'موعد التجديد', 'التجديد التلقائي', 'الحالة'].map((h) => (
                    <TableHead key={h} className="text-start">{h}</TableHead>
                  ))}
                </TableRow>
              </TableHeader>
              <TableBody>
                {shown.length === 0 ? (
                  <TableRow><TableCell colSpan={7} className="py-6 text-center text-sm text-muted-foreground">لا توجد تجديدات</TableCell></TableRow>
                ) : (
                  shown.map(({ number: n, chargeAt, renewAt, status }) => (
                    <TableRow key={n.id}>
                      <TableCell>{clientName(n.clientId)}</TableCell>
                      <TableCell><span dir="ltr">{n.e164}</span></TableCell>
                      <TableCell><span dir="ltr">{usd(monthlyPrice(pricing, n.country, n.type))}</span></TableCell>
                      <TableCell className="whitespace-nowrap text-sm">{when(chargeAt)}</TableCell>
                      <TableCell className="whitespace-nowrap text-sm">{when(renewAt)}</TableCell>
                      <TableCell>{n.autoRenew ? <Badge variant="success">شغّال</Badge> : <Badge variant="secondary">متوقف</Badge>}</TableCell>
                      <TableCell>
                        {status === 'active' ? (
                          <Badge variant="success">مفعّل</Badge>
                        ) : (
                          <div className="space-y-0.5">
                            <Badge variant="destructive">فشل الدفع</Badge>
                            {n.retryAt && <div className="text-[11px] text-muted-foreground">المحاولة التالية: {when(n.retryAt)}</div>}
                          </div>
                        )}
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
