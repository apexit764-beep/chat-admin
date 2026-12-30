import { useState } from 'react';
import { Bot, Copy, KeyRound, Loader2, Save, ShieldCheck, SlidersHorizontal, Zap } from 'lucide-react';
import { useConfirm } from '@components/ui';
import { useUIStore } from '@/store/useUIStore';
import { PERMS, VOICE_AVAILABILITY_LABEL, useCan, useNumbersAdminStore, usd, voiceAvailability, voiceImpact, type VoiceAvailability } from '@/store/useNumbersAdminStore';
import { LLM_OPTIONS, TIERS, TIER_LABEL, VOICE_WEBHOOKS, llmOf, type VoiceLimits } from '@/store/voiceAiData';
import type { PlanTier } from '@/types';
import { useAdminStore } from '@/store/useAdminStore';
import { timeAgo } from '@/utils/format';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { FieldHint } from '@/components/ui/field-hint';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Progress } from '@/components/ui/progress';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import { NumField, useClientName } from './shared';
import { VoiceVoicesCard } from './VoiceVoicesCard';

/* ----------------------------- 1.1 ElevenLabs account ----------------------------- */

function AccountCard({ canEdit }: { canEdit: boolean }): JSX.Element {
  const acc = useNumbersAdminStore((s) => s.voiceAi.account);
  const updateKey = useNumbersAdminStore((s) => s.voiceUpdateKey);
  const test = useNumbersAdminStore((s) => s.voiceTest);
  const showToast = useUIStore((s) => s.showToast);
  const [open, setOpen] = useState(false);
  const [key, setKey] = useState('');
  const [err, setErr] = useState('');
  const [testing, setTesting] = useState(false);
  const [result, setResult] = useState<{ ok: boolean; text: string } | null>(null);

  const pct = Math.min(100, Math.round((acc.minutesUsed / acc.minutesIncluded) * 100));
  const close = (): void => { setOpen(false); setKey(''); setErr(''); };
  const save = (): void => {
    const r = updateKey(key);
    if (!r.ok) return setErr(r.message ?? 'المفتاح غير صالح');
    if (key.trim()) showToast('تم تحديث مفتاح ElevenLabs');
    close();
  };
  const run = async (): Promise<void> => {
    setTesting(true);
    const r = await test();
    setTesting(false);
    setResult({ ok: r.ok, text: `${r.message} (${r.ms}ms)` });
    showToast(r.message, r.ok ? 'success' : 'error');
  };

  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center gap-2 text-base"><ShieldCheck className="h-4 w-4 text-primary" />حساب ElevenLabs</CardTitle>
        <p className="text-xs text-muted-foreground">حساب Qhub الواحد الذي يشغّل المساعد الصوتي لكل العملاء. العميل لا يرى ElevenLabs ولا يربطه.</p>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="space-y-1.5 text-sm" dir="ltr">
          <div className="flex items-center gap-3"><span className="w-28 text-muted-foreground">API Key</span><code>sk_••••••••{acc.keyLast4}</code></div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant={acc.connected ? 'success' : 'destructive'}>{acc.connected ? 'متصل' : 'غير متصل'}</Badge>
          <span className="text-xs text-muted-foreground">آخر اختبار: {acc.lastTest ? timeAgo(acc.lastTest) : 'لم يتم'}</span>
        </div>
        <div className="rounded-lg border p-3">
          <div className="flex items-center justify-between text-sm">
            <span className="text-muted-foreground">الخطة</span>
            <Badge variant="secondary">{acc.planName}</Badge>
          </div>
          <div className="mt-3">
            <div className="mb-1 flex items-center justify-between text-xs">
              <span className="text-muted-foreground">دقائق هذا الشهر</span>
              <span dir="ltr"><b>{acc.minutesUsed.toLocaleString('en-US')}</b> / {acc.minutesIncluded.toLocaleString('en-US')}</span>
            </div>
            <Progress value={pct} className="h-1.5" />
          </div>
          <p className="mt-3 text-xs text-muted-foreground">حد المكالمات المتزامنة في الخطة: <b className="text-foreground" dir="ltr">{acc.concurrentLimit}</b></p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" size="sm" className="h-9 gap-1.5" disabled={!canEdit} onClick={() => setOpen(true)}><KeyRound className="h-4 w-4" />تحديث البيانات</Button>
          <Button variant="outline" size="sm" className="h-9 gap-1.5" disabled={testing} onClick={run}>
            {testing ? <Loader2 className="h-4 w-4 animate-spin" /> : <Zap className="h-4 w-4" />}
            اختبار الاتصال
          </Button>
        </div>
        {result && <p className={`text-xs ${result.ok ? 'text-emerald-700' : 'text-destructive'}`}>{result.text}</p>}
        <FieldHint>القيم تُحفظ مشفّرة ولا تُعرض بعد الحفظ، ويظهر آخر 4 حروف فقط.</FieldHint>
      </CardContent>

      <Dialog open={open} onOpenChange={(o) => !o && close()}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>تحديث بيانات ElevenLabs</DialogTitle>
            <DialogDescription>اترك الحقل فارغًا إن لم ترد تغيير المفتاح. التغيير يُسجَّل في سجل النشاط بدون القيمة.</DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div className="space-y-1.5">
              <Label>API Key</Label>
              <Input dir="ltr" type="password" autoComplete="new-password" placeholder={`sk_••••${acc.keyLast4}`} value={key} onChange={(e) => { setKey(e.target.value); setErr(''); }} />
            </div>
            {err && <p className="text-xs text-destructive">{err}</p>}
          </div>
          <DialogFooter className="gap-2 sm:gap-0"><Button variant="outline" onClick={close}>إلغاء</Button><Button onClick={save}>حفظ</Button></DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  );
}

