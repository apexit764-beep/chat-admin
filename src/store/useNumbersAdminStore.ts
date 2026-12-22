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
 * Management only: the admin sets Twilio costs, the profit margins and the
 * availability, reviews documents and watches usage and profit. Nothing here
 * places a call or sends a message. Mock data only.
 *
 * Money rule (agreed): the client is charged Twilio's cost × (1 + margin%),
 * computed at every payment to Twilio (rent, renewal, call minute, message,
 * recording minute) with the margin in force at that moment.
 * ------------------------------------------------------------------ */

export type NumberType = 'local' | 'mobile' | 'tollfree';
export type Cap = 'voice' | 'sms' | 'whatsapp';
export type DocKey = 'cr' | 'address' | 'id';
export type NumberStatus = 'active' | 'pending_docs' | 'in_review' | 'pending_payment' | 'suspended' | 'released';
export type ChargeKind = 'rental' | 'call_in' | 'call_out' | 'sms_out' | 'ai_call';

export const TYPE_LABEL: Record<NumberType, string> = { local: 'أرضي محلي', mobile: 'موبايل', tollfree: 'مجاني 800' };
export const CAP_LABEL: Record<Cap, string> = { voice: 'مكالمات', sms: 'SMS', whatsapp: 'واتساب' };
export const DOC_LABEL: Record<DocKey, string> = { cr: 'السجل التجاري', address: 'إثبات عنوان', id: 'هوية المسؤول' };
export const STATUS_LABEL: Record<NumberStatus, string> = {
  active: 'مفعّل',
  pending_docs: 'بانتظار المستندات',
  in_review: 'قيد مراجعة Twilio',
  pending_payment: 'بانتظار الدفع',
  suspended: 'موقوف',
  released: 'ملغي',
};
export const KIND_LABEL: Record<ChargeKind, string> = { rental: 'إيجار', call_in: 'مكالمة واردة', call_out: 'مكالمة صادرة', sms_out: 'رسالة SMS', ai_call: 'رد المساعد الصوتي' };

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

export interface Offer {
  type: NumberType;
  /** what Twilio charges Qhub per month: read-only, it follows Twilio */
  twilioMonthlyUsd: number;
  caps: Cap[];
}

/** the margins a country can override */
export type CountryMarginKey = 'rent' | 'call' | 'sms' | 'recording';
/** every default margin: the voice assistant has one price for all countries (ElevenLabs costs the same everywhere) */
export type MarginKey = CountryMarginKey | 'voiceAi';

/**
 * One row per country. Every Twilio price here is read-only (it comes from Twilio and moves with it);
 * the admin only sets the profit margin: a default for each item, and optionally a margin for one country.
 * The last row (code '*') is every other country, for numbers and for destinations.
 */
export interface CountryPricing {
  code: string;
  nameAr: string;
  flag: string;
  dial: string;
  docs: DocKey[];
  /** the number types Twilio sells in this country; none = «غير متاح» for clients */
  offers: Offer[];
  /** Twilio's cost of a minute on an INBOUND call to a number of this country */
  inboundTwilioPerMinUsd: number;
  /** Twilio's cost of a minute on an OUTBOUND call TO this country (outbound is priced by destination) */
  outboundTwilioPerMinUsd: number;
  /** Twilio's cost of an SMS sent TO this country */
  smsTwilioUsd: number;
  /** Twilio's cost of a recorded minute */
  recordingTwilioPerMinUsd: number;
  /** a margin for this country only; null = the default margin of that item */
  margins: Record<CountryMarginKey, number | null>;
}

export interface PricingConfig {
  /** the default profit margin of each item, for every country without its own */
  margins: Record<MarginKey, number>;
  recording: { retentionDays: number };
  countries: CountryPricing[];
}

/** cost × (1 + margin%), rounded up to the given decimals so a price never falls below the cost plus margin */
export function withMargin(cost: number, pct: number, decimals = 4): number {
  const f = 10 ** decimals;
  return Math.ceil(cost * (1 + pct / 100) * f - 1e-9) / f;
}

export const profitPct = (cost: number, price: number): number => (cost > 0 ? ((price - cost) / cost) * 100 : 0);

