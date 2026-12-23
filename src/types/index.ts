export type ConversationStatus = 'new' | 'pending' | 'closed';
export type ContactType = 'tenant' | 'owner' | 'seeker' | 'company' | 'vip';
export type AgentRole = 'manager' | 'agent';
export type AgentStatus = 'online' | 'busy' | 'offline';
export type MessageDirection = 'in' | 'out';
export type MessageType = 'text' | 'image' | 'document' | 'voice';
export type CampaignStatus = 'draft' | 'scheduled' | 'completed' | 'failed';
export type TemplateCategory = 'welcome' | 'followup' | 'payment' | 'closing' | 'custom';
export type ChannelType = 'whatsapp' | 'messenger' | 'instagram' | 'telegram' | 'x' | 'widget' | 'email';
export type ChannelStatus = 'connected' | 'disconnected' | 'pending';

export interface Channel {
  id: string;
  type: ChannelType;
  name: string;            // مثلاً "المبيعات الرئيسي"
  identifier: string;      // رقم الواتساب أو username للمنصة
  status: ChannelStatus;
  departmentId: string | null;
  unreadCount: number;
  createdAt: string;
  color?: string;          // for badge / icon background
}

export interface Department {
  id: string;
  name: string;
  description?: string;
  color: string;           // for badge
  channels: string[];      // channel IDs
  agents: string[];        // agent IDs
  createdAt: string;
}

export interface Agent {
  id: string;
  name: string;
  email: string;
  role: AgentRole;
  status: AgentStatus;
  avatar?: string;
  active: boolean;
  lastActive: string;
  channels: string[];      // channels this agent can access
  departments: string[];   // departments this agent belongs to
}

export interface Contact {
  id: string;
  name: string;
  phone: string;
  type: ContactType;
  notes?: string;
  tags: string[];
  blocked: boolean;
  conversationCount: number;
  lastContact: string;
  createdAt: string;
  channels?: ChannelType[]; // which channels this contact uses
}

export interface Message {
  id: string;
  conversationId: string;
  direction: MessageDirection;
  type: MessageType;
  content: string;
  mediaUrl?: string;
  timestamp: string;
  read: boolean;
  delivered: boolean;
}

export interface Conversation {
  id: string;
  contactId: string;
  assignedTo: string | null;
  status: ConversationStatus;
  channelId: string;            // which channel this conv came in on
  departmentId: string | null;
  lastMessage: string;
  lastMessageAt: string;
  unreadCount: number;
  messages: Message[];
  notes: string[];
  activityLog: ActivityEvent[];
}

export interface ActivityEvent {
  id: string;
  type: 'assign' | 'status' | 'tag' | 'note';
  description: string;
  by: string;
  timestamp: string;
}

export interface Template {
  id: string;
  name: string;
  category: TemplateCategory;
  body: string;
  usageCount: number;
  createdAt: string;
}

export interface Campaign {
  id: string;
  name: string;
  message: string;
  targetCount: number;
  sentCount: number;
  openRate: number;
  status: CampaignStatus;
  scheduledAt: string | null;
  createdAt: string;
}

export interface Notification {
  id: string;
  title: string;
  body: string;
  timestamp: string;
  read: boolean;
  type: 'message' | 'conversation' | 'campaign' | 'system';
}

export interface Integration {
  id: string;
  type: 'messenger' | 'instagram' | 'telegram' | 'x' | 'zapier' | 'slack' | 'webhook';
  name: string;
  description: string;
  connected: boolean;
  accountName?: string;
  lastSync?: string;
}

export interface WidgetConfig {
  primaryColor: string;
  position: 'bottom-right' | 'bottom-left';
  welcomeMessage: string;
  teamName: string;
  responseTime: string;
  showAvatar: boolean;
  collectEmail: boolean;
  enabled: boolean;
  bubbleIcon: 'chat' | 'message' | 'help';
}

// =====================================================================
// ADMIN (SaaS) layer types
// =====================================================================

export interface Country {
  code: string;
  name: string;
  nameAr: string;
  flag: string;
  dialCode: string;
  currency: string;
  symbol: string;
  /** USD → local rate, for fast display only */
  usdRate: number;
  /** VAT percentage applied to invoices issued in this country */
  taxRate: number;
  active: boolean;
}

export type PlanTier = 'starter' | 'pro' | 'business' | 'enterprise';

/**
 * What a plan grants for one feature.
 *   true   — included
 *   false  — not in this plan
 *   'soon' — announced, not shipped yet
 *   string — a specific allowance, shown exactly as written ("20 تلخيص", "شات بأولوية")
 */
export type FeatureValue = boolean | 'soon' | string;

/**
 * Quantitative allowances. A plain count, or one of two sentinels:
 *   -1 — غير محدود
 *   -2 — مخصّص، يُحدَّد لكل صفقة (المؤسسات)
 */
