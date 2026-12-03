import { useState } from 'react';
import { PlayCircle, RefreshCw, ShieldAlert } from 'lucide-react';
import { useConfirm } from '@components/ui';
import { useUIStore } from '@/store/useUIStore';
import { PERMS, PLATFORM_NAME, useCan, useDataSourcesStore, type Connection } from '@/store/useDataSourcesStore';
import { Button } from '@/components/ui/button';
import { KillDialog, useClientName } from './shared';

/** stop / re-enable / sync now for one connection: the quick actions used in the drawer and the client tab */
export function ConnectionActions({ c, size = 'sm' }: { c: Connection; size?: 'sm' | 'icon' }): JSX.Element {
  const reenable = useDataSourcesStore((s) => s.reenable);
  const syncNow = useDataSourcesStore((s) => s.syncNow);
  const showToast = useUIStore((s) => s.showToast);
  const { confirm } = useConfirm();
  const can = useCan();
  const clientName = useClientName();
  const [killOpen, setKillOpen] = useState(false);
  const canControl = can(PERMS.control);

  const doReenable = async (): Promise<void> => {
    const ok = await confirm({
      title: 'إعادة تفعيل الربط؟',
      message: `سيعود ربط ${PLATFORM_NAME[c.source]} للعميل ${clientName(c.clientId)} للعمل، وتتم المزامنة حسب إعداداته.`,
      confirmText: 'إعادة التفعيل',
      variant: 'info',
    });
    if (!ok) return;
    reenable('connection', c.id);
    showToast('تمت إعادة التفعيل');
  };

  const canSync = c.method !== 'webhook' && !c.hold && c.status !== 'disconnected';
  const stop = (e: React.MouseEvent): void => e.stopPropagation();

  return (
    <div className="flex flex-wrap items-center gap-1.5" onClick={stop}>
      <Button variant="outline" size={size} className="h-8 gap-1 text-xs" disabled={!canControl || !canSync} onClick={() => { syncNow(c.id); showToast('تم تشغيل المزامنة'); }}>
        <RefreshCw className="h-3 w-3" />
        مزامنة الآن
      </Button>
      {c.hold ? (
        <Button variant="outline" size={size} className="h-8 gap-1 text-xs" disabled={!canControl} onClick={doReenable}>
          <PlayCircle className="h-3 w-3" />
          إعادة تفعيل
        </Button>
      ) : (
        <Button variant="outline" size={size} className="h-8 gap-1 text-xs text-destructive" disabled={!canControl || c.status === 'disconnected'} onClick={() => setKillOpen(true)}>
          <ShieldAlert className="h-3 w-3" />
          إيقاف
        </Button>
      )}
      {killOpen && (
        <KillDialog open onOpenChange={(o) => !o && setKillOpen(false)} level="connection" targetId={c.id} label={`${PLATFORM_NAME[c.source]} · ${clientName(c.clientId)}`} count={1} />
      )}
    </div>
  );
}
