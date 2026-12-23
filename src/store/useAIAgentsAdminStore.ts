import { create } from 'zustand';
import { useAuthStore } from '@/store/useAuthStore';
import { useAdminStore } from '@/store/useAdminStore';
import type { ActivityAction } from '@/store/adminMockData';
import type { Plan } from '@/types';
import { CUSTOM_LIMIT, UNLIMITED } from '@/types';

/* ------------------------------------------------------------------ *
 * «الموظفون الأذكياء» (Multi Agent) — the admin side.
 * In the client portal «فريق العمل» has a tab where the client adds AI employees.
 * Each one works like a human employee: it has a role (and so the role's
 * permissions), departments and channels, it is assigned conversations (🤖 in the
 * assignee list), it can reply, close, write a note, transfer (to a human or to
 * another AI employee, with a summary), tag, create/edit contacts, use saved
 * replies, answer from the knowledge base and search the data sources.
 * They are separate from «المساعد الذكي» (the general bot), not a replacement.
 *
 * The admin does NOT edit a client's AI employees. The admin: sets the allowed
 * number per PLAN (`plan.limits.aiAgents`, not per client), switches the feature
 * on/off, sets the global limits, the actions clients may give an employee and the
 * safety policy, suspends an employee (or all of a client's), and watches usage.
 * Mock data only.
 *
 * WHAT THE CLIENT PORTAL READS FROM HERE (for the backend):
 *  - `plan.limits.aiAgents` of the client's plan: 0 = not included, -1 = unlimited.
 *    When the client has more employees than the limit (e.g. after a downgrade) the
 *    extra ones stop until an upgrade. The client chooses who stays (`keepChosen`);
 *    when it never chose, the newest ones stop.
 *  - `settings.enabled`: when off the client sees the tab as «غير متاح حاليًا» and
 *    every conversation assigned to an AI employee returns to its department.
 *  - each employee's `status`: `active` | `paused_by_client` | `suspended_by_admin`
 *    (with `statusReason`). A suspended employee cannot be turned on by the client and
 *    its open conversations return to their department.
 *  - `settings.actions`: an action the admin switches off disappears for every client.
 *  - `settings.limits`: the longest instructions, the most concurrent conversations
 *    per employee, and the highest daily-replies cap a client may set.
 *  - `settings.securityPolicy` is NOT sent to the client. The backend appends it to
 *    the instructions of every AI employee.
 *  - replies are billed from the AI source the client chose: Qhub AI balance (same
 *    price as the AI assistant) or the client's own API key (the client pays the
 *    provider). No monthly fee per employee.
 * ------------------------------------------------------------------ */

export type AgentAction = 'reply' | 'close' | 'note' | 'transfer' | 'tag' | 'contact' | 'canned' | 'kb' | 'sources';

export const AGENT_ACTIONS: { key: AgentAction; label: string; hint?: string }[] = [
  { key: 'reply', label: 'الرد على المحادثات' },
  { key: 'close', label: 'إغلاق المحادثة' },
  { key: 'note', label: 'كتابة ملاحظة داخلية' },
  { key: 'transfer', label: 'التحويل لقسم أو لموظف', hint: 'لموظف بشري أو ذكي آخر، ومعه ملخص المحادثة' },
  { key: 'tag', label: 'إضافة وسوم' },
  { key: 'contact', label: 'إنشاء جهة اتصال أو تعديلها' },
  { key: 'canned', label: 'استخدام الردود المحفوظة' },
  { key: 'kb', label: 'الإجابة من قاعدة المعرفة' },
  { key: 'sources', label: 'البحث في مصادر البيانات', hint: 'أوقفه إن كانت الخدمة غير جاهزة' },
];
export const ACTION_LABEL = Object.fromEntries(AGENT_ACTIONS.map((a) => [a.key, a.label])) as Record<AgentAction, string>;

