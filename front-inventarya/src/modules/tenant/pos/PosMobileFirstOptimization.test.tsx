// @vitest-environment jsdom
import React from "react";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor, cleanup } from "@testing-library/react";
import { OfflineStatusIndicator } from "./offline/components/OfflineStatusIndicator";
import { PosCatalogToolbar } from "./pages/pos/components/PosCatalogToolbar";
import { PosMobileCheckoutBar } from "./pages/pos/components/PosMobileCheckoutBar";
import { PosBottomNav } from "@/layouts/pos/PosBottomNav";
import { MemoryRouter } from "react-router-dom";
import { useSettingStore } from "@/modules/tenant/settings/store/settings/settings.store";
import { tenantApi } from "@/api";

vi.mock("@/api", () => ({
  tenantApi: {
    get: vi.fn(),
    post: vi.fn(),
    delete: vi.fn(),
  },
}));

vi.mock("@/modules/tenant/pos/store/shops/shops.store", () => ({
  useShopsStore: (selector: any) =>
    selector({
      shop: { id: "s1", name: "Sucursal Centro", slug: "sucursal-centro" },
    }),
}));

vi.mock("@/modules/tenant/pos/store/cart/shop-cart.store", () => ({
  useShopCartStore: (selector: any) =>
    selector({
      totalUnits: 3,
      openCart: vi.fn(),
    }),
}));

vi.mock("@/components/ui/PriceDisplay", () => ({
  PriceDisplay: ({ amount }: { amount: number }) => <span>Bs {amount.toFixed(2)}</span>,
}));

describe("INVENTARYA V3 — POS Mobile-First & Performance", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    if (typeof window !== "undefined" && !window.CSS) {
      (window as any).CSS = { escape: (s: string) => s };
    }
  });

  afterEach(() => {
    cleanup();
  });

  it("OfflineStatusIndicator muestra solo el punto de estado sin textos visibles y abre el panel al pulsar", () => {
    const onOpenPanel = vi.fn();
    const states: Array<"online" | "offline" | "server_unavailable" | "reconnecting"> = [
      "online",
      "offline",
      "server_unavailable",
      "reconnecting",
    ];

    for (const st of states) {
      const { unmount } = render(
        <OfflineStatusIndicator
          connectivityState={st}
          pendingCount={0}
          totalAttention={0}
          onOpenPanel={onOpenPanel}
        />
      );

      expect(screen.queryByText(/Conectado|Online|Sin conexión|Servidor caído|Reconectando/i)).toBeNull();
      const btn = screen.getByRole("button", { name: /Abrir panel de sincronización/i });
      fireEvent.click(btn);
      unmount();
    }

    expect(onOpenPanel).toHaveBeenCalledTimes(4);
  });

  it("OfflineStatusIndicator conserva contador de pendientes y conflictos cuando son > 0", () => {
    render(
      <OfflineStatusIndicator
        connectivityState="offline"
        pendingCount={4}
        totalAttention={2}
        isSyncing={false}
        onOpenPanel={vi.fn()}
      />
    );

    expect(screen.getByText("4")).toBeDefined();
    expect(screen.getByText("2")).toBeDefined();
    expect(screen.queryByText(/Sin conexión/i)).toBeNull();
  });

  it("PosCatalogToolbar integra filtros compactos sin botones flotantes y escanea al presionar Enter", async () => {
    const onImmediateScan = vi.fn().mockResolvedValue(undefined);
    const onStockFilterChange = vi.fn();
    const ref = React.createRef<HTMLInputElement>();

    render(
      <PosCatalogToolbar
        searchInputRef={ref}
        searchQuery="777000111"
        onSearchChange={vi.fn()}
        onClearSearch={vi.fn()}
        onImmediateScan={onImmediateScan}
        onOpenCameraScanner={vi.fn()}
        isSearchingBackend={false}
        isResolvingScan={false}
        stockFilter="in_stock"
        onStockFilterChange={onStockFilterChange}
        activeBrand=""
        onOpenBrandsModal={vi.fn()}
        activeCategory=""
        onClearAllFilters={vi.fn()}
        viewMode="cards"
        onViewModeChange={vi.fn()}
        filteredCount={12}
      />
    );

    const searchInput = screen.getByPlaceholderText("Buscar o escanear código...");
    fireEvent.keyDown(searchInput, { key: "Enter" });

    await waitFor(() => {
      expect(onImmediateScan).toHaveBeenCalledWith("777000111");
    });

    // Abrir popover de filtros compacto
    const filterBtn = screen.getByRole("button", { name: "Filtros y vista de catálogo" });
    fireEvent.click(filterBtn);

    await waitFor(() => {
      expect(screen.getByText("Filtros y Vista")).toBeDefined();
      expect(screen.getByText("Stock bajo")).toBeDefined();
    });
  });

  it("PosMobileCheckoutBar solo se renderiza con productos en carrito y usa la variable compartida de altura", () => {
    const { rerender } = render(
      <MemoryRouter>
        <PosMobileCheckoutBar
          cartCount={0}
          totalUnits={0}
          totalAmount={0}
          onOpenCart={vi.fn()}
        />
        <PosBottomNav />
      </MemoryRouter>
    );

    expect(screen.queryByRole("button", { name: "Cobrar" })).toBeNull();

    rerender(
      <MemoryRouter>
        <PosMobileCheckoutBar
          cartCount={2}
          totalUnits={3}
          totalAmount={45.5}
          onOpenCart={vi.fn()}
        />
        <PosBottomNav />
      </MemoryRouter>
    );

    const checkoutBtn = screen.getByRole("button", { name: "Cobrar" });
    expect(checkoutBtn).toBeDefined();
    expect(checkoutBtn.parentElement?.className).toContain("--pos-bottom-nav-height");
  });

  it("getSystemData deduplica solicitudes simultáneas y reutiliza datos cacheados", async () => {
    useSettingStore.setState({ setting: null });
    vi.mocked(tenantApi.get).mockResolvedValueOnce({
      data: {
        setting: { business_name: "Tienda Test", currency: "BOB" },
      },
    } as any);

    await Promise.all([
      useSettingStore.getState().getSystemData(true),
      useSettingStore.getState().getSystemData(),
      useSettingStore.getState().getSystemData(),
    ]);

    expect(tenantApi.get).toHaveBeenCalledTimes(1);

    // Llamada posterior dentro del TTL no vuelve a pedir /system-data
    await useSettingStore.getState().getSystemData();
    expect(tenantApi.get).toHaveBeenCalledTimes(1);
  });
});
