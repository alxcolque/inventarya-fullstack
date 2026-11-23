// @vitest-environment jsdom
import React from "react";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor, cleanup } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { TenantLayout } from "@/layouts/tenant/TenantLayout";
import { DistributePage } from "./distribute-page";
import { ReturnToWarehousePage } from "./return-to-warehouse-page";

const mockCan = vi.fn();
const mockGetShops = vi.fn();
const mockGetWarehouseProducts = vi.fn();
const mockGetStoreProducts = vi.fn();
const mockAddToCart = vi.fn();
const mockAddAllToCart = vi.fn();
const mockCreateMovement = vi.fn();
const mockReturnFromStoreToWarehouse = vi.fn();

let mockSetting: Record<string, any> = {
  enable_customers: true,
  enable_suppliers: true,
  enable_locations: true,
};

let mockShops = [
  { id: "store-1", name: "Sucursal Central", slug: "sucursal-central" },
  { id: "store-2", name: "Sucursal Norte", slug: "sucursal-norte" },
];

let mockWarehouseProducts = [
  {
    id: "wh-1",
    product_id: "prod-1",
    stock_quantity: 25,
    price: 10,
    sale_price: 15,
    unit: "Unidad",
    product: { id: "prod-1", name: "Coca Cola 2L", sku: "CC-2L" },
  },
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

vi.mock("../../store/inventories/inv-warehouse.store", () => ({
  useWarehouseStore: (selector?: any) => {
    const state = {
      warehouseProducts: mockWarehouseProducts,
      getWarehouseProducts: mockGetWarehouseProducts,
      isLoadingProducts: false,
    };
    return selector ? selector(state) : state;
  },
}));

vi.mock("../../store/inventories/inv-shops.store", () => ({
  useStockStore: (selector?: any) => {
    const state = {
      storeProducts: mockStoreProducts,
      getStoreProducts: mockGetStoreProducts,
    };
    return selector ? selector(state) : state;
  },
}));

vi.mock("../../store/movements/stock-movements.store", () => ({
  useStockMovementsStore: (selector?: any) => {
    const state = {
      cartItems: [],
      movements: [],
      totalCartItems: 0,
      totalCartUnits: 0,
      isLoading: false,
      addToCart: mockAddToCart,
      addAllToCart: mockAddAllToCart,
      createMovement: mockCreateMovement,
      returnFromStoreToWarehouse: mockReturnFromStoreToWarehouse,
      getMovements: vi.fn(),
      returnMovement: vi.fn(),
      receiveMovement: vi.fn(),
    };
    return selector ? selector(state) : state;
  },
}));

vi.mock("@/components/navbar/navbar-component", () => ({
  NavbarComponent: () => <div data-testid="navbar" />,
}));

vi.mock("./drawer-transfer-cart", () => ({
  DrawerTransferCart: () => <div data-testid="drawer-transfer-cart" />,
}));

vi.mock("./modal-dispatch-success", () => ({
  ModalDispatchSuccess: () => null,
}));

vi.mock("./modal-movements-history", () => ({
  ModalMovementsHistory: () => null,
}));

describe("Inventarya V3 — Menú de 2 niveles y Logística Almacén <-> Sucursales", () => {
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
    mockCan.mockReturnValue(true);
    mockGetStoreProducts.mockResolvedValue(undefined);
  });

  afterEach(() => {
    cleanup();
  });

  it("renderiza el menú tenant en máximo dos niveles y respeta permisos y feature flags", () => {
    mockSetting = {
      enable_customers: false,
      enable_suppliers: true,
      enable_locations: false,
    };
    mockCan.mockImplementation((perm: string) => perm !== "inventory:return-to-warehouse");

    render(
      <MemoryRouter initialEntries={["/inventories/distribute"]}>
        <TenantLayout>
          <div>Contenido</div>
        </TenantLayout>
      </MemoryRouter>
    );

    expect(screen.getByText("Almacén e Inventario")).toBeTruthy();
    expect(screen.getByText("Comprar")).toBeTruthy();
    expect(screen.getByText("Distribuir")).toBeTruthy();
    expect(screen.queryByText("Devolver al almacén")).toBeNull();
    expect(screen.queryByText("Clientes")).toBeNull();
    expect(screen.getByText("Proveedores")).toBeTruthy();
    expect(screen.queryByText("Ubicaciones")).toBeNull();
  });

  it("Distribuir permite alternar entre Seleccionar productos y Todo el inventario sin sucursal origen", () => {
    render(
      <MemoryRouter>
        <DistributePage />
      </MemoryRouter>
    );

    expect(screen.getByText(/Distribuir desde Almacén a Sucursal/i)).toBeTruthy();
    expect(screen.queryByText(/Sucursal origen/i)).toBeNull();
    expect(screen.getByText("Coca Cola 2L")).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Todo el inventario" }));
    expect(screen.getByText(/Distribución de todo el inventario filtrado/i)).toBeTruthy();
  });

  it("Devolver al almacén exige sucursal origen, destino fijo Almacén Central, confirma y maneja error 422", async () => {
    mockReturnFromStoreToWarehouse.mockResolvedValueOnce({
      ok: false,
      errorMessage: "Stock insuficiente en la sucursal para realizar la devolución.",
    });

    render(
      <MemoryRouter>
        <ReturnToWarehousePage />
      </MemoryRouter>
    );

    expect((screen.getByDisplayValue("Almacén Central") as HTMLInputElement).readOnly).toBe(true);
    expect(screen.queryByText(/Sucursal destino/i)).toBeNull();

    // Seleccionar sucursal origen
    const selectTrigger = screen.getByRole("button", { name: /Sucursal origen/i });
    fireEvent.click(selectTrigger);
    const option = await screen.findByRole("option", { name: "Sucursal Central" });
    fireEvent.click(option);

    await waitFor(() => {
      expect(mockGetStoreProducts).toHaveBeenCalledWith("store-1");
    });

    // Seleccionar producto y confirmar
    const checkbox = screen.getByRole("checkbox");
    fireEvent.click(checkbox);

    fireEvent.click(screen.getByRole("button", { name: /Confirmar devolución/i }));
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
