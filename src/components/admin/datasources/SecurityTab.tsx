import { useMemo, useState } from 'react';
import { Lock, Plus, Save, ShieldCheck, X } from 'lucide-react';
import { DataTable, type Column } from '@components/ui';
import { useUIStore } from '@/store/useUIStore';
import {
  ALWAYS_BLOCKED,
  AUDIT_LABEL,
  PERMS,
  isValidHostEntry,
  useCan,
  useDataSourcesStore,
  type AuditAction,
  type AuditEntry,
} from '@/store/useDataSourcesStore';
import { formatDate, formatTime } from '@/utils/format';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { FieldHint } from '@/components/ui/field-hint';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useClientName } from './shared';

const ACTOR_LABEL: Record<AuditEntry['actorType'], string> = { admin: 'الإدارة', client: 'العميل', system: 'النظام' };

export function SecurityTab(): JSX.Element {
  const security = useDataSourcesStore((s) => s.security);
  const audit = useDataSourcesStore((s) => s.audit);
  const update = useDataSourcesStore((s) => s.updateSecurity);
  const showToast = useUIStore((s) => s.showToast);
  const can = useCan();
  const canEdit = can(PERMS.security);
  const clientName = useClientName();

  const [blocked, setBlocked] = useState<string[]>(security.blocked);
  const [maxKb, setMaxKb] = useState(String(security.maxResponseKb));
  const [timeout, setTimeoutSec] = useState(String(security.timeoutSec));
  const [entry, setEntry] = useState('');
  const [entryErr, setEntryErr] = useState('');
  const [action, setAction] = useState<string>('all');

  const dirty =
    maxKb !== String(security.maxResponseKb) ||
    timeout !== String(security.timeoutSec) ||
    blocked.length !== security.blocked.length ||
    blocked.some((b, i) => b !== security.blocked[i]);

  const addEntry = (): void => {
    const v = entry.trim().toLowerCase();
    if (!isValidHostEntry(v)) return setEntryErr('أدخل نطاقًا (مثل evil.com أو *.evil.com) أو IP أو CIDR صحيحًا');
    if (blocked.includes(v)) return setEntryErr('مضاف بالفعل');
    setBlocked((b) => [...b, v]);
    setEntry('');
    setEntryErr('');
  };

  const save = (): void => {
    const kb = Number(maxKb);
    const sec = Number(timeout);
    if (!Number.isInteger(kb) || kb < 64 || kb > 51200) return showToast('الحد الأقصى لحجم الرد من 64 إلى 51,200 KB', 'error');
    if (!Number.isInteger(sec) || sec < 1 || sec > 60) return showToast('مهلة الطلب من 1 إلى 60 ثانية', 'error');
    update({ blocked, maxResponseKb: kb, timeoutSec: sec });
    showToast('تم حفظ إعدادات الأمان');
  };

  const rows = useMemo(() => audit.filter((a) => action === 'all' || a.action === action), [audit, action]);

  const columns: Column<AuditEntry>[] = [
    { key: 'at', header: 'الوقت', accessor: (a) => new Date(a.at).getTime(), cell: (a) => <span className="whitespace-nowrap text-xs">{formatDate(a.at)} {formatTime(a.at)}</span> },
    {
      key: 'actor', header: 'من', accessor: (a) => a.actor,
      cell: (a) => (
        <div>
          <p className="text-sm font-medium">{a.actor}</p>
          <p className="text-[11px] text-muted-foreground">{ACTOR_LABEL[a.actorType]}</p>
        </div>
      ),
    },
    { key: 'action', header: 'الإجراء', accessor: (a) => AUDIT_LABEL[a.action], cell: (a) => <Badge variant={a.action === 'kill' ? 'destructive' : 'secondary'}>{AUDIT_LABEL[a.action]}</Badge> },
    { key: 'client', header: 'العميل', accessor: (a) => (a.clientId ? clientName(a.clientId) : ''), cell: (a) => <span className="text-sm">{a.clientId ? clientName(a.clientId) : '—'}</span> },
    { key: 'target', header: 'الهدف', accessor: (a) => a.target, cell: (a) => <span className="text-sm">{a.target}</span> },
    { key: 'details', header: 'التفاصيل', sortable: false, cell: (a) => <span className="text-xs text-muted-foreground">{a.details}</span> },
  ];

  return (
    <div className="space-y-4">
      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2 text-base"><ShieldCheck className="h-4 w-4 text-primary" />حماية الاستدعاءات (SSRF)</CardTitle>
            <p className="text-xs text-muted-foreground">أي استدعاء لعنوان داخلي أو خاص مرفوض دائمًا. القائمة الإضافية تُضاف فوق هذه الحماية.</p>
          </CardHeader>
          <CardContent className="space-y-4">
            <div>
              <Label className="mb-2 flex items-center gap-1.5 text-xs"><Lock className="h-3 w-3" />ممنوعة دائمًا (لا يمكن تعديلها)</Label>
              <div className="flex flex-wrap gap-1.5">
                {ALWAYS_BLOCKED.map((b) => (
                  <span key={b} dir="ltr" className="rounded-full border bg-muted/50 px-2.5 py-1 font-mono text-[11px] text-muted-foreground">{b}</span>
                ))}
              </div>
            </div>
            <div>
              <Label className="mb-2 block text-xs">نطاقات وعناوين IP ممنوعة إضافية</Label>
              <div className="mb-2 flex flex-wrap gap-1.5">
                {blocked.map((b) => (
                  <span key={b} dir="ltr" className="inline-flex items-center gap-1 rounded-full bg-red-50 px-2.5 py-1 font-mono text-[11px] text-red-800">
                    {b}
                    <button type="button" aria-label={`إزالة ${b}`} disabled={!canEdit} onClick={() => setBlocked((x) => x.filter((y) => y !== b))} className="hover:text-red-950 disabled:opacity-40">
                      <X className="h-3 w-3" />
                    </button>
                  </span>
                ))}
                {blocked.length === 0 && <span className="text-xs text-muted-foreground">لا توجد عناصر إضافية</span>}
              </div>
              <div className="flex items-center gap-2">
                <Input dir="ltr" className="h-9 max-w-xs" placeholder="evil.com أو *.evil.com أو 203.0.113.0/24" value={entry} disabled={!canEdit} onChange={(e) => { setEntry(e.target.value); setEntryErr(''); }} onKeyDown={(e) => e.key === 'Enter' && addEntry()} />
                <Button size="sm" variant="outline" className="h-9 gap-1" disabled={!canEdit} onClick={addEntry}>
                  <Plus className="h-3.5 w-3.5" />
                  إضافة
                </Button>
              </div>
              {entryErr ? <p className="mt-1.5 text-xs text-destructive">{entryErr}</p> : <FieldHint>نطاق أو IP أو CIDR. يُطبَّق على كل الاستدعاءات الخارجية.</FieldHint>}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base">حدود كل استدعاء</CardTitle>
            <p className="text-xs text-muted-foreground">تُطبَّق على كل طلب يرسله النظام إلى مصدر بيانات العميل.</p>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-1.5">
              <Label>الحد الأقصى لحجم الرد (KB)</Label>
              <Input dir="ltr" type="number" className="max-w-[200px]" value={maxKb} disabled={!canEdit} onChange={(e) => setMaxKb(e.target.value)} />
              <FieldHint>مطلوب. عدد صحيح من 64 إلى 51,200 KB. أي رد أكبر يُقطع ويُسجَّل كخطأ.</FieldHint>
            </div>
            <div className="space-y-1.5">
              <Label>مهلة الطلب (ثانية)</Label>
              <Input dir="ltr" type="number" className="max-w-[200px]" value={timeout} disabled={!canEdit} onChange={(e) => setTimeoutSec(e.target.value)} />
              <FieldHint>مطلوب. عدد صحيح من 1 إلى 60 ثانية. بعدها يُلغى الطلب.</FieldHint>
            </div>
            <Button className="gap-2" disabled={!canEdit || !dirty} onClick={save}>
              <Save className="h-4 w-4" />
              حفظ إعدادات الأمان
            </Button>
          </CardContent>
        </Card>
      </div>

      <div>
        <h3 className="mb-2 text-base font-bold">سجل التدقيق</h3>
        <DataTable
          data={rows}
          columns={columns}
          rowKey={(a) => a.id}
          searchPlaceholder="ابحث في السجل..."
          searchAccessor={(a) => `${a.actor} ${a.target} ${a.details} ${a.clientId ? clientName(a.clientId) : ''}`}
          pageSize={10}
          toolbar={
            <Select value={action} onValueChange={setAction}>
              <SelectTrigger className="h-9 w-[200px]"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">كل الإجراءات</SelectItem>
                {(Object.keys(AUDIT_LABEL) as AuditAction[]).map((k) => <SelectItem key={k} value={k}>{AUDIT_LABEL[k]}</SelectItem>)}
              </SelectContent>
            </Select>
          }
        />
      </div>
    </div>
  );
}
