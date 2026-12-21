import { useState } from 'react';
import { Ban, PlayCircle, Trash2 } from 'lucide-react';
import { DataTable, useConfirm, type Column } from '@components/ui';
import { useUIStore } from '@/store/useUIStore';
import { PERMS, STATUS_LABEL, TYPE_LABEL, profitPct, useCan, useNumbersAdminStore, usd, withMargin, type ClientNumber, type NumberStatus } from '@/store/useNumbersAdminStore';
import { formatDate } from '@/utils/format';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { NumStatus, ReasonDialog, useClientName } from './shared';

const ALL = 'all';

/** the row actions of one number: suspend / re-enable / release (used here and in the client tab) */
export function NumberActions({ n }: { n: ClientNumber }): JSX.Element {
  const suspend = useNumbersAdminStore((s) => s.suspend);
  const reactivate = useNumbersAdminStore((s) => s.reactivate);
  const release = useNumbersAdminStore((s) => s.release);
  const showToast = useUIStore((s) => s.showToast);
  const { confirm } = useConfirm();
  const can = useCan();
  const clientName = useClientName();
  const [dlg, setDlg] = useState<'suspend' | 'release' | null>(null);
  const ok = can(PERMS.control);
  const stop = (e: React.MouseEvent): void => e.stopPropagation();

  const doReactivate = async (): Promise<void> => {
    const yes = await confirm({ title: 'إعادة تفعيل الرقم؟', message: `${n.e164} للعميل ${clientName(n.clientId)}. يعود للعمل فورًا.`, confirmText: 'إعادة التفعيل', variant: 'info' });
    if (!yes) return;
    reactivate(n.id);
    showToast('تمت إعادة التفعيل');
  };

  return (
    <div className="flex items-center gap-1.5" onClick={stop}>
      {n.status === 'active' && (
        <Button variant="outline" size="sm" className="h-8 gap-1 text-xs text-destructive" disabled={!ok} onClick={() => setDlg('suspend')}>
          <Ban className="h-3 w-3" />
          تعليق
        </Button>
      )}
      {n.status === 'suspended' && (
        <Button variant="outline" size="sm" className="h-8 gap-1 text-xs" disabled={!ok} onClick={doReactivate}>
          <PlayCircle className="h-3 w-3" />
          إعادة تفعيل
        </Button>
      )}
      {n.status !== 'released' && (
        <Button variant="ghost" size="icon" className="h-8 w-8 text-destructive" aria-label="إلغاء الرقم" title="إلغاء الرقم" disabled={!ok} onClick={() => setDlg('release')}>
          <Trash2 className="h-3.5 w-3.5" />
        </Button>
      )}
      <ReasonDialog
        open={dlg === 'suspend'}
        onOpenChange={(o) => !o && setDlg(null)}
        title="تعليق الرقم"
        description={<>سيتوقف الرقم <b dir="ltr">{n.e164}</b> عن الاستقبال والإرسال، ويرى العميل «موقوف» والسبب.</>}
        confirmLabel="تأكيد التعليق"
        onConfirm={(r) => { suspend(n.id, r); showToast('تم تعليق الرقم'); }}
      />
      <ReasonDialog
        open={dlg === 'release'}
        onOpenChange={(o) => !o && setDlg(null)}
        title="إلغاء الرقم"
        description={<>سيُلغى الرقم <b dir="ltr">{n.e164}</b> نهائيًا ويتوقف تجديده. لا يمكن التراجع.</>}
        confirmLabel="تأكيد الإلغاء"
        onConfirm={(r) => { release(n.id, r); showToast('تم إلغاء الرقم'); }}
      />
    </div>
  );
}

