// @vitest-environment jsdom
import React from "react";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor, cleanup } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { SettingsPage } from "./index-settings";

const mockGetSettings = vi.fn();
const mockUpdateSettings = vi.fn().mockResolvedValue(true);

const mockSetting = {
  business_name: "Mi Negocio",
  email: "test@negocio.com",
  phone: "70000000",
  address: "Av. Central 123",
  currency: "BOB",
  timezone: "America/La_Paz",
  theme: "light",
  primary_color: "#3b82f6",
  terms: "",
  policy: "",
  enable_customers: true,
  enable_suppliers: true,
  enable_locations: false,
  electronic_invoicing_enabled: false,
  electronic_invoicing_status: "disabled",
  social: {},
};

const mockStoreState = {
  setting: mockSetting,
  getSettings: mockGetSettings,
  updateSettings: mockUpdateSettings,
  isLoading: false,
  isSaving: false,
};

vi.mock("../../store/settings/settings.store", () => ({
  useSettingStore: () => mockStoreState,
}));

vi.mock("../../components/AccountDeletionModal", () => ({
  AccountDeletionModal: () => null,
}));

vi.mock("../../components/SiatOnboardingStepper", () => ({
  SiatOnboardingStepper: () => null,
}));

vi.mock("@/components", () => ({
  DynamicBreadcrumbs: ({ title }: { title: string }) => <div>{title}</div>,
}));

describe("SettingsPage — Tabs con flechas de desplazamiento horizontal", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    if (typeof window !== "undefined" && !window.CSS) {
      (window as any).CSS = { escape: (s: string) => s };
    }
  });

  afterEach(() => {
    cleanup();
  });

  it("muestra flechas a ambos lados y desplaza horizontalmente con un clic sin enviar el formulario", async () => {
    render(
      <MemoryRouter>
        <SettingsPage />
      </MemoryRouter>
    );

    const leftBtn = screen.getByRole("button", { name: "Desplazar pestañas a la izquierda" });
    const rightBtn = screen.getByRole("button", { name: "Desplazar pestañas a la derecha" });

    expect(leftBtn).toBeDefined();
    expect(rightBtn).toBeDefined();
    expect(leftBtn.getAttribute("type")).toBe("button");
    expect(rightBtn.getAttribute("type")).toBe("button");

    // Localizar el contenedor desplazable de tabs
    const scrollContainer = leftBtn.parentElement?.querySelector(".overflow-x-auto") as HTMLDivElement;
    expect(scrollContainer).toBeTruthy();

    let currentScrollLeft = 0;
    Object.defineProperty(scrollContainer, "clientWidth", { configurable: true, value: 400 });
    Object.defineProperty(scrollContainer, "scrollWidth", { configurable: true, value: 1200 });
    Object.defineProperty(scrollContainer, "scrollLeft", {
      configurable: true,
      get: () => currentScrollLeft,
      set: (v: number) => {
        currentScrollLeft = v;
      },
    });

    const scrollBySpy = vi.fn((options?: ScrollToOptions | number) => {
      const delta = typeof options === "number" ? options : (options?.left ?? 0);
      currentScrollLeft = Math.max(0, Math.min(800, currentScrollLeft + delta));
      fireEvent.scroll(scrollContainer);
    });
    scrollContainer.scrollBy = scrollBySpy as any;

    // Disparar resize para recalcular overflow
    fireEvent(window, new Event("resize"));

    await waitFor(() => {
      expect((leftBtn as HTMLButtonElement).disabled).toBe(true);
      expect((rightBtn as HTMLButtonElement).disabled).toBe(false);
    });

    // Clic en flecha derecha -> desplaza hacia la derecha (60% de 400px = 240px)
    fireEvent.click(rightBtn);

    await waitFor(() => {
      expect(scrollBySpy).toHaveBeenCalledWith({ left: 240, behavior: "smooth" });
      expect((leftBtn as HTMLButtonElement).disabled).toBe(false);
      expect((rightBtn as HTMLButtonElement).disabled).toBe(false);
    });

    // Clic en flecha izquierda -> regresa hacia la izquierda
    fireEvent.click(leftBtn);

    await waitFor(() => {
      expect(scrollBySpy).toHaveBeenCalledWith({ left: -240, behavior: "smooth" });
      expect((leftBtn as HTMLButtonElement).disabled).toBe(true);
    });

    // Asegurar que las flechas no dispararon submit del formulario
    expect(mockUpdateSettings).not.toHaveBeenCalled();
  });

  it("cambia el panel activo al hacer clic en otra pestaña", async () => {
    render(
      <MemoryRouter>
        <SettingsPage />
      </MemoryRouter>
    );

    expect(screen.getByText("Recursos Visuales")).toBeDefined();

    const contactTab = screen.getByRole("tab", { name: /Contacto & Ubicación/i });
    fireEvent.click(contactTab);

    await waitFor(() => {
      expect(screen.getByText("Canales de Contacto")).toBeDefined();
    });
  });
});
