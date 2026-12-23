import { useState } from 'react';
import { Bot, Save } from 'lucide-react';
import { useConfirm } from '@components/ui';
import { useUIStore } from '@/store/useUIStore';
import {
  AGENT_ACTIONS,
  useAIAgentsAdminStore,
  useCanControlAgents,
  type AgentAction,
  type AgentLimits,
} from '@/store/useAIAgentsAdminStore';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import { FieldHint } from '@/components/ui/field-hint';
import { Label } from '@/components/ui/label';
import { Separator } from '@/components/ui/separator';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import { NumField } from '@/components/admin/numbers/shared';

/** «إعدادات المساعد الذكي» ← «الموظفون الأذكياء»: the switch, the global limits, the actions and the safety policy */
export function AIAgentsSettingsTab(): JSX.Element {
  const settings = useAIAgentsAdminStore((s) => s.settings);
  const agents = useAIAgentsAdminStore((s) => s.agents);
  const setEnabled = useAIAgentsAdminStore((s) => s.setEnabled);
  const saveLimits = useAIAgentsAdminStore((s) => s.saveLimits);
  const saveActions = useAIAgentsAdminStore((s) => s.saveActions);
  const savePolicy = useAIAgentsAdminStore((s) => s.savePolicy);
  const showToast = useUIStore((s) => s.showToast);
  const { confirm } = useConfirm();
  const can = useCanControlAgents();

  const [limits, setLimits] = useState<AgentLimits>(settings.limits);
  const [actions, setActions] = useState<Record<AgentAction, boolean>>(settings.actions);
  const [policy, setPolicy] = useState(settings.securityPolicy);
  const [seen, setSeen] = useState(settings);
  // a save replaces the stored settings: the form follows them
  if (seen !== settings) {
    setSeen(settings);
    setLimits(settings.limits);
    setActions(settings.actions);
    setPolicy(settings.securityPolicy);
  }
  const dirty = JSON.stringify([limits, actions, policy.trim()]) !== JSON.stringify([settings.limits, settings.actions, settings.securityPolicy]);

  const toggle = async (on: boolean): Promise<void> => {
    if (!on) {
      const live = agents.filter((a) => a.status === 'active');
      const clients = new Set(live.map((a) => a.clientId)).size;
      const ok = await confirm({
        title: 'إيقاف الموظفين الأذكياء لكل العملاء؟',
        message: (
          <span>
            سيتأثر <b>{live.length}</b> موظفًا ذكيًا عند <b>{clients}</b> عميلًا. يرى العميل التاب «غير متاح حاليًا»، وكل المحادثات المسندة لموظفين أذكياء ترجع لأقسامها.
          </span>
        ),
        confirmText: 'إيقاف الخدمة',
        variant: 'danger',
      });
      if (!ok) return;
    }
    setEnabled(on);
    showToast(on ? 'تم تشغيل الموظفين الأذكياء للعملاء' : 'تم إيقاف الموظفين الأذكياء لكل العملاء');
  };

  const save = (): void => {
    const results = [saveLimits(limits), saveActions(actions), savePolicy(policy)];
    const bad = results.find((r) => !r.ok);
    if (bad) return showToast(bad.message ?? 'تعذّر الحفظ', 'error');
    showToast('تم حفظ إعدادات الموظفين الأذكياء');
  };

  const setLimit = (k: keyof AgentLimits, v: number | null): void => setLimits((l) => ({ ...l, [k]: v ?? 0 }));

  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center gap-2 text-base"><Bot className="h-4 w-4 text-primary" />الموظفون الأذكياء</CardTitle>
        <p className="text-xs text-muted-foreground">موظفون بالذكاء الاصطناعي يضيفهم العميل إلى فريقه، ويعملون مثل الموظف البشري. منفصلون عن المساعد الذكي العام. العدد المسموح يُحدَّد لكل باقة من صفحة الباقات.</p>
      </CardHeader>
      <CardContent className="space-y-6">
        <div className="flex items-center justify-between gap-3 rounded-lg border px-4 py-3">
          <div>
            <p className="text-sm font-semibold">الموظفون الأذكياء متاحون للعملاء</p>
            <p className="text-xs text-muted-foreground">{settings.enabled ? 'العملاء المسموح لهم حسب باقتهم يرون التاب ويضيفون موظفين أذكياء.' : 'متوقف: التاب «غير متاح حاليًا»، والمحادثات المسندة لموظفين أذكياء ترجع لأقسامها.'}</p>
          </div>
          <Switch checked={settings.enabled} disabled={!can} onCheckedChange={toggle} aria-label="الموظفون الأذكياء متاحون للعملاء" />
        </div>

        <section>
          <h4 className="mb-3 text-sm font-semibold">حدود عامة لكل موظف ذكي</h4>
          <div className="flex flex-wrap items-end gap-5">
            <div className="space-y-1.5">
              <Label>أقصى طول للتعليمات (حرف)</Label>
              <NumField value={limits.maxPromptChars} className="w-32" disabled={!can} onChange={(v) => setLimit('maxPromptChars', v)} />
            </div>
            <div className="space-y-1.5">
              <Label>أقصى محادثات متزامنة</Label>
              <NumField value={limits.maxConcurrent} className="w-32" disabled={!can} onChange={(v) => setLimit('maxConcurrent', v)} />
            </div>
            <div className="space-y-1.5">
              <Label>أقصى حد ردود يومي يضعه العميل</Label>
              <NumField value={limits.maxDailyReplies} className="w-32" disabled={!can} onChange={(v) => setLimit('maxDailyReplies', v)} />
            </div>
          </div>
          <FieldHint>الافتراضي: 4000 حرف، و200 محادثة متزامنة، و2000 رد يوميًا.</FieldHint>
        </section>

        <Separator />

        <section>
          <h4 className="mb-1 text-sm font-semibold">الأفعال المتاحة للعملاء</h4>
          <p className="mb-3 text-xs text-muted-foreground">الفعل الذي تقفله يختفي من عند كل العملاء.</p>
          <div className="grid gap-x-6 gap-y-2.5 sm:grid-cols-2 lg:grid-cols-3">
            {AGENT_ACTIONS.map((a) => (
              <label key={a.key} className="flex cursor-pointer items-start gap-2 text-sm">
                <Checkbox className="mt-0.5" checked={actions[a.key]} disabled={!can} onCheckedChange={(c) => setActions((x) => ({ ...x, [a.key]: c === true }))} aria-label={a.label} />
                <span>
                  {a.label}
                  {a.hint && <span className="block text-[11px] text-muted-foreground">{a.hint}</span>}
                </span>
              </label>
            ))}
          </div>
        </section>

        <Separator />

        <section className="space-y-1.5">
          <h4 className="text-sm font-semibold">سياسة الأمان</h4>
          <Textarea rows={3} value={policy} disabled={!can} onChange={(e) => setPolicy(e.target.value)} aria-label="سياسة الأمان" />
          <FieldHint>تُضاف إلى تعليمات كل موظف ذكي، ولا تظهر للعميل ولا يستطيع تعديلها.</FieldHint>
        </section>

        <Button className="gap-2" disabled={!can || !dirty} onClick={save}><Save className="h-4 w-4" />حفظ</Button>
      </CardContent>
    </Card>
  );
}
