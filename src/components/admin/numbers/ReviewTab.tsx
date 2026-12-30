import { useState } from 'react';
import { ClipboardCheck, Eye, FileText, RefreshCw } from 'lucide-react';
import { Drawer } from '@components/ui';
import { useUIStore } from '@/store/useUIStore';
import { COUNTRY_NAME, DOC_LABEL, DOC_STATUS_LABEL, PERMS, useCan, useNumbersAdminStore, type DocKey, type DocRecord, type DocStatus } from '@/store/useNumbersAdminStore';
import { formatDate } from '@/utils/format';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { useClientName } from './shared';

const STATUS_VARIANT: Record<DocStatus, 'warning' | 'destructive' | 'success' | 'secondary'> = {
  in_review: 'warning',
  rejected: 'destructive',
  approved: 'success',
  none: 'secondary',
};

/**
 * Documents status. The provider reviews the documents, so the admin
 * only follows the status that comes back: there is no approve or reject here.
 */
export function ReviewTab(): JSX.Element {
  const records = useNumbersAdminStore((s) => s.docRecords);
  const numbers = useNumbersAdminStore((s) => s.numbers);
  const pricing = useNumbersAdminStore((s) => s.pricing);
  const sync = useNumbersAdminStore((s) => s.syncDocs);
  const openDoc = useNumbersAdminStore((s) => s.openDoc);
  const showToast = useUIStore((s) => s.showToast);
  const can = useCan();
  const clientName = useClientName();
  const [viewId, setViewId] = useState<string | null>(null);
  const [fileKey, setFileKey] = useState<DocKey | null>(null);

  const country = (code: string): string => {
    const c = pricing.countries.find((x) => x.code === code);
    return c ? `${c.flag} ${c.nameAr}` : (COUNTRY_NAME[code] ?? code);
  };
  const waitingOf = (r: DocRecord): string[] =>
    numbers
      .filter((n) => n.clientId === r.clientId && n.country === r.country && (n.status === 'pending_docs' || n.status === 'in_review' || n.status === 'pending_payment'))
      .map((n) => n.e164);

  const inReview = records.filter((r) => r.status === 'in_review');
  const rejected = records.filter((r) => r.status === 'rejected');
  const awaiting = records.filter((r) => r.status === 'none' || r.status === 'approved');
  const viewing = viewId ? records.find((r) => r.id === viewId) : undefined;

  const doSync = (): void => {
    const n = sync();
    showToast(n ? `اعتمد المزوّد مستندات ${n} سجل` : 'لا توجد تغييرات جديدة من المزوّد', n ? 'success' : 'info');
  };

  const open = (r: DocRecord): void => {
    setViewId(r.id);
    setFileKey(null);
  };
  const pick = (r: DocRecord, key: DocKey): void => {
    setFileKey(key);
    openDoc(r.id, key);
  };

  const renderTable = (rows: DocRecord[], empty: string, withReason: boolean): JSX.Element => {
    const heads = ['العميل', 'الدولة', 'المستندات المرسلة', 'الأرقام المنتظرة', 'أُرسلت في', 'الحالة', ...(withReason ? ['سبب الرفض'] : []), ''];
    return rows.length === 0 ? (
      <p className="p-8 text-center text-sm text-muted-foreground">{empty}</p>
    ) : (
      <Table>
        <TableHeader>
          <TableRow>{heads.map((h, i) => <TableHead key={`${h}${i}`} className="text-start">{h}</TableHead>)}</TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((r) => {
            const w = waitingOf(r);
            return (
              <TableRow key={r.id}>
                <TableCell className="font-medium">{clientName(r.clientId)}</TableCell>
                <TableCell>{country(r.country)}</TableCell>
                <TableCell>
                  {r.keys.length === 0 ? <span className="text-xs text-muted-foreground">—</span> : (
                    <div className="flex flex-wrap gap-1.5">
                      {r.keys.map((k) => (
                        <span key={k} className="inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-xs"><FileText className="h-3 w-3 text-muted-foreground" />{DOC_LABEL[k]}</span>
                      ))}
                    </div>
                  )}
                </TableCell>
                <TableCell>
                  {w.length === 0 ? <span className="text-xs text-muted-foreground">0</span> : (
                    <div className="text-xs"><b>{w.length}</b> · <bdi dir="ltr" className="font-mono">{w[0]}</bdi></div>
                  )}
                </TableCell>
                <TableCell className="whitespace-nowrap text-xs text-muted-foreground">{r.sentAt ? formatDate(r.sentAt) : '—'}</TableCell>
                <TableCell><Badge variant={STATUS_VARIANT[r.status]}>{DOC_STATUS_LABEL[r.status]}</Badge></TableCell>
                {withReason && <TableCell className="max-w-[260px] text-xs text-destructive">{r.reason ?? '—'}</TableCell>}
                <TableCell>
                  <Button variant="ghost" size="icon" className="h-8 w-8" aria-label="عرض الملفات" title="عرض الملفات" disabled={r.files.length === 0} onClick={() => open(r)}>
                    <Eye className="h-4 w-4" />
                  </Button>
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    );
  };

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader className="pb-3">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <CardTitle className="flex items-center gap-2 text-base"><ClipboardCheck className="h-4 w-4 text-primary" />قيد مراجعة المزوّد ({inReview.length})</CardTitle>
              <p className="mt-1 text-xs text-muted-foreground">
                العميل يرفع مستندات كل دولة مرة واحدة، وتُرسل إلى المزوّد وهو الذي يراجعها ويعتمدها أو يرفضها. تصل الحالة تلقائيًا، ولا يوجد اعتماد أو رفض من الأدمن.
              </p>
            </div>
            <Button variant="outline" size="sm" className="h-9 gap-1.5" disabled={!can(PERMS.control)} onClick={doSync}>
              <RefreshCw className="h-4 w-4" />
              تحديث الحالات من المزوّد
            </Button>
          </div>
        </CardHeader>
        <CardContent className="p-0">{renderTable(inReview, 'لا توجد مستندات قيد مراجعة المزوّد.', false)}</CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">مرفوضة ({rejected.length})</CardTitle>
          <p className="text-xs text-muted-foreground">العميل يعيد رفع المستندات من عنده.</p>
        </CardHeader>
        <CardContent className="p-0">{renderTable(rejected, 'لا توجد مستندات مرفوضة.', true)}</CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-3"><CardTitle className="text-base">بانتظار العميل ({awaiting.length})</CardTitle></CardHeader>
        <CardContent className="p-0">{renderTable(awaiting, 'لا شيء.', false)}</CardContent>
      </Card>

      <Drawer open={!!viewing} onClose={() => { setViewId(null); setFileKey(null); }} side="end" width="w-[520px] max-w-full" title={viewing ? `مستندات ${clientName(viewing.clientId)} — ${country(viewing.country)}` : ''}>
        {viewing && (
          <div className="space-y-4 p-4">
            <div className="space-y-2">
              {viewing.files.map((f) => (
                <button
                  key={f.key}
                  type="button"
                  onClick={() => pick(viewing, f.key)}
                  className={`flex w-full items-center gap-3 rounded-lg border p-3 text-start text-sm hover:bg-muted/50 ${fileKey === f.key ? 'border-primary bg-primary/5' : ''}`}
                >
                  <FileText className="h-4 w-4 text-muted-foreground" />
                  <span className="flex-1">
                    <b>{DOC_LABEL[f.key]}</b>
                    <bdi dir="ltr" className="block text-[11px] text-muted-foreground">{f.file}</bdi>
                  </span>
                  <Eye className="h-4 w-4" />
                </button>
              ))}
            </div>
            {fileKey ? (
              <div className="flex h-72 flex-col items-center justify-center gap-2 rounded-xl border bg-muted/30 text-center">
                <FileText className="h-10 w-10 text-muted-foreground" />
                <p className="text-sm font-semibold">{DOC_LABEL[fileKey]}</p>
                <bdi dir="ltr" className="text-xs text-muted-foreground">{viewing.files.find((f) => f.key === fileKey)?.file}</bdi>
                <p className="text-xs text-muted-foreground">معاينة الملف (PDF / صورة). فتح الملف سُجّل في سجل النشاط.</p>
              </div>
            ) : (
              <p className="text-xs text-muted-foreground">اختر ملفًا لعرضه.</p>
            )}
          </div>
        )}
      </Drawer>
    </div>
  );
}
