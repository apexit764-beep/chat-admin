import { create } from 'zustand';
import { useAuthStore } from '@/store/useAuthStore';
import { useAdminStore } from '@/store/useAdminStore';
import type { ActivityAction } from '@/store/adminMockData';
import type { PlanTier } from '@/types';
import {
  DIALECTS,
  DIALECT_LABEL,
  SEED_VOICE_AI,
  TIER_LABEL,
  llmOf,
  voiceMinuteCost,
  type Dialect,
  type Gender,
  type LibraryVoice,
  type VoiceAiConfig,
  type VoiceItem,
  type VoiceLimits,
} from '@/store/voiceAiData';

/* ------------------------------------------------------------------ *
 * «الأرقام والاتصالات» — the admin side of the client numbers feature.
 * THE CLIENT PORTAL IS THE REFERENCE: every value the client reads has ONE place here, and
 * nothing here may exist without an effect at the client. Mock data only; nothing places a call.
 *
 * Money rule: the client pays the provider's cost × (1 + margin%) OR a fixed price for the cell,
 * computed at every payment with the price in force at that moment.
 *  - the monthly subscription is paid from the CARD (Paymob) and never from the balance;
 *  - every number has its OWN balance: outbound/inbound minutes, messages, recording and the
 *    voice assistant minute are taken from it;
 *  - the number stops by itself when the renewal payment fails (see RENEWAL).
 *
 * CLIENT CONTRACT — what the client reads from here (for the backend):
 *
 *  | at the client                                                                  | here                                                |
 *  |--------------------------------------------------------------------------------|-----------------------------------------------------|
 *  | NumberCountry: offers (type, monthlyUsd, caps), docs, inboundPerMinUsd,       | «الأسعار والمكسب» ← جدول الدول (`pricing.countries`)|
 *  |   «غير متاح حاليًا» when there is no offer                                     |   (`exportClientCatalog().countries`)               |
 *  | DEFAULT_COUNTRY_OFFER (any country without a row)                              | «الأسعار والمكسب» ← «باقي الدول (افتراضي)»          |
 *  |                                                                                |   (`pricing.defaultCountry`)                        |
 *  | DEFAULT_RATE {callUsd, smsUsd} and DEST_RATES                                  | «الأسعار والمكسب» ← الأسعار الصادرة                  |
 *  |                                                                                |   (`pricing.outbound.call/sms/destinations`)        |
 *  | RECORDING {perMinUsd, retentionDays}                                           | «الأسعار والمكسب» ← التسجيل (`pricing.recording`)   |
 *  | RENEWAL {noticeDays, chargeHoursBefore, retryAfterHours}                       | «التجديد الشهري» (`renewal`)                         |
 *  | NUMBERS_TOPUP {packs, minUsd, maxUsd} and LOW_BALANCE_USD                      | «الأرصدة» ← «إعدادات الرصيد» (`balanceSettings`)    |
 *  | VOICE_AI {perMinUsd, availability, dialects, voices, maxInstructions,          | «المساعد الصوتي» + «الأسعار والمكسب»                 |
 *  |   maxCallMinutes, maxConcurrentCalls, disclosure}                              |   (`voiceAi`, `voiceStops`, `voiceMinutePrice`)     |
 *  | INTERNAL_PLAN.monthlyUsd (optional internal-calls subscription, paid from card)| «الأسعار والمكسب» ← «المكالمات الداخلية»            |
 *  |                                                                                |   ← «الاشتراك الشهري» (`internalCalls.monthlyUsd`)  |
 *  | STATUS_LABEL (the 6 number statuses)                                           | the statuses in every tab (`STATUS_LABEL`)          |
 *  | document status (none / in_review / approved / rejected) + the reason          | «حالة المستندات» (`docRecords`)                      |
 *
 * Backend only (never shown to the client): the PROVIDER of each country and number type
 * (Twilio, or Telnyx for the Arab countries) is chosen here; its keys never show after saving.
 * ------------------------------------------------------------------ */

export type NumberType = 'local' | 'mobile' | 'tollfree';
export type Cap = 'voice' | 'sms' | 'whatsapp';
export type DocKey = 'cr' | 'address' | 'id';
export type Provider = 'twilio' | 'telnyx';
export type NumberStatus = 'pending_docs' | 'in_review' | 'pending_payment' | 'active' | 'payment_failed' | 'ended';
/** movements that appear in «المكالمات والرسائل» */
export type ChargeKind = 'call_out' | 'call_in' | 'sms_out' | 'sms_in';
export type CallStatus = 'completed' | 'missed' | 'cancelled' | 'delivered';
/** who handled an inbound call (or the test of the assistant) */
export type CallVia = 'staff' | 'ivr' | 'voicemail' | 'allBusy' | 'ai' | 'ai_test';
export type DocStatus = 'none' | 'in_review' | 'approved' | 'rejected';

export const TYPE_LABEL: Record<NumberType, string> = { local: 'أرضي محلي', mobile: 'موبايل', tollfree: 'خدمة عملاء مجاني للمتصل (800)' };
export const CAP_LABEL: Record<Cap, string> = { voice: 'مكالمات', sms: 'SMS', whatsapp: 'واتساب' };
export const DOC_LABEL: Record<DocKey, string> = { cr: 'السجل التجاري', address: 'إثبات عنوان داخل الدولة', id: 'هوية المسؤول' };
export const PROVIDER_LABEL: Record<Provider, string> = { twilio: 'Twilio', telnyx: 'Telnyx' };
/** the exact words of the client portal */
export const STATUS_LABEL: Record<NumberStatus, string> = {
  pending_docs: 'بانتظار المستندات',
  in_review: 'بانتظار الاعتماد',
  pending_payment: 'معتمد — بانتظار الدفع',
  active: 'مفعّل',
  payment_failed: 'فشل الدفع',
  ended: 'انتهى الاشتراك',
};
/** a number that still works: active, or failed to renew but running until its subscription ends */
export const isWorking = (s: NumberStatus): boolean => s === 'active' || s === 'payment_failed';
export const KIND_LABEL: Record<ChargeKind, string> = { call_out: 'مكالمة صادرة', call_in: 'مكالمة واردة', sms_out: 'رسالة صادرة', sms_in: 'رسالة واردة' };
export const CALL_STATUS_LABEL: Record<CallStatus, string> = { completed: 'مكتملة', missed: 'لم يُرد', cancelled: 'ملغاة', delivered: 'تم التسليم' };
export const VIA_LABEL: Record<CallVia, string> = {
  staff: 'الموظفون',
  ivr: 'القائمة الصوتية',
  voicemail: 'البريد الصوتي',
  allBusy: 'جميع الموظفين مشغولون',
  ai: 'المساعد الصوتي',
  ai_test: 'تجربة المساعد الصوتي',
};
export const DOC_STATUS_LABEL: Record<DocStatus, string> = { none: 'لم يرفع المستندات بعد', in_review: 'قيد مراجعة المزوّد', approved: 'اعتُمدت — بانتظار الدفع', rejected: 'مرفوضة' };
export const ROUTE_MODE_LABEL: Record<'role' | 'order' | 'all', string> = { role: 'بالدور', order: 'بالترتيب', all: 'الكل' };

export const PERMS = {
  view: 'numbers.admin.view',
  pricing: 'numbers.admin.pricing',
  control: 'numbers.admin.control',
  twilio: 'numbers.admin.twilio',
  voice: 'numbers.admin.voice',
} as const;

/** the demo admin holds every permission; real checks come from the roles in «الموظفين والصلاحيات» */
export function useCan(): (perm: (typeof PERMS)[keyof typeof PERMS]) => boolean {
  const role = useAuthStore((s) => s.user?.role);
  return () => role === 'admin';
}

/* ----------------------------- pricing ----------------------------- */

export type PriceMode = 'margin' | 'fixed';

/**
 * One price the client pays. `costUsd` is what the provider charges and is READ-ONLY (it follows the provider).
 * The admin chooses how the client price is made: the cost + a margin (the cell's own, else the default of its item)
 * or a FIXED price. The client accepts both.
 */
export interface PriceCell {
  costUsd: number;
  mode: PriceMode;
  fixedUsd: number | null;
  /** a margin for this cell only; null = the default margin of that item */
  marginPct: number | null;
}

/** every default margin: the voice assistant has one price for all countries (ElevenLabs costs the same everywhere) */
export type MarginKey = 'rent' | 'call' | 'sms' | 'recording' | 'voiceAi';

export interface Offer {
  type: NumberType;
  /** false = the type is not sold in this country */
  enabled: boolean;
  caps: Cap[];
  /** which provider sells this type here (backend only) */
  provider: Provider;
  /** the MONTHLY SUBSCRIPTION of a number of this type (paid from the card) */
  price: PriceCell;
}

/** one country row. `available` off, or no enabled offer, = the client sees «غير متاح حاليًا» */
export interface CountryPricing {
  code: string;
  nameAr: string;
  flag: string;
  dial: string;
  available: boolean;
  /** the documents the provider asks for (read-only) */
  docs: DocKey[];
  offers: Offer[];
  /** a minute of an INBOUND call to a number of this country */
  inbound: PriceCell;
}

/** an outbound destination with its own price (it overrides the unified price) */
export interface DestRate {
  code: string;
  nameAr: string;
  flag: string;
  call: PriceCell;
  sms: PriceCell;
}

export interface PricingConfig {
  /** the default profit margin of each item */
  margins: Record<MarginKey, number>;
  recording: { price: PriceCell; retentionDays: number };
  /** «باقي الدول (افتراضي)» = DEFAULT_COUNTRY_OFFER: any country without its own row takes its types, prices, documents and inbound minute */
  defaultCountry: CountryPricing;
  countries: CountryPricing[];
  /** the unified outbound minute and message (DEFAULT_RATE), and the destinations with a special price (DEST_RATES) */
  outbound: { call: PriceCell; sms: PriceCell; destinations: DestRate[] };
}

/** cost × (1 + margin%), rounded up to the given decimals so a price never falls below the cost plus margin */
export function withMargin(cost: number, pct: number, decimals = 4): number {
  const f = 10 ** decimals;
  return Math.max(0, Math.ceil(cost * (1 + pct / 100) * f - 1e-9)) / f;
}

export const profitPct = (cost: number, price: number): number => (cost > 0 ? ((price - cost) / cost) * 100 : 0);

/** what the client pays for a cell: the fixed price, or the cost + the margin in force */
export function cellPrice(cell: PriceCell, defaultMarginPct: number, decimals = 4): number {
  if (cell.mode === 'fixed' && cell.fixedUsd !== null) return cell.fixedUsd;
  return withMargin(cell.costUsd, cell.marginPct ?? defaultMarginPct, decimals);
}
/** the margin that the price of a cell really carries (for display) */
export const cellMargin = (cell: PriceCell, defaultMarginPct: number, decimals = 4): number => profitPct(cell.costUsd, cellPrice(cell, defaultMarginPct, decimals));

export const FALLBACK_CODE = '*';
/** the country row for a code, falling back to «باقي الدول (افتراضي)» */
export const countryOf = (cfg: PricingConfig, code: string): CountryPricing => cfg.countries.find((x) => x.code === code) ?? cfg.defaultCountry;
/** the offers the client really sees for a country (none when the country is off) */
export const soldOffers = (c: CountryPricing): Offer[] => (c.available ? c.offers.filter((o) => o.enabled) : []);
export const isCountrySold = (c: CountryPricing): boolean => soldOffers(c).length > 0;

