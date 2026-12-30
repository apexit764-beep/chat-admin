import { useState } from 'react';
import { Copy, Info, KeyRound, Loader2, ShieldCheck, Zap } from 'lucide-react';
import { useUIStore } from '@/store/useUIStore';
import { PERMS, useCan, useNumbersAdminStore } from '@/store/useNumbersAdminStore';
import { timeAgo } from '@/utils/format';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { FieldHint } from '@/components/ui/field-hint';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

/** same rules as `updateTelnyx` in the store, so the save button is only enabled for a valid form */
function formError(f: { apiKey: string; publicKey: string; connectionId: string; messagingProfileId: string; outboundVoiceProfileId: string }): string {
  const key = f.apiKey.trim();
  const pub = f.publicKey.trim();
  if (key && (!key.startsWith('KEY') || key.length < 16)) return 'مفتاح Telnyx يبدأ بـ KEY وطوله 16 حرفًا على الأقل';
  if (pub && pub.length < 16) return 'المفتاح العام طوله 16 حرفًا على الأقل';
  if ([f.connectionId, f.messagingProfileId, f.outboundVoiceProfileId].some((x) => x.trim().length < 6)) return 'معرّفات Connection وMessaging Profile وOutbound Voice Profile مطلوبة';
  return '';
}

