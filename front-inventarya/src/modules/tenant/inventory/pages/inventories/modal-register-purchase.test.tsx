// @vitest-environment jsdom
import React from "react";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor, cleanup } from "@testing-library/react";
import { ModalRegisterPurchase } from "./modal-register-purchase";

const mockBulkPurchase = vi.fn().mockResolvedValue(true);
const mockGetPurchaseProducts = vi.fn();
const mockToastError = vi.fn();

const mockProducts = [
  {
    id: "prod-1",
    name: "Arroz 1kg",
    price: 10.5,
    unit: "Bolsa",
    category: "Abarrotes",
    brand: "Diana",
    is_in_warehouse: true,
  },
];

vi.mock("sonner", () => ({
  toast: {
    error: (...args: any[]) => mockToastError(...args),
    success: vi.fn(),
  },
}));

vi.mock("@/stores", () => ({
  useSupplierStore: (selector: any) => selector({ suppliers: [], getSuppliers: vi.fn() }),
  useLocationsStore: (selector: any) => selector({ locations: [], getLocations: vi.fn() }),
  useWarehouseStore: (selector: any) =>
    selector({
      purchaseProducts: mockProducts,
      purchaseHasMore: false,
      isLoadingPurchaseProducts: false,
      isLoadingMorePurchaseProducts: false,
      getPurchaseProducts: mockGetPurchaseProducts,
      loadMorePurchaseProducts: vi.fn(),
      bulkPurchaseWarehouseProducts: mockBulkPurchase,
    }),
  useCurrencyStore: (selector: any) => selector({ symbol: "Bs" }),
  useTenantAuthStore: (selector: any) => selector({ token: "test-token" }),
}));

vi.mock("@/modules/tenant/products/store/categories/categories.store", () => ({
  useCategoriesStore: (selector: any) => selector({ categories: [], getCategories: vi.fn() }),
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

describe("ModalRegisterPurchase — Cantidad (+5), Precio Compra flexible y validación 2 decimales", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    if (typeof window !== "undefined" && !window.CSS) {
      (window as any).CSS = { escape: (s: string) => s };
    }
  });

  afterEach(() => {
    cleanup();
  });

  it("permite limpiar y escribir decimales libremente y aumentar +5 en Cantidad", async () => {
    render(<ModalRegisterPurchase isOpen={true} onClose={vi.fn()} />);

    const qtyInput = screen.getByLabelText("Cantidad de Arroz 1kg") as HTMLInputElement;
    const priceInput = screen.getByLabelText("Precio de compra de Arroz 1kg") as HTMLInputElement;
    const plusFiveBtn = screen.getByRole("button", { name: "Aumentar 5 a Arroz 1kg" });

    // Permite vaciar completamente sin forzar 0.001 ni 0
    fireEvent.change(qtyInput, { target: { value: "" } });
    expect(qtyInput.value).toBe("");

    fireEvent.change(priceInput, { target: { value: "" } });
    expect(priceInput.value).toBe("");

    // Permite escribir estado intermedio con punto decimal ("12.")
    fireEvent.change(qtyInput, { target: { value: "2." } });
    expect(qtyInput.value).toBe("2.");

    fireEvent.change(qtyInput, { target: { value: "2.25" } });
    expect(qtyInput.value).toBe("2.25");

    // Botón +5 suma 5 manteniendo 2 decimales
    fireEvent.click(plusFiveBtn);
    expect(qtyInput.value).toBe("7.25");

    // Precio compra con 2 decimales y envío exitoso
    fireEvent.change(priceInput, { target: { value: "15.75" } });
    expect(priceInput.value).toBe("15.75");

    const submitBtn = screen.getByRole("button", { name: /Registrar Compra/i });
    fireEvent.click(submitBtn);

    await waitFor(() => {
      expect(mockBulkPurchase).toHaveBeenCalledWith(
        {
          items: [
            expect.objectContaining({
              product_id: "prod-1",
              quantity: 7.25,
              price: 15.75,
            }),
          ],
        },
        "test-token"
      );
    });
  });

  it("muestra validación de máximo 2 decimales y bloquea envío si excede 2 decimales", async () => {
    render(<ModalRegisterPurchase isOpen={true} onClose={vi.fn()} />);

    const qtyInput = screen.getByLabelText("Cantidad de Arroz 1kg") as HTMLInputElement;
    const priceInput = screen.getByLabelText("Precio de compra de Arroz 1kg") as HTMLInputElement;

    fireEvent.change(qtyInput, { target: { value: "3.125" } });
    expect(screen.getByText("Máx. 2 decimales")).toBeDefined();

    const submitBtn = screen.getByRole("button", { name: /Registrar Compra/i });
    fireEvent.click(submitBtn);

    expect(mockToastError).toHaveBeenCalledWith(
      'La cantidad de "Arroz 1kg" debe tener como máximo 2 decimales.'
    );
    expect(mockBulkPurchase).not.toHaveBeenCalled();

    // Corregir cantidad y probar >2 decimales en precio
    fireEvent.change(qtyInput, { target: { value: "3.12" } });
    fireEvent.change(priceInput, { target: { value: "10.999" } });
    expect(screen.getByText("Máx. 2 decimales")).toBeDefined();

    fireEvent.click(submitBtn);
    expect(mockToastError).toHaveBeenCalledWith(
      'El precio de compra de "Arroz 1kg" debe tener como máximo 2 decimales.'
    );
    expect(mockBulkPurchase).not.toHaveBeenCalled();
  });
});
