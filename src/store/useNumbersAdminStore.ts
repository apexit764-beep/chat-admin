import { create } from 'zustand';
import { useAuthStore } from '@/store/useAuthStore';
import { useAdminStore } from '@/store/useAdminStore';
import type { ActivityAction } from '@/store/adminMockData';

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
export type ChargeKind = 'rental' | 'call_in' | 'call_out' | 'sms_out';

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
export const KIND_LABEL: Record<ChargeKind, string> = { rental: 'إيجار', call_in: 'مكالمة واردة', call_out: 'مكالمة صادرة', sms_out: 'رسالة SMS' };

export const PERMS = {
  view: 'numbers.admin.view',
  pricing: 'numbers.admin.pricing',
  control: 'numbers.admin.control',
  twilio: 'numbers.admin.twilio',
} as const;

/** the demo admin holds every permission; real checks come from the roles in «الموظفين والصلاحيات» */
export function useCan(): (perm: (typeof PERMS)[keyof typeof PERMS]) => boolean {
  const role = useAuthStore((s) => s.user?.role);
  return () => role === 'admin';
}

/* ----------------------------- pricing ----------------------------- */

export interface Offer {
  type: NumberType;
  enabled: boolean;
  /** what Twilio charges Qhub per month */
  twilioMonthlyUsd: number;
  caps: Cap[];
}

export interface CountryPricing {
  code: string;
  nameAr: string;
  flag: string;
  dial: string;
  /** false = «غير متاح» for clients in this country */
  enabled: boolean;
  docs: DocKey[];
  /** rent margin for every number of this country; null = the default margin */
  rentMarginPct: number | null;
  /** Twilio's cost of a minute on an INBOUND call to a number of this country */
  inboundTwilioPerMinUsd: number;
  offers: Offer[];
}

/** outbound rates are by the DESTINATION of the call or message */
export interface DestinationPricing {
  code: string;
  nameAr: string;
  flag: string;
  twilioCallPerMinUsd: number;
  twilioSmsUsd: number;
  callMarginPct: number | null;
  smsMarginPct: number | null;
}

export interface PricingConfig {
  margins: { rent: number; call: number; sms: number; recording: number };
  recording: { twilioPerMinUsd: number; retentionDays: number };
  countries: CountryPricing[];
  /** the last row (code '*') is every other destination */
  destinations: DestinationPricing[];
}

/** cost × (1 + margin%), rounded up to the given decimals so a price never falls below the cost plus margin */
export function withMargin(cost: number, pct: number, decimals = 4): number {
  const f = 10 ** decimals;
  return Math.ceil(cost * (1 + pct / 100) * f - 1e-9) / f;
}

export const profitPct = (cost: number, price: number): number => (cost > 0 ? ((price - cost) / cost) * 100 : 0);

/** Twilio prices a number type per country (one price for all its numbers), so the margin is set per country, falling back to the default */
export const rentMargin = (cfg: PricingConfig, c: CountryPricing): number => c.rentMarginPct ?? cfg.margins.rent;

/** what the NEXT rent payment of a number costs: today's Twilio cost and today's margin (the margin in force at the payment) */
export function currentRent(cfg: PricingConfig, n: { country: string; type: NumberType; twilioMonthlyUsd: number }): { cost: number; pct: number; price: number } {
  const c = cfg.countries.find((x) => x.code === n.country);
  const o = c?.offers.find((x) => x.type === n.type);
  const cost = o?.twilioMonthlyUsd ?? n.twilioMonthlyUsd;
  const pct = c ? rentMargin(cfg, c) : cfg.margins.rent;
  return { cost, pct, price: withMargin(cost, pct, 2) };
}
export const inboundMargin = (cfg: PricingConfig): number => cfg.margins.call;
export const callMargin = (cfg: PricingConfig, d: DestinationPricing): number => d.callMarginPct ?? cfg.margins.call;
export const smsMargin = (cfg: PricingConfig, d: DestinationPricing): number => d.smsMarginPct ?? cfg.margins.sms;
export const recordingClientPerMin = (cfg: PricingConfig): number => withMargin(cfg.recording.twilioPerMinUsd, cfg.margins.recording);

