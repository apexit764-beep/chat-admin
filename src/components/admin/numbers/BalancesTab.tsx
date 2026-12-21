import { useState } from 'react';
import { Gift, Plus, Save, X } from 'lucide-react';
import { DataTable, type Column } from '@components/ui';
import { useUIStore } from '@/store/useUIStore';
import { PERMS, useCan, useNumbersAdminStore, usd, type BalanceSettings } from '@/store/useNumbersAdminStore';
import { formatDate } from '@/utils/format';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { FieldHint } from '@/components/ui/field-hint';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { NumField, ReasonDialog, useClientName } from './shared';

interface Row {
  clientId: string;
  balance: number;
  numbers: number;
  last: string | null;
}

export function BalancesTab(): JSX.Element {
  const balances = useNumbersAdminStore((s) => s.balances);
  const tx = useNumbersAdminStore((s) => s.balanceTx);
  const numbers = useNumbersAdminStore((s) => s.numbers);
  const settings = useNumbersAdminStore((s) => s.balanceSettings);
  const gift = useNumbersAdminStore((s) => s.giftCredit);
  const saveSettings = useNumbersAdminStore((s) => s.saveBalanceSettings);
  const showToast = useUIStore((s) => s.showToast);
  const can = useCan();
  const clientName = useClientName();
  const canControl = can(PERMS.control);
  const canPricing = can(PERMS.pricing);

  const [giftFor, setGiftFor] = useState<string | null>(null);
  const [draft, setDraft] = useState<BalanceSettings>(settings);
  const [pack, setPack] = useState('');
  const [seen, setSeen] = useState(settings);
  if (seen !== settings) {
    setSeen(settings);
    setDraft(settings);
  }
  const dirty = JSON.stringify(draft) !== JSON.stringify(settings);

  const rows: Row[] = Object.keys(balances).map((id) => ({
    clientId: id,
    balance: balances[id],
    numbers: numbers.filter((n) => n.clientId === id && n.status !== 'released').length,
    last: tx.find((t) => t.clientId === id)?.at ?? null,
  }));

  const columns: Column<Row>[] = [
    { key: 'client', header: 'العميل', accessor: (r) => clientName(r.clientId), cell: (r) => <span className="font-medium">{clientName(r.clientId)}</span> },
    {
      key: 'balance', header: 'رصيد الاتصالات', accessor: (r) => r.balance,
      cell: (r) => (
        <div className="flex items-center gap-2" dir="ltr">
          <b>{usd(r.balance)}</b>
          {r.balance < settings.lowAlertUsd && <Badge variant="warning">منخفض</Badge>}
        </div>
      ),
    },
    { key: 'numbers', header: 'عدد الأرقام', accessor: (r) => r.numbers, cell: (r) => <span>{r.numbers}</span> },
    { key: 'last', header: 'آخر حركة', accessor: (r) => (r.last ? new Date(r.last).getTime() : 0), cell: (r) => <span className="text-xs text-muted-foreground">{r.last ? formatDate(r.last) : '—'}</span> },
    {
      key: 'act', header: '', sortable: false, align: 'end',
      cell: (r) => (
        <Button variant="outline" size="sm" className="h-8 gap-1 text-xs" disabled={!canControl} onClick={() => setGiftFor(r.clientId)}>
          <Gift className="h-3 w-3" />
          رصيد مجاني
        </Button>
      ),
    },
  ];

  const addPack = (): void => {
    const n = Number(pack);
    if (!Number.isFinite(n) || n <= 0) return showToast('مبلغ الباقة أكبر من صفر', 'error');
    if (draft.packs.includes(n)) return showToast('الباقة موجودة', 'error');
    if (draft.packs.length >= 6) return showToast('الحد الأقصى 6 باقات', 'error');
    if (n > draft.maxUsd) return showToast('مبلغ الباقة يتجاوز الحد الأقصى للشحن', 'error');
    setDraft((d) => ({ ...d, packs: [...d.packs, n].sort((a, b) => a - b) }));
    setPack('');
  };

  const save = (): void => {
    if (!(draft.minUsd > 0) || !(draft.maxUsd > draft.minUsd)) return showToast('الحد الأدنى أكبر من صفر وأقل من الأقصى', 'error');
    if (draft.packs.length === 0) return showToast('أضف باقة شحن واحدة على الأقل', 'error');
    if (draft.packs.some((p) => p < draft.minUsd || p > draft.maxUsd)) return showToast('كل الباقات بين الحد الأدنى والأقصى', 'error');
    if (!(draft.lowAlertUsd >= 0)) return showToast('حد التنبيه رقم صحيح', 'error');
    saveSettings(draft);
    showToast('تم حفظ إعدادات الرصيد');
  };

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">إعدادات شحن رصيد الاتصالات</CardTitle>
          <p className="text-xs text-muted-foreground">رصيد واحد لكل أرقام العميل، منه يُخصم الإيجار والمكالمات والرسائل والتسجيل.</p>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-wrap items-end gap-5">
            <div className="space-y-1.5"><Label>أقل مبلغ شحن</Label><NumField value={draft.minUsd} suffix="$" className="w-32" disabled={!canPricing} onChange={(v) => setDraft((d) => ({ ...d, minUsd: v ?? 0 }))} /></div>
            <div className="space-y-1.5"><Label>أعلى مبلغ شحن</Label><NumField value={draft.maxUsd} suffix="$" className="w-32" disabled={!canPricing} onChange={(v) => setDraft((d) => ({ ...d, maxUsd: v ?? 0 }))} /></div>
            <div className="space-y-1.5"><Label>تنبيه «الرصيد منخفض» تحت</Label><NumField value={draft.lowAlertUsd} suffix="$" className="w-32" disabled={!canPricing} onChange={(v) => setDraft((d) => ({ ...d, lowAlertUsd: v ?? 0 }))} /></div>
          </div>
          <div>
            <Label className="mb-2 block text-xs">باقات الشحن السريع</Label>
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
            <FieldHint>حتى 6 باقات، وكل باقة بين الحد الأدنى والأقصى. «مبلغ آخر» يبقى متاحًا للعميل بين الحدين.</FieldHint>
          </div>
          <Button className="gap-2" disabled={!canPricing || !dirty} onClick={save}><Save className="h-4 w-4" />حفظ</Button>
        </CardContent>
      </Card>

      <DataTable data={rows} columns={columns} rowKey={(r) => r.clientId} searchPlaceholder="ابحث باسم العميل..." searchAccessor={(r) => clientName(r.clientId)} pageSize={10} />

      <ReasonDialog
        open={!!giftFor}
        onOpenChange={(o) => !o && setGiftFor(null)}
        title="إضافة رصيد اتصالات مجاني"
        description={giftFor ? <>يُضاف لرصيد {clientName(giftFor)}، ويظهر في حركات رصيده بالسبب.</> : undefined}
        confirmLabel="إضافة الرصيد"
        destructive={false}
        amount={{ label: 'المبلغ ($)', max: 500 }}
        onConfirm={(reason, amount) => { if (giftFor && amount) { gift(giftFor, amount, reason); showToast(`تمت إضافة ${usd(amount)}`); } }}
      />
    </div>
  );
}