export const monthlyPrice = (cfg: PricingConfig, code: string, type: NumberType): number => {
  const o = countryOf(cfg, code).offers.find((x) => x.type === type);
  return o ? cellPrice(o.price, cfg.margins.rent, 2) : 0;
};
export const inboundPrice = (cfg: PricingConfig, code: string): number => cellPrice(countryOf(cfg, code).inbound, cfg.margins.call);
export const recordingPrice = (cfg: PricingConfig): number => cellPrice(cfg.recording.price, cfg.margins.recording);
/** the outbound minute and message to a destination: its own price, else the unified one */
export function outboundRate(cfg: PricingConfig, code: string): { call: number; sms: number; special: boolean } {
  const d = cfg.outbound.destinations.find((x) => x.code === code);
  if (d) return { call: cellPrice(d.call, cfg.margins.call), sms: cellPrice(d.sms, cfg.margins.sms), special: true };
  return { call: cellPrice(cfg.outbound.call, cfg.margins.call), sms: cellPrice(cfg.outbound.sms, cfg.margins.sms), special: false };
}
/** the price of ONE outbound minute for a number of this country (the badge rules of the client use it) */
export const numberMinutePrice = (cfg: PricingConfig, country: string): number => outboundRate(cfg, country).call;

/** «نفد»: below one outbound minute. «على وشك النفاد»: from one minute up to the threshold, with auto-recharge off */
export function balanceBadge(cfg: PricingConfig, n: Pick<ClientNumber, 'country' | 'balanceUsd' | 'autoRecharge'>, lowUsd: number): 'out' | 'low' | null {
  const minute = numberMinutePrice(cfg, n.country);
  if (n.balanceUsd < minute) return 'out';
  if (n.balanceUsd <= lowUsd && !n.autoRecharge.on) return 'low';
  return null;
}

/**
 * what the client pays for ONE assistant minute: (ElevenLabs cost + LLM cost) × (1 + the voice margin).
 * It is taken from the number's balance together with the inbound minute and the recording.
 */
export function voiceMinutePrice(cfg: PricingConfig, v: Pick<VoiceAiConfig, 'elevenPerMinUsd' | 'llm'>): number {
  return withMargin(voiceMinuteCost(v).total, cfg.margins.voiceAi);
}

/** a provider cost for which `cost × (1 + m%)` lands exactly on `price` after rounding up (the demo prices are the client's) */
const costFor = (price: number, m: number): number => Math.floor((price / (1 + m / 100)) * 1e7) / 1e7;
const cell = (price: number, m: number): PriceCell => ({ costUsd: costFor(price, m), mode: 'margin', fixedUsd: null, marginPct: null });

const FLAG: Record<string, string> = { US: '🇺🇸', CA: '🇨🇦', GB: '🇬🇧', DE: '🇩🇪', AE: '🇦🇪', EG: '🇪🇬', SA: '🇸🇦', OM: '🇴🇲' };
export const COUNTRY_NAME: Record<string, string> = { US: 'الولايات المتحدة', CA: 'كندا', GB: 'المملكة المتحدة', DE: 'ألمانيا', AE: 'الإمارات', EG: 'مصر', SA: 'السعودية', OM: 'عُمان' };

export const DEFAULT_MARGINS: Record<MarginKey, number> = { rent: 30, call: 40, sms: 40, recording: 100, voiceAi: 30 };
const M = DEFAULT_MARGINS;
const off = (type: NumberType, price: number, caps: Cap[], provider: Provider): Offer => ({ type, enabled: true, caps, provider, price: cell(price, M.rent) });
const country = (code: string, dial: string, docs: DocKey[], inboundUsd: number, offers: Offer[], available = true): CountryPricing => ({
  code, nameAr: COUNTRY_NAME[code], flag: FLAG[code] ?? '', dial, available, docs, offers, inbound: cell(inboundUsd, M.call),
});
const dest = (code: string, callUsd: number, smsUsd: number): DestRate => ({ code, nameAr: COUNTRY_NAME[code], flag: FLAG[code] ?? '', call: cell(callUsd, M.call), sms: cell(smsUsd, M.sms) });

/** the same countries, prices and rates as the client portal today */
const SEED_PRICING: PricingConfig = {
  margins: { ...M },
  recording: { price: cell(0.005, M.recording), retentionDays: 90 },
  defaultCountry: {
    code: FALLBACK_CODE, nameAr: 'باقي الدول (افتراضي)', flag: '', dial: '', available: true, docs: ['address', 'id'],
    offers: [off('local', 3, ['voice', 'sms'], 'twilio'), off('mobile', 4, ['voice', 'sms', 'whatsapp'], 'twilio')],
    inbound: cell(0.02, M.call),
  },
  countries: [
    country('US', '+1', [], 0.013, [off('local', 1.5, ['voice', 'sms', 'whatsapp'], 'twilio'), off('tollfree', 3, ['voice', 'sms'], 'twilio')]),
    country('CA', '+1', [], 0.013, [off('local', 1.5, ['voice', 'sms', 'whatsapp'], 'twilio'), off('tollfree', 3, ['voice', 'sms'], 'twilio')]),
    country('GB', '+44', ['address'], 0.015, [off('local', 1.5, ['voice', 'whatsapp'], 'twilio'), off('mobile', 2.5, ['voice', 'sms', 'whatsapp'], 'twilio')]),
    country('DE', '+49', ['address', 'id'], 0.015, [off('local', 2, ['voice'], 'twilio'), off('mobile', 4, ['voice', 'sms', 'whatsapp'], 'twilio')]),
    country('AE', '+971', ['cr', 'address', 'id'], 0.05, [off('mobile', 15, ['voice', 'sms', 'whatsapp'], 'telnyx'), off('tollfree', 25, ['voice'], 'telnyx')]),
    country('EG', '+20', ['cr', 'id'], 0.04, [off('local', 8, ['voice'], 'telnyx'), off('mobile', 6, ['voice', 'sms', 'whatsapp'], 'telnyx')]),
    country('SA', '+966', ['cr', 'address', 'id'], 0, [], false),
    country('OM', '+968', ['cr', 'address', 'id'], 0, [], false),
  ],
  outbound: {
    call: cell(0.25, M.call),
    sms: cell(0.12, M.sms),
    destinations: [dest('US', 0.02, 0.012), dest('GB', 0.03, 0.05), dest('DE', 0.04, 0.09), dest('AE', 0.16, 0.07), dest('SA', 0.14, 0.06), dest('EG', 0.12, 0.1), dest('OM', 0.18, 0.06)],
  },
};

/** exactly what the client portal reads from the pricing (the catalogue, the rates, the recording): used to check that both sides match */
export function exportClientCatalog(cfg: PricingConfig): {
  countries: { code: string; offers: { type: NumberType; monthlyUsd: number; caps: Cap[] }[]; docs: DocKey[]; inboundPerMinUsd: number }[];
  defaultCountry: { offers: { type: NumberType; monthlyUsd: number; caps: Cap[] }[]; docs: DocKey[]; inboundPerMinUsd: number };
  defaultRate: { callUsd: number; smsUsd: number };
  destRates: Record<string, { callUsd: number; smsUsd: number }>;
  recording: { perMinUsd: number; retentionDays: number };
} {
  const row = (c: CountryPricing): { offers: { type: NumberType; monthlyUsd: number; caps: Cap[] }[]; docs: DocKey[]; inboundPerMinUsd: number } => ({
    offers: soldOffers(c).map((o) => ({ type: o.type, monthlyUsd: cellPrice(o.price, cfg.margins.rent, 2), caps: o.caps })),
    docs: c.docs,
    inboundPerMinUsd: c.available ? cellPrice(c.inbound, cfg.margins.call) : 0,
  });
  return {
    countries: cfg.countries.map((c) => ({ code: c.code, ...row(c) })),
    defaultCountry: row(cfg.defaultCountry),
    defaultRate: { callUsd: cellPrice(cfg.outbound.call, cfg.margins.call), smsUsd: cellPrice(cfg.outbound.sms, cfg.margins.sms) },
    destRates: Object.fromEntries(cfg.outbound.destinations.map((d) => [d.code, { callUsd: cellPrice(d.call, cfg.margins.call), smsUsd: cellPrice(d.sms, cfg.margins.sms) }])),
    recording: { perMinUsd: recordingPrice(cfg), retentionDays: cfg.recording.retentionDays },
  };
}

/* ------------------------- renewal, balance, internal calls ------------------------- */

/** RENEWAL at the client: a reminder 5 and 3 days before, the card is charged 48 hours before, a second try 24 hours later, then the subscription ends */
export interface RenewalSettings {
  noticeDays: [number, number];
  chargeHoursBefore: number;
  retryAfterHours: number;
}

/** NUMBERS_TOPUP and LOW_BALANCE_USD at the client */
export interface BalanceSettings {
  packs: number[];
  minUsd: number;
  maxUsd: number;
  /** «على وشك النفاد» up to this balance */
  lowUsd: number;
}
export const MAX_PACKS = 6;

/** INTERNAL_PLAN at the client: the optional monthly subscription of the internal calls between employees */
export interface InternalCalls {
  monthlyUsd: number;
  /** read-only: what the relay (TURN) costs per GB */
  turnCostPerGbUsd: number;
}
export type InternalCallsState = 'active' | 'failed';
export interface InternalCallsClient {
  state: InternalCallsState;
  /** the end of the paid month */
  until: string;
  /** false = the client switched the renewal off: it ends on `until` */
  autoRenew: boolean;
}
export type InternalCallsBadge = 'active' | 'ending' | 'failed' | 'off';
export const internalCallsBadge = (e: InternalCallsClient | undefined): InternalCallsBadge => (!e ? 'off' : e.state === 'failed' ? 'failed' : e.autoRenew ? 'active' : 'ending');
export const INTERNAL_PRICE_ERROR = 'أدخل سعرًا بين 0.10 و100 دولار';

/* ----------------------------- numbers ----------------------------- */

export interface DocItem {
  key: DocKey;
  file: string;
}
/** the documents of ONE client in ONE country (they are uploaded once per country) */
export interface DocRecord {
  id: string;
  clientId: string;
  country: string;
  status: DocStatus;
  keys: DocKey[];
  files: DocItem[];
  sentAt: string | null;
  /** why the provider rejected them */
  reason?: string;
}

/** who answers the calls of a number: employees (by role, in order or all together), the IVR menu, or the voice assistant */
export type Route = { kind: 'staff'; mode: 'role' | 'order' | 'all' } | { kind: 'ivr'; menu: string } | { kind: 'ai' };
export const routeLabel = (r: Route): string => (r.kind === 'staff' ? `الموظفون (${ROUTE_MODE_LABEL[r.mode]})` : r.kind === 'ivr' ? `الرد الآلي: ${r.menu}` : 'المساعد الصوتي');