const FLAG: Record<string, string> = { US: '🇺🇸', CA: '🇨🇦', GB: '🇬🇧', DE: '🇩🇪', AE: '🇦🇪', EG: '🇪🇬', SA: '🇸🇦', OM: '🇴🇲' };
const off = (type: NumberType, twilioMonthlyUsd: number, caps: Cap[], enabled = true): Offer => ({ type, enabled, twilioMonthlyUsd, caps });
const country = (code: string, nameAr: string, dial: string, docs: DocKey[], inbound: number, offers: Offer[], enabled = true, rentMarginPct: number | null = null): CountryPricing => ({
  code, nameAr, flag: FLAG[code] ?? '', dial, enabled, docs, rentMarginPct, inboundTwilioPerMinUsd: inbound, offers,
});
const dest = (code: string, nameAr: string, call: number, sms: number): DestinationPricing => ({ code, nameAr, flag: FLAG[code] ?? '', twilioCallPerMinUsd: call, twilioSmsUsd: sms, callMarginPct: null, smsMarginPct: null });

/** placeholders: Twilio costs are chosen so the client prices land near the ones the client demo shows today */
const SEED_PRICING: PricingConfig = {
  margins: { rent: 30, call: 40, sms: 40, recording: 100 },
  recording: { twilioPerMinUsd: 0.0025, retentionDays: 90 },
  countries: [
    country('US', 'الولايات المتحدة', '+1', [], 0.0085, [off('local', 1.15, ['voice', 'sms', 'whatsapp']), off('tollfree', 2.15, ['voice', 'sms'])]),
    country('CA', 'كندا', '+1', [], 0.0085, [off('local', 1.15, ['voice', 'sms', 'whatsapp']), off('tollfree', 2.15, ['voice', 'sms'])]),
    country('GB', 'المملكة المتحدة', '+44', ['address'], 0.01, [off('local', 1.15, ['voice', 'whatsapp']), off('mobile', 1.92, ['voice', 'sms', 'whatsapp'])]),
    country('DE', 'ألمانيا', '+49', ['address', 'id'], 0.01, [off('local', 1.54, ['voice']), off('mobile', 3.08, ['voice', 'sms', 'whatsapp'])]),
    country('AE', 'الإمارات', '+971', ['cr', 'address', 'id'], 0.035, [off('mobile', 10.7, ['voice', 'sms', 'whatsapp']), off('tollfree', 17.9, ['voice'])], true, 40),
    country('EG', 'مصر', '+20', ['cr', 'id'], 0.0286, [off('local', 6.15, ['voice']), off('mobile', 4.62, ['voice', 'sms', 'whatsapp'])]),
    country('SA', 'السعودية', '+966', ['cr', 'address', 'id'], 0, [], false),
    country('OM', 'عُمان', '+968', ['cr', 'address', 'id'], 0, [], false),
    country('*', 'باقي الدول (افتراضي)', '', ['address', 'id'], 0.0143, [off('local', 2.31, ['voice', 'sms']), off('mobile', 3.08, ['voice', 'sms', 'whatsapp'])]),
  ],
  destinations: [
    dest('US', 'الولايات المتحدة', 0.0143, 0.0086),
    dest('GB', 'المملكة المتحدة', 0.0214, 0.0357),
    dest('DE', 'ألمانيا', 0.0286, 0.0643),
    dest('AE', 'الإمارات', 0.1143, 0.05),
    dest('SA', 'السعودية', 0.1, 0.0429),
    dest('EG', 'مصر', 0.0857, 0.0714),
    dest('OM', 'عُمان', 0.1286, 0.0429),
    dest('*', 'باقي الدول', 0.1786, 0.0857),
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
  twilioUsd: number;
  clientUsd: number;
  recording?: { twilioUsd: number; clientUsd: number };
}

export interface BalanceTx {
  id: string;
  at: string;
  clientId: string;
  kind: 'topup' | 'gift' | 'charge';
  usd: number;
  note: string;
}

export interface BalanceSettings {
  packs: number[];
  minUsd: number;
  maxUsd: number;
  lowAlertUsd: number;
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

export type AuditAction = 'pricing_updated' | 'prices_synced' | 'twilio_updated' | 'docs_synced' | 'suspended' | 'reactivated' | 'released' | 'gift_credit' | 'balance_settings';
export const AUDIT_LABEL: Record<AuditAction, string> = {
  pricing_updated: 'تعديل الأسعار والمكسب',
  prices_synced: 'مزامنة أسعار Twilio',
  twilio_updated: 'إعدادات Twilio',
  docs_synced: 'مزامنة حالة المستندات من Twilio',
  suspended: 'تعليق رقم',
  reactivated: 'إعادة تفعيل رقم',
  released: 'إلغاء رقم',
  gift_credit: 'رصيد مجاني',
  balance_settings: 'إعدادات الرصيد',
};
export interface AuditEntry {
  id: string;
  at: string;
  actor: string;
  action: AuditAction;
  clientId?: string;
  target: string;
  details: string;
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

const SEED_NUMBERS: Omit<ClientNumber, 'marginPct' | 'twilioMonthlyUsd' | 'caps'>[] = [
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
    return { ...n, caps: o.caps, twilioMonthlyUsd: o.twilioMonthlyUsd, marginPct: rentMargin(cfg, c) };
  });
}

const PEERS = ['+12125550188', '+13105550123', '+447911123456', '+96891234567', '+971501112233', '+201005556677', '+4915198765432', '+966501234567'];
const peerCountry = (p: string): string => (p.startsWith('+1') ? 'US' : p.startsWith('+44') ? 'GB' : p.startsWith('+49') ? 'DE' : p.startsWith('+971') ? 'AE' : p.startsWith('+20') ? 'EG' : p.startsWith('+966') ? 'SA' : p.startsWith('+968') ? 'OM' : '*');

function buildCharges(cfg: PricingConfig, numbers: ClientNumber[]): Charge[] {
  const out: Charge[] = [];
  const rec = recordingClientPerMin(cfg);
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
        const d = cfg.destinations.find((x) => x.code === pc) ?? cfg.destinations[cfg.destinations.length - 1];
        const x = r();
        if (x < 0.35 && n.caps.includes('sms')) {
          out.push({ id: `${n.id}_s${i}`, at, clientId: n.clientId, numberId: n.id, kind: 'sms_out', country: pc, peer, twilioUsd: d.twilioSmsUsd, clientUsd: withMargin(d.twilioSmsUsd, smsMargin(cfg, d)) });
        } else if (n.caps.includes('voice')) {
          const sec = 30 + Math.floor(r() * 570);
          const mins = Math.max(1, Math.ceil(sec / 60));
          const inbound = x < 0.7;
          const tw = inbound ? c.inboundTwilioPerMinUsd : d.twilioCallPerMinUsd;
          const mg = inbound ? inboundMargin(cfg) : callMargin(cfg, d);
          const base = { twilioUsd: mins * tw, clientUsd: mins * withMargin(tw, mg) };
          const withRec = n.record;
          out.push({
            id: `${n.id}_c${i}`, at, clientId: n.clientId, numberId: n.id, kind: inbound ? 'call_in' : 'call_out', country: inbound ? n.country : pc, peer, durationSec: sec,
            twilioUsd: base.twilioUsd + (withRec ? mins * cfg.recording.twilioPerMinUsd : 0),
            clientUsd: base.clientUsd + (withRec ? mins * rec : 0),
            recording: withRec ? { twilioUsd: mins * cfg.recording.twilioPerMinUsd, clientUsd: mins * rec } : undefined,
          });
        }
      }
    });
  return out.sort((a, b) => b.at.localeCompare(a.at));
}

