import { useState } from 'react';
import { Copy, KeyRound, ListChecks, Loader2, PlayCircle, Plug, Plus, ShieldAlert, X, Zap } from 'lucide-react';
import { useConfirm } from '@components/ui';
import { useUIStore } from '@/store/useUIStore';
import {
  DATA_TYPE_LABEL,
  PERMS,
  useCan,
  useDataSourcesStore,
  type DataTypeKey,
  type PlatformDataType,
  type PlatformId,
  type SourcePlatform,
} from '@/store/useDataSourcesStore';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { FieldHint } from '@/components/ui/field-hint';
import { KillDialog, fmtNum } from './shared';

const mask = (last4: string): string => (last4 === '—' ? 'غير مضبوط' : `••••${last4}`);

function OAuthDialog({ platform, onClose }: { platform: SourcePlatform | null; onClose: () => void }): JSX.Element {
  const update = useDataSourcesStore((s) => s.updateOAuth);
  const showToast = useUIStore((s) => s.showToast);
  const [cid, setCid] = useState('');
  const [secret, setSecret] = useState('');
  const [err, setErr] = useState('');

  const close = (): void => {
    setCid('');
    setSecret('');
    setErr('');
    onClose();
  };
  const save = (): void => {
    if (!platform) return;
    if (!cid.trim() && !secret.trim()) return setErr('أدخل Client ID أو Client Secret على الأقل');
    if ((cid.trim() && cid.trim().length < 8) || (secret.trim() && secret.trim().length < 8)) return setErr('القيمة قصيرة جدًا (8 أحرف على الأقل)');
    update(platform.id, cid, secret);
    showToast('تم تحديث بيانات التطبيق');
    close();
  };

  return (
    <Dialog open={!!platform} onOpenChange={(o) => !o && close()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>تحديث بيانات OAuth · {platform?.name}</DialogTitle>
          <DialogDescription>القيم تُحفظ مشفّرة ولا تُعرض بعد الحفظ، ويظهر آخر 4 حروف فقط. اترك الحقل فارغًا إن لم ترد تغييره.</DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <div className="space-y-1.5">
            <Label>Client ID</Label>
            <Input dir="ltr" autoComplete="off" value={cid} onChange={(e) => { setCid(e.target.value); setErr(''); }} placeholder={platform ? mask(platform.clientIdLast4) : ''} />
          </div>
          <div className="space-y-1.5">
            <Label>Client Secret</Label>
            <Input dir="ltr" type="password" autoComplete="new-password" value={secret} onChange={(e) => { setSecret(e.target.value); setErr(''); }} placeholder={platform ? mask(platform.secretLast4) : ''} />
          </div>
          {err ? <p className="text-xs text-destructive">{err}</p> : <FieldHint>تغيير هذه البيانات يُسجَّل في سجل التدقيق (بدون القيم).</FieldHint>}
        </div>
        <DialogFooter className="gap-2 sm:gap-0">
          <Button variant="outline" onClick={close}>إلغاء</Button>
          <Button onClick={save}>حفظ</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

const FIELD_RE = /^[A-Za-z0-9_.]{1,40}$/;

function DataTypesDialog({ platform, onClose }: { platform: SourcePlatform | null; onClose: () => void }): JSX.Element {
  const update = useDataSourcesStore((s) => s.updateDataTypes);
  const showToast = useUIStore((s) => s.showToast);
  const [types, setTypes] = useState<PlatformDataType[]>([]);
  const [inputs, setInputs] = useState<Record<string, string>>({});
  const [err, setErr] = useState('');
  const [loadedFor, setLoadedFor] = useState<string | null>(null);

  // load the platform's current types each time the dialog opens for a platform
  if (platform && loadedFor !== platform.id) {
    setLoadedFor(platform.id);
    setTypes(platform.dataTypes.map((d) => ({ ...d, searchFields: [...d.searchFields] })));
    setInputs({});
    setErr('');
  }
  if (!platform && loadedFor) setLoadedFor(null);

  const addField = (key: DataTypeKey): void => {
    const v = (inputs[key] ?? '').trim();
    if (!FIELD_RE.test(v)) return setErr('اسم الحقل: حروف إنجليزية وأرقام و _ و . فقط، حتى 40 حرفًا');
    const t = types.find((x) => x.key === key);
    if (t?.searchFields.includes(v)) return setErr('الحقل مضاف بالفعل');
    setTypes((p) => p.map((x) => (x.key === key ? { ...x, searchFields: [...x.searchFields, v] } : x)));
    setInputs((p) => ({ ...p, [key]: '' }));
    setErr('');
  };
  const removeField = (key: DataTypeKey, f: string): void =>
    setTypes((p) => p.map((x) => (x.key === key ? { ...x, searchFields: x.searchFields.filter((y) => y !== f) } : x)));
  const missing = (Object.keys(DATA_TYPE_LABEL) as DataTypeKey[]).filter((k) => !types.some((t) => t.key === k));

  const save = (): void => {
    if (!platform) return;
    const empty = types.find((t) => t.searchFields.length === 0);
    if (empty) return setErr(`أضف حقل بحث واحدًا على الأقل لنوع «${DATA_TYPE_LABEL[empty.key]}» أو احذف النوع`);
    update(platform.id, types);
    showToast('تم حفظ أنواع البيانات');
    onClose();
  };

  return (
    <Dialog open={!!platform} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>أنواع البيانات وحقول البحث · {platform?.name}</DialogTitle>
          <DialogDescription>الأنواع والحقول الافتراضية عند ربط هذه المنصة. التغيير يسري على الربطات الجديدة.</DialogDescription>
        </DialogHeader>
        <div className="max-h-[55vh] space-y-3 overflow-y-auto">
          {types.map((t) => (
            <div key={t.key} className="rounded-xl border p-3">
              <div className="mb-2 flex items-center justify-between">
                <b className="text-sm">{DATA_TYPE_LABEL[t.key]}</b>
                <Button variant="ghost" size="sm" className="h-7 text-xs text-destructive" onClick={() => setTypes((p) => p.filter((x) => x.key !== t.key))}>
                  حذف النوع
                </Button>
              </div>
              <div className="mb-2 flex flex-wrap gap-1.5">
                {t.searchFields.map((f) => (
                  <span key={f} className="inline-flex items-center gap-1 rounded-full bg-muted px-2.5 py-1 font-mono text-xs" dir="ltr">
                    {f}
                    <button type="button" aria-label={`حذف ${f}`} onClick={() => removeField(t.key, f)} className="text-muted-foreground hover:text-destructive">
                      <X className="h-3 w-3" />
                    </button>
                  </span>
                ))}
                {t.searchFields.length === 0 && <span className="text-xs text-muted-foreground">لا توجد حقول</span>}
              </div>
              <div className="flex items-center gap-2">
                <Input dir="ltr" className="h-8 w-48 text-sm" placeholder="field_name" value={inputs[t.key] ?? ''} onChange={(e) => setInputs((p) => ({ ...p, [t.key]: e.target.value }))} onKeyDown={(e) => e.key === 'Enter' && addField(t.key)} />
                <Button size="sm" variant="outline" className="h-8 gap-1" onClick={() => addField(t.key)}>
                  <Plus className="h-3.5 w-3.5" />
                  إضافة حقل
                </Button>
              </div>
            </div>
          ))}
          {types.length === 0 && <p className="rounded-xl border border-dashed p-4 text-center text-sm text-muted-foreground">لا توجد أنواع بيانات. أضف نوعًا من الأسفل.</p>}
          {missing.length > 0 && (
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs text-muted-foreground">إضافة نوع:</span>
              {missing.map((k) => (
                <Button key={k} size="sm" variant="outline" className="h-8" onClick={() => setTypes((p) => [...p, { key: k, searchFields: [] }])}>
                  + {DATA_TYPE_LABEL[k]}
                </Button>
              ))}
            </div>
          )}
        </div>
        {err && <p className="text-xs text-destructive">{err}</p>}
        <DialogFooter className="gap-2 sm:gap-0">
          <Button variant="outline" onClick={onClose}>إلغاء</Button>
          <Button onClick={save}>حفظ</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function PlatformsTab(): JSX.Element {
  const platforms = useDataSourcesStore((s) => s.platforms);
  const connections = useDataSourcesStore((s) => s.connections);
  const privateApi = useDataSourcesStore((s) => s.privateApiEnabled);
  const toggle = useDataSourcesStore((s) => s.togglePlatform);
  const reenable = useDataSourcesStore((s) => s.reenable);
  const { confirm } = useConfirm();
  const setPrivateApi = useDataSourcesStore((s) => s.setPrivateApi);
  const test = useDataSourcesStore((s) => s.testPlatform);
  const showToast = useUIStore((s) => s.showToast);
  const can = useCan();
  const canEdit = can(PERMS.platforms);
  const canControl = can(PERMS.control);

  const [oauthFor, setOauthFor] = useState<SourcePlatform | null>(null);
  const [typesFor, setTypesFor] = useState<SourcePlatform | null>(null);
  const [killFor, setKillFor] = useState<{ id: string; label: string } | null>(null);
  const [testing, setTesting] = useState<PlatformId | null>(null);
  const [results, setResults] = useState<Record<string, { ok: boolean; text: string }>>({});

  const live = (src: string): number => connections.filter((c) => c.source === src && !c.hold).length;
  const total = (src: string): number => connections.filter((c) => c.source === src).length;
  const held = (src: string): number => connections.filter((c) => c.source === src && c.hold).length;
  const doReenable = async (src: string, label: string): Promise<void> => {
    const ok = await confirm({ title: `إعادة تفعيل ربطات ${label}؟`, message: `سيتم رفع الإيقاف عن ${held(src)} من الربطات.`, confirmText: 'إعادة التفعيل', variant: 'info' });
    if (!ok) return;
    reenable('platform', src);
    showToast('تمت إعادة التفعيل');
  };

  const copy = async (url: string): Promise<void> => {
    try {
      await navigator.clipboard.writeText(url);
      showToast('تم نسخ رابط Callback');
    } catch {
      showToast('تعذّر النسخ، انسخ الرابط يدويًا', 'error');
    }
  };

  const runTest = async (p: SourcePlatform): Promise<void> => {
    setTesting(p.id);
    const r = await test(p.id);
    setTesting(null);
    setResults((x) => ({ ...x, [p.id]: { ok: r.ok, text: `${r.message} (${r.ms}ms)` } }));
    showToast(r.ok ? `${p.name}: ${r.message}` : `${p.name}: ${r.message}`, r.ok ? 'success' : 'error');
  };

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2 text-base"><Plug className="h-4 w-4 text-primary" />المنصات الجاهزة</CardTitle>
          <p className="text-xs text-muted-foreground">إيقاف المنصة يخفيها من قائمة العميل، وتقف الربطات الحالية عليها.</p>
        </CardHeader>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                {['المنصة', 'للعملاء', 'بيانات تطبيق OAuth', 'رابط Callback', 'أنواع البيانات وحقول البحث', 'الإجراءات'].map((h) => (
                  <TableHead key={h} className="text-start">{h}</TableHead>
                ))}
              </TableRow>
            </TableHeader>
            <TableBody>
              {platforms.map((p) => (
                <TableRow key={p.id} className="align-top">
                  <TableCell className="min-w-[140px]">
                    <b>{p.name}</b>
                    <p className="text-xs text-muted-foreground">{live(p.id)} فعّال من {total(p.id)} ربط</p>
                  </TableCell>
                  <TableCell>
                    <Switch checked={p.enabled} disabled={!canEdit} onCheckedChange={(v) => toggle(p.id, v)} aria-label={`تفعيل ${p.name}`} />
                    <p className="mt-1 text-[11px] text-muted-foreground">{p.enabled ? 'مفعّلة' : 'موقوفة'}</p>
                  </TableCell>
                  <TableCell className="min-w-[210px] text-xs">
                    <div className="space-y-1" dir="ltr">
                      <div className="flex items-center gap-2"><span className="w-20 text-muted-foreground">Client ID</span><code>{mask(p.clientIdLast4)}</code></div>
                      <div className="flex items-center gap-2"><span className="w-20 text-muted-foreground">Secret</span><code>{mask(p.secretLast4)}</code></div>
                    </div>
                    <Button variant="outline" size="sm" className="mt-2 h-7 gap-1 text-xs" disabled={!canEdit} onClick={() => setOauthFor(p)}>
                      <KeyRound className="h-3 w-3" />
                      تحديث
                    </Button>
                  </TableCell>
                  <TableCell className="min-w-[250px]">
                    <div className="flex items-center gap-1">
                      <code dir="ltr" className="max-w-[230px] break-all rounded bg-muted px-1.5 py-1 text-[11px] leading-snug">{p.callbackUrl}</code>
                      <Button variant="ghost" size="icon" className="h-7 w-7" aria-label="نسخ الرابط" onClick={() => copy(p.callbackUrl)}>
                        <Copy className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </TableCell>
                  <TableCell className="min-w-[240px]">
                    <div className="space-y-1.5 text-xs">
                      {p.dataTypes.map((d) => (
                        <div key={d.key} className="flex items-start gap-2">
                          <b className="w-14 shrink-0">{DATA_TYPE_LABEL[d.key]}</b>
                          <div className="flex flex-wrap gap-1" dir="ltr">
                            {d.searchFields.map((f) => (
                              <span key={f} className="rounded bg-muted px-1.5 py-0.5 font-mono text-[10.5px] text-muted-foreground">{f}</span>
                            ))}
                          </div>
                        </div>
                      ))}
                      {p.dataTypes.length === 0 && <span className="text-muted-foreground">لا توجد أنواع</span>}
                    </div>
                    <Button variant="outline" size="sm" className="mt-2 h-7 gap-1 text-xs" disabled={!canEdit} onClick={() => setTypesFor(p)}>
                      <ListChecks className="h-3 w-3" />
                      تعديل
                    </Button>
                  </TableCell>
                  <TableCell className="min-w-[200px]">
                    <div className="flex flex-wrap gap-1.5">
                      <Button variant="outline" size="sm" className="h-8 gap-1 text-xs" disabled={testing === p.id} onClick={() => runTest(p)}>
                        {testing === p.id ? <Loader2 className="h-3 w-3 animate-spin" /> : <Zap className="h-3 w-3" />}
                        اختبار الاتصال
                      </Button>
                      <Button variant="outline" size="sm" className="h-8 gap-1 text-xs text-destructive" disabled={!canControl || live(p.id) === 0} onClick={() => setKillFor({ id: p.id, label: p.name })}>
                        <ShieldAlert className="h-3 w-3" />
                        إيقاف طارئ
                      </Button>
                      {held(p.id) > 0 && (
                        <Button variant="outline" size="sm" className="h-8 gap-1 text-xs" disabled={!canControl} onClick={() => doReenable(p.id, p.name)}>
                          <PlayCircle className="h-3 w-3" />
                          إعادة تفعيل ({held(p.id)})
                        </Button>
                      )}
                    </div>
                    {results[p.id] && <p className={`mt-1.5 text-[11px] ${results[p.id].ok ? 'text-emerald-700' : 'text-destructive'}`}>{results[p.id].text}</p>}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="flex flex-wrap items-center justify-between gap-4 p-5">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/10 text-primary"><Plug className="h-5 w-5" /></span>
            <div>
              <div className="flex items-center gap-2">
                <b>API خاص</b>
                <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${privateApi ? 'bg-success/15 text-success' : 'bg-muted text-muted-foreground'}`}>{privateApi ? 'مفعّل' : 'موقوف'}</span>
              </div>
              <p className="mt-0.5 text-xs text-muted-foreground">
                يربط العميل نظامه الخاص عبر رابط وAPI Key. {live('private_api')} فعّال من {total('private_api')} ربط.
                {!privateApi && ' عند الإيقاف يختفي من قائمة العميل وتقف الربطات الحالية.'}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <Button variant="outline" size="sm" className="h-8 gap-1 text-xs text-destructive" disabled={!canControl || live('private_api') === 0} onClick={() => setKillFor({ id: 'private_api', label: 'API خاص' })}>
              <ShieldAlert className="h-3 w-3" />
              إيقاف طارئ
            </Button>
            {held('private_api') > 0 && (
              <Button variant="outline" size="sm" className="h-8 gap-1 text-xs" disabled={!canControl} onClick={() => doReenable('private_api', 'API خاص')}>
                <PlayCircle className="h-3 w-3" />
                إعادة تفعيل ({held('private_api')})
              </Button>
            )}
            <Switch checked={privateApi} disabled={!canEdit} onCheckedChange={setPrivateApi} aria-label="تفعيل API خاص" />
          </div>
        </CardContent>
      </Card>

      <OAuthDialog platform={oauthFor} onClose={() => setOauthFor(null)} />
      <DataTypesDialog platform={typesFor} onClose={() => setTypesFor(null)} />
      {killFor && (
        <KillDialog open onOpenChange={(o) => !o && setKillFor(null)} level="platform" targetId={killFor.id} label={killFor.label} count={live(killFor.id)} />
      )}
      <p className="text-center text-xs text-muted-foreground">إجمالي الربطات: {fmtNum(connections.length)}</p>
    </div>
  );
}