export interface PlanLimits {
  /** conversations per month; a conversation is (client × channel × calendar month) */
  conversations: number;
  /** messages inside a conversation */
  messages: number;
  /** connected accounts and numbers, counted as accounts not channel types */
  accounts: number;
  /** agents, not counting the owner */
  agents: number;
  /** AI employees («الموظفون الأذكياء») the client may keep on its team; 0 = the plan does not include them, -1 = unlimited */
  aiAgents: number;
  contacts: number;
  departments: number;
  whatsappCampaigns: number;
  emailCampaigns: number;
  /** OTP messages per month sent through the developers API; 0 = the plan does not include the service */
  otpMessages: number;
  /** data sources (store/ERP/sheet/private API connections) the client may keep; 0 = none */
  dataSources: number;
  /** most records synced per source */
  dataSourceRecords: number;
  /** searches per month across all sources */
  dataSourceSearches: number;
  /** the shortest allowed gap between syncs, in minutes (15, 60, 1440) */
  dataSourceMinSyncMinutes: number;
  /** 1 = the private API source is available in the plan */
  dataSourcePrivateApi: number;
  /** 1 = the AI assistant may search the sources */
  dataSourceAssistantSearch: number;
  /** phone numbers the client may rent through «الأرقام والاتصالات»; 0 = the plan does not include them */
  phoneNumbers: number;
  /** 1 = call recording is available in the plan */
  numbersRecording: number;
}

export const UNLIMITED = -1;
export const CUSTOM_LIMIT = -2;

export interface PlanPrice {
  monthly: number;
  /** the full year's total, not the monthly equivalent */
  yearly: number;
}

/** price key for every country without a price of its own, billed in USD */
export const DEFAULT_PRICE_KEY = '*';

export interface Plan {
  id: string;
  tier: PlanTier;
  name: string;
  nameAr: string;
  tagline: string;
  /** keyed by feature key from the catalogue in src/data/planFeatures.ts */
  features: Record<string, FeatureValue>;
  limits: PlanLimits;
  /** free assistant tokens a subscriber gets each month on a monthly plan; 0 or absent = none */
  freeTokensMonthly?: number;
  /** free assistant tokens a subscriber gets each year on a yearly plan; 0 or absent = none */
  freeTokensYearly?: number;
  /** keyed by country code, plus DEFAULT_PRICE_KEY for the rest of the world */
  pricesPerCountry: Record<string, PlanPrice>;
  popular?: boolean;
  isTrial?: boolean;
  requiresContact?: boolean;
  /** internal plan: shown only in the admin panel, never in the client portal */
  adminOnly?: boolean;
  active: boolean;
  createdAt: string;
}

export interface Industry {
  id: string;
  name: string;
  nameAr?: string;
  addedBy: string;
  createdAt: string;
  active: boolean;
}

export type ClientStatus =
  /** registered, never started a trial or a subscription */
  | 'new'
  /** inside the free trial */
  | 'trial'
  /** the trial ran out without converting */
  | 'trial_ended'
  | 'active'
  | 'past_due'
  | 'suspended'
  | 'cancelled';

/**
 * The state of the client's *account*, independent of what they pay for.
 * `status` above tracks the billing lifecycle; this tracks access.
 */
export type ClientAccountStatus =
  /** the account was created and the client has signed in at least once */
  | 'active'
  /** the admin switched the account off */
  | 'disabled'
  /** the account exists but the client has never signed in */
  | 'pending';

export interface Client {
  id: string;
  companyName: string;
  /** set when the client came through a vendor; absent means a direct sign-up */
  vendorId?: number;
  /** set when the client signed up through another client's referral link (the referrer's client id) */
  referredBy?: string;
  contactName: string;
  email: string;
  phone: string;
  country: string;
  industry: string;
  status: ClientStatus;
  planId: string | null;
  subscriptionId: string | null;
  trialEndsAt?: string;
  agentCount: number;
  channelCount: number;
  conversationCount: number;
  /** Monthly recurring revenue, in their local currency */
  mrr: number;
  currency: string;
  username: string;
  password: string;
  /** subdomain or full URL of their dashboard */
  dashboardUrl: string;
  logo?: string;
  joinedAt: string;
  lastActiveAt: string;
  /** first/most recent sign-in; absent means the client has never signed in */
  lastLoginAt?: string;
  /** the admin switched this account off — it outranks the sign-in state */
  accountDisabled?: boolean;
}

export type SubscriptionStatus = 'trial' | 'active' | 'past_due' | 'cancelled';

export interface Subscription {
  id: string;
  clientId: string;
  planId: string;
  status: SubscriptionStatus;
  billingCycle: 'monthly' | 'yearly';
  amount: number;
  currency: string;
  startedAt: string;
  currentPeriodStart: string;
  currentPeriodEnd: string;
  cancelAt?: string;
  /** true while a paid subscription is still waiting on the client's first payment */
  pendingStart?: boolean;
  /** plan this subscription switches to once the current period ends */
  scheduledPlanId?: string;
  /**
   * the admin granted extra days on an overdue renewal: the subscription reads
   * «نشط» until they run out, then it falls back to «بانتظار الدفع» without re-billing
   */
  graceExtended?: boolean;
  /** how many days the last manual extension added */
  extensionDays?: number;
  paymentMethod?: {
    brand: 'visa' | 'mastercard';
    last4: string;
    expMonth: number;
    expYear: number;
  };
}

