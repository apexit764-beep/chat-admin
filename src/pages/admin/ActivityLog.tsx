import { useState, useMemo } from 'react';
import {
  Activity,
  UserPlus,
  UserMinus,
  UserX,
  UserCheck,
  Package,
  CreditCard,
  LogIn,
  LogOut,
  Settings,
  Shield,
  RefreshCcw,
  XCircle,
  Filter,
  AlertTriangle,
  MessageSquare,
  Bot,
  Mic,
  Eye,
} from 'lucide-react';
import { startOfMonth, endOfMonth } from 'date-fns';
import { useAdminStore } from '@/store/useAdminStore';
import { timeAgo } from '@/utils/format';
import { cn } from '@/lib/utils';
import type { ActivityAction } from '@/store/adminMockData';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CardDescription,
} from '@/components/ui/card';
import {
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem,
} from '@/components/ui/select';
import { DateRangePicker } from '@/components/ui/date-range-picker';

const actionMeta: Record<ActivityAction, { label: string; icon: React.ElementType; color: string }> = {
  client_created: { label: 'عميل جديد', icon: UserPlus, color: 'text-emerald-500 bg-emerald-500/10' },
  client_suspended: { label: 'إيقاف عميل', icon: UserX, color: 'text-amber-500 bg-amber-500/10' },
  client_reactivated: { label: 'إعادة تفعيل', icon: UserCheck, color: 'text-blue-500 bg-blue-500/10' },
  client_deleted: { label: 'حذف عميل', icon: UserMinus, color: 'text-red-500 bg-red-500/10' },
  client_email_changed: { label: 'تغيير البريد', icon: UserCheck, color: 'text-blue-500 bg-blue-500/10' },
  client_password_changed: { label: 'تغيير كلمة المرور', icon: Shield, color: 'text-amber-500 bg-amber-500/10' },
  plan_created: { label: 'باقة جديدة', icon: Package, color: 'text-violet-500 bg-violet-500/10' },
  plan_updated: { label: 'تحديث باقة', icon: Package, color: 'text-violet-500 bg-violet-500/10' },
  plan_deleted: { label: 'حذف باقة', icon: Package, color: 'text-red-500 bg-red-500/10' },
  subscription_created: { label: 'اشتراك جديد', icon: CreditCard, color: 'text-emerald-500 bg-emerald-500/10' },
  subscription_cancelled: { label: 'إلغاء اشتراك', icon: XCircle, color: 'text-red-500 bg-red-500/10' },
  subscription_cancel_scheduled: { label: 'جدولة إلغاء الاشتراك', icon: XCircle, color: 'text-amber-500 bg-amber-500/10' },
  subscription_upgraded: { label: 'ترقية الاشتراك', icon: Package, color: 'text-emerald-500 bg-emerald-500/10' },
  invoice_refunded: { label: 'استرداد فاتورة', icon: RefreshCcw, color: 'text-amber-500 bg-amber-500/10' },
  invoice_resent: { label: 'إعادة إرسال فاتورة', icon: CreditCard, color: 'text-blue-500 bg-blue-500/10' },
  payment_received: { label: 'دفعة مستلمة', icon: CreditCard, color: 'text-emerald-500 bg-emerald-500/10' },
  employee_registered: { label: 'تسجيل موظف', icon: UserPlus, color: 'text-emerald-500 bg-emerald-500/10' },
  channel_connected: { label: 'ربط قناة', icon: Activity, color: 'text-emerald-500 bg-emerald-500/10' },
  channel_disconnected: { label: 'فصل قناة', icon: Activity, color: 'text-red-500 bg-red-500/10' },
  complaint_submitted: { label: 'شكوى مقدمة', icon: AlertTriangle, color: 'text-amber-500 bg-amber-500/10' },
  support_replied: { label: 'رد الدعم', icon: MessageSquare, color: 'text-blue-500 bg-blue-500/10' },
  admin_login: { label: 'تسجيل دخول', icon: LogIn, color: 'text-blue-500 bg-blue-500/10' },
  admin_logout: { label: 'تسجيل خروج', icon: LogOut, color: 'text-slate-500 bg-slate-500/10' },
  admin_user_added: { label: 'إضافة مدير', icon: UserPlus, color: 'text-violet-500 bg-violet-500/10' },
  admin_user_removed: { label: 'حذف مدير', icon: UserMinus, color: 'text-red-500 bg-red-500/10' },
  settings_updated: { label: 'تحديث إعدادات', icon: Settings, color: 'text-slate-500 bg-slate-500/10' },
  paymob_updated: { label: 'تحديث بوابة الدفع', icon: Shield, color: 'text-amber-500 bg-amber-500/10' },
  vendor_created: { label: 'مسوق بالعمولة جديد', icon: UserPlus, color: 'text-emerald-500 bg-emerald-500/10' },
  vendor_updated: { label: 'تعديل مسوق بالعمولة', icon: UserCheck, color: 'text-blue-500 bg-blue-500/10' },
  vendor_frozen: { label: 'تجميد مسوق بالعمولة', icon: UserX, color: 'text-amber-500 bg-amber-500/10' },
  vendor_unfrozen: { label: 'إلغاء تجميد مسوق بالعمولة', icon: UserCheck, color: 'text-blue-500 bg-blue-500/10' },
  vendor_invite_resent: { label: 'إعادة إرسال دعوة', icon: UserPlus, color: 'text-blue-500 bg-blue-500/10' },
  vendor_commission_recorded: { label: 'تسجيل عمولة', icon: CreditCard, color: 'text-emerald-500 bg-emerald-500/10' },
  vendor_commission_cancelled: { label: 'إلغاء عمولة', icon: XCircle, color: 'text-red-500 bg-red-500/10' },
  vendor_payout_rejected: { label: 'رفض طلب سحب', icon: XCircle, color: 'text-red-500 bg-red-500/10' },
  vendor_payout_transferred: { label: 'تحويل لمسوق بالعمولة', icon: CreditCard, color: 'text-violet-500 bg-violet-500/10' },
  vendor_settings_updated: { label: 'إعدادات المسوقين بالعمولة', icon: Settings, color: 'text-slate-500 bg-slate-500/10' },
  vendor_profile_changed: { label: 'المسوق بالعمولة حدّث بياناته', icon: UserCheck, color: 'text-sky-500 bg-sky-500/10' },
  referral_settings_updated: { label: 'إعدادات المروّجين', icon: Settings, color: 'text-slate-500 bg-slate-500/10' },
  referral_program_toggled: { label: 'تشغيل/إيقاف المروّجين', icon: Shield, color: 'text-amber-500 bg-amber-500/10' },
  datasource_killed: { label: 'إيقاف/تفعيل مصدر بيانات', icon: Shield, color: 'text-red-500 bg-red-500/10' },
  datasource_platform_updated: { label: 'إعدادات منصات البيانات', icon: Settings, color: 'text-slate-500 bg-slate-500/10' },
  datasource_security_updated: { label: 'أمان مصادر البيانات', icon: Shield, color: 'text-amber-500 bg-amber-500/10' },
  numbers_pricing_updated: { label: 'نسب مكسب الأرقام', icon: CreditCard, color: 'text-emerald-500 bg-emerald-500/10' },
  numbers_prices_synced: { label: 'تحديث أسعار Twilio', icon: CreditCard, color: 'text-emerald-500 bg-emerald-500/10' },
  numbers_docs_synced: { label: 'تحديث حالة مستندات الأرقام', icon: Shield, color: 'text-sky-500 bg-sky-500/10' },
  numbers_suspended: { label: 'تعليق رقم', icon: Shield, color: 'text-red-500 bg-red-500/10' },
  numbers_reactivated: { label: 'إعادة تفعيل رقم', icon: UserCheck, color: 'text-green-500 bg-green-500/10' },
  numbers_released: { label: 'إلغاء رقم', icon: XCircle, color: 'text-red-500 bg-red-500/10' },
  numbers_ended: { label: 'إنهاء اشتراك رقم', icon: XCircle, color: 'text-red-500 bg-red-500/10' },
  numbers_renewal_settings: { label: 'إعدادات التجديد الشهري', icon: Settings, color: 'text-slate-500 bg-slate-500/10' },
  numbers_doc_opened: { label: 'فتح مستند رقم', icon: Shield, color: 'text-sky-500 bg-sky-500/10' },
  numbers_telnyx_updated: { label: 'إعدادات Telnyx', icon: Settings, color: 'text-slate-500 bg-slate-500/10' },
  'internal_calls.price.update': { label: 'سعر المكالمات الداخلية', icon: CreditCard, color: 'text-emerald-500 bg-emerald-500/10' },
  numbers_gift_credit: { label: 'رصيد اتصالات مجاني', icon: CreditCard, color: 'text-violet-500 bg-violet-500/10' },
  numbers_balance_settings: { label: 'إعدادات رصيد الاتصالات', icon: Settings, color: 'text-slate-500 bg-slate-500/10' },
  numbers_twilio_updated: { label: 'إعدادات Twilio', icon: Settings, color: 'text-slate-500 bg-slate-500/10' },
  numbers_voice_key_updated: { label: 'مفتاح ElevenLabs', icon: Shield, color: 'text-amber-500 bg-amber-500/10' },
  numbers_voice_tested: { label: 'اختبار اتصال ElevenLabs', icon: Bot, color: 'text-sky-500 bg-sky-500/10' },
  numbers_voice_toggled: { label: 'تشغيل/إيقاف المساعد الصوتي', icon: Bot, color: 'text-red-500 bg-red-500/10' },
  numbers_voice_settings_updated: { label: 'إعدادات المساعد الصوتي', icon: Settings, color: 'text-slate-500 bg-slate-500/10' },
  numbers_voice_voice_changed: { label: 'أصوات المساعد الصوتي', icon: Mic, color: 'text-violet-500 bg-violet-500/10' },
  numbers_voice_dialect_toggled: { label: 'لهجات المساعد الصوتي', icon: Mic, color: 'text-violet-500 bg-violet-500/10' },
  numbers_voice_llm_changed: { label: 'نموذج المساعد الصوتي', icon: Bot, color: 'text-emerald-500 bg-emerald-500/10' },
  numbers_voice_synced: { label: 'تحديث أسعار ElevenLabs', icon: CreditCard, color: 'text-emerald-500 bg-emerald-500/10' },
  numbers_voice_client_stopped: { label: 'إيقاف المساعد لعميل', icon: Shield, color: 'text-red-500 bg-red-500/10' },
  numbers_voice_client_resumed: { label: 'إعادة تفعيل المساعد لعميل', icon: UserCheck, color: 'text-green-500 bg-green-500/10' },
  ai_agents_plan_limit_changed: { label: 'حد الموظفين الأذكياء في باقة', icon: Package, color: 'text-violet-500 bg-violet-500/10' },
  ai_agents_service_toggled: { label: 'تشغيل/إيقاف الموظفين الأذكياء', icon: Bot, color: 'text-blue-500 bg-blue-500/10' },
  ai_agents_limits_changed: { label: 'حدود الموظفين الأذكياء', icon: Bot, color: 'text-blue-500 bg-blue-500/10' },
  ai_agents_actions_changed: { label: 'أفعال الموظفين الأذكياء', icon: Bot, color: 'text-blue-500 bg-blue-500/10' },
  ai_agents_policy_changed: { label: 'سياسة أمان الموظفين الأذكياء', icon: Shield, color: 'text-amber-500 bg-amber-500/10' },
  ai_agents_suspended: { label: 'إيقاف موظف ذكي', icon: Shield, color: 'text-red-500 bg-red-500/10' },
  ai_agents_resumed: { label: 'إعادة تفعيل موظف ذكي', icon: UserCheck, color: 'text-green-500 bg-green-500/10' },
  ai_agents_settings_viewed: { label: 'عرض إعدادات موظف ذكي', icon: Eye, color: 'text-slate-500 bg-slate-500/10' },
};

