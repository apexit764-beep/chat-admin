import { Navigate, useNavigate, useParams } from 'react-router-dom';
import { Database, Link2, Plug, ShieldCheck, BarChart3 } from 'lucide-react';
import { PERMS, useCan } from '@/store/useDataSourcesStore';
import { cn } from '@/lib/utils';
import { ConnectionsTab } from '@/components/admin/datasources/ConnectionsTab';
import { PlatformsTab } from '@/components/admin/datasources/PlatformsTab';
import { ReportsTab } from '@/components/admin/datasources/ReportsTab';
import { SecurityTab } from '@/components/admin/datasources/SecurityTab';

const TABS = [
  { key: 'connections', path: '/data-sources', label: 'ربطات العملاء', icon: Link2 },
  { key: 'platforms', path: '/data-sources/platforms', label: 'المنصات', icon: Plug },
  { key: 'security', path: '/data-sources/security', label: 'الأمان والتدقيق', icon: ShieldCheck },
  { key: 'reports', path: '/data-sources/reports', label: 'التقارير', icon: BarChart3 },
] as const;

const DESC: Record<string, string> = {
  connections: 'كل ربطات العملاء بالمنصات وAPI الخاص، مع التفاصيل والإيقاف الطارئ',
  platforms: 'المنصات الجاهزة وبيانات تطبيقات OAuth وأنواع البيانات وحقول البحث',
  security: 'حماية الاستدعاءات (SSRF) وحدود الاستدعاء وسجل التدقيق',
  reports: 'نظرة على الاستخدام والأخطاء وعمليات البحث',
};

/** «مصادر البيانات»: the admin side of the client data-sources module */
export default function DataSources(): JSX.Element {
  const { tab } = useParams();
  const navigate = useNavigate();
  const can = useCan();

  const current = tab ?? 'connections';
  if (!TABS.some((t) => t.key === current)) return <Navigate to="/data-sources" replace />;

  if (!can(PERMS.view)) {
    return <div className="p-6 text-center text-sm text-muted-foreground">لا تملك صلاحية عرض مصادر البيانات (integrations.admin.view).</div>;
  }

  return (
    <div className="space-y-4 p-4 lg:p-6 page-fade">
      <div>
        <h2 className="flex items-center gap-2 text-2xl font-bold"><Database className="h-6 w-6 text-primary" />مصادر البيانات</h2>
        <p className="text-sm text-muted-foreground">{DESC[current]}</p>
      </div>

      <div className="flex flex-wrap gap-1.5">
        {TABS.map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => navigate(t.path)}
            className={cn(
              'inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-sm font-semibold',
              current === t.key ? 'border-primary bg-primary text-primary-foreground' : 'bg-card hover:bg-muted',
            )}
          >
            <t.icon className="h-4 w-4" />
            {t.label}
          </button>
        ))}
      </div>

      {current === 'connections' && <ConnectionsTab />}
      {current === 'platforms' && <PlatformsTab />}
      {current === 'security' && <SecurityTab />}
      {current === 'reports' && <ReportsTab />}
    </div>
  );
}