export interface ClientNumber {
  id: string;
  clientId: string;
  e164: string;
  country: string;
  type: NumberType;
  caps: Cap[];
  status: NumberStatus;
  label: string;
  provider: Provider;
  boughtAt: string;
  /** the next renewal (card); null while the number is not active yet, or when it ended */
  renewsAt: string | null;
  /** false = the client switched the renewal off */
  autoRenew: boolean;
  record: boolean;
  route: Route;
  /** the balance of THIS number */
  balanceUsd: number;
  /** auto-recharge is the client's setting; the admin only sees it */
  autoRecharge: { on: boolean; amountUsd: number };
  /** the monthly subscription this number paid last (card) */
  monthlyUsd: number;
  /** only for `payment_failed`: when the second try happens */
  retryAt?: string;
  endedAt?: string;
  endReason?: string;
}

/** one movement of the log of calls and messages */
export interface Charge {
  id: string;
  at: string;
  clientId: string;
  numberId: string;
  kind: ChargeKind;
  status: CallStatus;
  via?: CallVia;
  /** the other side: the number that called or was called */
  peer: string;
  /** destination country for outbound, the number's country for inbound */
  country: string;
  durationSec?: number;
  /** the provider's side: the line (and the recording) */
  providerUsd: number;
  /** what the client pays in total from the balance of the number (line + assistant + recording) */
  clientUsd: number;
  recording?: { providerUsd: number; clientUsd: number };
  /** only with the voice assistant: its minutes, what ElevenLabs + the LLM cost, and what the client pays for them */
  ai?: { minutes: number; providerUsd: number; clientUsd: number };
}

/** everything the charge costs Qhub: the provider and, with the assistant, ElevenLabs */
export const chargeCost = (c: Charge): number => c.providerUsd + (c.ai?.providerUsd ?? 0);

/** a movement of the balance of ONE number */
export interface BalanceTx {
  id: string;
  at: string;
  clientId: string;
  numberId: string;
  kind: 'topup' | 'call' | 'sms';
  /** signed USD: positive adds balance, negative consumes it */
  usd: number;
  note: string;
}

/** a monthly subscription payment from the card (it is NOT a balance movement) */
export interface Payment {
  id: string;
  at: string;
  clientId: string;
  numberId: string;
  usd: number;
  costUsd: number;
}

export interface TwilioConfig {
  sidLast4: string;
  tokenLast4: string;
  connected: boolean;
  lastTest: string | null;
  lastPricingSync: string | null;
  voiceWebhook: string;
  smsWebhook: string;
  statusWebhook: string;
}

/** Telnyx: the provider of the Arab countries. Keys never show after saving: only their last 4 characters */
export interface TelnyxConfig {
  apiKeyLast4: string;
  publicKeyLast4: string;
  connectionId: string;
  messagingProfileId: string;
  outboundVoiceProfileId: string;
  connected: boolean;
  lastTest: string | null;
  voiceWebhook: string;
  smsWebhook: string;
}

/* ------------------------------ seeds ------------------------------ */

const DAY = 86400000;
const HOUR = 3600000;
const ago = (days: number): string => new Date(Date.now() - days * DAY).toISOString();
const ahead = (days: number): string => new Date(Date.now() + days * DAY).toISOString();
const aheadH = (hours: number): string => new Date(Date.now() + hours * HOUR).toISOString();
const hash = (s: string): number => {
  let h = 2166136261;
  for (let i = 0; i < s.length; i += 1) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  h ^= h >>> 16;
  h = Math.imul(h, 2246822507);
  h ^= h >>> 13;
  return h >>> 0;
};
function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const r2 = (n: number): number => Math.round(n * 100) / 100;

const SEED_DOCS: DocRecord[] = [
  { id: 'doc_1', clientId: 'client_9', country: 'DE', status: 'in_review', keys: ['address', 'id'], files: [{ key: 'address', file: 'address-proof.pdf' }, { key: 'id', file: 'manager-id.jpg' }], sentAt: ago(2) },
  { id: 'doc_2', clientId: 'client_10', country: 'AE', status: 'in_review', keys: ['cr', 'address', 'id'], files: [{ key: 'cr', file: 'commercial-register.pdf' }, { key: 'address', file: 'address-proof.pdf' }, { key: 'id', file: 'manager-id.jpg' }], sentAt: ago(1) },
  { id: 'doc_3', clientId: 'client_11', country: 'EG', status: 'in_review', keys: ['cr', 'id'], files: [{ key: 'cr', file: 'commercial-register.pdf' }, { key: 'id', file: 'manager-id.pdf' }], sentAt: ago(3) },
  { id: 'doc_4', clientId: 'client_12', country: 'GB', status: 'rejected', keys: ['address'], files: [{ key: 'address', file: 'address-proof.jpg' }], sentAt: ago(4), reason: 'إثبات العنوان غير واضح، ويجب أن يكون صادرًا خلال آخر 3 أشهر.' },
  { id: 'doc_5', clientId: 'client_14', country: 'AE', status: 'approved', keys: ['cr', 'address', 'id'], files: [{ key: 'cr', file: 'commercial-register.pdf' }, { key: 'address', file: 'address-proof.pdf' }, { key: 'id', file: 'manager-id.pdf' }], sentAt: ago(6) },
  { id: 'doc_6', clientId: 'client_15', country: 'DE', status: 'none', keys: [], files: [], sentAt: null },
];

type SeedNumber = Pick<ClientNumber, 'id' | 'clientId' | 'e164' | 'country' | 'type' | 'status' | 'label' | 'boughtAt' | 'renewsAt' | 'autoRenew' | 'record' | 'route' | 'autoRecharge'> &
  Partial<Pick<ClientNumber, 'retryAt' | 'endedAt' | 'endReason'>> & { balance: number; events?: number };
const OFF = { on: false, amountUsd: 10 };

const SEED_NUMBERS: SeedNumber[] = [
  { id: 'num_1', clientId: 'client_2', e164: '+14155550142', country: 'US', type: 'local', status: 'active', label: 'خط المبيعات — أمريكا', boughtAt: ago(70), renewsAt: ahead(20), autoRenew: true, record: true, route: { kind: 'ai' }, autoRecharge: OFF, balance: 7.34 },
  { id: 'num_2', clientId: 'client_2', e164: '+447700900318', country: 'GB', type: 'mobile', status: 'active', label: 'الدعم — بريطانيا', boughtAt: ago(50), renewsAt: ahead(3), autoRenew: true, record: false, route: { kind: 'staff', mode: 'role' }, autoRecharge: OFF, balance: 1.4 },
  { id: 'num_3', clientId: 'client_3', e164: '+971501234567', country: 'AE', type: 'mobile', status: 'active', label: 'مبيعات الإمارات', boughtAt: ago(95), renewsAt: ahead(5), autoRenew: true, record: true, route: { kind: 'ai' }, autoRecharge: { on: true, amountUsd: 10 }, balance: 21.9 },
  { id: 'num_4', clientId: 'client_3', e164: '+442071838750', country: 'GB', type: 'local', status: 'active', label: 'لندن', boughtAt: ago(40), renewsAt: ahead(15), autoRenew: true, record: true, route: { kind: 'ivr', menu: 'القائمة الرئيسية' }, autoRecharge: OFF, balance: 12.5 },
  { id: 'num_5', clientId: 'client_5', e164: '+13125550177', country: 'US', type: 'tollfree', status: 'active', label: 'خدمة العملاء 800', boughtAt: ago(33), renewsAt: ahead(27), autoRenew: true, record: false, route: { kind: 'staff', mode: 'all' }, autoRecharge: OFF, balance: 8.2 },
  { id: 'num_6', clientId: 'client_6', e164: '+201001234567', country: 'EG', type: 'mobile', status: 'active', label: 'القاهرة', boughtAt: ago(110), renewsAt: ahead(6), autoRenew: false, record: true, route: { kind: 'ai' }, autoRecharge: OFF, balance: 0.01, events: 30 },
  { id: 'num_7', clientId: 'client_9', e164: '+4915112345678', country: 'DE', type: 'mobile', status: 'in_review', label: 'ألمانيا', boughtAt: ago(2), renewsAt: null, autoRenew: true, record: false, route: { kind: 'staff', mode: 'order' }, autoRecharge: OFF, balance: 0 },
  { id: 'num_8', clientId: 'client_10', e164: '+971581112233', country: 'AE', type: 'mobile', status: 'in_review', label: 'دبي', boughtAt: ago(1), renewsAt: null, autoRenew: true, record: true, route: { kind: 'staff', mode: 'role' }, autoRecharge: OFF, balance: 0 },
  { id: 'num_9', clientId: 'client_11', e164: '+201112223344', country: 'EG', type: 'local', status: 'in_review', label: 'الإسكندرية', boughtAt: ago(3), renewsAt: null, autoRenew: true, record: false, route: { kind: 'staff', mode: 'all' }, autoRecharge: OFF, balance: 0 },
  { id: 'num_10', clientId: 'client_12', e164: '+442079460011', country: 'GB', type: 'local', status: 'pending_docs', label: 'بريطانيا', boughtAt: ago(4), renewsAt: null, autoRenew: true, record: false, route: { kind: 'staff', mode: 'order' }, autoRecharge: OFF, balance: 0 },
  { id: 'num_11', clientId: 'client_13', e164: '+14165550123', country: 'CA', type: 'local', status: 'pending_payment', label: 'كندا', boughtAt: ago(2), renewsAt: null, autoRenew: true, record: false, route: { kind: 'staff', mode: 'role' }, autoRecharge: OFF, balance: 0 },
  { id: 'num_12', clientId: 'client_14', e164: '+971561239876', country: 'AE', type: 'mobile', status: 'pending_payment', label: 'الشارقة', boughtAt: ago(6), renewsAt: null, autoRenew: true, record: false, route: { kind: 'staff', mode: 'all' }, autoRecharge: OFF, balance: 0 },
  { id: 'num_13', clientId: 'client_15', e164: '+4930123456789', country: 'DE', type: 'local', status: 'pending_docs', label: 'برلين', boughtAt: ago(1), renewsAt: null, autoRenew: true, record: false, route: { kind: 'staff', mode: 'order' }, autoRecharge: OFF, balance: 0 },
  { id: 'num_14', clientId: 'client_16', e164: '+447700900552', country: 'GB', type: 'mobile', status: 'payment_failed', label: 'مانشستر', boughtAt: ago(62), renewsAt: ahead(1), autoRenew: true, record: false, route: { kind: 'ivr', menu: 'قائمة الدعم' }, autoRecharge: OFF, balance: 4, retryAt: aheadH(12) },
  { id: 'num_15', clientId: 'client_17', e164: '+12125550199', country: 'US', type: 'local', status: 'ended', label: 'نيويورك', boughtAt: ago(120), renewsAt: null, autoRenew: true, record: false, route: { kind: 'staff', mode: 'role' }, autoRecharge: OFF, balance: 0, endedAt: ago(5), endReason: 'فشل دفع التجديد مرتين' },
];

const PEERS = ['+12125550188', '+13105550123', '+447911123456', '+96891234567', '+971501112233', '+201005556677', '+4915198765432', '+966501234567'];
const peerCountry = (p: string): string => (p.startsWith('+1') ? 'US' : p.startsWith('+44') ? 'GB' : p.startsWith('+49') ? 'DE' : p.startsWith('+971') ? 'AE' : p.startsWith('+20') ? 'EG' : p.startsWith('+966') ? 'SA' : p.startsWith('+968') ? 'OM' : FALLBACK_CODE);
const VIA_NOTE: Partial<Record<CallVia, string>> = { voicemail: ' · البريد الصوتي', ivr: ' · القائمة الصوتية', allBusy: ' · جميع الموظفين مشغولون', ai: ' · المساعد الصوتي', ai_test: ' · تجربة المساعد الصوتي' };

