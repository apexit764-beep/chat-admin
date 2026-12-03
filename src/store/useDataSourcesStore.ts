import { create } from 'zustand';
import { useAuthStore } from '@/store/useAuthStore';
import { useAdminStore } from '@/store/useAdminStore';
import type { ActivityAction } from '@/store/adminMockData';

/* ------------------------------------------------------------------ *
 * «مصادر البيانات» — the admin side of the client data-sources module (D38).
 * Mock data only: nothing here talks to a real platform. Credentials are
 * never stored in full: only the last four characters are kept as a hint.
 * ------------------------------------------------------------------ */

export type PlatformId = 'salla' | 'zid' | 'shopify' | 'woocommerce' | 'odoo' | 'gsheets';
export type SourceId = PlatformId | 'private_api';
export type DataTypeKey = 'orders' | 'customers' | 'products';
export type Method = 'pull' | 'sync' | 'webhook';
export type ConnStatus = 'connected' | 'error' | 'paused' | 'disconnected';
export type FieldSupport = 'supported' | 'unsupported' | 'unknown';
export type SearchOrigin = 'module' | 'conversation' | 'assistant';
export type KillLevel = 'connection' | 'client' | 'platform';

export const DATA_TYPE_LABEL: Record<DataTypeKey, string> = { orders: 'الطلبات', customers: 'العملاء', products: 'المنتجات' };
export const METHOD_LABEL: Record<Method, string> = { pull: 'Pull', sync: 'Sync', webhook: 'Webhook' };
export const STATUS_LABEL: Record<ConnStatus, string> = { connected: 'متصل', error: 'خطأ', paused: 'موقوف', disconnected: 'مفصول' };
export const ORIGIN_LABEL: Record<SearchOrigin, string> = { module: 'الوحدة', conversation: 'المحادثة', assistant: 'المساعد' };
export const SUPPORT_LABEL: Record<FieldSupport, string> = { supported: 'مدعوم', unsupported: 'غير مدعوم', unknown: 'غير معروف' };

export const PERMS = {
  view: 'integrations.admin.view',
  platforms: 'integrations.admin.platforms',
  control: 'integrations.admin.control',
  security: 'integrations.admin.security',
} as const;

/** the demo admin holds every permission; real checks come from the roles in «الموظفين والصلاحيات» */
export function useCan(): (perm: (typeof PERMS)[keyof typeof PERMS]) => boolean {
  const role = useAuthStore((s) => s.user?.role);
  return () => role === 'admin';
}

export interface PlatformDataType {
  key: DataTypeKey;
  /** the fields the assistant and the module may search by */
  searchFields: string[];
}

export interface SourcePlatform {
  id: PlatformId;
  name: string;
  enabled: boolean;
  /** only the last 4 characters are ever kept */
  clientIdLast4: string;
  secretLast4: string;
  callbackUrl: string;
  dataTypes: PlatformDataType[];
  oauthUpdatedAt: string;
}

export interface FieldCap {
  name: string;
  support: FieldSupport;
}
export interface ConnDataType {
  key: DataTypeKey;
  fields: FieldCap[];
}
export interface SyncRun {
  id: string;
  at: string;
  durationSec: number;
  records: number;
  ok: boolean;
  error?: string;
}
export interface SearchRun {
  id: string;
  at: string;
  origin: SearchOrigin;
  field: string;
  results: number;
  ms: number;
}
export interface AdminHold {
  reason: string;
  at: string;
  by: string;
  level: KillLevel;
}

export interface Connection {
  id: string;
  clientId: string;
  source: SourceId;
  method: Method;
  status: ConnStatus;
  lastSync: string | null;
  records: number;
  searchesMonth: number;
  /** how this month's searches split by where they came from */
  searchesByOrigin: Record<SearchOrigin, number>;
  assistantEnabled: boolean;
  /** a masked hint only, e.g. ••••a1b2: the credential itself is never shown */
  credentialHint: string;
  /** set when the admin stopped it: the client sees «موقوف من الإدارة» and cannot re-enable */
  hold?: AdminHold;
  lastError?: string;
  dataTypes: ConnDataType[];
  syncLog: SyncRun[];
  searches: SearchRun[];
  createdAt: string;
}

export interface SecuritySettings {
  /** domains or IPs that are blocked on top of the always-blocked internal ranges */
  blocked: string[];
  maxResponseKb: number;
  timeoutSec: number;
}