/** the margin of one item in one country: the country's own, else the default */
export const marginOf = (cfg: PricingConfig, c: CountryPricing, k: CountryMarginKey): number => c.margins[k] ?? cfg.margins[k];
export const rentMargin = (cfg: PricingConfig, c: CountryPricing): number => marginOf(cfg, c, 'rent');
export const callMargin = (cfg: PricingConfig, c: CountryPricing): number => marginOf(cfg, c, 'call');
export const smsMargin = (cfg: PricingConfig, c: CountryPricing): number => marginOf(cfg, c, 'sms');
export const recordingMargin = (cfg: PricingConfig, c: CountryPricing): number => marginOf(cfg, c, 'recording');
/** what a recorded minute costs the client in this country */
export const recordingClient = (cfg: PricingConfig, c: CountryPricing): number => withMargin(c.recordingTwilioPerMinUsd, recordingMargin(cfg, c));
/** the country row for a code, falling back to «باقي الدول» (the last row) */
export const countryOf = (cfg: PricingConfig, code: string): CountryPricing => cfg.countries.find((x) => x.code === code) ?? cfg.countries[cfg.countries.length - 1];

/**
 * the price of ONE minute of a call on a client's active numbers: the dearest of their countries, inbound or outbound.
 * When the balance falls below it the client is notified (there is no threshold the admin sets). 0 = no active number.
 */
export function minutePrice(cfg: PricingConfig, numbers: { clientId: string; country: string; status: NumberStatus }[], clientId: string): number {
  const codes = new Set(numbers.filter((n) => n.clientId === clientId && n.status === 'active').map((n) => n.country));
  let max = 0;
  codes.forEach((code) => {
    const c = countryOf(cfg, code);
    const m = callMargin(cfg, c);
    max = Math.max(max, c.inboundTwilioPerMinUsd ? withMargin(c.inboundTwilioPerMinUsd, m) : 0, withMargin(c.outboundTwilioPerMinUsd, m));
  });
  return max;
}

/** the client's balance is below the price of one minute: it gets the low-balance notification */
export const isLowBalance = (balance: number, minute: number): boolean => minute > 0 && balance < minute;

/** what the NEXT rent payment of a number costs: today's Twilio cost and today's margin (the margin in force at the payment) */
export function currentRent(cfg: PricingConfig, n: { country: string; type: NumberType; twilioMonthlyUsd: number }): { cost: number; pct: number; price: number } {
  const c = cfg.countries.find((x) => x.code === n.country);
  const o = c?.offers.find((x) => x.type === n.type);
  const cost = o?.twilioMonthlyUsd ?? n.twilioMonthlyUsd;
  const pct = c ? rentMargin(cfg, c) : cfg.margins.rent;
  return { cost, pct, price: withMargin(cost, pct, 2) };
}

/**
 * what the client pays for ONE assistant minute: (ElevenLabs cost + LLM cost) × (1 + the voice margin).
 * The line (Twilio) and the recording are priced separately, as always.
 */
export function voiceMinutePrice(cfg: PricingConfig, v: Pick<VoiceAiConfig, 'elevenPerMinUsd' | 'llm'>): number {
  return withMargin(voiceMinuteCost(v).total, cfg.margins.voiceAi);
}

const FLAG: Record<string, string> = { US: '🇺🇸', CA: '🇨🇦', GB: '🇬🇧', DE: '🇩🇪', AE: '🇦🇪', EG: '🇪🇬', SA: '🇸🇦', OM: '🇴🇲' };
const off = (type: NumberType, twilioMonthlyUsd: number, caps: Cap[]): Offer => ({ type, twilioMonthlyUsd, caps });
const country = (
  code: string,
  nameAr: string,
  dial: string,
  docs: DocKey[],
  rates: { inbound: number; outbound: number; sms: number },
  offers: Offer[],
  rentMarginPct: number | null = null,
): CountryPricing => ({
  code, nameAr, flag: FLAG[code] ?? '', dial, docs, offers,
  inboundTwilioPerMinUsd: rates.inbound, outboundTwilioPerMinUsd: rates.outbound, smsTwilioUsd: rates.sms, recordingTwilioPerMinUsd: 0.0025,
  margins: { rent: rentMarginPct, call: null, sms: null, recording: null },
});

