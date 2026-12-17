import React, { Suspense, lazy, useEffect, useState, useMemo, useCallback, useRef } from "react";
import { useParams, useNavigate, useSearchParams } from "react-router-dom";
import { Button } from "@nextui-org/react";
import { FaTriangleExclamation } from "react-icons/fa6";
import { toast } from "sonner";
import { CashRegisterPanel } from "../../cash-register/CashRegisterPanel";
import { useTenantAuthStore } from "@/modules/auth/store/tenantAuth.store";
import { useShopsStore } from "@/modules/tenant/pos/store/shops/shops.store";
import { useStockStore } from "@/modules/tenant/inventory/store/inventories/inv-shops.store";
import { useOrdersStore } from "@/modules/tenant/sales/store/orders/orders.store";
import { useShopCartStore } from "../../store/cart/shop-cart.store";
import { CartModal } from "./modals/cart-modal";
import { PosActionsMenu } from "./components/PosActionsMenu";
import { PosCatalogToolbar, StockFilterType } from "./components/PosCatalogToolbar";
import { PosCategoryBar } from "./components/PosCategoryBar";
import { PosProductCatalog } from "./components/PosProductCatalog";
import { PosDesktopCart } from "./components/PosDesktopCart";
import { PosMobileCheckoutBar } from "./components/PosMobileCheckoutBar";
import { usePosBarcodeResolver } from "@/modules/tenant/pos/hooks/usePosBarcodeResolver";
import { useCurrency } from "@/stores/currency/currency.store";
import { useOfflineSalesStatus } from "@/modules/tenant/pos/offline/hooks/useOfflineSalesStatus";
import { CatalogFreshnessIndicator } from "@/modules/tenant/pos/offline/components/CatalogFreshnessIndicator";
import { scannerAudio } from "@/utils/scannerAudio";
import { tenantApi } from "@/api";
import {
  getOfflineStore,
  getOfflineStoreProducts,
  cacheStoreInfo,
  cacheStoreProducts,
} from "@/modules/tenant/pos/offline/pos-db";
import {
  isBaseCatalogQuery,
  isCatalogSnapshotComplete,
  refreshCompleteOfflineCatalog,
} from "@/modules/tenant/pos/offline/offlineCatalog";
import { getLeafCategoryName } from "@/modules/tenant/pos/utils/category";

const ReturnToWarehouseModal = lazy(() =>
  import("./modals/return-to-warehouse-modal").then((m) => ({ default: m.ReturnToWarehouseModal }))
);
const BarcodeScannerModal = lazy(() =>
  import("./components/BarcodeScannerModal").then((m) => ({ default: m.BarcodeScannerModal }))
);
const ModalEditStoreInventory = lazy(() =>
  import("./modals/modal-edit-store-inventory").then((m) => ({ default: m.ModalEditStoreInventory }))
);
const ModalBrands = lazy(() =>
  import("@/components/modals/modal-brands").then((m) => ({ default: m.ModalBrands }))
);
const AlertDelete = lazy(() =>
  import("@/components/dialogs/alert-delete").then((m) => ({ default: m.AlertDelete }))
);
const OfflineSalesPanel = lazy(() =>
  import("@/modules/tenant/pos/offline/components/OfflineSalesPanel").then((m) => ({
    default: m.OfflineSalesPanel,
  }))
);

const getCatalogPageSize = (): number => {
  if (typeof window !== "undefined" && window.innerWidth < 768) {
    return 24;
  }
  return 30;
};

