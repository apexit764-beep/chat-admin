import { useMemo, useState } from 'react';
import { Bot, Globe2, Percent, RefreshCw, Save } from 'lucide-react';
import { useConfirm } from '@components/ui';
import { useUIStore } from '@/store/useUIStore';
import {
  DOC_LABEL,
  PERMS,
  TYPE_LABEL,
  callMargin,
  recordingMargin,
  rentMargin,
  smsMargin,
  usd,
  usd4,
  useCan,
  useNumbersAdminStore,
  voiceMinutePrice,
  withMargin,
  type CountryMarginKey,
  type CountryPricing,
  type MarginKey,
  type PricingConfig,
} from '@/store/useNumbersAdminStore';
import { llmOf, voiceMinuteCost } from '@/store/voiceAiData';
import { timeAgo } from '@/utils/format';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { FieldHint } from '@/components/ui/field-hint';
import { Label } from '@/components/ui/label';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { NumField } from './shared';

const clone = (c: PricingConfig): PricingConfig => JSON.parse(JSON.stringify(c)) as PricingConfig;

function validate(c: PricingConfig): string | null {
  const bad = (v: number | null): boolean => v !== null && (!Number.isFinite(v) || v < 0 || v > 1000);
  if (Object.values(c.margins).some(bad)) return 'نسبة المكسب من 0 إلى 1000%';
  if (!Number.isInteger(c.recording.retentionDays) || c.recording.retentionDays < 1 || c.recording.retentionDays > 365) return 'مدة حفظ التسجيل من 1 إلى 365 يومًا';
  for (const k of c.countries) if (Object.values(k.margins).some(bad)) return `${k.nameAr}: المكسب من 0 إلى 1000%`;
  return null;
}

const DEFAULT_LABEL: Record<MarginKey, string> = { rent: 'الأرقام (الإيجار)', call: 'الدقيقة', sms: 'الرسالة (SMS)', recording: 'تسجيل المكالمات', voiceAi: 'المساعد الصوتي (AI)' };
/** the defaults a country can override; the voice assistant has its own card (one price for every country) */
const COUNTRY_KEYS: CountryMarginKey[] = ['rent', 'call', 'sms', 'recording'];

/** one priced line: the client's price (cost + the margin) and, in grey, what the provider charges */
function Line({ label, cost, price, digits = 4, provider = 'Twilio' }: { label?: string; cost: number; price: number; digits?: 2 | 4; provider?: string }): JSX.Element {
  const f = digits === 2 ? usd : usd4;
  return (
    <div className="flex items-baseline justify-between gap-3 text-sm">
      <span className="text-xs text-muted-foreground">{label}</span>
      <span dir="ltr" className="whitespace-nowrap">
        <b>{f(price)}</b> <span className="text-[11px] text-muted-foreground">{provider} {f(cost)}</span>
      </span>
    </div>
  );
}

function Margin({ cfg, c, k, canEdit, onChange }: { cfg: PricingConfig; c: CountryPricing; k: CountryMarginKey; canEdit: boolean; onChange: (v: number | null) => void }): JSX.Element {
  return (
    <div className="mt-2 flex items-center gap-2">
      <span className="text-[11px] text-muted-foreground">المكسب</span>
      <NumField value={c.margins[k]} nullable suffix="%" placeholder={String(cfg.margins[k])} className="w-24" disabled={!canEdit} onChange={onChange} />
    </div>
  );
}