function buildNumbers(cfg: PricingConfig): ClientNumber[] {
  const ids = new Set(useAdminStore.getState().clients.map((c) => c.id));
  return SEED_NUMBERS.filter((n) => ids.has(n.clientId)).map((n) => {
    const c = countryOf(cfg, n.country);
    const o = c.offers.find((x) => x.type === n.type)!;
    const { balance: _b, events: _e, ...rest } = n;
    void _b;
    void _e;
    return { ...rest, caps: o.caps, provider: o.provider, monthlyUsd: monthlyPrice(cfg, n.country, n.type), balanceUsd: n.balance };
  });
}

/** the log of calls and messages, with the real prices of the client portal; a missed or cancelled call is free */
function buildCharges(cfg: PricingConfig, numbers: ClientNumber[], voice: VoiceAiConfig): Charge[] {
  const out: Charge[] = [];
  const aiCostPerMin = voiceMinuteCost(voice).total;
  const aiClientPerMin = voiceMinutePrice(cfg, voice);
  const eventsOf = new Map(SEED_NUMBERS.map((s) => [s.id, s.events ?? 0]));
  numbers
    .filter((n) => isWorking(n.status) || n.status === 'ended')
    .forEach((n) => {
      const c = countryOf(cfg, n.country);
      const r = rng(hash(n.id));
      const bought = new Date(n.boughtAt).getTime();
      const horizon = Math.min(90, Math.max(5, (Date.now() - bought) / DAY));
      const count = (eventsOf.get(n.id) || 0) || 12 + Math.floor(r() * 12);
      for (let i = 0; i < count; i += 1) {
        const at = new Date(Date.now() - r() * horizon * DAY).toISOString();
        if (new Date(at).getTime() < bought) continue;
        const peer = PEERS[Math.floor(r() * PEERS.length)];
        const pc = peerCountry(peer);
        const rate = outboundRate(cfg, pc);
        const x = r();
        const base = { id: `${n.id}_e${i}`, at, clientId: n.clientId, numberId: n.id, peer };
        if (x < 0.14 && n.caps.includes('sms')) {
          const cost = (pc === FALLBACK_CODE ? cfg.outbound.sms : (cfg.outbound.destinations.find((d) => d.code === pc) ?? { sms: cfg.outbound.sms }).sms).costUsd;
          out.push({ ...base, kind: 'sms_out', status: 'delivered', country: pc, providerUsd: cost, clientUsd: rate.sms });
        } else if (x < 0.22 && n.caps.includes('sms')) {
          out.push({ ...base, kind: 'sms_in', status: 'delivered', country: n.country, providerUsd: 0, clientUsd: 0 });
        } else if (n.caps.includes('voice')) {
          const sec = 30 + Math.floor(r() * 570);
          const mins = Math.max(1, Math.ceil(sec / 60));
          const rec = n.record;
          const recCost = cfg.recording.price.costUsd;
          const recClient = recordingPrice(cfg);
          if (x < 0.5) {
            // outbound: only an answered call is charged
            const roll = r();
            const status: CallStatus = roll < 0.78 ? 'completed' : roll < 0.9 ? 'missed' : 'cancelled';
            if (status !== 'completed') {
              out.push({ ...base, kind: 'call_out', status, country: pc, providerUsd: 0, clientUsd: 0 });
            } else {
              const dcost = (cfg.outbound.destinations.find((d) => d.code === pc) ?? cfg.outbound).call.costUsd;
              out.push({
                ...base, kind: 'call_out', status, country: pc, durationSec: sec,
                providerUsd: mins * dcost + (rec ? mins * recCost : 0),
                clientUsd: mins * rate.call + (rec ? mins * recClient : 0),
                recording: rec ? { providerUsd: mins * recCost, clientUsd: mins * recClient } : undefined,
              });
            }
          } else {
            // inbound: the minute is charged by the country of the number; who answered decides the extras
            const roll = r();
            const via: CallVia =
              n.route.kind === 'ai' ? 'ai' : n.route.kind === 'ivr' ? (roll < 0.35 ? 'voicemail' : 'ivr') : roll < 0.78 ? 'staff' : roll < 0.9 ? 'allBusy' : 'staff';
            const status: CallStatus = via === 'staff' && roll > 0.93 ? 'missed' : 'completed';
            if (status === 'missed') {
              out.push({ ...base, kind: 'call_in', status, via, country: n.country, providerUsd: 0, clientUsd: 0 });
            } else {
              const lineCost = mins * c.inbound.costUsd;
              const lineClient = mins * inboundPrice(cfg, n.country);
              const ai = via === 'ai' ? { minutes: mins, providerUsd: mins * aiCostPerMin, clientUsd: mins * aiClientPerMin } : undefined;
              out.push({
                ...base, kind: 'call_in', status, via, country: n.country, durationSec: sec,
                providerUsd: lineCost + (rec ? mins * recCost : 0),
                clientUsd: lineClient + (ai?.clientUsd ?? 0) + (rec ? mins * recClient : 0),
                recording: rec ? { providerUsd: mins * recCost, clientUsd: mins * recClient } : undefined,
                ai,
              });
            }
          }
        }
      }
      // the client tried the assistant from its portal once: the same price as a real call
      if (n.route.kind === 'ai' && isWorking(n.status) && n.caps.includes('voice')) {
        const mins = 2;
        const ai = { minutes: mins, providerUsd: mins * aiCostPerMin, clientUsd: mins * aiClientPerMin };
        out.push({
          id: `${n.id}_test`, at: ago(1.5), clientId: n.clientId, numberId: n.id, peer: n.e164, kind: 'call_in', status: 'completed', via: 'ai_test', country: n.country, durationSec: 100,
          providerUsd: mins * c.inbound.costUsd, clientUsd: mins * inboundPrice(cfg, n.country) + ai.clientUsd, ai,
        });
      }
    });
  return out.sort((a, b) => b.at.localeCompare(a.at));
}

const peerLabel = (p: string): string => `\u2066${p}\u2069`;

/** the balance of each number: its movements (top-ups and what its calls and messages took) add up to the seeded balance */
function buildBalanceTx(numbers: ClientNumber[], charges: Charge[]): BalanceTx[] {
  const out: BalanceTx[] = [];
  const PACKS = [50, 25, 10, 5];
  numbers.forEach((n) => {
    if (n.status === 'pending_docs' || n.status === 'in_review' || n.status === 'pending_payment') return;
    const mine = charges.filter((c) => c.numberId === n.id && c.clientUsd > 0);
    mine.forEach((c) => {
      const mins = c.durationSec ? Math.max(1, Math.ceil(c.durationSec / 60)) : 0;
      const note =
        c.kind === 'sms_out'
          ? `رسالة إلى ${peerLabel(c.peer)}`
          : c.kind === 'call_out'
            ? `مكالمة إلى ${peerLabel(c.peer)} — ${mins} د${c.recording ? ' + تسجيل' : ''}`
            : `مكالمة واردة من ${peerLabel(c.peer)} — ${mins} د${c.recording ? ' + تسجيل' : ''}${c.via ? (VIA_NOTE[c.via] ?? '') : ''}`;
      out.push({ id: `tx_${c.id}`, at: c.at, clientId: n.clientId, numberId: n.id, kind: c.kind === 'sms_out' ? 'sms' : 'call', usd: -r2(c.clientUsd), note });
    });
    const spent = r2(mine.reduce((a, c) => a + r2(c.clientUsd), 0));
    let left = r2(spent + n.balanceUsd);
    const first = new Date(n.boughtAt).getTime() + 3600000;
    let k = 0;
    // top-ups: packs first, the rest as one free amount (never below the client's minimum of $5)
    while (left >= 5) {
      const pack = PACKS.find((p) => left - p >= 5 || left - p === 0) ?? 0;
      const amount = pack || left;
      out.push({ id: `tx_${n.id}_up${k}`, at: new Date(first + k * 5 * DAY).toISOString(), clientId: n.clientId, numberId: n.id, kind: 'topup', usd: r2(amount), note: 'شحن رصيد — Visa •••• 4242' });
      left = r2(left - amount);
      k += 1;
    }
    if (left > 0) out.push({ id: `tx_${n.id}_free`, at: new Date(first + k * 5 * DAY).toISOString(), clientId: n.clientId, numberId: n.id, kind: 'topup', usd: left, note: 'رصيد مجاني من الإدارة' });
  });
  return out.sort((a, b) => b.at.localeCompare(a.at));
}

/** the monthly card payments (reports): from the purchase day, every 30 days */
function buildPayments(cfg: PricingConfig, numbers: ClientNumber[]): Payment[] {
  const out: Payment[] = [];
  numbers
    .filter((n) => isWorking(n.status) || n.status === 'ended')
    .forEach((n) => {
      const o = countryOf(cfg, n.country).offers.find((x) => x.type === n.type);
      const end = n.status === 'ended' && n.endedAt ? new Date(n.endedAt).getTime() : Date.now();
      for (let t = new Date(n.boughtAt).getTime(), i = 0; t <= end && i < 12; t += 30 * DAY, i += 1) {
        out.push({ id: `${n.id}_pay${i}`, at: new Date(t).toISOString(), clientId: n.clientId, numberId: n.id, usd: n.monthlyUsd, costUsd: o?.price.costUsd ?? 0 });
      }
    });
  return out.sort((a, b) => b.at.localeCompare(a.at));
}

export const SEED_BALANCE_SETTINGS: BalanceSettings = { packs: [5, 10, 25, 50], minUsd: 5, maxUsd: 500, lowUsd: 2 };
export const SEED_RENEWAL: RenewalSettings = { noticeDays: [5, 3], chargeHoursBefore: 48, retryAfterHours: 24 };
const SEED_INTERNAL: InternalCalls = { monthlyUsd: 1, turnCostPerGbUsd: 0.4 };
const SEED_INTERNAL_CLIENTS: Record<string, InternalCallsClient> = {
  client_2: { state: 'active', until: ahead(18), autoRenew: true },
  client_3: { state: 'active', until: ahead(9), autoRenew: true },
  client_5: { state: 'active', until: ahead(4), autoRenew: false },
  client_6: { state: 'failed', until: ago(1), autoRenew: true },
};

const SEED_TWILIO: TwilioConfig = {
  sidLast4: '9c3e',
  tokenLast4: 'f07a',
  connected: true,
  lastTest: ago(1),
  lastPricingSync: ago(9),
  voiceWebhook: 'https://api.qhub.chat/telephony/twilio/voice',
  smsWebhook: 'https://api.qhub.chat/telephony/twilio/sms',
  statusWebhook: 'https://api.qhub.chat/telephony/twilio/status',
};
const SEED_TELNYX: TelnyxConfig = {
  apiKeyLast4: 'a91c',
  publicKeyLast4: '77e2',
  connectionId: '2931840562017384995',
  messagingProfileId: '40017c3a-5b1e-4f6d-9a2e-8e3b1c7d90aa',
  outboundVoiceProfileId: '2931841037582206911',
  connected: true,
  lastTest: ago(2),
  voiceWebhook: 'https://api.qhub.chat/telephony/telnyx/voice',
  smsWebhook: 'https://api.qhub.chat/telephony/telnyx/sms',
};

