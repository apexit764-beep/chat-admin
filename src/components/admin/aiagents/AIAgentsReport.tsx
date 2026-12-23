import { useMemo, useState } from 'react';
import { Bot, MessageSquare, Target, Trophy } from 'lucide-react';
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { StatCard } from '@components/ui';
import { useAdminStore } from '@/store/useAdminStore';
import { useAIBalanceStore } from '@/store/useAIBalanceStore';
import {
  PROVIDER_COST_PER_MILLION,
  effectiveStatuses,
  planAgentLimit,
  useAIAgentsAdminStore,
  type AIAgent,
  type AgentCostSource,
} from '@/store/useAIAgentsAdminStore';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';

const MONTHS = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
/** how much of this month's volume each of the previous months had (mock history), oldest first */
const HISTORY = [0.32, 0.46, 0.61, 0.77, 0.9, 1];
const ALL = 'all';
const num = (n: number): string => Math.round(n).toLocaleString('en-US');
const money = (n: number): string => `$${n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

interface Money {
  replies: number;
  tokens: number;
  cost: number;
  revenue: number;
  profit: number;
}
const ZERO: Money = { replies: 0, tokens: 0, cost: 0, revenue: 0, profit: 0 };

/** an employee billed from the Qhub AI balance brings revenue and cost; one on the client's own key only a count */
function moneyOf(list: AIAgent[], price: number, factor = 1): Money {
  return list.reduce<Money>((m, a) => {
    const replies = a.stats.replies * factor;
    const tokens = a.stats.tokens * factor;
    if (a.source === 'client_key') return { ...m, replies: m.replies + replies, tokens: m.tokens + tokens };
    const revenue = (tokens / 1e6) * price;
    const cost = (tokens / 1e6) * PROVIDER_COST_PER_MILLION;
    return { replies: m.replies + replies, tokens: m.tokens + tokens, cost: m.cost + cost, revenue: m.revenue + revenue, profit: m.profit + revenue - cost };
  }, ZERO);
}

/** «الموظفون الأذكياء» usage beside «المساعد الذكي»: replies, tokens, cost, revenue and profit, by month and by client */
export function AIAgentsReport(): JSX.Element {
  const agents = useAIAgentsAdminStore((s) => s.agents);
  const clients = useAdminStore((s) => s.clients);
  const plans = useAdminStore((s) => s.plans);
  const accounts = useAIBalanceStore((s) => s.accounts);
  const price = useAIBalanceStore((s) => s.settings.pricePerMillion);
  const [source, setSource] = useState<string>(ALL);

  const data = useMemo(() => {
    const scoped = agents.filter((a) => source === ALL || a.source === (source as AgentCostSource));
    const now = new Date();
    const months = HISTORY.map((f, i) => {
      const d = new Date(now.getFullYear(), now.getMonth() - (HISTORY.length - 1 - i), 1);
      const m = moneyOf(scoped, price, f);
      return { name: MONTHS[d.getMonth()], replies: Math.round(m.replies), revenue: +m.revenue.toFixed(2), cost: +m.cost.toFixed(2), profit: +m.profit.toFixed(2), tokens: Math.round(m.tokens) };
    });
    const cur = moneyOf(scoped, price);
    const byClient = [...new Set(scoped.map((a) => a.clientId))]
      .map((id) => {
        const mine = scoped.filter((a) => a.clientId === id);
        return { id, name: clients.find((c) => c.id === id)?.companyName ?? id, count: mine.length, conversations: mine.reduce((n, a) => n + a.stats.conversations, 0), m: moneyOf(mine, price), billed: mine.some((a) => a.source === 'qhub_ai') };
      })
      .sort((a, b) => b.m.replies - a.m.replies);

    // the employees that actually work: stored active and inside the plan limit
    let running = 0;
    for (const id of new Set(agents.map((a) => a.clientId))) {
      const mine = agents.filter((a) => a.clientId === id);
      const plan = plans.find((p) => p.id === clients.find((c) => c.id === id)?.planId);
      const st = effectiveStatuses(mine, planAgentLimit(plan));
      running += mine.filter((a) => st[a.id] === 'active').length;
    }
    const conversations = scoped.reduce((n, a) => n + a.stats.conversations, 0);
    const resolved = conversations ? scoped.reduce((n, a) => n + a.stats.conversations * a.stats.resolvedPct, 0) / conversations : 0;

    // the AI assistant, for the side-by-side row
    const assistantTokens = accounts.reduce((n, a) => n + a.usedMonthTokens, 0);
    const assistant: Money = { replies: 0, tokens: assistantTokens, cost: (assistantTokens / 1e6) * PROVIDER_COST_PER_MILLION, revenue: (assistantTokens / 1e6) * price, profit: (assistantTokens / 1e6) * (price - PROVIDER_COST_PER_MILLION) };
    return { months, cur, byClient, running, conversations, resolved, assistant };
  }, [agents, clients, plans, accounts, price, source]);

  const moneyless = source === 'client_key';

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="flex items-center gap-2 text-lg font-bold"><Bot className="h-5 w-5 text-primary" />الموظفون الأذكياء</h3>
          <p className="text-xs text-muted-foreground">استهلاك الموظفين الأذكياء هذا الشهر. المصدر «API العميل» له عدد فقط، بدون تكلفة علينا.</p>
        </div>
        <Select value={source} onValueChange={setSource}>
          <SelectTrigger className="h-9 w-[190px]" aria-label="المصدر"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL}>المصدر: الكل</SelectItem>
            <SelectItem value="qhub_ai">رصيد Qhub AI</SelectItem>
            <SelectItem value="client_key">API العميل</SelectItem>
          </SelectContent>
        </Select>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="موظفون أذكياء يعملون الآن" value={data.running} icon={<Bot className="h-4 w-4" />} />
        <StatCard label="محادثات الشهر" value={num(data.conversations)} icon={<MessageSquare className="h-4 w-4" />} iconBg="bg-info/15" iconColor="text-info" />
        <StatCard label="متوسط الحل دون تحويل" value={`${Math.round(data.resolved)}%`} icon={<Target className="h-4 w-4" />} iconBg="bg-success/15" iconColor="text-success" />
        <StatCard label="أكثر عميل استخدامًا" value={data.byClient[0]?.name ?? '—'} icon={<Trophy className="h-4 w-4" />} iconBg="bg-warning/15" iconColor="text-warning" />
      </div>

      <Card>
        <CardHeader className="pb-2"><CardTitle className="text-sm">الاستهلاك مقارنة بالمساعد الذكي (هذا الشهر)</CardTitle></CardHeader>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>{['النوع', 'ردود', 'توكنز', 'تكلفة', 'إيراد', 'ربح'].map((h) => <TableHead key={h} className="text-start">{h}</TableHead>)}</TableRow>
            </TableHeader>
            <TableBody>
              <TableRow>
                <TableCell className="font-medium">المساعد الذكي</TableCell>
                <TableCell className="text-muted-foreground">—</TableCell>
                <TableCell dir="ltr">{num(data.assistant.tokens)}</TableCell>
                <TableCell dir="ltr">{money(data.assistant.cost)}</TableCell>
                <TableCell dir="ltr">{money(data.assistant.revenue)}</TableCell>
                <TableCell dir="ltr" className="font-semibold text-emerald-700">{money(data.assistant.profit)}</TableCell>
              </TableRow>
              <TableRow>
                <TableCell className="font-medium">الموظفون الأذكياء</TableCell>
                <TableCell dir="ltr">{num(data.cur.replies)}</TableCell>
                <TableCell dir="ltr">{num(data.cur.tokens)}</TableCell>
                <TableCell dir="ltr">{moneyless ? '—' : money(data.cur.cost)}</TableCell>
                <TableCell dir="ltr">{moneyless ? '—' : money(data.cur.revenue)}</TableCell>
                <TableCell dir="ltr" className="font-semibold text-emerald-700">{moneyless ? '—' : money(data.cur.profit)}</TableCell>
              </TableRow>
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader className="pb-2"><CardTitle className="text-sm">{moneyless ? 'الردود حسب الشهر' : 'الإيراد والتكلفة والربح حسب الشهر'}</CardTitle></CardHeader>
          <CardContent>
            <div className="h-[240px]" dir="ltr">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data.months}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Legend />
                  {moneyless ? (
                    <Bar isAnimationActive={false} dataKey="replies" name="ردود" fill="#2563eb" radius={[4, 4, 0, 0]} />
                  ) : (
                    <>
                      <Bar isAnimationActive={false} dataKey="revenue" name="إيراد" fill="#2563eb" radius={[4, 4, 0, 0]} />
                      <Bar isAnimationActive={false} dataKey="cost" name="تكلفة" fill="#f59e0b" radius={[4, 4, 0, 0]} />
                      <Bar isAnimationActive={false} dataKey="profit" name="ربح" fill="#10b981" radius={[4, 4, 0, 0]} />
                    </>
                  )}
                </BarChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2"><CardTitle className="text-sm">حسب الشهر</CardTitle></CardHeader>
          <CardContent className="p-0">
            <Table>
              <TableHeader>
                <TableRow>{['الشهر', 'ردود', 'توكنز', 'تكلفة', 'إيراد', 'ربح'].map((h) => <TableHead key={h} className="text-start">{h}</TableHead>)}</TableRow>
              </TableHeader>
              <TableBody>
                {[...data.months].reverse().map((m) => (
                  <TableRow key={m.name}>
                    <TableCell className="font-medium">{m.name}</TableCell>
                    <TableCell dir="ltr">{num(m.replies)}</TableCell>
                    <TableCell dir="ltr">{num(m.tokens)}</TableCell>
                    <TableCell dir="ltr">{moneyless ? '—' : money(m.cost)}</TableCell>
                    <TableCell dir="ltr">{moneyless ? '—' : money(m.revenue)}</TableCell>
                    <TableCell dir="ltr">{moneyless ? '—' : money(m.profit)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader className="pb-2"><CardTitle className="text-sm">حسب العميل</CardTitle></CardHeader>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>{['#', 'العميل', 'موظفون', 'محادثات', 'ردود', 'توكنز', 'تكلفة', 'إيراد', 'ربح'].map((h) => <TableHead key={h} className="text-start">{h}</TableHead>)}</TableRow>
            </TableHeader>
            <TableBody>
              {data.byClient.map((r, i) => (
                <TableRow key={r.id}>
                  <TableCell className="text-xs text-muted-foreground">{i + 1}</TableCell>
                  <TableCell className="font-medium">{r.name}{i < 5 && <Badge variant="secondary" className="ms-2 text-[10px]">أعلى 5</Badge>}</TableCell>
                  <TableCell>{r.count}</TableCell>
                  <TableCell dir="ltr">{num(r.conversations)}</TableCell>
                  <TableCell dir="ltr">{num(r.m.replies)}</TableCell>
                  <TableCell dir="ltr">{num(r.m.tokens)}</TableCell>
                  {r.billed ? (
                    <>
                      <TableCell dir="ltr">{money(r.m.cost)}</TableCell>
                      <TableCell dir="ltr">{money(r.m.revenue)}</TableCell>
                      <TableCell dir="ltr" className="font-semibold text-emerald-700">{money(r.m.profit)}</TableCell>
                    </>
                  ) : (
                    <TableCell colSpan={3} className="text-xs text-muted-foreground">API العميل: عدد فقط، بدون تكلفة علينا</TableCell>
                  )}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}
