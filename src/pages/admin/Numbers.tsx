import { Navigate, useNavigate, useParams } from 'react-router-dom';
import { BarChart3, Banknote, Bot, ClipboardCheck, Hash, PhoneCall, Settings, Wallet } from 'lucide-react';
import { PERMS, useCan, useNumbersAdminStore } from '@/store/useNumbersAdminStore';
import { cn } from '@/lib/utils';
import { BalancesTab } from '@/components/admin/numbers/BalancesTab';
import { ClientsTab } from '@/components/admin/numbers/ClientsTab';
import { PricingTab } from '@/components/admin/numbers/PricingTab';
import { ReportsTab } from '@/components/admin/numbers/ReportsTab';
import { ReviewTab } from '@/components/admin/numbers/ReviewTab';
import { TelnyxTab } from '@/components/admin/numbers/TelnyxTab';
import { TwilioTab } from '@/components/admin/numbers/TwilioTab';
import { UsageTab } from '@/components/admin/numbers/UsageTab';
import { VoiceAiTab } from '@/components/admin/numbers/VoiceAiTab';

const TABS = [
  { key: 'pricing', path: '/numbers', label: 'الأسعار والمكسب', icon: Banknote },
  { key: 'clients', path: '/numbers/clients', label: 'العملاء', icon: Hash },
  { key: 'review', path: '/numbers/review', label: 'حالة المستندات', icon: ClipboardCheck },
  { key: 'usage', path: '/numbers/usage', label: 'المكالمات والرسائل', icon: PhoneCall },
  { key: 'balances', path: '/numbers/balances', label: 'الأرصدة', icon: Wallet },
  { key: 'reports', path: '/numbers/reports', label: 'التقارير', icon: BarChart3 },
  { key: 'twilio', path: '/numbers/twilio', label: 'Twilio', icon: Settings },
  { key: 'telnyx', path: '/numbers/telnyx', label: 'Telnyx', icon: Settings },
  { key: 'voice-ai', path: '/numbers/voice-ai', label: 'المساعد الصوتي', icon: Bot },
] as const;

const DESC: Record<string, string> = {
  pricing: 'أسعار الدول وأنواع الأرقام والمكالمات والرسائل والتسجيل، والتجديد الشهري، وسعر المكالمات الداخلية. كل ما هنا يقرؤه العميل',
  clients: 'صف لكل عميل ببياناته العامة، وبزر «عرض الأرقام» ترى أرقامه وحالتها ومن يرد عليها',
  review: 'حالة مستندات الأرقام التي يراجعها المزوّد (متابعة فقط)',
  usage: 'المكالمات والرسائل بتكلفة المزوّد وسعر العميل وربحك من كل عملية',
  balances: 'رصيد كل رقم، وإعدادات الشحن، والرصيد المجاني للرقم',
  reports: 'الإيراد والتكلفة والربح حسب الشهر والدولة والعميل',
  twilio: 'حساب Twilio وروابط Webhook. الإدارة فقط، بدون اتصال أو إرسال',
  telnyx: 'حساب Telnyx (مزوّد الدول العربية) ومعرّفاته وروابط Webhook. الإدارة فقط',
  'voice-ai': 'ربط حساب ElevenLabs، واللهجات والصوت المتاح للعملاء، وسعر الدقيقة، وحدود الاستخدام',
};

/** «الأرقام والاتصالات»: the admin side of the client numbers feature (management only, no calling) */
export default function Numbers(): JSX.Element {
  const { tab } = useParams();
  const navigate = useNavigate();
  const can = useCan();
  const queue = useNumbersAdminStore((s) => s.docRecords.filter((d) => d.status === 'in_review').length);

  const current = tab ?? 'pricing';
  if (!TABS.some((t) => t.key === current)) return <Navigate to="/numbers" replace />;
  if (!can(PERMS.view)) return <div className="p-6 text-center text-sm text-muted-foreground">لا تملك صلاحية عرض الأرقام والاتصالات (numbers.admin.view).</div>;

  return (
    <div className="space-y-4 p-4 lg:p-6 page-fade">
      <div>
        <h2 className="flex items-center gap-2 text-2xl font-bold"><PhoneCall className="h-6 w-6 text-primary" />الأرقام والاتصالات</h2>
        <p className="text-sm text-muted-foreground">{DESC[current]}</p>
      </div>
      <div className="flex flex-wrap gap-1.5">
        {TABS.map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => navigate(t.path)}
            className={cn('inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-sm font-semibold', current === t.key ? 'border-primary bg-primary text-primary-foreground' : 'bg-card hover:bg-muted')}
          >
            <t.icon className="h-4 w-4" />
            {t.label}
            {t.key === 'review' && queue > 0 && <span className={cn('rounded-full px-1.5 text-[11px]', current === t.key ? 'bg-white/25' : 'bg-warning/20 text-warning')}>{queue}</span>}
          </button>
        ))}
      </div>
      {current === 'pricing' && <PricingTab />}
      {current === 'clients' && <ClientsTab />}
      {current === 'review' && <ReviewTab />}
      {current === 'usage' && <UsageTab />}
      {current === 'balances' && <BalancesTab />}
      {current === 'reports' && <ReportsTab />}
      {current === 'twilio' && <TwilioTab />}
      {current === 'telnyx' && <TelnyxTab />}
      {current === 'voice-ai' && <VoiceAiTab />}
    </div>
  );
}