const SEED_BALANCE_CLIENTS: Record<string, number> = { client_2: 7.34, client_3: 21.9, client_5: 3.2, client_6: 12.5, client_9: 0, client_10: 0, client_11: 0, client_12: 0, client_13: 0, client_14: 0.4 };

export const SEED_BALANCE_SETTINGS: BalanceSettings = { packs: [5, 10, 25, 50], minUsd: 5, maxUsd: 500, lowAlertUsd: 5 };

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

interface State {
  pricing: PricingConfig;
  numbers: ClientNumber[];
  charges: Charge[];
  balances: Record<string, number>;
  balanceTx: BalanceTx[];
  balanceSettings: BalanceSettings;
  twilio: TwilioConfig;
  audit: AuditEntry[];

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

  const addAudit = (e: Omit<AuditEntry, 'id' | 'at' | 'actor'>, mirror?: ActivityAction): void => {
    const by = actor();
    set((s) => ({ audit: [{ ...e, id: nid('au'), at: new Date().toISOString(), actor: by }, ...s.audit] }));
    if (mirror) {
      const user = useAuthStore.getState().user;
      useAdminStore.setState((s) => ({
        activityLog: [
          { id: nid('act_num'), action: mirror, actor: by, actorEmail: user?.email ?? '', actorRole: 'admin' as const, target: e.target, details: e.details, timestamp: new Date().toISOString() },
          ...s.activityLog,
        ],
      }));
    }
  };

