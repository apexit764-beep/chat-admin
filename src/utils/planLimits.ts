import { CUSTOM_LIMIT, UNLIMITED, type PlanLimits } from '@/types';

/**
 * The nine allowances, in the order the approved sheet lists them.
 * `allowZero`: for this one 0 is a real value (the plan does not include the service),
 * not «not filled in».
 */
export type LimitKind = 'number' | 'toggle' | 'interval';
export const LIMIT_FIELDS: Array<{ key: keyof PlanLimits; label: string; hint?: string; allowZero?: boolean; kind?: LimitKind }> = [
  { key: 'conversations', label: 'المحادثات / شهر', hint: 'الوحدة = عميل × قناة × شهر ميلادي' },
  { key: 'messages', label: 'الرسائل', hint: 'الرسائل داخل المحادثة' },
  { key: 'accounts', label: 'الحسابات والأرقام المربوطة', hint: 'عدد الحسابات لا أنواع القنوات' },
  { key: 'agents', label: 'الموظفين', hint: 'لا يشمل المالك' },
  { key: 'aiAgents', label: 'الموظفون الأذكياء', hint: 'موظفون بالذكاء الاصطناعي في فريق العميل، 0 = لا تشملها', allowZero: true },
  { key: 'contacts', label: 'العملاء' },
  { key: 'departments', label: 'الأقسام' },
  { key: 'whatsappCampaigns', label: 'حملات واتساب / شهر' },
  { key: 'emailCampaigns', label: 'حملات بريد / شهر' },
  { key: 'otpMessages', label: 'رسائل OTP / شهر', hint: 'خدمة المطورين: 0 = الباقة لا تشملها', allowZero: true },
  { key: 'dataSources', label: 'مصادر البيانات', hint: 'عدد المصادر المسموح للعميل، 0 = لا تشملها', allowZero: true },
  { key: 'dataSourceRecords', label: 'السجلات المتزامنة / مصدر', hint: 'الحد الأقصى للسجلات لكل مصدر' },
  { key: 'dataSourceSearches', label: 'عمليات البحث / شهر', hint: 'عبر كل المصادر' },
  { key: 'dataSourceMinSyncMinutes', label: 'أقل فترة بين المزامنات', hint: 'كل 15 دقيقة أو ساعة أو يوميًا', kind: 'interval' },
  { key: 'dataSourcePrivateApi', label: 'API خاص', hint: 'متاح في الباقة أم لا', allowZero: true, kind: 'toggle' },
  { key: 'dataSourceAssistantSearch', label: 'بحث المساعد الذكي في المصادر', hint: 'متاح في الباقة أم لا', allowZero: true, kind: 'toggle' },
  { key: 'phoneNumbers', label: 'الأرقام والاتصالات (عدد الأرقام)', hint: 'أرقام Twilio المسموح للعميل، 0 = لا تشملها', allowZero: true },
  { key: 'numbersRecording', label: 'تسجيل المكالمات', hint: 'متاح في الباقة أم لا', allowZero: true, kind: 'toggle' },
];

export const SYNC_INTERVALS: Array<[number, string]> = [
  [15, 'كل 15 دقيقة'],
  [60, 'كل ساعة'],
  [1440, 'يوميًا'],
];

/** how a field's value reads, by its kind */
export function fieldText(f: { kind?: LimitKind }, v: number | undefined): string {
  if (v === undefined) return '—';
  if (v === CUSTOM_LIMIT) return 'مخصّص';
  if (f.kind === 'toggle') return v >= 1 ? 'متاح' : 'غير متاح';
  if (f.kind === 'interval') return SYNC_INTERVALS.find(([m]) => m === v)?.[1] ?? `كل ${v} دقيقة`;
  return limitText(v);
}

/** like isLimitReduced, but a longer sync gap is the worse value */
export function isFieldReduced(f: { kind?: LimitKind }, now: number, next: number): boolean {
  if (f.kind === 'interval') {
    if (now === CUSTOM_LIMIT && next === CUSTOM_LIMIT) return false;
    if (now === CUSTOM_LIMIT) return true;
    if (next === CUSTOM_LIMIT) return false;
    return next > now;
  }
  return isLimitReduced(now, next);
}

export const LIMIT_LABELS: Record<keyof PlanLimits, string> = Object.fromEntries(
  LIMIT_FIELDS.map((f) => [f.key, f.label])
) as Record<keyof PlanLimits, string>;

/** `-1` and `-2` are sentinels, not counts — never print them raw. */
export function limitText(v: number | undefined): string {
  if (v === undefined) return '—';
  if (v === UNLIMITED) return 'غير محدود';
  if (v === CUSTOM_LIMIT) return 'مخصّص';
  return v.toLocaleString('en-US');
}

/** the compact form for table cells */
export function limitShort(v: number | undefined): string {
  if (v === undefined) return '—';
  if (v === UNLIMITED) return '∞';
  if (v === CUSTOM_LIMIT) return 'مخصّص';
  return v.toLocaleString('en-US');
}

/**
 * True when `next` gives the client less room than `now`. Unlimited and custom
 * both count as "no ceiling", so moving away from either is a reduction.
 */
export function isLimitReduced(now: number, next: number): boolean {
  const open = (v: number): boolean => v === UNLIMITED || v === CUSTOM_LIMIT;
  if (open(now) && open(next)) return false;
  if (open(now)) return true;
  if (open(next)) return false;
  return next < now;
}
