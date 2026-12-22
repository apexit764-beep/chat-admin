import { useMemo } from 'react';
import { Banknote, Bot, Percent, Receipt, Timer, TrendingUp } from 'lucide-react';
import { Bar, BarChart, CartesianGrid, Cell, Legend, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { StatCard } from '@components/ui';
import { KIND_LABEL, chargeCost, monthTotals, useNumbersAdminStore, usd, type ChargeKind } from '@/store/useNumbersAdminStore';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { useClientName } from './shared';

const COLORS = ['#2563eb', '#7c3aed', '#0891b2', '#f59e0b', '#e11d48', '#10b981'];
const mmss = (s: number): string => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}`;
const MONTHS = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];

export function ReportsTab(): JSX.Element {
  const charges = useNumbersAdminStore((s) => s.charges);
  const pricing = useNumbersAdminStore((s) => s.pricing);
  const clientName = useClientName();

  const data = useMemo(() => {
    const now = new Date();
    const monthsArr = Array.from({ length: 6 }, (_, i) => {
      const d = new Date(now.getFullYear(), now.getMonth() - (5 - i), 1);
      const t = monthTotals(charges, d.getTime(), new Date(d.getFullYear(), d.getMonth() + 1, 1).getTime());
      return { name: MONTHS[d.getMonth()], revenue: +t.revenue.toFixed(2), cost: +t.cost.toFixed(2), profit: +(t.revenue - t.cost).toFixed(2) };
    });
    const cur = monthsArr[5];
    const byKind = (['rental', 'call_in', 'call_out', 'sms_out', 'ai_call'] as ChargeKind[]).map((k) => {
      const list = charges.filter((c) => c.kind === k);
      const recProfit = list.reduce((a, c) => a + (c.recording ? c.recording.clientUsd - c.recording.twilioUsd : 0), 0);
      const profit = list.reduce((a, c) => a + (c.clientUsd - chargeCost(c)), 0) - recProfit;
      return { name: KIND_LABEL[k], value: +profit.toFixed(2) };
    });
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1).getTime();
    const aiMonth = charges.filter((c) => c.kind === 'ai_call' && new Date(c.at).getTime() >= monthStart);
    const aiMinutes = aiMonth.reduce((a, c) => a + (c.ai?.minutes ?? 0), 0);
    const aiAvgSec = aiMonth.length ? aiMonth.reduce((a, c) => a + (c.durationSec ?? 0), 0) / aiMonth.length : 0;
    const recording = +charges.reduce((a, c) => a + (c.recording ? c.recording.clientUsd - c.recording.twilioUsd : 0), 0).toFixed(2);
    byKind.push({ name: 'تسجيل المكالمات', value: recording });
    const byCountry = new Map<string, number>();
    charges.forEach((c) => byCountry.set(c.country, (byCountry.get(c.country) ?? 0) + (c.clientUsd - chargeCost(c))));
    const countryRows = [...byCountry.entries()]
      .map(([code, v]) => ({ name: pricing.countries.find((x) => x.code === code)?.nameAr ?? code, value: +v.toFixed(2) }))
      .sort((a, b) => b.value - a.value)
      .slice(0, 8);
    const byClient = new Map<string, { revenue: number; profit: number }>();
    charges.forEach((c) => {
      const x = byClient.get(c.clientId) ?? { revenue: 0, profit: 0 };
      x.revenue += c.clientUsd;
      x.profit += c.clientUsd - chargeCost(c);
      byClient.set(c.clientId, x);
    });
    const top = [...byClient.entries()].map(([id, v]) => ({ id, ...v })).sort((a, b) => b.revenue - a.revenue).slice(0, 8);
    return { months: monthsArr, cur, byKind: byKind.filter((x) => x.value > 0), countryRows, top, aiMinutes, aiAvgSec, aiCalls: aiMonth.length };
  }, [charges, pricing]);

  const effMargin = data.cur.cost ? Math.round(((data.cur.revenue - data.cur.cost) / data.cur.cost) * 100) : 0;

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="إيراد هذا الشهر" value={usd(data.cur.revenue)} icon={<Banknote className="h-4 w-4" />} iconBg="bg-primary/10" iconColor="text-primary" />
        <StatCard label="التكلفة هذا الشهر (Twilio وElevenLabs)" value={usd(data.cur.cost)} icon={<Receipt className="h-4 w-4" />} iconBg="bg-warning/15" iconColor="text-warning" />
        <StatCard label="ربحك هذا الشهر" value={usd(data.cur.profit)} icon={<TrendingUp className="h-4 w-4" />} iconBg="bg-success/15" iconColor="text-success" />
        <StatCard label="نسبة المكسب الفعلية" value={`${effMargin}%`} icon={<Percent className="h-4 w-4" />} iconBg="bg-info/15" iconColor="text-info" />
      </div>
      <div className="grid grid-cols-2 gap-3">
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
                  <Bar dataKey="cost" name="تكلفة Twilio" fill="#f59e0b" radius={[4, 4, 0, 0]} />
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