export function NumbersTab(): JSX.Element {
  const numbers = useNumbersAdminStore((s) => s.numbers);
  const pricing = useNumbersAdminStore((s) => s.pricing);
  const clientName = useClientName();
  const [status, setStatus] = useState(ALL);
  const [country, setCountry] = useState(ALL);
  const [type, setType] = useState(ALL);

  const rows = numbers.filter((n) => (status === ALL || n.status === status) && (country === ALL || n.country === country) && (type === ALL || n.type === type));
  const flag = (code: string): string => pricing.countries.find((c) => c.code === code)?.flag ?? '';
  const countryName = (code: string): string => pricing.countries.find((c) => c.code === code)?.nameAr ?? code;

  const columns: Column<ClientNumber>[] = [
    { key: 'e164', header: 'الرقم', accessor: (n) => n.e164, cell: (n) => <div><bdi dir="ltr" className="font-mono text-sm font-semibold">{n.e164}</bdi><p className="text-[11px] text-muted-foreground">{n.label}</p></div> },
    { key: 'client', header: 'العميل', accessor: (n) => clientName(n.clientId), cell: (n) => <span className="font-medium">{clientName(n.clientId)}</span> },
    { key: 'country', header: 'الدولة', accessor: (n) => countryName(n.country), cell: (n) => <span className="whitespace-nowrap text-sm">{flag(n.country)} {countryName(n.country)}</span> },
    { key: 'type', header: 'النوع', accessor: (n) => n.type, cell: (n) => <Badge variant="outline">{TYPE_LABEL[n.type]}</Badge> },
    { key: 'status', header: 'الحالة', accessor: (n) => n.status, cell: (n) => (<div className="space-y-0.5"><NumStatus status={n.status} />{n.hold && <p className="max-w-[180px] text-[11px] text-red-700">{n.hold.reason}</p>}</div>) },
    {
      key: 'rent', header: 'الإيجار / شهر', accessor: (n) => n.twilioMonthlyUsd,
      cell: (n) => {
        const price = withMargin(n.twilioMonthlyUsd, n.marginPct, 2);
        return (
          <div className="whitespace-nowrap text-xs" dir="ltr">
            <b className="text-sm">{usd(price)}</b>
            <p className="text-muted-foreground">Twilio {usd(n.twilioMonthlyUsd)} · +{Math.round(profitPct(n.twilioMonthlyUsd, price))}%</p>
          </div>
        );
      },
    },
    { key: 'record', header: 'التسجيل', accessor: (n) => (n.record ? 1 : 0), cell: (n) => <Badge variant={n.record ? 'success' : 'secondary'}>{n.record ? 'مفعّل' : 'لا'}</Badge> },
    { key: 'renews', header: 'التجديد', accessor: (n) => n.renewsAt ?? '', cell: (n) => <span className="whitespace-nowrap text-xs text-muted-foreground">{n.renewsAt ? formatDate(n.renewsAt) : '—'}</span> },
    { key: 'actions', header: '', sortable: false, align: 'end', cell: (n) => <NumberActions n={n} /> },
  ];

  const countryOpts = [...new Set(numbers.map((n) => n.country))];
  return (
    <DataTable
      data={rows}
      columns={columns}
      rowKey={(n) => n.id}
      searchPlaceholder="ابحث بالرقم أو اسم العميل..."
      searchAccessor={(n) => `${n.e164} ${n.label} ${clientName(n.clientId)}`}
      pageSize={10}
      toolbar={
        <div className="flex flex-wrap items-center gap-2">
          <Select value={status} onValueChange={setStatus}>
            <SelectTrigger className="h-9 w-[160px]"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>الحالة: الكل</SelectItem>
              {(Object.keys(STATUS_LABEL) as NumberStatus[]).map((k) => <SelectItem key={k} value={k}>{STATUS_LABEL[k]}</SelectItem>)}
            </SelectContent>
          </Select>
          <Select value={country} onValueChange={setCountry}>
            <SelectTrigger className="h-9 w-[160px]"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>الدولة: الكل</SelectItem>
              {countryOpts.map((c) => <SelectItem key={c} value={c}>{countryName(c)}</SelectItem>)}
            </SelectContent>
          </Select>
          <Select value={type} onValueChange={setType}>
            <SelectTrigger className="h-9 w-[150px]"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>النوع: الكل</SelectItem>
              {(Object.keys(TYPE_LABEL) as (keyof typeof TYPE_LABEL)[]).map((k) => <SelectItem key={k} value={k}>{TYPE_LABEL[k]}</SelectItem>)}
            </SelectContent>
          </Select>
          <span className="ms-auto text-xs text-muted-foreground">{rows.length} من {numbers.length}</span>
        </div>
      }
    />
  );
}