/** placeholders: Twilio costs are chosen so the client prices land near the ones the client demo shows today */
const SEED_PRICING: PricingConfig = {
  margins: { rent: 30, call: 40, sms: 40, recording: 100, voiceAi: 30 },
  recording: { retentionDays: 90 },
  countries: [
    country('US', 'الولايات المتحدة', '+1', [], { inbound: 0.0085, outbound: 0.0143, sms: 0.0086 }, [off('local', 1.15, ['voice', 'sms', 'whatsapp']), off('tollfree', 2.15, ['voice', 'sms'])]),
    country('CA', 'كندا', '+1', [], { inbound: 0.0085, outbound: 0.0143, sms: 0.0086 }, [off('local', 1.15, ['voice', 'sms', 'whatsapp']), off('tollfree', 2.15, ['voice', 'sms'])]),
    country('GB', 'المملكة المتحدة', '+44', ['address'], { inbound: 0.01, outbound: 0.0214, sms: 0.0357 }, [off('local', 1.15, ['voice', 'whatsapp']), off('mobile', 1.92, ['voice', 'sms', 'whatsapp'])]),
    country('DE', 'ألمانيا', '+49', ['address', 'id'], { inbound: 0.01, outbound: 0.0286, sms: 0.0643 }, [off('local', 1.54, ['voice']), off('mobile', 3.08, ['voice', 'sms', 'whatsapp'])]),
    country('AE', 'الإمارات', '+971', ['cr', 'address', 'id'], { inbound: 0.035, outbound: 0.1143, sms: 0.05 }, [off('mobile', 10.7, ['voice', 'sms', 'whatsapp']), off('tollfree', 17.9, ['voice'])], 40),
    country('EG', 'مصر', '+20', ['cr', 'id'], { inbound: 0.0286, outbound: 0.0857, sms: 0.0714 }, [off('local', 6.15, ['voice']), off('mobile', 4.62, ['voice', 'sms', 'whatsapp'])]),
    country('SA', 'السعودية', '+966', ['cr', 'address', 'id'], { inbound: 0, outbound: 0.1, sms: 0.0429 }, []),
    country('OM', 'عُمان', '+968', ['cr', 'address', 'id'], { inbound: 0, outbound: 0.1286, sms: 0.0429 }, []),
    country('*', 'باقي الدول (افتراضي)', '', ['address', 'id'], { inbound: 0.0143, outbound: 0.1786, sms: 0.0857 }, [off('local', 2.31, ['voice', 'sms']), off('mobile', 3.08, ['voice', 'sms', 'whatsapp'])]),
  ],
};

/* ----------------------------- numbers ----------------------------- */

export interface DocItem {
  key: DocKey;
  file: string;
  status: 'pending' | 'approved' | 'rejected';
  reason?: string;
}
export interface ClientNumber {
  id: string;
  clientId: string;
  e164: string;
  country: string;
  type: NumberType;
  caps: Cap[];
  status: NumberStatus;
  /** Twilio's monthly cost and the margin applied at the last payment */
  twilioMonthlyUsd: number;
  marginPct: number;
  record: boolean;
  /** who answers the calls of this number: an employee, or the voice assistant (AI) */
  answeredBy: 'agent' | 'ai';
  label: string;
  boughtAt: string;
  renewsAt: string | null;
  docs: DocItem[];
  hold?: { reason: string; at: string; by: string };
  rejectReason?: string;
}

export interface Charge {
  id: string;
  at: string;
  clientId: string;
  numberId: string;
  kind: ChargeKind;
  /** destination country for calls and SMS, the number's country for rent and inbound */
  country: string;
  durationSec?: number;
  peer?: string;
  /** the Twilio side: the line (and the recording) */
  twilioUsd: number;
  /** what the client pays in total (line + assistant + recording) */
  clientUsd: number;
  recording?: { twilioUsd: number; clientUsd: number };
  /** only for `ai_call`: the assistant's minutes, what ElevenLabs + the LLM cost, and what the client pays for them */
  ai?: { minutes: number; providerUsd: number; clientUsd: number };
}

/** everything the charge costs Qhub: Twilio and, for an assistant call, ElevenLabs */
export const chargeCost = (c: Charge): number => c.twilioUsd + (c.ai?.providerUsd ?? 0);

export interface BalanceTx {
  id: string;
  at: string;
  clientId: string;
  kind: 'topup' | 'gift' | 'charge';
  usd: number;
  note: string;
}

/** the quick top-up packs the client picks from; the client can also type any amount: there is no minimum or maximum */
export interface BalanceSettings {
  packs: number[];
}