export function PricingTab(): JSX.Element {
  const stored = useNumbersAdminStore((s) => s.pricing);
  const twilio = useNumbersAdminStore((s) => s.twilio);
  const save = useNumbersAdminStore((s) => s.savePricing);
  const sync = useNumbersAdminStore((s) => s.syncTwilioPrices);
  const showToast = useUIStore((s) => s.showToast);
  const { confirm } = useConfirm();
  const can = useCan();
  const canEdit = can(PERMS.pricing);
  const canSync = can(PERMS.twilio);
  const canVoice = can(PERMS.voice);
  const voice = useNumbersAdminStore((s) => s.voiceAi);
  const syncVoice = useNumbersAdminStore((s) => s.voiceSyncCosts);

  const [draft, setDraft] = useState<PricingConfig>(() => clone(stored));
  const [seen, setSeen] = useState(stored);
  // an update from Twilio or a save elsewhere replaces the stored config: the form follows it
  if (seen !== stored) {
    setSeen(stored);
    setDraft(clone(stored));
  }
  const dirty = useMemo(() => JSON.stringify(draft) !== JSON.stringify(stored), [draft, stored]);

  const patch = (fn: (d: PricingConfig) => void): void =>
    setDraft((d) => {
      const n = clone(d);
      fn(n);
      return n;
    });
  const patchMargin = (code: string, k: CountryMarginKey, v: number | null): void => patch((d) => { d.countries.find((c) => c.code === code)!.margins[k] = v; });

  const onSave = (): void => {
    const err = validate(draft);
    if (err) return showToast(err, 'error');
    save(draft);
    showToast('تم حفظ نسب المكسب. تسري على كل دفع جديد لـ Twilio');
  };

  const onSync = async (): Promise<void> => {
    const ok = await confirm({
      title: 'تحديث الأسعار من Twilio؟',
      message: 'يجلب أحدث أسعار Twilio لكل الدول (الأرقام والدقيقة والرسالة والتسجيل)، ولا يغيّر نسب المكسب. أي تعديل غير محفوظ في النسب سيُستبدل.',
      confirmText: 'تحديث الأسعار',
      variant: 'info',
    });
    if (!ok) return;
    const n = sync();
    showToast(`تم تحديث ${n} سعرًا من Twilio`);
  };

  const cfg = draft;
  const vCost = voiceMinuteCost(voice);
  const vPrice = voiceMinutePrice(cfg, voice);
  const onSyncVoice = async (): Promise<void> => {
    const ok = await confirm({
      title: 'مزامنة من ElevenLabs؟',
      message: 'يجلب أحدث تكلفة لدقيقة المساعد الصوتي من ElevenLabs، ولا يغيّر نسبة المكسب.',
      confirmText: 'مزامنة',
      variant: 'info',
    });
    if (!ok) return;
    syncVoice();
    showToast('تم تحديث تكلفة ElevenLabs');
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-muted/30 px-4 py-3">
        <p className="text-sm text-muted-foreground">
          <b className="text-foreground">سعر العميل = سعر Twilio + نسبة مكسبك.</b> أسعار Twilio للعرض فقط وتتغيّر هنا عندما تتغيّر عندهم، وتُحسب النسبة مع كل دفع لـ Twilio بالنسبة السارية وقتها.
        </p>
        <div className="flex items-center gap-2">
          <span className="text-xs text-muted-foreground">آخر تحديث: {twilio.lastPricingSync ? timeAgo(twilio.lastPricingSync) : 'لم يتم'}</span>
          <Button variant="outline" size="sm" className="h-9 gap-1.5" disabled={!canSync} onClick={onSync}>
            <RefreshCw className="h-4 w-4" />
            تحديث الأسعار
          </Button>
          <Button size="sm" className="h-9 gap-1.5" disabled={!canEdit || !dirty} onClick={onSave}>
            <Save className="h-4 w-4" />
            حفظ التغييرات
          </Button>
        </div>
      </div>

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2 text-base"><Percent className="h-4 w-4 text-primary" />نسب المكسب الافتراضية</CardTitle>
          <p className="text-xs text-muted-foreground">تُطبَّق على كل الدول. لتخصيص نسبة لدولة واحدة اكتبها في خانة الدولة في الجدول، والفارغ يعني الافتراضية.</p>
        </CardHeader>
        <CardContent className="flex flex-wrap items-end gap-5">
          {COUNTRY_KEYS.map((k) => (
            <div key={k} className="space-y-1.5">
              <Label>{DEFAULT_LABEL[k]}</Label>
              <NumField value={cfg.margins[k]} suffix="%" className="w-32" disabled={!canEdit} onChange={(v) => patch((d) => { d.margins[k] = v ?? 0; })} />
            </div>
          ))}
          <div className="space-y-1.5">
            <Label>مدة حفظ التسجيل (يوم)</Label>
            <NumField value={cfg.recording.retentionDays} className="w-32" disabled={!canEdit} onChange={(v) => patch((d) => { d.recording.retentionDays = v ?? 0; })} />
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-3">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <CardTitle className="flex items-center gap-2 text-base"><Bot className="h-4 w-4 text-primary" />سعر دقيقة المساعد الصوتي</CardTitle>
              <p className="mt-1 text-xs text-muted-foreground">سعر واحد لكل الدول، لأن تكلفة ElevenLabs واحدة. تُضاف على دقيقة الخط (Twilio) والتسجيل.</p>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-xs text-muted-foreground">آخر مزامنة: {voice.account.lastCostSync ? timeAgo(voice.account.lastCostSync) : 'لم تتم'}</span>
              <Button variant="outline" size="sm" className="h-9 gap-1.5" disabled={!canVoice} onClick={onSyncVoice}>
                <RefreshCw className="h-4 w-4" />
                مزامنة من ElevenLabs
              </Button>
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-4 lg:grid-cols-[1fr_auto]">
            <div className="space-y-1.5 rounded-lg border p-3 text-sm">
              <div className="flex items-center justify-between gap-6"><span className="text-muted-foreground">تكلفة ElevenLabs للدقيقة</span><b dir="ltr">{usd4(vCost.eleven)}</b></div>
              <div className="flex items-center justify-between gap-6"><span className="text-muted-foreground">تكلفة LLM للدقيقة <span className="text-[11px]">({llmOf(voice.llm).label})</span></span><b dir="ltr">{usd4(vCost.llm)}</b></div>
              <div className="flex items-center justify-between gap-6 border-t pt-1.5"><span className="font-medium">إجمالي التكلفة</span><b dir="ltr">{usd4(vCost.total)}</b></div>
            </div>
            <div className="space-y-1.5">
              <Label>نسبة المكسب</Label>
              <NumField value={cfg.margins.voiceAi} suffix="%" className="w-32" disabled={!canEdit} onChange={(v) => patch((d) => { d.margins.voiceAi = v ?? 0; })} />
            </div>
          </div>
          <div className="rounded-lg border bg-muted/30 px-4 py-3">
            <Line label="سعر العميل للدقيقة" cost={vCost.total} price={vPrice} provider="ElevenLabs" />
          </div>
          <FieldHint>دقيقة الخط (Twilio) والتسجيل يُحسبان منفصلين كالعادة. العميل يرى: المكالمة + المساعد الصوتي + التسجيل.</FieldHint>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2 text-base"><Globe2 className="h-4 w-4 text-primary" />الأسعار حسب الدولة</CardTitle>
          <p className="text-xs text-muted-foreground">
            لكل دولة: سعر شراء الأرقام (إيجار شهري) وسعر الدقيقة والرسالة وتسجيل المكالمات. بالخط العريض سعر العميل، وبجانبه سعر Twilio.
            الدولة التي لا يبيع فيها Twilio أرقامًا تظهر «غير متاح» للعميل تلقائيًا.
          </p>
        </CardHeader>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                {['الدولة', 'الأرقام (إيجار شهري)', 'المكالمات (الدقيقة)', 'الرسائل (SMS)', 'تسجيل المكالمات (الدقيقة)'].map((h) => (
                  <TableHead key={h} className="text-start">{h}</TableHead>
                ))}
              </TableRow>
            </TableHeader>
            <TableBody>
              {cfg.countries.map((c) => {
                const hasNumbers = c.offers.length > 0;
                return (
                  <TableRow key={c.code} className="align-top">
                    <TableCell className="min-w-[170px]">
                      <div className="flex items-center gap-2 font-semibold">
                        <span className="text-lg">{c.flag}</span>
                        {c.nameAr}
                      </div>
                      <div className="mt-1.5 flex flex-wrap gap-1">
                        {c.docs.length === 0 ? (
                          <span className="text-[11px] text-muted-foreground">بدون مستندات</span>
                        ) : (
                          c.docs.map((d) => <span key={d} className="rounded-full bg-muted px-2 py-0.5 text-[10.5px] text-muted-foreground">{DOC_LABEL[d]}</span>)
                        )}
                      </div>
                    </TableCell>

                    <TableCell className="min-w-[230px]">
                      {hasNumbers ? (
                        <>
                          <div className="space-y-1">
                            {c.offers.map((o) => (
                              <Line key={o.type} label={TYPE_LABEL[o.type]} cost={o.twilioMonthlyUsd} price={withMargin(o.twilioMonthlyUsd, rentMargin(cfg, c), 2)} digits={2} />
                            ))}
                          </div>
                          <Margin cfg={cfg} c={c} k="rent" canEdit={canEdit} onChange={(v) => patchMargin(c.code, 'rent', v)} />
                        </>
                      ) : (
                        <span className="text-sm text-muted-foreground">لا يبيع Twilio أرقامًا هنا (غير متاح للعميل)</span>
                      )}
                    </TableCell>

                    <TableCell className="min-w-[210px]">
                      <div className="space-y-1">
                        {hasNumbers && c.inboundTwilioPerMinUsd > 0 && <Line label="واردة" cost={c.inboundTwilioPerMinUsd} price={withMargin(c.inboundTwilioPerMinUsd, callMargin(cfg, c))} />}
                        <Line label="صادرة" cost={c.outboundTwilioPerMinUsd} price={withMargin(c.outboundTwilioPerMinUsd, callMargin(cfg, c))} />
                      </div>
                      <Margin cfg={cfg} c={c} k="call" canEdit={canEdit} onChange={(v) => patchMargin(c.code, 'call', v)} />
                    </TableCell>

                    <TableCell className="min-w-[190px]">
                      <Line cost={c.smsTwilioUsd} price={withMargin(c.smsTwilioUsd, smsMargin(cfg, c))} />
                      <Margin cfg={cfg} c={c} k="sms" canEdit={canEdit} onChange={(v) => patchMargin(c.code, 'sms', v)} />
                    </TableCell>

                    <TableCell className="min-w-[190px]">
                      {hasNumbers ? (
                        <>
                          <Line cost={c.recordingTwilioPerMinUsd} price={withMargin(c.recordingTwilioPerMinUsd, recordingMargin(cfg, c))} />
                          <Margin cfg={cfg} c={c} k="recording" canEdit={canEdit} onChange={(v) => patchMargin(c.code, 'recording', v)} />
                        </>
                      ) : (
                        <span className="text-sm text-muted-foreground">—</span>
                      )}
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}