export type AuditAction =
  | 'connect'
  | 'disconnect'
  | 'delete'
  | 'kill'
  | 'reenable'
  | 'credentials_changed'
  | 'platform_toggled'
  | 'platform_updated'
  | 'private_api_toggled'
  | 'security_updated'
  | 'manual_sync';

export const AUDIT_LABEL: Record<AuditAction, string> = {
  connect: 'ربط مصدر',
  disconnect: 'فصل مصدر',
  delete: 'حذف ربط',
  kill: 'إيقاف طارئ',
  reenable: 'إعادة تفعيل',
  credentials_changed: 'تغيير بيانات دخول',
  platform_toggled: 'تفعيل/إيقاف منصة',
  platform_updated: 'تعديل إعدادات منصة',
  private_api_toggled: 'تفعيل/إيقاف API خاص',
  security_updated: 'تعديل الأمان',
  manual_sync: 'مزامنة يدوية',
};

export interface AuditEntry {
  id: string;
  at: string;
  actor: string;
  actorType: 'admin' | 'client' | 'system';
  action: AuditAction;
  clientId?: string;
  target: string;
  details: string;
}

export const PLATFORM_NAME: Record<SourceId, string> = {
  salla: 'سلة',
  zid: 'زد',
  shopify: 'Shopify',
  woocommerce: 'WooCommerce',
  odoo: 'Odoo',
  gsheets: 'Google Sheets',
  private_api: 'API خاص',
};

/** internal and private ranges are always refused, whatever the admin lists (basic SSRF protection) */
export const ALWAYS_BLOCKED = [
  'localhost',
  '127.0.0.0/8',
  '10.0.0.0/8',
  '172.16.0.0/12',
  '192.168.0.0/16',
  '169.254.0.0/16 (بما فيها 169.254.169.254)',
  '0.0.0.0/8',
  '::1',
  'fc00::/7',
  'fe80::/10',
];

/* ------------------------------ seeds ------------------------------ */

const DAY = 86400000;
const ago = (ms: number): string => new Date(Date.now() - ms).toISOString();
const HOUR = 3600000;
const MIN = 60000;