export const MAX_PACKS = 6;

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

/* ------------------------------ seeds ------------------------------ */

const DAY = 86400000;
const ago = (days: number): string => new Date(Date.now() - days * DAY).toISOString();
const ahead = (days: number): string => new Date(Date.now() + days * DAY).toISOString();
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

const docs = (keys: DocKey[], status: DocItem['status'] = 'approved'): DocItem[] => keys.map((key) => ({ key, file: `${key}-document.pdf`, status }));

/** the demo numbers whose calls the voice assistant answers */
const AI_NUMBER_IDS = new Set(['num_1', 'num_3', 'num_4', 'num_6']);

const SEED_NUMBERS: Omit<ClientNumber, 'marginPct' | 'twilioMonthlyUsd' | 'caps' | 'answeredBy'>[] = [
  { id: 'num_1', clientId: 'client_2', e164: '+14155550142', country: 'US', type: 'local', status: 'active', record: true, label: 'خط المبيعات — أمريكا', boughtAt: ago(70), renewsAt: ahead(20), docs: [] },
  { id: 'num_2', clientId: 'client_2', e164: '+447700900318', country: 'GB', type: 'mobile', status: 'active', record: false, label: 'الدعم — بريطانيا', boughtAt: ago(50), renewsAt: ahead(10), docs: docs(['address']) },
  { id: 'num_3', clientId: 'client_3', e164: '+971501234567', country: 'AE', type: 'mobile', status: 'active', record: true, label: 'مبيعات الإمارات', boughtAt: ago(95), renewsAt: ahead(5), docs: docs(['cr', 'address', 'id']) },
  { id: 'num_4', clientId: 'client_3', e164: '+442071838750', country: 'GB', type: 'local', status: 'active', record: true, label: 'لندن', boughtAt: ago(40), renewsAt: ahead(15), docs: docs(['address']) },
  { id: 'num_5', clientId: 'client_5', e164: '+13125550177', country: 'US', type: 'tollfree', status: 'active', record: false, label: 'خدمة العملاء 800', boughtAt: ago(33), renewsAt: ahead(27), docs: [] },
  { id: 'num_6', clientId: 'client_6', e164: '+201001234567', country: 'EG', type: 'mobile', status: 'active', record: true, label: 'القاهرة', boughtAt: ago(110), renewsAt: ahead(8), docs: docs(['cr', 'id']) },
  { id: 'num_7', clientId: 'client_9', e164: '+4915112345678', country: 'DE', type: 'mobile', status: 'in_review', record: false, label: 'ألمانيا', boughtAt: ago(2), renewsAt: null, docs: docs(['address', 'id'], 'pending') },
  { id: 'num_8', clientId: 'client_10', e164: '+971581112233', country: 'AE', type: 'mobile', status: 'in_review', record: true, label: 'دبي', boughtAt: ago(1), renewsAt: null, docs: docs(['cr', 'address', 'id'], 'pending') },
  { id: 'num_9', clientId: 'client_11', e164: '+201112223344', country: 'EG', type: 'local', status: 'in_review', record: false, label: 'الإسكندرية', boughtAt: ago(3), renewsAt: null, docs: docs(['cr', 'id'], 'pending') },
  { id: 'num_10', clientId: 'client_12', e164: '+442079460011', country: 'GB', type: 'local', status: 'pending_docs', record: false, label: 'بريطانيا', boughtAt: ago(4), renewsAt: null, docs: [], rejectReason: 'رفضته Twilio: إثبات العنوان غير واضح، ارفع نسخة أوضح' },
  { id: 'num_11', clientId: 'client_13', e164: '+14165550123', country: 'CA', type: 'local', status: 'pending_payment', record: false, label: 'كندا', boughtAt: ago(2), renewsAt: null, docs: [] },
  { id: 'num_12', clientId: 'client_14', e164: '+971561239876', country: 'AE', type: 'mobile', status: 'suspended', record: false, label: 'الشارقة', boughtAt: ago(60), renewsAt: ahead(1), docs: docs(['cr', 'address', 'id']), hold: { reason: 'رصيد الاتصالات غير كافٍ لتجديد الإيجار', at: ago(1), by: 'النظام' } },
];

