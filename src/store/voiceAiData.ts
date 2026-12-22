import type { PlanTier } from '@/types';

/* ------------------------------------------------------------------ *
 * «المساعد الصوتي (AI)» — types, mock data and cost helpers.
 * The real engine is ElevenLabs Agents on ONE Qhub account. The client never
 * connects ElevenLabs and never sees it: the admin connects the account, approves
 * the voices and dialects, sets the limits and the price. Mock data only.
 *
 * WHAT THE CLIENT PORTAL READS FROM HERE (for the backend):
 *  - `enabled` and `allowedPlans`: a client whose plan is not allowed sees the tab as
 *    «غير متاح في باقتك» with an upgrade button. When `enabled` is off every number
 *    answered by the assistant rings the fallback employee instead.
 *  - the ENABLED dialects only (`dialects[d] === true`).
 *  - the VISIBLE voices only, as `{ id, name, gender, dialect, sampleUrl, isDefault }`,
 *    without the Voice ID and without any mention of ElevenLabs.
 *  - the client price per minute: (ElevenLabs cost + LLM cost) × (1 + margin%)
 *    (see `voiceMinutePrice` in useNumbersAdminStore). Shown as «المساعد الصوتي» next to
 *    the line (Twilio) and recording, all taken from the ONE calls balance.
 *  - the limits: max instructions length, max call minutes, concurrent calls per client.
 *  - the disclosure message (read-only for the client; it is spoken first on every call).
 *  - a per-client stop (`voiceStops[clientId]`): the client sees «أوقفته الإدارة»
 *    and cannot turn the assistant back on by itself.
 * ------------------------------------------------------------------ */

export type Dialect = 'gulf' | 'egyptian' | 'shami' | 'msa';
export const DIALECTS: Dialect[] = ['gulf', 'egyptian', 'shami', 'msa'];
export const DIALECT_LABEL: Record<Dialect, string> = { gulf: 'خليجية', egyptian: 'مصرية', shami: 'شامية', msa: 'فصحى' };

export type Gender = 'female' | 'male';
export const GENDER_LABEL: Record<Gender, string> = { female: 'أنثى', male: 'ذكر' };

export const TIER_LABEL: Record<PlanTier, string> = { starter: 'البداية', pro: 'الاحترافية', business: 'الأعمال', enterprise: 'المؤسسات' };
export const TIERS: PlanTier[] = ['starter', 'pro', 'business', 'enterprise'];

/** a voice the admin approved for the clients */
export interface VoiceItem {
  id: string;
  /** the name the client sees (e.g. «ليلى») */
  name: string;
  gender: Gender;
  dialect: Dialect;
  /** ElevenLabs Voice ID: admin only */
  voiceId: string;
  /** the short text the client's sample is made from */
  sampleText: string;
  /** false = hidden from the clients */
  visible: boolean;
  /** the default voice of its dialect */
  isDefault: boolean;
  /** how many clients use it */
  clients: number;
}

/** a voice in the ElevenLabs library (mock) */
export interface LibraryVoice {
  voiceId: string;
  name: string;
  gender: Gender;
  dialect: Dialect;
  language: string;
}

export interface LlmOption {
  id: string;
  label: string;
  /** approximate cost per minute, USD */
  costPerMinUsd: number;
  hint: string;
}

export interface VoiceAccount {
  keyLast4: string;
  connected: boolean;
  lastTest: string | null;
  planName: string;
  minutesUsed: number;
  minutesIncluded: number;
  concurrentLimit: number;
  lastCostSync: string | null;
}

export interface VoiceLimits {
  /** concurrent calls per client */
  maxConcurrent: number;
  /** max minutes of one call */
  maxCallMinutes: number;
  /** max characters of the assistant's instructions */
  maxPromptChars: number;
}

export interface VoiceAiConfig {
  account: VoiceAccount;
  enabled: boolean;
  allowedPlans: PlanTier[];
  limits: VoiceLimits;
  disclosure: string;
  dialects: Record<Dialect, boolean>;
  voices: VoiceItem[];
  llm: string;
  /** ElevenLabs Agents platform cost per minute: read-only, it follows ElevenLabs */
  elevenPerMinUsd: number;
}

