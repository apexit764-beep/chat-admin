import { useMemo, useState } from 'react';
import { Bot, Calculator, Globe2, Percent, PhoneOutgoing, RefreshCw, Save, Mic } from 'lucide-react';
import { useConfirm } from '@components/ui';
import { useUIStore } from '@/store/useUIStore';
import {
  CAP_LABEL,
  DOC_LABEL,
  FALLBACK_CODE,
  PERMS,
  PROVIDER_LABEL,
  TYPE_LABEL,
  cellPrice,
  usd,
  usd4,
  useCan,
  useNumbersAdminStore,
  voiceMinutePrice,
  type CountryPricing,
  type MarginKey,
  type NumberType,
  type PriceCell,
  type PricingConfig,
  type Provider,
} from '@/store/useNumbersAdminStore';
import { llmOf, voiceMinuteCost } from '@/store/voiceAiData';
import { timeAgo } from '@/utils/format';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { FieldHint } from '@/components/ui/field-hint';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { InternalCallsCard } from './InternalCallsCard';
import { NumField } from './shared';
import { RenewalCard } from './RenewalCard';

const clone = (c: PricingConfig): PricingConfig => JSON.parse(JSON.stringify(c)) as PricingConfig;
const TYPES: NumberType[] = ['local', 'mobile', 'tollfree'];
const PROVIDERS: Provider[] = ['twilio', 'telnyx'];

function validate(c: PricingConfig): string | null {
  const badPct = (v: number | null): boolean => v !== null && (!Number.isFinite(v) || v < 0 || v > 1000);
  if (Object.values(c.margins).some((m) => badPct(m))) return 'نسبة المكسب من 0 إلى 1000%';
  if (!Number.isInteger(c.recording.retentionDays) || c.recording.retentionDays < 1 || c.recording.retentionDays > 365) return 'مدة حفظ التسجيل من 1 إلى 365 يومًا';
  const cellErr = (cell: PriceCell, where: string): string | null => {
    if (badPct(cell.marginPct)) return `${where}: نسبة المكسب من 0 إلى 1000%`;
    if (cell.mode === 'fixed' && (cell.fixedUsd === null || !Number.isFinite(cell.fixedUsd) || cell.fixedUsd <= 0 || cell.fixedUsd > 10000)) return `${where}: السعر الثابت أكبر من صفر وأقل من 10,000 دولار`;
    return null;
  };
  const rows = [c.defaultCountry, ...c.countries];
  for (const r of rows) {
    const e = cellErr(r.inbound, `${r.nameAr} (الدقيقة الواردة)`) ?? r.offers.map((o) => cellErr(o.price, `${r.nameAr} (${TYPE_LABEL[o.type]})`)).find((x) => x);
    if (e) return e;
  }
  const others: [PriceCell, string][] = [[c.recording.price, 'التسجيل'], [c.outbound.call, 'الدقيقة الصادرة (الموحّد)'], [c.outbound.sms, 'الرسالة (الموحّد)']];
  c.outbound.destinations.forEach((d) => others.push([d.call, `${d.nameAr} (دقيقة صادرة)`], [d.sms, `${d.nameAr} (رسالة)`]));
  for (const [cell, where] of others) {
    const e = cellErr(cell, where);
    if (e) return e;
  }
  return null;
}

const MARGIN_LABEL: Record<Exclude<MarginKey, 'voiceAi'>, string> = { rent: 'الاشتراك الشهري', call: 'الدقيقة', sms: 'الرسالة (SMS)', recording: 'تسجيل المكالمات' };