function buildNumbers(cfg: PricingConfig): ClientNumber[] {
  const ids = new Set(useAdminStore.getState().clients.map((c) => c.id));
  return SEED_NUMBERS.filter((n) => ids.has(n.clientId)).map((n) => {
    const c = cfg.countries.find((x) => x.code === n.country)!;
    const o = c.offers.find((x) => x.type === n.type)!;
    return { ...n, caps: o.caps, twilioMonthlyUsd: o.twilioMonthlyUsd, marginPct: rentMargin(cfg, c), answeredBy: AI_NUMBER_IDS.has(n.id) ? 'ai' : 'agent' };
  });
}

const PEERS = ['+12125550188', '+13105550123', '+447911123456', '+96891234567', '+971501112233', '+201005556677', '+4915198765432', '+966501234567'];
const peerCountry = (p: string): string => (p.startsWith('+1') ? 'US' : p.startsWith('+44') ? 'GB' : p.startsWith('+49') ? 'DE' : p.startsWith('+971') ? 'AE' : p.startsWith('+20') ? 'EG' : p.startsWith('+966') ? 'SA' : p.startsWith('+968') ? 'OM' : '*');

function buildCharges(cfg: PricingConfig, numbers: ClientNumber[], voice: VoiceAiConfig): Charge[] {
  const out: Charge[] = [];
  const assistantPerMin = voiceMinuteCost(voice).total;
  const assistantClientPerMin = voiceMinutePrice(cfg, voice);
  numbers
    .filter((n) => n.status === 'active' || n.status === 'suspended')
    .forEach((n) => {
      const c = cfg.countries.find((x) => x.code === n.country)!;
      // monthly rent, from the purchase day on
      for (let d = Date.now() - new Date(n.boughtAt).getTime(); d > -1; d -= 30 * DAY) {
        const at = new Date(Date.now() - d).toISOString();
        if (new Date(at).getTime() > Date.now()) continue;
        out.push({ id: `${n.id}_r_${out.length}`, at, clientId: n.clientId, numberId: n.id, kind: 'rental', country: n.country, twilioUsd: n.twilioMonthlyUsd, clientUsd: withMargin(n.twilioMonthlyUsd, n.marginPct, 2) });
      }
      // calls and messages over the last 180 days
      const r = rng(hash(n.id));
      const count = 10 + Math.floor(r() * 12);
      for (let i = 0; i < count; i += 1) {
        const at = new Date(Date.now() - r() * 180 * DAY).toISOString();
        if (new Date(at).getTime() < new Date(n.boughtAt).getTime()) continue;
        const peer = PEERS[Math.floor(r() * PEERS.length)];
        const pc = peerCountry(peer);
        const d = countryOf(cfg, pc);
        const x = r();
        if (x < 0.35 && n.caps.includes('sms')) {
          out.push({ id: `${n.id}_s${i}`, at, clientId: n.clientId, numberId: n.id, kind: 'sms_out', country: pc, peer, twilioUsd: d.smsTwilioUsd, clientUsd: withMargin(d.smsTwilioUsd, smsMargin(cfg, d)) });
        } else if (n.caps.includes('voice')) {
          const sec = 30 + Math.floor(r() * 570);
          const mins = Math.max(1, Math.ceil(sec / 60));
          const inbound = x < 0.7;
          const tw = inbound ? c.inboundTwilioPerMinUsd : d.outboundTwilioPerMinUsd;
          const mg = inbound ? callMargin(cfg, c) : callMargin(cfg, d);
          const base = { twilioUsd: mins * tw, clientUsd: mins * withMargin(tw, mg) };
          const withRec = n.record;
          const recTw = c.recordingTwilioPerMinUsd;
          const recClient = recordingClient(cfg, c);
          out.push({
            id: `${n.id}_c${i}`, at, clientId: n.clientId, numberId: n.id, kind: inbound ? 'call_in' : 'call_out', country: inbound ? n.country : pc, peer, durationSec: sec,
            twilioUsd: base.twilioUsd + (withRec ? mins * recTw : 0),
            clientUsd: base.clientUsd + (withRec ? mins * recClient : 0),
            recording: withRec ? { twilioUsd: mins * recTw, clientUsd: mins * recClient } : undefined,
          });
        }
      }
      // the calls the voice assistant answered this month: the line + the assistant (+ the recording)
      if (n.answeredBy === 'ai' && n.status === 'active' && n.caps.includes('voice')) {
        const ra = rng(hash(`${n.id}_ai`));
        const elapsed = Math.max(1, new Date().getDate() - 0.5);
        for (let i = 0; i < 2; i += 1) {
          const at = new Date(Date.now() - ra() * elapsed * DAY).toISOString();
          const peer = PEERS[Math.floor(ra() * PEERS.length)];
          const sec = 60 + Math.floor(ra() * 330);
          const mins = Math.max(1, Math.ceil(sec / 60));
          const lineCost = mins * c.inboundTwilioPerMinUsd;
          const lineClient = mins * withMargin(c.inboundTwilioPerMinUsd, callMargin(cfg, c));
          const recTw = n.record ? mins * c.recordingTwilioPerMinUsd : 0;
          const recClient = n.record ? mins * recordingClient(cfg, c) : 0;
          const ai = { minutes: mins, providerUsd: mins * assistantPerMin, clientUsd: mins * assistantClientPerMin };
          out.push({
            id: `${n.id}_ai${i}`, at, clientId: n.clientId, numberId: n.id, kind: 'ai_call', country: n.country, peer, durationSec: sec,
            twilioUsd: lineCost + recTw,
            clientUsd: lineClient + ai.clientUsd + recClient,
            recording: n.record ? { twilioUsd: recTw, clientUsd: recClient } : undefined,
            ai,
          });
        }
      }
    });
  return out.sort((a, b) => b.at.localeCompare(a.at));
}