export const DEFAULT_DISCLOSURE = 'هذه المكالمة يرد عليها مساعد آلي وقد تُسجَّل لأغراض الجودة.';

export const VOICE_WEBHOOKS = {
  postCall: 'https://api.qhub.chat/telephony/elevenlabs/post-call',
  tools: 'https://api.qhub.chat/telephony/elevenlabs/tools',
} as const;

/** mock models with an approximate cost per minute (ElevenLabs lets you pick the LLM behind the Agent) */
export const LLM_OPTIONS: LlmOption[] = [
  { id: 'fast', label: 'Gemini Flash', costPerMinUsd: 0.008, hint: 'الأرخص والأسرع، يناسب الأسئلة المتكررة' },
  { id: 'balanced', label: 'GPT-4o mini', costPerMinUsd: 0.015, hint: 'متوازن بين الجودة والتكلفة (الافتراضي)' },
  { id: 'smart', label: 'Claude Haiku', costPerMinUsd: 0.025, hint: 'أدق في التعليمات الطويلة' },
  { id: 'hosted', label: 'Qwen (مستضاف عند ElevenLabs)', costPerMinUsd: 0.006, hint: 'موديل مفتوح، لهجاته أضعف ويحتاج اختبارًا' },
];

export const llmOf = (id: string): LlmOption => LLM_OPTIONS.find((x) => x.id === id) ?? LLM_OPTIONS[1];

const r4 = (n: number): number => Math.round(n * 10000) / 10000;

/** the cost of one assistant minute: the ElevenLabs platform + the LLM behind it */
export function voiceMinuteCost(v: Pick<VoiceAiConfig, 'elevenPerMinUsd' | 'llm'>): { eleven: number; llm: number; total: number } {
  const llm = llmOf(v.llm).costPerMinUsd;
  return { eleven: v.elevenPerMinUsd, llm, total: r4(v.elevenPerMinUsd + llm) };
}

/** a mock library of Arabic voices to choose from */
export const VOICE_LIBRARY: LibraryVoice[] = [
  { voiceId: 'v_lib_Hz8mQp1RtKa04xNcWe3B', name: 'Hamda', gender: 'female', dialect: 'gulf', language: 'Arabic (Gulf)' },
  { voiceId: 'v_lib_Fm2sLq9Ud7Jt61PbYz0C', name: 'Fahad', gender: 'male', dialect: 'gulf', language: 'Arabic (Gulf)' },
  { voiceId: 'v_lib_Sa5kVn3Xe8Rw27QhMd4D', name: 'Salma', gender: 'female', dialect: 'egyptian', language: 'Arabic (Egypt)' },
  { voiceId: 'v_lib_Ka1pTc6Bg4Zy93LuNj5E', name: 'Karim', gender: 'male', dialect: 'egyptian', language: 'Arabic (Egypt)' },
  { voiceId: 'v_lib_Re7wMd2Hs5Qx18VoKf6F', name: 'Reem', gender: 'female', dialect: 'shami', language: 'Arabic (Levant)' },
  { voiceId: 'v_lib_Zi3nBa8Ly6Ct40DgPu7G', name: 'Ziad', gender: 'male', dialect: 'shami', language: 'Arabic (Levant)' },
  { voiceId: 'v_lib_No9eJr4Tk1Wv72SxHb8H', name: 'Nour', gender: 'female', dialect: 'msa', language: 'Arabic (MSA)' },
  { voiceId: 'v_lib_Om6uCf0Yq3Ae85IzRn9J', name: 'Omar', gender: 'male', dialect: 'msa', language: 'Arabic (MSA)' },
  { voiceId: 'v_lib_Ha4tPg7Vd2Lo56EkXs1K', name: 'Hala', gender: 'female', dialect: 'gulf', language: 'Arabic (Gulf)' },
  { voiceId: 'v_lib_Wa8yQs1Nf5Ub39CmJh2L', name: 'Wael', gender: 'male', dialect: 'egyptian', language: 'Arabic (Egypt)' },
  { voiceId: 'v_lib_Lu2xDe9Ks7Pa64BrTv3M', name: 'Lubna', gender: 'female', dialect: 'shami', language: 'Arabic (Levant)' },
  { voiceId: 'v_lib_Ta5zHn3Mw0Jc81GyQi4N', name: 'Tarek', gender: 'male', dialect: 'msa', language: 'Arabic (MSA)' },
];