export function TelnyxTab(): JSX.Element {
  const telnyx = useNumbersAdminStore((s) => s.telnyx);
  const update = useNumbersAdminStore((s) => s.updateTelnyx);
  const test = useNumbersAdminStore((s) => s.testTelnyx);
  const showToast = useUIStore((s) => s.showToast);
  const canEdit = useCan()(PERMS.twilio);
  const [open, setOpen] = useState(false);
  const [apiKey, setApiKey] = useState('');
  const [publicKey, setPublicKey] = useState('');
  const [connectionId, setConnectionId] = useState('');
  const [messagingProfileId, setMessagingProfileId] = useState('');
  const [outboundVoiceProfileId, setOutboundVoiceProfileId] = useState('');
  const [err, setErr] = useState('');
  const [testing, setTesting] = useState(false);
  const [result, setResult] = useState<{ ok: boolean; text: string } | null>(null);

  const form = { apiKey, publicKey, connectionId, messagingProfileId, outboundVoiceProfileId };
  const invalid = formError(form);

  const openForm = (): void => {
    // the keys start empty (never shown); the ids are not secret, so they start from the saved values
    setApiKey('');
    setPublicKey('');
    setConnectionId(telnyx.connectionId);
    setMessagingProfileId(telnyx.messagingProfileId);
    setOutboundVoiceProfileId(telnyx.outboundVoiceProfileId);
    setErr('');
    setOpen(true);
  };
  const close = (): void => { setOpen(false); setApiKey(''); setPublicKey(''); setErr(''); };
  const save = (): void => {
    if (invalid) return setErr(invalid);
    const r = update(form);
    if (!r.ok) return setErr(r.message ?? 'تعذّر الحفظ');
    showToast('تم تحديث بيانات Telnyx');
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
  const field = (set: (v: string) => void) => (e: React.ChangeEvent<HTMLInputElement>): void => { set(e.target.value); setErr(''); };

  return (
    <div className="space-y-4">
      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2 text-base"><ShieldCheck className="h-4 w-4 text-primary" />حساب Telnyx</CardTitle>
            <p className="text-xs text-muted-foreground">Telnyx هو مزوّد الدول العربية. اختيار المزوّد لكل دولة ونوع رقم يتم من «الأسعار والمكسب».</p>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="space-y-1.5 text-sm" dir="ltr">
              <div className="flex items-center gap-3"><span className="w-40 text-muted-foreground">API Key</span><code>KEY••••••••{telnyx.apiKeyLast4}</code></div>
              <div className="flex items-center gap-3"><span className="w-40 text-muted-foreground">Public Key</span><code>••••••••{telnyx.publicKeyLast4}</code></div>
              <div className="flex items-center gap-3"><span className="w-40 text-muted-foreground">Connection ID</span><code className="truncate">{telnyx.connectionId}</code></div>
              <div className="flex items-center gap-3"><span className="w-40 text-muted-foreground">Messaging Profile ID</span><code className="truncate">{telnyx.messagingProfileId}</code></div>
              <div className="flex items-center gap-3"><span className="w-40 text-muted-foreground">Outbound Voice Profile ID</span><code className="truncate">{telnyx.outboundVoiceProfileId}</code></div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant={telnyx.connected ? 'success' : 'destructive'}>{telnyx.connected ? 'متصل' : 'غير متصل'}</Badge>
              <span className="text-xs text-muted-foreground">آخر اختبار: {telnyx.lastTest ? timeAgo(telnyx.lastTest) : 'لم يتم'}</span>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" size="sm" className="h-9 gap-1.5" disabled={!canEdit} onClick={openForm}><KeyRound className="h-4 w-4" />تحديث البيانات</Button>
              <Button variant="outline" size="sm" className="h-9 gap-1.5" disabled={testing} onClick={runTest}>
                {testing ? <Loader2 className="h-4 w-4 animate-spin" /> : <Zap className="h-4 w-4" />}
                اختبار الاتصال
              </Button>
            </div>
            {result && <p className={`text-xs ${result.ok ? 'text-emerald-700' : 'text-destructive'}`}>{result.text}</p>}
            <FieldHint>المفاتيح تُحفظ مشفّرة ولا تُعرض بعد الحفظ، ويظهر آخر 4 حروف فقط.</FieldHint>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base">روابط Webhook</CardTitle>
            <p className="text-xs text-muted-foreground">تُضبط في Telnyx لاستقبال المكالمات والرسائل الواردة. يتم التحقق منها بالمفتاح العام.</p>
          </CardHeader>
          <CardContent className="space-y-2.5">
            {([['المكالمات الواردة', telnyx.voiceWebhook], ['الرسائل الواردة', telnyx.smsWebhook]] as const).map(([label, url]) => (
              <div key={label} className="flex items-center justify-between gap-3 rounded-lg border px-3 py-2">
                <div className="min-w-0"><p className="text-xs text-muted-foreground">{label}</p><code dir="ltr" className="block truncate text-xs">{url}</code></div>
                <Button variant="ghost" size="icon" className="h-8 w-8 shrink-0" aria-label="نسخ" onClick={() => copy(url)}><Copy className="h-3.5 w-3.5" /></Button>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>

      <p className="flex items-start gap-1.5 text-xs text-muted-foreground">
        <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
        Telnyx هو مزوّد الدول العربية. العميل لا يرى اسم المزوّد، والمزوّد لكل دولة ونوع رقم يُختار من «الأسعار والمكسب».
      </p>

      <Dialog open={open} onOpenChange={(o) => !o && close()}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>تحديث بيانات Telnyx</DialogTitle>
            <DialogDescription>اترك مفتاح API أو المفتاح العام فارغًا إن لم ترد تغييره. التغيير يُسجَّل في سجل النشاط بدون القيم.</DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div className="space-y-1.5"><Label>API Key</Label><Input dir="ltr" type="password" autoComplete="new-password" placeholder={`KEY••••${telnyx.apiKeyLast4}`} value={apiKey} onChange={field(setApiKey)} /></div>
            <div className="space-y-1.5"><Label>Public Key (للتحقق من webhooks)</Label><Input dir="ltr" type="password" autoComplete="new-password" placeholder={`••••${telnyx.publicKeyLast4}`} value={publicKey} onChange={field(setPublicKey)} /></div>
            <div className="space-y-1.5"><Label>Connection ID</Label><Input dir="ltr" autoComplete="off" value={connectionId} onChange={field(setConnectionId)} /></div>
            <div className="space-y-1.5"><Label>Messaging Profile ID</Label><Input dir="ltr" autoComplete="off" value={messagingProfileId} onChange={field(setMessagingProfileId)} /></div>
            <div className="space-y-1.5"><Label>Outbound Voice Profile ID</Label><Input dir="ltr" autoComplete="off" value={outboundVoiceProfileId} onChange={field(setOutboundVoiceProfileId)} /></div>
            {(err || invalid) && <p className="text-xs text-destructive">{err || invalid}</p>}
          </div>
          <DialogFooter className="gap-2 sm:gap-0"><Button variant="outline" onClick={close}>إلغاء</Button><Button disabled={!!invalid} onClick={save}>حفظ</Button></DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
