import { useState } from 'react';
import { PhoneCall, Save } from 'lucide-react';
import { useUIStore } from '@/store/useUIStore';
import { INTERNAL_PRICE_ERROR, PERMS, internalPriceOk, usd, useCan, useNumbersAdminStore } from '@/store/useNumbersAdminStore';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { FieldHint } from '@/components/ui/field-hint';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

/** «المكالمات الداخلية»: the optional monthly subscription of the calls between employees (paid by the client from the card) */
export function InternalCallsCard(): JSX.Element {
  const internal = useNumbersAdminStore((s) => s.internalCalls);
  const save = useNumbersAdminStore((s) => s.setInternalCallsPrice);
  const showToast = useUIStore((s) => s.showToast);
  const canEdit = useCan()(PERMS.pricing);

  const [text, setText] = useState(String(internal.monthlyUsd));
  const [seen, setSeen] = useState(internal.monthlyUsd);
  if (seen !== internal.monthlyUsd) {
    setSeen(internal.monthlyUsd);
    setText(String(internal.monthlyUsd));
  }

  const value = Number(text);
  const valid = text.trim() !== '' && internalPriceOk(value);
  const unchanged = valid && value === internal.monthlyUsd;

  const onSave = (): void => {
    if (!valid) return;
    const r = save(value);
    if (!r.ok) return showToast(r.message ?? INTERNAL_PRICE_ERROR, 'error');
    showToast('تم حفظ سعر المكالمات الداخلية');
  };

  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center gap-2 text-base"><PhoneCall className="h-4 w-4 text-primary" />المكالمات الداخلية</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="flex flex-wrap items-start gap-6">
          <div className="space-y-1.5">
            <Label htmlFor="internal-monthly">الاشتراك الشهري ($)</Label>
            <Input
              id="internal-monthly"
              dir="ltr"
              inputMode="decimal"
              disabled={!canEdit}
              className={`h-9 w-36 ${valid ? '' : 'border-destructive focus-visible:ring-destructive'}`}
              value={text}
              aria-invalid={!valid}
              onChange={(e) => setText(e.target.value.replace(/[^\d.]/g, ''))}
            />
            {!valid && <p className="text-xs text-destructive">{INTERNAL_PRICE_ERROR}</p>}
          </div>
          <div className="space-y-1.5">
            <Label>تكلفة TURN (لكل GB)</Label>
            <div className="flex h-9 items-center gap-2 rounded-md border bg-muted/30 px-3 text-sm">
              <b dir="ltr">{usd(internal.turnCostPerGbUsd)}</b>
              <span className="text-xs text-muted-foreground">Twilio · أوروبا</span>
            </div>
          </div>
        </div>
        <FieldHint>يدفعه العميل مقدّمًا من بطاقته كل شهر إذا فعّل المكالمات الداخلية. التكلفة الفعلية بيانات TURN فقط (حوالي 1 GB لكل 1,000 دقيقة تمر عبره)، ومعظم المكالمات تتصل مباشرة ولا تُحسب.</FieldHint>
        <div className="space-y-1.5">
          <Button size="sm" className="h-9 gap-1.5" disabled={!canEdit || !valid || unchanged} onClick={onSave}>
            <Save className="h-4 w-4" />
            حفظ
          </Button>
          <p className="text-xs text-muted-foreground">يطبّق على التجديد القادم لكل عميل، والشهر المدفوع لا يتغير.</p>
        </div>
      </CardContent>
    </Card>
  );
}
