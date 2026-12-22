import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Eye, ExternalLink } from 'lucide-react';
import { DataTable, Drawer, type Column } from '@components/ui';
import { useAdminStore } from '@/store/useAdminStore';
import { chargeCost, isLowBalance, minutePrice, useNumbersAdminStore, usd, usd4 } from '@/store/useNumbersAdminStore';
import { avatarColor } from '@/utils/format';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ClientNumbersTab } from './ClientNumbersTab';

interface Row {
  id: string;
  name: string;
  email: string;
  country: string;
  plan: string;
  total: number;
  active: number;
  suspended: number;
  waiting: number;
  balance: number;
  /** the price of one call minute on the client's active numbers */
  minute: number;
  /** numbers the voice assistant answers (live), and whether the admin stopped it for this client */
  ai: number;
  aiStopped: boolean;
  spend: number;
  profit: number;
}

/** one row per client (general data), and a view of the numbers it bought */
export function ClientsTab(): JSX.Element {
  const clients = useAdminStore((s) => s.clients);
  const plans = useAdminStore((s) => s.plans);
  const numbers = useNumbersAdminStore((s) => s.numbers);
  const charges = useNumbersAdminStore((s) => s.charges);
  const balances = useNumbersAdminStore((s) => s.balances);
  const pricing = useNumbersAdminStore((s) => s.pricing);
  const voiceStops = useNumbersAdminStore((s) => s.voiceStops);
  const [openId, setOpenId] = useState<string | null>(null);

  const rows = useMemo<Row[]>(() => {
    const since = new Date(new Date().getFullYear(), new Date().getMonth(), 1).getTime();
    const ids = [...new Set(numbers.map((n) => n.clientId))];
    return ids.flatMap((id) => {
      const c = clients.find((x) => x.id === id);
      if (!c) return [];
      const mine = numbers.filter((n) => n.clientId === id && n.status !== 'released');
      const month = charges.filter((x) => x.clientId === id && new Date(x.at).getTime() >= since);
      return [{
        id,
        name: c.companyName,
        email: c.email,
        country: c.country,
        plan: plans.find((p) => p.id === c.planId)?.nameAr ?? '—',
        total: mine.length,
        active: mine.filter((n) => n.status === 'active').length,
        suspended: mine.filter((n) => n.status === 'suspended').length,
        waiting: mine.filter((n) => n.status === 'in_review' || n.status === 'pending_docs' || n.status === 'pending_payment').length,
        balance: balances[id] ?? 0,
        minute: minutePrice(pricing, numbers, id),
        ai: mine.filter((n) => n.answeredBy === 'ai' && (n.status === 'active' || n.status === 'suspended')).length,
        aiStopped: !!voiceStops[id],
        spend: month.reduce((a, x) => a + x.clientUsd, 0),
        profit: month.reduce((a, x) => a + x.clientUsd - chargeCost(x), 0),
      }];
    });
  }, [clients, plans, numbers, charges, balances, pricing, voiceStops]);

  const columns: Column<Row>[] = [
    {
      key: 'name', header: 'العميل', accessor: (r) => r.name,
      cell: (r) => (
        <div className="flex min-w-0 items-center gap-3">
          <Avatar className="h-8 w-8">
            <AvatarFallback className={`text-xs font-bold ${avatarColor(r.name)}`}>{r.name.trim().charAt(0)}</AvatarFallback>
          </Avatar>
          <div className="min-w-0">
            <p className="truncate font-semibold">{r.name}</p>
            <p className="truncate text-xs text-muted-foreground">{r.email}</p>
          </div>
        </div>
      ),
    },
    { key: 'plan', header: 'الباقة', accessor: (r) => r.plan, cell: (r) => <Badge variant="outline">{r.plan}</Badge> },
    { key: 'country', header: 'الدولة', accessor: (r) => r.country, cell: (r) => <span className="whitespace-nowrap text-sm">{r.country}</span>, hideOn: 'lg' },
    {
      key: 'numbers', header: 'الأرقام', accessor: (r) => r.total,
      cell: (r) => (
        <div className="flex flex-wrap items-center gap-1.5">
          <b>{r.total}</b>
          {r.active > 0 && <Badge variant="success">{r.active} مفعّل</Badge>}
          {r.waiting > 0 && <Badge variant="warning">{r.waiting} معلّق</Badge>}
          {r.suspended > 0 && <Badge variant="destructive">{r.suspended} موقوف</Badge>}
        </div>
      ),
    },
    {
      key: 'voice', header: 'المساعد الصوتي', accessor: (r) => (r.aiStopped ? -1 : r.ai),
      cell: (r) =>
        r.aiStopped ? (
          <Badge variant="destructive">أوقفته الإدارة</Badge>
        ) : r.ai > 0 ? (
          <Badge variant="default">مفعّل على {r.ai} رقم</Badge>
        ) : (
          <span className="text-muted-foreground">—</span>
        ),
    },
    {
      key: 'balance', header: 'رصيد الاتصالات', accessor: (r) => r.balance,
      cell: (r) => (
        <div className="flex items-center gap-2" dir="ltr">
          <b>{usd(r.balance)}</b>
          {isLowBalance(r.balance, r.minute) && <Badge variant="warning" title={`أقل من سعر دقيقة مكالمة (${usd4(r.minute)})`}>أقل من سعر الدقيقة</Badge>}
        </div>
      ),
    },
    { key: 'spend', header: 'إنفاقه هذا الشهر', accessor: (r) => r.spend, cell: (r) => <span dir="ltr">{usd(r.spend)}</span>, hideOn: 'md' },
    { key: 'profit', header: 'ربحك هذا الشهر', accessor: (r) => r.profit, cell: (r) => <span className="font-semibold text-emerald-700" dir="ltr">{usd(r.profit)}</span>, hideOn: 'md' },
    {
      key: 'view', header: '', sortable: false, align: 'end',
      cell: (r) => (
        <Button variant="outline" size="sm" className="h-8 gap-1 text-xs" onClick={(e) => { e.stopPropagation(); setOpenId(r.id); }}>
          <Eye className="h-3 w-3" />
          عرض الأرقام
        </Button>
      ),
    },
  ];

  const open = rows.find((r) => r.id === openId);
  const client = clients.find((c) => c.id === openId);
  const plan = plans.find((p) => p.id === client?.planId);

  return (
    <>
      <DataTable
        data={rows}
        columns={columns}
        rowKey={(r) => r.id}
        searchPlaceholder="ابحث باسم العميل أو بريده..."
        searchAccessor={(r) => `${r.name} ${r.email} ${r.country}`}
        pageSize={10}
        onRowClick={(r) => setOpenId(r.id)}
      />
      <Drawer open={!!open} onClose={() => setOpenId(null)} side="end" width="w-[900px] max-w-full" title={open ? `أرقام ${open.name}` : ''}>
        {open && (
          <div className="space-y-4">
            <Link to={`/clients/${open.id}`} className="inline-flex items-center gap-1.5 text-sm font-medium text-primary hover:underline">
              <ExternalLink className="h-3.5 w-3.5" />
              فتح صفحة العميل
            </Link>
            <ClientNumbersTab clientId={open.id} plan={plan} />
          </div>
        )}
      </Drawer>
    </>
  );
}