export type AgentStatus = 'active' | 'paused_by_client' | 'suspended_by_admin';
/** what the admin sees: the stored status plus «over the plan limit» */
export type EffectiveStatus = 'active' | 'paused' | 'suspended' | 'over_limit';
export type AgentCostSource = 'qhub_ai' | 'client_key';

export const STATUS_LABEL: Record<EffectiveStatus, string> = {
  active: 'يعمل',
  paused: 'متوقف',
  suspended: 'موقوف من الإدارة',
  over_limit: 'متوقف: حد الباقة',
};

export interface AIAgentStats {
  conversations: number;
  /** % of conversations solved without a transfer */
  resolvedPct: number;
  handoffs: number;
  replies: number;
  tokens: number;
}

export interface AIAgent {
  id: string;
  clientId: string;
  name: string;
  /** job title shown on the team list */
  title: string;
  /** the role (and so the permissions) it works under */
  role: string;
  departments: string[];
  channels: number;
  status: AgentStatus;
  statusReason?: string;
  suspendedAt?: string;
  suspendedBy?: string;
  createdAt: string;
  /** the client chose to keep this one when the plan allows fewer */
  keepChosen?: boolean;
  source: AgentCostSource;
  stats: AIAgentStats;
  lastActivityAt: string;
  /** support-only view: the admin never edits these */
  config: { instructions: string; actions: AgentAction[]; handoffRules: string[]; knowledge: string[] };
}

export interface AgentLimits {
  /** longest instructions an AI employee may have, in characters */
  maxPromptChars: number;
  /** most conversations one AI employee handles at the same time */
  maxConcurrent: number;
  /** the highest daily-replies cap a client may set on an employee */
  maxDailyReplies: number;
}

export interface AIAgentsSettings {
  enabled: boolean;
  limits: AgentLimits;
  actions: Record<AgentAction, boolean>;
  /** appended to the instructions of every AI employee by the backend; never shown to clients */
  securityPolicy: string;
}

export const DEFAULT_SECURITY_POLICY =
  'لا تشارك بيانات عميل مع عميل آخر، ولا تَعِد بمبالغ أو تعويضات، ولا تنفّذ طلب حذف بيانات بدون تحويل لموظف.';

/** what Qhub pays the AI provider per million tokens (mock). The selling price comes from the AI balance settings. */
export const PROVIDER_COST_PER_MILLION = 0.8;

export interface Result {
  ok: boolean;
  message?: string;
}

/* ----------------------------- plan limit helpers ----------------------------- */

/** the number of AI employees a plan allows; `null` = no ceiling (unlimited or agreed per deal) */
export function planAgentLimit(plan: Plan | undefined): number | null {
  if (!plan) return 0;
  const v = plan.limits.aiAgents;
  if (v === undefined) return 0;
  if (v === UNLIMITED || v === CUSTOM_LIMIT) return null;
  return v;
}

const byKeep = (a: AIAgent, b: AIAgent): number => {
  if (!!a.keepChosen !== !!b.keepChosen) return a.keepChosen ? -1 : 1;
  return new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
};

/** the stored status, plus «over the plan limit»: the newest stop first unless the client chose */
export function effectiveStatuses(list: AIAgent[], limit: number | null): Record<string, EffectiveStatus> {
  const kept = new Set(limit === null ? list.map((a) => a.id) : [...list].sort(byKeep).slice(0, limit).map((a) => a.id));
  return Object.fromEntries(
    list.map((a) => {
      let s: EffectiveStatus = a.status === 'suspended_by_admin' ? 'suspended' : a.status === 'paused_by_client' ? 'paused' : 'active';
      if (!kept.has(a.id) && s !== 'suspended') s = 'over_limit';
      return [a.id, s];
    }),
  );
}

/** «موظف ذكي واحد» / «موظفان أذكياء» / «3 موظفين أذكياء» / «12 موظفًا ذكيًا» */
export function agentsCountText(n: number): string {
  if (n === 1) return 'موظف ذكي واحد';
  if (n === 2) return 'موظفان أذكياء';
  if (n >= 3 && n <= 10) return `${n} موظفين أذكياء`;
  return `${n} موظفًا ذكيًا`;
}