export const SEED_VOICES: VoiceItem[] = [
  { id: 'vc_1', name: 'ليلى', gender: 'female', dialect: 'gulf', voiceId: 'v_el_Lq4n8Zp2XcT7hKa91Wd0', sampleText: 'مرحبًا بك، معك ليلى من الاستقبال. كيف أقدر أساعدك اليوم؟', visible: true, isDefault: true, clients: 7 },
  { id: 'vc_2', name: 'فهد', gender: 'male', dialect: 'gulf', voiceId: 'v_el_Fh6s1Ye5MvB3gRj48Cn2', sampleText: 'أهلًا وسهلًا، معك فهد. تفضّل، كيف أخدمك؟', visible: true, isDefault: false, clients: 4 },
  { id: 'vc_3', name: 'سلمى', gender: 'female', dialect: 'egyptian', voiceId: 'v_el_Sm9d3Ko7NuQ2fWb60Ta4', sampleText: 'أهلًا بيك، معاك سلمى. أقدر أساعدك في إيه؟', visible: true, isDefault: true, clients: 9 },
  { id: 'vc_4', name: 'كريم', gender: 'male', dialect: 'egyptian', voiceId: 'v_el_Kr2p7Hx4LzC9eVa35Dm6', sampleText: 'مساء الخير، معاك كريم. اتفضل، محتاج إيه؟', visible: true, isDefault: false, clients: 5 },
  { id: 'vc_5', name: 'ريم', gender: 'female', dialect: 'shami', voiceId: 'v_el_Rm5w8Jt1QgY6nBd72Uc8', sampleText: 'أهلين فيك، معك ريم. كيف فيني ساعدك؟', visible: true, isDefault: true, clients: 3 },
  { id: 'vc_6', name: 'زياد', gender: 'male', dialect: 'shami', voiceId: 'v_el_Zd3k6Pa9WsE4hLn57Fy0', sampleText: 'مرحبا، معك زياد. شو بتحب أخدمك فيه؟', visible: true, isDefault: false, clients: 2 },
  { id: 'vc_7', name: 'نور', gender: 'female', dialect: 'msa', voiceId: 'v_el_Nr7c2Gv5BmT1xKe83Ha2', sampleText: 'مرحبًا بكم، معكم نور. كيف يمكنني مساعدتكم؟', visible: true, isDefault: true, clients: 6 },
  { id: 'vc_8', name: 'عمر', gender: 'male', dialect: 'msa', voiceId: 'v_el_Om1y4Dh8RfU6aWj29Pb4', sampleText: 'أهلًا بكم، معكم عمر. تفضّلوا بطلبكم.', visible: true, isDefault: false, clients: 4 },
];

export const SEED_VOICE_AI = (ago: (days: number) => string): VoiceAiConfig => ({
  account: { keyLast4: '7f3a', connected: true, lastTest: ago(1), planName: 'Business', minutesUsed: 3840, minutesIncluded: 6000, concurrentLimit: 30, lastCostSync: ago(3) },
  enabled: true,
  allowedPlans: ['pro', 'business', 'enterprise'],
  limits: { maxConcurrent: 3, maxCallMinutes: 10, maxPromptChars: 4000 },
  disclosure: DEFAULT_DISCLOSURE,
  dialects: { gulf: true, egyptian: true, shami: true, msa: true },
  voices: SEED_VOICES,
  llm: 'balanced',
  elevenPerMinUsd: 0.08,
});
