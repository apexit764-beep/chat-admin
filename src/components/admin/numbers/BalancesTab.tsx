import { useState } from 'react';
import { Gift, History, Plus, Save, Wallet, X } from 'lucide-react';
import { DataTable, Drawer, StatCard, type Column } from '@components/ui';
import { useUIStore } from '@/store/useUIStore';
import { MAX_PACKS, PERMS, balanceBadge, balanceSettingsError, totalBalance, useCan, useNumbersAdminStore, usd, type BalanceSettings, type BalanceTx, type ClientNumber } from '@/store/useNumbersAdminStore';
import { formatDate } from '@/utils/format';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { FieldHint } from '@/components/ui/field-hint';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { NumField, ReasonDialog, useClientName } from './shared';

const TX_KIND: Record<BalanceTx['kind'], string> = { topup: 'شحن', call: 'مكالمة', sms: 'رسالة' };

export function BalancesTab(): JSX.Element {
  const numbers = useNumbersAdminStore((s) => s.numbers);
  const tx = useNumbersAdminStore((s) => s.balanceTx);
  const settings = useNumbersAdminStore((s) => s.balanceSettings);
  const pricing = useNumbersAdminStore((s) => s.pricing);
  const gift = useNumbersAdminStore((s) => s.giftCredit);
  const saveSettings = useNumbersAdminStore((s) => s.saveBalanceSettings);
  const showToast = useUIStore((s) => s.showToast);
  const can = useCan();
  const clientName = useClientName();
  const canControl = can(PERMS.control);
  const canPricing = can(PERMS.pricing);

  const [giftFor, setGiftFor] = useState<ClientNumber | null>(null);
  const [txFor, setTxFor] = useState<string | null>(null);
  const [draft, setDraft] = useState<BalanceSettings>(settings);
  const [pack, setPack] = useState('');
  const [seen, setSeen] = useState(settings);
  if (seen !== settings) {
    setSeen(settings);
    setDraft(settings);
  }
  const dirty = JSON.stringify(draft) !== JSON.stringify(settings);
  const error = balanceSettingsError(draft);

  // a number has a balance from its first payment on: unpaid and ended numbers have none to show
  const live = numbers.filter((n) => n.status === 'active' || n.status === 'payment_failed');
  const flagOf = (code: string): string => pricing.countries.find((c) => c.code === code)?.flag ?? '';
  const lastTx = (id: string): string | null => tx.find((t) => t.numberId === id)?.at ?? null;
  const txOpen = txFor ? numbers.find((n) => n.id === txFor) : undefined;
  const txRows = txFor ? tx.filter((t) => t.numberId === txFor) : [];

  const columns: Column<ClientNumber>[] = [
    { key: 'client', header: 'العميل', accessor: (n) => clientName(n.clientId), cell: (n) => <span className="font-medium">{clientName(n.clientId)}</span> },
    {
      key: 'number', header: 'الرقم', accessor: (n) => n.e164,
      cell: (n) => (
        <div className="flex items-center gap-2">
          <span className="text-lg">{flagOf(n.country)}</span>
          <div>
            <bdi dir="ltr" className="font-mono text-sm font-semibold">{n.e164}</bdi>
            {n.label && <p className="text-[11px] text-muted-foreground">{n.label}</p>}
          </div>
        </div>
      ),
    },
    {
      key: 'balance', header: 'الرصيد', accessor: (n) => n.balanceUsd,
      cell: (n) => {
        const b = balanceBadge(pricing, n, settings.lowUsd);
        return (
          <div className="flex flex-wrap items-center gap-2">
            <b dir="ltr">{usd(n.balanceUsd)}</b>
            {b === 'out' && <Badge variant="destructive">نفد</Badge>}
            {b === 'low' && <Badge variant="warning" className="bg-orange-100 text-orange-700">على وشك النفاد</Badge>}
          </div>
        );
      },
    },
    {
      key: 'auto', header: 'الشحن التلقائي', accessor: (n) => (n.autoRecharge.on ? n.autoRecharge.amountUsd : 0),
      cell: (n) => (n.autoRecharge.on ? <Badge variant="success">مفعّل ({usd(n.autoRecharge.amountUsd)})</Badge> : <Badge variant="secondary">متوقف</Badge>),
    },
    { key: 'last', header: 'آخر حركة', accessor: (n) => { const l = lastTx(n.id); return l ? new Date(l).getTime() : 0; }, cell: (n) => { const l = lastTx(n.id); return <span className="text-xs text-muted-foreground">{l ? formatDate(l) : '—'}</span>; } },
    {
      key: 'act', header: '', sortable: false, align: 'end',
      cell: (n) => (
        <div className="flex items-center justify-end gap-1.5">
          <Button variant="outline" size="sm" className="h-8 gap-1 text-xs" onClick={() => setTxFor(n.id)}>
            <History className="h-3 w-3" />
            حركات الرصيد
          </Button>
          <Button variant="outline" size="sm" className="h-8 gap-1 text-xs" disabled={!canControl} onClick={() => setGiftFor(n)}>
            <Gift className="h-3 w-3" />
            رصيد مجاني
          </Button>
        </div>
      ),
    },
  ];

  const txColumns: Column<BalanceTx>[] = [
    { key: 'usd', header: 'المبلغ', accessor: (t) => t.usd, cell: (t) => <b dir="ltr" className={t.usd > 0 ? 'text-emerald-600' : 'text-destructive'}>{t.usd > 0 ? '+' : '-'}{usd(Math.abs(t.usd), 4)}</b> },
    { key: 'kind', header: 'النوع', accessor: (t) => TX_KIND[t.kind], cell: (t) => <span>{TX_KIND[t.kind]}</span> },
    { key: 'note', header: 'التفاصيل', accessor: (t) => t.note, cell: (t) => <span className="text-xs">{t.note}</span> },
    { key: 'at', header: 'الوقت', accessor: (t) => new Date(t.at).getTime(), cell: (t) => <span className="whitespace-nowrap text-xs text-muted-foreground">{formatDate(t.at)}</span> },
  ];

  const addPack = (): void => {
    const n = Number(pack);
    if (!Number.isFinite(n) || n <= 0) return showToast('مبلغ الباقة أكبر من صفر', 'error');
    if (draft.packs.includes(n)) return showToast('لا تكرّر مبلغ باقة', 'error');
    if (draft.packs.length >= MAX_PACKS) return showToast(`باقات الشحن من 1 إلى ${MAX_PACKS}`, 'error');
    setDraft((d) => ({ ...d, packs: [...d.packs, n].sort((a, b) => a - b) }));
    setPack('');
  };

  const save = (): void => {
    if (error) return showToast(error, 'error');
    const res = saveSettings(draft);
    showToast(res.ok ? (res.message ?? 'تم حفظ إعدادات الرصيد') : (res.message ?? 'تعذّر الحفظ'), res.ok ? 'success' : 'error');
  };

  return (
    <div className="space-y-4">
      <StatCard label="إجمالي أرصدة كل الأرقام" value={usd(totalBalance(numbers))} icon={<Wallet className="h-5 w-5" />} />

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">إعدادات الرصيد</CardTitle>
          <p className="text-xs text-muted-foreground">لكل رقم رصيد مستقل، منه تُخصم المكالمات والرسائل والتسجيل. الاشتراك الشهري يُدفع من البطاقة.</p>
        </CardHeader>
        <CardContent className="space-y-4">
          <div>
            <Label className="mb-2 block text-xs">باقات الشحن</Label>
            <div className="mb-2 flex flex-wrap gap-1.5">
              {draft.packs.map((p) => (
                <span key={p} className="inline-flex items-center gap-1 rounded-full bg-primary/10 px-3 py-1 text-sm font-semibold text-primary" dir="ltr">
                  ${p}
                  <button type="button" aria-label={`حذف ${p}`} disabled={!canPricing} onClick={() => setDraft((d) => ({ ...d, packs: d.packs.filter((x) => x !== p) }))}><X className="h-3 w-3" /></button>
                </span>
              ))}
            </div>
            <div className="flex items-center gap-2">
              <Input dir="ltr" inputMode="decimal" className="h-9 w-32" placeholder="مثلاً 100" value={pack} disabled={!canPricing} onChange={(e) => setPack(e.target.value.replace(/[^\d.]/g, ''))} onKeyDown={(e) => e.key === 'Enter' && addPack()} />
              <Button size="sm" variant="outline" className="h-9 gap-1" disabled={!canPricing} onClick={addPack}><Plus className="h-3.5 w-3.5" />إضافة باقة</Button>
            </div>
            <FieldHint>من 1 إلى {MAX_PACKS} باقات، بدون تكرار، وكلها بين أقل مبلغ وأكبر مبلغ.</FieldHint>
          </div>
          <div className="grid gap-4 sm:grid-cols-3">
            <div className="space-y-1.5">
              <Label className="text-xs">أقل مبلغ للشحن</Label>
              <NumField value={draft.minUsd} onChange={(v) => v !== null && setDraft((d) => ({ ...d, minUsd: v }))} suffix="$" disabled={!canPricing} className="w-32" />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs">أكبر مبلغ للشحن</Label>
              <NumField value={draft.maxUsd} onChange={(v) => v !== null && setDraft((d) => ({ ...d, maxUsd: v }))} suffix="$" disabled={!canPricing} className="w-32" />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs">حد «على وشك النفاد»</Label>
              <NumField value={draft.lowUsd} onChange={(v) => v !== null && setDraft((d) => ({ ...d, lowUsd: v }))} suffix="$" disabled={!canPricing} className="w-32" />
            </div>
          </div>
          {error && dirty && <p className="text-xs text-destructive">{error}</p>}
          <p className="rounded-lg border bg-muted/30 px-3 py-2 text-xs text-muted-foreground">
            رصيد البداية عند الشراء = بدون + أول 3 باقات، والافتراضي أول باقة.
          </p>
          <p className="rounded-lg border bg-muted/30 px-3 py-2 text-xs text-muted-foreground">
            الشحن التلقائي إعداد يضبطه العميل بنفسه ويعمل عندما ينفد الرصيد. هنا للعرض فقط.
          </p>
          <Button className="gap-2" disabled={!canPricing || !dirty || !!error} onClick={save}><Save className="h-4 w-4" />حفظ</Button>
        </CardContent>
      </Card>

      <DataTable data={live} columns={columns} rowKey={(n) => n.id} searchPlaceholder="ابحث بالعميل أو الرقم..." searchAccessor={(n) => `${clientName(n.clientId)} ${n.e164} ${n.label}`} pageSize={10} />

      <Drawer open={!!txFor} onClose={() => setTxFor(null)} side="end" width="w-[760px] max-w-full" title={txOpen ? `حركات الرصيد — ${txOpen.e164}` : 'حركات الرصيد'}>
        <div className="p-4">
          <DataTable data={txRows} columns={txColumns} rowKey={(t) => t.id} searchable={false} pageSize={20} emptyState={<p className="p-6 text-center text-sm text-muted-foreground">لا توجد حركات.</p>} />
        </div>
      </Drawer>

      <ReasonDialog
        open={!!giftFor}
        onOpenChange={(o) => !o && setGiftFor(null)}
        title="رصيد مجاني"
        description={giftFor ? <>يُضاف لرصيد الرقم <b dir="ltr">{giftFor.e164}</b> ({clientName(giftFor.clientId)}) كحركة شحن. المبلغ من 1 إلى 500 دولار.</> : undefined}
        confirmLabel="إضافة الرصيد"
        destructive={false}
        amount={{ label: 'المبلغ ($)', max: 500 }}
        onConfirm={(reason, amount) => {
          if (!giftFor || amount === undefined) return;
          const res = gift(giftFor.id, amount, reason);
          showToast(res.ok ? `تمت إضافة ${usd(amount)}` : (res.message ?? 'تعذّرت إضافة الرصيد'), res.ok ? 'success' : 'error');
        }}
      />
    </div>
  );
}
