import { Fragment, useMemo, useState } from 'react';
import { CloudDownload, Mic, Percent, Phone, Save } from 'lucide-react';
import { useConfirm } from '@components/ui';
import { useUIStore } from '@/store/useUIStore';
import {
  CAP_LABEL,
  DOC_LABEL,
  PERMS,
  TYPE_LABEL,
  callMargin,
  inboundMargin,
  profitPct,
  recordingClientPerMin,
  rentMargin,
  smsMargin,
  usd,
  usd4,
  useCan,
  useNumbersAdminStore,
  withMargin,
  type CountryPricing,
  type DestinationPricing,
  type Offer,
  type PricingConfig,
} from '@/store/useNumbersAdminStore';
import { timeAgo } from '@/utils/format';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { NumField } from './shared';

const clone = (c: PricingConfig): PricingConfig => JSON.parse(JSON.stringify(c)) as PricingConfig;

function validate(c: PricingConfig): string | null {
  const m = Object.values(c.margins);
  if (m.some((x) => !Number.isFinite(x) || x < 0 || x > 1000)) return 'نسبة المكسب من 0 إلى 1000%';
  if (!(c.recording.twilioPerMinUsd >= 0) || !Number.isFinite(c.recording.twilioPerMinUsd)) return 'تكلفة التسجيل في الدقيقة رقم صحيح';
  if (!Number.isInteger(c.recording.retentionDays) || c.recording.retentionDays < 1 || c.recording.retentionDays > 365) return 'مدة حفظ التسجيل من 1 إلى 365 يومًا';
  for (const k of c.countries) {
    if (k.rentMarginPct !== null && (k.rentMarginPct < 0 || k.rentMarginPct > 1000)) return `${k.nameAr}: المكسب من 0 إلى 1000%`;
    if (k.inboundTwilioPerMinUsd < 0) return `${k.nameAr}: التكلفة لا تكون سالبة`;
    for (const o of k.offers) {
      if (o.twilioMonthlyUsd < 0) return `${k.nameAr}: التكلفة لا تكون سالبة`;
      if (o.marginPct !== null && (o.marginPct < 0 || o.marginPct > 1000)) return `${k.nameAr}: المكسب من 0 إلى 1000%`;
    }
  }
  for (const d of c.destinations) {
    if (d.twilioCallPerMinUsd < 0 || d.twilioSmsUsd < 0) return `${d.nameAr}: التكلفة لا تكون سالبة`;
    for (const v of [d.callMarginPct, d.smsMarginPct]) if (v !== null && (v < 0 || v > 1000)) return `${d.nameAr}: المكسب من 0 إلى 1000%`;
  }
  return null;
}