const SEED_BALANCE_CLIENTS: Record<string, number> = { client_2: 7.34, client_3: 21.9, client_5: 3.2, client_6: 0.09, client_9: 0, client_10: 0, client_11: 0, client_12: 0, client_13: 0, client_14: 0.4 };

export const SEED_BALANCE_SETTINGS: BalanceSettings = { packs: [5, 10, 25, 50] };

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

/* ------------------------------ store ------------------------------ */

let seq = 100;
const nid = (p: string): string => `${p}_${++seq}`;

export interface VoiceResult {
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
export function voiceImpact(numbers: { clientId: string; status: NumberStatus; answeredBy: 'agent' | 'ai' }[]): { numbers: number; clients: number } {
  const on = numbers.filter((n) => n.answeredBy === 'ai' && (n.status === 'active' || n.status === 'suspended'));
  return { numbers: on.length, clients: new Set(on.map((n) => n.clientId)).size };
}

interface State {
  pricing: PricingConfig;
  numbers: ClientNumber[];
  charges: Charge[];
  balances: Record<string, number>;
  balanceTx: BalanceTx[];
  balanceSettings: BalanceSettings;
  twilio: TwilioConfig;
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

  savePricing: (next: PricingConfig) => string;
  syncTwilioPrices: () => number;
  updateTwilio: (sid: string, token: string) => void;
  testTwilio: () => Promise<{ ok: boolean; ms: number; message: string }>;
  /** pulls the documents' review status from Twilio (Twilio reviews them, not the admin); returns how many numbers changed */
  syncDocs: () => number;
  suspend: (numberId: string, reason: string) => void;
  reactivate: (numberId: string) => void;
  release: (numberId: string, reason: string) => void;
  giftCredit: (clientId: string, usd: number, reason: string) => void;
  saveBalanceSettings: (next: BalanceSettings) => void;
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
  const balances = Object.fromEntries(Object.entries(SEED_BALANCE_CLIENTS).filter(([id]) => numbers.some((n) => n.clientId === id)));
  const voiceSeed = SEED_VOICE_AI(ago);

  const vset = (fn: (v: VoiceAiConfig) => VoiceAiConfig): void => set((s) => ({ voiceAi: fn(s.voiceAi) }));
  const visibleIn = (voices: VoiceItem[], d: Dialect): VoiceItem[] => voices.filter((v) => v.dialect === d && v.visible);
  const voiceNameOk = (name: string, sample: string): string | null => {
    if (name.trim().length < 2 || name.trim().length > 30) return 'الاسم الظاهر للعميل من 2 إلى 30 حرفًا';
    if (sample.trim().length < 5 || sample.trim().length > 200) return 'عيّنة الترحيب من 5 إلى 200 حرف';
    return null;
  };
  const lastVisible = isLastVisibleVoice;
  const lastVisibleMsg = lastVisibleVoiceMessage;

