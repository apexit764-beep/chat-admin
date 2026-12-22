import { useState } from 'react';
import { Bot } from 'lucide-react';
import { useConfirm } from '@components/ui';
import type { Plan } from '@/types';
import { CUSTOM_LIMIT, UNLIMITED } from '@/types';
import { useUIStore } from '@/store/useUIStore';
import { PERMS, TYPE_LABEL, chargeCost, currentRent, isLowBalance, minutePrice, useCan, useNumbersAdminStore, usd, usd4 } from '@/store/useNumbersAdminStore';
import { fieldText, LIMIT_FIELDS, limitText } from '@/utils/planLimits';
import { formatDate } from '@/utils/format';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Progress } from '@/components/ui/progress';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { NumberActions } from './NumberActions';
import { NumStatus, ReasonDialog } from './shared';

/** «الأرقام والاتصالات» tab of a client: its numbers, balance and spend against the plan */
export function ClientNumbersTab({ clientId, plan }: { clientId: string; plan: Plan | undefined }): JSX.Element {
  const numbers = useNumbersAdminStore((s) => s.numbers).filter((n) => n.clientId === clientId && n.status !== 'released');
  const balance = useNumbersAdminStore((s) => s.balances[clientId]);
  const charges = useNumbersAdminStore((s) => s.charges).filter((c) => c.clientId === clientId);
  const pricing = useNumbersAdminStore((s) => s.pricing);
  const minute = minutePrice(pricing, numbers, clientId);
  const stop = useNumbersAdminStore((s) => s.voiceStops[clientId]);
  const stopVoice = useNumbersAdminStore((s) => s.voiceStopClient);
  const resumeVoice = useNumbersAdminStore((s) => s.voiceResumeClient);
  const showToast = useUIStore((s) => s.showToast);
  const { confirm } = useConfirm();
  const canControl = useCan()(PERMS.control);
  const [stopOpen, setStopOpen] = useState(false);
  const aiNumbers = numbers.filter((n) => n.answeredBy === 'ai' && (n.status === 'active' || n.status === 'suspended')).length;

  const since = new Date(new Date().getFullYear(), new Date().getMonth(), 1).getTime();
  const month = charges.filter((c) => new Date(c.at).getTime() >= since);
  const spend = month.reduce((a, c) => a + c.clientUsd, 0);
  const profit = month.reduce((a, c) => a + c.clientUsd - chargeCost(c), 0);
  const limit = plan?.limits.phoneNumbers;
  const used = numbers.filter((n) => n.status === 'active' || n.status === 'suspended').length;
  const unlimited = limit === UNLIMITED || limit === CUSTOM_LIMIT || limit === undefined;
  const pct = unlimited || !limit ? 0 : Math.min(100, Math.round((used / limit) * 100));
  const recField = LIMIT_FIELDS.find((f) => f.key === 'numbersRecording')!;

  if (!plan) return <Card><CardContent className="py-10 text-center text-sm text-muted-foreground">لا توجد باقة نشطة لهذا العميل.</CardContent></Card>;

  const doResume = async (): Promise<void> => {
    const ok = await confirm({ title: 'إعادة تفعيل المساعد الصوتي؟', message: 'ستعود أرقام العميل التي اختار عليها المساعد للرد بالمساعد الصوتي.', confirmText: 'إعادة التفعيل', variant: 'info' });
    if (!ok) return;
    resumeVoice(clientId);
    showToast('تمت إعادة تفعيل المساعد لهذا العميل');
  };

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="rounded-xl border p-3"><p className="text-xs text-muted-foreground">رصيد الاتصالات</p><p className="mt-1 flex items-center gap-2 text-lg font-bold" dir="ltr">{usd(balance ?? 0)}{isLowBalance(balance ?? 0, minute) && <Badge variant="warning" title={`أقل من سعر دقيقة مكالمة (${usd4(minute)})`}>أقل من سعر الدقيقة</Badge>}</p></div>
        <div className="rounded-xl border p-3">
          <p className="text-xs text-muted-foreground">الأرقام مقابل الباقة</p>
          <p className="mt-1 text-lg font-bold" dir="ltr">{used} <span className="text-sm font-medium text-muted-foreground">/ {limitText(limit)}</span></p>
          {!unlimited && <Progress value={pct} className={`mt-2 h-1.5 ${used > (limit ?? 0) ? '[&>div]:bg-destructive' : ''}`} />}
          {!unlimited && used > (limit ?? 0) && <p className="mt-1 text-[11px] text-destructive">تجاوز حد الباقة</p>}
        </div>
        <div className="rounded-xl border p-3"><p className="text-xs text-muted-foreground">إنفاقه هذا الشهر</p><p className="mt-1 text-lg font-bold" dir="ltr">{usd(spend)}</p></div>
        <div className="rounded-xl border p-3"><p className="text-xs text-muted-foreground">ربحك منه هذا الشهر</p><p className="mt-1 text-lg font-bold text-emerald-700" dir="ltr">{usd(profit)}</p></div>
      </div>
      <div className="rounded-xl border bg-muted/30 px-4 py-2.5 text-xs"><span className="text-muted-foreground">تسجيل المكالمات في الباقة:</span> <b>{fieldText(recField, plan.limits.numbersRecording)}</b></div>

      {(aiNumbers > 0 || stop) && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border px-4 py-3">
          <div className="flex items-center gap-2 text-sm">
            <Bot className="h-4 w-4 text-primary" />
            <span className="font-semibold">المساعد الصوتي</span>
            {stop ? (
              <>
                <Badge variant="destructive">أوقفته الإدارة</Badge>
                <span className="text-xs text-muted-foreground">السبب: {stop.reason}</span>
              </>
            ) : (
              <span className="text-xs text-muted-foreground">يرد على {aiNumbers} من أرقام العميل</span>
            )}
          </div>
          {stop ? (
            <Button variant="outline" size="sm" className="h-8 text-xs" disabled={!canControl} onClick={doResume}>إعادة تفعيل المساعد</Button>
          ) : (
            <Button variant="outline" size="sm" className="h-8 text-xs text-destructive" disabled={!canControl} onClick={() => setStopOpen(true)}>إيقاف المساعد لهذا العميل</Button>
          )}
        </div>
      )}
      <ReasonDialog
        open={stopOpen}
        onOpenChange={setStopOpen}
        title="إيقاف المساعد الصوتي لهذا العميل"
        description="ستعود أرقامه للرنين عند الموظف الاحتياطي، ويرى العميل «أوقفته الإدارة» مع السبب، ولا يستطيع تشغيله بنفسه."
        confirmLabel="تأكيد الإيقاف"
        onConfirm={(r) => { stopVoice(clientId, r); showToast('تم إيقاف المساعد لهذا العميل'); }}
      />

      <Card>
        <CardHeader className="pb-3"><CardTitle className="text-base">أرقام العميل ({numbers.length})</CardTitle></CardHeader>
        <CardContent className="p-0">
          {numbers.length === 0 ? (
            <p className="p-8 text-center text-sm text-muted-foreground">لا توجد أرقام لهذا العميل.</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>{['الرقم', 'النوع', 'الحالة', 'الإيجار / شهر (التجديد القادم)', 'التسجيل', 'التجديد', 'الإجراءات'].map((h) => <TableHead key={h} className="text-start">{h}</TableHead>)}</TableRow>
              </TableHeader>
              <TableBody>
                {numbers.map((n) => (
                  <TableRow key={n.id}>
                    <TableCell><bdi dir="ltr" className="font-mono font-semibold">{n.e164}</bdi><p className="text-[11px] text-muted-foreground">{n.label}</p></TableCell>
                    <TableCell><Badge variant="outline">{TYPE_LABEL[n.type]}</Badge></TableCell>
                    <TableCell>
                      <NumStatus status={n.status} />
                      {n.hold && <p className="mt-0.5 max-w-[170px] text-[11px] text-red-700">{n.hold.reason}</p>}
                      {n.answeredBy === 'ai' && (n.status === 'active' || n.status === 'suspended') && (
                        <div className="mt-1">{stop ? <Badge variant="outline" className="text-[10px]">المساعد موقوف، يرد الموظف</Badge> : <Badge variant="default" className="gap-1 text-[10px]"><Bot className="h-3 w-3" />يرد: المساعد الصوتي</Badge>}</div>
                      )}
                    </TableCell>
                    <TableCell dir="ltr" className="font-semibold">{usd(currentRent(pricing, n).price)}</TableCell>
                    <TableCell><Badge variant={n.record ? 'success' : 'secondary'}>{n.record ? 'مفعّل' : 'لا'}</Badge></TableCell>
                    <TableCell className="whitespace-nowrap text-xs text-muted-foreground">{n.renewsAt ? formatDate(n.renewsAt) : '—'}</TableCell>
                    <TableCell><NumberActions n={n} /></TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
