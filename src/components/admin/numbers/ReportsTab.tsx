import { useMemo } from 'react';
import { AlertTriangle, Banknote, Bot, FileClock, Percent, PhoneCall, Receipt, Timer, TrendingUp, UserX, Users } from 'lucide-react';
import { Bar, BarChart, CartesianGrid, Cell, Legend, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { StatCard } from '@components/ui';
import { chargeCost, internalCallsBadge, monthTotals, paymentTotals, useNumbersAdminStore, usd, type Charge } from '@/store/useNumbersAdminStore';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { useClientName } from './shared';

const COLORS = ['#2563eb', '#7c3aed', '#0891b2', '#f59e0b', '#e11d48', '#10b981'];
const mmss = (s: number): string => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}`;
const MONTHS = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];

/** what each part of a movement earns: the line, the assistant and the recording */
const lineProfit = (c: Charge): number => c.clientUsd - (c.ai?.clientUsd ?? 0) - (c.recording?.clientUsd ?? 0) - (c.providerUsd - (c.recording?.providerUsd ?? 0));
const aiProfit = (c: Charge): number => (c.ai ? c.ai.clientUsd - c.ai.providerUsd : 0);
const recProfit = (c: Charge): number => (c.recording ? c.recording.clientUsd - c.recording.providerUsd : 0);

export function ReportsTab(): JSX.Element {
  const charges = useNumbersAdminStore((s) => s.charges);
  const payments = useNumbersAdminStore((s) => s.payments);
  const numbers = useNumbersAdminStore((s) => s.numbers);
  const pricing = useNumbersAdminStore((s) => s.pricing);
  const internalClients = useNumbersAdminStore((s) => s.internalClients);
  const internalPrice = useNumbersAdminStore((s) => s.internalCalls.monthlyUsd);
  const clientName = useClientName();

  const data = useMemo(() => {
    const now = new Date();
    const monthsArr = Array.from({ length: 6 }, (_, i) => {
      const d = new Date(now.getFullYear(), now.getMonth() - (5 - i), 1);
      const from = d.getTime();
      const to = new Date(d.getFullYear(), d.getMonth() + 1, 1).getTime();
      const t = monthTotals(charges, from, to);
      const p = paymentTotals(payments, from, to);
      const revenue = t.revenue + p.revenue;
      const cost = t.cost + p.cost;
      return { name: MONTHS[d.getMonth()], revenue: +revenue.toFixed(2), cost: +cost.toFixed(2), profit: +(revenue - cost).toFixed(2) };
    });
    const cur = monthsArr[5];
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1).getTime();
    const sum = (list: Charge[], f: (c: Charge) => number): number => list.reduce((a, c) => a + f(c), 0);
    const subs = payments.reduce((a, p) => a + (p.usd - p.costUsd), 0);
    const byKind = [
      { name: 'الاشتراك الشهري', value: +subs.toFixed(2) },
      { name: 'مكالمات واردة', value: +sum(charges.filter((c) => c.kind === 'call_in'), lineProfit).toFixed(2) },
      { name: 'مكالمات صادرة', value: +sum(charges.filter((c) => c.kind === 'call_out'), lineProfit).toFixed(2) },
      { name: 'رسائل', value: +sum(charges.filter((c) => c.kind === 'sms_out' || c.kind === 'sms_in'), lineProfit).toFixed(2) },
      { name: 'المساعد الصوتي', value: +sum(charges, aiProfit).toFixed(2) },
      { name: 'تسجيل المكالمات', value: +sum(charges, recProfit).toFixed(2) },
    ];
    const aiMonth = charges.filter((c) => c.ai && new Date(c.at).getTime() >= monthStart);
    const aiMinutes = aiMonth.reduce((a, c) => a + (c.ai?.minutes ?? 0), 0);
    const aiAvgSec = aiMonth.length ? aiMonth.reduce((a, c) => a + (c.durationSec ?? 0), 0) / aiMonth.length : 0;
    const byCountry = new Map<string, number>();
    charges.forEach((c) => byCountry.set(c.country, (byCountry.get(c.country) ?? 0) + (c.clientUsd - chargeCost(c))));
    const countryRows = [...byCountry.entries()]
      .map(([code, v]) => ({ name: pricing.countries.find((x) => x.code === code)?.nameAr ?? code, value: +v.toFixed(2) }))
      .sort((a, b) => b.value - a.value)
      .slice(0, 8);
    const byClient = new Map<string, { revenue: number; profit: number }>();
    const add = (id: string, revenue: number, profit: number): void => {
      const x = byClient.get(id) ?? { revenue: 0, profit: 0 };
      x.revenue += revenue;
      x.profit += profit;
      byClient.set(id, x);
    };
    charges.forEach((c) => add(c.clientId, c.clientUsd, c.clientUsd - chargeCost(c)));
    payments.forEach((p) => add(p.clientId, p.usd, p.usd - p.costUsd));
    const top = [...byClient.entries()].map(([id, v]) => ({ id, ...v })).sort((a, b) => b.revenue - a.revenue).slice(0, 8);
    const failed = numbers.filter((n) => n.status === 'payment_failed').length;
    const ended = numbers.filter((n) => n.status === 'ended').length;
    const awaitingDocs = numbers.filter((n) => n.status === 'pending_docs' || n.status === 'in_review').length;
    const allBusy = charges.filter((c) => c.via === 'allBusy' && new Date(c.at).getTime() >= monthStart).length;
    const internalActive = Object.values(internalClients).filter((e) => internalCallsBadge(e) !== 'off' && new Date(e.until).getTime() >= now.getTime()).length;
    return { months: monthsArr, cur, byKind: byKind.filter((x) => x.value > 0), countryRows, top, aiMinutes, aiAvgSec, aiCalls: aiMonth.length, failed, ended, awaitingDocs, allBusy, internalActive };
  }, [charges, payments, numbers, pricing, internalClients]);

  const effMargin = data.cur.cost ? Math.round(((data.cur.revenue - data.cur.cost) / data.cur.cost) * 100) : 0;

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="إيراد هذا الشهر" value={usd(data.cur.revenue)} icon={<Banknote className="h-4 w-4" />} iconBg="bg-primary/10" iconColor="text-primary" />
        <StatCard label="التكلفة هذا الشهر (المزوّدون وElevenLabs)" value={usd(data.cur.cost)} icon={<Receipt className="h-4 w-4" />} iconBg="bg-warning/15" iconColor="text-warning" />
        <StatCard label="ربحك هذا الشهر" value={usd(data.cur.profit)} icon={<TrendingUp className="h-4 w-4" />} iconBg="bg-success/15" iconColor="text-success" />
        <StatCard label="نسبة المكسب الفعلية" value={`${effMargin}%`} icon={<Percent className="h-4 w-4" />} iconBg="bg-info/15" iconColor="text-info" />
      </div>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="أرقام فشل دفعها هذا الشهر" value={String(data.failed)} icon={<AlertTriangle className="h-4 w-4" />} iconBg="bg-destructive/10" iconColor="text-destructive" />
        <StatCard label="أرقام انتهى اشتراكها" value={String(data.ended)} icon={<UserX className="h-4 w-4" />} iconBg="bg-warning/15" iconColor="text-warning" />
        <StatCard label="أرقام بانتظار المستندات" value={String(data.awaitingDocs)} icon={<FileClock className="h-4 w-4" />} iconBg="bg-info/15" iconColor="text-info" />
        <StatCard label="مكالمات «جميع الموظفين مشغولون» هذا الشهر" value={String(data.allBusy)} icon={<PhoneCall className="h-4 w-4" />} iconBg="bg-primary/10" iconColor="text-primary" />
      </div>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="عملاء المكالمات الداخلية" value={String(data.internalActive)} icon={<Users className="h-4 w-4" />} iconBg="bg-primary/10" iconColor="text-primary" />
        <StatCard label="إيراد المكالمات الداخلية الشهري" value={usd(data.internalActive * internalPrice)} icon={<Banknote className="h-4 w-4" />} iconBg="bg-success/15" iconColor="text-success" />
        <StatCard label="دقائق المساعد هذا الشهر" value={data.aiMinutes.toLocaleString('en-US')} icon={<Bot className="h-4 w-4" />} iconBg="bg-primary/10" iconColor="text-primary" />
        <StatCard label="متوسط مدة مكالمة المساعد" value={data.aiCalls ? mmss(data.aiAvgSec) : '—'} icon={<Timer className="h-4 w-4" />} iconBg="bg-info/15" iconColor="text-info" />
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader className="pb-3"><CardTitle className="text-base">الإيراد والتكلفة والربح (آخر 6 أشهر)</CardTitle></CardHeader>
          <CardContent>
            <div className="h-64" dir="ltr">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data.months} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="name" tickLine={false} axisLine={false} fontSize={11} />
                  <YAxis tickLine={false} axisLine={false} width={44} fontSize={11} />
                  <Tooltip formatter={(v: number) => usd(v)} />
                  <Legend />
                  <Bar dataKey="revenue" name="الإيراد" fill="#2563eb" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="cost" name="التكلفة" fill="#f59e0b" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="profit" name="الربح" fill="#10b981" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-3"><CardTitle className="text-base">الربح حسب البند</CardTitle></CardHeader>
          <CardContent>
            <div className="h-44" dir="ltr">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie isAnimationActive={false} data={data.byKind} dataKey="value" nameKey="name" innerRadius={40} outerRadius={70} paddingAngle={2}>
                    {data.byKind.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
                  </Pie>
                  <Tooltip formatter={(v: number) => usd(v)} />
                </PieChart>
              </ResponsiveContainer>
            </div>
            <ul className="mt-2 space-y-1 text-xs">
              {data.byKind.map((p, i) => (
                <li key={p.name} className="flex items-center justify-between">
                  <span className="flex items-center gap-2"><span className="h-2.5 w-2.5 rounded-full" style={{ background: COLORS[i % COLORS.length] }} />{p.name}</span>
                  <b dir="ltr">{usd(p.value)}</b>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader className="pb-3"><CardTitle className="text-base">الربح حسب الدولة (كل الفترة)</CardTitle></CardHeader>
          <CardContent>
            <div className="h-64" dir="ltr">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data.countryRows} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="name" tickLine={false} axisLine={false} fontSize={11} />
                  <YAxis tickLine={false} axisLine={false} width={44} fontSize={11} />
                  <Tooltip formatter={(v: number) => usd(v)} />
                  <Bar dataKey="value" name="الربح" fill="#7c3aed" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-3"><CardTitle className="text-base">أكثر العملاء استخدامًا</CardTitle></CardHeader>
          <CardContent className="p-0">
            <Table>
              <TableHeader>
                <TableRow>{['#', 'العميل', 'الإيراد', 'ربحك'].map((h) => <TableHead key={h} className="text-start">{h}</TableHead>)}</TableRow>
              </TableHeader>
              <TableBody>
                {data.top.map((c, i) => (
                  <TableRow key={c.id}>
                    <TableCell className="text-muted-foreground">{i + 1}</TableCell>
                    <TableCell className="font-medium">{clientName(c.id)}</TableCell>
                    <TableCell className="font-semibold" dir="ltr">{usd(c.revenue)}</TableCell>
                    <TableCell className="font-semibold text-emerald-700" dir="ltr">{usd(c.profit)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
