import { useState } from 'react';
import { Copy, KeyRound, Loader2, ShieldCheck, Zap } from 'lucide-react';
import { DataTable, type Column } from '@components/ui';
import { useUIStore } from '@/store/useUIStore';
import { AUDIT_LABEL, PERMS, useCan, useNumbersAdminStore, type AuditEntry } from '@/store/useNumbersAdminStore';
import { formatDate, formatTime, timeAgo } from '@/utils/format';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { FieldHint } from '@/components/ui/field-hint';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useClientName } from './shared';

export function TwilioTab(): JSX.Element {
  const twilio = useNumbersAdminStore((s) => s.twilio);
  const audit = useNumbersAdminStore((s) => s.audit);
  const update = useNumbersAdminStore((s) => s.updateTwilio);
  const test = useNumbersAdminStore((s) => s.testTwilio);
  const showToast = useUIStore((s) => s.showToast);
  const can = useCan();
  const clientName = useClientName();
  const canEdit = can(PERMS.twilio);
  const [open, setOpen] = useState(false);
  const [sid, setSid] = useState('');
  const [token, setToken] = useState('');
  const [err, setErr] = useState('');
  const [testing, setTesting] = useState(false);
  const [result, setResult] = useState<{ ok: boolean; text: string } | null>(null);

  const close = (): void => { setOpen(false); setSid(''); setToken(''); setErr(''); };
  const saveCreds = (): void => {
    if (!sid.trim() && !token.trim()) return setErr('أدخل Account SID أو Auth Token على الأقل');
    if (sid.trim() && !/^AC[a-zA-Z0-9]{8,}$/.test(sid.trim())) return setErr('Account SID يبدأ بـ AC ويتبعه 8 أحرف أو أكثر');
    if (token.trim() && token.trim().length < 8) return setErr('Auth Token قصير جدًا');
    update(sid, token);
    showToast('تم تحديث بيانات Twilio');
    close();
  };
  const runTest = async (): Promise<void> => {
    setTesting(true);
    const r = await test();
    setTesting(false);
    setResult({ ok: r.ok, text: `${r.message} (${r.ms}ms)` });
    showToast(r.message, r.ok ? 'success' : 'error');
  };
  const copy = async (v: string): Promise<void> => {
    try { await navigator.clipboard.writeText(v); showToast('تم النسخ'); } catch { showToast('تعذّر النسخ', 'error'); }
  };

  const columns: Column<AuditEntry>[] = [
    { key: 'at', header: 'الوقت', accessor: (a) => new Date(a.at).getTime(), cell: (a) => <span className="whitespace-nowrap text-xs">{formatDate(a.at)} {formatTime(a.at)}</span> },
    { key: 'actor', header: 'من', accessor: (a) => a.actor, cell: (a) => <span className="text-sm font-medium">{a.actor}</span> },
    { key: 'action', header: 'الإجراء', accessor: (a) => AUDIT_LABEL[a.action], cell: (a) => <Badge variant={a.action === 'suspended' || a.action === 'released' ? 'destructive' : 'secondary'}>{AUDIT_LABEL[a.action]}</Badge> },
    { key: 'client', header: 'العميل', accessor: (a) => (a.clientId ? clientName(a.clientId) : ''), cell: (a) => <span className="text-sm">{a.clientId ? clientName(a.clientId) : '—'}</span> },
    { key: 'target', header: 'الهدف', accessor: (a) => a.target, cell: (a) => <span className="text-sm">{a.target}</span> },
    { key: 'details', header: 'التفاصيل', sortable: false, cell: (a) => <span className="text-xs text-muted-foreground">{a.details}</span> },
  ];

  return (
    <div className="space-y-4">
      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2 text-base"><ShieldCheck className="h-4 w-4 text-primary" />حساب Twilio</CardTitle>
            <p className="text-xs text-muted-foreground">حساب Qhub الواحد الذي تُشترى منه كل أرقام العملاء. الأدمن هنا للإدارة فقط: لا يتصل ولا يرسل من هذه الصفحة.</p>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="space-y-1.5 text-sm" dir="ltr">
              <div className="flex items-center gap-3"><span className="w-28 text-muted-foreground">Account SID</span><code>AC••••••••{twilio.sidLast4}</code></div>
              <div className="flex items-center gap-3"><span className="w-28 text-muted-foreground">Auth Token</span><code>••••••••{twilio.tokenLast4}</code></div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant={twilio.connected ? 'success' : 'destructive'}>{twilio.connected ? 'متصل' : 'غير متصل'}</Badge>
              <span className="text-xs text-muted-foreground">آخر اختبار: {twilio.lastTest ? timeAgo(twilio.lastTest) : 'لم يتم'}</span>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" size="sm" className="h-9 gap-1.5" disabled={!canEdit} onClick={() => setOpen(true)}><KeyRound className="h-4 w-4" />تحديث البيانات</Button>
              <Button variant="outline" size="sm" className="h-9 gap-1.5" disabled={testing} onClick={runTest}>
                {testing ? <Loader2 className="h-4 w-4 animate-spin" /> : <Zap className="h-4 w-4" />}
                اختبار الاتصال
              </Button>
            </div>
            {result && <p className={`text-xs ${result.ok ? 'text-emerald-700' : 'text-destructive'}`}>{result.text}</p>}
            <FieldHint>القيم تُحفظ مشفّرة ولا تُعرض بعد الحفظ، ويظهر آخر 4 حروف فقط.</FieldHint>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base">روابط Webhook</CardTitle>
            <p className="text-xs text-muted-foreground">تُضبط في أرقام Twilio لاستقبال المكالمات والرسائل وحالتها.</p>
          </CardHeader>
          <CardContent className="space-y-2.5">
            {([['المكالمات الواردة', twilio.voiceWebhook], ['الرسائل الواردة', twilio.smsWebhook], ['حالة الإرسال', twilio.statusWebhook]] as const).map(([label, url]) => (
              <div key={label} className="flex items-center justify-between gap-3 rounded-lg border px-3 py-2">
                <div className="min-w-0"><p className="text-xs text-muted-foreground">{label}</p><code dir="ltr" className="block truncate text-xs">{url}</code></div>
                <Button variant="ghost" size="icon" className="h-8 w-8 shrink-0" aria-label="نسخ" onClick={() => copy(url)}><Copy className="h-3.5 w-3.5" /></Button>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>

      <div>
        <h3 className="mb-2 text-base font-bold">سجل التدقيق</h3>
        <DataTable data={audit} columns={columns} rowKey={(a) => a.id} searchPlaceholder="ابحث في السجل..." searchAccessor={(a) => `${a.actor} ${a.target} ${a.details}`} pageSize={8} />
      </div>

      <Dialog open={open} onOpenChange={(o) => !o && close()}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>تحديث بيانات Twilio</DialogTitle>
            <DialogDescription>اترك الحقل فارغًا إن لم ترد تغييره. التغيير يُسجَّل في التدقيق بدون القيم.</DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div className="space-y-1.5"><Label>Account SID</Label><Input dir="ltr" autoComplete="off" placeholder={`AC••••${twilio.sidLast4}`} value={sid} onChange={(e) => { setSid(e.target.value); setErr(''); }} /></div>
            <div className="space-y-1.5"><Label>Auth Token</Label><Input dir="ltr" type="password" autoComplete="new-password" placeholder={`••••${twilio.tokenLast4}`} value={token} onChange={(e) => { setToken(e.target.value); setErr(''); }} /></div>
            {err && <p className="text-xs text-destructive">{err}</p>}
          </div>
          <DialogFooter className="gap-2 sm:gap-0"><Button variant="outline" onClick={close}>إلغاء</Button><Button onClick={saveCreds}>حفظ</Button></DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
