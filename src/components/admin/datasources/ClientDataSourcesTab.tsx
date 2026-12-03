import { useState } from 'react';
import { Database, PlayCircle, ShieldAlert } from 'lucide-react';
import { useConfirm } from '@components/ui';
import type { Plan } from '@/types';
import { CUSTOM_LIMIT, UNLIMITED } from '@/types';
import { useUIStore } from '@/store/useUIStore';
import { METHOD_LABEL, PERMS, PLATFORM_NAME, useCan, useDataSourcesStore, type Connection } from '@/store/useDataSourcesStore';
import { fieldText, LIMIT_FIELDS, limitText } from '@/utils/planLimits';
import { timeAgo } from '@/utils/format';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Progress } from '@/components/ui/progress';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { ConnectionActions } from './ConnectionActions';
import { ConnectionDrawer } from './ConnectionDrawer';
import { ConnStatusCell, KillDialog, fmtNum } from './shared';

function Usage({ label, used, limit }: { label: string; used: number; limit: number | undefined }): JSX.Element {
  const unlimited = limit === UNLIMITED;
  const custom = limit === CUSTOM_LIMIT || limit === undefined;
  const pct = unlimited || custom || !limit ? 0 : Math.min(100, Math.round((used / limit) * 100));
  const over = !unlimited && !custom && !!limit && used > limit;
  return (
    <div className="rounded-xl border p-3">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="mt-1 text-lg font-bold" dir="ltr">
        {fmtNum(used)} <span className="text-sm font-medium text-muted-foreground">/ {limitText(limit)}</span>
      </p>
      {!unlimited && !custom && <Progress value={pct} className={`mt-2 h-1.5 ${over ? '[&>div]:bg-destructive' : pct >= 80 ? '[&>div]:bg-amber-500' : ''}`} />}
      {over && <p className="mt-1 text-[11px] text-destructive">تجاوز حد الباقة</p>}
    </div>
  );
}

/** «مصادر البيانات» tab of a client: its connections, usage against the plan, and the quick actions */
export function ClientDataSourcesTab({ clientId, plan }: { clientId: string; plan: Plan | undefined }): JSX.Element {
  const all = useDataSourcesStore((s) => s.connections);
  const reenable = useDataSourcesStore((s) => s.reenable);
  const showToast = useUIStore((s) => s.showToast);
  const { confirm } = useConfirm();
  const can = useCan();
  const mine = all.filter((c) => c.clientId === clientId);
  const [openId, setOpenId] = useState<string | null>(null);
  const [killAll, setKillAll] = useState(false);

  const searches = mine.reduce((a, c) => a + c.searchesMonth, 0);
  const maxRecords = mine.reduce((a, c) => Math.max(a, c.records), 0);
  const held = mine.filter((c) => c.hold).length;
  const live = mine.filter((c) => !c.hold && c.status !== 'disconnected').length;
  const l = plan?.limits;
  const field = (k: string) => LIMIT_FIELDS.find((f) => f.key === k)!;

  const doReenableAll = async (): Promise<void> => {
    const ok = await confirm({ title: 'إعادة تفعيل كل ربطات العميل؟', message: `سيتم رفع الإيقاف عن ${held} من الربطات.`, confirmText: 'إعادة التفعيل', variant: 'info' });
    if (!ok) return;
    reenable('client', clientId);
    showToast('تمت إعادة تفعيل ربطات العميل');
  };

  if (!plan) {
    return (
      <Card><CardContent className="py-10 text-center text-sm text-muted-foreground">لا توجد باقة نشطة لهذا العميل.</CardContent></Card>
    );
  }

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <Usage label="عدد المصادر" used={mine.length} limit={l?.dataSources} />
        <Usage label="عمليات البحث هذا الشهر" used={searches} limit={l?.dataSourceSearches} />
        <Usage label="أكبر مصدر (السجلات المتزامنة)" used={maxRecords} limit={l?.dataSourceRecords} />
      </div>

      <div className="flex flex-wrap gap-x-6 gap-y-1 rounded-xl border bg-muted/30 px-4 py-2.5 text-xs">
        <span><span className="text-muted-foreground">أقل فترة بين المزامنات:</span> <b>{fieldText(field('dataSourceMinSyncMinutes'), l?.dataSourceMinSyncMinutes)}</b></span>
        <span><span className="text-muted-foreground">API خاص:</span> <b>{fieldText(field('dataSourcePrivateApi'), l?.dataSourcePrivateApi)}</b></span>
        <span><span className="text-muted-foreground">بحث المساعد الذكي:</span> <b>{fieldText(field('dataSourceAssistantSearch'), l?.dataSourceAssistantSearch)}</b></span>
      </div>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between gap-3 pb-3">
          <CardTitle className="flex items-center gap-2 text-base"><Database className="h-4 w-4 text-primary" />ربطات العميل ({mine.length})</CardTitle>
          <div className="flex items-center gap-2">
            {held > 0 && (
              <Button variant="outline" size="sm" className="h-8 gap-1 text-xs" disabled={!can(PERMS.control)} onClick={doReenableAll}>
                <PlayCircle className="h-3 w-3" />
                إعادة تفعيل الكل ({held})
              </Button>
            )}
            <Button variant="outline" size="sm" className="h-8 gap-1 text-xs text-destructive" disabled={!can(PERMS.control) || live === 0} onClick={() => setKillAll(true)}>
              <ShieldAlert className="h-3 w-3" />
              إيقاف كل الربطات
            </Button>
          </div>
        </CardHeader>
        <CardContent className="p-0">
          {mine.length === 0 ? (
            <p className="p-8 text-center text-sm text-muted-foreground">لا توجد ربطات لهذا العميل.</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  {['المصدر', 'الطريقة', 'الحالة', 'آخر مزامنة', 'السجلات', 'بحث / شهر', 'الإجراءات'].map((h) => <TableHead key={h} className="text-start">{h}</TableHead>)}
                </TableRow>
              </TableHeader>
              <TableBody>
                {mine.map((c: Connection) => (
                  <TableRow key={c.id} className="cursor-pointer" onClick={() => setOpenId(c.id)}>
                    <TableCell className="font-medium">{PLATFORM_NAME[c.source]}</TableCell>
                    <TableCell><Badge variant="outline">{METHOD_LABEL[c.method]}</Badge></TableCell>
                    <TableCell><ConnStatusCell c={c} /></TableCell>
                    <TableCell className="whitespace-nowrap text-xs text-muted-foreground">{c.lastSync ? timeAgo(c.lastSync) : c.method === 'webhook' ? 'لحظي' : '—'}</TableCell>
                    <TableCell className="text-sm">{fmtNum(c.records)}</TableCell>
                    <TableCell className="text-sm">{fmtNum(c.searchesMonth)}</TableCell>
                    <TableCell><ConnectionActions c={c} /></TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <ConnectionDrawer id={openId} onClose={() => setOpenId(null)} />
      {killAll && <KillDialog open onOpenChange={(o) => !o && setKillAll(false)} level="client" targetId={clientId} label="" count={live} />}
    </div>
  );
}