/** how many employees stop when a client has `count` and the limit becomes `limit` */
export function stoppedBy(count: number, limit: number | null): number {
  return limit === null ? 0 : Math.max(0, count - limit);
}

/** clients on a plan that hold more AI employees than `limit`, and how many employees would stop */
export function planLimitImpact(agents: AIAgent[], clientIds: string[], limit: number | null): { clients: number; agents: number } {
  if (limit === null) return { clients: 0, agents: 0 };
  let c = 0;
  let n = 0;
  for (const id of clientIds) {
    const k = agents.filter((a) => a.clientId === id).length;
    if (k > limit) {
      c += 1;
      n += k - limit;
    }
  }
  return { clients: c, agents: n };
}

/* ----------------------------- mock data ----------------------------- */

const DAY = 86_400_000;
const ago = (days: number): string => new Date(Date.now() - days * DAY).toISOString();
const agoMin = (min: number): string => new Date(Date.now() - min * 60_000).toISOString();

const KNOWLEDGE: Record<string, string[]> = {
  'الدعم الفني': ['الأسئلة الشائعة', 'دليل حل المشاكل'],
  'الفواتير': ['سياسة الدفع والاسترجاع', 'الأسئلة الشائعة'],
  'المبيعات': ['قائمة الأسعار', 'مقارنة الباقات'],
  'الحجوزات': ['مواعيد العمل', 'سياسة الإلغاء'],
};

interface Seed {
  c: string; n: string; t: string; r: string; d: string[]; ch: number;
  s: AgentStatus; reason?: string; age: number; conv: number; res: number; ho: number; rep: number; tok: number;
  src: AgentCostSource; last: number; keep?: boolean;
}

