import React from "react";
import { Button, Card, CardBody, Spinner } from "@nextui-org/react";
import { FaBarcode } from "react-icons/fa6";
import { ProductCard } from "./ProductCard";
import { ProductTableRow } from "./ProductTableRow";
import { ProductGridSkeleton } from "./ProductGridSkeleton";

interface PosProductCatalogProps {
  catalogScrollRef: React.RefObject<HTMLDivElement>;
  sentinelRef: React.RefObject<HTMLDivElement>;
  onScroll: () => void;
  isLoading: boolean;
  isSearchingBackend: boolean;
  viewMode: "cards" | "list";
  filteredProducts: any[];
  totalLoadedCount: number;
  searchQuery: string;
  activeCategory: string;
  activeBrand: string;
  stockFilter: string;
  onResetFilters: () => void;
  cartQtyMap: Map<number | string, number>;
  recentlyScannedId: number | string | null;
  canEditInventory: boolean;
  isOnline: boolean;
  onAddToCart: (product: any) => void;
  onUpdateQty: (inventoryId: number | string, newQty: number) => void;
  onOpenEdit: (product: any) => void;
  onReturn: (inventoryId: number | string) => void;
  onViewProduct: (productId: number | string) => void;
  hasMore: boolean;
  isLoadingMore: boolean;
  onLoadMore: () => void;
  hasMobileCheckoutBar: boolean;
}

export const PosProductCatalog: React.FC<PosProductCatalogProps> = ({
  catalogScrollRef,
  sentinelRef,
  onScroll,
  isLoading,
  isSearchingBackend,
  viewMode,
  filteredProducts,
  totalLoadedCount,
  searchQuery,
  activeCategory,
  activeBrand,
  stockFilter,
  onResetFilters,
  cartQtyMap,
  recentlyScannedId,
  canEditInventory,
  isOnline,
  onAddToCart,
  onUpdateQty,
  onOpenEdit,
  onReturn,
  onViewProduct,
  hasMore,
  isLoadingMore,
  onLoadMore,
  hasMobileCheckoutBar,
}) => {
  const hasFilters = Boolean(activeCategory) || Boolean(activeBrand) || stockFilter !== "all";
  const hideCategoryChip = Boolean(activeCategory);

  return (
    <div
      ref={catalogScrollRef}
      onScroll={onScroll}
      className={`flex-1 overflow-y-auto min-h-0 pr-0.5 sm:pr-1 flex flex-col gap-2 sm:gap-3 ${
        hasMobileCheckoutBar ? "pb-16 lg:pb-1" : "pb-2 lg:pb-1"
      }`}
    >
      {isLoading || isSearchingBackend ? (
        <ProductGridSkeleton count={viewMode === "cards" ? 8 : 8} viewMode={viewMode} />
      ) : filteredProducts.length === 0 ? (
        <Card className="p-6 sm:p-8 text-center bg-background border border-default-200 rounded-2xl shadow-none">
          <CardBody className="flex flex-col items-center justify-center gap-2.5">
            <div className="p-3 rounded-full bg-default-100 text-default-400">
              <FaBarcode className="text-2xl sm:text-3xl" />
            </div>
            <h3 className="text-sm sm:text-base font-bold text-foreground">
              {searchQuery
                ? "Sin resultados para tu búsqueda"
                : hasFilters
                ? "Sin coincidencias de filtro"
                : "Catálogo vacío"}
            </h3>
            <p className="text-default-500 text-xs max-w-sm">
              {searchQuery
                ? `No encontramos productos para "${searchQuery}". Revisa la ortografía o intenta con otro término.`
                : hasFilters
                ? "No hay productos en esta tienda que coincidan con la categoría, marca o disponibilidad seleccionada."
                : "No hay productos disponibles en esta tienda actualmente."}
            </p>
            <Button
              size="sm"
              color="primary"
              variant="flat"
              className="font-bold text-xs"
              onPress={onResetFilters}
            >
              Restablecer Filtros
            </Button>
          </CardBody>
        </Card>
      ) : viewMode === "cards" ? (
        <div className="grid grid-cols-2 min-[540px]:grid-cols-3 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5 gap-1.5 sm:gap-2.5">
          {filteredProducts.map((product) => {
            const prodCartId = product.inventory_id ?? product.id;
            return (
              <ProductCard
                key={prodCartId}
                product={product}
                qtyInCart={cartQtyMap.get(prodCartId) || 0}
                isJustScanned={recentlyScannedId === prodCartId}
                canEditInventory={canEditInventory}
                isOnline={isOnline}
                hideCategoryChip={hideCategoryChip}
                onAddToCart={onAddToCart}
                onUpdateQty={onUpdateQty}
                onOpenEdit={onOpenEdit}
                onReturn={onReturn}
                onViewProduct={onViewProduct}
              />
            );
          })}
        </div>
      ) : (
        <div className="bg-background border border-default-200 rounded-xl overflow-x-auto shadow-none sm:shadow-sm">
          <table className="w-full text-left text-xs">
            <thead className="bg-default-50 text-default-500 border-b border-default-200 font-bold uppercase text-[10px]">
              <tr>
                <th className="py-2 px-2.5 sm:px-3">Producto</th>
                <th className="py-2 px-2 text-center">Stock</th>
                <th className="py-2 px-2 text-right">Precio</th>
                <th className="py-2 px-2 sm:px-3 text-center">Acción</th>
                {canEditInventory && <th className="py-2 px-1.5 text-center w-8"></th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-default-100">
              {filteredProducts.map((product) => {
                const prodCartId = product.inventory_id ?? product.id;
                return (
                  <ProductTableRow
                    key={prodCartId}
                    product={product}
                    qtyInCart={cartQtyMap.get(prodCartId) || 0}
                    canEditInventory={canEditInventory}
                    onAddToCart={onAddToCart}
                    onUpdateQty={onUpdateQty}
                    onOpenEdit={onOpenEdit}
                    onReturn={onReturn}
                    onViewProduct={onViewProduct}
                  />
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Sentinel para Infinite Scroll */}
      <div ref={sentinelRef} className="w-full h-4 flex items-center justify-center" aria-hidden="true" />

      {isLoadingMore && (
        <div className="flex items-center justify-center gap-2 py-2 text-default-500">
          <Spinner size="sm" color="primary" />
          <span className="text-xs font-medium">Cargando más productos...</span>
        </div>
      )}

      {hasMore && !isLoadingMore && !isLoading && (
        <div className="flex flex-col items-center gap-1 py-1.5">
          <Button
            size="sm"
            variant="flat"
            color="default"
            className="text-xs text-default-600 font-semibold"
            onPress={onLoadMore}
          >
            Cargar más productos...
          </Button>
          <span className="text-[10px] text-default-400">
            {totalLoadedCount} productos mostrados · desplaza hacia abajo para más
          </span>
        </div>
      )}

      {!hasMore && !isLoading && totalLoadedCount > 0 && (
        <p className="text-center text-[11px] text-default-400 py-1.5 select-none">
          ✓ Catálogo completo · {totalLoadedCount} producto(s)
        </p>
      )}
    </div>
  );
};