/* ----------------------------- 1.2 Webhooks ----------------------------- */

function WebhooksCard(): JSX.Element {
  const showToast = useUIStore((s) => s.showToast);
  const copy = async (v: string): Promise<void> => {
    try { await navigator.clipboard.writeText(v); showToast('تم النسخ'); } catch { showToast('تعذّر النسخ', 'error'); }
  };
  const rows: [string, string][] = [
    ['بعد انتهاء المكالمة (الملخص والبيانات)', VOICE_WEBHOOKS.postCall],
    ['أدوات المساعد (التحويل لموظف، البحث في المصادر)', VOICE_WEBHOOKS.tools],
  ];
  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="text-base">روابط Webhook</CardTitle>
        <p className="text-xs text-muted-foreground">تصل منها ElevenLabs إلى Qhub أثناء المكالمة وبعدها.</p>
      </CardHeader>
      <CardContent className="space-y-2.5">
        {rows.map(([label, url]) => (
          <div key={label} className="flex items-center justify-between gap-3 rounded-lg border px-3 py-2">
            <div className="min-w-0"><p className="text-xs text-muted-foreground">{label}</p><code dir="ltr" className="block truncate text-xs">{url}</code></div>
            <Button variant="ghost" size="icon" className="h-8 w-8 shrink-0" aria-label="نسخ" onClick={() => copy(url)}><Copy className="h-3.5 w-3.5" /></Button>
          </div>
        ))}
        <FieldHint>يُضبط في إعدادات ElevenLabs. Qhub ينشئ Agent لكل عميل تلقائيًا عند تفعيل المساعد، ويربطه برقم Twilio الذي اختاره العميل.</FieldHint>
      </CardContent>
    </Card>
  );
}

/* ----------------------------- 1.3 Service ----------------------------- */