function mulberry(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const hash = (s: string): number => {
  let h = 2166136261;
  for (let i = 0; i < s.length; i += 1) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
};

const DEFAULT_TYPES: Record<PlatformId, PlatformDataType[]> = {
  salla: [
    { key: 'orders', searchFields: ['order_number', 'customer_name', 'mobile', 'status'] },
    { key: 'customers', searchFields: ['name', 'mobile', 'email'] },
    { key: 'products', searchFields: ['name', 'sku', 'category'] },
  ],
  zid: [
    { key: 'orders', searchFields: ['code', 'customer_name', 'customer_mobile', 'order_status'] },
    { key: 'customers', searchFields: ['name', 'mobile', 'email'] },
    { key: 'products', searchFields: ['name', 'sku'] },
  ],
  shopify: [
    { key: 'orders', searchFields: ['name', 'email', 'phone', 'financial_status'] },
    { key: 'customers', searchFields: ['email', 'phone', 'first_name', 'last_name'] },
    { key: 'products', searchFields: ['title', 'sku', 'vendor'] },
  ],
  woocommerce: [
    { key: 'orders', searchFields: ['number', 'billing_phone', 'billing_email', 'status'] },
    { key: 'customers', searchFields: ['email', 'username', 'billing_phone'] },
    { key: 'products', searchFields: ['name', 'sku'] },
  ],
  odoo: [
    { key: 'orders', searchFields: ['name', 'partner_id', 'state'] },
    { key: 'customers', searchFields: ['name', 'phone', 'email'] },
    { key: 'products', searchFields: ['name', 'default_code'] },
  ],
  gsheets: [
    { key: 'orders', searchFields: ['order_id', 'phone'] },
    { key: 'customers', searchFields: ['name', 'phone', 'email'] },
    { key: 'products', searchFields: ['name', 'sku'] },
  ],
};

const platformSeed = (id: PlatformId, enabled: boolean, idLast: string, secretLast: string): SourcePlatform => ({
  id,
  name: PLATFORM_NAME[id],
  enabled,
  clientIdLast4: idLast,
  secretLast4: secretLast,
  callbackUrl: `https://api.qhub.chat/integrations/${id}/callback`,
  dataTypes: DEFAULT_TYPES[id].map((d) => ({ ...d, searchFields: [...d.searchFields] })),
  oauthUpdatedAt: ago(30 * DAY),
});

const SEED_PLATFORMS: SourcePlatform[] = [
  platformSeed('salla', true, 'a91f', '7c2d'),
  platformSeed('zid', true, '4be0', 'd18a'),
  platformSeed('shopify', true, '0c77', '93fe'),
  platformSeed('woocommerce', true, '—', '—'),
  platformSeed('odoo', false, '5d21', 'b6c0'),
  platformSeed('gsheets', true, '8a3e', '2f45'),
];

const ERRORS = ['انتهت صلاحية رمز الوصول (401)', 'تجاوز حد الطلبات لدى المنصة (429)', 'انتهت مهلة الاتصال', 'المنصة رجّعت رد أكبر من الحد المسموح'];

function buildCapabilities(source: SourceId, seed: number, privateTypes?: DataTypeKey[]): ConnDataType[] {
  const r = mulberry(seed);
  if (source === 'private_api') {
    const types = privateTypes ?? ['customers', 'orders'];
    return types.map((key) => ({
      key,
      fields: [
        { name: 'id', support: 'supported' as FieldSupport },
        { name: key === 'orders' ? 'order_ref' : 'phone', support: 'supported' as FieldSupport },
        { name: 'status', support: (r() > 0.6 ? 'unknown' : 'supported') as FieldSupport },
      ],
    }));
  }
  return DEFAULT_TYPES[source].map((d) => ({
    key: d.key,
    fields: d.searchFields.map((name) => {
      const x = r();
      const support: FieldSupport = x > 0.9 ? 'unsupported' : x > 0.8 ? 'unknown' : 'supported';
      return { name, support };
    }),
  }));
}

function buildSyncLog(id: string, method: Method, records: number, failing: boolean): SyncRun[] {
  if (method === 'webhook') return [];
  const r = mulberry(hash(id));
  const stepMin = method === 'sync' ? 60 : 24 * 60;
  return Array.from({ length: 12 }, (_, i) => {
    const bad = failing ? i < 3 : r() > 0.93;
    return {
      id: `${id}_s${i}`,
      at: ago(i * stepMin * MIN + Math.floor(r() * 5 * MIN)),
      durationSec: Math.round(4 + r() * 40),
      records: bad ? 0 : Math.round(records * (0.97 + r() * 0.03)),
      ok: !bad,
      error: bad ? ERRORS[Math.floor(r() * ERRORS.length)] : undefined,
    };
  });
}

function buildSearches(id: string, fields: string[], assistantOn: boolean): SearchRun[] {
  const r = mulberry(hash(`${id}:q`));
  return Array.from({ length: 50 }, (_, i) => {
    const x = r();
    const origin: SearchOrigin = assistantOn && x > 0.45 ? 'assistant' : x > 0.2 ? 'conversation' : 'module';
    return {
      id: `${id}_q${i}`,
      at: ago(i * (7 + Math.floor(r() * 25)) * MIN),
      origin,
      field: fields[Math.floor(r() * fields.length)] ?? 'id',
      results: Math.floor(r() * 6),
      ms: Math.round(120 + r() * 900),
    };
  });
}

interface SeedConn {
  clientId: string;
  source: SourceId;
  method: Method;
  status: ConnStatus;
  records: number;
  searchesMonth: number;
  assistantEnabled: boolean;
  lastSyncMin: number | null;
  hint: string;
  hold?: { reason: string; level: KillLevel; daysAgo: number };
}

const SEED_CONNS: SeedConn[] = [
  { clientId: 'client_2', source: 'salla', method: 'sync', status: 'connected', records: 4820, searchesMonth: 1640, assistantEnabled: true, lastSyncMin: 38, hint: '••••7c2d' },
  { clientId: 'client_2', source: 'gsheets', method: 'pull', status: 'connected', records: 960, searchesMonth: 310, assistantEnabled: false, lastSyncMin: 60 * 20, hint: '••••2f45' },
  { clientId: 'client_3', source: 'shopify', method: 'webhook', status: 'connected', records: 18240, searchesMonth: 5230, assistantEnabled: true, lastSyncMin: 12, hint: '••••93fe' },
  { clientId: 'client_3', source: 'private_api', method: 'pull', status: 'error', records: 2100, searchesMonth: 740, assistantEnabled: true, lastSyncMin: 60 * 9, hint: '••••ab91' },
  { clientId: 'client_4', source: 'zid', method: 'sync', status: 'connected', records: 3360, searchesMonth: 980, assistantEnabled: true, lastSyncMin: 51, hint: '••••d18a' },
  { clientId: 'client_5', source: 'woocommerce', method: 'pull', status: 'error', records: 1240, searchesMonth: 220, assistantEnabled: false, lastSyncMin: 60 * 30, hint: '••••5e07' },
  { clientId: 'client_6', source: 'salla', method: 'webhook', status: 'connected', records: 7710, searchesMonth: 2410, assistantEnabled: true, lastSyncMin: 3, hint: '••••7c2d' },
  { clientId: 'client_7', source: 'odoo', method: 'sync', status: 'paused', records: 5620, searchesMonth: 0, assistantEnabled: false, lastSyncMin: 60 * 24 * 6, hint: '••••b6c0' },
  { clientId: 'client_9', source: 'gsheets', method: 'pull', status: 'connected', records: 410, searchesMonth: 95, assistantEnabled: true, lastSyncMin: 60 * 5, hint: '••••2f45' },
  { clientId: 'client_10', source: 'shopify', method: 'sync', status: 'disconnected', records: 0, searchesMonth: 0, assistantEnabled: false, lastSyncMin: null, hint: '••••93fe' },
  { clientId: 'client_11', source: 'zid', method: 'pull', status: 'connected', records: 2080, searchesMonth: 505, assistantEnabled: true, lastSyncMin: 60 * 11, hint: '••••d18a' },
  { clientId: 'client_12', source: 'salla', method: 'sync', status: 'paused', records: 3140, searchesMonth: 60, assistantEnabled: true, lastSyncMin: 60 * 24 * 2, hint: '••••7c2d', hold: { reason: 'اشتباه في نشاط غير معتاد على الربط، قيد المراجعة', level: 'connection', daysAgo: 2 } },
  { clientId: 'client_13', source: 'private_api', method: 'webhook', status: 'connected', records: 680, searchesMonth: 190, assistantEnabled: false, lastSyncMin: 8, hint: '••••c4d2' },
  { clientId: 'client_14', source: 'woocommerce', method: 'sync', status: 'connected', records: 5230, searchesMonth: 1330, assistantEnabled: true, lastSyncMin: 25, hint: '••••9a10' },
];

function buildConnections(): Connection[] {
  const ids = new Set(useAdminStore.getState().clients.map((c) => c.id));
  return SEED_CONNS.filter((s) => ids.has(s.clientId)).map((s, i) => {
    const id = `dsc_${i + 1}`;
    const caps = buildCapabilities(s.source, hash(id));
    const allFields = caps.flatMap((c) => c.fields.map((f) => f.name));
    const r = mulberry(hash(`${id}:o`));
    const assistant = s.assistantEnabled ? Math.round(s.searchesMonth * (0.35 + r() * 0.3)) : 0;
    const module_ = Math.round((s.searchesMonth - assistant) * 0.25);
    const status = s.status;
    return {
      id,
      clientId: s.clientId,
      source: s.source,
      method: s.method,
      status,
      lastSync: s.lastSyncMin === null ? null : ago(s.lastSyncMin * MIN),
      records: s.records,
      searchesMonth: s.searchesMonth,
      searchesByOrigin: { assistant, module: module_, conversation: s.searchesMonth - assistant - module_ },
      assistantEnabled: s.assistantEnabled,
      credentialHint: s.hint,
      hold: s.hold ? { reason: s.hold.reason, level: s.hold.level, at: ago(s.hold.daysAgo * DAY), by: 'مدير النظام' } : undefined,
      lastError: status === 'error' ? ERRORS[i % ERRORS.length] : undefined,
      dataTypes: caps,
      syncLog: buildSyncLog(id, s.method, s.records, status === 'error'),
      searches: buildSearches(id, allFields, s.assistantEnabled),
      createdAt: ago((20 + i * 9) * DAY),
    };
  });
}

const SEED_AUDIT: AuditEntry[] = [
  { id: 'au1', at: ago(2 * DAY), actor: 'مدير النظام', actorType: 'admin', action: 'kill', clientId: 'client_12', target: 'سلة', details: 'إيقاف ربط واحد · اشتباه في نشاط غير معتاد على الربط، قيد المراجعة' },
  { id: 'au2', at: ago(3 * DAY), actor: 'متجر نبض الخليج', actorType: 'client', action: 'credentials_changed', clientId: 'client_13', target: 'API خاص', details: 'تحديث مفتاح الدخول (••••c4d2)' },
  { id: 'au3', at: ago(4 * DAY), actor: 'مطعم البيت العماني', actorType: 'client', action: 'connect', clientId: 'client_2', target: 'Google Sheets', details: 'ربط بطريقة Pull' },
  { id: 'au4', at: ago(6 * DAY), actor: 'مدير النظام', actorType: 'admin', action: 'platform_toggled', target: 'Odoo', details: 'إيقاف المنصة للعملاء' },
  { id: 'au5', at: ago(8 * DAY), actor: 'شركة الأندلس للتجارة', actorType: 'client', action: 'disconnect', clientId: 'client_10', target: 'Shopify', details: 'فصل الربط من قبل العميل' },
  { id: 'au6', at: ago(11 * DAY), actor: 'أكاديمية النخبة', actorType: 'client', action: 'delete', clientId: 'client_9', target: 'ربط قديم (سلة)', details: 'حذف الربط وبياناته المزامنة' },
  { id: 'au7', at: ago(14 * DAY), actor: 'مدير النظام', actorType: 'admin', action: 'security_updated', target: 'الأمان', details: 'مهلة الطلب 20 → 15 ثانية' },
];

const SEED_SECURITY: SecuritySettings = {
  blocked: ['metadata.google.internal', '*.internal.example', '203.0.113.0/24'],
  maxResponseKb: 5120,
  timeoutSec: 15,
};

/* ------------------------------ store ------------------------------ */

let seq = 100;
const nid = (p: string): string => `${p}_${++seq}`;

export interface KillInput {
  level: KillLevel;
  /** connection id, client id, or platform/source id, by level */
  targetId: string;
  reason: string;
}

export interface TestResult {
  ok: boolean;
  ms: number;
  message: string;
}

interface State {
  platforms: SourcePlatform[];
  privateApiEnabled: boolean;
  connections: Connection[];
  security: SecuritySettings;
  audit: AuditEntry[];

  togglePlatform: (id: PlatformId, enabled: boolean) => void;
  updateOAuth: (id: PlatformId, clientId: string, secret: string) => void;
  updateDataTypes: (id: PlatformId, dataTypes: PlatformDataType[]) => void;
  setPrivateApi: (enabled: boolean) => void;
  testPlatform: (id: PlatformId) => Promise<TestResult>;
  kill: (input: KillInput) => number;
  reenable: (level: KillLevel, targetId: string) => number;
  syncNow: (connId: string) => void;
  updateSecurity: (next: SecuritySettings) => void;
}

const last4 = (v: string): string => v.trim().slice(-4);

export const useDataSourcesStore = create<State>((set, get) => {
  const actor = (): string => useAuthStore.getState().user?.name ?? 'مسؤول النظام';

  const addAudit = (e: Omit<AuditEntry, 'id' | 'at' | 'actor' | 'actorType'>, mirror?: ActivityAction): void => {
    const by = actor();
    set((s) => ({ audit: [{ ...e, id: nid('au'), at: new Date().toISOString(), actor: by, actorType: 'admin' as const }, ...s.audit] }));
    if (mirror) {
      const user = useAuthStore.getState().user;
      useAdminStore.setState((s) => ({
        activityLog: [
          {
            id: nid('act_ds'),
            action: mirror,
            actor: by,
            actorEmail: user?.email ?? '',
            actorRole: 'admin' as const,
            target: e.target,
            details: e.details,
            timestamp: new Date().toISOString(),
          },
          ...s.activityLog,
        ],
      }));
    }
  };

  const matches = (c: Connection, level: KillLevel, targetId: string): boolean =>
    level === 'connection' ? c.id === targetId : level === 'client' ? c.clientId === targetId : c.source === targetId;

  const targetLabel = (level: KillLevel, targetId: string): string => {
    if (level === 'platform') return PLATFORM_NAME[targetId as SourceId] ?? targetId;
    if (level === 'client') return useAdminStore.getState().clients.find((c) => c.id === targetId)?.companyName ?? targetId;
    const c = get().connections.find((x) => x.id === targetId);
    return c ? `${PLATFORM_NAME[c.source]} · ${useAdminStore.getState().clients.find((x) => x.id === c.clientId)?.companyName ?? ''}` : targetId;
  };

  return {
    platforms: SEED_PLATFORMS,
    privateApiEnabled: true,
    connections: buildConnections(),
    security: SEED_SECURITY,
    audit: SEED_AUDIT,

    togglePlatform: (id, enabled) => {
      set((s) => ({ platforms: s.platforms.map((p) => (p.id === id ? { ...p, enabled } : p)) }));
      addAudit(
        { action: 'platform_toggled', target: PLATFORM_NAME[id], details: enabled ? 'تفعيل المنصة للعملاء' : 'إيقاف المنصة للعملاء، وتقف الربطات الحالية' },
        'datasource_platform_updated',
      );
    },

    updateOAuth: (id, clientId, secret) => {
      set((s) => ({
        platforms: s.platforms.map((p) =>
          p.id === id
            ? { ...p, clientIdLast4: clientId.trim() ? last4(clientId) : p.clientIdLast4, secretLast4: secret.trim() ? last4(secret) : p.secretLast4, oauthUpdatedAt: new Date().toISOString() }
            : p,
        ),
      }));
      addAudit(
        { action: 'credentials_changed', target: PLATFORM_NAME[id], details: `تحديث بيانات تطبيق OAuth (${[clientId.trim() && 'Client ID', secret.trim() && 'Client Secret'].filter(Boolean).join(' و ')})` },
        'datasource_platform_updated',
      );
    },

    updateDataTypes: (id, dataTypes) => {
      set((s) => ({ platforms: s.platforms.map((p) => (p.id === id ? { ...p, dataTypes } : p)) }));
      addAudit(
        { action: 'platform_updated', target: PLATFORM_NAME[id], details: `تعديل أنواع البيانات وحقول البحث (${dataTypes.map((d) => DATA_TYPE_LABEL[d.key]).join('، ') || 'بدون أنواع'})` },
        'datasource_platform_updated',
      );
    },

    setPrivateApi: (enabled) => {
      set({ privateApiEnabled: enabled });
      addAudit(
        { action: 'private_api_toggled', target: 'API خاص', details: enabled ? 'تفعيل API خاص للعملاء' : 'إيقاف API خاص للعملاء، وتقف الربطات الحالية' },
        'datasource_platform_updated',
      );
    },

    testPlatform: (id) =>
      new Promise((resolve) => {
        const p = get().platforms.find((x) => x.id === id);
        const ms = 180 + (hash(id) % 400);
        window.setTimeout(() => {
          if (!p) return resolve({ ok: false, ms, message: 'المنصة غير موجودة' });
          if (id !== 'woocommerce' && (p.clientIdLast4 === '—' || p.secretLast4 === '—')) return resolve({ ok: false, ms, message: 'بيانات OAuth غير مكتملة' });
          if (id === 'woocommerce') return resolve({ ok: true, ms, message: 'المنصة تعمل بمفاتيح العميل نفسه، ولا تحتاج تطبيق OAuth مركزيًا' });
          if (!p.enabled) return resolve({ ok: true, ms, message: 'الاتصال سليم، لكن المنصة موقوفة للعملاء' });
          resolve({ ok: true, ms, message: 'الاتصال سليم' });
        }, 600);
      }),

    kill: ({ level, targetId, reason }) => {
      const at = new Date().toISOString();
      const by = actor();
      let count = 0;
      set((s) => ({
        connections: s.connections.map((c) => {
          if (!matches(c, level, targetId) || c.hold) return c;
          count += 1;
          return { ...c, status: 'paused' as const, hold: { reason, at, by, level } };
        }),
      }));
      const clientOf = level === 'client' ? targetId : level === 'connection' ? get().connections.find((c) => c.id === targetId)?.clientId : undefined;
      addAudit(
        {
          action: 'kill',
          clientId: clientOf,
          target: targetLabel(level, targetId),
          details: `${level === 'connection' ? 'إيقاف ربط واحد' : level === 'client' ? 'إيقاف كل ربطات العميل' : 'إيقاف كل ربطات المنصة'} (${count}) · السبب: ${reason}`,
        },
        'datasource_killed',
      );
      return count;
    },

    reenable: (level, targetId) => {
      let count = 0;
      set((s) => ({
        connections: s.connections.map((c) => {
          if (!matches(c, level, targetId) || !c.hold) return c;
          count += 1;
          const { hold: _h, ...rest } = c;
          void _h;
          return { ...rest, status: c.lastError ? ('error' as const) : ('connected' as const) };
        }),
      }));
      const clientOf = level === 'client' ? targetId : level === 'connection' ? get().connections.find((c) => c.id === targetId)?.clientId : undefined;
      addAudit(
        {
          action: 'reenable',
          clientId: clientOf,
          target: targetLabel(level, targetId),
          details: `إعادة تفعيل ${level === 'connection' ? 'ربط واحد' : level === 'client' ? 'ربطات العميل' : 'ربطات المنصة'} (${count})`,
        },
        'datasource_killed',
      );
      return count;
    },

    syncNow: (connId) => {
      const c = get().connections.find((x) => x.id === connId);
      if (!c) return;
      const now = new Date().toISOString();
      const run: SyncRun = { id: nid('sync'), at: now, durationSec: 6 + (hash(connId) % 20), records: c.records, ok: true };
      set((s) => ({
        connections: s.connections.map((x) => (x.id === connId ? { ...x, lastSync: now, syncLog: [run, ...x.syncLog].slice(0, 30), status: x.status === 'error' ? 'connected' : x.status, lastError: undefined } : x)),
      }));
      addAudit({ action: 'manual_sync', clientId: c.clientId, target: targetLabel('connection', connId), details: 'تشغيل مزامنة يدوية من الإدارة' });
    },

    updateSecurity: (next) => {
      const old = get().security;
      set({ security: next });
      const parts: string[] = [];
      if (old.maxResponseKb !== next.maxResponseKb) parts.push(`الحد الأقصى للرد ${old.maxResponseKb} → ${next.maxResponseKb} KB`);
      if (old.timeoutSec !== next.timeoutSec) parts.push(`مهلة الطلب ${old.timeoutSec} → ${next.timeoutSec} ثانية`);
      const added = next.blocked.filter((b) => !old.blocked.includes(b));
      const removed = old.blocked.filter((b) => !next.blocked.includes(b));
      if (added.length) parts.push(`إضافة للمحظور: ${added.join('، ')}`);
      if (removed.length) parts.push(`إزالة من المحظور: ${removed.join('، ')}`);
      addAudit({ action: 'security_updated', target: 'الأمان', details: parts.join(' · ') || 'حفظ بدون تغيير' }, 'datasource_security_updated');
    },
  };
});

/* ------------------------------ derived ------------------------------ */

/** what the status really is once the platform / private-API switches are taken into account */
export function effectiveStatus(c: Connection, platforms: SourcePlatform[], privateApiEnabled: boolean): ConnStatus {
  if (c.hold) return 'paused';
  const on = c.source === 'private_api' ? privateApiEnabled : platforms.find((p) => p.id === c.source)?.enabled ?? true;
  if (!on) return 'paused';
  return c.status;
}

export function pausedReason(c: Connection, platforms: SourcePlatform[], privateApiEnabled: boolean): string | null {
  if (c.hold) return c.hold.reason;
  const on = c.source === 'private_api' ? privateApiEnabled : platforms.find((p) => p.id === c.source)?.enabled ?? true;
  return on ? null : 'المنصة موقوفة من الإدارة';
}

export function dailySearches(c: Connection, days = 30): number[] {
  const r = mulberry(hash(`${c.id}:d`));
  const w = Array.from({ length: days }, (_, i) => 0.4 + r() + (i % 7 === 5 ? -0.25 : 0));
  const sum = w.reduce((a, b) => a + b, 0);
  return w.map((x) => Math.round((c.searchesMonth * x) / sum));
}

export function isValidHostEntry(v: string): boolean {
  const t = v.trim();
  if (!t || t.length > 120) return false;
  const ipv4 = /^(\d{1,3}\.){3}\d{1,3}(\/\d{1,2})?$/;
  if (ipv4.test(t)) return t.split('/')[0].split('.').every((n) => Number(n) <= 255) && (!t.includes('/') || Number(t.split('/')[1]) <= 32);
  if (/^[0-9a-fA-F:]+(\/\d{1,3})?$/.test(t) && t.includes(':')) return true;
  return /^(\*\.)?([a-z0-9]([a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}$/i.test(t);
}
