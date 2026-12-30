import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Eye, ExternalLink } from 'lucide-react';
import { DataTable, Drawer, type Column } from '@components/ui';
import { useAdminStore } from '@/store/useAdminStore';
import { STATUS_LABEL, balanceBadge, chargeCost, internalCallsBadge, isWorking, totalBalance, useNumbersAdminStore, usd, type InternalCallsBadge, type NumberStatus } from '@/store/useNumbersAdminStore';
import { avatarColor, formatDate } from '@/utils/format';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ClientNumbersTab } from './ClientNumbersTab';

const STATUS_VARIANT: Record<NumberStatus, 'success' | 'warning' | 'secondary' | 'destructive' | 'default'> = {
  active: 'success',
  pending_docs: 'warning',
  in_review: 'default',
  pending_payment: 'warning',
  payment_failed: 'destructive',
  ended: 'secondary',
};
const STATUS_ORDER: NumberStatus[] = ['active', 'payment_failed', 'pending_payment', 'in_review', 'pending_docs', 'ended'];

interface Row {
  id: string;
  name: string;
  email: string;
  country: string;
  plan: string;
  total: number;
  byStatus: Record<NumberStatus, number>;
  /** the sum of the balances of the client's numbers (each number has its own balance) */
  balance: number;
  /** a working number whose balance is below one outbound minute */
  hasOut: boolean;
  /** numbers the voice assistant answers (live), and whether the admin stopped it for this client */
  ai: number;
  aiStopped: boolean;
  internal: InternalCallsBadge;
  internalUntil: string | null;
  spend: number;
  profit: number;
}

/** one row per client (general data), and a view of the numbers it bought */
export function ClientsTab(): JSX.Element {
  const clients = useAdminStore((s) => s.clients);
  const plans = useAdminStore((s) => s.plans);
  const numbers = useNumbersAdminStore((s) => s.numbers);
  const charges = useNumbersAdminStore((s) => s.charges);
  const pricing = useNumbersAdminStore((s) => s.pricing);
  const internalClients = useNumbersAdminStore((s) => s.internalClients);
  const lowUsd = useNumbersAdminStore((s) => s.balanceSettings.lowUsd);
  const voiceStops = useNumbersAdminStore((s) => s.voiceStops);
  const [openId, setOpenId] = useState<string | null>(null);

  const rows = useMemo<Row[]>(() => {
    const since = new Date(new Date().getFullYear(), new Date().getMonth(), 1).getTime();
    const ids = [...new Set(numbers.map((n) => n.clientId))];
    return ids.flatMap((id) => {
      const c = clients.find((x) => x.id === id);
      if (!c) return [];
      const mine = numbers.filter((n) => n.clientId === id);
      const month = charges.filter((x) => x.clientId === id && new Date(x.at).getTime() >= since);
      const byStatus: Record<NumberStatus, number> = { pending_docs: 0, in_review: 0, pending_payment: 0, active: 0, payment_failed: 0, ended: 0 };
      mine.forEach((n) => { byStatus[n.status] += 1; });
      const ic = internalClients[id];
      return [{
        id,
        name: c.companyName,
        email: c.email,
        country: c.country,
        plan: plans.find((p) => p.id === c.planId)?.nameAr ?? '—',
        total: mine.length,
        byStatus,
        balance: totalBalance(mine),
        hasOut: mine.some((n) => isWorking(n.status) && balanceBadge(pricing, n, lowUsd) === 'out'),
        ai: mine.filter((n) => n.route.kind === 'ai' && isWorking(n.status)).length,
        aiStopped: !!voiceStops[id],
        internal: internalCallsBadge(ic),
        internalUntil: ic ? ic.until : null,
        spend: month.reduce((a, x) => a + x.clientUsd, 0),
        profit: month.reduce((a, x) => a + x.clientUsd - chargeCost(x), 0),
      }];
    });
  }, [clients, plans, numbers, charges, pricing, voiceStops, internalClients, lowUsd]);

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
          {STATUS_ORDER.filter((st) => r.byStatus[st] > 0).map((st) => (
            <Badge key={st} variant={STATUS_VARIANT[st]}>{r.byStatus[st]} {STATUS_LABEL[st]}</Badge>
          ))}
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
      key: 'balance', header: 'إجمالي أرصدة الأرقام', accessor: (r) => r.balance,
      cell: (r) => (
        <div className="flex flex-wrap items-center gap-2">
          <b dir="ltr">{usd(r.balance)}</b>
          {r.hasOut && <Badge variant="destructive">يوجد رقم نفد رصيده</Badge>}
        </div>
      ),
    },
    {
      key: 'internal', header: 'المكالمات الداخلية', accessor: (r) => r.internal,
      cell: (r) => {
        const d = r.internalUntil ? formatDate(r.internalUntil) : '';
        if (r.internal === 'active') return <Badge variant="success">مفعّلة حتى {d}</Badge>;
        if (r.internal === 'ending') return <Badge variant="outline" className="border-transparent bg-orange-500 text-white">تنتهي {d}</Badge>;
        if (r.internal === 'failed') return <Badge variant="destructive">فشل الدفع</Badge>;
        return <Badge variant="secondary">غير مفعّلة</Badge>;
      },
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
            <ClientNumbersTab clientId={open.id} />
          </div>
        )}
      </Drawer>
    </>
  );
}