function ServiceCard({ canEdit }: { canEdit: boolean }): JSX.Element {
  const voice = useNumbersAdminStore((s) => s.voiceAi);
  const numbers = useNumbersAdminStore((s) => s.numbers);
  const setEnabled = useNumbersAdminStore((s) => s.voiceSetEnabled);
  const saveSettings = useNumbersAdminStore((s) => s.voiceSaveSettings);
  const showToast = useUIStore((s) => s.showToast);
  const { confirm } = useConfirm();

  const [plans, setPlans] = useState<PlanTier[]>(voice.allowedPlans);
  const [limits, setLimits] = useState<VoiceLimits>(voice.limits);
  const [disclosure, setDisclosure] = useState(voice.disclosure);
  const [seen, setSeen] = useState({ p: voice.allowedPlans, l: voice.limits, d: voice.disclosure });
  // a save (or a change from elsewhere) replaces the stored values: the form follows them
  if (seen.p !== voice.allowedPlans || seen.l !== voice.limits || seen.d !== voice.disclosure) {
    setSeen({ p: voice.allowedPlans, l: voice.limits, d: voice.disclosure });
    setPlans(voice.allowedPlans);
    setLimits(voice.limits);
    setDisclosure(voice.disclosure);
  }
  const dirty =
    JSON.stringify([...plans].sort()) !== JSON.stringify([...voice.allowedPlans].sort()) ||
    JSON.stringify(limits) !== JSON.stringify(voice.limits) ||
    disclosure !== voice.disclosure;

  const toggleService = async (on: boolean): Promise<void> => {
    if (!on) {
      const hit = voiceImpact(numbers);
      const ok = await confirm({
        title: 'إيقاف المساعد الصوتي لكل العملاء؟',
        message: (
          <span>
            سيتأثر <b>{hit.clients}</b> عميل و<b>{hit.numbers}</b> رقم. أرقامهم سترن عند الموظف الاحتياطي، ويرى العميل التاب «غير متاح حاليًا».
          </span>
        ),
        confirmText: 'إيقاف الخدمة',
        variant: 'danger',
      });
      if (!ok) return;
    }
    setEnabled(on);
    showToast(on ? 'تم تشغيل المساعد الصوتي للعملاء' : 'تم إيقاف المساعد الصوتي');
  };

  const togglePlan = (t: PlanTier, on: boolean): void => setPlans((p) => (on ? [...new Set([...p, t])] : p.filter((x) => x !== t)));
  const setLimit = (k: keyof VoiceLimits, v: number | null): void => setLimits((l) => ({ ...l, [k]: v ?? 0 }));

  const save = (): void => {
    const r = saveSettings({ allowedPlans: plans, limits, disclosure });
    if (!r.ok) return showToast(r.message ?? 'تعذّر الحفظ', 'error');
    showToast('تم حفظ إعدادات المساعد الصوتي');
  };

  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center gap-2 text-base"><SlidersHorizontal className="h-4 w-4 text-primary" />تشغيل الخدمة</CardTitle>
        <p className="text-xs text-muted-foreground">تحكّم في توفر المساعد الصوتي للعملاء، والباقات المسموح لها، وحدود الاستخدام.</p>
      </CardHeader>
      <CardContent className="space-y-5">
        <div className="flex items-center justify-between gap-3 rounded-lg border px-4 py-3">
          <div>
            <p className="text-sm font-semibold">المساعد الصوتي متاح للعملاء</p>
            <p className="text-xs text-muted-foreground">{voice.enabled ? 'العملاء المسموح لهم يرون التاب ويشغّلونه.' : 'متوقف: التاب «غير متاح حاليًا»، والأرقام ترن عند الموظف الاحتياطي.'}</p>
          </div>
          <Switch checked={voice.enabled} disabled={!canEdit} onCheckedChange={toggleService} aria-label="المساعد الصوتي متاح للعملاء" />
        </div>

        <div>
          <Label className="mb-2 block text-sm">الباقات المسموح لها</Label>
          <div className="flex flex-wrap gap-4">
            {TIERS.map((t) => (
              <label key={t} className="flex cursor-pointer items-center gap-2 text-sm">
                <Checkbox checked={plans.includes(t)} disabled={!canEdit} onCheckedChange={(c) => togglePlan(t, c === true)} aria-label={`باقة ${TIER_LABEL[t]}`} />
                {TIER_LABEL[t]}
              </label>
            ))}
          </div>
          <FieldHint>العميل في باقة غير مسموح لها يرى «غير متاح في باقتك» وزر ترقية.</FieldHint>
        </div>

        <div className="flex flex-wrap items-end gap-5">
          <div className="space-y-1.5">
            <Label>أقصى عدد مكالمات متزامنة لكل عميل</Label>
            <NumField value={limits.maxConcurrent} className="w-28" disabled={!canEdit} onChange={(v) => setLimit('maxConcurrent', v)} />
          </div>
          <div className="space-y-1.5">
            <Label>أقصى مدة للمكالمة (دقيقة)</Label>
            <NumField value={limits.maxCallMinutes} className="w-28" disabled={!canEdit} onChange={(v) => setLimit('maxCallMinutes', v)} />
          </div>
          <div className="space-y-1.5">
            <Label>أقصى طول لتعليمات المساعد (حرف)</Label>
            <NumField value={limits.maxPromptChars} className="w-28" disabled={!canEdit} onChange={(v) => setLimit('maxPromptChars', v)} />
          </div>
        </div>
        <FieldHint>عند انتهاء مدة المكالمة يعتذر المساعد ويحوّل إلى موظف أو يُنهي المكالمة.</FieldHint>

        <div className="space-y-1.5">
          <Label>رسالة الإفصاح</Label>
          <Textarea rows={2} value={disclosure} disabled={!canEdit} onChange={(e) => setDisclosure(e.target.value)} />
          <FieldHint>تُقال في أول كل مكالمة قبل الترحيب، ولا يستطيع العميل إزالتها.</FieldHint>
        </div>

        <Button className="gap-2" disabled={!canEdit || !dirty} onClick={save}><Save className="h-4 w-4" />حفظ</Button>
      </CardContent>
    </Card>
  );
}


