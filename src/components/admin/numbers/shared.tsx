import { useEffect, useState } from 'react';
import { useAdminStore } from '@/store/useAdminStore';
import { STATUS_LABEL, type NumberStatus } from '@/store/useNumbersAdminStore';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { FieldHint } from '@/components/ui/field-hint';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';

export const fmtNum = (n: number): string => n.toLocaleString('en-US');

export function useClientName(): (id: string) => string {
  const clients = useAdminStore((s) => s.clients);
  return (id) => clients.find((c) => c.id === id)?.companyName ?? '—';
}

const VARIANT: Record<NumberStatus, 'success' | 'warning' | 'secondary' | 'destructive' | 'default'> = {
  active: 'success',
  pending_docs: 'warning',
  in_review: 'default',
  pending_payment: 'warning',
  payment_failed: 'destructive',
  ended: 'secondary',
};
export function NumStatus({ status }: { status: NumberStatus }): JSX.Element {
  return <Badge variant={VARIANT[status]}>{STATUS_LABEL[status]}</Badge>;
}

/** a number the admin types in: keeps what is being typed («0.») while reporting valid numbers upward */
export function NumField({
  value,
  onChange,
  nullable = false,
  placeholder,
  suffix,
  className = 'w-24',
  disabled,
}: {
  value: number | null;
  onChange: (v: number | null) => void;
  /** empty means «use the default» */
  nullable?: boolean;
  placeholder?: string;
  suffix?: string;
  className?: string;
  disabled?: boolean;
}): JSX.Element {
  const [text, setText] = useState(value === null ? '' : String(value));
  useEffect(() => {
    const cur = text.trim() === '' ? null : Number(text);
    if (cur !== value && !(Number.isNaN(cur) && value === null)) setText(value === null ? '' : String(value));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);

  return (
    <div className={`relative ${className}`}>
      <Input
        dir="ltr"
        inputMode="decimal"
        disabled={disabled}
        className={`h-8 text-sm ${suffix ? 'pe-7' : ''}`}
        value={text}
        placeholder={placeholder}
        onChange={(e) => {
          const t = e.target.value.replace(/[^\d.]/g, '');
          setText(t);
          if (t.trim() === '') return nullable ? onChange(null) : undefined;
          const n = Number(t);
          if (Number.isFinite(n)) onChange(n);
        }}
        onBlur={() => setText(value === null ? '' : String(value))}
      />
      {suffix && <span className="pointer-events-none absolute inset-y-0 end-2 flex items-center text-[11px] text-muted-foreground">{suffix}</span>}
    </div>
  );
}

/** an action that needs a written reason (suspend, release, reject, free credit...) */
export function ReasonDialog({
  open,
  onOpenChange,
  title,
  description,
  confirmLabel,
  destructive = true,
  amount,
  onConfirm,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  title: string;
  description?: React.ReactNode;
  confirmLabel: string;
  destructive?: boolean;
  /** when set, an amount field (USD) is asked as well */
  amount?: { label: string; max: number };
  onConfirm: (reason: string, amount?: number) => void;
}): JSX.Element {
  const [reason, setReason] = useState('');
  const [amt, setAmt] = useState('');
  const [err, setErr] = useState('');
  const close = (o: boolean): void => {
    if (!o) {
      setReason('');
      setAmt('');
      setErr('');
    }
    onOpenChange(o);
  };
  const submit = (): void => {
    if (reason.trim().length < 5) return setErr('السبب إجباري (5 أحرف على الأقل)');
    if (amount) {
      const n = Number(amt);
      if (!Number.isFinite(n) || n <= 0) return setErr('المبلغ يجب أن يكون أكبر من صفر');
      if (n > amount.max) return setErr(`المبلغ لا يتجاوز $${amount.max}`);
      onConfirm(reason.trim(), Math.round(n * 100) / 100);
    } else onConfirm(reason.trim());
    close(false);
  };
  return (
    <Dialog open={open} onOpenChange={close}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          {description && <DialogDescription>{description}</DialogDescription>}
        </DialogHeader>
        <div className="space-y-3">
          {amount && (
            <div className="space-y-1.5">
              <Label>{amount.label} *</Label>
              <Input dir="ltr" inputMode="decimal" className="max-w-[180px]" value={amt} onChange={(e) => { setAmt(e.target.value.replace(/[^\d.]/g, '')); setErr(''); }} />
            </div>
          )}
          <div className="space-y-1.5">
            <Label>السبب *</Label>
            <Textarea rows={3} value={reason} onChange={(e) => { setReason(e.target.value); setErr(''); }} />
            {err ? <p className="text-xs text-destructive">{err}</p> : <FieldHint>مطلوب. يُسجَّل في سجل النشاط.</FieldHint>}
          </div>
        </div>
        <DialogFooter className="gap-2 sm:gap-0">
          <Button variant="outline" onClick={() => close(false)}>إلغاء</Button>
          <Button variant={destructive ? 'destructive' : 'default'} onClick={submit}>{confirmLabel}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
