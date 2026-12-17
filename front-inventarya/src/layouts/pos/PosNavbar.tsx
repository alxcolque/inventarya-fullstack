import React, { Suspense, lazy, useEffect, useMemo, useState } from 'react';
import {
  Button,
  Navbar,
  NavbarBrand,
  NavbarContent,
  Tooltip,
} from '@nextui-org/react';
import { useNavigate, useLocation } from 'react-router-dom';
import { UserDropdown } from '@/components/navbar/user-dropdown';
import { NotificationCenter } from '@/components/notifications/notification-center';
import { useOfflineSalesStatus } from '@/modules/tenant/pos/offline/hooks/useOfflineSalesStatus';
import { OfflineStatusIndicator } from '@/modules/tenant/pos/offline/components/OfflineStatusIndicator';
import { useSettingStore } from '@/modules/tenant/settings/store/settings/settings.store';
import { useShopsStore } from '@/modules/tenant/pos/store/shops/shops.store';
import { getImageUrl } from '@/utils';
import { AppLogo, INVENTARYA_LOGO_PATH } from '@/components/branding/AppLogo';
import { LuReceipt } from 'react-icons/lu';

const OfflineSalesPanel = lazy(() =>
  import('@/modules/tenant/pos/offline/components/OfflineSalesPanel').then((m) => ({
    default: m.OfflineSalesPanel,
  }))
);

/**
 * PosNavbar — Barra de navegación compacta para Punto de Venta (POS).
 *
 * - En celular (~48px): logo 28px, nombre truncado con CSS, punto de estado, notificaciones y perfil.
 * - Sin desbordamiento horizontal en 320px.
 */