/* ----------------------------- 1.4 What the client sees ----------------------------- */

const STATE_WHEN: Record<VoiceAvailability, string> = {
  available: 'الخدمة شغّالة، وباقة العميل من الباقات المسموح لها، وغير موقوف للعميل.',
  plan: 'باقة العميل ليست من «الباقات المسموح لها».',
  off: 'إيقاف الخدمة العام.',
  suspended: 'إيقاف المساعد لهذا العميل من الإدارة.',
};

function AvailabilityCard({ canEdit }: { canEdit: boolean }): JSX.Element {
  const voice = useNumbersAdminStore((s) => s.voiceAi);
  const stops = useNumbersAdminStore((s) => s.voiceStops);
  const resume = useNumbersAdminStore((s) => s.voiceResumeClient);
  const clients = useAdminStore((s) => s.clients);
  const plans = useAdminStore((s) => s.plans);
  const showToast = useUIStore((s) => s.showToast);
  const { confirm } = useConfirm();
  const clientName = useClientName();

  const counts: Record<VoiceAvailability, number> = { available: 0, plan: 0, off: 0, suspended: 0 };
  clients.forEach((c) => {
    const tier = plans.find((p) => p.id === c.planId)?.tier;
    counts[voiceAvailability(voice, tier, !!stops[c.id])] += 1;
  });
  const order: VoiceAvailability[] = ['available', 'plan', 'off', 'suspended'];
  const stopped = Object.entries(stops);

  const doResume = async (clientId: string): Promise<void> => {
    const ok = await confirm({ title: `استئناف المساعد الصوتي لـ «${clientName(clientId)}»؟`, message: 'سيعود العميل لتشغيل المساعد الصوتي إن كانت باقته مسموحًا لها والخدمة شغّالة.', confirmText: 'استئناف', variant: 'warning' });
    if (!ok) return;
    resume(clientId);
    showToast('تم استئناف المساعد الصوتي للعميل');
  };

  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center gap-2 text-base"><Bot className="h-4 w-4 text-primary" />ما يراه العميل</CardTitle>
        <p className="text-xs text-muted-foreground">أربع حالات فقط عند العميل، بنفس كلماته. تتحدد من إعدادات الخدمة والباقات وإيقاف العميل.</p>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid gap-2.5 sm:grid-cols-2">
          {order.map((k) => (
            <div key={k} className="flex items-start justify-between gap-3 rounded-lg border px-3 py-2.5">
              <div className="min-w-0">
                <p className="text-sm font-semibold">{VOICE_AVAILABILITY_LABEL[k]}</p>
                <p className="mt-0.5 text-xs text-muted-foreground">{STATE_WHEN[k]}</p>
              </div>
              <Badge variant="secondary" className="shrink-0" dir="ltr">{counts[k]} عميل</Badge>
            </div>
          ))}
        </div>
        <div className="flex flex-wrap gap-x-6 gap-y-1 text-xs text-muted-foreground">
          <span>الحدود عند العميل: تعليمات حتى <b className="text-foreground">{voice.limits.maxPromptChars.toLocaleString('en-US')}</b> حرف</span>
          <span>مكالمة حتى <b className="text-foreground">{voice.limits.maxCallMinutes}</b> دقائق</span>
          <span>حتى <b className="text-foreground">{voice.limits.maxConcurrent}</b> مكالمات متزامنة</span>
        </div>
        <div className="rounded-lg border bg-muted/30 px-3 py-2 text-xs">
          <span className="text-muted-foreground">رسالة الإفصاح: </span>{voice.disclosure}
        </div>
        <div>
          <p className="mb-1.5 text-sm font-medium">العملاء الموقوف لهم المساعد ({stopped.length})</p>
          {stopped.length === 0 ? (
            <p className="text-xs text-muted-foreground">لا يوجد عميل موقوف. الإيقاف لعميل معيّن يتم من تاب «أرقام العميل».</p>
          ) : (
            <ul className="space-y-1.5">
              {stopped.map(([id, st]) => (
                <li key={id} className="flex items-center justify-between gap-3 rounded-lg border px-3 py-2">
                  <div className="min-w-0 text-sm"><b>{clientName(id)}</b><p className="text-xs text-muted-foreground">السبب: {st.reason} · {timeAgo(st.at)} · بواسطة {st.by}</p></div>
                  <Button variant="outline" size="sm" className="h-8 shrink-0" disabled={!canEdit} onClick={() => doResume(id)}>استئناف</Button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </CardContent>
    </Card>
  );
}

/* ----------------------------- 1.5 LLM ----------------------------- */

function LlmCard({ canEdit }: { canEdit: boolean }): JSX.Element {
  const llm = useNumbersAdminStore((s) => s.voiceAi.llm);
  const setLlm = useNumbersAdminStore((s) => s.voiceSetLlm);
  const showToast = useUIStore((s) => s.showToast);
  const cur = llmOf(llm);
  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center gap-2 text-base"><Bot className="h-4 w-4 text-primary" />نموذج الذكاء الاصطناعي (LLM)</CardTitle>
        <p className="text-xs text-muted-foreground">النموذج الذي يفهم المتصل ويصيغ الرد. واحد لكل العملاء.</p>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="space-y-1.5">
          <Label>النموذج المستخدم لكل العملاء</Label>
          <Select
            value={llm}
            disabled={!canEdit}
            onValueChange={(v) => {
              setLlm(v);
              showToast(`تم تغيير النموذج إلى ${llmOf(v).label}`);
            }}
          >
            <SelectTrigger className="max-w-md"><SelectValue /></SelectTrigger>
            <SelectContent>
              {LLM_OPTIONS.map((o) => (
                <SelectItem key={o.id} value={o.id}>
                  <span className="flex items-center justify-between gap-6">{o.label}<span className="text-xs text-muted-foreground" dir="ltr">~{usd(o.costPerMinUsd, 3)} / دقيقة</span></span>
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <p className="text-xs text-muted-foreground">{cur.hint}</p>
        </div>
        <FieldHint>تغيير النموذج يغيّر تكلفة الدقيقة ويطبَّق على المكالمات الجديدة فقط. التكاليف تقريبية.</FieldHint>
      </CardContent>
    </Card>
  );
}

export function VoiceAiTab(): JSX.Element {
  const canEdit = useCan()(PERMS.voice);
  return (
    <div className="space-y-4">
      {!canEdit && <p className="rounded-lg border bg-muted/30 px-4 py-2 text-xs text-muted-foreground">لا تملك صلاحية إدارة المساعد الصوتي (numbers.admin.voice). الصفحة للقراءة فقط.</p>}
      <div className="grid gap-4 lg:grid-cols-2">
        <AccountCard canEdit={canEdit} />
        <WebhooksCard />
      </div>
      <ServiceCard canEdit={canEdit} />
      <AvailabilityCard canEdit={canEdit} />
      <VoiceVoicesCard />
      <LlmCard canEdit={canEdit} />
    </div>
  );
}
