import { useState } from 'react';
import { Bot } from 'lucide-react';
import { useConfirm } from '@components/ui';
import type { Plan } from '@/types';
import { useUIStore } from '@/store/useUIStore';
import {
  PERMS,
  TYPE_LABEL,
  balanceBadge,
  chargeCost,
  isWorking,
  routeLabel,
  useCan,
  useNumbersAdminStore,
  usd,
  totalBalance,
} from '@/store/useNumbersAdminStore';
import { formatDate } from '@/utils/format';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { NumberActions } from './NumberActions';
import { NumStatus, ReasonDialog } from './shared';

/** «الأرقام والاتصالات» tab of a client: its numbers (each with its own balance), spend and profit */
export function ClientNumbersTab({ clientId }: { clientId: string; plan?: Plan | undefined }): JSX.Element {
  const allNumbers = useNumbersAdminStore((s) => s.numbers);
  const allCharges = useNumbersAdminStore((s) => s.charges);
  const pricing = useNumbersAdminStore((s) => s.pricing);
  const lowUsd = useNumbersAdminStore((s) => s.balanceSettings.lowUsd);
  const stop = useNumbersAdminStore((s) => s.voiceStops[clientId]);
  const stopVoice = useNumbersAdminStore((s) => s.voiceStopClient);
  const resumeVoice = useNumbersAdminStore((s) => s.voiceResumeClient);
  const showToast = useUIStore((s) => s.showToast);
  const { confirm } = useConfirm();
  const canControl = useCan()(PERMS.control);
  const [stopOpen, setStopOpen] = useState(false);

  const numbers = allNumbers.filter((n) => n.clientId === clientId);
  const aiNumbers = numbers.filter((n) => n.route.kind === 'ai' && isWorking(n.status)).length;
  const out = numbers.some((n) => isWorking(n.status) && balanceBadge(pricing, n, lowUsd) === 'out');

  const since = new Date(new Date().getFullYear(), new Date().getMonth(), 1).getTime();
  const month = allCharges.filter((c) => c.clientId === clientId && new Date(c.at).getTime() >= since);
  const spend = month.reduce((a, c) => a + c.clientUsd, 0);
  const profit = month.reduce((a, c) => a + c.clientUsd - chargeCost(c), 0);

  const doResume = async (): Promise<void> => {
    const ok = await confirm({ title: 'إعادة تفعيل المساعد الصوتي؟', message: 'ستعود أرقام العميل التي اختار عليها المساعد للرد بالمساعد الصوتي.', confirmText: 'إعادة التفعيل', variant: 'info' });
    if (!ok) return;
    resumeVoice(clientId);
    showToast('تمت إعادة تفعيل المساعد لهذا العميل');
  };

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
        <div className="rounded-xl border p-3">
          <p className="text-xs text-muted-foreground">إجمالي أرصدة الأرقام</p>
          <div className="mt-1 flex flex-wrap items-center gap-2 text-lg font-bold" dir="ltr">
            {usd(totalBalance(numbers))}
            {out && <Badge variant="destructive">يوجد رقم نفد رصيده</Badge>}
          </div>
        </div>
        <div className="rounded-xl border p-3"><p className="text-xs text-muted-foreground">إنفاقه هذا الشهر</p><p className="mt-1 text-lg font-bold" dir="ltr">{usd(spend)}</p></div>
        <div className="rounded-xl border p-3"><p className="text-xs text-muted-foreground">ربحك منه هذا الشهر</p><p className="mt-1 text-lg font-bold text-emerald-700" dir="ltr">{usd(profit)}</p></div>
      </div>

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
                <TableRow>{['الرقم', 'النوع', 'الحالة', 'من يرد', 'الرصيد', 'الاشتراك الشهري', 'التجديد', 'التسجيل', 'الإجراءات'].map((h) => <TableHead key={h} className="text-start">{h}</TableHead>)}</TableRow>
              </TableHeader>
              <TableBody>
                {numbers.map((n) => {
                  const badge = !isWorking(n.status) ? null : balanceBadge(pricing, n, lowUsd);
                  const ai = n.route.kind === 'ai' && isWorking(n.status);
                  return (
                    <TableRow key={n.id}>
                      <TableCell>
                        <div className="flex items-center gap-1.5">
                          <span>{pricing.countries.find((c) => c.code === n.country)?.flag}</span>
                          <bdi dir="ltr" className="font-mono font-semibold">{n.e164}</bdi>
                        </div>
                        <p className="text-[11px] text-muted-foreground">{n.label}</p>
                      </TableCell>
                      <TableCell><Badge variant="outline">{TYPE_LABEL[n.type]}</Badge></TableCell>
                      <TableCell><NumStatus status={n.status} /></TableCell>
                      <TableCell className="text-xs">
                        {routeLabel(n.route)}
                        {ai && stop && <p className="mt-0.5 text-[11px] text-muted-foreground">المساعد موقوف، يرد الموظف</p>}
                      </TableCell>
                      <TableCell>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <b dir="ltr">{usd(n.balanceUsd)}</b>
                          {badge === 'out' && <Badge variant="destructive">نفد</Badge>}
                          {badge === 'low' && <Badge variant="warning">على وشك النفاد</Badge>}
                        </div>
                        {n.autoRecharge.on && <p className="mt-0.5 text-[11px] text-muted-foreground">شحن تلقائي <span dir="ltr">{usd(n.autoRecharge.amountUsd)}</span></p>}
                      </TableCell>
                      <TableCell dir="ltr" className="font-semibold">{n.monthlyUsd > 0 ? usd(n.monthlyUsd) : '—'}</TableCell>
                      <TableCell className="whitespace-nowrap text-xs">
                        {n.renewsAt && n.status !== 'ended' ? (
                          <>
                            <span className="text-muted-foreground">{formatDate(n.renewsAt)}</span>
                            <p className="mt-0.5 font-medium">{n.autoRenew ? 'تلقائي' : 'يدوي'}</p>
                          </>
                        ) : '—'}
                      </TableCell>
                      <TableCell><Badge variant={n.record ? 'success' : 'secondary'}>{n.record ? 'مفعّل' : 'لا'}</Badge></TableCell>
                      <TableCell><NumberActions n={n} /></TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