  const patchNumber = (id: string, patch: (n: ClientNumber) => ClientNumber): ClientNumber | undefined => {
    let found: ClientNumber | undefined;
    set((s) => ({ numbers: s.numbers.map((n) => (n.id === id ? (found = patch(n)) : n)) }));
    return found;
  };

  const numbers = buildNumbers(SEED_PRICING);
  const balances = Object.fromEntries(Object.entries(SEED_BALANCE_CLIENTS).filter(([id]) => numbers.some((n) => n.clientId === id)));

  return {
    pricing: SEED_PRICING,
    numbers,
    charges: buildCharges(SEED_PRICING, numbers),
    balances,
    balanceTx: [
      { id: 'tx1', at: ago(41), clientId: 'client_2', kind: 'topup', usd: 25, note: 'شحن رصيد — Visa •••• 4242' },
      { id: 'tx2', at: ago(12), clientId: 'client_3', kind: 'topup', usd: 50, note: 'شحن رصيد — Mastercard •••• 1188' },
      { id: 'tx3', at: ago(5), clientId: 'client_6', kind: 'gift', usd: 10, note: 'رصيد مجاني: تعويض عن انقطاع' },
    ],
    balanceSettings: SEED_BALANCE_SETTINGS,
    twilio: SEED_TWILIO,
    audit: [
      { id: 'au1', at: ago(9), actor: 'مدير النظام', action: 'prices_synced', target: 'أسعار Twilio', details: 'تحديث 24 سعرًا من Twilio، ولم تتغيّر نسب المكسب' },
      { id: 'au2', at: ago(14), actor: 'مدير النظام', action: 'pricing_updated', target: 'نسب المكسب', details: 'مكسب الإمارات للإيجار 30% → 40%' },
      { id: 'au3', at: ago(1), actor: 'النظام', action: 'suspended', clientId: 'client_14', target: '+971561239876', details: 'رصيد الاتصالات غير كافٍ لتجديد الإيجار' },
    ],

    savePricing: (next) => {
      const badPct = (v: number | null): boolean => v !== null && (!Number.isFinite(v) || v < 0 || v > 1000);
      const badCost = (v: number): boolean => !Number.isFinite(v) || v < 0;
      const invalid =
        Object.values(next.margins).some(badPct) ||
        badCost(next.recording.twilioPerMinUsd) ||
        next.countries.some((c) => badPct(c.rentMarginPct) || badCost(c.inboundTwilioPerMinUsd) || c.offers.some((o) => badCost(o.twilioMonthlyUsd))) ||
        next.destinations.some((d) => badPct(d.callMarginPct) || badPct(d.smsMarginPct) || badCost(d.twilioCallPerMinUsd) || badCost(d.twilioSmsUsd));
      if (invalid) return '';
      const old = get().pricing;
      const parts: string[] = [];
      (Object.keys(next.margins) as (keyof PricingConfig['margins'])[]).forEach((k) => {
        if (old.margins[k] !== next.margins[k]) parts.push(`المكسب الافتراضي (${{ rent: 'الإيجار', call: 'المكالمات', sms: 'الرسائل', recording: 'التسجيل' }[k]}): ${old.margins[k]}% → ${next.margins[k]}%`);
      });
      if (old.recording.twilioPerMinUsd !== next.recording.twilioPerMinUsd) parts.push(`تكلفة التسجيل ${old.recording.twilioPerMinUsd} → ${next.recording.twilioPerMinUsd}`);
      if (old.recording.retentionDays !== next.recording.retentionDays) parts.push(`مدة حفظ التسجيل ${old.recording.retentionDays} → ${next.recording.retentionDays} يومًا`);
      next.countries.forEach((c) => {
        const o = old.countries.find((x) => x.code === c.code);
        if (!o) return;
        if (o.enabled !== c.enabled) parts.push(`${c.nameAr}: ${c.enabled ? 'تفعيل' : 'إيقاف'} للعملاء`);
        if (o.rentMarginPct !== c.rentMarginPct) parts.push(`${c.nameAr}: مكسب الإيجار ${o.rentMarginPct ?? 'الافتراضي'} → ${c.rentMarginPct ?? 'الافتراضي'}`);
        if (o.inboundTwilioPerMinUsd !== c.inboundTwilioPerMinUsd) parts.push(`${c.nameAr}: تكلفة الدقيقة الواردة ${o.inboundTwilioPerMinUsd} → ${c.inboundTwilioPerMinUsd}`);
        c.offers.forEach((f) => {
          const of = o.offers.find((x) => x.type === f.type);
          if (!of) return;
          if (of.twilioMonthlyUsd !== f.twilioMonthlyUsd) parts.push(`${c.nameAr} ${TYPE_LABEL[f.type]}: تكلفة Twilio ${of.twilioMonthlyUsd} → ${f.twilioMonthlyUsd}`);
          if (of.enabled !== f.enabled) parts.push(`${c.nameAr} ${TYPE_LABEL[f.type]}: ${f.enabled ? 'تفعيل' : 'إيقاف'}`);
        });
      });
      next.destinations.forEach((d) => {
        const o = old.destinations.find((x) => x.code === d.code);
        if (!o) return;
        if (o.twilioCallPerMinUsd !== d.twilioCallPerMinUsd) parts.push(`وجهة ${d.nameAr}: تكلفة الدقيقة ${o.twilioCallPerMinUsd} → ${d.twilioCallPerMinUsd}`);
        if (o.twilioSmsUsd !== d.twilioSmsUsd) parts.push(`وجهة ${d.nameAr}: تكلفة الرسالة ${o.twilioSmsUsd} → ${d.twilioSmsUsd}`);
        if (o.callMarginPct !== d.callMarginPct) parts.push(`وجهة ${d.nameAr}: مكسب المكالمات ${o.callMarginPct ?? 'الافتراضي'} → ${d.callMarginPct ?? 'الافتراضي'}`);
        if (o.smsMarginPct !== d.smsMarginPct) parts.push(`وجهة ${d.nameAr}: مكسب الرسائل ${o.smsMarginPct ?? 'الافتراضي'} → ${d.smsMarginPct ?? 'الافتراضي'}`);
      });
      set({ pricing: next });
      const details = parts.length ? parts.slice(0, 12).join(' · ') + (parts.length > 12 ? ` · و${parts.length - 12} تعديلات أخرى` : '') : 'حفظ بدون تغيير';
      addAudit({ action: 'pricing_updated', target: 'الأسعار والمكسب', details: `${details} (يسري على كل دفع جديد لـ Twilio)` }, 'numbers_pricing_updated');
      return details;
    },

    syncTwilioPrices: () => {
      // simulated pull from Twilio's pricing API: costs move slightly, margins are never touched
      const cfg = get().pricing;
      const r = rng(hash(String(Math.floor(Date.now() / DAY))));
      const nudge = (v: number): number => Math.round(v * (1 + (r() - 0.5) * 0.06) * 10000) / 10000;
      let changed = 0;
      const next: PricingConfig = {
        ...cfg,
        countries: cfg.countries.map((c) => ({
          ...c,
          inboundTwilioPerMinUsd: c.inboundTwilioPerMinUsd ? (changed += 1, nudge(c.inboundTwilioPerMinUsd)) : 0,
          offers: c.offers.map((o) => ((changed += 1), { ...o, twilioMonthlyUsd: Math.round(nudge(o.twilioMonthlyUsd) * 100) / 100 })),
        })),
        destinations: cfg.destinations.map((d) => ((changed += 2), { ...d, twilioCallPerMinUsd: nudge(d.twilioCallPerMinUsd), twilioSmsUsd: nudge(d.twilioSmsUsd) })),
      };
      set((s) => ({ pricing: next, twilio: { ...s.twilio, lastPricingSync: new Date().toISOString() } }));
      addAudit({ action: 'prices_synced', target: 'أسعار Twilio', details: `تحديث ${changed} سعرًا من Twilio (واجهة الأسعار)، ولم تتغيّر نسب المكسب` }, 'numbers_pricing_updated');
      return changed;
    },

    updateTwilio: (sid, token) => {
      set((s) => ({ twilio: { ...s.twilio, sidLast4: sid.trim() ? sid.trim().slice(-4) : s.twilio.sidLast4, tokenLast4: token.trim() ? token.trim().slice(-4) : s.twilio.tokenLast4, connected: true, lastTest: null } }));
      addAudit({ action: 'twilio_updated', target: 'حساب Twilio', details: `تحديث ${[sid.trim() && 'Account SID', token.trim() && 'Auth Token'].filter(Boolean).join(' و ')} (بدون القيم)` }, 'numbers_twilio_updated');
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
      addAudit({ action: 'docs_synced', target: 'مستندات الأرقام', details: `Twilio اعتمدت مستندات ${pending.length} رقم، وهي بانتظار دفع العملاء للشهر الأول` });
      return pending.length;
    },
    suspend: (numberId, reason) => {
      if (get().numbers.find((x) => x.id === numberId)?.status !== 'active') return;
      const n = patchNumber(numberId, (x) => ({ ...x, status: 'suspended', hold: { reason, at: new Date().toISOString(), by: actor() } }));
      if (n) addAudit({ action: 'suspended', clientId: n.clientId, target: n.e164, details: `تعليق رقم ${clientName(n.clientId)} · السبب: ${reason}` }, 'numbers_control');
    },
    reactivate: (numberId) => {
      if (get().numbers.find((x) => x.id === numberId)?.status !== 'suspended') return;
      const n = patchNumber(numberId, (x) => {
        const { hold: _h, ...rest } = x;
        void _h;
        return { ...rest, status: 'active' as const };
      });
      if (n) addAudit({ action: 'reactivated', clientId: n.clientId, target: n.e164, details: `إعادة تفعيل رقم ${clientName(n.clientId)}` }, 'numbers_control');
    },
    release: (numberId, reason) => {
      const cur = get().numbers.find((x) => x.id === numberId);
      if (!cur || cur.status === 'released') return;
      const n = patchNumber(numberId, (x) => ({ ...x, status: 'released', renewsAt: null }));
      if (n) addAudit({ action: 'released', clientId: n.clientId, target: n.e164, details: `إلغاء رقم ${clientName(n.clientId)} · السبب: ${reason}` }, 'numbers_control');
    },
    giftCredit: (clientId, usd, reason) => {
      if (!Number.isFinite(usd) || usd <= 0 || usd > 500) return;
      set((s) => ({
        balances: { ...s.balances, [clientId]: Math.round(((s.balances[clientId] ?? 0) + usd) * 100) / 100 },
        balanceTx: [{ id: nid('tx'), at: new Date().toISOString(), clientId, kind: 'gift', usd, note: `رصيد مجاني: ${reason}` }, ...s.balanceTx],
      }));
      addAudit({ action: 'gift_credit', clientId, target: clientName(clientId), details: `إضافة $${usd} رصيد اتصالات مجاني · السبب: ${reason}` }, 'numbers_control');
    },
    saveBalanceSettings: (next) => {
      set({ balanceSettings: next });
      addAudit({ action: 'balance_settings', target: 'رصيد الاتصالات', details: `الشحن من $${next.minUsd} إلى $${next.maxUsd} · الباقات ${next.packs.map((p) => `$${p}`).join('، ')} · تنبيه عند أقل من $${next.lowAlertUsd}` });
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
  }).reduce((a, c) => ({ revenue: a.revenue + c.clientUsd, cost: a.cost + c.twilioUsd }), { revenue: 0, cost: 0 });
}

export function validMarginInput(v: string): boolean {
  if (v.trim() === '') return true; // empty = use the default
  const n = Number(v);
  return Number.isFinite(n) && n >= 0 && n <= 1000;
}
