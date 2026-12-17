import React from 'react';
import { Button, Chip, Tooltip } from '@nextui-org/react';
import { LuRefreshCw, LuAlertTriangle, LuClock } from 'react-icons/lu';
import { ConnectivityState } from '../hooks/useOfflineSalesStatus';

interface OfflineStatusIndicatorProps {
  connectivityState: ConnectivityState;
  pendingCount: number;
  totalAttention: number;
  isSyncing?: boolean;
  onOpenPanel: () => void;
  className?: string;
  isCompact?: boolean;
}

export const OfflineStatusIndicator: React.FC<OfflineStatusIndicatorProps> = ({
  connectivityState,
  pendingCount,
  totalAttention,
  isSyncing = false,
  onOpenPanel,
  className = '',
}) => {
  const getStatusConfig = () => {
    switch (connectivityState) {
      case 'offline':
        return {
          label: 'Modo sin conexión',
          dotColor: 'bg-amber-500',
          tooltip: 'Sin internet. Las ventas se guardarán localmente en este dispositivo y se sincronizarán al reconectar.',
        };
      case 'server_unavailable':
        return {
          label: 'Servidor no disponible',
          dotColor: 'bg-rose-500',
          tooltip: 'Internet disponible, pero el servidor de Inventarya no responde. Las ventas se encolarán de forma segura.',
        };
      case 'reconnecting':
        return {
          label: 'Reconectando…',
          dotColor: 'bg-primary-500',
          tooltip: 'Comprobando conexión y sincronizando ventas pendientes con el servidor.',
        };
      case 'online':
      default:
        return {
          label: 'Conectado',
          dotColor: 'bg-emerald-500',
          tooltip: 'Conectado al servidor en tiempo real. Todas las operaciones están sincronizadas.',
        };
    }
  };

  const config = getStatusConfig();
  const hasQueue = pendingCount > 0 || totalAttention > 0 || isSyncing;

  return (
    <div className={`flex items-center shrink-0 ${className}`}>
      <Tooltip content={config.tooltip} delay={250}>
        <Button
          size="sm"
          variant={hasQueue ? 'flat' : 'light'}
          isIconOnly={!hasQueue}
          onPress={onOpenPanel}
          className={
            hasQueue
              ? 'h-8 min-w-8 px-2 rounded-full border border-divider/60 bg-default-100/70 hover:bg-default-200/70 transition-colors'
              : 'h-9 w-9 min-w-9 sm:h-8 sm:w-8 sm:min-w-8 p-0 rounded-full bg-transparent hover:bg-default-100/60 transition-colors'
          }
          aria-label={`Estado: ${config.label}. Abrir panel de sincronización.`}
        >
          <span className="relative flex h-2.5 w-2.5 shrink-0 items-center justify-center">
            {connectivityState === 'reconnecting' && (
              <span
                className={`animate-ping motion-reduce:animate-none absolute inline-flex h-full w-full rounded-full opacity-75 ${config.dotColor}`}
              />
            )}
            <span className={`relative inline-flex rounded-full h-2.5 w-2.5 ${config.dotColor}`} />
          </span>

          {hasQueue && (
            <div className="flex items-center gap-1 ml-1.5">
              {pendingCount > 0 && (
                <Chip
                  size="sm"
                  variant="solid"
                  color={connectivityState === 'online' ? 'default' : 'warning'}
                  className="h-4 min-w-4 text-[10px] font-bold px-1 py-0"
                >
                  <span className="flex items-center gap-0.5">
                    <LuClock className="text-[9px]" />
                    {pendingCount}
                  </span>
                </Chip>
              )}

              {totalAttention > 0 && (
                <Chip
                  size="sm"
                  variant="solid"
                  color="danger"
                  className="h-4 min-w-4 text-[10px] font-bold px-1 py-0"
                >
                  <span className="flex items-center gap-0.5">
                    <LuAlertTriangle className="text-[9px]" />
                    {totalAttention}
                  </span>
                </Chip>
              )}

              {isSyncing && (
                <span className="text-[10px] text-primary flex items-center font-bold">
                  <LuRefreshCw className="animate-spin motion-reduce:animate-none text-[11px]" />
                </span>
              )}
            </div>
          )}
        </Button>
      </Tooltip>
    </div>
  );
};
