// @vitest-environment jsdom
import React from "react";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor, cleanup } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { TenantLayout } from "@/layouts/tenant/TenantLayout";
import { ReturnToWarehouseModal } from "@/modules/tenant/pos/pages/pos/modals/return-to-warehouse-modal";

const mockCan = vi.fn();
const mockGetShops = vi.fn();
const mockGetStoreProducts = vi.fn();
const mockReturnFromStoreToWarehouse = vi.fn();

let mockSetting: Record<string, any> = {
  enable_customers: true,
  enable_suppliers: true,
  enable_locations: true,
};

let mockShops: Array<{ id: string; name: string; slug: string }> = [
  { id: "store-1", name: "Sucursal Central", slug: "sucursal-central" },
  { id: "store-2", name: "Sucursal Norte", slug: "sucursal-norte" },
];

let mockStoreProducts = [
  {
    id: "inv-store-1",
    product_id: "prod-1",
    store_id: "store-1",
    stock_quantity: 12,
    unit: "Unidad",
    product: { id: "prod-1", name: "Coca Cola 2L", sku: "CC-2L" },
  },
];

vi.mock("@/modules/auth/store/tenantAuth.store", () => ({
  useTenantAuthStore: (selector: any) =>
    selector({
      can: mockCan,
      user: { name: "Admin", role: "admin" },
      logout: vi.fn(),
    }),
}));

vi.mock("@/modules/tenant/settings/store/settings/settings.store", () => ({
  useSettingStore: (selector: any) =>
    selector({
      setting: mockSetting,
      systemData: mockSetting,
    }),
}));

vi.mock("@/modules/tenant/pos/store/shops/shops.store", () => ({
  useShopsStore: (selector?: any) => {
    const state = { shops: mockShops, getShops: mockGetShops };
    return selector ? selector(state) : state;
  },
}));

vi.mock("@/modules/tenant/inventory/store/inventories/inv-shops.store", () => ({
  useStockStore: (selector?: any) => {
    const state = {
      storeProducts: mockStoreProducts,
      getStoreProducts: mockGetStoreProducts,
    };
    return selector ? selector(state) : state;
  },
}));

vi.mock("@/modules/tenant/inventory/store/movements/stock-movements.store", () => ({
  useStockMovementsStore: (selector?: any) => {
    const state = {
      isLoading: false,
      returnFromStoreToWarehouse: mockReturnFromStoreToWarehouse,
    };
    return selector ? selector(state) : state;
  },
}));

vi.mock("@/components/navbar/navbar-component", () => ({
  NavbarComponent: () => <div data-testid="navbar" />,
}));

describe("Inventarya V3 — Menú Puntos de Ventas, Almacén e Inventario y Devolución en POS", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    if (typeof (globalThis as any).CSS === "undefined") {
      (globalThis as any).CSS = { escape: (val: string) => val };
    } else if (!(globalThis as any).CSS.escape) {
      (globalThis as any).CSS.escape = (val: string) => val;
    }
    mockSetting = {
      enable_customers: true,
      enable_suppliers: true,
      enable_locations: true,
    };
    mockShops = [
      { id: "store-1", name: "Sucursal Central", slug: "sucursal-central" },
      { id: "store-2", name: "Sucursal Norte", slug: "sucursal-norte" },
    ];
    mockCan.mockReturnValue(true);
    mockGetStoreProducts.mockResolvedValue(undefined);
  });

  afterEach(() => {
    cleanup();
  });

  it("oculta Puntos de Ventas con 0 sucursales y deja solo Inventario en Almacén e Inventario", () => {
    mockShops = [];

    render(
      <MemoryRouter initialEntries={["/inventories"]}>
        <TenantLayout>
          <div>Contenido</div>
        </TenantLayout>
      </MemoryRouter>
    );

    expect(screen.queryByText("Puntos de Ventas")).toBeNull();
    expect(screen.getByText("Almacén e Inventario")).toBeTruthy();
    expect(screen.getByText("Inventario")).toBeTruthy();
    expect(screen.queryByText("Comprar")).toBeNull();
    expect(screen.queryByText("Distribuir")).toBeNull();
    expect(screen.queryByText("Devolver al almacén")).toBeNull();
  });

  it("muestra Puntos de Ventas como ítem normal con 1 sucursal", () => {
    mockShops = [{ id: "store-1", name: "Sucursal Central", slug: "sucursal-central" }];

    render(
      <MemoryRouter initialEntries={["/dashboard"]}>
        <TenantLayout>
          <div>Contenido</div>
        </TenantLayout>
      </MemoryRouter>
    );

    const link = screen.getByRole("link", { name: "Puntos de Ventas" });
    expect(link.getAttribute("href")).toBe("/tienda/sucursal-central");
    expect(screen.queryByRole("button", { name: "Puntos de Ventas" })).toBeNull();
  });

  it("muestra Puntos de Ventas en un select con 2+ sucursales y navega al POS elegido", async () => {
    render(
      <MemoryRouter initialEntries={["/dashboard"]}>
        <Routes>
          <Route
            path="*"
            element={
              <TenantLayout>
                <Routes>
                  <Route path="/dashboard" element={<div>Panel</div>} />
                  <Route path="/tienda/sucursal-norte" element={<div>POS Norte</div>} />
                </Routes>
              </TenantLayout>
            }
          />
        </Routes>
      </MemoryRouter>
    );

    const selectTrigger = screen.getByRole("button", { name: /Puntos de Ventas/i });
    fireEvent.click(selectTrigger);
    const option = await screen.findByRole("option", { name: "Sucursal Norte" });
    fireEvent.click(option);

    expect(await screen.findByText("POS Norte")).toBeTruthy();
  });

  it("ReturnToWarehouseModal en POS devuelve desde la sucursal activa al Almacén Central y maneja 422", async () => {
    mockReturnFromStoreToWarehouse.mockResolvedValueOnce({
      ok: false,
      errorMessage: "Stock insuficiente en la sucursal para realizar la devolución.",
    });

    render(
      <ReturnToWarehouseModal
        isOpen={true}
        onClose={vi.fn()}
        storeId="store-1"
        storeName="Sucursal Central"
      />
    );

    await waitFor(() => {
      expect(mockGetStoreProducts).toHaveBeenCalledWith("store-1");
    });

    expect(screen.getByText("Coca Cola 2L")).toBeTruthy();
    fireEvent.click(screen.getByRole("checkbox"));
    fireEvent.click(screen.getByRole("button", { name: /Devolver al almacén/i }));
    expect(await screen.findByText("Devolver productos al almacén")).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Confirmar" }));

    await waitFor(() => {
      expect(mockReturnFromStoreToWarehouse).toHaveBeenCalledWith({
        source_store_id: "store-1",
        notes: undefined,
        items: [{ inventory_store_id: "inv-store-1", quantity: 1 }],
      });
    });

    expect(
      await screen.findByText("Stock insuficiente en la sucursal para realizar la devolución.")
    ).toBeTruthy();
  });
});
