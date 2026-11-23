import React, { useEffect, useMemo, useState } from "react";
import {
  Button,
  Card,
  CardBody,
  Checkbox,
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
  Textarea,
} from "@nextui-org/react";
import {
  FaArrowRotateLeft,
  FaMagnifyingGlass,
  FaStore,
  FaWarehouse,
} from "react-icons/fa6";
import { DynamicBreadcrumbs } from "@/components";
import { useShopsStore } from "@/modules/tenant/pos/store/shops/shops.store";
import { useStockStore } from "../../store/inventories/inv-shops.store";
import { useStockMovementsStore } from "../../store/movements/stock-movements.store";
import { useWarehouseStore } from "../../store/inventories/inv-warehouse.store";
import { toast } from "sonner";

export const ReturnToWarehousePage: React.FC = () => {
  const { shops, getShops } = useShopsStore();
  const { storeProducts, getStoreProducts } = useStockStore();
  const { getWarehouseProducts: refreshWarehouse } = useWarehouseStore();
  const { returnFromStoreToWarehouse, isLoading } = useStockMovementsStore();

  const [sourceStoreId, setSourceStoreId] = useState<string>("");
  const [loadingStoreInventory, setLoadingStoreInventory] = useState(false);
  const [search, setSearch] = useState("");
  const [selectedQuantities, setSelectedQuantities] = useState<Record<string, number>>({});
  const [notes, setNotes] = useState("");
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [isConfirmOpen, setIsConfirmOpen] = useState(false);

  useEffect(() => {
    getShops();
  }, [getShops]);

  useEffect(() => {
    if (!sourceStoreId) return;
    let active = true;
    setLoadingStoreInventory(true);
    setSelectedQuantities({});
    setErrorBanner(null);

    Promise.resolve(getStoreProducts(sourceStoreId)).finally(() => {
      if (active) setLoadingStoreInventory(false);
    });

    return () => {
      active = false;
    };
  }, [sourceStoreId, getStoreProducts]);

  const selectedStore = useMemo(
    () => (shops || []).find((s: any) => String(s.id) === String(sourceStoreId)),
    [shops, sourceStoreId]
  );

  const availableItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (storeProducts || [])
      .filter((item: any) => Number(item.stock_quantity) > 0)
      .filter((item: any) => {
        if (!q) return true;
        const name = String(item.product?.name || item.name || "").toLowerCase();
        const sku = String(item.product?.sku || item.sku || "").toLowerCase();
        const unit = String(item.unit || "").toLowerCase();
        return name.includes(q) || sku.includes(q) || unit.includes(q);
      });
  }, [storeProducts, search]);

  const selectedEntries = useMemo(() => {
    return Object.entries(selectedQuantities)
      .filter(([, qty]) => Number(qty) > 0)
      .map(([invId, qty]) => {
        const item = (storeProducts || []).find((p: any) => String(p.id) === String(invId));
        return {
          inventory_store_id: invId,
          quantity: Number(qty),
          available: Number(item?.stock_quantity || 0),
          name: item?.product?.name || item?.name || "Producto",
        };
      });
  }, [selectedQuantities, storeProducts]);

  const totalUnitsToReturn = useMemo(
    () => selectedEntries.reduce((acc, entry) => acc + entry.quantity, 0),
    [selectedEntries]
  );

  const hasInvalidQuantity = useMemo(
    () => selectedEntries.some((entry) => entry.quantity <= 0 || entry.quantity > entry.available),
    [selectedEntries]
  );

  const toggleItem = (item: any, checked: boolean) => {
    const id = String(item.id);
    setSelectedQuantities((prev) => {
      const next = { ...prev };
      if (checked) {
        next[id] = Math.min(1, Number(item.stock_quantity || 1));
      } else {
        delete next[id];
      }
      return next;
    });
  };

  const updateItemQuantity = (id: string, value: string, maxStock: number) => {
    const parsed = Number(value);
    if (!Number.isFinite(parsed) || parsed <= 0) {
      setSelectedQuantities((prev) => ({ ...prev, [id]: 0 }));
      return;
    }
    setSelectedQuantities((prev) => ({
      ...prev,
      [id]: parsed > maxStock ? maxStock : parsed,
    }));
  };

  const handleOpenConfirm = () => {
    setErrorBanner(null);
    if (!sourceStoreId) {
      toast.error("Selecciona la sucursal origen.");
      return;
    }
    if (selectedEntries.length === 0) {
      toast.error("Selecciona al menos un producto para devolver.");
      return;
    }
    if (hasInvalidQuantity) {
      toast.error("Verifica que las cantidades no superen el stock de la sucursal.");
      return;
    }
    setIsConfirmOpen(true);
  };

  const handleConfirmReturn = async () => {
    const result = await returnFromStoreToWarehouse({
      source_store_id: sourceStoreId,
      notes: notes.trim() || undefined,
      items: selectedEntries.map((entry) => ({
        inventory_store_id: entry.inventory_store_id,
        quantity: entry.quantity,
      })),
    });

    if (result.ok) {
      setIsConfirmOpen(false);
      setSelectedQuantities({});
      setNotes("");
      await Promise.all([getStoreProducts(sourceStoreId), refreshWarehouse()]);
    } else {
      setIsConfirmOpen(false);
      setErrorBanner(result.errorMessage || "No se pudo completar la devolución.");
    }
  };

  return (
    <div className="my-2 px-3 sm:px-4 max-w-6xl mx-auto w-full flex flex-col gap-3 pb-8">
      <div>
        <DynamicBreadcrumbs title="Devolver al almacén" />
        <h1 className="text-lg font-bold text-foreground flex items-center gap-2 mt-1">
          <FaArrowRotateLeft className="text-primary" />
          Devolver productos al Almacén Central
        </h1>
        <p className="text-xs text-default-500">
          Flujo: <b>Sucursal → Almacén Central</b>. Descuenta el stock de la sucursal seleccionada y lo reintegra al almacén.
        </p>
      </div>

      {errorBanner && (
        <Card className="shadow-none border border-danger-300 bg-danger-50 dark:bg-danger-950/30">
          <CardBody className="p-3 text-xs text-danger-700 dark:text-danger-300 font-medium">
            {errorBanner}
          </CardBody>
        </Card>
      )}

      <Card className="shadow-none border border-divider">
        <CardBody className="p-3 sm:p-4 grid grid-cols-1 md:grid-cols-3 gap-3 items-end">
          <Select
            label="Sucursal origen"
            placeholder="Selecciona la sucursal"
            size="sm"
            startContent={<FaStore className="text-default-400 text-xs" />}
            selectedKeys={sourceStoreId ? [sourceStoreId] : []}
            onSelectionChange={(keys) => {
              const first = Array.from(keys)[0];
              setSourceStoreId(first ? String(first) : "");
            }}
          >
            {(shops || []).map((shop: any) => (
              <SelectItem key={String(shop.id)} value={String(shop.id)}>
                {shop.name}
              </SelectItem>
            ))}
          </Select>

          <Input
            size="sm"
            label="Destino"
            value="Almacén Central"
            isReadOnly
            startContent={<FaWarehouse className="text-primary text-xs" />}
          />

          <Input
            size="sm"
            label="Buscar en sucursal"
            placeholder="Producto, SKU o presentación..."
            value={search}
            onValueChange={setSearch}
            isDisabled={!sourceStoreId}
            startContent={<FaMagnifyingGlass className="text-default-400 text-xs" />}
            isClearable
            onClear={() => setSearch("")}
          />
        </CardBody>
      </Card>

      <Card className="shadow-none border border-divider">
        <CardBody className="p-3 sm:p-4 flex flex-col gap-3">
          {!sourceStoreId ? (
            <div className="py-8 text-center text-xs text-default-400 border border-dashed border-default-200 rounded-xl">
              Selecciona una sucursal origen para visualizar su inventario disponible.
            </div>
          ) : loadingStoreInventory ? (
            <div className="py-8 flex justify-center">
              <Spinner size="sm" label="Cargando inventario de la sucursal..." />
            </div>
          ) : availableItems.length === 0 ? (
            <div className="py-8 text-center text-xs text-default-400 border border-dashed border-default-200 rounded-xl">
              La sucursal seleccionada no tiene productos con stock disponible para devolver.
            </div>
          ) : (
            <div className="flex flex-col gap-2">
              {availableItems.map((item: any) => {
                const id = String(item.id);
                const stock = Number(item.stock_quantity || 0);
                const isSelected = Object.prototype.hasOwnProperty.call(selectedQuantities, id);
                const qty = selectedQuantities[id] ?? 0;

                return (
                  <div
                    key={id}
                    className={`p-3 rounded-xl border transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-2 ${
                      isSelected ? "border-primary bg-primary-50/30 dark:bg-primary-950/15" : "border-default-200"
                    }`}
                  >
                    <div className="flex items-start sm:items-center gap-2.5 min-w-0">
                      <Checkbox
                        isSelected={isSelected}
                        onValueChange={(checked) => toggleItem(item, checked)}
                        size="sm"
                      />
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-foreground truncate">
                          {item.product?.name || item.name || "Producto"}
                        </p>
                        <div className="flex items-center gap-1.5 flex-wrap mt-0.5">
                          <Chip size="sm" variant="flat" className="text-[11px] h-5">
                            {item.unit || "Unidad"}
                          </Chip>
                          <Chip size="sm" color="success" variant="flat" className="text-[11px] h-5">
                            Stock: {stock}
                          </Chip>
                        </div>
                      </div>
                    </div>

                    {isSelected && (
                      <div className="w-full sm:w-44">
                        <Input
                          type="number"
                          size="sm"
                          label="Cantidad a devolver"
                          min={0.01}
                          max={stock}
                          step="any"
                          value={String(qty)}
                          onValueChange={(val) => updateItemQuantity(id, val, stock)}
                          isInvalid={qty <= 0 || qty > stock}
                          errorMessage={qty > stock ? `Máximo ${stock}` : qty <= 0 ? "Debe ser > 0" : undefined}
                        />
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {sourceStoreId && availableItems.length > 0 && (
            <div className="flex flex-col gap-3 pt-2 border-t border-divider">
              <Textarea
                size="sm"
                label="Motivo de devolución (opcional)"
                placeholder="Ej: Excedente de stock, fin de campaña..."
                value={notes}
                onValueChange={setNotes}
                minRows={2}
              />

              <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2">
                <div className="text-xs text-default-600">
                  Seleccionados: <b>{selectedEntries.length}</b> productos ·{" "}
                  <b>{totalUnitsToReturn}</b> unidades
                </div>
                <Button
                  size="sm"
                  color="primary"
                  isDisabled={selectedEntries.length === 0 || hasInvalidQuantity || isLoading}
                  isLoading={isLoading}
                  startContent={<FaArrowRotateLeft />}
                  onPress={handleOpenConfirm}
                >
                  Confirmar devolución
                </Button>
              </div>
            </div>
          )}
        </CardBody>
      </Card>

      <Modal isOpen={isConfirmOpen} onOpenChange={setIsConfirmOpen} size="md">
        <ModalContent>
          {(onClose) => (
            <>
              <ModalHeader className="text-base font-bold">
                Devolver productos al almacén
              </ModalHeader>
              <ModalBody className="flex flex-col gap-3 text-sm">
                <div className="p-3 rounded-lg bg-default-100 flex flex-col gap-1.5 text-xs">
                  <div>
                    <b>Sucursal:</b> {selectedStore?.name || "—"}
                  </div>
                  <div>
                    <b>Productos:</b> {selectedEntries.length}
                  </div>
                  <div>
                    <b>Unidades:</b> {totalUnitsToReturn}
                  </div>
                </div>
                <p className="text-xs text-default-600">
                  Esta operación descontará el stock de la sucursal y lo devolverá al almacén central.
                </p>
              </ModalBody>
              <ModalFooter>
                <Button size="sm" variant="light" onPress={onClose}>
                  Cancelar
                </Button>
                <Button
                  size="sm"
                  color="primary"
                  isLoading={isLoading}
                  onPress={handleConfirmReturn}
                >
                  Confirmar
                </Button>
              </ModalFooter>
            </>
          )}
        </ModalContent>
      </Modal>
    </div>
  );
};