/** one price: the client's price in bold, the provider cost read-only, the margin (empty = the default) or a fixed price */
function CellEditor({ cell, defMargin, decimals = 4, canEdit, onChange }: { cell: PriceCell; defMargin: number; decimals?: 2 | 4; canEdit: boolean; onChange: (c: PriceCell) => void }): JSX.Element {
  const f = decimals === 2 ? usd : usd4;
  const fixed = cell.mode === 'fixed';
  return (
    <div className="space-y-1.5">
      <div className="flex items-baseline justify-between gap-3 text-sm">
        <span className="text-[11px] text-muted-foreground">سعر العميل</span>
        <b dir="ltr">{f(cellPrice(cell, defMargin, decimals))}</b>
      </div>
      <div className="flex items-baseline justify-between gap-3 text-[11px] text-muted-foreground">
        <span>التكلفة</span>
        <span dir="ltr">{f(cell.costUsd)}</span>
      </div>
      <div className="flex items-center gap-2">
        <span className="text-[11px] text-muted-foreground">{fixed ? 'السعر' : 'المكسب'}</span>
        {fixed ? (
          <NumField value={cell.fixedUsd} nullable suffix="$" className="w-24" disabled={!canEdit} onChange={(v) => onChange({ ...cell, fixedUsd: v })} />
        ) : (
          <NumField value={cell.marginPct} nullable suffix="%" placeholder={String(defMargin)} className="w-24" disabled={!canEdit} onChange={(v) => onChange({ ...cell, marginPct: v })} />
        )}
      </div>
      <label className="flex items-center gap-2 text-[11px] text-muted-foreground">
        <Switch
          checked={fixed}
          disabled={!canEdit}
          onCheckedChange={(on) => onChange(on ? { ...cell, mode: 'fixed', fixedUsd: cell.fixedUsd ?? cellPrice(cell, defMargin, decimals) } : { ...cell, mode: 'margin' })}
        />
        سعر ثابت
      </label>
    </div>
  );
}

const PRICING_FLOW = [
  ['الاشتراك الشهري', 'سعر النوع في دولة الرقم', 'البطاقة'],
  ['رصيد البداية', 'بدون / 5 / 10 / 25 (الافتراضي 5)', 'البطاقة، مع أول شهر'],
  ['الدقيقة الصادرة', 'سعر دولة الوجهة، أو الموحّد', 'رصيد الرقم'],
  ['الدقيقة الواردة', 'سعر دولة الرقم', 'رصيد الرقم'],
  ['الرسالة', 'سعر دولة الوجهة، أو الموحّد', 'رصيد الرقم'],
  ['التسجيل', 'سعر دقيقة التسجيل', 'رصيد الرقم'],
  ['المساعد الصوتي', 'دقيقة واردة + دقيقة المساعد (+ التسجيل)', 'رصيد الرقم'],
  ['الرد الآلي والبريد الصوتي و«جميع الموظفين مشغولون»', 'دقيقة واردة', 'رصيد الرقم'],
  ['المكالمات الداخلية', '—', 'مجانية'],
];

