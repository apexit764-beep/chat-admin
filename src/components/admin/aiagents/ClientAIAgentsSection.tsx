import { useMemo, useState } from 'react';
import { Bot, Eye, Lock, PauseCircle, PlayCircle } from 'lucide-react';
import { Drawer } from '@components/ui';
import { useAdminStore } from '@/store/useAdminStore';
import { useAIBalanceStore } from '@/store/useAIBalanceStore';
import { useUIStore } from '@/store/useUIStore';
import {
  ACTION_LABEL,
  STATUS_LABEL,
  effectiveStatuses,
  planAgentLimit,
  useAIAgentsAdminStore,
  useCanControlAgents,
  type AIAgent,
  type EffectiveStatus,
} from '@/store/useAIAgentsAdminStore';
import { avatarColor, timeAgo } from '@/utils/format';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { ReasonDialog } from '@/components/admin/numbers/shared';

const VARIANT: Record<EffectiveStatus, 'success' | 'secondary' | 'destructive' | 'warning'> = {
  active: 'success',
  paused: 'secondary',
  suspended: 'destructive',
  over_limit: 'warning',
};
const num = (n: number): string => n.toLocaleString('en-US');
const money = (n: number): string => `$${n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

/** «الموظفون الأذكياء» of one client, under the human team in the client's «الفريق» tab */
export function ClientAIAgentsSection({ clientId }: { clientId: string }): JSX.Element {
  const client = useAdminStore((s) => s.clients.find((c) => c.id === clientId));
  const plan = useAdminStore((s) => s.plans.find((p) => p.id === client?.planId));
  const all = useAIAgentsAdminStore((s) => s.agents);
  const settings = useAIAgentsAdminStore((s) => s.settings);
  const suspendAgent = useAIAgentsAdminStore((s) => s.suspendAgent);
  const suspendClient = useAIAgentsAdminStore((s) => s.suspendClient);
  const resumeAgent = useAIAgentsAdminStore((s) => s.resumeAgent);
  const resumeClient = useAIAgentsAdminStore((s) => s.resumeClient);
  const logView = useAIAgentsAdminStore((s) => s.logView);
  const price = useAIBalanceStore((s) => s.settings.pricePerMillion);
  const showToast = useUIStore((s) => s.showToast);
  const canControl = useCanControlAgents();

  const [stopId, setStopId] = useState<string | null>(null);
  const [stopAll, setStopAll] = useState(false);
  const [viewId, setViewId] = useState<string | null>(null);

  const mine = useMemo(() => all.filter((a) => a.clientId === clientId).sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()), [all, clientId]);
  const limit = planAgentLimit(plan);
  const status = useMemo(() => effectiveStatuses(mine, limit), [mine, limit]);
  const stopping = mine.find((a) => a.id === stopId);
  const viewing = mine.find((a) => a.id === viewId);
  const hasSuspended = mine.some((a) => a.status === 'suspended_by_admin');
  const canStopAny = mine.some((a) => a.status !== 'suspended_by_admin');

  const limitText = limit === null ? 'غير محدود' : String(limit);
  const over = limit !== null && mine.length > limit;

  const open = (id: string): void => {
    setViewId(id);
    logView(id);
  };
  const resume = (a: AIAgent): void => {
    const r = resumeAgent(a.id);
    showToast(r.ok ? `تمت إعادة تفعيل «${a.name}»` : r.message ?? 'تعذّرت إعادة التفعيل', r.ok ? 'success' : 'error');
  };
  const resumeAll = (): void => {
    const r = resumeClient(clientId);
    showToast(r.ok ? 'تمت إعادة تفعيل الموظفين الأذكياء الموقوفين' : r.message ?? 'تعذّرت إعادة التفعيل', r.ok ? 'success' : 'error');
  };

  const cost = (a: AIAgent): JSX.Element =>
    a.source === 'qhub_ai' ? (
      <div>
        <span>رصيد AI</span>
        <p className="text-[11px] text-muted-foreground" dir="ltr">{money((a.stats.tokens / 1e6) * price)}</p>
      </div>
    ) : (
      <span className="text-xs text-muted-foreground">API العميل</span>
    );

  const head = ['الاسم', 'المسمى', 'الدور', 'الأقسام', 'القنوات', 'الحالة', 'محادثات الشهر', 'الحل دون تحويل', 'التحويلات', 'ردود الشهر', 'التكلفة', 'آخر نشاط', ''];

  return (
    <Card>
      <CardHeader className="pb-3">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <CardTitle className="flex items-center gap-2 text-base"><Bot className="h-4 w-4 text-primary" />الموظفون الأذكياء</CardTitle>
            <p className="mt-1 text-xs text-muted-foreground">يعملون مثل الموظف البشري بدور وأقسام وقنوات. العميل هو من يضيفهم ويضبط إعداداتهم، والأدمن يراقب ويوقف عند الحاجة.</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant={over ? 'warning' : 'outline'} className="text-xs">{mine.length} من {limitText} حسب الباقة</Badge>
            {hasSuspended && (
              <Button variant="outline" size="sm" className="h-8 gap-1.5 text-xs" disabled={!canControl} onClick={resumeAll}>
                <PlayCircle className="h-3.5 w-3.5" />إعادة تفعيل الكل
              </Button>
            )}
            <Button variant="outline" size="sm" className="h-8 gap-1.5 text-xs text-destructive" disabled={!canControl || !canStopAny} onClick={() => setStopAll(true)}>
              <PauseCircle className="h-3.5 w-3.5" />إيقاف كل الموظفين الأذكياء لهذا العميل
            </Button>
          </div>
        </div>
        {!settings.enabled && <p className="mt-3 rounded-lg border border-warning/40 bg-warning/5 px-3 py-2 text-xs">الخدمة موقوفة لكل العملاء حاليًا. يرى العميل التاب «غير متاح حاليًا».</p>}
        {over && <p className="mt-3 rounded-lg border border-warning/40 bg-warning/5 px-3 py-2 text-xs">عدد الموظفين الأذكياء يتجاوز حد الباقة. الأحدث إضافة متوقفون حتى الترقية، إلا إذا اختار العميل غير ذلك.</p>}
      </CardHeader>
      <CardContent className="p-0">
        {mine.length === 0 ? (
          <p className="p-8 text-center text-sm text-muted-foreground">
            {limit === 0 ? 'باقة هذا العميل لا تشمل الموظفين الأذكياء.' : 'لا يوجد موظفون أذكياء لهذا العميل.'}
          </p>
        ) : (
          <div className="overflow-x-auto">
            <Table className="text-xs [&_td]:px-2 [&_td]:py-2.5 [&_th]:h-10 [&_th]:px-2">
              <TableHeader>
                <TableRow>{head.map((h, i) => <TableHead key={i} className="whitespace-nowrap text-start">{h}</TableHead>)}</TableRow>
              </TableHeader>
              <TableBody>
                {mine.map((a) => {
                  const st = status[a.id];
                  return (
                    <TableRow key={a.id}>
                      <TableCell>
                        <div className="flex items-center gap-2">
                          <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-white ${avatarColor(a.name)}`}><Bot className="h-4 w-4" /></span>
                          <span className="text-sm font-semibold">{a.name}</span>
                        </div>
                      </TableCell>
                      <TableCell className="min-w-[110px]">{a.title}</TableCell>
                      <TableCell className="whitespace-nowrap">{a.role}</TableCell>
                      <TableCell><div className="flex flex-wrap gap-1">{a.departments.map((d) => <Badge key={d} variant="outline" className="text-[10px]">{d}</Badge>)}</div></TableCell>
                      <TableCell>{a.channels}</TableCell>
                      <TableCell>
                        <Badge variant={VARIANT[st]} className="whitespace-nowrap">{STATUS_LABEL[st]}</Badge>
                        {st === 'suspended' && a.statusReason && <p className="mt-1 max-w-[180px] text-[11px] text-destructive">{a.statusReason}</p>}
                      </TableCell>
                      <TableCell dir="ltr">{num(a.stats.conversations)}</TableCell>
                      <TableCell dir="ltr">{a.stats.resolvedPct}%</TableCell>
                      <TableCell dir="ltr">{num(a.stats.handoffs)}</TableCell>
                      <TableCell dir="ltr">{num(a.stats.replies)}</TableCell>
                      <TableCell>{cost(a)}</TableCell>
                      <TableCell className="whitespace-nowrap text-xs text-muted-foreground">{timeAgo(a.lastActivityAt)}</TableCell>
                      <TableCell>
                        <div className="flex flex-col items-stretch gap-1">
                          <Button variant="outline" size="sm" className="h-7 gap-1 px-2 text-[11px]" disabled={!canControl} onClick={() => open(a.id)}><Eye className="h-3 w-3" />عرض</Button>
                          {a.status === 'suspended_by_admin' ? (
                            <Button variant="outline" size="sm" className="h-7 gap-1 px-2 text-[11px]" disabled={!canControl} onClick={() => resume(a)}><PlayCircle className="h-3 w-3" />إعادة التفعيل</Button>
                          ) : (
                            <Button variant="ghost" size="sm" className="h-7 gap-1 px-2 text-[11px] text-destructive" disabled={!canControl} onClick={() => setStopId(a.id)}><PauseCircle className="h-3 w-3" />إيقاف</Button>
                          )}
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
        )}
      </CardContent>

      <ReasonDialog
        open={!!stopping}
        onOpenChange={(o) => !o && setStopId(null)}
        title={`إيقاف الموظف الذكي «${stopping?.name ?? ''}»`}
        description="يرى العميل «موقوف من الإدارة» مع السبب، ولا يستطيع تشغيله بنفسه. محادثاته المفتوحة ترجع لقسمها."
        confirmLabel="تأكيد الإيقاف"
        onConfirm={(reason) => {
          if (!stopping) return;
          const r = suspendAgent(stopping.id, reason);
          showToast(r.ok ? `تم إيقاف «${stopping.name}»` : r.message ?? 'تعذّر الإيقاف', r.ok ? 'success' : 'error');
        }}
      />
      <ReasonDialog
        open={stopAll}
        onOpenChange={setStopAll}
        title="إيقاف كل الموظفين الأذكياء لهذا العميل"
        description="مثلًا للإساءة أو لعدم الدفع. يرى العميل «موقوف من الإدارة» مع السبب، وكل محادثاتهم المفتوحة ترجع لأقسامها."
        confirmLabel="إيقاف الكل"
        onConfirm={(reason) => {
          const r = suspendClient(clientId, reason);
          showToast(r.ok ? 'تم إيقاف الموظفين الأذكياء لهذا العميل' : r.message ?? 'تعذّر الإيقاف', r.ok ? 'success' : 'error');
        }}
      />

      <Drawer open={!!viewing} onClose={() => setViewId(null)} side="end" width="w-[520px] max-w-full" title={viewing ? `إعدادات «${viewing.name}»` : ''}>
        {viewing && (
          <div className="space-y-4">
            <div className="flex items-start gap-2 rounded-lg border bg-muted/30 px-3 py-2 text-xs text-muted-foreground">
              <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <span>للدعم الفني فقط، وللقراءة فقط. لا يمكن تعديل إعدادات العميل من الأدمن، وفتح هذه النافذة يُسجَّل في سجل النشاط.</span>
            </div>
            <div className="flex flex-wrap items-center gap-2 text-sm">
              <Badge variant={VARIANT[status[viewing.id]]}>{STATUS_LABEL[status[viewing.id]]}</Badge>
              <span className="text-muted-foreground">{viewing.title}</span>
              <span className="text-muted-foreground">·</span>
              <span className="text-muted-foreground">{viewing.role}</span>
            </div>
            <section>
              <h4 className="mb-1.5 text-sm font-semibold">التعليمات</h4>
              <p className="whitespace-pre-wrap rounded-lg border bg-card p-3 text-sm leading-relaxed">{viewing.config.instructions}</p>
              <p className="mt-1 text-[11px] text-muted-foreground" dir="ltr">{viewing.config.instructions.length} / {settings.limits.maxPromptChars}</p>
            </section>
            <section>
              <h4 className="mb-1.5 text-sm font-semibold">الأفعال المفعّلة</h4>
              <div className="flex flex-wrap gap-1.5">
                {viewing.config.actions.map((k) => (
                  <Badge key={k} variant={settings.actions[k] ? 'secondary' : 'outline'} className={settings.actions[k] ? '' : 'line-through opacity-60'}>
                    {ACTION_LABEL[k]}{settings.actions[k] ? '' : ' (مقفل من الإدارة)'}
                  </Badge>
                ))}
              </div>
            </section>
            <section>
              <h4 className="mb-1.5 text-sm font-semibold">قواعد التحويل</h4>
              <ul className="list-disc space-y-1 ps-5 text-sm">{viewing.config.handoffRules.map((r) => <li key={r}>{r}</li>)}</ul>
            </section>
            <section>
              <h4 className="mb-1.5 text-sm font-semibold">مصادر المعرفة</h4>
              <div className="flex flex-wrap gap-1.5">{viewing.config.knowledge.map((k) => <Badge key={k} variant="outline">{k}</Badge>)}</div>
            </section>
          </div>
        )}
      </Drawer>
    </Card>
  );
}