/**
 * `scheduled` — held for a subscription waiting on a scheduled downgrade
 * `unpaid`    — issued and still awaiting payment (a renewal, typically)
 */
export type InvoiceStatus = 'paid' | 'unpaid' | 'failed' | 'scheduled';
export type InvoiceType = 'subscription' | 'renewal' | 'upgrade';

export interface Invoice {
  id: string;
  number: string;
  clientId: string;
  subscriptionId?: string;
  invoiceType: InvoiceType;
  amount: number;
  tax: number;
  total: number;
  currency: string;
  status: InvoiceStatus;
  dueDate: string;
  paidAt?: string;
  items: Array<{ description: string; quantity: number; unitPrice: number; total: number }>;
  notes?: string;
  createdAt: string;
}

export type TransactionStatus = 'succeeded' | 'failed' | 'pending' | 'refunded';

export interface Transaction {
  id: string;
  invoiceId?: string;
  clientId: string;
  amount: number;
  currency: string;
  status: TransactionStatus;
  method: 'visa' | 'mastercard';
  last4: string;
  paymobOrderId: string;
  paymobTransactionId: string;
  failureReason?: string;
  createdAt: string;
}

export interface PaymobConfig {
  enabled: boolean;
  testMode: boolean;
  apiKey: string;
  publicKey: string;
  hmacSecret: string;
  iframeId: string;
  integrationCardId: string;
  webhookUrl: string;
  /** Per-country integration IDs (Paymob differs per region) */
  integrationsByCountry: Record<string, string>;
}

export type PlanRequestStatus = 'new' | 'contacted' | 'converted' | 'rejected' | 'cancelled';
export type OrderVolume = '1-5000' | '5000-20000' | '20000-50000' | '50000-100000' | '100000-200000' | '200000+';
export type BusinessType = 'fixed' | 'seasonal';

/** one status change on a plan request, with the reason behind it */
export interface PlanRequestStatusEntry {
  status: PlanRequestStatus;
  /** required when rejecting or cancelling, optional otherwise */
  note?: string;
  by: string;
  at: string;
}

export interface PlanRequest {
  id: string;
  planId: string;
  contactName: string;
  email: string;
  phone: string;
  whatsapp?: string;
  country: string;
  companyName?: string;
  orderVolume: OrderVolume;
  businessType: BusinessType;
  /** the note the client wrote when submitting — never overwritten by the admin */
  notes?: string;
  status: PlanRequestStatus;
  /** every status change since the request arrived, oldest first */
  statusHistory?: PlanRequestStatusEntry[];
  createdAt: string;
}

export type AdminRole = 'super_admin' | 'admin' | 'support' | 'finance';

export interface AdminUser {
  id: string;
  name: string;
  email: string;
  /** optional — staff are invited by email, the phone is only a contact detail */
  phone?: string;
  role: AdminRole;
  active: boolean;
  lastActive: string;
  createdAt: string;
}

/** Accent colours a platform type can be tagged with */
export type PlatformTypeColor = 'red' | 'purple' | 'blue' | 'emerald' | 'amber';

export interface PlatformType {
  id: string;
  /** stable slug stored on each platform */
  key: string;
  name: string;
  nameAr: string;
  color: PlatformTypeColor;
}

export type ArticleStatus = 'published' | 'draft';

export interface KnowledgeCategory {
  id: string;
  name: string;
  nameAr?: string;
  slug: string;
  articleCount: number;
  order: number;
}

export interface KnowledgeArticle {
  id: string;
  title: string;
  titleAr?: string;
  slug: string;
  content: string;
  contentAr?: string;
  categoryId: string;
  status: ArticleStatus;
  views: number;
  helpful: number;
  notHelpful: number;
  sortOrder: number;
  metaTitle: string;
  metaTitleAr?: string;
  metaDescription: string;
  metaDescriptionAr?: string;
  createdAt: string;
  updatedAt: string;
}

// =====================================================================
// Live Chat types
// =====================================================================

export type LiveChatStatus = 'open' | 'assigned' | 'resolved' | 'closed';

export type LiveChatMessageType = 'text' | 'image' | 'file';

export interface LiveChatMessage {
  id: string;
  conversationId: string;
  sender: 'visitor' | 'agent' | 'note';
  senderName: string;
  content: string;
  messageType?: LiveChatMessageType;
  fileName?: string;
  fileSize?: number;
  timestamp: string;
}

export interface LiveChatConversation {
  id: string;
  visitorName: string;
  visitorEmail?: string;
  clientId: string;
  status: LiveChatStatus;
  assignedTo?: string;
  channel: 'widget' | 'whatsapp' | 'email';
  messages: LiveChatMessage[];
  unreadCount: number;
  startedAt: string;
  lastMessageAt: string;
}
