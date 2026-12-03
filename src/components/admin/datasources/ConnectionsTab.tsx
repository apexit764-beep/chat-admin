import { useMemo, useState } from 'react';
import { Eye, PlayCircle, ShieldAlert } from 'lucide-react';
import { useConfirm } from '@components/ui';
import { useUIStore } from '@/store/useUIStore';
import { DataTable, type Column } from '@components/ui';
import {
  METHOD_LABEL,
  PLATFORM_NAME,
  effectiveStatus,
  useDataSourcesStore,
  type Connection,
  type ConnStatus,
  type SourceId,
} from '@/store/useDataSourcesStore';
import { useAdminStore } from '@/store/useAdminStore';
import { avatarColor, timeAgo } from '@/utils/format';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { ConnectionDrawer } from './ConnectionDrawer';
import { ConnStatusCell, KillDialog, fmtNum, useClientName } from './shared';

const ALL = 'all';

export function ConnectionsTab(): JSX.Element {
  const connections = useDataSourcesStore((s) => s.connections);
  const platforms = useDataSourcesStore((s) => s.platforms);
  const privateApi = useDataSourcesStore((s) => s.privateApiEnabled);
  const clients = useAdminStore((s) => s.clients);
  const clientName = useClientName();

  const [source, setSource] = useState<string>(ALL);
  const [status, setStatus] = useState<string>(ALL);
  const [client, setClient] = useState<string>(ALL);
  const [onlyErrors, setOnlyErrors] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);
  const [killClient, setKillClient] = useState(false);
  const reenable = useDataSourcesStore((s) => s.reenable);
  const showToast = useUIStore((s) => s.showToast);
  const { confirm } = useConfirm();

  const st = (c: Connection): ConnStatus => effectiveStatus(c, platforms, privateApi);

  const rows = useMemo(
    () =>
      connections.filter((c) => {
        if (source !== ALL && c.source !== source) return false;
        if (status !== ALL && st(c) !== status) return false;
        if (client !== ALL && c.clientId !== client) return false;
        if (onlyErrors && st(c) !== 'error' && !c.syncLog.slice(0, 3).some((r) => !r.ok)) return false;
        return true;
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [connections, source, status, client, onlyErrors, platforms, privateApi],
  );

  const clientsWithConns = clients.filter((c) => connections.some((x) => x.clientId === c.id));
  const sources: SourceId[] = ['salla', 'zid', 'shopify', 'woocommerce', 'odoo', 'gsheets', 'private_api'];

  const columns: Column<Connection>[] = [
    {
      key: 'client', header: 'العميل', accessor: (c) => clientName(c.clientId),
      cell: (c) => (
        <div className="flex items-center gap-2.5">
          <Avatar className="h-8 w-8">
            <AvatarFallback className={`text-xs font-bold ${avatarColor(clientName(c.clientId))}`}>{clientName(c.clientId).trim().charAt(0)}</AvatarFallback>
          </Avatar>
          <span className="font-medium">{clientName(c.clientId)}</span>
        </div>
      ),
    },
    { key: 'source', header: 'المصدر', accessor: (c) => PLATFORM_NAME[c.source], cell: (c) => <span className="font-medium">{PLATFORM_NAME[c.source]}</span> },
    { key: 'method', header: 'طريقة الربط', accessor: (c) => c.method, cell: (c) => <Badge variant="outline">{METHOD_LABEL[c.method]}</Badge> },
    { key: 'status', header: 'الحالة', accessor: (c) => st(c), cell: (c) => <ConnStatusCell c={c} /> },
    {
      key: 'last', header: 'آخر مزامنة', accessor: (c) => (c.lastSync ? new Date(c.lastSync).getTime() : 0),
      cell: (c) => <span className="whitespace-nowrap text-xs text-muted-foreground">{c.lastSync ? timeAgo(c.lastSync) : c.method === 'webhook' ? 'لحظي' : '—'}</span>,
    },
    { key: 'records', header: 'السجلات', accessor: (c) => c.records, cell: (c) => <span className="text-sm">{fmtNum(c.records)}</span> },
    { key: 'searches', header: 'بحث / شهر', accessor: (c) => c.searchesMonth, cell: (c) => <span className="text-sm">{fmtNum(c.searchesMonth)}</span> },
    {
      key: 'assistant', header: 'للمساعد', accessor: (c) => (c.assistantEnabled ? 1 : 0),
      cell: (c) => <Badge variant={c.assistantEnabled ? 'success' : 'secondary'}>{c.assistantEnabled ? 'نعم' : 'لا'}</Badge>,
    },
    {
      key: 'actions', header: '', sortable: false, align: 'end', width: '60px',
      cell: (c) => (
        <Button variant="ghost" size="icon" className="h-8 w-8" aria-label="التفاصيل" title="التفاصيل" onClick={(e) => { e.stopPropagation(); setOpenId(c.id); }}>
          <Eye className="h-4 w-4" />
        </Button>
      ),
    },
  ];

  const clientLive = client === ALL ? 0 : connections.filter((c) => c.clientId === client && !c.hold && c.status !== 'disconnected').length;
  const clientHeld = client === ALL ? 0 : connections.filter((c) => c.clientId === client && c.hold).length;
  const reenableClient = async (): Promise<void> => {
    const ok = await confirm({ title: 'إعادة تفعيل كل ربطات العميل؟', message: `سيتم رفع الإيقاف عن ${clientHeld} من الربطات.`, confirmText: 'إعادة التفعيل', variant: 'info' });
    if (!ok) return;
    reenable('client', client);
    showToast('تمت إعادة تفعيل ربطات العميل');
  };
  const hasFilter = source !== ALL || status !== ALL || client !== ALL || onlyErrors;

  return (
    <>
      <DataTable
        data={rows}
        columns={columns}
        rowKey={(c) => c.id}
        searchPlaceholder="ابحث باسم العميل أو المصدر..."
        searchAccessor={(c) => `${clientName(c.clientId)} ${PLATFORM_NAME[c.source]}`}
        onRowClick={(c) => setOpenId(c.id)}
        pageSize={10}
        toolbar={
          <div className="flex flex-wrap items-center gap-2">
            <Select value={source} onValueChange={setSource}>
              <SelectTrigger className="h-9 w-[150px]"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value={ALL}>المنصة: الكل</SelectItem>
                {sources.map((s) => <SelectItem key={s} value={s}>{PLATFORM_NAME[s]}</SelectItem>)}
              </SelectContent>
            </Select>
            <Select value={status} onValueChange={setStatus}>
              <SelectTrigger className="h-9 w-[140px]"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value={ALL}>الحالة: الكل</SelectItem>
                <SelectItem value="connected">متصل</SelectItem>
                <SelectItem value="error">خطأ</SelectItem>
                <SelectItem value="paused">موقوف</SelectItem>
                <SelectItem value="disconnected">مفصول</SelectItem>
              </SelectContent>
            </Select>
            <Select value={client} onValueChange={setClient}>
              <SelectTrigger className="h-9 w-[170px]"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value={ALL}>العميل: الكل</SelectItem>
                {clientsWithConns.map((c) => <SelectItem key={c.id} value={c.id}>{c.companyName}</SelectItem>)}
              </SelectContent>
            </Select>
            <Label className="flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-1.5 text-sm">
              <Switch checked={onlyErrors} onCheckedChange={setOnlyErrors} />
              الربطات التي فيها أخطاء
            </Label>
            {hasFilter && (
              <Button variant="ghost" size="sm" onClick={() => { setSource(ALL); setStatus(ALL); setClient(ALL); setOnlyErrors(false); }}>
                مسح الفلاتر
              </Button>
            )}
            {client !== ALL && clientLive > 0 && (
              <Button variant="outline" size="sm" className="h-9 gap-1 text-xs text-destructive" onClick={() => setKillClient(true)}>
                <ShieldAlert className="h-3.5 w-3.5" />
                إيقاف كل ربطات العميل
              </Button>
            )}
            {client !== ALL && clientHeld > 0 && (
              <Button variant="outline" size="sm" className="h-9 gap-1 text-xs" onClick={reenableClient}>
                <PlayCircle className="h-3.5 w-3.5" />
                إعادة تفعيل ({clientHeld})
              </Button>
            )}
            <span className="ms-auto text-xs text-muted-foreground">{rows.length} من {connections.length}</span>
          </div>
        }
      />
      <ConnectionDrawer id={openId} onClose={() => setOpenId(null)} />
      {killClient && <KillDialog open onOpenChange={(o) => !o && setKillClient(false)} level="client" targetId={client} label={clientName(client)} count={clientLive} />}
    </>
  );
}
