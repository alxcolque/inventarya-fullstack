import React from "react";
import {
  Button,
  Chip,
  Dropdown,
  DropdownItem,
  DropdownMenu,
  DropdownTrigger,
  Input,
  Popover,
  PopoverContent,
  PopoverTrigger,
  Spinner,
  Tooltip,
} from "@nextui-org/react";
import {
  FaFilter,
  FaList,
  FaMagnifyingGlass,
  FaSliders,
  FaTableCells,
  FaTag,
  FaXmark,
} from "react-icons/fa6";
import { TbScan } from "react-icons/tb";

export type StockFilterType = "all" | "in_stock" | "low_stock" | "out_of_stock";

interface PosCatalogToolbarProps {
  searchInputRef: React.RefObject<HTMLInputElement>;
  searchQuery: string;
  onSearchChange: (val: string) => void;
  onClearSearch: () => void;
  onImmediateScan: (code: string) => Promise<void>;
  onOpenCameraScanner: () => void;
  isSearchingBackend: boolean;
  isResolvingScan: boolean;
  stockFilter: StockFilterType;
  onStockFilterChange: (val: StockFilterType) => void;
  activeBrand: string;
  onOpenBrandsModal: () => void;
  activeCategory: string;
  onClearAllFilters: () => void;
  viewMode: "cards" | "list";
  onViewModeChange: (mode: "cards" | "list") => void;
  filteredCount: number;
}