/* ------------------------------ store ------------------------------ */

let seq = 100;
const nid = (p: string): string => `${p}_${++seq}`;

export interface VoiceResult {
  ok: boolean;
  message?: string;
}
export interface Result {
  ok: boolean;
  message?: string;
}

export interface VoiceInput {
  name: string;
  gender: Gender;
  dialect: Dialect;
  sampleText: string;
}

/** the last visible voice of an ENABLED dialect can neither be hidden, removed nor moved to another dialect */
export const isLastVisibleVoice = (voices: VoiceItem[], dialects: Record<Dialect, boolean>, v: VoiceItem): boolean =>
  v.visible && dialects[v.dialect] && voices.filter((x) => x.dialect === v.dialect && x.visible).length === 1;
export const lastVisibleVoiceMessage = (d: Dialect): string => `هذا آخر صوت ظاهر للهجة ${DIALECT_LABEL[d]} المفعّلة. أضف صوتًا آخر لها أو أوقف اللهجة أولًا.`;

/** how many numbers (and clients) the voice assistant answers right now */
export function voiceImpact(numbers: { clientId: string; status: NumberStatus; route: Route }[]): { numbers: number; clients: number } {
  const on = numbers.filter((n) => n.route.kind === 'ai' && isWorking(n.status));
  return { numbers: on.length, clients: new Set(on.map((n) => n.clientId)).size };
}

/** the 4 states of the voice assistant at the client, with the client's own words */
export type VoiceAvailability = 'available' | 'plan' | 'off' | 'suspended';
export const VOICE_AVAILABILITY_LABEL: Record<VoiceAvailability, string> = {
  available: 'متاح',
  plan: 'المساعد الصوتي غير متاح في باقتك',
  off: 'المساعد الصوتي غير متاح حاليًا',
  suspended: 'أوقفته الإدارة',
};
export function voiceAvailability(v: Pick<VoiceAiConfig, 'enabled' | 'allowedPlans'>, planTier: PlanTier | undefined, stopped: boolean): VoiceAvailability {
  if (!v.enabled) return 'off';
  if (!planTier || !v.allowedPlans.includes(planTier)) return 'plan';
  if (stopped) return 'suspended';
  return 'available';
}

export interface UpcomingRenewal {
  number: ClientNumber;
  /** when the card is charged: `chargeHoursBefore` before the renewal */
  chargeAt: string;
  renewAt: string;
  status: 'active' | 'payment_failed';
}

/** the renewals of the next `days` days: the numbers still working whose renewal falls inside the window */
export function upcomingRenewals(numbers: ClientNumber[], renewal: RenewalSettings, days = 7): UpcomingRenewal[] {
  const to = Date.now() + days * DAY;
  return numbers
    .filter((n) => isWorking(n.status) && n.renewsAt && new Date(n.renewsAt).getTime() <= to)
    .map((n) => ({ number: n, renewAt: n.renewsAt as string, chargeAt: new Date(new Date(n.renewsAt as string).getTime() - renewal.chargeHoursBefore * HOUR).toISOString(), status: n.status as 'active' | 'payment_failed' }))
    .sort((a, b) => a.chargeAt.localeCompare(b.chargeAt));
}

/** the validation of the renewal card, with the exact rules of the prompt */
export function renewalError(r: RenewalSettings): string | null {
  const [a, b] = r.noticeDays;
  const int = (v: number): boolean => Number.isInteger(v);
  if (!int(a) || !int(b) || a < 1 || a > 10 || b < 1 || b > 10) return 'أيام التذكير أرقام صحيحة من 1 إلى 10';
  if (a <= b) return 'يوم التذكير الأول أكبر من الثاني';
  if (!int(r.chargeHoursBefore) || r.chargeHoursBefore < 24 || r.chargeHoursBefore > 96) return 'خصم البطاقة من 24 إلى 96 ساعة قبل التجديد';
  if (b <= r.chargeHoursBefore / 24) return 'يوم التذكير الأخير يسبق الخصم من البطاقة، فاجعله أكبر من مدة الخصم بالأيام';
  if (!int(r.retryAfterHours) || r.retryAfterHours <= 0 || r.retryAfterHours >= r.chargeHoursBefore) return 'المحاولة الثانية بعد أكثر من صفر وأقل من مدة الخصم بالساعات';
  return null;
}

/** the validation of «إعدادات الرصيد» */
export function balanceSettingsError(s: BalanceSettings): string | null {
  if (!Number.isFinite(s.minUsd) || s.minUsd <= 0) return 'أقل مبلغ شحن أكبر من صفر';
  if (!Number.isFinite(s.maxUsd) || s.maxUsd <= s.minUsd) return 'أعلى مبلغ شحن أكبر من الأقل';
  if (s.packs.length < 1 || s.packs.length > MAX_PACKS) return `باقات الشحن من 1 إلى ${MAX_PACKS}`;
  if (s.packs.some((p) => !Number.isFinite(p) || p <= 0)) return 'مبلغ الباقة أكبر من صفر';
  if (new Set(s.packs).size !== s.packs.length) return 'لا تكرّر مبلغ باقة';
  if (s.packs.some((p) => p < s.minUsd || p > s.maxUsd)) return `مبلغ الباقة بين ${s.minUsd} و${s.maxUsd}`;
  if (!Number.isFinite(s.lowUsd) || s.lowUsd < 0.5 || s.lowUsd > 50) return 'حدّ «على وشك النفاد» من 0.5 إلى 50 دولار';
  return null;
}

/** the validation of the internal calls price: 0.10 to 100 USD with 2 decimals at most */
export const internalPriceOk = (v: number): boolean => Number.isFinite(v) && v >= 0.1 && v <= 100 && Math.abs(Math.round(v * 100) / 100 - v) < 1e-9;

interface State {
  pricing: PricingConfig;
  numbers: ClientNumber[];
  charges: Charge[];
  /** the movements of the balance of each number (top-ups, calls, messages) */
  balanceTx: BalanceTx[];
  /** the monthly card payments of the subscriptions (not balance movements) */
  payments: Payment[];
  /** the documents per client and country */
  docRecords: DocRecord[];
  balanceSettings: BalanceSettings;
  renewal: RenewalSettings;
  internalCalls: InternalCalls;
  /** who subscribed to the internal calls (the client alone decides; the admin only reads) */
  internalClients: Record<string, InternalCallsClient>;
  twilio: TwilioConfig;
  telnyx: TelnyxConfig;
  /** the voice assistant (AI): ElevenLabs account, voices, dialects, limits (see voiceAiData.ts for what the client portal reads) */
  voiceAi: VoiceAiConfig;
  /** clients whose assistant the admin stopped; they see «أوقفته الإدارة» and cannot turn it back on */
  voiceStops: Record<string, { reason: string; at: string; by: string }>;

  voiceUpdateKey: (key: string) => VoiceResult;
  voiceTest: () => Promise<{ ok: boolean; ms: number; message: string }>;
  voiceSetEnabled: (on: boolean) => void;
  voiceSaveSettings: (next: { allowedPlans: PlanTier[]; limits: VoiceLimits; disclosure: string }) => VoiceResult;
  voiceSetDialect: (d: Dialect, on: boolean) => VoiceResult;
  voiceAddVoice: (lib: LibraryVoice, input: VoiceInput) => VoiceResult;
  voiceUpdateVoice: (id: string, input: VoiceInput) => VoiceResult;
  voiceSetVisible: (id: string, visible: boolean) => VoiceResult;
  voiceRemove: (id: string) => VoiceResult;
  voiceSetDefault: (id: string) => VoiceResult;
  voiceSetLlm: (id: string) => void;
  /** pulls the ElevenLabs cost per minute (simulated); returns how many prices changed */
  voiceSyncCosts: () => number;
  voiceStopClient: (clientId: string, reason: string) => void;
  voiceResumeClient: (clientId: string) => void;

  /** saves the margins, the fixed prices, the availability switches and the providers; the provider COSTS never change here */
  savePricing: (next: PricingConfig) => string;
  /** «تحديث الأسعار»: pulls the providers' costs (simulated); returns how many prices changed */
  syncProviderPrices: () => number;
  updateTwilio: (sid: string, token: string) => void;
  testTwilio: () => Promise<{ ok: boolean; ms: number; message: string }>;
  updateTelnyx: (v: { apiKey: string; publicKey: string; connectionId: string; messagingProfileId: string; outboundVoiceProfileId: string }) => Result;
  testTelnyx: () => Promise<{ ok: boolean; ms: number; message: string }>;
  /** pulls the review status of the documents from the provider (the provider reviews them, never the admin) */
  syncDocs: () => number;
  /** the admin opens one document file: it is logged */
  openDoc: (recordId: string, key: DocKey) => void;
  /** ends the subscription of ONE number for good: reason of 5 characters at least, no refund */
  endNumber: (numberId: string, reason: string) => Result;
  /** adds free balance to ONE number (1 to 500 USD) */
  giftCredit: (numberId: string, usd: number, reason: string) => Result;
  saveBalanceSettings: (next: BalanceSettings) => Result;
  saveRenewal: (next: RenewalSettings) => Result;
  setInternalCallsPrice: (usd: number) => Result;
}

