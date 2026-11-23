import React, { useEffect, useMemo, useState } from "react";
import {
  Button,
  Card,
  CardBody,
  Chip,
  Input,
  Modal,
  ModalBody,
  ModalContent,
  ModalFooter,
  ModalHeader,
  Select,
  SelectItem,
  Spinner,
} from "@nextui-org/react";
import {
  FaBoxesStacked,
  FaClockRotateLeft,
  FaMagnifyingGlass,
  FaPlus,
  FaTruckFast,
  FaWarehouse,
} from "react-icons/fa6";
import { DynamicBreadcrumbs } from "@/components";
import { useWarehouseStore } from "../../store/inventories/inv-warehouse.store";
import {
  StockMovementRecord,
  useStockMovementsStore,
} from "../../store/movements/stock-movements.store";
import { useShopsStore } from "@/modules/tenant/pos/store/shops/shops.store";
import { DrawerTransferCart } from "./drawer-transfer-cart";
import { ModalDispatchSuccess } from "./modal-dispatch-success";
import { ModalMovementsHistory } from "./modal-movements-history";
import { toast } from "sonner";

export const DistributePage: React.FC = () => {
  const {
    warehouseProducts,
    getWarehouseProducts,
    isLoadingProducts: isLoading,
  } = useWarehouseStore();
  const { shops, getShops } = useShopsStore();
  const {
    cartItems,
    totalCartItems,
    totalCartUnits,
    addToCart,
    addAllToCart,
    createMovement,
    isLoading: isSubmitting,
  } = useStockMovementsStore();

  const [destinationStoreId, setDestinationStoreId] = useState<string>("");
  const [mode, setMode] = useState<"select" | "all">("select");
  const [search, setSearch] = useState("");
  const [notes, setNotes] = useState("");
  const [directToStore, setDirectToStore] = useState(false);

  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const [isHistoryOpen, setIsHistoryOpen] = useState(false);
  const [isBulkConfirmOpen, setIsBulkConfirmOpen] = useState(false);
  const [dispatchedMovement, setDispatchedMovement] = useState<StockMovementRecord | null>(null);

  useEffect(() => {
    getWarehouseProducts();
    getShops();
  }, [getWarehouseProducts, getShops]);

  const availableWarehouseProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (warehouseProducts || [])
      .filter((item: any) => Number(item.stock_quantity) > 0)
      .filter((item: any) => {
        if (!q) return true;
        const name = String(item.product?.name || item.name || "").toLowerCase();
        const sku = String(item.product?.sku || item.sku || "").toLowerCase();
        const unit = String(item.unit || "").toLowerCase();
        return name.includes(q) || sku.includes(q) || unit.includes(q);
      });
  }, [warehouseProducts, search]);

  const selectedStore = useMemo(
    () => (shops || []).find((s: any) => String(s.id) === String(destinationStoreId)),
    [shops, destinationStoreId]
  );

  const totalBulkUnits = useMemo(
    () =>
      availableWarehouseProducts.reduce(
        (acc: number, item: any) => acc + (Number(item.stock_quantity) || 0),
        0
      ),
    [availableWarehouseProducts]
  );

  const handleConfirmBulkDistribution = async () => {
    if (!destinationStoreId) {
      toast.error("Debes seleccionar una sucursal de destino.");
      return;
    }
    if (availableWarehouseProducts.length === 0) {
      toast.error("No hay productos con stock disponible en almacén.");
      return;
    }

    const movement = await createMovement({
      destination_store_id: destinationStoreId,
      notes: notes.trim() || "Distribución masiva de inventario desde almacén",
      direct_to_store: directToStore,
      items: availableWarehouseProducts.map((item: any) => ({
        inventory_id: item.id,
        product_id: item.product_id || item.product?.id,
        quantity: Number(item.stock_quantity),
        cost_price: Number(item.price || 0),
        sale_price: Number(item.sale_price || item.price || 0),
        unit: item.unit || "Unidad",
        min_stock: Number(item.min_stock || 0),
        expiration_date: item.expiration_date || null,
      })),
    });

    if (movement) {
      setIsBulkConfirmOpen(false);
      setDispatchedMovement(movement);
      getWarehouseProducts();
    }
  };

  return (
    <div className="my-2 px-3 sm:px-4 max-w-6xl mx-auto w-full flex flex-col gap-3 pb-8">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
        <div>
          <DynamicBreadcrumbs title="Distribuir a Sucursal" />
          <h1 className="text-lg font-bold text-foreground flex items-center gap-2 mt-1">
            <FaTruckFast className="text-primary" />
            Distribuir desde Almacén a Sucursal
          </h1>
          <p className="text-xs text-default-500">
            Origen exclusivo: <b>Almacén Central</b>. Selecciona la sucursal de destino y los productos a distribuir.
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <Button
            size="sm"
            variant="flat"
            startContent={<FaClockRotateLeft />}
            onPress={() => setIsHistoryOpen(true)}
          >
            Historial
          </Button>
          <Button
            size="sm"
            color="primary"
            startContent={<FaTruckFast />}
            onPress={() => setIsDrawerOpen(true)}
          >
            Carrito de Distribución ({totalCartItems})
          </Button>
        </div>
      </div>

      {/* Controls: Destination Store + Mode */}
      <Card className="shadow-none border border-divider">
        <CardBody className="p-3 sm:p-4 flex flex-col gap-3">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 items-end">
            <Select
              label="Sucursal destino"
              placeholder="Selecciona una sucursal"
              size="sm"
              selectedKeys={destinationStoreId ? [destinationStoreId] : []}
              onSelectionChange={(keys) => {
                const first = Array.from(keys)[0];
                setDestinationStoreId(first ? String(first) : "");
              }}
            >
              {(shops || []).map((shop: any) => (
                <SelectItem key={String(shop.id)} value={String(shop.id)}>
                  {shop.name}
                </SelectItem>
              ))}
            </Select>

            <div className="flex flex-col gap-1">
              <span className="text-xs font-medium text-default-600">Modo de distribución</span>
              <div className="flex gap-2">
                <Button
                  size="sm"
                  variant={mode === "select" ? "solid" : "flat"}
                  color={mode === "select" ? "primary" : "default"}
                  onPress={() => setMode("select")}
                  className="flex-1"
                >
                  Seleccionar productos
                </Button>
                <Button
                  size="sm"
                  variant={mode === "all" ? "solid" : "flat"}
                  color={mode === "all" ? "primary" : "default"}
                  onPress={() => setMode("all")}
                  className="flex-1"
                >
                  Todo el inventario
                </Button>
              </div>
            </div>

            <Input
              size="sm"
              label="Buscar en almacén"
              placeholder="Nombre, SKU o presentación..."
              value={search}
              onValueChange={setSearch}
              startContent={<FaMagnifyingGlass className="text-default-400 text-xs" />}
              isClearable
              onClear={() => setSearch("")}
            />
          </div>

          {mode === "all" && (
            <div className="p-3 rounded-xl bg-primary-50/60 dark:bg-primary-950/20 border border-primary-200 dark:border-primary-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="text-xs text-foreground flex flex-col gap-1">
                <span className="font-semibold flex items-center gap-1.5">
                  <FaBoxesStacked className="text-primary" />
                  Distribución de todo el inventario filtrado ({availableWarehouseProducts.length} registros · {totalBulkUnits} unidades)
                </span>
                <span className="text-default-500">
                  Puedes cargar todo al carrito para revisar cantidades o distribuir directamente a la sucursal seleccionada.
                </span>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <Button
                  size="sm"
                  variant="flat"
                  color="primary"
                  onPress={() => {
                    addAllToCart(availableWarehouseProducts, "full");
                    setIsDrawerOpen(true);
                  }}
                  isDisabled={availableWarehouseProducts.length === 0}
                >
                  Cargar al Carrito
                </Button>
                <Button
                  size="sm"
                  color="primary"
                  isDisabled={!destinationStoreId || availableWarehouseProducts.length === 0}
                  onPress={() => setIsBulkConfirmOpen(true)}
                >
                  Distribuir Todo
                </Button>
              </div>
            </div>
          )}
        </CardBody>
      </Card>

      {/* Warehouse Products List */}
      <Card className="shadow-none border border-divider">
        <CardBody className="p-3 sm:p-4">
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-semibold text-default-600 flex items-center gap-1.5">
              <FaWarehouse className="text-primary" />
              Inventario disponible en Almacén ({availableWarehouseProducts.length})
            </span>
            {totalCartItems > 0 && (
              <Chip size="sm" color="primary" variant="flat">
                En carrito: {totalCartItems} ítems ({totalCartUnits} uds.)
              </Chip>
            )}
          </div>

          {isLoading ? (
            <div className="py-10 flex justify-center">
              <Spinner size="sm" label="Cargando inventario de almacén..." />
            </div>
          ) : availableWarehouseProducts.length === 0 ? (
            <div className="py-8 text-center text-xs text-default-400 border border-dashed border-default-200 rounded-xl">
              No hay productos con stock disponible en el almacén para distribuir.
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {availableWarehouseProducts.map((item: any) => {
                const name = item.product?.name || item.name || "Producto";
                const sku = item.product?.sku || item.sku;
                const stock = Number(item.stock_quantity || 0);
                const inCart = cartItems.find(
                  (c) => String(c.inventory_id) === String(item.id)
                );

                return (
                  <div
                    key={item.id}
                    className="p-3 rounded-xl border border-default-200 flex items-center justify-between gap-2 bg-content1"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-semibold text-foreground truncate">{name}</p>
                      <div className="flex items-center gap-1.5 flex-wrap mt-1">
                        <Chip size="sm" variant="flat" className="text-[11px] h-5">
                          {item.unit || "Unidad"}
                        </Chip>
                        <Chip size="sm" color="success" variant="flat" className="text-[11px] h-5">
                          Stock: {stock}
                        </Chip>
                        {sku && <span className="text-[11px] text-default-400">SKU: {sku}</span>}
                      </div>
                    </div>
                    <Button
                      size="sm"
                      color={inCart ? "success" : "primary"}
                      variant="flat"
                      startContent={<FaPlus className="text-[11px]" />}
                      onPress={() => addToCart(item, 1)}
                    >
                      {inCart ? `(${inCart.quantity})` : "Agregar"}
                    </Button>
                  </div>
                );
              })}
            </div>
          )}
        </CardBody>
      </Card>

      {/* Bulk Confirmation Modal */}
      <Modal isOpen={isBulkConfirmOpen} onOpenChange={setIsBulkConfirmOpen} size="md">
        <ModalContent>
          {(onClose) => (
            <>
              <ModalHeader className="text-base font-bold">
                Confirmar distribución masiva
              </ModalHeader>
              <ModalBody className="flex flex-col gap-3 text-sm">
                <div className="p-3 rounded-lg bg-default-100 flex flex-col gap-1 text-xs">
                  <div><b>Origen:</b> Almacén Central</div>
                  <div><b>Sucursal destino:</b> {selectedStore?.name || "—"}</div>
                  <div><b>Productos:</b> {availableWarehouseProducts.length}</div>
                  <div><b>Unidades totales:</b> {totalBulkUnits}</div>
                </div>
                <Input
                  size="sm"
                  label="Nota / Observación (opcional)"
                  value={notes}
                  onValueChange={setNotes}
                />
                <div className="flex items-center justify-between text-xs">
                  <span>Entrega directa (completar recepción inmediatamente)</span>
                  <Button
                    size="sm"
                    variant={directToStore ? "solid" : "flat"}
                    color={directToStore ? "success" : "default"}
                    onPress={() => setDirectToStore((v) => !v)}
                  >
                    {directToStore ? "Directo: Sí" : "En tránsito"}
                  </Button>
                </div>
              </ModalBody>
              <ModalFooter>
                <Button size="sm" variant="light" onPress={onClose}>
                  Cancelar
                </Button>
                <Button
                  size="sm"
                  color="primary"
                  isLoading={isSubmitting}
                  onPress={handleConfirmBulkDistribution}
                >
                  Confirmar Distribución
                </Button>
              </ModalFooter>
            </>
          )}
        </ModalContent>
      </Modal>

      <DrawerTransferCart
        isOpen={isDrawerOpen}
        onClose={() => setIsDrawerOpen(false)}
        onMovementCreated={(movement) => {
          setIsDrawerOpen(false);
          setDispatchedMovement(movement);
          getWarehouseProducts();
        }}
      />

      <ModalDispatchSuccess
        isOpen={Boolean(dispatchedMovement)}
        onClose={() => setDispatchedMovement(null)}
        movement={dispatchedMovement}
      />

      <ModalMovementsHistory
        isOpen={isHistoryOpen}
        onClose={() => setIsHistoryOpen(false)}
        onStockChanged={() => getWarehouseProducts()}
      />
    </div>
  );
};
