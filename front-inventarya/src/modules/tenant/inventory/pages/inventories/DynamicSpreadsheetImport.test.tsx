// @vitest-environment jsdom
import React from "react";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor, cleanup } from "@testing-library/react";
import { InventoryProductExcelModal } from "./components/InventoryProductExcelModal";

const mockDownloadTemplate = vi.fn().mockResolvedValue(true);
const mockExportProducts = vi.fn().mockResolvedValue(true);
const mockImportProducts = vi.fn().mockResolvedValue({
  success: true,
  data: {
    resumen: { total_filas: 2, importados: 2, no_importados: 0 },
    errores: [],
    importados_lista: [],
  },
});

const mockFetchFields = vi.fn();

vi.mock("@/modules/tenant/products/store/products/products.store", () => ({
  useProductsStore: (selector: any) =>
    selector({
      downloadTemplate: mockDownloadTemplate,
      exportProducts: mockExportProducts,
      importProducts: mockImportProducts,
    }),
}));

vi.mock("@/modules/tenant/products/store/products/business-type-fields.store", () => ({
  useTenantBusinessTypeFieldsStore: () => ({
    fields: [
      {
        id: 1,
        key: "active_ingredient",
        label: "Principio activo",
        type: "text",
        is_required: true,
        is_active: true,
        sort_order: 1,
      },
      {
        id: 2,
        key: "presentation",
        label: "Presentación",
        type: "select",
        is_required: false,
        is_active: true,
        options: ["Tableta", "Jarabe"],
        sort_order: 2,
      },
    ],
    businessType: { id: 1, name: "Farmacia", slug: "farmacia" },
    isLoading: false,
    fetchFields: mockFetchFields,
  }),
}));

describe("InventoryProductExcelModal — Importación y Plantilla Dinámica por Tipo de Negocio", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    if (typeof window !== "undefined" && !window.CSS) {
      (window as any).CSS = { escape: (s: string) => s };
    }
  });

  afterEach(() => {
    cleanup();
  });

  it("renderiza columnas base y campos dinámicos de Farmacia con sus chips", async () => {
    render(
      <InventoryProductExcelModal
        isOpen={true}
        onClose={vi.fn()}
        totalProducts={15}
      />
    );

    // Encabezado con badge del tipo de negocio
    expect(screen.getByText("Farmacia")).toBeDefined();
    expect(screen.getByText(/Importar y Exportar Productos/i)).toBeDefined();

    // Columnas base
    expect(screen.getByText(/Nombre \*/i)).toBeDefined();
    expect(screen.getByText("Categoría")).toBeDefined();
    expect(screen.getByText("Marca")).toBeDefined();

    // Campos dinámicos de Farmacia
    expect(screen.getByText("Principio activo")).toBeDefined();
    expect(screen.getByText("Presentación")).toBeDefined();
    expect(screen.getByText(/Tableta, Jarabe/i)).toBeDefined();
    expect(screen.getByText("Obligatorio")).toBeDefined();
    expect(screen.getByText("Opcional")).toBeDefined();
  });

  it("permite cambiar entre pestañas de Descargar plantilla, Importar y Exportar", async () => {
    render(
      <InventoryProductExcelModal
        isOpen={true}
        onClose={vi.fn()}
        totalProducts={15}
      />
    );

    // Cambiar a pestaña Exportar
    const exportTab = screen.getByText("Exportar datos");
    fireEvent.click(exportTab);

    await waitFor(() => {
      expect(screen.getByText(/Exportación completa del catálogo/i)).toBeDefined();
      expect(screen.getByText("15 productos")).toBeDefined();
      expect(screen.getByText("Exportar a Excel (.xlsx)")).toBeDefined();
    });

    // Cambiar a pestaña Importar
    const importTab = screen.getByText("Importar archivo");
    fireEvent.click(importTab);

    await waitFor(() => {
      expect(screen.getByText(/Formatos soportados: Excel \(\.xlsx, \.xls\) o CSV/i)).toBeDefined();
    });
  });

  it("ejecuta descarga de plantilla Excel al presionar el botón", async () => {
    render(
      <InventoryProductExcelModal
        isOpen={true}
        onClose={vi.fn()}
        totalProducts={15}
      />
    );

    const downloadBtn = screen.getByText("Descargar Plantilla Excel (.xlsx)");
    fireEvent.click(downloadBtn);

    expect(mockDownloadTemplate).toHaveBeenCalledWith("xlsx");
  });
});
