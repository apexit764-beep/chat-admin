import { useRef, useState } from 'react';
import { Copy, Mic, Pause, Pencil, Play, Plus, Search, Trash2 } from 'lucide-react';
import { useConfirm } from '@components/ui';
import { useUIStore } from '@/store/useUIStore';
import { PERMS, isLastVisibleVoice, lastVisibleVoiceMessage, useCan, useNumbersAdminStore } from '@/store/useNumbersAdminStore';
import { BILAL, DIALECTS, DIALECT_HINT, DIALECT_LABEL, GENDER_LABEL, VOICE_LIBRARY, type Dialect, type Gender, type LibraryVoice, type VoiceItem } from '@/store/voiceAiData';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { FieldHint } from '@/components/ui/field-hint';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Textarea } from '@/components/ui/textarea';

/** plays a sample: the browser's speech synthesis when it exists, otherwise a short simulated playback (mock) */
function useSamplePlayer(): { playing: string | null; toggle: (id: string, text: string) => void } {
  const [playing, setPlaying] = useState<string | null>(null);
  const timer = useRef<number | null>(null);
  const stop = (): void => {
    if (timer.current !== null) window.clearTimeout(timer.current);
    timer.current = null;
    try { window.speechSynthesis?.cancel(); } catch { /* no speech synthesis here */ }
    setPlaying(null);
  };
  const toggle = (id: string, text: string): void => {
    if (playing === id) return stop();
    stop();
    setPlaying(id);
    try {
      if (typeof window.speechSynthesis !== 'undefined' && typeof SpeechSynthesisUtterance !== 'undefined') {
        const u = new SpeechSynthesisUtterance(text);
        u.lang = 'ar';
        u.onend = () => setPlaying((p) => (p === id ? null : p));
        window.speechSynthesis.speak(u);
      }
    } catch { /* fall back to the timer below */ }
    timer.current = window.setTimeout(() => setPlaying((p) => (p === id ? null : p)), 3500);
  };
  return { playing, toggle };
}

interface FormState {
  name: string;
  gender: Gender;
  dialect: Dialect;
  sampleText: string;
}

const short = (id: string): string => (id.length > 14 ? `${id.slice(0, 11)}…${id.slice(-3)}` : id);