export const ShopHome: React.FC = () => {
  const { slug } = useParams<{ slug: string }>();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const token = useTenantAuthStore((state) => state.token);
  const user = useTenantAuthStore((state) => state.user);
  const can = useTenantAuthStore((state) => state.can);
  useCurrency();

  const [isLoading, setIsLoading] = useState(false);
  const [isModalBrandsOpen, setIsModalBrandsOpen] = useState(false);
  const [isReturnModalOpen, setIsReturnModalOpen] = useState(false);
  const [isCameraScannerOpen, setIsCameraScannerOpen] = useState(false);
  const [isOfflinePanelOpen, setIsOfflinePanelOpen] = useState(false);
  const [recentlyScannedId, setRecentlyScannedId] = useState<number | string | null>(null);

  // Redirección suave si viene con el antiguo query param ?tab=ventas
  useEffect(() => {
    if (searchParams.get("tab") === "ventas" && slug) {
      navigate(`/tienda/${slug}/ventas`, { replace: true });
    }
  }, [searchParams, slug, navigate]);

  // Filtros locales
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [debouncedSearch, setDebouncedSearch] = useState<string>("");
  const [activeCategory, setActiveCategory] = useState<string>("");
  const [activeBrand, setActiveBrand] = useState<string>("");
  const [stockFilter, setStockFilter] = useState<StockFilterType>("all");
  const [isSearchingBackend, setIsSearchingBackend] = useState<boolean>(false);
  const [viewMode, setViewMode] = useState<"cards" | "list">("cards");

  // Debounce de 300ms para búsqueda de texto contra backend
  useEffect(() => {
    const handler = setTimeout(() => {
      setDebouncedSearch(searchQuery);
    }, 300);
    return () => clearTimeout(handler);
  }, [searchQuery]);

  const searchInputRef = useRef<HTMLInputElement>(null);
  const sentinelRef = useRef<HTMLDivElement>(null);
  const catalogScrollRef = useRef<HTMLDivElement>(null);
  const loadedSlugRef = useRef<string | null>(null);
  const lastQueryKeyRef = useRef<string>("");

  // Edición de inventario en tienda (owner/admin)
  const [editingProduct, setEditingProduct] = useState<any | null>(null);
  const [isEditModalOpen, setIsEditModalOpen] = useState<boolean>(false);
  const canEditInventory = user?.role === "owner" || user?.role === "admin";

  const handleOpenEditModal = useCallback((prod: any) => {
    setEditingProduct(prod);
    setIsEditModalOpen(true);
  }, []);

  // Eliminación temporal con cuenta regresiva
  const [deleteRowId, setDeleteRowId] = useState<number | null>(null);
  const [deleteCountdown, setDeleteCountdown] = useState<number | null>(null);

  // Stores
  const decrementLocalStock = useStockStore((state) => state.decrementLocalStock);
  const shop = useShopsStore((state) => state.shop);
  const getShop = useShopsStore((state) => state.getShopBySlug);
  const getShops = useShopsStore((state) => state.getShops);
  const setOfflineShop = useShopsStore((state) => state.setOfflineShop);

  const storeProducts = useStockStore((state) => state.storeProducts);
  const categories = useStockStore((state) => state.categories);
  const getProducts = useStockStore((state) => state.getStoreProducts);
  const loadMoreProducts = useStockStore((state) => state.loadMoreStoreProducts);
  const hasMore = useStockStore((state) => state.hasMore);
  const isLoadingMore = useStockStore((state) => state.isLoadingMore);
  const deleteProduct = useStockStore((state) => state.inventoryDelete);
  const setOfflineProducts = useStockStore((state) => state.setOfflineProducts);

  const getSalesInStore = useOrdersStore((state) => state.getSalesInStore);

  // Cart Store reactivo (selectores atómicos para minimizar re-renders)
  const initCartForShop = useShopCartStore((state) => state.initCartForShop);
  const addItem = useShopCartStore((state) => state.addItem);
  const updateQty = useShopCartStore((state) => state.updateQty);
  const removeItem = useShopCartStore((state) => state.removeItem);
  const clearCart = useShopCartStore((state) => state.clearCart);
  const cart = useShopCartStore((state) => state.cart);
  const totalUnits = useShopCartStore((state) => state.totalUnits);
  const totalAmount = useShopCartStore((state) => state.totalAmount);
  const openCart = useShopCartStore((state) => state.openCart);

  const cartQtyMap = useMemo(() => {
    const map = new Map<number | string, number>();
    for (const item of cart) {
      map.set(item.inventory_id, item.quantity);
    }
    return map;
  }, [cart]);

  // Carga inicial sin duplicación con el efecto de filtros
  const loadInitialData = useCallback(async () => {
    if (!slug) return;
    setIsLoading(true);
    const pageSize = getCatalogPageSize();
    loadedSlugRef.current = slug;
    lastQueryKeyRef.current = `${slug}|||`;

    if (!navigator.onLine) {
      try {
        const [offlineShop, offlineProds] = await Promise.all([
          getOfflineStore(slug),
          getOfflineStoreProducts(slug),
        ]);
        if (offlineShop) setOfflineShop(offlineShop as any);
        if (offlineProds && offlineProds.length > 0) setOfflineProducts(offlineProds);
      } catch (err) {
        console.error("Error al cargar datos offline de IndexedDB:", err);
      } finally {
        setIsLoading(false);
      }
      return;
    }

    try {
      const promises: Promise<any>[] = [
        getShop(slug, token),
        getProducts(slug, { search: "", brands: "", categories: "", per_page: pageSize }),
        getSalesInStore(slug, token),
      ];
      if (useShopsStore.getState().shops.length === 0) {
        promises.push(getShops(token));
      }

      const [shopData] = await Promise.all(promises);
      if (shopData) {
        cacheStoreInfo(shopData);
      }

      if (slug && navigator.onLine) {
        isCatalogSnapshotComplete(undefined, slug).then((isComplete) => {
          if (!isComplete && navigator.onLine) {
            refreshCompleteOfflineCatalog(slug);
          }
        });
      }
    } catch (e) {
      console.warn("Error de conexión al cargar datos. Cargando desde IndexedDB...", e);
      try {
        const [offlineShop, offlineProds] = await Promise.all([
          getOfflineStore(slug),
          getOfflineStoreProducts(slug),
        ]);
        if (offlineShop) setOfflineShop(offlineShop as any);
        if (offlineProds && offlineProds.length > 0) setOfflineProducts(offlineProds);
      } catch (errDb) {
        console.error("Error en fallback a IndexedDB:", errDb);
      }
    } finally {
      setIsLoading(false);
    }
  }, [slug, token, getShop, getShops, getProducts, getSalesInStore, setOfflineShop, setOfflineProducts]);

  // Hook de estado offline (solo carga detalles completos cuando el panel se abre)
  const {
    sales: offlineSales,
    pendingCount,
    totalAttention,
    isOnline,
    isSyncing,
    catalogFreshness,
    isRefreshingCatalog,
    syncPendingSales,
    retrySale,
    retryLocalReconciliation,
    refreshCatalog,
  } = useOfflineSalesStatus({
    storeSlug: slug,
    includeDetails: isOfflinePanelOpen,
    onSyncComplete: () => {
      if (slug && token && navigator.onLine) {
        getProducts(slug, {
          search: debouncedSearch.trim(),
          brands: activeBrand,
          categories: activeCategory,
          per_page: getCatalogPageSize(),
        });
        getSalesInStore(slug, token);
      }
    },
  });

  const handleReturn = useCallback(
    async (inventoryId: number | string) => {
      try {
        await tenantApi.delete(`/inventory-stores/${inventoryId}`);
        toast.success("Producto devuelto al almacén correctamente.");
        loadInitialData();
      } catch {
        toast.error("Error al devolver el producto al almacén.");
      }
    },
    [loadInitialData]
  );

  const handleAddToCart = useCallback(
    (prod: any) => {
      addItem(prod, 1);
      scannerAudio.playSuccess();
    },
    [addItem]
  );

  const handleUpdateQty = useCallback(
    (inventoryId: number | string, newQty: number) => {
      updateQty(inventoryId, newQty);
    },
    [updateQty]
  );

  const handleViewProduct = useCallback(
    (productId: number | string) => {
      navigate(`/products/${productId}`);
    },
    [navigate]
  );

  // Redirigir si no hay slug y reiniciar filtros al cambiar de tienda
  useEffect(() => {
    if (!slug) {
      navigate("/shops", { replace: true });
      return;
    }
    initCartForShop(slug);
    setSearchQuery("");
    setDebouncedSearch("");
    setActiveCategory("");
    setActiveBrand("");
    setStockFilter("all");
  }, [slug, navigate, initCartForShop]);

  useEffect(() => {
    loadInitialData();
  }, [loadInitialData]);

  // Filtro directo en backend al cambiar búsqueda, categoría o marca (sin duplicar carga inicial)
  useEffect(() => {
    if (!slug || !navigator.onLine) return;
    const queryKey = `${slug}|${debouncedSearch.trim()}|${activeCategory}|${activeBrand}`;
    if (loadedSlugRef.current !== slug || lastQueryKeyRef.current === queryKey) {
      return;
    }
    lastQueryKeyRef.current = queryKey;

    let isSubscribed = true;
    setIsSearchingBackend(true);

    getProducts(slug, {
      search: debouncedSearch.trim(),
      categories: activeCategory,
      brands: activeBrand,
      per_page: getCatalogPageSize(),
    }).finally(() => {
      if (isSubscribed) {
        setIsSearchingBackend(false);
      }
    });

    catalogScrollRef.current?.scrollTo({ top: 0, behavior: "smooth" });

    return () => {
      isSubscribed = false;
    };
  }, [slug, debouncedSearch, activeCategory, activeBrand, getProducts]);

  // Infinite scroll
  const handleLoadMore = useCallback(() => {
    if (!slug || !hasMore || isLoadingMore || !navigator.onLine) return;
    loadMoreProducts(slug, {
      search: debouncedSearch.trim(),
      brands: activeBrand,
      categories: activeCategory,
      per_page: getCatalogPageSize(),
    });
  }, [slug, hasMore, isLoadingMore, debouncedSearch, activeBrand, activeCategory, loadMoreProducts]);

  useEffect(() => {
    if (!sentinelRef.current || !slug) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting) {
          handleLoadMore();
        }
      },
      {
        root: catalogScrollRef.current || null,
        rootMargin: "300px",
        threshold: 0,
      }
    );
    observer.observe(sentinelRef.current);
    return () => observer.disconnect();
  }, [handleLoadMore, slug]);

  const handleCatalogScroll = useCallback(() => {
    if (!catalogScrollRef.current || isLoadingMore || !hasMore || !navigator.onLine) return;
    const { scrollTop, scrollHeight, clientHeight } = catalogScrollRef.current;
    if (scrollHeight - scrollTop - clientHeight < 250) {
      handleLoadMore();
    }
  }, [handleLoadMore, isLoadingMore, hasMore]);

  // Guardar en IndexedDB si no hay filtros activos y el catálogo base está completo
  useEffect(() => {
    const isUnfiltered = isBaseCatalogQuery({
      search: searchQuery,
      categories: activeCategory,
      brands: activeBrand,
      stock_filter: stockFilter,
    });

    if (slug && storeProducts && storeProducts.length > 0 && navigator.onLine && !hasMore && isUnfiltered) {
      cacheStoreProducts(slug, storeProducts, { isComplete: true });
    }
  }, [slug, storeProducts, hasMore, searchQuery, activeCategory, activeBrand, stockFilter]);

  // Eliminación con temporizador
  const handleConfirmDelete = useCallback(async () => {
    if (deleteRowId && token) {
      await deleteProduct(deleteRowId, token);
      setDeleteRowId(null);
      setDeleteCountdown(null);
      if (slug) {
        getProducts(
          slug,
          { search: searchQuery, brands: activeBrand, categories: activeCategory, per_page: getCatalogPageSize() },
          token
        );
      }
    }
  }, [deleteRowId, token, deleteProduct, slug, getProducts, searchQuery, activeBrand, activeCategory]);

  useEffect(() => {
    if (deleteCountdown !== null && deleteCountdown > 0) {
      const timer = setTimeout(() => setDeleteCountdown(deleteCountdown - 1), 1000);
      return () => clearTimeout(timer);
    }
    if (deleteCountdown === 0) {
      handleConfirmDelete();
    }
  }, [deleteCountdown, handleConfirmDelete]);

  const handleCancelDelete = useCallback(() => {
    setDeleteRowId(null);
    setDeleteCountdown(null);
  }, []);

  // Productos aplanados
  const flattenedProducts = useMemo(() => {
    const list: any[] = [];
    (storeProducts || []).forEach((group: any) => {
      const catId = group.category_id || "";
      const catObj = categories.find(
        (c: any) => (c.id && c.id === catId) || (c.slug && c.slug === group.slug_category)
      );
      const rawCatName = group.category || catObj?.name || group.category_path || "";
      const catName = getLeafCategoryName(rawCatName);
      const catColor = group.color || catObj?.color || "#6366f1";
      const catSlug = group.slug_category || catObj?.slug || "";
      (group.products || []).forEach((prod: any) => {
        list.push({
          ...prod,
          category_name:
            catName ||
            getLeafCategoryName(prod.category_name) ||
            getLeafCategoryName(prod.category?.name) ||
            "",
          category_color: catColor || prod.category_color || prod.category?.color || "#6366f1",
          category_slug: catSlug || prod.category_slug || prod.category?.slug || "",
          category_id: catId || prod.category_id || prod.category?.id || "",
        });
      });
    });
    return list;
  }, [storeProducts, categories]);

  // Filtrado reactivo
  const filteredProducts = useMemo(() => {
    if (!navigator.onLine) {
      return flattenedProducts.filter((p) => {
        if (searchQuery.trim()) {
          const terms = searchQuery.toLowerCase().trim().split(/\s+/);
          const targetText = `${p.name || ""} ${p.sku || ""} ${p.barcode || ""} ${p.brand || ""}`.toLowerCase();
          if (!terms.every((t) => targetText.includes(t))) return false;
        }
        if (activeCategory) {
          const matchById = p.category_id && String(p.category_id) === String(activeCategory);
          const matchBySlug = p.category_slug && String(p.category_slug) === String(activeCategory);
          const matchByName =
            p.category_name && String(p.category_name).toLowerCase() === String(activeCategory).toLowerCase();
          if (!matchById && !matchBySlug && !matchByName) return false;
        }
        if (activeBrand) {
          const brandMatch =
            p.brand === activeBrand ||
            p.brand_slug === activeBrand ||
            (p.brand || "").toLowerCase() === activeBrand.toLowerCase() ||
            (p.brand_name || "").toLowerCase() === activeBrand.toLowerCase();
          if (!brandMatch) return false;
        }
        const stock = Number(p.stock_quantity ?? p.stock ?? 0);
        const minStock = Number(p.min_stock ?? 0);
        if (stockFilter === "in_stock" && stock <= 0) return false;
        if (stockFilter === "out_of_stock" && stock > 0) return false;
        if (stockFilter === "low_stock" && (stock <= 0 || stock > minStock)) return false;
        return true;
      });
    }

    if (stockFilter === "all") {
      return flattenedProducts;
    }

    return flattenedProducts.filter((p) => {
      const stock = Number(p.stock_quantity ?? p.stock ?? 0);
      const minStock = Number(p.min_stock ?? 0);
      if (stockFilter === "in_stock" && stock <= 0) return false;
      if (stockFilter === "out_of_stock" && stock > 0) return false;
      if (stockFilter === "low_stock" && (stock <= 0 || stock > minStock)) return false;
      return true;
    });
  }, [flattenedProducts, searchQuery, activeCategory, activeBrand, stockFilter]);

  // Escaneo de código de barras inmediato (sin esperar al debounce)
  const { resolveScannedProduct, isResolvingScan } = usePosBarcodeResolver({
    slug,
    onSuccess: (matched) => {
      const targetId = matched.inventory_id ?? matched.id;
      setRecentlyScannedId(targetId);
      setTimeout(() => setRecentlyScannedId(null), 1200);
    },
  });

  const handleBarcodeScan = useCallback(
    async (codeToScan: string) => {
      return await resolveScannedProduct(codeToScan);
    },
    [resolveScannedProduct]
  );

  const handleClearSearch = useCallback(() => {
    setSearchQuery("");
    setDebouncedSearch("");
  }, []);

  const handleClearAllFilters = useCallback(() => {
    setSearchQuery("");
    setDebouncedSearch("");
    setActiveCategory("");
    setActiveBrand("");
    setStockFilter("all");
  }, []);

  // Listener global de pistola de código de barras y atajos (F2, F4, Escape)
  useEffect(() => {
    let buffer = "";
    let lastKeyTime = Date.now();

    const handleGlobalKeyDown = (e: KeyboardEvent) => {
      if (e.key === "F2") {
        e.preventDefault();
        searchInputRef.current?.focus();
        searchInputRef.current?.select();
        return;
      }

      if (e.key === "F4") {
        e.preventDefault();
        if (cart.length > 0) {
          openCart();
        } else {
          toast.info("El carrito está vacío. Agrega o escanea productos primero.");
        }
        return;
      }

      if (e.key === "Escape") {
        handleClearSearch();
        searchInputRef.current?.focus();
        return;
      }

      const now = Date.now();
      const isFastBurst = now - lastKeyTime < 50;
      lastKeyTime = now;

      const activeElement = document.activeElement;
      const isInput =
        activeElement &&
        activeElement !== searchInputRef.current &&
        (activeElement.tagName === "INPUT" || activeElement.tagName === "TEXTAREA");

      if (isInput && !isFastBurst) {
        buffer = "";
        return;
      }

      if (e.key === "Enter") {
        if (buffer.length >= 2) {
          e.preventDefault();
          handleBarcodeScan(buffer);
          buffer = "";
        }
      } else if (e.key.length === 1) {
        if (buffer.length === 0 || isFastBurst) {
          buffer += e.key;
        } else {
          buffer = e.key;
        }
      }
    };

    window.addEventListener("keydown", handleGlobalKeyDown);
    return () => window.removeEventListener("keydown", handleGlobalKeyDown);
  }, [cart.length, openCart, handleBarcodeScan, handleClearSearch]);

  const canReturnToWarehouse = can("inventory:return-to-warehouse");
  const canViewInventory = can("inventory:view");

  return (
    <div className="h-full w-full max-w-[110rem] mx-auto flex flex-col min-h-0 gap-1 sm:gap-2">
      {/* CAJA + ACCIONES ADMINISTRATIVAS AGRUPADAS */}
      {shop?.id && shop.slug === slug && (
        <div className="flex items-center justify-between gap-1.5 sm:gap-2">
          <div className="flex-1 min-w-0">
            <CashRegisterPanel storeId={String(shop.id)} storeName={shop.name} />
          </div>
          <PosActionsMenu
            canReturnToWarehouse={canReturnToWarehouse}
            canViewInventory={canViewInventory}
            onOpenReturnModal={() => setIsReturnModalOpen(true)}
            onNavigateInventory={() => navigate("/inventories")}
          />
        </div>
      )}

      {/* MODALES CON CARGA DIFERIDA */}
      {isReturnModalOpen && shop?.id && shop.slug === slug && (
        <Suspense fallback={null}>
          <ReturnToWarehouseModal
            isOpen={isReturnModalOpen}
            onClose={() => setIsReturnModalOpen(false)}
            storeId={String(shop.id)}
            storeName={shop.name}
            onSuccess={() => loadInitialData()}
          />
        </Suspense>
      )}

      <CartModal
        shopId={shop?.id}
        slug={slug}
        onSaleCompleted={(_, soldItems) => {
          if (soldItems && soldItems.length > 0) {
            decrementLocalStock(soldItems);
          } else {
            loadInitialData();
          }
        }}
      />

      {isCameraScannerOpen && (
        <Suspense fallback={null}>
          <BarcodeScannerModal
            isOpen={isCameraScannerOpen}
            onClose={() => setIsCameraScannerOpen(false)}
            onScan={(code) => {
              handleBarcodeScan(code);
            }}
          />
        </Suspense>
      )}

      {isEditModalOpen && (
        <Suspense fallback={null}>
          <ModalEditStoreInventory
            isOpen={isEditModalOpen}
            onClose={() => {
              setIsEditModalOpen(false);
              setEditingProduct(null);
            }}
            product={editingProduct}
            onSuccess={() => {
              loadInitialData();
            }}
          />
        </Suspense>
      )}

      {isModalBrandsOpen && (
        <Suspense fallback={null}>
          <ModalBrands
            isOpen={isModalBrandsOpen}
            onClose={() => setIsModalBrandsOpen(false)}
            selectBrands={(brand) => {
              setActiveBrand(brand);
              setIsModalBrandsOpen(false);
            }}
            currentBrand={activeBrand}
          />
        </Suspense>
      )}

      {deleteRowId !== null && (
        <Suspense fallback={null}>
          <AlertDelete
            handleConfirmDelete={handleConfirmDelete}
            handleCancelDelete={handleCancelDelete}
            deleteCountdown={deleteCountdown}
            message="¿Estás seguro de quitar este producto del inventario de esta tienda?"
          />
        </Suspense>
      )}

      {/* INDICADOR DE FRESCURA DEL CATÁLOGO / ALERTAS DE ATENCIÓN (sin duplicar OfflineStatusIndicator) */}
      {(totalAttention > 0 || !isOnline || catalogFreshness.hasDeficit || isRefreshingCatalog) && (
        <div className="flex items-center justify-between gap-2 px-0.5 min-w-0 flex-wrap">
          <CatalogFreshnessIndicator
            freshness={catalogFreshness}
            isRefreshing={isRefreshingCatalog}
            onRefresh={refreshCatalog}
            isOnline={isOnline}
          />

          {totalAttention > 0 && (
            <Button
              size="sm"
              color="danger"
              variant="flat"
              startContent={<FaTriangleExclamation className="text-xs" />}
              onPress={() => setIsOfflinePanelOpen(true)}
              className="h-6 text-[11px] font-bold px-2 rounded-full"
            >
              {totalAttention} requiere{totalAttention > 1 ? "n" : ""} atención
            </Button>
          )}
        </div>
      )}

      {isOfflinePanelOpen && (
        <Suspense fallback={null}>
          <OfflineSalesPanel
            isOpen={isOfflinePanelOpen}
            onClose={() => setIsOfflinePanelOpen(false)}
            sales={offlineSales}
            pendingCount={pendingCount}
            totalAttention={totalAttention}
            isSyncing={isSyncing}
            storeSlug={slug}
            storeName={shop?.name}
            hasDeficit={catalogFreshness.hasDeficit}
            deficitCount={catalogFreshness.deficitCount}
            onSyncPendingSales={syncPendingSales}
            onRetrySale={retrySale}
            onRetryLocal={retryLocalReconciliation}
            onRefreshCatalog={refreshCatalog}
          />
        </Suspense>
      )}

      {/* LAYOUT SPLIT-SCREEN: CATÁLOGO + TICKET EN ESCRITORIO */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-2 sm:gap-3 lg:gap-4 items-stretch flex-1 min-h-0 h-full">
        <div className="lg:col-span-7 xl:col-span-8 flex flex-col h-full min-h-0 gap-1 sm:gap-2 min-w-0">
          {/* BARRA DE BÚSQUEDA, FILTROS COMPACTOS Y CATEGORÍAS */}
          <div className="shrink-0 bg-background z-10 flex flex-col gap-1.5 sm:gap-2 pb-1 sm:pb-1.5">
            <PosCatalogToolbar
              searchInputRef={searchInputRef}
              searchQuery={searchQuery}
              onSearchChange={setSearchQuery}
              onClearSearch={handleClearSearch}
              onImmediateScan={async (code) => {
                await handleBarcodeScan(code);
              }}
              onOpenCameraScanner={() => setIsCameraScannerOpen(true)}
              isSearchingBackend={isSearchingBackend}
              isResolvingScan={isResolvingScan}
              stockFilter={stockFilter}
              onStockFilterChange={setStockFilter}
              activeBrand={activeBrand}
              onOpenBrandsModal={() => setIsModalBrandsOpen(true)}
              activeCategory={activeCategory}
              onClearAllFilters={handleClearAllFilters}
              viewMode={viewMode}
              onViewModeChange={setViewMode}
              filteredCount={filteredProducts.length}
            />

            <PosCategoryBar
              categories={categories}
              activeCategory={activeCategory}
              onSelectCategory={setActiveCategory}
              totalLoadedCount={flattenedProducts.length}
            />
          </div>

          <PosProductCatalog
            catalogScrollRef={catalogScrollRef}
            sentinelRef={sentinelRef}
            onScroll={handleCatalogScroll}
            isLoading={isLoading}
            isSearchingBackend={isSearchingBackend}
            viewMode={viewMode}
            filteredProducts={filteredProducts}
            totalLoadedCount={flattenedProducts.length}
            searchQuery={searchQuery}
            activeCategory={activeCategory}
            activeBrand={activeBrand}
            stockFilter={stockFilter}
            onResetFilters={handleClearAllFilters}
            cartQtyMap={cartQtyMap}
            recentlyScannedId={recentlyScannedId}
            canEditInventory={canEditInventory}
            isOnline={isOnline}
            onAddToCart={handleAddToCart}
            onUpdateQty={handleUpdateQty}
            onOpenEdit={handleOpenEditModal}
            onReturn={handleReturn}
            onViewProduct={handleViewProduct}
            hasMore={hasMore}
            isLoadingMore={isLoadingMore}
            onLoadMore={handleLoadMore}
            hasMobileCheckoutBar={cart.length > 0}
          />
        </div>

        <PosDesktopCart
          cart={cart}
          totalUnits={totalUnits}
          totalAmount={totalAmount}
          recentlyScannedId={recentlyScannedId}
          onUpdateQty={handleUpdateQty}
          onRemoveItem={removeItem}
          onClearCart={clearCart}
          onOpenCart={openCart}
        />
      </div>

      <PosMobileCheckoutBar
        cartCount={cart.length}
        totalUnits={totalUnits}
        totalAmount={totalAmount}
        onOpenCart={openCart}
      />
    </div>
  );
};

export default ShopHome;
