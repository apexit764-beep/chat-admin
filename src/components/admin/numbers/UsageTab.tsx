import { useState } from 'react';
import { DataTable, type Column } from '@components/ui';
import { KIND_LABEL, chargeCost, usd4, useNumbersAdminStore, type Charge, type ChargeKind } from '@/store/useNumbersAdminStore';
import { formatDate, formatTime } from '@/utils/format';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { fmtNum, useClientName } from './shared';

const ALL = 'all';
const mmss = (s: number): string => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

export function UsageTab(): JSX.Element {
  const charges = useNumbersAdminStore((s) => s.charges);
  const numbers = useNumbersAdminStore((s) => s.numbers);
  const pricing = useNumbersAdminStore((s) => s.pricing);
  const clientName = useClientName();
  const [kind, setKind] = useState(ALL);
  const [country, setCountry] = useState(ALL);

  const usage = charges.filter((c) => c.kind !== 'rental');
  const rows = usage.filter((c) => (kind === ALL || c.kind === kind) && (country === ALL || c.country === country));
  const cname = (code: string): string => pricing.countries.find((c) => c.code === code)?.nameAr ?? code;
  const e164 = (id: string): string => numbers.find((n) => n.id === id)?.e164 ?? '—';

  const columns: Column<Charge>[] = [
    { key: 'at', header: 'الوقت', accessor: (c) => new Date(c.at).getTime(), cell: (c) => <span className="whitespace-nowrap text-xs">{formatDate(c.at)} {formatTime(c.at)}</span> },
    { key: 'client', header: 'العميل', accessor: (c) => clientName(c.clientId), cell: (c) => <span className="font-medium">{clientName(c.clientId)}</span> },
    { key: 'number', header: 'رقم العميل', accessor: (c) => e164(c.numberId), cell: (c) => <bdi dir="ltr" className="font-mono text-xs">{e164(c.numberId)}</bdi> },
    { key: 'kind', header: 'النوع', accessor: (c) => c.kind, cell: (c) => <Badge variant={c.kind === 'ai_call' ? 'default' : c.kind === 'sms_out' ? 'secondary' : 'outline'}>{KIND_LABEL[c.kind]}</Badge> },
    { key: 'peer', header: 'الطرف الآخر', accessor: (c) => c.peer ?? '', cell: (c) => <div><bdi dir="ltr" className="font-mono text-xs">{c.peer}</bdi><p className="text-[11px] text-muted-foreground">{cname(c.country)}</p></div> },
    { key: 'dur', header: 'المدة', accessor: (c) => c.durationSec ?? 0, cell: (c) => <span className="text-xs" dir="ltr">{c.durationSec ? mmss(c.durationSec) : '—'}</span> },
    {
      key: 'cost', header: 'التكلفة', accessor: (c) => chargeCost(c),
      cell: (c) =>
        c.ai ? (
          <div className="space-y-0.5 text-xs text-muted-foreground" dir="ltr">
            <p>Twilio (الخط) {usd4(c.twilioUsd)}</p>
            <p>ElevenLabs (المساعد) {usd4(c.ai.providerUsd)}</p>
          </div>
        ) : (
          <span className="text-xs text-muted-foreground" dir="ltr">Twilio {usd4(c.twilioUsd)}</span>
        ),
    },
    {
      key: 'price', header: 'سعر العميل', accessor: (c) => c.clientUsd,
      cell: (c) => (
        <div dir="ltr" className="text-sm font-semibold">
          {usd4(c.clientUsd)}
          {c.ai ? (
            <p className="text-[11px] font-normal text-muted-foreground">
              خط {usd4(c.clientUsd - c.ai.clientUsd - (c.recording?.clientUsd ?? 0))} + مساعد {usd4(c.ai.clientUsd)}{c.recording ? ` + تسجيل ${usd4(c.recording.clientUsd)}` : ''}
            </p>
          ) : (
            c.recording && <p className="text-[11px] font-normal text-muted-foreground">شامل التسجيل {usd4(c.recording.clientUsd)}</p>
          )}
        </div>
      ),
    },
    { key: 'profit', header: 'ربحك', accessor: (c) => c.clientUsd - chargeCost(c), cell: (c) => <span className="text-sm font-semibold text-emerald-700" dir="ltr">+{usd4(c.clientUsd - chargeCost(c))}</span> },
  ];

  const total = rows.reduce((a, c) => ({ rev: a.rev + c.clientUsd, cost: a.cost + chargeCost(c) }), { rev: 0, cost: 0 });
  return (
    <DataTable
      data={rows}
      columns={columns}
      rowKey={(c) => c.id}
      searchPlaceholder="ابحث بالعميل أو الرقم..."
      searchAccessor={(c) => `${clientName(c.clientId)} ${e164(c.numberId)} ${c.peer ?? ''}`}
      pageSize={10}
      toolbar={
        <div className="flex flex-wrap items-center gap-2">
          <Select value={kind} onValueChange={setKind}>
            <SelectTrigger className="h-9 w-[160px]"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>النوع: الكل</SelectItem>
              {(['call_in', 'call_out', 'sms_out', 'ai_call'] as ChargeKind[]).map((k) => <SelectItem key={k} value={k}>{KIND_LABEL[k]}</SelectItem>)}
            </SelectContent>
          </Select>
          <Select value={country} onValueChange={setCountry}>
            <SelectTrigger className="h-9 w-[170px]"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>الدولة: الكل</SelectItem>
              {[...new Set(usage.map((c) => c.country))].map((c) => <SelectItem key={c} value={c}>{cname(c)}</SelectItem>)}
            </SelectContent>
          </Select>
          <span className="ms-auto text-xs text-muted-foreground">
            {fmtNum(rows.length)} عملية · إيراد <b dir="ltr">{usd4(total.rev)}</b> · تكلفة <b dir="ltr">{usd4(total.cost)}</b> · ربح <b className="text-emerald-700" dir="ltr">{usd4(total.rev - total.cost)}</b>
          </span>
        </div>
      }
    />
  );
}