export const PosNavbar: React.FC = () => {
  const navigate = useNavigate();
  const location = useLocation();

  const company = useSettingStore((state) => state.systemData);
  const getSystemData = useSettingStore((state) => state.getSystemData);
  const currentShop = useShopsStore((state) => state.shop);

  const [isPanelOpen, setIsPanelOpen] = useState(false);

  useEffect(() => {
    getSystemData();
  }, [getSystemData]);

  const brandLogo = useMemo(() => {
    if (currentShop?.front_image) {
      return getImageUrl(currentShop.front_image);
    }
    if (
      company?.logo &&
      company.logo !== INVENTARYA_LOGO_PATH &&
      company.logo !== '/logo.png' &&
      company.logo !== 'logo.png'
    ) {
      return getImageUrl(company.logo);
    }
    return INVENTARYA_LOGO_PATH;
  }, [currentShop, company]);

  const storeDisplayName = currentShop?.name || 'Inventarya';

  // Solo cargar detalles completos de ventas offline cuando el panel esté abierto
  const {
    sales: offlineSales,
    pendingCount,
    totalAttention,
    connectivityState,
    isSyncing,
    catalogFreshness,
    syncPendingSales,
    retrySale,
    retryLocalReconciliation,
    refreshCatalog,
  } = useOfflineSalesStatus({
    storeSlug: currentShop?.slug,
    includeDetails: isPanelOpen,
  });

  const isSaleView = location.pathname.includes('/ventas') || location.search.includes('tab=ventas');

  const handleToggleSales = () => {
    let targetSlug = currentShop?.slug;
    if (!targetSlug) {
      const match = location.pathname.match(/\/(?:tienda|pos)\/([^/?#]+)/);
      if (match && match[1] !== 'ventas') {
        targetSlug = match[1];
      }
    }

    if (isSaleView) {
      navigate(targetSlug ? `/tienda/${targetSlug}` : '/tienda');
    } else {
      navigate(targetSlug ? `/tienda/${targetSlug}/ventas` : '/tienda');
    }
  };

  return (
    <>
      <Navbar
        isBordered
        maxWidth="full"
        className="w-full bg-background/95 backdrop-blur-sm border-b border-divider h-12 lg:h-16 shrink-0"
        classNames={{
          wrapper: 'w-full max-w-full px-2 sm:px-4 lg:px-6 h-12 lg:h-16 gap-1.5',
        }}
      >
        {/* 1. Logo + Nombre sucursal (CSS truncate) + Punto de estado */}
        <NavbarContent justify="start" className="min-w-0 flex-1 gap-1.5 sm:gap-2.5">
          <NavbarBrand
            className="cursor-pointer hover:opacity-90 transition-opacity gap-2 flex items-center min-w-0 flex-1"
            onClick={() => navigate('/tienda')}
          >
            <div className="relative w-7 h-7 sm:w-9 sm:h-9 rounded-lg sm:rounded-xl overflow-hidden border border-default-200/80 dark:border-default-100 bg-default-100 flex items-center justify-center shrink-0">
              <AppLogo
                src={brandLogo}
                alt={storeDisplayName}
                className="w-full h-full object-cover"
                fallbackSrc={INVENTARYA_LOGO_PATH}
              />
            </div>

            <div className="flex min-w-0 items-center gap-1 sm:gap-2 flex-1">
              <span
                className="font-extrabold text-xs sm:text-sm lg:text-base text-foreground tracking-tight leading-tight truncate block min-w-0"
                title={storeDisplayName}
              >
                {storeDisplayName}
              </span>

              <div
                className="shrink-0"
                onClick={(e) => {
                  e.stopPropagation();
                }}
              >
                <OfflineStatusIndicator
                  connectivityState={connectivityState}
                  pendingCount={pendingCount}
                  totalAttention={totalAttention}
                  isSyncing={isSyncing}
                  onOpenPanel={() => setIsPanelOpen(true)}
                  isCompact={true}
                />
              </div>
            </div>
          </NavbarBrand>
        </NavbarContent>

        {/* Derecha: Ventas (PC >= 1024px), Notificaciones y Perfil */}
        <NavbarContent justify="end" className="w-fit shrink-0 gap-1 sm:gap-2">
          <div className="hidden lg:flex items-center">
            <Tooltip
              content={isSaleView ? 'Volver al Punto de Venta (Caja)' : 'Ver Historial y Reportes de Ventas'}
              delay={250}
              closeDelay={0}
            >
              <Button
                size="sm"
                variant={isSaleView ? 'solid' : 'flat'}
                color={isSaleView ? 'primary' : 'default'}
                startContent={
                  <LuReceipt
                    size={16}
                    className={isSaleView ? 'text-primary-foreground' : 'text-primary'}
                  />
                }
                onPress={handleToggleSales}
                className={`font-bold text-xs sm:text-sm px-3.5 h-9 rounded-xl border transition-colors ${
                  isSaleView
                    ? 'border-primary bg-primary text-primary-foreground shadow-sm shadow-primary/25'
                    : 'border-divider bg-default-100/80 hover:bg-default-200/80 text-foreground'
                }`}
              >
                Ventas
              </Button>
            </Tooltip>
          </div>

          <div className="flex items-center shrink-0">
            <NotificationCenter />
          </div>

          <div className="flex items-center shrink-0">
            <UserDropdown />
          </div>
        </NavbarContent>
      </Navbar>

      {isPanelOpen && (
        <Suspense fallback={null}>
          <OfflineSalesPanel
            isOpen={isPanelOpen}
            onClose={() => setIsPanelOpen(false)}
            sales={offlineSales}
            pendingCount={pendingCount}
            totalAttention={totalAttention}
            isSyncing={isSyncing}
            storeSlug={currentShop?.slug}
            storeName={currentShop?.name}
            hasDeficit={catalogFreshness.hasDeficit}
            deficitCount={catalogFreshness.deficitCount}
            onSyncPendingSales={syncPendingSales}
            onRetrySale={retrySale}
            onRetryLocal={retryLocalReconciliation}
            onRefreshCatalog={refreshCatalog}
          />
        </Suspense>
      )}
    </>
  );
};
