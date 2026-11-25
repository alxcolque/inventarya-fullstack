import React, { useEffect, useMemo, useState } from "react";
import {
  Button,
  Checkbox,
  Chip,
  Input,
  Modal,
  ModalBody,
  ModalContent,
  ModalFooter,
  ModalHeader,
  Spinner,
  Textarea,
} from "@nextui-org/react";
import { FaArrowRotateLeft, FaMagnifyingGlass, FaWarehouse } from "react-icons/fa6";
import { useStockStore } from "@/modules/tenant/inventory/store/inventories/inv-shops.store";
import { useStockMovementsStore } from "@/modules/tenant/inventory/store/movements/stock-movements.store";
import { toast } from "sonner";

interface ReturnToWarehouseModalProps {
  isOpen: boolean;
  onClose: () => void;
  storeId: string;
  storeName: string;
  onSuccess?: () => void;
}

export const ReturnToWarehouseModal: React.FC<ReturnToWarehouseModalProps> = ({
  isOpen,
  onClose,
  storeId,
  storeName,
  onSuccess,
}) => {
  const { storeProducts, getStoreProducts } = useStockStore();
  const { returnFromStoreToWarehouse, isLoading } = useStockMovementsStore();

  const [loadingInventory, setLoadingInventory] = useState(false);
  const [search, setSearch] = useState("");
  const [selectedQuantities, setSelectedQuantities] = useState<Record<string, number>>({});
  const [notes, setNotes] = useState("");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [confirmStep, setConfirmStep] = useState(false);

  useEffect(() => {
    if (!isOpen || !storeId) return;
    let active = true;
    setLoadingInventory(true);
    setSelectedQuantities({});
    setNotes("");
    setErrorMessage(null);
    setConfirmStep(false);

    Promise.resolve(getStoreProducts(storeId))
      .catch(() => {
        if (active) {
          setErrorMessage("No se pudo cargar el inventario de la sucursal.");
        }
      })
      .finally(() => {
        if (active) setLoadingInventory(false);
      });

    return () => {
      active = false;
    };
  }, [isOpen, storeId, getStoreProducts]);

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

  const totalUnits = useMemo(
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
    setErrorMessage(null);
    if (selectedEntries.length === 0) {
      toast.error("Selecciona al menos un producto para devolver.");
      return;
    }
    if (hasInvalidQuantity) {
      toast.error("Verifica que las cantidades no superen el stock de la sucursal.");
      return;
    }
    setConfirmStep(true);
  };

  const handleConfirmReturn = async () => {
    try {
      const result = await returnFromStoreToWarehouse({
        source_store_id: storeId,
        notes: notes.trim() || undefined,
        items: selectedEntries.map((entry) => ({
          inventory_store_id: entry.inventory_store_id,
          quantity: entry.quantity,
        })),
      });

      if (!result.ok) {
        setConfirmStep(false);
        setErrorMessage(result.errorMessage || "No se pudo completar la devolución.");
        return;
      }

      setConfirmStep(false);
      onSuccess?.();
      onClose();
    } catch {
      setConfirmStep(false);
      setErrorMessage("Ocurrió un error inesperado al devolver productos al almacén.");
    }
  };

  return (
    <Modal isOpen={isOpen} onOpenChange={(open) => !open && onClose()} size="2xl" scrollBehavior="inside">
      <ModalContent>
        {() => (
          <>
            <ModalHeader className="flex items-center gap-2 border-b border-divider">
              <FaArrowRotateLeft className="text-primary" />
              <div>
                <h2 className="text-base font-bold">
                  {confirmStep ? "Devolver productos al almacén" : "Devolver al almacén central"}
                </h2>
                <p className="text-xs text-default-500 font-normal">
                  Sucursal origen: <b>{storeName}</b> → Destino: <b>Almacén Central</b>
                </p>
              </div>
            </ModalHeader>

            <ModalBody className="py-4 flex flex-col gap-3">
              {errorMessage && (
                <div className="p-3 rounded-xl border border-danger-300 bg-danger-50 dark:bg-danger-950/30 text-xs text-danger-700 dark:text-danger-300 font-medium">
                  {errorMessage}
                </div>
              )}

              {confirmStep ? (
                <div className="flex flex-col gap-3 text-sm">
                  <div className="p-3 rounded-lg bg-default-100 flex flex-col gap-1.5 text-xs">
                    <div>
                      <b>Sucursal:</b> {storeName}
                    </div>
                    <div>
                      <b>Productos:</b> {selectedEntries.length}
                    </div>
                    <div>
                      <b>Unidades:</b> {totalUnits}
                    </div>
                  </div>
                  <p className="text-xs text-default-600">
                    Esta operación descontará el stock de la sucursal y lo devolverá al almacén central.
                  </p>
                </div>
              ) : (
                <>
                  <Input
                    size="sm"
                    placeholder="Buscar producto en esta sucursal..."
                    value={search}
                    onValueChange={setSearch}
                    startContent={<FaMagnifyingGlass className="text-default-400 text-xs" />}
                    isClearable
                    onClear={() => setSearch("")}
                  />

                  {loadingInventory ? (
                    <div className="py-8 flex justify-center">
                      <Spinner size="sm" label="Cargando inventario de la sucursal..." />
                    </div>
                  ) : availableItems.length === 0 ? (
                    <div className="py-8 text-center text-xs text-default-400 border border-dashed border-default-200 rounded-xl">
                      No hay productos con stock disponible en esta sucursal.
                    </div>
                  ) : (
                    <div className="flex flex-col gap-2 max-h-72 overflow-y-auto pr-1">
                      {availableItems.map((item: any) => {
                        const id = String(item.id);
                        const stock = Number(item.stock_quantity || 0);
                        const isSelected = Object.prototype.hasOwnProperty.call(selectedQuantities, id);
                        const qty = selectedQuantities[id] ?? 0;

                        return (
                          <div
                            key={id}
                            className={`p-2.5 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-2 ${
                              isSelected ? "border-primary bg-primary-50/30 dark:bg-primary-950/15" : "border-default-200"
                            }`}
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              <Checkbox
                                isSelected={isSelected}
                                onValueChange={(checked) => toggleItem(item, checked)}
                                size="sm"
                              />
                              <div className="min-w-0">
                                <p className="text-xs font-semibold text-foreground truncate">
                                  {item.product?.name || item.name || "Producto"}
                                </p>
                                <div className="flex items-center gap-1.5 mt-0.5">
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
                              <div className="w-full sm:w-40">
                                <Input
                                  type="number"
                                  size="sm"
                                  label="Cantidad"
                                  min={0.01}
                                  max={stock}
                                  step="any"
                                  value={String(qty)}
                                  onValueChange={(val) => updateItemQuantity(id, val, stock)}
                                  isInvalid={qty <= 0 || qty > stock}
                                  errorMessage={qty > stock ? `Máx ${stock}` : qty <= 0 ? "> 0" : undefined}
                                />
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}

                  <Textarea
                    size="sm"
                    label="Motivo de devolución (opcional)"
                    placeholder="Ej: Excedente de stock..."
                    value={notes}
                    onValueChange={setNotes}
                    minRows={2}
                  />
                </>
              )}
            </ModalBody>

            <ModalFooter className="border-t border-divider">
              {confirmStep ? (
                <>
                  <Button size="sm" variant="light" onPress={() => setConfirmStep(false)}>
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
                </>
              ) : (
                <>
                  <Button size="sm" variant="light" onPress={onClose}>
                    Cerrar
                  </Button>
                  <Button
                    size="sm"
                    color="primary"
                    startContent={<FaWarehouse />}
                    isDisabled={selectedEntries.length === 0 || hasInvalidQuantity || isLoading}
                    onPress={handleOpenConfirm}
                  >
                    Devolver al almacén ({selectedEntries.length})
                  </Button>
                </>
              )}
            </ModalFooter>
          </>
        )}
      </ModalContent>
    </Modal>
  );
};