export function PricingTab(): JSX.Element {
  const stored = useNumbersAdminStore((s) => s.pricing);
  const twilio = useNumbersAdminStore((s) => s.twilio);
  const save = useNumbersAdminStore((s) => s.savePricing);
  const sync = useNumbersAdminStore((s) => s.syncProviderPrices);
  const voice = useNumbersAdminStore((s) => s.voiceAi);
  const syncVoice = useNumbersAdminStore((s) => s.voiceSyncCosts);
  const showToast = useUIStore((s) => s.showToast);
  const { confirm } = useConfirm();
  const can = useCan();
  const canEdit = can(PERMS.pricing);
  const canSync = can(PERMS.twilio);
  const canVoice = can(PERMS.voice);

  const [draft, setDraft] = useState<PricingConfig>(() => clone(stored));
  const [seen, setSeen] = useState(stored);
  // a provider update or a save elsewhere replaces the stored config: the form follows it
  if (seen !== stored) {
    setSeen(stored);
    setDraft(clone(stored));
  }
  const dirty = useMemo(() => JSON.stringify(draft) !== JSON.stringify(stored), [draft, stored]);
  const error = useMemo(() => validate(draft), [draft]);

  const patch = (fn: (d: PricingConfig) => void): void =>
    setDraft((d) => {
      const n = clone(d);
      fn(n);
      return n;
    });
  const patchCountry = (code: string, fn: (c: CountryPricing) => void): void =>
    patch((d) => fn(code === FALLBACK_CODE ? d.defaultCountry : d.countries.find((c) => c.code === code)!));
  const patchOffer = (code: string, type: NumberType, fn: (o: CountryPricing['offers'][number]) => void): void =>
    patchCountry(code, (c) => fn(c.offers.find((o) => o.type === type)!));

  const onSave = (): void => {
    if (error) return showToast(error, 'error');
    const done = save(draft);
    if (!done) return showToast('تحقق من القيم ثم أعد المحاولة', 'error');
    showToast('تم حفظ الأسعار. تسري على كل دفع جديد');
  };

  const onSync = async (): Promise<void> => {
    const ok = await confirm({
      title: 'تحديث الأسعار من المزوّدين؟',
      message: 'يجلب أحدث تكلفة من Twilio وTelnyx لكل الدول (الاشتراك والدقيقة والرسالة والتسجيل)، ولا يغيّر نسب المكسب ولا الأسعار الثابتة. أي تعديل غير محفوظ سيُستبدل.',
      confirmText: 'تحديث الأسعار',
      variant: 'info',
    });
    if (!ok) return;
    const n = sync();
    showToast(`تم تحديث ${n} سعرًا`);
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

  const countryRow = (c: CountryPricing): JSX.Element => {
    const isDefault = c.code === FALLBACK_CODE;
    return (
      <TableRow key={c.code} className={`align-top ${c.available ? '' : 'bg-muted/20'}`}>
        <TableCell className="min-w-[190px]">
          <div className="flex items-center gap-2 font-semibold">
            {c.flag && <span className="text-lg">{c.flag}</span>}
            {c.nameAr}
          </div>
          <label className="mt-2 flex items-center gap-2 text-xs">
            <Switch checked={c.available} disabled={!canEdit} onCheckedChange={(on) => patchCountry(c.code, (x) => { x.available = on; })} />
            متاحة للبيع
          </label>
          {!c.available && <div className="mt-1 text-[11px] text-muted-foreground">يراها العميل «غير متاح حاليًا»</div>}
          <div className="mt-2 flex flex-wrap gap-1">
            {c.docs.length === 0 ? (
              <span className="text-[11px] text-muted-foreground">بدون مستندات</span>
            ) : (
              c.docs.map((d) => <span key={d} className="rounded-full bg-muted px-2 py-0.5 text-[10.5px] text-muted-foreground">{DOC_LABEL[d]}</span>)
            )}
          </div>
          {isDefault && <div className="mt-1 text-[11px] text-muted-foreground">تأخذ منه أي دولة ليس لها صف</div>}
        </TableCell>

        {TYPES.map((t) => {
          const o = c.offers.find((x) => x.type === t);
          return (
            <TableCell key={t} className="min-w-[210px]">
              {!o ? (
                <span className="text-sm text-muted-foreground">—</span>
              ) : (
                <div className={`space-y-2 ${o.enabled ? '' : 'opacity-60'}`}>
                  <label className="flex items-center gap-2 text-xs">
                    <Switch checked={o.enabled} disabled={!canEdit} onCheckedChange={(on) => patchOffer(c.code, t, (x) => { x.enabled = on; })} />
                    متاح للبيع
                  </label>
                  <div className="flex flex-wrap gap-1">
                    {o.caps.map((k) => <span key={k} className="rounded-full bg-muted px-2 py-0.5 text-[10.5px] text-muted-foreground">{CAP_LABEL[k]}</span>)}
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-[11px] text-muted-foreground">المزوّد</span>
                    <Select value={o.provider} disabled={!canEdit} onValueChange={(v) => patchOffer(c.code, t, (x) => { x.provider = v as Provider; })}>
                      <SelectTrigger className="h-8 w-[110px] text-xs"><SelectValue /></SelectTrigger>
                      <SelectContent>
                        {PROVIDERS.map((p) => <SelectItem key={p} value={p}>{PROVIDER_LABEL[p]}</SelectItem>)}
                      </SelectContent>
                    </Select>
                  </div>
                  <CellEditor cell={o.price} defMargin={cfg.margins.rent} decimals={2} canEdit={canEdit} onChange={(cell) => patchOffer(c.code, t, (x) => { x.price = cell; })} />
                </div>
              )}
            </TableCell>
          );
        })}

        <TableCell className="min-w-[190px]">
          <CellEditor cell={c.inbound} defMargin={cfg.margins.call} canEdit={canEdit} onChange={(cell) => patchCountry(c.code, (x) => { x.inbound = cell; })} />
        </TableCell>
      </TableRow>
    );
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-muted/30 px-4 py-3">
        <p className="text-sm text-muted-foreground">
          <b className="text-foreground">سعر العميل = تكلفة المزوّد + نسبة مكسبك، أو سعر ثابت.</b> تكلفة المزوّد للعرض فقط وتتغيّر عند «تحديث الأسعار»، وتُحسب النسبة مع كل دفع بالنسبة السارية وقتها.
        </p>
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs text-muted-foreground">آخر تحديث: {twilio.lastPricingSync ? timeAgo(twilio.lastPricingSync) : 'لم يتم'}</span>
          <Button variant="outline" size="sm" className="h-9 gap-1.5" disabled={!canSync} onClick={onSync}>
            <RefreshCw className="h-4 w-4" />
            تحديث الأسعار
          </Button>
          <Button size="sm" className="h-9 gap-1.5" disabled={!canEdit || !dirty || !!error} onClick={onSave}>
            <Save className="h-4 w-4" />
            حفظ التغييرات
          </Button>
        </div>
        {error && <p className="w-full text-xs text-destructive">{error}</p>}
      </div>

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2 text-base"><Percent className="h-4 w-4 text-primary" />نسب المكسب الافتراضية</CardTitle>
          <p className="text-xs text-muted-foreground">تُطبَّق على كل سعر لم تكتب له نسبة خاصة. لتخصيص سعر اكتب نسبته في خانته، أو اختر «سعر ثابت».</p>
        </CardHeader>
        <CardContent className="flex flex-wrap items-end gap-5">
          {(Object.keys(MARGIN_LABEL) as (keyof typeof MARGIN_LABEL)[]).map((k) => (
            <div key={k} className="space-y-1.5">
              <Label>{MARGIN_LABEL[k]}</Label>
              <NumField value={cfg.margins[k]} suffix="%" className="w-32" disabled={!canEdit} onChange={(v) => patch((d) => { d.margins[k] = v ?? 0; })} />
            </div>
          ))}
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2 text-base"><Globe2 className="h-4 w-4 text-primary" />الأسعار حسب الدولة</CardTitle>
          <p className="text-xs text-muted-foreground">
            لكل دولة: الاشتراك الشهري لكل نوع رقم، والمزوّد، والدقيقة الواردة. بالخط العريض سعر العميل، وتحته تكلفة المزوّد (للقراءة فقط). المستندات يحدّدها المزوّد.
            الدولة المغلقة، أو التي لا نوع مفتوحًا فيها، يراها العميل «غير متاح حاليًا».
          </p>
        </CardHeader>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="text-start">الدولة</TableHead>
                  {TYPES.map((t) => <TableHead key={t} className="text-start">الاشتراك الشهري — {TYPE_LABEL[t]} <span className="font-normal text-muted-foreground">· المزوّد</span></TableHead>)}
                  <TableHead className="text-start">الدقيقة الواردة</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {countryRow(cfg.defaultCountry)}
                {cfg.countries.map(countryRow)}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2 text-base"><PhoneOutgoing className="h-4 w-4 text-primary" />الأسعار الصادرة</CardTitle>
          <p className="text-xs text-muted-foreground">سعر موحّد للدقيقة والرسالة لأي وجهة، وسعر خاص لكل دولة وجهة يغطّي على الموحّد.</p>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="rounded-lg border p-3">
              <div className="mb-2 text-sm font-medium">الدقيقة الصادرة (الموحّد)</div>
              <CellEditor cell={cfg.outbound.call} defMargin={cfg.margins.call} canEdit={canEdit} onChange={(c) => patch((d) => { d.outbound.call = c; })} />
            </div>
            <div className="rounded-lg border p-3">
              <div className="mb-2 text-sm font-medium">الرسالة (الموحّد)</div>
              <CellEditor cell={cfg.outbound.sms} defMargin={cfg.margins.sms} canEdit={canEdit} onChange={(c) => patch((d) => { d.outbound.sms = c; })} />
            </div>
          </div>
          <div className="overflow-x-auto rounded-lg border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="text-start">دولة الوجهة</TableHead>
                  <TableHead className="text-start">الدقيقة الصادرة</TableHead>
                  <TableHead className="text-start">الرسالة</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {cfg.outbound.destinations.map((x, i) => (
                  <TableRow key={x.code} className="align-top">
                    <TableCell className="min-w-[150px]">
                      <div className="flex items-center gap-2 font-semibold"><span className="text-lg">{x.flag}</span>{x.nameAr}</div>
                    </TableCell>
                    <TableCell className="min-w-[190px]">
                      <CellEditor cell={x.call} defMargin={cfg.margins.call} canEdit={canEdit} onChange={(c) => patch((d) => { d.outbound.destinations[i].call = c; })} />
                    </TableCell>
                    <TableCell className="min-w-[190px]">
                      <CellEditor cell={x.sms} defMargin={cfg.margins.sms} canEdit={canEdit} onChange={(c) => patch((d) => { d.outbound.destinations[i].sms = c; })} />
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2 text-base"><Mic className="h-4 w-4 text-primary" />التسجيل</CardTitle>
          <p className="text-xs text-muted-foreground">سعر دقيقة التسجيل ومدة الحفظ. يُخصم من رصيد الرقم مع المكالمة.</p>
        </CardHeader>
        <CardContent className="flex flex-wrap items-start gap-6">
          <div className="min-w-[200px] rounded-lg border p-3">
            <div className="mb-2 text-sm font-medium">سعر دقيقة التسجيل</div>
            <CellEditor cell={cfg.recording.price} defMargin={cfg.margins.recording} canEdit={canEdit} onChange={(c) => patch((d) => { d.recording.price = c; })} />
          </div>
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
              <p className="mt-1 text-xs text-muted-foreground">سعر واحد لكل الدول، لأن تكلفة ElevenLabs واحدة. يُخصم من رصيد الرقم مع الدقيقة الواردة والتسجيل.</p>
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
            <div className="flex items-baseline justify-between gap-3 text-sm">
              <span className="text-xs text-muted-foreground">سعر العميل للدقيقة</span>
              <span dir="ltr"><b>{usd4(vPrice)}</b> <span className="text-[11px] text-muted-foreground">ElevenLabs {usd4(vCost.total)}</span></span>
            </div>
          </div>
          <FieldHint>دقيقة الخط الواردة والتسجيل يُحسبان منفصلين. العميل يرى: المكالمة + المساعد الصوتي + التسجيل.</FieldHint>
        </CardContent>
      </Card>

      <InternalCallsCard />

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2 text-base"><Calculator className="h-4 w-4 text-primary" />كيف يُحسب على العميل</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="overflow-x-auto rounded-lg border">
            <Table>
              <TableHeader>
                <TableRow>
                  {['البند', 'يُحسب كـ', 'يُدفع من'].map((h) => <TableHead key={h} className="text-start">{h}</TableHead>)}
                </TableRow>
              </TableHeader>
              <TableBody>
                {PRICING_FLOW.map(([a, b, c]) => (
                  <TableRow key={a}>
                    <TableCell className="font-medium">{a}</TableCell>
                    <TableCell>{b}</TableCell>
                    <TableCell>{c}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
          <p className="text-xs text-muted-foreground">كل البنود بالدقيقة التي بدأت، وأقل شيء دقيقة. المكالمة الصادرة التي لم يُرد عليها أو أُلغيت مجانية.</p>
        </CardContent>
      </Card>

      <RenewalCard />
    </div>
  );
}