export const PosCatalogToolbar: React.FC<PosCatalogToolbarProps> = ({
  searchInputRef,
  searchQuery,
  onSearchChange,
  onClearSearch,
  onImmediateScan,
  onOpenCameraScanner,
  isSearchingBackend,
  isResolvingScan,
  stockFilter,
  onStockFilterChange,
  activeBrand,
  onOpenBrandsModal,
  activeCategory,
  onClearAllFilters,
  viewMode,
  onViewModeChange,
  filteredCount,
}) => {
  const hasSecondaryFilters = Boolean(activeBrand) || stockFilter !== "all";
  const hasAnyFilter = Boolean(searchQuery) || Boolean(activeCategory) || hasSecondaryFilters;

  return (
    <>
      <div className="flex items-center gap-1.5 sm:gap-2">
        <div className="relative flex-1 min-w-0">
          <Input
            ref={searchInputRef}
            size="sm"
            variant="bordered"
            placeholder="Buscar o escanear código..."
            startContent={<FaMagnifyingGlass className="text-default-400 text-sm ml-0.5 shrink-0" />}
            value={searchQuery}
            onValueChange={onSearchChange}
            onKeyDown={async (e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                const code = searchQuery.trim();
                if (!code) return;
                onClearSearch();
                await onImmediateScan(code);
                setTimeout(() => {
                  searchInputRef.current?.focus();
                }, 30);
              }
            }}
            endContent={
              <div className="flex items-center gap-1">
                {(isSearchingBackend || isResolvingScan) && <Spinner size="sm" color="primary" />}
                {searchQuery && (
                  <Button
                    isIconOnly
                    size="sm"
                    variant="light"
                    aria-label="Limpiar búsqueda"
                    className="h-6 w-6 min-w-6 text-default-400 hover:text-foreground"
                    onPress={() => {
                      onClearSearch();
                      searchInputRef.current?.focus();
                    }}
                  >
                    <FaXmark className="text-xs" />
                  </Button>
                )}
                <Chip
                  size="sm"
                  variant="flat"
                  className="font-mono text-[10px] font-bold text-default-400 bg-default-100 hidden sm:inline-flex h-5"
                >
                  ENTER
                </Chip>
              </div>
            }
            classNames={{
              inputWrapper:
                "bg-background border-default-300/80 hover:border-primary focus-within:!border-primary h-9 sm:h-10 shadow-none sm:shadow-sm",
              input: "text-xs sm:text-sm font-medium",
            }}
          />
        </div>

        {/* Botón compacto de Filtros en Móvil (reemplaza botones flotantes superpuestos) */}
        <div className="sm:hidden shrink-0">
          <Popover placement="bottom-end" showArrow offset={8}>
            <PopoverTrigger>
              <Button
                isIconOnly
                size="sm"
                variant={hasSecondaryFilters ? "flat" : "bordered"}
                color={hasSecondaryFilters ? "primary" : "default"}
                aria-label="Filtros y vista de catálogo"
                className="h-9 w-9 min-w-9 border-default-300/80 relative"
              >
                <FaFilter className="text-xs" />
                {hasSecondaryFilters && (
                  <span
                    aria-hidden="true"
                    className="absolute top-1.5 right-1.5 h-2 w-2 rounded-full bg-primary"
                  />
                )}
              </Button>
            </PopoverTrigger>
            <PopoverContent className="w-64 max-w-[88vw] p-3 flex flex-col gap-2.5 bg-background border border-default-200 shadow-lg rounded-2xl">
              <div className="flex items-center justify-between border-b border-default-100 pb-1.5">
                <span className="text-xs font-bold text-foreground">Filtros y Vista</span>
                <span className="text-[11px] text-default-400">{filteredCount} ítem(s)</span>
              </div>

              {/* Filtro de Stock */}
              <div className="flex flex-col gap-1">
                <span className="text-[11px] font-semibold text-default-500">Disponibilidad</span>
                <div className="grid grid-cols-2 gap-1">
                  {[
                    { key: "all", label: "Todos" },
                    { key: "in_stock", label: "Con stock" },
                    { key: "low_stock", label: "Stock bajo" },
                    { key: "out_of_stock", label: "Agotados" },
                  ].map((opt) => (
                    <Button
                      key={opt.key}
                      size="sm"
                      variant={stockFilter === opt.key ? "solid" : "flat"}
                      color={stockFilter === opt.key ? "warning" : "default"}
                      className="h-8 text-[11px] font-semibold"
                      onPress={() => onStockFilterChange(opt.key as StockFilterType)}
                    >
                      {opt.label}
                    </Button>
                  ))}
                </div>
              </div>

              {/* Filtro de Marcas */}
              <Button
                size="sm"
                variant={activeBrand ? "solid" : "flat"}
                color={activeBrand ? "secondary" : "default"}
                startContent={<FaTag className="text-xs" />}
                onPress={onOpenBrandsModal}
                className="h-8 text-xs font-semibold justify-start"
              >
                <span className="truncate">{activeBrand ? `Marca: ${activeBrand}` : "Filtrar por Marca"}</span>
              </Button>

              {/* Vista Cuadrícula / Lista */}
              <div className="flex items-center justify-between gap-2 pt-1 border-t border-default-100">
                <span className="text-[11px] font-semibold text-default-500">Vista</span>
                <div className="flex items-center bg-default-100 p-0.5 rounded-lg border border-default-200">
                  <Button
                    size="sm"
                    variant={viewMode === "cards" ? "solid" : "light"}
                    color={viewMode === "cards" ? "primary" : "default"}
                    className="h-7 px-2 text-[11px] font-semibold"
                    startContent={<FaTableCells className="text-xs" />}
                    onPress={() => onViewModeChange("cards")}
                  >
                    Grilla
                  </Button>
                  <Button
                    size="sm"
                    variant={viewMode === "list" ? "solid" : "light"}
                    color={viewMode === "list" ? "primary" : "default"}
                    className="h-7 px-2 text-[11px] font-semibold"
                    startContent={<FaList className="text-xs" />}
                    onPress={() => onViewModeChange("list")}
                  >
                    Lista
                  </Button>
                </div>
              </div>

              {hasAnyFilter && (
                <Button
                  size="sm"
                  variant="flat"
                  color="danger"
                  className="h-8 text-xs font-bold"
                  onPress={onClearAllFilters}
                >
                  Limpiar filtros
                </Button>
              )}
            </PopoverContent>
          </Popover>
        </div>

        {/* Botón Cámara / Escáner */}
        <Button
          color="success"
          variant="flat"
          size="sm"
          isIconOnly
          aria-label="Abrir cámara para escanear código de barras o QR"
          title="Abrir cámara para escanear código de barras o QR"
          onPress={onOpenCameraScanner}
          className="h-9 w-9 min-w-9 sm:h-10 sm:w-10 sm:min-w-10 shrink-0"
        >
          <TbScan size={19} />
        </Button>
      </div>

      {/* Filtros Secundarios en Escritorio (>= 640px) */}
      <div className="hidden sm:flex items-center justify-between gap-2 pt-1 border-t border-default-100 min-w-0">
        <div className="flex items-center gap-1 overflow-x-auto no-scrollbar min-w-0 flex-1">
          <Dropdown>
            <DropdownTrigger>
              <Button
                size="sm"
                variant={stockFilter !== "all" ? "solid" : "flat"}
                color={stockFilter !== "all" ? "warning" : "default"}
                startContent={<FaSliders className="text-xs" />}
                className="h-7 text-xs font-semibold shrink-0 px-3"
              >
                {stockFilter === "all" && "Todos los stocks"}
                {stockFilter === "in_stock" && "Con Existencias"}
                {stockFilter === "low_stock" && "Stock Bajo"}
                {stockFilter === "out_of_stock" && "Agotados"}
              </Button>
            </DropdownTrigger>
            <DropdownMenu aria-label="Filtrar por stock">
              <DropdownItem key="all" onPress={() => onStockFilterChange("all")}>
                Todos los productos
              </DropdownItem>
              <DropdownItem key="in_stock" onPress={() => onStockFilterChange("in_stock")}>
                Solo con existencias
              </DropdownItem>
              <DropdownItem key="low_stock" onPress={() => onStockFilterChange("low_stock")}>
                Stock bajo / Alertas
              </DropdownItem>
              <DropdownItem key="out_of_stock" onPress={() => onStockFilterChange("out_of_stock")}>
                Agotados
              </DropdownItem>
            </DropdownMenu>
          </Dropdown>

          <Button
            size="sm"
            variant={activeBrand ? "solid" : "flat"}
            color={activeBrand ? "secondary" : "default"}
            startContent={<FaTag className="text-xs" />}
            onPress={onOpenBrandsModal}
            className="h-7 text-xs font-semibold"
          >
            <span className="truncate">{activeBrand || "Marcas"}</span>
          </Button>

          {hasAnyFilter && (
            <Button
              size="sm"
              variant="light"
              color="danger"
              className="h-7 text-xs font-bold shrink-0 px-3"
              onPress={onClearAllFilters}
            >
              Limpiar
            </Button>
          )}
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <span className="text-[11px] text-default-400 font-medium">{filteredCount} ítem(s)</span>
          <div className="flex items-center bg-default-100 p-0.5 rounded-lg border border-default-200">
            <Tooltip content="Vista de Cuadrícula Táctil">
              <Button
                size="sm"
                isIconOnly
                aria-label="Vista de Cuadrícula"
                variant={viewMode === "cards" ? "solid" : "light"}
                color={viewMode === "cards" ? "primary" : "default"}
                className="h-6 w-6 min-w-6 rounded-md"
                onPress={() => onViewModeChange("cards")}
              >
                <FaTableCells className="text-xs" />
              </Button>
            </Tooltip>
            <Tooltip content="Vista de Lista Rápida">
              <Button
                size="sm"
                isIconOnly
                aria-label="Vista de Lista"
                variant={viewMode === "list" ? "solid" : "light"}
                color={viewMode === "list" ? "primary" : "default"}
                className="h-6 w-6 min-w-6 rounded-md"
                onPress={() => onViewModeChange("list")}
              >
                <FaList className="text-xs" />
              </Button>
            </Tooltip>
          </div>
        </div>
      </div>
    </>
  );
};