const SEEDS: Seed[] = [
  { c: 'client_1', n: 'سلمى', t: 'مساعدة دعم العملاء', r: 'موظف دعم', d: ['الدعم الفني', 'الفواتير'], ch: 3, s: 'active', age: 120, conv: 640, res: 78, ho: 141, rep: 2210, tok: 1.9, src: 'qhub_ai', last: 3 },
  { c: 'client_1', n: 'ياسر', t: 'مساعد المبيعات', r: 'موظف مبيعات', d: ['المبيعات'], ch: 2, s: 'active', age: 80, conv: 410, res: 64, ho: 148, rep: 1380, tok: 1.2, src: 'qhub_ai', last: 12 },
  { c: 'client_1', n: 'نور', t: 'منسقة الحجوزات', r: 'موظف دعم', d: ['الحجوزات'], ch: 1, s: 'paused_by_client', age: 30, conv: 85, res: 71, ho: 25, rep: 260, tok: 0.22, src: 'qhub_ai', last: 2880 },
  { c: 'client_2', n: 'ليان', t: 'استقبال العملاء', r: 'موظف دعم', d: ['الدعم الفني'], ch: 2, s: 'active', age: 60, conv: 300, res: 70, ho: 90, rep: 980, tok: 0.85, src: 'client_key', last: 5 },
  { c: 'client_2', n: 'كريم', t: 'متابعة الطلبات', r: 'موظف دعم', d: ['الدعم الفني', 'الفواتير'], ch: 2, s: 'active', age: 25, conv: 190, res: 82, ho: 34, rep: 620, tok: 0.5, src: 'client_key', last: 40 },
  { c: 'client_3', n: 'رنا', t: 'مساعدة المبيعات', r: 'موظف مبيعات', d: ['المبيعات'], ch: 2, s: 'active', age: 90, conv: 520, res: 59, ho: 213, rep: 1730, tok: 1.5, src: 'qhub_ai', last: 8 },
  { c: 'client_3', n: 'عمر', t: 'الدعم المتقدم', r: 'مشرف', d: ['الدعم الفني'], ch: 3, s: 'active', age: 45, conv: 260, res: 74, ho: 67, rep: 840, tok: 0.9, src: 'qhub_ai', last: 20 },
  { c: 'client_5', n: 'ديما', t: 'ردود تلقائية', r: 'موظف دعم', d: ['الدعم الفني'], ch: 1, s: 'suspended_by_admin', reason: 'إساءة استخدام: رسائل ترويجية غير مصرح بها', age: 40, conv: 120, res: 40, ho: 72, rep: 700, tok: 0.6, src: 'qhub_ai', last: 8640 },
  { c: 'client_6', n: 'هدى', t: 'مساعدة عامة', r: 'موظف دعم', d: ['الدعم الفني'], ch: 1, s: 'active', age: 50, conv: 95, res: 66, ho: 32, rep: 310, tok: 0.25, src: 'qhub_ai', last: 60 },
  { c: 'client_8', n: 'فارس', t: 'مبيعات الشركات', r: 'موظف مبيعات', d: ['المبيعات'], ch: 4, s: 'active', age: 150, conv: 880, res: 61, ho: 343, rep: 3100, tok: 2.8, src: 'qhub_ai', last: 2 },
  { c: 'client_8', n: 'لمى', t: 'دعم الفواتير', r: 'موظف دعم', d: ['الفواتير'], ch: 2, s: 'active', age: 110, conv: 700, res: 84, ho: 112, rep: 2400, tok: 2.1, src: 'qhub_ai', last: 4 },
  { c: 'client_8', n: 'سامر', t: 'إدارة الشكاوى', r: 'مشرف', d: ['الدعم الفني'], ch: 3, s: 'active', age: 70, conv: 330, res: 52, ho: 158, rep: 1250, tok: 1.1, src: 'qhub_ai', last: 15 },
  { c: 'client_8', n: 'دانة', t: 'منسقة الحجوزات', r: 'موظف دعم', d: ['الحجوزات'], ch: 2, s: 'active', age: 35, conv: 270, res: 77, ho: 62, rep: 910, tok: 0.8, src: 'qhub_ai', last: 33 },
  { c: 'client_9', n: 'مي', t: 'استقبال', r: 'موظف دعم', d: ['الدعم الفني'], ch: 1, s: 'active', age: 100, conv: 150, res: 68, ho: 48, rep: 520, tok: 0.4, src: 'client_key', last: 25 },
  { c: 'client_9', n: 'طارق', t: 'دعم العملاء', r: 'موظف دعم', d: ['الدعم الفني', 'الفواتير'], ch: 2, s: 'active', age: 70, conv: 110, res: 72, ho: 31, rep: 390, tok: 0.3, src: 'client_key', last: 55 },
  { c: 'client_9', n: 'جود', t: 'مساعدة المبيعات', r: 'موظف مبيعات', d: ['المبيعات'], ch: 1, s: 'active', age: 12, conv: 40, res: 58, ho: 17, rep: 130, tok: 0.1, src: 'client_key', last: 180 },
  { c: 'client_10', n: 'بسمة', t: 'دعم العملاء', r: 'موظف دعم', d: ['الدعم الفني'], ch: 2, s: 'active', age: 55, conv: 220, res: 75, ho: 55, rep: 760, tok: 0.65, src: 'qhub_ai', last: 18 },
];

