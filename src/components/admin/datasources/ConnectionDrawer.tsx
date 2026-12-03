import { Drawer } from '@components/ui';
import { KeyRound, ShieldAlert } from 'lucide-react';
import {
  DATA_TYPE_LABEL,
  METHOD_LABEL,
  ORIGIN_LABEL,
  PLATFORM_NAME,
  SUPPORT_LABEL,
  pausedReason,
  useDataSourcesStore,
  type FieldSupport,
} from '@/store/useDataSourcesStore';
import { formatDate, formatTime, timeAgo } from '@/utils/format';
import { Badge } from '@/components/ui/badge';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { ConnectionActions } from './ConnectionActions';
import { ConnStatusCell, fmtNum, useClientName } from './shared';

const SUPPORT_VARIANT: Record<FieldSupport, 'success' | 'destructive' | 'secondary'> = {
  supported: 'success',
  unsupported: 'destructive',
  unknown: 'secondary',
};

function Section({ title, children }: { title: string; children: React.ReactNode }): JSX.Element {
  return (
    <section className="space-y-2">
      <h4 className="text-sm font-bold">{title}</h4>
      {children}
    </section>
  );
}

/** the connection details: data types and field capability, sync log, the last 50 searches. Credentials never appear. */
export function ConnectionDrawer({ id, onClose }: { id: string | null; onClose: () => void }): JSX.Element {
  const c = useDataSourcesStore((s) => s.connections.find((x) => x.id === id));
  const platforms = useDataSourcesStore((s) => s.platforms);
  const privateApi = useDataSourcesStore((s) => s.privateApiEnabled);
  const clientName = useClientName();

  return (
    <Drawer open={!!id && !!c} onClose={onClose} side="end" width="w-[720px]" title={c ? `${PLATFORM_NAME[c.source]} · ${clientName(c.clientId)}` : ''}>
      {c && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
            <div><p className="text-xs text-muted-foreground">الحالة</p><div className="mt-1"><ConnStatusCell c={c} /></div></div>
            <div><p className="text-xs text-muted-foreground">طريقة الربط</p><p className="mt-1 font-medium">{METHOD_LABEL[c.method]}</p></div>
            <div><p className="text-xs text-muted-foreground">السجلات</p><p className="mt-1 font-medium">{fmtNum(c.records)}</p></div>
            <div><p className="text-xs text-muted-foreground">بحث هذا الشهر</p><p className="mt-1 font-medium">{fmtNum(c.searchesMonth)}</p></div>
          </div>

          <div className="flex items-center gap-2 rounded-xl border bg-muted/30 px-3 py-2.5 text-sm">
            <KeyRound className="h-4 w-4 text-muted-foreground" />
            <span className="text-muted-foreground">بيانات الدخول:</span>
            <code dir="ltr" className="font-medium">{c.credentialHint}</code>
            <span className="ms-auto text-xs text-muted-foreground">مخفية دائمًا، لا تُعرض ولا تُصدَّر</span>
          </div>

          {(c.hold || pausedReason(c, platforms, privateApi)) && (
            <div className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
              <div className="flex items-center gap-2 font-semibold">
                <ShieldAlert className="h-4 w-4" />
                ما يراه العميل: «موقوف من الإدارة»
              </div>
              <p className="mt-1">السبب: {pausedReason(c, platforms, privateApi)}</p>
              {c.hold && (
                <p className="mt-1 text-xs text-amber-800">
                  أوقفه {c.hold.by} في {formatDate(c.hold.at)} ({c.hold.level === 'connection' ? 'إيقاف ربط واحد' : c.hold.level === 'client' ? 'إيقاف كل ربطات العميل' : 'إيقاف كل ربطات المنصة'}). لا يستطيع العميل تفعيله بنفسه.
                </p>
              )}
            </div>
          )}
          {c.lastError && !c.hold && (
            <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-800">آخر خطأ: {c.lastError}</div>
          )}

          <ConnectionActions c={c} />

          <Section title="أنواع البيانات والحقول">
            <div className="space-y-3">
              {c.dataTypes.map((d) => (
                <div key={d.key} className="rounded-xl border p-3">
                  <b className="text-sm">{DATA_TYPE_LABEL[d.key]}</b>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {d.fields.map((f) => (
                      <span key={f.name} className="inline-flex items-center gap-1.5 rounded-lg border px-2 py-1 text-xs">
                        <code dir="ltr">{f.name}</code>
                        <Badge variant={SUPPORT_VARIANT[f.support]} className="px-1.5 py-0 text-[10px]">{SUPPORT_LABEL[f.support]}</Badge>
                      </span>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </Section>

          <Section title="سجل المزامنات">
            {c.syncLog.length === 0 ? (
              <p className="rounded-xl border border-dashed p-4 text-center text-sm text-muted-foreground">هذا الربط بـ Webhook: لا توجد مزامنات مجدولة، تصل البيانات لحظيًا.</p>
            ) : (
              <div className="max-h-72 overflow-y-auto rounded-xl border">
                <Table>
                  <TableHeader>
                    <TableRow>
                      {['الوقت', 'المدة', 'السجلات', 'النتيجة', 'رسالة الخطأ'].map((h) => (
                        <TableHead key={h} className="text-start">{h}</TableHead>
                      ))}
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {c.syncLog.map((r) => (
                      <TableRow key={r.id}>
                        <TableCell className="whitespace-nowrap text-xs">{formatDate(r.at)} {formatTime(r.at)}</TableCell>
                        <TableCell className="text-xs">{r.durationSec} ث</TableCell>
                        <TableCell className="text-xs">{fmtNum(r.records)}</TableCell>
                        <TableCell><Badge variant={r.ok ? 'success' : 'destructive'}>{r.ok ? 'نجحت' : 'فشلت'}</Badge></TableCell>
                        <TableCell className="text-xs text-muted-foreground">{r.error ?? '—'}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            )}
          </Section>

          <Section title="آخر 50 عملية بحث">
            <div className="max-h-80 overflow-y-auto rounded-xl border">
              <Table>
                <TableHeader>
                  <TableRow>
                    {['الوقت', 'المصدر', 'الحقل', 'النتائج', 'الزمن'].map((h) => (
                      <TableHead key={h} className="text-start">{h}</TableHead>
                    ))}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {c.searches.map((q) => (
                    <TableRow key={q.id}>
                      <TableCell className="whitespace-nowrap text-xs text-muted-foreground">{timeAgo(q.at)}</TableCell>
                      <TableCell>
                        <Badge variant={q.origin === 'assistant' ? 'default' : 'secondary'}>{ORIGIN_LABEL[q.origin]}</Badge>
                      </TableCell>
                      <TableCell><code dir="ltr" className="text-xs">{q.field}</code></TableCell>
                      <TableCell className="text-xs">{q.results}</TableCell>
                      <TableCell className="text-xs" dir="ltr">{q.ms} ms</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
            <p className="text-[11px] text-muted-foreground">لا تُخزَّن قيمة البحث نفسها: يُسجَّل الحقل وعدد النتائج والزمن فقط.</p>
          </Section>
        </div>
      )}
    </Drawer>
  );
}