function Profit({ cost, price, digits = 2 }: { cost: number; price: number; digits?: number }): JSX.Element {
  const p = price - cost;
  return (
    <span className="whitespace-nowrap text-emerald-700" dir="ltr">
      +${p.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: digits })} <span className="text-[11px] text-muted-foreground">({Math.round(profitPct(cost, price))}%)</span>
    </span>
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

  const [draft, setDraft] = useState<PricingConfig>(() => clone(stored));
  const [seen, setSeen] = useState(stored);
  // a sync or a save elsewhere replaces the stored config: the form follows it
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
  const patchCountry = (code: string, fn: (c: CountryPricing) => void): void => patch((d) => fn(d.countries.find((c) => c.code === code)!));
  const patchOffer = (code: string, type: string, fn: (o: Offer) => void): void => patchCountry(code, (c) => fn(c.offers.find((o) => o.type === type)!));
  const patchDest = (code: string, fn: (x: DestinationPricing) => void): void => patch((d) => fn(d.destinations.find((x) => x.code === code)!));

  const onSave = (): void => {
    const err = validate(draft);
    if (err) return showToast(err, 'error');
    save(draft);
    showToast('تم حفظ الأسعار والمكسب. تسري على كل دفع جديد لـ Twilio');
  };

  const onSync = async (): Promise<void> => {
    const ok = await confirm({
      title: 'جلب الأسعار من Twilio؟',
      message: 'يحدّث تكاليف Twilio فقط (الإيجار والمكالمات والرسائل) من واجهة أسعار Twilio، ولا يغيّر نسب المكسب. أي تعديل غير محفوظ في هذه الصفحة سيُستبدل.',
      confirmText: 'جلب الأسعار',
      variant: 'info',
    });
    if (!ok) return;
    const n = sync();
    showToast(`تم تحديث ${n} سعرًا من Twilio`);
  };

  const cfg = draft;
  const recClient = recordingClientPerMin(cfg);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-muted/30 px-4 py-3">
        <p className="text-sm text-muted-foreground">
          <b className="text-foreground">سعر العميل = تكلفة Twilio × (1 + نسبة المكسب)</b>، ويُحسب مع كل دفع لـ Twilio (إيجار، تجديد، دقيقة مكالمة، رسالة، دقيقة تسجيل) بالنسبة السارية وقتها.
        </p>
        <div className="flex items-center gap-2">
          <span className="text-xs text-muted-foreground">آخر جلب من Twilio: {twilio.lastPricingSync ? timeAgo(twilio.lastPricingSync) : 'لم يتم'}</span>
          <Button variant="outline" size="sm" className="h-9 gap-1.5" disabled={!canSync} onClick={onSync}>
            <CloudDownload className="h-4 w-4" />
            جلب الأسعار من Twilio
          </Button>
          <Button size="sm" className="h-9 gap-1.5" disabled={!canEdit || !dirty} onClick={onSave}>
            <Save className="h-4 w-4" />
            حفظ التغييرات
          </Button>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2 text-base"><Percent className="h-4 w-4 text-primary" />نسب المكسب الافتراضية</CardTitle>
            <p className="text-xs text-muted-foreground">تُطبَّق حيث لا توجد نسبة خاصة بدولة أو نوع رقم أو وجهة.</p>
          </CardHeader>
          <CardContent className="grid grid-cols-2 gap-4">
            {([['rent', 'إيجار الأرقام'], ['call', 'دقيقة المكالمات'], ['sms', 'الرسالة (SMS)'], ['recording', 'تسجيل المكالمات']] as const).map(([k, label]) => (
              <div key={k} className="space-y-1.5">
                <Label>{label}</Label>
                <NumField value={cfg.margins[k]} suffix="%" className="w-32" disabled={!canEdit} onChange={(v) => patch((d) => { d.margins[k] = v ?? 0; })} />
              </div>
            ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2 text-base"><Mic className="h-4 w-4 text-primary" />تسجيل المكالمات</CardTitle>
            <p className="text-xs text-muted-foreground">يُحسب على كل دقيقة من مدة المكالمة المسجّلة.</p>
          </CardHeader>
          <CardContent className="grid grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <Label>تكلفة Twilio / دقيقة</Label>
              <NumField value={cfg.recording.twilioPerMinUsd} suffix="$" className="w-32" disabled={!canEdit} onChange={(v) => patch((d) => { d.recording.twilioPerMinUsd = v ?? 0; })} />
            </div>
            <div className="space-y-1.5">
              <Label>مدة حفظ التسجيل (يوم)</Label>
              <NumField value={cfg.recording.retentionDays} className="w-32" disabled={!canEdit} onChange={(v) => patch((d) => { d.recording.retentionDays = v ?? 0; })} />
            </div>
            <div className="col-span-2 rounded-lg border bg-muted/30 px-3 py-2 text-sm">
              سعر العميل <b dir="ltr">{usd4(recClient)}</b> / دقيقة · ربحك <Profit cost={cfg.recording.twilioPerMinUsd} price={recClient} digits={4} />
            </div>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2 text-base"><Phone className="h-4 w-4 text-primary" />أرقام الدول (الإيجار الشهري)</CardTitle>
          <p className="text-xs text-muted-foreground">
            لكل دولة ونوع رقم: تكلفة Twilio ونسبة المكسب. الحقل الفارغ = النسبة الافتراضية (نسبة الدولة ثم الافتراضية). إيقاف الدولة أو النوع يعرضه «غير متاح» للعميل.
          </p>
        </CardHeader>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                {['الدولة', 'للعملاء', 'مكسب الدولة', 'النوع', 'تكلفة Twilio / شهر', 'مكسب النوع', 'سعر العميل / شهر', 'ربحك / شهر'].map((h) => (
                  <TableHead key={h} className="text-start">{h}</TableHead>
                ))}
              </TableRow>
            </TableHeader>
            <TableBody>
              {cfg.countries.map((c) => {
                const rows = Math.max(1, c.offers.length);
                return (
                  <Fragment key={c.code}>
                    {(c.offers.length ? c.offers : [null]).map((o, i) => (
                      <TableRow key={`${c.code}_${o?.type ?? 'none'}`} className={`${i === 0 ? 'border-t-2' : ''} ${!c.enabled ? 'opacity-60' : ''}`}>
                        {i === 0 && (
                          <>
                            <TableCell rowSpan={rows} className="min-w-[160px] align-top">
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
                            <TableCell rowSpan={rows} className="align-top">
                              <Switch checked={c.enabled} disabled={!canEdit} onCheckedChange={(v) => patchCountry(c.code, (x) => { x.enabled = v; })} aria-label={`تفعيل ${c.nameAr}`} />
                              <p className="mt-1 text-[11px] text-muted-foreground">{c.enabled ? 'متاحة' : 'غير متاحة'}</p>
                            </TableCell>
                            <TableCell rowSpan={rows} className="align-top">
                              <NumField value={c.rentMarginPct} nullable suffix="%" placeholder={String(cfg.margins.rent)} disabled={!canEdit} onChange={(v) => patchCountry(c.code, (x) => { x.rentMarginPct = v; })} />
                            </TableCell>
                          </>
                        )}
                        {o ? (
                          <>
                            <TableCell className="whitespace-nowrap text-sm">
                              <div className="flex items-center gap-2">
                                <Switch checked={o.enabled} disabled={!canEdit} onCheckedChange={(v) => patchOffer(c.code, o.type, (x) => { x.enabled = v; })} aria-label={`تفعيل ${TYPE_LABEL[o.type]}`} />
                                <div>
                                  <b>{TYPE_LABEL[o.type]}</b>
                                  <p className="text-[10.5px] text-muted-foreground">{o.caps.map((k) => CAP_LABEL[k]).join(' · ')}</p>
                                </div>
                              </div>
                            </TableCell>
                            <TableCell><NumField value={o.twilioMonthlyUsd} suffix="$" disabled={!canEdit} onChange={(v) => patchOffer(c.code, o.type, (x) => { x.twilioMonthlyUsd = v ?? 0; })} /></TableCell>
                            <TableCell><NumField value={o.marginPct} nullable suffix="%" placeholder={String(rentMargin(cfg, c))} disabled={!canEdit} onChange={(v) => patchOffer(c.code, o.type, (x) => { x.marginPct = v; })} /></TableCell>
                            <TableCell className="font-semibold" dir="ltr">{usd(withMargin(o.twilioMonthlyUsd, rentMargin(cfg, c, o), 2))}</TableCell>
                            <TableCell><Profit cost={o.twilioMonthlyUsd} price={withMargin(o.twilioMonthlyUsd, rentMargin(cfg, c, o), 2)} /></TableCell>
                          </>
                        ) : (
                          <TableCell colSpan={5} className="text-sm text-muted-foreground">لا توجد أنواع أرقام لهذه الدولة (تظهر «غير متاح» للعميل)</TableCell>
                        )}
                      </TableRow>
                    ))}
                  </Fragment>
                );
              })}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base">المكالمات الواردة على أرقام الدولة</CardTitle>
            <p className="text-xs text-muted-foreground">دقيقة المكالمة الواردة، بمكسب المكالمات الافتراضي ({cfg.margins.call}%).</p>
          </CardHeader>
          <CardContent className="p-0">
            <Table>
              <TableHeader>
                <TableRow>
                  {['الدولة', 'تكلفة Twilio / دقيقة', 'سعر العميل / دقيقة', 'ربحك'].map((h) => <TableHead key={h} className="text-start">{h}</TableHead>)}
                </TableRow>
              </TableHeader>
              <TableBody>
                {cfg.countries.filter((c) => c.offers.length > 0 || c.inboundTwilioPerMinUsd > 0).map((c) => {
                  const price = withMargin(c.inboundTwilioPerMinUsd, inboundMargin(cfg));
                  return (
                    <TableRow key={c.code}>
                      <TableCell className="whitespace-nowrap font-medium">{c.flag} {c.nameAr}</TableCell>
                      <TableCell><NumField value={c.inboundTwilioPerMinUsd} suffix="$" disabled={!canEdit} onChange={(v) => patchCountry(c.code, (x) => { x.inboundTwilioPerMinUsd = v ?? 0; })} /></TableCell>
                      <TableCell className="font-semibold" dir="ltr">{usd4(price)}</TableCell>
                      <TableCell><Profit cost={c.inboundTwilioPerMinUsd} price={price} digits={4} /></TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base">المكالمات والرسائل الصادرة (حسب بلد الوجهة)</CardTitle>
            <p className="text-xs text-muted-foreground">الحقل الفارغ = المكسب الافتراضي (مكالمات {cfg.margins.call}%، رسائل {cfg.margins.sms}%).</p>
          </CardHeader>
          <CardContent className="p-0">
            <Table>
              <TableHeader>
                <TableRow>
                  {['الوجهة', 'Twilio / دقيقة', 'مكسب', 'العميل / دقيقة', 'Twilio / رسالة', 'مكسب', 'العميل / رسالة'].map((h, i) => <TableHead key={`${h}${i}`} className="text-start text-xs">{h}</TableHead>)}
                </TableRow>
              </TableHeader>
              <TableBody>
                {cfg.destinations.map((d) => (
                  <TableRow key={d.code}>
                    <TableCell className="whitespace-nowrap font-medium">{d.flag} {d.nameAr}</TableCell>
                    <TableCell><NumField value={d.twilioCallPerMinUsd} className="w-20" disabled={!canEdit} onChange={(v) => patchDest(d.code, (x) => { x.twilioCallPerMinUsd = v ?? 0; })} /></TableCell>
                    <TableCell><NumField value={d.callMarginPct} nullable suffix="%" className="w-20" placeholder={String(cfg.margins.call)} disabled={!canEdit} onChange={(v) => patchDest(d.code, (x) => { x.callMarginPct = v; })} /></TableCell>
                    <TableCell className="whitespace-nowrap text-sm font-semibold" dir="ltr">{usd4(withMargin(d.twilioCallPerMinUsd, callMargin(cfg, d)))}</TableCell>
                    <TableCell><NumField value={d.twilioSmsUsd} className="w-20" disabled={!canEdit} onChange={(v) => patchDest(d.code, (x) => { x.twilioSmsUsd = v ?? 0; })} /></TableCell>
                    <TableCell><NumField value={d.smsMarginPct} nullable suffix="%" className="w-20" placeholder={String(cfg.margins.sms)} disabled={!canEdit} onChange={(v) => patchDest(d.code, (x) => { x.smsMarginPct = v; })} /></TableCell>
                    <TableCell className="whitespace-nowrap text-sm font-semibold" dir="ltr">{usd4(withMargin(d.twilioSmsUsd, smsMargin(cfg, d)))}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
