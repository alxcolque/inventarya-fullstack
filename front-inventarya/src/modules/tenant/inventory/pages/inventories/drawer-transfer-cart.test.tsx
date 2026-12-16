// @vitest-environment jsdom
import React from "react";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor, cleanup } from "@testing-library/react";
import { DrawerTransferCart } from "./drawer-transfer-cart";

const mockCreateMovement = vi.fn().mockResolvedValue({ id: "mov-1" });
const mockUpdateQuantity = vi.fn();
const mockUpdateSalePrice = vi.fn();
const mockUpdateMinStock = vi.fn();
const mockToastError = vi.fn();

const mockCartItems = [
  {
    cart_item_id: "inv_1",
    inventory_id: "1",
    product_id: "prod-1",
    product_name: "Aceite 1L",
    thumbnail: "",
    category: "Abarrotes",
    brand: "Fino",
    sku: "AC-1",
    warehouse_unit: "Botella",
    unit: "Botella",
    min_stock: 2,
    available_stock: 20,
    quantity: 1,
    cost_price: 12,
    sale_price: 16.5,
    expiration_date: null,
  },
];

vi.mock("sonner", () => ({
  toast: {
    error: (...args: any[]) => mockToastError(...args),
    success: vi.fn(),
    warning: vi.fn(),
    info: vi.fn(),
  },
}));

vi.mock("../../store/movements/stock-movements.store", () => ({
  useStockMovementsStore: () => ({
    cartItems: mockCartItems,
    addToCart: vi.fn(),
    addAllToCart: vi.fn(),
    removeFromCart: vi.fn(),
    updateQuantity: mockUpdateQuantity,
    updateSalePrice: mockUpdateSalePrice,
    updateUnit: vi.fn(),
    updateMinStock: mockUpdateMinStock,
    updateExpirationDate: vi.fn(),
    clearCart: vi.fn(),
    createMovement: mockCreateMovement,
    isLoading: false,
    totalCartItems: 1,
    totalCartUnits: 1,
  }),
}));

vi.mock("../../store/inventories/inv-warehouse.store", () => ({
  useWarehouseStore: Object.assign(
    (selector: any) => selector({ warehouseProducts: [] }),
    { getState: () => ({ warehouseProducts: [], getWarehouseProducts: vi.fn() }) }
  ),
}));

vi.mock("@/modules/tenant/products/store/categories/categories.store", () => ({
  useCategoriesStore: (selector: any) => selector({ categories: [] }),
}));

vi.mock("@/modules/tenant/pos/store/shops/shops.store", () => ({
  useShopsStore: Object.assign(
    (selector: any) => selector({ shops: [{ id: "store-1", name: "Sucursal 1" }], getShops: vi.fn() }),
    { getState: () => ({ shops: [{ id: "store-1", name: "Sucursal 1" }] }) }
  ),
}));

vi.mock("@/stores", () => ({
  useCurrencyStore: (selector: any) => selector({ symbol: "Bs" }),
}));

vi.mock("@/hooks", () => ({
  useMobileKeyboardViewport: () => ({
    viewportHeight: 800,
    isKeyboardOpen: false,
    isMobile: false,
    prefersReducedMotion: true,
    containerRef: { current: null },
  }),
}));

vi.mock("@/components/ui/PriceDisplay", () => ({
  PriceDisplay: ({ amount }: { amount: number }) => <span>{amount.toFixed(2)}</span>,
}));

describe("DrawerTransferCart — Campos numéricos flexibles, +5 y validación 2 decimales", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    if (typeof window !== "undefined" && !window.CSS) {
      (window as any).CSS = { escape: (s: string) => s };
    }
  });

  afterEach(() => {
    cleanup();
  });

  it("permite edición flexible sin ajuste forzado y aumentar +5 en Cantidad", async () => {
    render(
      <DrawerTransferCart
        isOpen={true}
        onClose={vi.fn()}
        onMovementCreated={vi.fn()}
      />
    );

    const minStockInput = screen.getByLabelText("Stock mínimo de Aceite 1L") as HTMLInputElement;
    const qtyInput = screen.getByLabelText("Cantidad de Aceite 1L") as HTMLInputElement;
    const salePriceInput = screen.getByLabelText("Precio de venta de Aceite 1L") as HTMLInputElement;
    const plusFiveBtn = screen.getByRole("button", { name: "Aumentar 5 a Aceite 1L" });

    // Se pueden vaciar y escribir decimales intermedios sin snapping forzado
    fireEvent.change(minStockInput, { target: { value: "" } });
    expect(minStockInput.value).toBe("");
    fireEvent.change(minStockInput, { target: { value: "3.5" } });
    expect(minStockInput.value).toBe("3.5");

    fireEvent.change(qtyInput, { target: { value: "" } });
    expect(qtyInput.value).toBe("");
    fireEvent.change(qtyInput, { target: { value: "2." } });
    expect(qtyInput.value).toBe("2.");
    fireEvent.change(qtyInput, { target: { value: "2.25" } });
    expect(qtyInput.value).toBe("2.25");

    // +5 incrementa en 5 manteniendo 2 decimales
    fireEvent.click(plusFiveBtn);
    expect(qtyInput.value).toBe("7.25");

    fireEvent.change(salePriceInput, { target: { value: "" } });
    expect(salePriceInput.value).toBe("");
    fireEvent.change(salePriceInput, { target: { value: "18.75" } });
    expect(salePriceInput.value).toBe("18.75");

    const dispatchBtn = screen.getByRole("button", { name: /Enviar en Carro/i });
    fireEvent.click(dispatchBtn);

    await waitFor(() => {
      expect(mockCreateMovement).toHaveBeenCalledWith(
        expect.objectContaining({
          destination_store_id: "store-1",
          direct_to_store: false,
          items: [
            expect.objectContaining({
              product_id: "prod-1",
              quantity: 7.25,
              sale_price: 18.75,
              min_stock: 3.5,
            }),
          ],
        })
      );
    });
  });

  it("muestra validación de máximo 2 decimales y bloquea despacho si excede 2 decimales", () => {
    render(
      <DrawerTransferCart
        isOpen={true}
        onClose={vi.fn()}
        onMovementCreated={vi.fn()}
      />
    );

    const qtyInput = screen.getByLabelText("Cantidad de Aceite 1L") as HTMLInputElement;
    const salePriceInput = screen.getByLabelText("Precio de venta de Aceite 1L") as HTMLInputElement;

    fireEvent.change(qtyInput, { target: { value: "1.234" } });
    expect(screen.getByText("Máx. 2 decimales")).toBeDefined();

    const dispatchBtn = screen.getByRole("button", { name: /Enviar en Carro/i });
    fireEvent.click(dispatchBtn);

    expect(mockToastError).toHaveBeenCalledWith(
      "La cantidad de 'Aceite 1L' debe tener como máximo 2 decimales."
    );
    expect(mockCreateMovement).not.toHaveBeenCalled();

    fireEvent.change(qtyInput, { target: { value: "1.23" } });
    fireEvent.change(salePriceInput, { target: { value: "19.999" } });
    expect(screen.getByText("Máx. 2 decimales")).toBeDefined();

    fireEvent.click(dispatchBtn);
    expect(mockToastError).toHaveBeenCalledWith(
      "El precio de venta de 'Aceite 1L' debe tener como máximo 2 decimales."
    );
    expect(mockCreateMovement).not.toHaveBeenCalled();
  });
});