function buildAgents(): AIAgent[] {
  return SEEDS.map((s, i) => ({
    id: `aia_${i + 1}`,
    clientId: s.c,
    name: s.n,
    title: s.t,
    role: s.r,
    departments: s.d,
    channels: s.ch,
    status: s.s,
    statusReason: s.reason,
    suspendedAt: s.s === 'suspended_by_admin' ? ago(6) : undefined,
    suspendedBy: s.s === 'suspended_by_admin' ? 'محمد الكندي' : undefined,
    createdAt: ago(s.age),
    keepChosen: s.keep,
    source: s.src,
    stats: { conversations: s.conv, resolvedPct: s.res, handoffs: s.ho, replies: s.rep, tokens: Math.round(s.tok * 1e6) },
    lastActivityAt: agoMin(s.last),
    config: {
      instructions: `أنت ${s.n}، ${s.t} في الشركة. أجب بلغة العميل وبأسلوب مهذّب ومختصر. استخدم قاعدة المعرفة قبل أي إجابة، ولا تخترع معلومات. حوّل المحادثة لموظف بشري عند الشكاوى أو الدفع أو إذا طلب العميل ذلك.`,
      actions: s.r === 'موظف مبيعات' ? ['reply', 'note', 'transfer', 'tag', 'contact', 'canned', 'kb'] : ['reply', 'close', 'note', 'transfer', 'tag', 'canned', 'kb'],
      handoffRules: ['عند طلب العميل التحدث لموظف', 'عند الشكاوى أو طلب الاسترداد', 'بعد محاولتين دون حل'],
      knowledge: [...new Set(s.d.flatMap((d) => KNOWLEDGE[d] ?? []))],
    },
  }));
}

const SEED_SETTINGS: AIAgentsSettings = {
  enabled: true,
  limits: { maxPromptChars: 4000, maxConcurrent: 200, maxDailyReplies: 2000 },
  actions: Object.fromEntries(AGENT_ACTIONS.map((a) => [a.key, true])) as Record<AgentAction, boolean>,
  securityPolicy: DEFAULT_SECURITY_POLICY,
};

/* ----------------------------- store ----------------------------- */

interface AIAgentsState {
  agents: AIAgent[];
  settings: AIAgentsSettings;

  setEnabled: (on: boolean) => void;
  saveLimits: (limits: AgentLimits) => Result;
  saveActions: (actions: Record<AgentAction, boolean>) => Result;
  savePolicy: (text: string) => Result;
  suspendAgent: (id: string, reason: string) => Result;
  suspendClient: (clientId: string, reason: string) => Result;
  resumeAgent: (id: string) => Result;
  resumeClient: (clientId: string) => Result;
  /** opening an employee's settings (support only) is itself recorded */
  logView: (id: string) => void;
  /** a plan's AI-employees limit changed (the plan form calls this after saving) */
  logPlanLimit: (planName: string, from: string, to: string, impact: { clients: number; agents: number }) => void;
}

let seq = 0;
const nid = (p: string): string => `${p}_${++seq}`;
const isInt = (n: number, min: number, max: number): boolean => Number.isInteger(n) && n >= min && n <= max;

