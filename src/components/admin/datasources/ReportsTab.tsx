import { useMemo } from 'react';
import { Activity, AlertTriangle, Bot, Search } from 'lucide-react';
import { Bar, BarChart, CartesianGrid, Cell, Line, LineChart, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { StatCard } from '@components/ui';
import { PLATFORM_NAME, dailySearches, effectiveStatus, useDataSourcesStore, type SourceId } from '@/store/useDataSourcesStore';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { fmtNum, useClientName } from './shared';

const COLORS = ['#2563eb', '#7c3aed', '#0891b2', '#f59e0b', '#10b981', '#ec4899', '#64748b'];

export function ReportsTab(): JSX.Element {
  const connections = useDataSourcesStore((s) => s.connections);
  const platforms = useDataSourcesStore((s) => s.platforms);
  const privateApi = useDataSourcesStore((s) => s.privateApiEnabled);
  const clientName = useClientName();

  const stats = useMemo(() => {
    const st = connections.map((c) => effectiveStatus(c, platforms, privateApi));
    const total = connections.reduce((a, c) => a + c.searchesMonth, 0);
    const assistant = connections.reduce((a, c) => a + c.searchesByOrigin.assistant, 0);
    return {
      active: st.filter((x) => x === 'connected').length,
      errors: st.filter((x) => x === 'error').length,
      total,
      share: total ? Math.round((assistant / total) * 100) : 0,
    };
  }, [connections, platforms, privateApi]);

  const daily = useMemo(() => {
    const per = connections.map((c) => dailySearches(c, 30));
    return Array.from({ length: 30 }, (_, i) => {
      const d = new Date(Date.now() - (29 - i) * 86400000);
      return { day: `${d.getDate()}/${d.getMonth() + 1}`, count: per.reduce((a, p) => a + p[i], 0) };
    });
  }, [connections]);

  const byPlatform = useMemo(() => {
    const m = new Map<SourceId, number>();
    connections.forEach((c) => m.set(c.source, (m.get(c.source) ?? 0) + 1));
    return [...m.entries()].map(([k, v]) => ({ name: PLATFORM_NAME[k], value: v }));
  }, [connections]);

  const topClients = useMemo(() => {
    const m = new Map<string, { searches: number; conns: number; assistant: number }>();
    connections.forEach((c) => {
      const x = m.get(c.clientId) ?? { searches: 0, conns: 0, assistant: 0 };
      x.searches += c.searchesMonth;
      x.conns += 1;
      x.assistant += c.searchesByOrigin.assistant;
      m.set(c.clientId, x);
    });
    return [...m.entries()].map(([id, v]) => ({ id, ...v })).sort((a, b) => b.searches - a.searches).slice(0, 8);
  }, [connections]);

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="الربطات النشطة" value={stats.active} icon={<Activity className="h-4 w-4" />} iconBg="bg-success/15" iconColor="text-success" />
        <StatCard label="الربطات التي فيها أخطاء" value={stats.errors} icon={<AlertTriangle className="h-4 w-4" />} iconBg="bg-danger/15" iconColor="text-danger" />
        <StatCard label="عمليات البحث هذا الشهر" value={fmtNum(stats.total)} icon={<Search className="h-4 w-4" />} iconBg="bg-primary/10" iconColor="text-primary" />
        <StatCard label="نسبة البحث من المساعد" value={`${stats.share}%`} icon={<Bot className="h-4 w-4" />} iconBg="bg-info/15" iconColor="text-info" />
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader className="pb-3"><CardTitle className="text-base">عمليات البحث بالأيام (آخر 30 يومًا)</CardTitle></CardHeader>
          <CardContent>
            <div className="h-64" dir="ltr">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={daily} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="day" tickLine={false} axisLine={false} interval={4} fontSize={11} />
                  <YAxis tickLine={false} axisLine={false} width={44} fontSize={11} />
                  <Tooltip formatter={(v: number) => [fmtNum(v), 'عمليات البحث']} />
                  <Line type="monotone" dataKey="count" stroke="#2563eb" strokeWidth={2} dot={false} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-3"><CardTitle className="text-base">توزيع الربطات حسب المنصة</CardTitle></CardHeader>
          <CardContent>
            <div className="h-44" dir="ltr">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie data={byPlatform} dataKey="value" nameKey="name" innerRadius={40} outerRadius={70} paddingAngle={2}>
                    {byPlatform.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
                  </Pie>
                  <Tooltip />
                </PieChart>
              </ResponsiveContainer>
            </div>
            <ul className="mt-2 space-y-1 text-xs">
              {byPlatform.map((p, i) => (
                <li key={p.name} className="flex items-center justify-between">
                  <span className="flex items-center gap-2"><span className="h-2.5 w-2.5 rounded-full" style={{ background: COLORS[i % COLORS.length] }} />{p.name}</span>
                  <b>{p.value}</b>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader className="pb-3"><CardTitle className="text-base">أكثر العملاء استخدامًا</CardTitle></CardHeader>
          <CardContent className="p-0">
            <Table>
              <TableHeader>
                <TableRow>
                  {['#', 'العميل', 'الربطات', 'بحث / شهر', 'من المساعد'].map((h) => <TableHead key={h} className="text-start">{h}</TableHead>)}
                </TableRow>
              </TableHeader>
              <TableBody>
                {topClients.map((c, i) => (
                  <TableRow key={c.id}>
                    <TableCell className="text-muted-foreground">{i + 1}</TableCell>
                    <TableCell className="font-medium">{clientName(c.id)}</TableCell>
                    <TableCell>{c.conns}</TableCell>
                    <TableCell className="font-semibold">{fmtNum(c.searches)}</TableCell>
                    <TableCell className="text-muted-foreground">{c.searches ? Math.round((c.assistant / c.searches) * 100) : 0}%</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-3"><CardTitle className="text-base">عمليات البحث حسب المنصة</CardTitle></CardHeader>
          <CardContent>
            <div className="h-64" dir="ltr">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={(() => {
                    const m = new Map<string, number>();
                    connections.forEach((c) => m.set(PLATFORM_NAME[c.source], (m.get(PLATFORM_NAME[c.source]) ?? 0) + c.searchesMonth));
                    return [...m.entries()].map(([name, v]) => ({ name, v }));
                  })()}
                  margin={{ top: 8, right: 8, left: 0, bottom: 0 }}
                >
                  <CartesianGrid strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="name" tickLine={false} axisLine={false} fontSize={11} />
                  <YAxis tickLine={false} axisLine={false} width={44} fontSize={11} />
                  <Tooltip formatter={(v: number) => [fmtNum(v), 'عمليات البحث']} />
                  <Bar dataKey="v" fill="#7c3aed" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