export const useNumbersAdminStore = create<State>((set, get) => {
  const actor = (): string => useAuthStore.getState().user?.name ?? 'مسؤول النظام';
  const clientName = (id: string): string => useAdminStore.getState().clients.find((c) => c.id === id)?.companyName ?? id;

  /** every admin action on this module is written to the admin activity log (سجل النشاط): there is no separate audit log */
  const logActivity = (action: ActivityAction, e: { clientId?: string; target: string; details: string }): void => {
    const user = useAuthStore.getState().user;
    useAdminStore.setState((s) => ({
      activityLog: [
        { id: nid('act_num'), action, actor: actor(), actorEmail: user?.email ?? '', actorRole: 'admin' as const, clientId: e.clientId, target: e.target, details: e.details, timestamp: new Date().toISOString() },
        ...s.activityLog,
      ],
    }));
  };

  const patchNumber = (id: string, patch: (n: ClientNumber) => ClientNumber): ClientNumber | undefined => {
    let found: ClientNumber | undefined;
    set((s) => ({ numbers: s.numbers.map((n) => (n.id === id ? (found = patch(n)) : n)) }));
    return found;
  };

  const numbers = buildNumbers(SEED_PRICING);
  const voiceSeed = SEED_VOICE_AI(ago);
  const charges = buildCharges(SEED_PRICING, numbers, voiceSeed);

  const vset = (fn: (v: VoiceAiConfig) => VoiceAiConfig): void => set((s) => ({ voiceAi: fn(s.voiceAi) }));
  const visibleIn = (voices: VoiceItem[], d: Dialect): VoiceItem[] => voices.filter((v) => v.dialect === d && v.visible);
  const voiceNameOk = (name: string, sample: string): string | null => {
    if (name.trim().length < 2 || name.trim().length > 30) return 'الاسم الظاهر للعميل من 2 إلى 30 حرفًا';
    if (sample.trim().length < 5 || sample.trim().length > 200) return 'عيّنة الترحيب من 5 إلى 200 حرف';
    return null;
  };
  const lastVisible = isLastVisibleVoice;
  const lastVisibleMsg = lastVisibleVoiceMessage;

  /** the same cell, keeping its provider cost (read-only) and taking the admin's choices */
  const mergeCell = (old: PriceCell, next: PriceCell): PriceCell => ({
    costUsd: old.costUsd,
    mode: next.mode === 'fixed' && next.fixedUsd !== null && next.fixedUsd > 0 ? 'fixed' : 'margin',
    fixedUsd: next.fixedUsd !== null && next.fixedUsd > 0 ? next.fixedUsd : null,
    marginPct: next.marginPct,
  });
  const mergeCountry = (old: CountryPricing, next: CountryPricing | undefined): CountryPricing => {
    if (!next) return old;
    return {
      ...old,
      available: next.available,
      inbound: mergeCell(old.inbound, next.inbound),
      offers: old.offers.map((o) => {
        const n = next.offers.find((x) => x.type === o.type);
        return n ? { ...o, enabled: n.enabled, provider: n.provider, price: mergeCell(o.price, n.price) } : o;
      }),
    };
  };

  return {
    pricing: SEED_PRICING,
    numbers,
    charges,
    payments: buildPayments(SEED_PRICING, numbers),
    docRecords: SEED_DOCS.filter((d) => useAdminStore.getState().clients.some((c) => c.id === d.clientId)),
    voiceAi: voiceSeed,
    voiceStops: {},
    balanceTx: buildBalanceTx(numbers, charges),
    balanceSettings: SEED_BALANCE_SETTINGS,
    renewal: SEED_RENEWAL,
    internalCalls: SEED_INTERNAL,
    internalClients: Object.fromEntries(Object.entries(SEED_INTERNAL_CLIENTS).filter(([id]) => useAdminStore.getState().clients.some((c) => c.id === id))),
    twilio: SEED_TWILIO,
    telnyx: SEED_TELNYX,

    savePricing: (next) => {
      const badPct = (v: number | null): boolean => v !== null && (!Number.isFinite(v) || v < 0 || v > 1000);
      const badCell = (c: PriceCell): boolean => badPct(c.marginPct) || (c.fixedUsd !== null && (!Number.isFinite(c.fixedUsd) || c.fixedUsd <= 0 || c.fixedUsd > 10000)) || (c.mode === 'fixed' && c.fixedUsd === null);
      const allCells = (): PriceCell[] => {
        const rows = [next.defaultCountry, ...next.countries];
        return [
          ...rows.flatMap((c) => [c.inbound, ...c.offers.map((o) => o.price)]),
          next.recording.price, next.outbound.call, next.outbound.sms,
          ...next.outbound.destinations.flatMap((d) => [d.call, d.sms]),
        ];
      };
      const days = next.recording.retentionDays;
      const invalid = Object.values(next.margins).some((m) => badPct(m)) || !Number.isInteger(days) || days < 1 || days > 365 || allCells().some(badCell);
      if (invalid) return '';
      const old = get().pricing;
      const merged: PricingConfig = {
        ...old,
        margins: { ...next.margins },
        recording: { price: mergeCell(old.recording.price, next.recording.price), retentionDays: days },
        defaultCountry: mergeCountry(old.defaultCountry, next.defaultCountry),
        countries: old.countries.map((c) => mergeCountry(c, next.countries.find((x) => x.code === c.code))),
        outbound: {
          call: mergeCell(old.outbound.call, next.outbound.call),
          sms: mergeCell(old.outbound.sms, next.outbound.sms),
          destinations: old.outbound.destinations.map((d) => {
            const n = next.outbound.destinations.find((x) => x.code === d.code);
            return n ? { ...d, call: mergeCell(d.call, n.call), sms: mergeCell(d.sms, n.sms) } : d;
          }),
        },
      };
      const LABEL: Record<MarginKey, string> = { rent: 'الاشتراك الشهري', call: 'الدقيقة', sms: 'الرسالة', recording: 'التسجيل', voiceAi: 'المساعد الصوتي' };
      const parts: string[] = [];
      (Object.keys(LABEL) as MarginKey[]).forEach((k) => {
        if (old.margins[k] !== merged.margins[k]) parts.push(`المكسب الافتراضي (${LABEL[k]}): ${old.margins[k]}% → ${merged.margins[k]}%`);
      });
      if (old.recording.retentionDays !== merged.recording.retentionDays) parts.push(`مدة حفظ التسجيل ${old.recording.retentionDays} → ${merged.recording.retentionDays} يومًا`);
      const cellDiff = (what: string, a: PriceCell, b: PriceCell): void => {
        if (a.mode !== b.mode || a.fixedUsd !== b.fixedUsd) parts.push(`${what}: ${b.mode === 'fixed' ? `سعر ثابت $${b.fixedUsd}` : 'رجع إلى التكلفة + المكسب'}`);
        else if (a.marginPct !== b.marginPct) parts.push(`${what}: مكسب ${a.marginPct ?? 'الافتراضي'} → ${b.marginPct ?? 'الافتراضي'}`);
      };
      cellDiff('التسجيل', old.recording.price, merged.recording.price);
      cellDiff('الدقيقة الصادرة (الموحّد)', old.outbound.call, merged.outbound.call);
      cellDiff('الرسالة الصادرة (الموحّد)', old.outbound.sms, merged.outbound.sms);
      merged.outbound.destinations.forEach((d, i) => {
        cellDiff(`${d.nameAr} · دقيقة صادرة`, old.outbound.destinations[i].call, d.call);
        cellDiff(`${d.nameAr} · رسالة صادرة`, old.outbound.destinations[i].sms, d.sms);
      });
      [merged.defaultCountry, ...merged.countries].forEach((c) => {
        const o = c.code === FALLBACK_CODE ? old.defaultCountry : old.countries.find((x) => x.code === c.code);
        if (!o) return;
        if (o.available !== c.available) parts.push(`${c.nameAr}: ${c.available ? 'متاحة للبيع' : 'أُوقف البيع'}`);
        cellDiff(`${c.nameAr} · الدقيقة الواردة`, o.inbound, c.inbound);
        c.offers.forEach((of, i) => {
          const oo = o.offers[i];
          if (oo.enabled !== of.enabled) parts.push(`${c.nameAr} · ${TYPE_LABEL[of.type]}: ${of.enabled ? 'متاح للبيع' : 'أُوقف البيع'}`);
          if (oo.provider !== of.provider) parts.push(`${c.nameAr} · ${TYPE_LABEL[of.type]}: المزوّد ${PROVIDER_LABEL[oo.provider]} → ${PROVIDER_LABEL[of.provider]}`);
          cellDiff(`${c.nameAr} · ${TYPE_LABEL[of.type]}`, oo.price, of.price);
        });
      });
      set({ pricing: merged });
      const details = parts.length ? parts.slice(0, 12).join(' · ') + (parts.length > 12 ? ` · و${parts.length - 12} تعديلات أخرى` : '') : 'حفظ بدون تغيير';
      logActivity('numbers_pricing_updated', { target: 'الأسعار والمكسب', details: `${details} (يسري على كل دفعة جديدة)` });
      return details;
    },

    syncProviderPrices: () => {
      // simulated pull from the providers' price lists: their costs move slightly, the margins and the fixed prices are never touched
      const cfg = get().pricing;
      const r = rng(hash(String(Math.floor(Date.now() / DAY))));
      let changed = 0;
      const nudge = (v: number, dec = 4): number => {
        changed += 1;
        const f = 10 ** dec;
        return Math.round(v * (1 + (r() - 0.5) * 0.06) * f) / f;
      };
      const nc = (c: PriceCell, dec = 4): PriceCell => (c.costUsd > 0 ? { ...c, costUsd: nudge(c.costUsd, dec) } : c);
      const nCountry = (c: CountryPricing): CountryPricing => ({ ...c, inbound: nc(c.inbound), offers: c.offers.map((o) => ({ ...o, price: nc(o.price, 2) })) });
      const next: PricingConfig = {
        ...cfg,
        recording: { ...cfg.recording, price: nc(cfg.recording.price) },
        defaultCountry: nCountry(cfg.defaultCountry),
        countries: cfg.countries.map(nCountry),
        outbound: { call: nc(cfg.outbound.call), sms: nc(cfg.outbound.sms), destinations: cfg.outbound.destinations.map((d) => ({ ...d, call: nc(d.call), sms: nc(d.sms) })) },
      };
      set((s) => ({ pricing: next, twilio: { ...s.twilio, lastPricingSync: new Date().toISOString() } }));
      logActivity('numbers_prices_synced', { target: 'أسعار المزوّدين', details: `تحديث ${changed} سعرًا من المزوّدين، ولم تتغيّر نسب المكسب ولا الأسعار الثابتة` });
      return changed;
    },

    updateTwilio: (sid, token) => {
      set((s) => ({ twilio: { ...s.twilio, sidLast4: sid.trim() ? sid.trim().slice(-4) : s.twilio.sidLast4, tokenLast4: token.trim() ? token.trim().slice(-4) : s.twilio.tokenLast4, connected: true, lastTest: null } }));
      logActivity('numbers_twilio_updated', { target: 'حساب Twilio', details: `تحديث ${[sid.trim() && 'Account SID', token.trim() && 'Auth Token'].filter(Boolean).join(' و ')} (بدون القيم)` });
    },

    testTwilio: () =>
      new Promise((resolve) => {
        const ms = 220 + (hash('twilio') % 300);
        window.setTimeout(() => {
          const ok = get().twilio.connected;
          if (ok) set((s) => ({ twilio: { ...s.twilio, lastTest: new Date().toISOString() } }));
          resolve({ ok, ms, message: ok ? 'الاتصال بحساب Twilio سليم' : 'بيانات Twilio غير صحيحة' });
        }, 600);
      }),

    updateTelnyx: (v) => {
      const key = v.apiKey.trim();
      const pub = v.publicKey.trim();
      if (key && (!key.startsWith('KEY') || key.length < 16)) return { ok: false, message: 'مفتاح Telnyx يبدأ بـ KEY وطوله 16 حرفًا على الأقل' };
      if (pub && pub.length < 16) return { ok: false, message: 'المفتاح العام طوله 16 حرفًا على الأقل' };
      const ids = [v.connectionId, v.messagingProfileId, v.outboundVoiceProfileId].map((x) => x.trim());
      if (ids.some((x) => x.length < 6)) return { ok: false, message: 'معرّفات Connection وMessaging Profile وOutbound Voice Profile مطلوبة' };
      set((s) => ({
        telnyx: {
          ...s.telnyx,
          apiKeyLast4: key ? key.slice(-4) : s.telnyx.apiKeyLast4,
          publicKeyLast4: pub ? pub.slice(-4) : s.telnyx.publicKeyLast4,
          connectionId: ids[0],
          messagingProfileId: ids[1],
          outboundVoiceProfileId: ids[2],
          connected: true,
          lastTest: null,
        },
      }));
      logActivity('numbers_telnyx_updated', { target: 'حساب Telnyx', details: `تحديث ${[key && 'مفتاح API', pub && 'المفتاح العام', 'المعرّفات'].filter(Boolean).join(' و ')} (بدون المفاتيح)` });
      return { ok: true };
    },

    testTelnyx: () =>
      new Promise((resolve) => {
        const ms = 240 + (hash('telnyx') % 280);
        window.setTimeout(() => {
          const ok = get().telnyx.connected;
          if (ok) set((s) => ({ telnyx: { ...s.telnyx, lastTest: new Date().toISOString() } }));
          resolve({ ok, ms, message: ok ? 'الاتصال بحساب Telnyx سليم' : 'بيانات Telnyx غير صحيحة' });
        }, 600);
      }),

    syncDocs: () => {
      const pending = get().docRecords.filter((d) => d.status === 'in_review');
      if (pending.length === 0) return 0;
      // the provider answered: the records move to approved, and the numbers of that client in that country wait for the payment
      set((st) => ({
        docRecords: st.docRecords.map((d) => (d.status === 'in_review' ? { ...d, status: 'approved' as const, reason: undefined } : d)),
        numbers: st.numbers.map((n) => (n.status === 'in_review' && pending.some((d) => d.clientId === n.clientId && d.country === n.country) ? { ...n, status: 'pending_payment' as const } : n)),
      }));
      logActivity('numbers_docs_synced', { target: 'مستندات الأرقام', details: `المزوّد اعتمد مستندات ${pending.length} عميل/دولة، وأرقامها بانتظار دفع العملاء للشهر الأول` });
      return pending.length;
    },

    openDoc: (recordId, key) => {
      const d = get().docRecords.find((x) => x.id === recordId);
      const f = d?.files.find((x) => x.key === key);
      if (!d || !f) return;
      logActivity('numbers_doc_opened', { clientId: d.clientId, target: clientName(d.clientId), details: `فتح مستند «${DOC_LABEL[key]}» (${f.file}) للدولة ${COUNTRY_NAME[d.country] ?? d.country}` });
    },

    endNumber: (numberId, reason) => {
      const why = reason.trim();
      const cur = get().numbers.find((x) => x.id === numberId);
      if (!cur) return { ok: false, message: 'الرقم غير موجود' };
      if (cur.status === 'ended') return { ok: false, message: 'اشتراك هذا الرقم منتهٍ بالفعل' };
      if (why.length < 5) return { ok: false, message: 'اكتب السبب (5 أحرف على الأقل)' };
      const n = patchNumber(numberId, (x) => ({ ...x, status: 'ended', renewsAt: null, retryAt: undefined, autoRenew: false, endedAt: new Date().toISOString(), endReason: why }));
      if (n) logActivity('numbers_ended', { clientId: n.clientId, target: n.e164, details: `إنهاء اشتراك رقم ${clientName(n.clientId)} نهائيًا وبدون استرداد · السبب: ${why}` });
      return { ok: true };
    },
    giftCredit: (numberId, usd, reason) => {
      const why = reason.trim();
      const cur = get().numbers.find((x) => x.id === numberId);
      if (!cur) return { ok: false, message: 'الرقم غير موجود' };
      if (!Number.isFinite(usd) || usd < 1 || usd > 500) return { ok: false, message: 'المبلغ من 1 إلى 500 دولار' };
      if (why.length < 5) return { ok: false, message: 'اكتب السبب (5 أحرف على الأقل)' };
      if (cur.status === 'ended') return { ok: false, message: 'اشتراك هذا الرقم منتهٍ' };
      const amount = Math.round(usd * 100) / 100;
      set((s) => ({
        numbers: s.numbers.map((n) => (n.id === numberId ? { ...n, balanceUsd: Math.round((n.balanceUsd + amount) * 100) / 100 } : n)),
        balanceTx: [{ id: nid('tx'), at: new Date().toISOString(), clientId: cur.clientId, numberId, kind: 'topup', usd: amount, note: 'رصيد مجاني من الإدارة' }, ...s.balanceTx],
      }));
      logActivity('numbers_gift_credit', { clientId: cur.clientId, target: cur.e164, details: `إضافة $${amount} رصيد مجاني لرقم ${clientName(cur.clientId)} · السبب: ${why}` });
      return { ok: true };
    },
    saveBalanceSettings: (next) => {
      const packs = [...next.packs].sort((a, b) => a - b);
      const clean: BalanceSettings = { packs, minUsd: next.minUsd, maxUsd: next.maxUsd, lowUsd: next.lowUsd };
      const bad = balanceSettingsError(clean);
      if (bad) return { ok: false, message: bad };
      const old = get().balanceSettings;
      set({ balanceSettings: clean });
      const parts: string[] = [];
      if (JSON.stringify(old.packs) !== JSON.stringify(packs)) parts.push(`باقات الشحن: ${packs.map((p) => `$${p}`).join('، ')}`);
      if (old.minUsd !== clean.minUsd) parts.push(`أقل شحن $${old.minUsd} → $${clean.minUsd}`);
      if (old.maxUsd !== clean.maxUsd) parts.push(`أعلى شحن $${old.maxUsd} → $${clean.maxUsd}`);
      if (old.lowUsd !== clean.lowUsd) parts.push(`حدّ «على وشك النفاد» $${old.lowUsd} → $${clean.lowUsd}`);
      logActivity('numbers_balance_settings', { target: 'إعدادات رصيد الأرقام', details: parts.join(' · ') || 'حفظ بدون تغيير' });
      return { ok: true };
    },
    saveRenewal: (next) => {
      const bad = renewalError(next);
      if (bad) return { ok: false, message: bad };
      const old = get().renewal;
      set({ renewal: { noticeDays: [...next.noticeDays] as [number, number], chargeHoursBefore: next.chargeHoursBefore, retryAfterHours: next.retryAfterHours } });
      const parts: string[] = [];
      if (old.noticeDays.join() !== next.noticeDays.join()) parts.push(`أيام التذكير ${old.noticeDays.join(' و')} → ${next.noticeDays.join(' و')}`);
      if (old.chargeHoursBefore !== next.chargeHoursBefore) parts.push(`خصم البطاقة ${old.chargeHoursBefore} → ${next.chargeHoursBefore} ساعة قبل التجديد`);
      if (old.retryAfterHours !== next.retryAfterHours) parts.push(`المحاولة الثانية بعد ${old.retryAfterHours} → ${next.retryAfterHours} ساعة`);
      logActivity('numbers_renewal_settings', { target: 'التجديد الشهري', details: parts.join(' · ') || 'حفظ بدون تغيير' });
      return { ok: true };
    },
    setInternalCallsPrice: (usd) => {
      if (!internalPriceOk(usd)) return { ok: false, message: INTERNAL_PRICE_ERROR };
      const old = get().internalCalls.monthlyUsd;
      set((s) => ({ internalCalls: { ...s.internalCalls, monthlyUsd: usd } }));
      logActivity('internal_calls.price.update', { target: 'المكالمات الداخلية', details: `الاشتراك الشهري $${old} → $${usd} (يطبَّق على التجديد القادم لكل عميل)` });
      return { ok: true };
    },

    /* ----------------------- voice assistant (AI) ----------------------- */

    voiceUpdateKey: (key) => {
      const k = key.trim();
      if (!k) return { ok: true }; // empty keeps the old key
      if (!k.startsWith('sk_') || k.length < 20) return { ok: false, message: 'مفتاح ElevenLabs يبدأ بـ sk_ وطوله 20 حرفًا على الأقل' };
      vset((v) => ({ ...v, account: { ...v.account, keyLast4: k.slice(-4), connected: true, lastTest: null } }));
      logActivity('numbers_voice_key_updated', { target: 'حساب ElevenLabs', details: 'تحديث API Key (بدون القيمة)' });
      return { ok: true };
    },
    voiceTest: () =>
      new Promise((resolve) => {
        const ms = 260 + (hash('elevenlabs') % 320);
        setTimeout(() => {
          const acc = get().voiceAi.account;
          const ok = acc.connected;
          if (ok) vset((v) => ({ ...v, account: { ...v.account, lastTest: new Date().toISOString() } }));
          logActivity('numbers_voice_tested', { target: 'حساب ElevenLabs', details: ok ? `نجح اختبار الاتصال (${ms}ms)` : 'فشل اختبار الاتصال' });
          resolve({ ok, ms, message: ok ? `تم الاتصال، الخطة ${acc.planName}` : 'بيانات ElevenLabs غير صحيحة' });
        }, 700);
      }),
    voiceSetEnabled: (on) => {
      if (get().voiceAi.enabled === on) return;
      vset((v) => ({ ...v, enabled: on }));
      const hit = voiceImpact(get().numbers);
      logActivity('numbers_voice_toggled', {
        target: 'المساعد الصوتي',
        details: on ? 'تشغيل الخدمة للعملاء' : `إيقاف الخدمة · ${hit.numbers} رقم عند ${hit.clients} عميل يرجع للموظف الاحتياطي`,
      });
    },
    voiceSaveSettings: (next) => {
      const v = get().voiceAi;
      const l = next.limits;
      if (next.allowedPlans.length === 0 || !next.allowedPlans.every((t) => t in TIER_LABEL)) return { ok: false, message: 'اختر باقة واحدة على الأقل' };
      if (!Number.isInteger(l.maxConcurrent) || l.maxConcurrent < 1 || l.maxConcurrent > v.account.concurrentLimit) return { ok: false, message: `المكالمات المتزامنة لكل عميل من 1 إلى ${v.account.concurrentLimit} (حد خطة ElevenLabs)` };
      if (!Number.isInteger(l.maxCallMinutes) || l.maxCallMinutes < 1 || l.maxCallMinutes > 60) return { ok: false, message: 'أقصى مدة للمكالمة من 1 إلى 60 دقيقة' };
      if (!Number.isInteger(l.maxPromptChars) || l.maxPromptChars < 500 || l.maxPromptChars > 20000) return { ok: false, message: 'أقصى طول للتعليمات من 500 إلى 20000 حرف' };
      const disclosure = next.disclosure.trim();
      if (disclosure.length < 10 || disclosure.length > 300) return { ok: false, message: 'رسالة الإفصاح من 10 إلى 300 حرف' };
      const parts: string[] = [];
      const plans = [...next.allowedPlans].sort();
      if (JSON.stringify([...v.allowedPlans].sort()) !== JSON.stringify(plans)) parts.push(`الباقات المسموحة: ${plans.map((t) => TIER_LABEL[t]).join('، ')}`);
      if (v.limits.maxConcurrent !== l.maxConcurrent) parts.push(`المكالمات المتزامنة ${v.limits.maxConcurrent} → ${l.maxConcurrent}`);
      if (v.limits.maxCallMinutes !== l.maxCallMinutes) parts.push(`أقصى مدة ${v.limits.maxCallMinutes} → ${l.maxCallMinutes} دقيقة`);
      if (v.limits.maxPromptChars !== l.maxPromptChars) parts.push(`أقصى طول للتعليمات ${v.limits.maxPromptChars} → ${l.maxPromptChars} حرفًا`);
      if (v.disclosure !== disclosure) parts.push('تعديل رسالة الإفصاح');
      if (parts.length === 0) return { ok: true };
      vset((x) => ({ ...x, allowedPlans: plans, limits: { ...l }, disclosure }));
      logActivity('numbers_voice_settings_updated', { target: 'المساعد الصوتي', details: parts.join(' · ') });
      return { ok: true };
    },
    voiceSetDialect: (d, on) => {
      const v = get().voiceAi;
      if (v.dialects[d] === on) return { ok: true };
      if (on) {
        const vis = visibleIn(v.voices, d);
        if (vis.length === 0) return { ok: false, message: `لا يوجد صوت ظاهر للهجة ${DIALECT_LABEL[d]}. أضف صوتًا لها أولًا.` };
        vset((x) => ({
          ...x,
          dialects: { ...x.dialects, [d]: true },
          voices: vis.some((s) => s.isDefault) ? x.voices : x.voices.map((s) => (s.id === vis[0].id ? { ...s, isDefault: true } : s)),
        }));
      } else {
        vset((x) => ({ ...x, dialects: { ...x.dialects, [d]: false } }));
      }
      logActivity('numbers_voice_dialect_toggled', { target: `لهجة ${DIALECT_LABEL[d]}`, details: on ? 'تفعيل اللهجة للعملاء' : 'إيقاف اللهجة، لن تظهر للعملاء' });
      return { ok: true };
    },
    voiceAddVoice: (lib, input) => {
      const v = get().voiceAi;
      const bad = voiceNameOk(input.name, input.sampleText);
      if (bad) return { ok: false, message: bad };
      if (v.voices.some((x) => x.voiceId === lib.voiceId)) return { ok: false, message: 'هذا الصوت مضاف بالفعل' };
      const hasDefault = visibleIn(v.voices, input.dialect).some((x) => x.isDefault);
      const item: VoiceItem = { id: nid('vc'), name: input.name.trim(), gender: input.gender, dialect: input.dialect, voiceId: lib.voiceId, sampleText: input.sampleText.trim(), visible: true, isDefault: !hasDefault, clients: 0 };
      vset((x) => ({ ...x, voices: [...x.voices, item] }));
      logActivity('numbers_voice_voice_changed', { target: `صوت «${item.name}»`, details: `إضافة صوت (${DIALECT_LABEL[item.dialect]}، ${item.gender === 'female' ? 'أنثى' : 'ذكر'})${item.isDefault ? ' وهو الافتراضي للهجته' : ''}` });
      return { ok: true };
    },
    voiceUpdateVoice: (id, input) => {
      const v = get().voiceAi;
      const cur = v.voices.find((x) => x.id === id);
      if (!cur) return { ok: false, message: 'الصوت غير موجود' };
      const bad = voiceNameOk(input.name, input.sampleText);
      if (bad) return { ok: false, message: bad };
      const moving = cur.dialect !== input.dialect;
      if (moving && lastVisible(v.voices, v.dialects, cur)) return { ok: false, message: lastVisibleMsg(cur.dialect) };
      const parts: string[] = [];
      if (cur.name !== input.name.trim()) parts.push(`الاسم «${cur.name}» → «${input.name.trim()}»`);
      if (cur.gender !== input.gender) parts.push('تغيير النوع');
      if (moving) parts.push(`اللهجة ${DIALECT_LABEL[cur.dialect]} → ${DIALECT_LABEL[input.dialect]}`);
      if (cur.sampleText !== input.sampleText.trim()) parts.push('تعديل عيّنة الترحيب');
      if (parts.length === 0) return { ok: true };
      vset((x) => {
        let voices = x.voices.map((s) => (s.id === id ? { ...s, name: input.name.trim(), gender: input.gender, dialect: input.dialect, sampleText: input.sampleText.trim(), isDefault: moving ? false : s.isDefault } : s));
        if (moving) {
          // the old dialect keeps a default, and the new one gets one only if it had none
          const oldVis = visibleIn(voices, cur.dialect);
          if (cur.isDefault && oldVis.length > 0 && !oldVis.some((s) => s.isDefault)) voices = voices.map((s) => (s.id === oldVis[0].id ? { ...s, isDefault: true } : s));
          const newVis = visibleIn(voices, input.dialect);
          if (cur.visible && !newVis.some((s) => s.isDefault)) voices = voices.map((s) => (s.id === id ? { ...s, isDefault: true } : s));
        }
        return { ...x, voices };
      });
      logActivity('numbers_voice_voice_changed', { target: `صوت «${input.name.trim()}»`, details: `تعديل الصوت · ${parts.join(' · ')}` });
      return { ok: true };
    },
    voiceSetVisible: (id, visible) => {
      const v = get().voiceAi;
      const cur = v.voices.find((x) => x.id === id);
      if (!cur) return { ok: false, message: 'الصوت غير موجود' };
      if (cur.visible === visible) return { ok: true };
      if (!visible && lastVisible(v.voices, v.dialects, cur)) return { ok: false, message: lastVisibleMsg(cur.dialect) };
      const moved = cur.clients;
      vset((x) => {
        let voices = x.voices.map((s) => (s.id === id ? { ...s, visible, isDefault: visible ? s.isDefault : false } : s));
        const vis = visibleIn(voices, cur.dialect);
        if (!visible) {
          // the default moves to another visible voice, and the clients of the hidden voice follow the default
          if (cur.isDefault && vis.length > 0) voices = voices.map((s) => (s.id === vis[0].id ? { ...s, isDefault: true } : s));
          const target = visibleIn(voices, cur.dialect).find((s) => s.isDefault);
          if (target && moved > 0) voices = voices.map((s) => (s.id === target.id ? { ...s, clients: s.clients + moved } : s.id === id ? { ...s, clients: 0 } : s));
        } else if (!vis.some((s) => s.isDefault)) {
          voices = voices.map((s) => (s.id === id ? { ...s, isDefault: true } : s));
        }
        return { ...x, voices };
      });
      logActivity('numbers_voice_voice_changed', { target: `صوت «${cur.name}»`, details: visible ? 'إظهار الصوت للعملاء' : `إخفاء الصوت عن العملاء${moved > 0 ? ` · ${moved} عميل تحوّلوا إلى الصوت الافتراضي للهجة` : ''}` });
      return { ok: true };
    },
    voiceRemove: (id) => {
      const v = get().voiceAi;
      const cur = v.voices.find((x) => x.id === id);
      if (!cur) return { ok: false, message: 'الصوت غير موجود' };
      if (lastVisible(v.voices, v.dialects, cur)) return { ok: false, message: lastVisibleMsg(cur.dialect) };
      const moved = cur.clients;
      vset((x) => {
        let voices = x.voices.filter((s) => s.id !== id);
        const vis = visibleIn(voices, cur.dialect);
        if (cur.isDefault && vis.length > 0 && !vis.some((s) => s.isDefault)) voices = voices.map((s) => (s.id === vis[0].id ? { ...s, isDefault: true } : s));
        const target = visibleIn(voices, cur.dialect).find((s) => s.isDefault);
        if (target && moved > 0) voices = voices.map((s) => (s.id === target.id ? { ...s, clients: s.clients + moved } : s));
        return { ...x, voices };
      });
      logActivity('numbers_voice_voice_changed', { target: `صوت «${cur.name}»`, details: `إزالة الصوت${moved > 0 ? ` · ${moved} عميل تحوّلوا إلى الصوت الافتراضي للهجة` : ''}` });
      return { ok: true };
    },
    voiceSetDefault: (id) => {
      const v = get().voiceAi;
      const cur = v.voices.find((x) => x.id === id);
      if (!cur) return { ok: false, message: 'الصوت غير موجود' };
      if (!cur.visible) return { ok: false, message: 'الصوت مخفي. أظهره أولًا ثم اجعله الافتراضي' };
      if (cur.isDefault) return { ok: true };
      vset((x) => ({ ...x, voices: x.voices.map((s) => (s.dialect === cur.dialect ? { ...s, isDefault: s.id === id } : s)) }));
      logActivity('numbers_voice_voice_changed', { target: `صوت «${cur.name}»`, details: `اعتماده الصوت الافتراضي للهجة ${DIALECT_LABEL[cur.dialect]}` });
      return { ok: true };
    },
    voiceSetLlm: (id) => {
      const v = get().voiceAi;
      if (v.llm === id || !llmOf(id) || llmOf(id).id !== id) return;
      const o = llmOf(id);
      vset((x) => ({ ...x, llm: id }));
      logActivity('numbers_voice_llm_changed', { target: 'نموذج المساعد الصوتي', details: `تغيير النموذج إلى ${o.label} (تكلفة تقريبية $${o.costPerMinUsd}/دقيقة) · يطبَّق على المكالمات الجديدة فقط` });
    },
    voiceSyncCosts: () => {
      const v = get().voiceAi;
      const r = rng(hash(`eleven${Math.floor(Date.now() / DAY)}`));
      let next = Math.round(v.elevenPerMinUsd * (1 + (r() - 0.5) * 0.06) * 10000) / 10000;
      if (next === v.elevenPerMinUsd) next = Math.round((next + 0.001) * 10000) / 10000;
      vset((x) => ({ ...x, elevenPerMinUsd: next, account: { ...x.account, lastCostSync: new Date().toISOString() } }));
      logActivity('numbers_voice_synced', { target: 'أسعار ElevenLabs', details: `تحديث تكلفة دقيقة المساعد $${v.elevenPerMinUsd} → $${next}، ولم تتغيّر نسبة المكسب` });
      return 1;
    },
    voiceStopClient: (clientId, reason) => {
      const why = reason.trim();
      if (!why || get().voiceStops[clientId]) return;
      set((s) => ({ voiceStops: { ...s.voiceStops, [clientId]: { reason: why, at: new Date().toISOString(), by: actor() } } }));
      logActivity('numbers_voice_client_stopped', { clientId, target: clientName(clientId), details: `إيقاف المساعد الصوتي لهذا العميل، وأرقامه ترن عند الموظف الاحتياطي · السبب: ${why}` });
    },
    voiceResumeClient: (clientId) => {
      if (!get().voiceStops[clientId]) return;
      set((s) => {
        const { [clientId]: _drop, ...rest } = s.voiceStops;
        void _drop;
        return { voiceStops: rest };
      });
      logActivity('numbers_voice_client_resumed', { clientId, target: clientName(clientId), details: 'إعادة تفعيل المساعد الصوتي لهذا العميل' });
    },
  };
});