type ActionFilter = 'all' | 'clients' | 'billing' | 'admin' | 'vendors' | 'referrals' | 'datasources' | 'numbers' | 'aiagents' | 'settings';

const filterGroups: Record<ActionFilter, { label: string; actions: ActivityAction[] }> = {
  all: { label: 'الكل', actions: [] },
  clients: { label: 'العملاء', actions: ['client_created', 'client_suspended', 'client_reactivated', 'client_deleted'] },
  billing: { label: 'المالية', actions: ['subscription_created', 'subscription_cancelled', 'invoice_refunded', 'payment_received', 'plan_created', 'plan_updated', 'plan_deleted'] },
  admin: { label: 'المديرون', actions: ['admin_login', 'admin_logout', 'admin_user_added', 'admin_user_removed'] },
  vendors: { label: 'المسوقون بالعمولة', actions: ['vendor_created', 'vendor_updated', 'vendor_frozen', 'vendor_unfrozen', 'vendor_invite_resent', 'vendor_commission_recorded', 'vendor_commission_cancelled', 'vendor_payout_rejected', 'vendor_payout_transferred', 'vendor_settings_updated', 'vendor_profile_changed'] },
  referrals: { label: 'المروّجون', actions: ['referral_settings_updated', 'referral_program_toggled'] },
  datasources: { label: 'مصادر البيانات', actions: ['datasource_killed', 'datasource_platform_updated', 'datasource_security_updated'] },
  numbers: { label: 'الأرقام والاتصالات', actions: ['numbers_pricing_updated', 'numbers_prices_synced', 'numbers_docs_synced', 'numbers_suspended', 'numbers_reactivated', 'numbers_released', 'numbers_ended', 'numbers_renewal_settings', 'numbers_doc_opened', 'numbers_telnyx_updated', 'internal_calls.price.update', 'numbers_gift_credit', 'numbers_balance_settings', 'numbers_twilio_updated', 'numbers_voice_key_updated', 'numbers_voice_tested', 'numbers_voice_toggled', 'numbers_voice_settings_updated', 'numbers_voice_voice_changed', 'numbers_voice_dialect_toggled', 'numbers_voice_llm_changed', 'numbers_voice_synced', 'numbers_voice_client_stopped', 'numbers_voice_client_resumed'] },
  aiagents: { label: 'الموظفون الأذكياء', actions: ['ai_agents_plan_limit_changed', 'ai_agents_service_toggled', 'ai_agents_limits_changed', 'ai_agents_actions_changed', 'ai_agents_policy_changed', 'ai_agents_suspended', 'ai_agents_resumed', 'ai_agents_settings_viewed'] },
  settings: { label: 'الإعدادات', actions: ['settings_updated', 'paymob_updated'] },
};