export function VoiceVoicesCard(): JSX.Element {
  const voice = useNumbersAdminStore((s) => s.voiceAi);
  const setDialect = useNumbersAdminStore((s) => s.voiceSetDialect);
  const addVoice = useNumbersAdminStore((s) => s.voiceAddVoice);
  const updateVoice = useNumbersAdminStore((s) => s.voiceUpdateVoice);
  const setVisible = useNumbersAdminStore((s) => s.voiceSetVisible);
  const removeVoice = useNumbersAdminStore((s) => s.voiceRemove);
  const setDefault = useNumbersAdminStore((s) => s.voiceSetDefault);
  const showToast = useUIStore((s) => s.showToast);
  const { confirm } = useConfirm();
  const canEdit = useCan()(PERMS.voice);
  const player = useSamplePlayer();

  const [addOpen, setAddOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [picked, setPicked] = useState<LibraryVoice | null>(null);
  const [editing, setEditing] = useState<VoiceItem | null>(null);
  const [form, setForm] = useState<FormState>({ name: '', gender: 'female', dialect: DIALECTS[0], sampleText: '' });
  const [err, setErr] = useState('');

  const copy = async (v: string): Promise<void> => {
    try { await navigator.clipboard.writeText(v); showToast('تم النسخ'); } catch { showToast('تعذّر النسخ', 'error'); }
  };

  const closeAll = (): void => { setAddOpen(false); setEditing(null); setPicked(null); setQuery(''); setErr(''); };

  const openAdd = (): void => { closeAll(); setAddOpen(true); };
  const pick = (l: LibraryVoice): void => {
    setPicked(l);
    setErr('');
    setForm({ name: l.name, gender: l.gender, dialect: l.dialect, sampleText: 'مرحبًا بك، معك المساعد الصوتي. كيف أقدر أساعدك اليوم؟' });
  };
  const openEdit = (v: VoiceItem): void => { closeAll(); setEditing(v); setForm({ name: v.name, gender: v.gender, dialect: v.dialect, sampleText: v.sampleText }); };

  const saveAdd = (): void => {
    if (!picked) return;
    const r = addVoice(picked, form);
    if (!r.ok) return setErr(r.message ?? 'تعذّرت الإضافة');
    showToast(`تمت إضافة الصوت «${form.name.trim()}»`);
    closeAll();
  };
  const saveEdit = (): void => {
    if (!editing) return;
    const r = updateVoice(editing.id, form);
    if (!r.ok) return setErr(r.message ?? 'تعذّر الحفظ');
    showToast('تم حفظ الصوت');
    closeAll();
  };

  const toggleDialect = (d: Dialect, on: boolean): void => {
    const r = setDialect(d, on);
    if (!r.ok) showToast(r.message ?? 'تعذّر التغيير', 'error');
    else showToast(on ? `تم تفعيل اللهجة ${DIALECT_LABEL[d]}` : `تم إيقاف اللهجة ${DIALECT_LABEL[d]}`);
  };

  const toggleVisible = async (v: VoiceItem, visible: boolean): Promise<void> => {
    if (!visible && isLastVisibleVoice(voice.voices, voice.dialects, v)) return showToast(lastVisibleVoiceMessage(v.dialect), 'error');
    if (!visible && v.clients > 0) {
      const ok = await confirm({
        title: `إخفاء الصوت «${v.name}»؟`,
        message: `${v.clients} عميل يستخدم هذا الصوت، وسيتحوّلون إلى الصوت الافتراضي للهجة ${DIALECT_LABEL[v.dialect]}.`,
        confirmText: 'إخفاء',
        variant: 'warning',
      });
      if (!ok) return;
    }
    const r = setVisible(v.id, visible);
    showToast(r.ok ? (visible ? 'الصوت ظاهر للعملاء' : 'تم إخفاء الصوت') : r.message ?? 'تعذّر التغيير', r.ok ? 'success' : 'error');
  };

  const remove = async (v: VoiceItem): Promise<void> => {
    if (isLastVisibleVoice(voice.voices, voice.dialects, v)) return showToast(lastVisibleVoiceMessage(v.dialect), 'error');
    const ok = await confirm({
      title: `إزالة الصوت «${v.name}»؟`,
      message: v.clients > 0 ? `${v.clients} عميل يستخدم هذا الصوت، وسيتحوّلون إلى الصوت الافتراضي للهجة ${DIALECT_LABEL[v.dialect]}.` : 'لن يظهر هذا الصوت للعملاء بعد الآن.',
      confirmText: 'إزالة',
      variant: 'danger',
    });
    if (!ok) return;
    const r = removeVoice(v.id);
    showToast(r.ok ? 'تمت إزالة الصوت' : r.message ?? 'تعذّرت الإزالة', r.ok ? 'success' : 'error');
  };

  const makeDefault = (v: VoiceItem): void => {
    const r = setDefault(v.id);
    if (!r.ok) showToast(r.message ?? 'تعذّر التغيير', 'error');
    else showToast(`«${v.name}» هو الصوت الافتراضي للهجة ${DIALECT_LABEL[v.dialect]}`);
  };

  const lib = VOICE_LIBRARY.filter((l) => {
    const q = query.trim().toLowerCase();
    if (!q) return true;
    return `${l.name} ${l.language} ${DIALECT_LABEL[l.dialect]} ${GENDER_LABEL[l.gender]}`.toLowerCase().includes(q);
  });

  const formFields = (
    <div className="space-y-3">
      <div className="space-y-1.5">
        <Label>الاسم الظاهر للعميل</Label>
        <Input value={form.name} onChange={(e) => { setForm((f) => ({ ...f, name: e.target.value })); setErr(''); }} placeholder="مثال: ليلى" />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div className="space-y-1.5">
          <Label>النوع</Label>
          <Select value={form.gender} onValueChange={(v) => setForm((f) => ({ ...f, gender: v as Gender }))}>
            <SelectTrigger><SelectValue /></SelectTrigger>
            <SelectContent>{(Object.keys(GENDER_LABEL) as Gender[]).map((g) => <SelectItem key={g} value={g}>{GENDER_LABEL[g]}</SelectItem>)}</SelectContent>
          </Select>
        </div>
        <div className="space-y-1.5">
          <Label>اللهجة</Label>
          <Select value={form.dialect} onValueChange={(v) => { setForm((f) => ({ ...f, dialect: v as Dialect })); setErr(''); }}>
            <SelectTrigger><SelectValue /></SelectTrigger>
            <SelectContent>{DIALECTS.map((d) => <SelectItem key={d} value={d}>{DIALECT_LABEL[d]}</SelectItem>)}</SelectContent>
          </Select>
        </div>
      </div>
      <div className="space-y-1.5">
        <Label>عيّنة الترحيب</Label>
        <Textarea rows={3} value={form.sampleText} onChange={(e) => { setForm((f) => ({ ...f, sampleText: e.target.value })); setErr(''); }} />
        <FieldHint>نص قصير تُصنع منه العيّنة التي يسمعها العميل عند اختيار الصوت.</FieldHint>
      </div>
      {err && <p className="text-xs text-destructive">{err}</p>}
    </div>
  );

  return (
    <Card>
      <CardHeader className="pb-3">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <CardTitle className="flex items-center gap-2 text-base"><Mic className="h-4 w-4 text-primary" />الأصوات المتاحة للعملاء</CardTitle>
            <p className="mt-1 text-xs text-muted-foreground">العميل يرى حاليًا صوتًا واحدًا فقط: «{BILAL.name}» (رجالي)، وهو الافتراضي في كل اللهجات. الأصوات الأخرى مخفية، ويمكنك إضافة صوت وإظهاره لاحقًا. لكل لهجة مفعّلة صوت ظاهر واحد على الأقل، وواحد منها افتراضي.</p>
          </div>
          <Button size="sm" className="h-9 gap-1.5" disabled={!canEdit} onClick={openAdd}>
            <Plus className="h-4 w-4" />
            إضافة صوت من ElevenLabs
          </Button>
        </div>
        <div className="mt-3 rounded-lg border bg-muted/30 px-3 py-2 text-xs" dir="rtl">
          <p className="mb-1 font-medium">بيانات صوت «{BILAL.name}» (للأدمن فقط، لا تظهر للعميل)</p>
          <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-muted-foreground">
            <span className="flex items-center gap-1">ElevenLabs Voice ID: <code dir="ltr" className="text-foreground">{BILAL.voiceId}</code>
              <Button variant="ghost" size="icon" className="h-6 w-6" aria-label="نسخ Voice ID" onClick={() => copy(BILAL.voiceId)}><Copy className="h-3 w-3" /></Button>
            </span>
            <span>الموديل: <code dir="ltr" className="text-foreground">{BILAL.model}</code></span>
            <span dir="ltr">{BILAL.description}</span>
          </div>
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-2" aria-label="اللهجات المتاحة">
          <span className="text-xs text-muted-foreground">اللهجات المتاحة للعملاء:</span>
          {DIALECTS.map((d) => (
            <label key={d} className={`inline-flex items-center gap-2 rounded-full border px-3 py-1 text-sm ${voice.dialects[d] ? 'border-primary/40 bg-primary/5 text-primary' : 'text-muted-foreground'}`}>
              <span title={DIALECT_HINT[d]}>{DIALECT_LABEL[d]}{d === DIALECTS[0] && <span className="ms-1 text-[11px] opacity-70">(الافتراضية)</span>}</span>
              <Switch checked={voice.dialects[d]} disabled={!canEdit} onCheckedChange={(on) => toggleDialect(d, on)} aria-label={`لهجة ${DIALECT_LABEL[d]}`} />
            </label>
          ))}
        </div>
        {DIALECTS.some((d) => DIALECT_HINT[d]) && (
          <ul className="mt-2 space-y-0.5 text-xs text-muted-foreground">
            {DIALECTS.filter((d) => DIALECT_HINT[d]).map((d) => <li key={d}><b className="text-foreground">{DIALECT_LABEL[d]}:</b> {DIALECT_HINT[d]}</li>)}
          </ul>
        )}
      </CardHeader>
      <CardContent className="p-0">
        <Table>
          <TableHeader>
            <TableRow>
              {['الاسم الظاهر للعميل', 'النوع', 'اللهجة', 'Voice ID', 'عيّنة', 'افتراضي للهجة', 'ظاهر للعملاء', 'عدد العملاء', 'الإجراءات'].map((h) => <TableHead key={h} className="text-start">{h}</TableHead>)}
            </TableRow>
          </TableHeader>
          <TableBody>
            {voice.voices.map((v) => (
              <TableRow key={v.id} className={!v.visible ? 'opacity-60' : ''}>
                <TableCell className="font-semibold">
                  {v.name}
                  {!v.visible && <Badge variant="secondary" className="ms-2 text-[11px] font-normal">مخفي عن العملاء</Badge>}
                </TableCell>
                <TableCell><Badge variant="outline">{GENDER_LABEL[v.gender]}</Badge></TableCell>
                <TableCell>
                  <Badge variant={voice.dialects[v.dialect] ? 'secondary' : 'outline'}>{DIALECT_LABEL[v.dialect]}</Badge>
                </TableCell>
                <TableCell>
                  <div className="flex items-center gap-1" dir="ltr">
                    <code className="text-xs">{short(v.voiceId)}</code>
                    <Button variant="ghost" size="icon" className="h-7 w-7" aria-label="نسخ Voice ID" onClick={() => copy(v.voiceId)}><Copy className="h-3 w-3" /></Button>
                  </div>
                </TableCell>
                <TableCell>
                  <Button variant="outline" size="icon" className="h-8 w-8" aria-label={player.playing === v.id ? 'إيقاف العيّنة' : 'تشغيل العيّنة'} onClick={() => player.toggle(v.id, v.sampleText)}>
                    {player.playing === v.id ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                  </Button>
                </TableCell>
                <TableCell>
                  <input
                    type="radio"
                    name={`default-${v.dialect}`}
                    className="h-4 w-4 accent-primary"
                    checked={v.isDefault}
                    disabled={!canEdit || !v.visible}
                    aria-label={`اجعل ${v.name} الافتراضي للهجة ${DIALECT_LABEL[v.dialect]}`}
                    onChange={() => makeDefault(v)}
                  />
                </TableCell>
                <TableCell><Switch checked={v.visible} disabled={!canEdit} onCheckedChange={(on) => toggleVisible(v, on)} aria-label={`إظهار ${v.name}`} /></TableCell>
                <TableCell className="text-sm">{v.clients}</TableCell>
                <TableCell>
                  <div className="flex items-center gap-1">
                    <Button variant="outline" size="sm" className="h-8 gap-1 text-xs" disabled={!canEdit} onClick={() => openEdit(v)}><Pencil className="h-3 w-3" />تعديل</Button>
                    <Button variant="ghost" size="sm" className="h-8 gap-1 text-xs text-destructive" disabled={!canEdit} onClick={() => remove(v)}><Trash2 className="h-3 w-3" />إزالة</Button>
                  </div>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </CardContent>

      <Dialog open={addOpen} onOpenChange={(o) => !o && closeAll()}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>{picked ? `إضافة الصوت «${picked.name}»` : 'إضافة صوت من مكتبة ElevenLabs'}</DialogTitle>
            <DialogDescription>{picked ? 'حدّد الاسم الذي يراه العميل، واللهجة، وعيّنة الترحيب.' : 'ابحث بالاسم أو اللهجة، ثم اختر الصوت.'}</DialogDescription>
          </DialogHeader>
          {!picked ? (
            <div className="space-y-3">
              <div className="relative">
                <Search className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input className="ps-9" placeholder="ابحث في مكتبة الأصوات..." value={query} onChange={(e) => setQuery(e.target.value)} />
              </div>
              <ul className="max-h-72 space-y-1.5 overflow-y-auto">
                {lib.map((l) => (
                  <li key={l.voiceId} className="flex items-center justify-between gap-3 rounded-lg border px-3 py-2">
                    <div className="min-w-0">
                      <p className="text-sm font-medium" dir="ltr">{l.name}</p>
                      <p className="text-xs text-muted-foreground">{DIALECT_LABEL[l.dialect]} · {GENDER_LABEL[l.gender]} · {l.language}</p>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <Button variant="outline" size="icon" className="h-8 w-8" aria-label={`عيّنة ${l.name}`} onClick={() => player.toggle(l.voiceId, `مرحبًا، أنا ${l.name}.`)}>
                        {player.playing === l.voiceId ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                      </Button>
                      <Button size="sm" className="h-8" disabled={voice.voices.some((x) => x.voiceId === l.voiceId)} onClick={() => pick(l)}>
                        {voice.voices.some((x) => x.voiceId === l.voiceId) ? 'مضاف' : 'اختيار'}
                      </Button>
                    </div>
                  </li>
                ))}
                {lib.length === 0 && <li className="py-6 text-center text-sm text-muted-foreground">لا توجد أصوات مطابقة.</li>}
              </ul>
            </div>
          ) : (
            formFields
          )}
          <DialogFooter className="gap-2 sm:gap-0">
            {picked && <Button variant="ghost" onClick={() => { setPicked(null); setErr(''); }}>رجوع</Button>}
            <Button variant="outline" onClick={closeAll}>إلغاء</Button>
            {picked && <Button onClick={saveAdd}>إضافة</Button>}
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!editing} onOpenChange={(o) => !o && closeAll()}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>تعديل الصوت «{editing?.name}»</DialogTitle>
            <DialogDescription>Voice ID لا يتغيّر. لتغييره أضف صوتًا جديدًا.</DialogDescription>
          </DialogHeader>
          {formFields}
          <DialogFooter className="gap-2 sm:gap-0">
            <Button variant="outline" onClick={closeAll}>إلغاء</Button>
            <Button onClick={saveEdit}>حفظ</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  );
}