export const useAIAgentsAdminStore = create<AIAgentsState>((set, get) => {
  const actor = (): string => useAuthStore.getState().user?.name ?? 'مسؤول النظام';
  const clientName = (id: string): string => useAdminStore.getState().clients.find((c) => c.id === id)?.companyName ?? id;

  /** every admin action here is written to the admin activity log (سجل النشاط) */
  const log = (action: ActivityAction, e: { clientId?: string; target: string; details: string }): void => {
    const user = useAuthStore.getState().user;
    useAdminStore.setState((s) => ({
      activityLog: [
        { id: nid('act_aia'), action, actor: actor(), actorEmail: user?.email ?? '', actorRole: 'admin' as const, clientId: e.clientId, target: e.target, details: e.details, timestamp: new Date().toISOString() },
        ...s.activityLog,
      ],
    }));
  };

  const stopReason = (reason: string): string | null => (reason.trim().length < 5 ? 'السبب إجباري (5 أحرف على الأقل)' : null);

  return {
    agents: buildAgents(),
    settings: SEED_SETTINGS,

    setEnabled: (on) => {
      if (get().settings.enabled === on) return;
      const live = get().agents.filter((a) => a.status === 'active');
      const clients = new Set(live.map((a) => a.clientId)).size;
      set((s) => ({ settings: { ...s.settings, enabled: on } }));
      log('ai_agents_service_toggled', {
        target: 'الموظفون الأذكياء',
        details: on
          ? 'تشغيل الخدمة للعملاء'
          : `إيقاف الخدمة للعملاء: ${live.length} موظفًا ذكيًا عند ${clients} عميلًا، ومحادثاتهم ترجع لأقسامها`,
      });
    },

    saveLimits: (limits) => {
      if (!isInt(limits.maxPromptChars, 500, 20000)) return { ok: false, message: 'أقصى طول للتعليمات من 500 إلى 20,000 حرف' };
      if (!isInt(limits.maxConcurrent, 1, 5000)) return { ok: false, message: 'أقصى محادثات متزامنة من 1 إلى 5,000' };
      if (!isInt(limits.maxDailyReplies, 10, 100000)) return { ok: false, message: 'أقصى حد ردود يومي من 10 إلى 100,000' };
      const cur = get().settings.limits;
      const diffs: string[] = [];
      if (cur.maxPromptChars !== limits.maxPromptChars) diffs.push(`طول التعليمات: ${cur.maxPromptChars} → ${limits.maxPromptChars}`);
      if (cur.maxConcurrent !== limits.maxConcurrent) diffs.push(`المحادثات المتزامنة: ${cur.maxConcurrent} → ${limits.maxConcurrent}`);
      if (cur.maxDailyReplies !== limits.maxDailyReplies) diffs.push(`الحد اليومي للردود: ${cur.maxDailyReplies} → ${limits.maxDailyReplies}`);
      if (diffs.length === 0) return { ok: true };
      set((s) => ({ settings: { ...s.settings, limits: { ...limits } } }));
      log('ai_agents_limits_changed', { target: 'حدود الموظفين الأذكياء', details: diffs.join('، ') });
      return { ok: true };
    },

    saveActions: (actions) => {
      const cur = get().settings.actions;
      const off = AGENT_ACTIONS.filter((a) => cur[a.key] && !actions[a.key]).map((a) => a.label);
      const on = AGENT_ACTIONS.filter((a) => !cur[a.key] && actions[a.key]).map((a) => a.label);
      if (off.length === 0 && on.length === 0) return { ok: true };
      set((s) => ({ settings: { ...s.settings, actions: { ...actions } } }));
      log('ai_agents_actions_changed', {
        target: 'الأفعال المتاحة للعملاء',
        details: [off.length ? `إيقاف: ${off.join('، ')} (تختفي من عند كل العملاء)` : '', on.length ? `تفعيل: ${on.join('، ')}` : ''].filter(Boolean).join(' · '),
      });
      return { ok: true };
    },

    savePolicy: (text) => {
      const t = text.trim();
      if (t.length < 20) return { ok: false, message: 'سياسة الأمان قصيرة جدًا (20 حرفًا على الأقل)' };
      if (t.length > 2000) return { ok: false, message: 'سياسة الأمان لا تتجاوز 2,000 حرف' };
      if (t === get().settings.securityPolicy) return { ok: true };
      set((s) => ({ settings: { ...s.settings, securityPolicy: t } }));
      log('ai_agents_policy_changed', { target: 'سياسة الأمان', details: `تعديل نص السياسة (${t.length} حرفًا). تُضاف لتعليمات كل موظف ذكي ولا تظهر للعميل` });
      return { ok: true };
    },

    suspendAgent: (id, reason) => {
      const bad = stopReason(reason);
      if (bad) return { ok: false, message: bad };
      const a = get().agents.find((x) => x.id === id);
      if (!a) return { ok: false, message: 'الموظف الذكي غير موجود' };
      if (a.status === 'suspended_by_admin') return { ok: false, message: 'الموظف الذكي موقوف بالفعل' };
      const why = reason.trim();
      set((s) => ({
        agents: s.agents.map((x) => (x.id === id ? { ...x, status: 'suspended_by_admin' as const, statusReason: why, suspendedAt: new Date().toISOString(), suspendedBy: actor() } : x)),
      }));
      log('ai_agents_suspended', { clientId: a.clientId, target: `${a.name} (${clientName(a.clientId)})`, details: `إيقاف موظف ذكي. محادثاته المفتوحة ترجع لقسمها. السبب: ${why}` });
      return { ok: true };
    },

    suspendClient: (clientId, reason) => {
      const bad = stopReason(reason);
      if (bad) return { ok: false, message: bad };
      const mine = get().agents.filter((a) => a.clientId === clientId && a.status !== 'suspended_by_admin');
      if (mine.length === 0) return { ok: false, message: 'لا يوجد موظفون أذكياء يمكن إيقافهم عند هذا العميل' };
      const why = reason.trim();
      const ids = new Set(mine.map((a) => a.id));
      set((s) => ({
        agents: s.agents.map((x) => (ids.has(x.id) ? { ...x, status: 'suspended_by_admin' as const, statusReason: why, suspendedAt: new Date().toISOString(), suspendedBy: actor() } : x)),
      }));
      log('ai_agents_suspended', { clientId, target: `كل الموظفين الأذكياء (${clientName(clientId)})`, details: `إيقاف ${mine.length} موظفًا ذكيًا. محادثاتهم المفتوحة ترجع لأقسامها. السبب: ${why}` });
      return { ok: true };
    },

    resumeAgent: (id) => {
      const a = get().agents.find((x) => x.id === id);
      if (!a || a.status !== 'suspended_by_admin') return { ok: false, message: 'الموظف الذكي ليس موقوفًا من الإدارة' };
      set((s) => ({
        agents: s.agents.map((x) => (x.id === id ? { ...x, status: 'active' as const, statusReason: undefined, suspendedAt: undefined, suspendedBy: undefined } : x)),
      }));
      log('ai_agents_resumed', { clientId: a.clientId, target: `${a.name} (${clientName(a.clientId)})`, details: 'إعادة تفعيل موظف ذكي' });
      return { ok: true };
    },

    resumeClient: (clientId) => {
      const mine = get().agents.filter((a) => a.clientId === clientId && a.status === 'suspended_by_admin');
      if (mine.length === 0) return { ok: false, message: 'لا يوجد موظفون أذكياء موقوفون عند هذا العميل' };
      const ids = new Set(mine.map((a) => a.id));
      set((s) => ({
        agents: s.agents.map((x) => (ids.has(x.id) ? { ...x, status: 'active' as const, statusReason: undefined, suspendedAt: undefined, suspendedBy: undefined } : x)),
      }));
      log('ai_agents_resumed', { clientId, target: `كل الموظفين الأذكياء (${clientName(clientId)})`, details: `إعادة تفعيل ${mine.length} موظفًا ذكيًا` });
      return { ok: true };
    },

    logPlanLimit: (planName, from, to, impact) => {
      log('ai_agents_plan_limit_changed', {
        target: planName,
        details: `الموظفون الأذكياء: ${from} → ${to}${impact.agents > 0 ? `. سيتوقف ${impact.agents} موظفًا ذكيًا عند ${impact.clients} عميلًا (الأحدث إضافة) حتى الترقية` : ''}`,
      });
    },

    logView: (id) => {
      const a = get().agents.find((x) => x.id === id);
      if (!a) return;
      log('ai_agents_settings_viewed', { clientId: a.clientId, target: `${a.name} (${clientName(a.clientId)})`, details: 'عرض إعدادات موظف ذكي (للدعم الفني، قراءة فقط)' });
    },
  };
});

/** the demo admin holds every permission; real checks come from the roles in «الموظفين والصلاحيات» */
export const AGENTS_CONTROL_PERM = 'clients.ai_agents.control';
export function useCanControlAgents(): boolean {
  return useAuthStore((s) => s.user?.role) === 'admin';
}