export default function AdminActivityLog(): JSX.Element {
  const activityLog = useAdminStore((s) => s.activityLog);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<ActionFilter>('all');
  const [dateRange, setDateRange] = useState<{ from: Date; to: Date } | undefined>({
    from: startOfMonth(new Date()),
    to: endOfMonth(new Date()),
  });

  const filtered = useMemo(() => {
    let list = [...activityLog];
    if (dateRange) {
      const from = dateRange.from.getTime();
      const to = dateRange.to.getTime() + 86400000 - 1;
      list = list.filter((e) => {
        const t = Date.parse(e.timestamp);
        return t >= from && t <= to;
      });
    }
    if (filter !== 'all') {
      const actions = filterGroups[filter].actions;
      list = list.filter((e) => actions.includes(e.action));
    }
    if (search.trim()) {
      const q = search.toLowerCase();
      list = list.filter(
        (e) =>
          e.actor.toLowerCase().includes(q) ||
          (e.target?.toLowerCase().includes(q)) ||
          (e.details?.toLowerCase().includes(q))
      );
    }
    return list.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
  }, [activityLog, filter, search, dateRange]);


  return (
    <div className="p-4 lg:p-6 space-y-5">
      <div>
        <h2 className="text-2xl font-bold">سجل النشاط</h2>
        <p className="text-sm text-muted-foreground">تتبع إجراءات فريق الإدارة</p>
      </div>
      <Card>
        <CardHeader className="pb-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <CardTitle className="flex items-center gap-2">
                <Activity className="h-5 w-5 text-primary" />
                سجل النشاط
              </CardTitle>
              <CardDescription className="mt-1">
                تتبع جميع الإجراءات في لوحة الإدارة
              </CardDescription>
            </div>
          </div>
        </CardHeader>
        <CardContent className="pt-0">
          <div className="flex flex-wrap items-center gap-3 mb-4">
            <Input
              placeholder="البحث في سجل النشاط..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="max-w-xs"
            />
            <Select value={filter} onValueChange={(v) => setFilter(v as ActionFilter)}>
              <SelectTrigger className="w-40">
                <Filter className="h-4 w-4 me-2 text-muted-foreground" />
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {Object.entries(filterGroups).map(([key, { label }]) => (
                  <SelectItem key={key} value={key}>{label}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            <DateRangePicker value={dateRange} onChange={setDateRange} />
            <Badge variant="secondary" className="text-xs">
              {filtered.length} سجل
            </Badge>
          </div>

          {filtered.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-16 text-muted-foreground">
              <Activity className="h-12 w-12 mb-3 opacity-20" />
              <p className="text-sm">لا توجد نتائج</p>
            </div>
          ) : (
            <div className="relative">
              <div className="absolute start-[22px] top-0 bottom-0 w-px bg-border/50" />
              <div className="space-y-1">
                {filtered.map((entry) => {
                  const meta = actionMeta[entry.action];
                  const Icon = meta.icon;
                  return (
                    <div
                      key={entry.id}
                      className="relative flex items-start gap-3 py-3 ps-0 pe-2 rounded-lg hover:bg-muted/40 transition-colors"
                    >
                      <div className={cn('relative z-10 flex-shrink-0 flex items-center justify-center h-[44px] w-[44px] rounded-xl', meta.color)}>
                        <Icon className="h-4.5 w-4.5" />
                      </div>
                      <div className="flex-1 min-w-0 pt-0.5">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-sm font-bold text-foreground">{entry.actor}</span>
                          <Badge variant="outline" className="text-[10px] px-1.5 py-0 h-5 font-medium">
                            {meta.label}
                          </Badge>
                        </div>
                        <p className="text-sm text-foreground/80 mt-0.5">
                          {entry.target && <span className="font-medium">{entry.target}</span>}
                          {entry.target && entry.details && ' — '}
                          {entry.details && <span className="text-muted-foreground">{entry.details}</span>}
                          {!entry.target && !entry.details && (
                            <span className="text-muted-foreground">{meta.label}</span>
                          )}
                        </p>
                        <div className="flex items-center gap-3 mt-1">
                          <span className="text-[11px] text-muted-foreground/60">{timeAgo(entry.timestamp)}</span>
                          {entry.ip && (
                            <span className="text-[11px] text-muted-foreground/40 font-mono">{entry.ip}</span>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