  return {
    pricing: SEED_PRICING,
    numbers,
    charges: buildCharges(SEED_PRICING, numbers, voiceSeed),
    voiceAi: voiceSeed,
    voiceStops: {},
    balances,
    balanceTx: [
      { id: 'tx1', at: ago(41), clientId: 'client_2', kind: 'topup', usd: 25, note: 'شحن رصيد — Visa •••• 4242' },
      { id: 'tx2', at: ago(12), clientId: 'client_3', kind: 'topup', usd: 50, note: 'شحن رصيد — Mastercard •••• 1188' },
      { id: 'tx3', at: ago(5), clientId: 'client_6', kind: 'gift', usd: 10, note: 'رصيد مجاني: تعويض عن انقطاع' },
    ],
    balanceSettings: SEED_BALANCE_SETTINGS,
    twilio: SEED_TWILIO,

    savePricing: (next) => {
      const badPct = (v: number | null): boolean => v !== null && (!Number.isFinite(v) || v < 0 || v > 1000);
      const days = next.recording.retentionDays;
      const invalid =
        Object.values(next.margins).some(badPct) ||
        !Number.isInteger(days) || days < 1 || days > 365 ||
        next.countries.some((c) => Object.values(c.margins).some(badPct));
      if (invalid) return '';
      const old = get().pricing;
      // Twilio's prices are read-only: only the margins and the retention come from the form
      const merged: PricingConfig = {
        ...old,
        margins: { ...next.margins },
        recording: { retentionDays: days },
        countries: old.countries.map((c) => ({ ...c, margins: { ...(next.countries.find((x) => x.code === c.code)?.margins ?? c.margins) } })),
      };
      const LABEL: Record<MarginKey, string> = { rent: 'الأرقام', call: 'الدقيقة', sms: 'الرسالة', recording: 'التسجيل', voiceAi: 'المساعد الصوتي' };
      const keys = Object.keys(LABEL) as MarginKey[];
      const countryKeys = keys.filter((k): k is CountryMarginKey => k !== 'voiceAi');
      const parts: string[] = [];
      keys.forEach((k) => {
        if (old.margins[k] !== merged.margins[k]) parts.push(`المكسب الافتراضي (${LABEL[k]}): ${old.margins[k]}% → ${merged.margins[k]}%`);
      });
      if (old.recording.retentionDays !== merged.recording.retentionDays) parts.push(`مدة حفظ التسجيل ${old.recording.retentionDays} → ${merged.recording.retentionDays} يومًا`);
      merged.countries.forEach((c) => {
        const o = old.countries.find((x) => x.code === c.code);
        if (!o) return;
        countryKeys.forEach((k) => {
          if (o.margins[k] !== c.margins[k]) parts.push(`${c.nameAr}: مكسب ${LABEL[k]} ${o.margins[k] ?? 'الافتراضي'} → ${c.margins[k] ?? 'الافتراضي'}`);
        });
      });
      set({ pricing: merged });
      const details = parts.length ? parts.slice(0, 12).join(' · ') + (parts.length > 12 ? ` · و${parts.length - 12} تعديلات أخرى` : '') : 'حفظ بدون تغيير';
      logActivity('numbers_pricing_updated', { target: 'نسب المكسب', details: `${details} (يسري على كل دفع جديد لـ Twilio)` });
      return details;
    },

    syncTwilioPrices: () => {
      // simulated pull from Twilio's pricing API: its prices move slightly, the margins are never touched
      const cfg = get().pricing;
      const r = rng(hash(String(Math.floor(Date.now() / DAY))));
      const nudge = (v: number): number => Math.round(v * (1 + (r() - 0.5) * 0.06) * 10000) / 10000;
      let changed = 0;
      const next: PricingConfig = {
        ...cfg,
        countries: cfg.countries.map((c) => ({
          ...c,
          inboundTwilioPerMinUsd: c.inboundTwilioPerMinUsd ? (changed += 1, nudge(c.inboundTwilioPerMinUsd)) : 0,
          outboundTwilioPerMinUsd: (changed += 1, nudge(c.outboundTwilioPerMinUsd)),
          smsTwilioUsd: (changed += 1, nudge(c.smsTwilioUsd)),
          recordingTwilioPerMinUsd: (changed += 1, nudge(c.recordingTwilioPerMinUsd)),
          offers: c.offers.map((o) => ((changed += 1), { ...o, twilioMonthlyUsd: Math.round(nudge(o.twilioMonthlyUsd) * 100) / 100 })),
        })),
      };
      set((s) => ({ pricing: next, twilio: { ...s.twilio, lastPricingSync: new Date().toISOString() } }));
      logActivity('numbers_prices_synced', { target: 'أسعار Twilio', details: `تحديث ${changed} سعرًا من Twilio (واجهة الأسعار)، ولم تتغيّر نسب المكسب` });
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

    syncDocs: () => {
      const pending = get().numbers.filter((n) => n.status === 'in_review');
      if (pending.length === 0) return 0;
      set((st) => ({
        numbers: st.numbers.map((n) => (n.status === 'in_review' ? { ...n, status: 'pending_payment' as const, docs: n.docs.map((d) => ({ ...d, status: 'approved' as const })), rejectReason: undefined } : n)),
      }));
      logActivity('numbers_docs_synced', { target: 'مستندات الأرقام', details: `Twilio اعتمدت مستندات ${pending.length} رقم، وهي بانتظار دفع العملاء للشهر الأول` });
      return pending.length;
    },
    suspend: (numberId, reason) => {
      if (get().numbers.find((x) => x.id === numberId)?.status !== 'active') return;
      const n = patchNumber(numberId, (x) => ({ ...x, status: 'suspended', hold: { reason, at: new Date().toISOString(), by: actor() } }));
      if (n) logActivity('numbers_suspended', { clientId: n.clientId, target: n.e164, details: `تعليق رقم ${clientName(n.clientId)} · السبب: ${reason}` });
    },
    reactivate: (numberId) => {
      if (get().numbers.find((x) => x.id === numberId)?.status !== 'suspended') return;
      const n = patchNumber(numberId, (x) => {
        const { hold: _h, ...rest } = x;
        void _h;
        return { ...rest, status: 'active' as const };
      });
      if (n) logActivity('numbers_reactivated', { clientId: n.clientId, target: n.e164, details: `إعادة تفعيل رقم ${clientName(n.clientId)}` });
    },
    release: (numberId, reason) => {
      const cur = get().numbers.find((x) => x.id === numberId);
      if (!cur || cur.status === 'released') return;
      const n = patchNumber(numberId, (x) => ({ ...x, status: 'released', renewsAt: null }));
      if (n) logActivity('numbers_released', { clientId: n.clientId, target: n.e164, details: `إلغاء رقم ${clientName(n.clientId)} · السبب: ${reason}` });
    },
    giftCredit: (clientId, usd, reason) => {
      if (!Number.isFinite(usd) || usd <= 0 || usd > 500) return;
      set((s) => ({
        balances: { ...s.balances, [clientId]: Math.round(((s.balances[clientId] ?? 0) + usd) * 100) / 100 },
        balanceTx: [{ id: nid('tx'), at: new Date().toISOString(), clientId, kind: 'gift', usd, note: `رصيد مجاني: ${reason}` }, ...s.balanceTx],
      }));
      logActivity('numbers_gift_credit', { clientId, target: clientName(clientId), details: `إضافة $${usd} رصيد اتصالات مجاني · السبب: ${reason}` });
    },
    saveBalanceSettings: (next) => {
      const packs = [...next.packs];
      const valid = packs.length >= 1 && packs.length <= MAX_PACKS && packs.every((p) => Number.isFinite(p) && p > 0) && new Set(packs).size === packs.length;
      if (!valid) return;
      packs.sort((a, b) => a - b);
      set({ balanceSettings: { packs } });
      logActivity('numbers_balance_settings', { target: 'رصيد الاتصالات', details: `باقات الشحن: ${packs.map((p) => `$${p}`).join('، ')}` });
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

export function monthTotals(charges: Charge[], from: number, to: number): { revenue: number; cost: number } {
  return charges.filter((c) => {
    const t = new Date(c.at).getTime();
    return t >= from && t < to;
  }).reduce((a, c) => ({ revenue: a.revenue + c.clientUsd, cost: a.cost + chargeCost(c) }), { revenue: 0, cost: 0 });
}

export function validMarginInput(v: string): boolean {
  if (v.trim() === '') return true; // empty = use the default
  const n = Number(v);
  return Number.isFinite(n) && n >= 0 && n <= 1000;
}
