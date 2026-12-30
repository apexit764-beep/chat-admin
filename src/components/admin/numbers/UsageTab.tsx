import { useState } from 'react';
import { DataTable, type Column } from '@components/ui';
import { CALL_STATUS_LABEL, KIND_LABEL, PROVIDER_LABEL, VIA_LABEL, chargeCost, usd4, useNumbersAdminStore, type CallStatus, type CallVia, type Charge, type ChargeKind } from '@/store/useNumbersAdminStore';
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
  const [status, setStatus] = useState(ALL);
  const [via, setVia] = useState(ALL);
  const [country, setCountry] = useState(ALL);

  const usage = charges;
  const rows = usage.filter((c) => (kind === ALL || c.kind === kind) && (status === ALL || c.status === status) && (via === ALL || c.via === via) && (country === ALL || c.country === country));
  const cname = (code: string): string => pricing.countries.find((c) => c.code === code)?.nameAr ?? code;
  const e164 = (id: string): string => numbers.find((n) => n.id === id)?.e164 ?? '—';
  const providerName = (id: string): string => {
    const p = numbers.find((n) => n.id === id)?.provider;
    return p ? PROVIDER_LABEL[p] : 'المزوّد';
  };

  const columns: Column<Charge>[] = [
    { key: 'at', header: 'الوقت', accessor: (c) => new Date(c.at).getTime(), cell: (c) => <span className="whitespace-nowrap text-xs">{formatDate(c.at)} {formatTime(c.at)}</span> },
    { key: 'client', header: 'العميل', accessor: (c) => clientName(c.clientId), cell: (c) => <span className="font-medium">{clientName(c.clientId)}</span> },
    { key: 'number', header: 'الرقم', accessor: (c) => e164(c.numberId), cell: (c) => <bdi dir="ltr" className="font-mono text-xs">{e164(c.numberId)}</bdi> },
    { key: 'kind', header: 'النوع', accessor: (c) => c.kind, cell: (c) => <Badge variant={c.kind.startsWith('sms') ? 'secondary' : 'outline'}>{KIND_LABEL[c.kind]}</Badge> },
    {
      key: 'status', header: 'الحالة', accessor: (c) => c.status,
      cell: (c) => (
        <div className="space-y-1">
          <Badge variant={c.status === 'completed' || c.status === 'delivered' ? 'success' : c.status === 'missed' ? 'warning' : 'secondary'}>{CALL_STATUS_LABEL[c.status]}</Badge>
          {c.via && <p className="text-[11px] text-muted-foreground">{VIA_LABEL[c.via]}</p>}
        </div>
      ),
    },
    { key: 'peer', header: 'الطرف الآخر', accessor: (c) => c.peer ?? '', cell: (c) => <div><bdi dir="ltr" className="font-mono text-xs">{c.peer}</bdi><p className="text-[11px] text-muted-foreground">{cname(c.country)}</p></div> },
    { key: 'dur', header: 'المدة', accessor: (c) => c.durationSec ?? 0, cell: (c) => <span className="text-xs" dir="ltr">{c.durationSec ? mmss(c.durationSec) : '—'}</span> },
    {
      key: 'cost', header: 'التكلفة', accessor: (c) => chargeCost(c),
      cell: (c) => {
        const line = c.providerUsd - (c.recording?.providerUsd ?? 0);
        return (
          <div className="space-y-0.5 text-xs text-muted-foreground" dir="ltr">
            <p className="font-semibold text-foreground">{usd4(chargeCost(c))}</p>
            <p>{providerName(c.numberId)} (الخط) {usd4(line)}</p>
            {c.ai && <p>ElevenLabs (المساعد) {usd4(c.ai.providerUsd)}</p>}
            {c.recording && <p>تسجيل {usd4(c.recording.providerUsd)}</p>}
          </div>
        );
      },
    },
    {
      key: 'price', header: 'سعر العميل', accessor: (c) => c.clientUsd,
      cell: (c) => {
        const line = c.clientUsd - (c.ai?.clientUsd ?? 0) - (c.recording?.clientUsd ?? 0);
        return (
          <div dir="ltr" className="text-sm font-semibold">
            {usd4(c.clientUsd)}
            {(c.ai || c.recording) && (
              <p className="text-[11px] font-normal text-muted-foreground">
                خط {usd4(line)}{c.ai ? ` + مساعد ${usd4(c.ai.clientUsd)}` : ''}{c.recording ? ` + تسجيل ${usd4(c.recording.clientUsd)}` : ''}
              </p>
            )}
          </div>
        );
      },
    },
    { key: 'profit', header: 'ربحك', accessor: (c) => c.clientUsd - chargeCost(c), cell: (c) => <span className="text-sm font-semibold text-emerald-700" dir="ltr">{usd4(c.clientUsd - chargeCost(c))}</span> },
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
              {(['call_out', 'call_in', 'sms_out', 'sms_in'] as ChargeKind[]).map((k) => <SelectItem key={k} value={k}>{KIND_LABEL[k]}</SelectItem>)}
            </SelectContent>
          </Select>
          <Select value={status} onValueChange={setStatus}>
            <SelectTrigger className="h-9 w-[150px]"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>الحالة: الكل</SelectItem>
              {(['completed', 'missed', 'cancelled', 'delivered'] as CallStatus[]).map((k) => <SelectItem key={k} value={k}>{CALL_STATUS_LABEL[k]}</SelectItem>)}
            </SelectContent>
          </Select>
          <Select value={via} onValueChange={setVia}>
            <SelectTrigger className="h-9 w-[200px]"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>من ردّ: الكل</SelectItem>
              {(['staff', 'allBusy', 'voicemail', 'ivr', 'ai', 'ai_test'] as CallVia[]).map((k) => <SelectItem key={k} value={k}>{VIA_LABEL[k]}</SelectItem>)}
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