/* ----------------------------- helpers ----------------------------- */

export const usd = (n: number, max = 2): string => `$${n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: max })}`;
/** per-minute and per-message prices need more decimals */
export const usd4 = (n: number): string => `$${n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 4 })}`;

/** the revenue and the cost of the calls and messages inside a period (the subscriptions are in `paymentTotals`) */
export function monthTotals(charges: Charge[], from: number, to: number): { revenue: number; cost: number } {
  return charges.filter((c) => {
    const t = new Date(c.at).getTime();
    return t >= from && t < to;
  }).reduce((a, c) => ({ revenue: a.revenue + c.clientUsd, cost: a.cost + chargeCost(c) }), { revenue: 0, cost: 0 });
}

/** the monthly subscriptions paid by card inside a period */
export function paymentTotals(payments: Payment[], from: number, to: number): { revenue: number; cost: number; count: number } {
  return payments.filter((p) => {
    const t = new Date(p.at).getTime();
    return t >= from && t < to;
  }).reduce((a, p) => ({ revenue: a.revenue + p.usd, cost: a.cost + p.costUsd, count: a.count + 1 }), { revenue: 0, cost: 0, count: 0 });
}

/** the sum of the balances of the numbers that still exist */
export const totalBalance = (numbers: ClientNumber[]): number => r2(numbers.filter((n) => n.status !== 'ended').reduce((a, n) => a + n.balanceUsd, 0));

export function validMarginInput(v: string): boolean {
  if (v.trim() === '') return true; // empty = use the default
  const n = Number(v);
  return Number.isFinite(n) && n >= 0 && n <= 1000;
}
