import React from "react";
import { Button, Card, Chip } from "@nextui-org/react";
import {
  FaBarcode,
  FaBoxesStacked,
  FaCashRegister,
  FaMinus,
  FaPlus,
  FaReceipt,
  FaTrash,
} from "react-icons/fa6";
import { PriceDisplay } from "@/components/ui/PriceDisplay";
import { getImageUrl } from "@/utils/image";
import { scannerAudio } from "@/utils/scannerAudio";

interface PosDesktopCartProps {
  cart: any[];
  totalUnits: number;
  totalAmount: number;
  recentlyScannedId: number | string | null;
  onUpdateQty: (inventoryId: number | string, newQty: number) => void;
  onRemoveItem: (inventoryId: number | string) => void;
  onClearCart: () => void;
  onOpenCart: () => void;
}

export const PosDesktopCart: React.FC<PosDesktopCartProps> = ({
  cart,
  totalUnits,
  totalAmount,
  recentlyScannedId,
  onUpdateQty,
  onRemoveItem,
  onClearCart,
  onOpenCart,
}) => {
  return (
    <div className="hidden lg:flex lg:col-span-5 xl:col-span-4 h-full min-h-0 flex-col">
      <Card className="border border-default-200/90 shadow-sm bg-background rounded-2xl flex flex-col h-full min-h-0 overflow-hidden">
        {/* Encabezado del Ticket */}
        <div className="p-3.5 border-b border-default-100 flex items-center justify-between bg-default-50/60 shrink-0">
          <div className="flex items-center gap-2">
            <div className="p-2 rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
              <FaReceipt className="text-base" />
            </div>
            <div>
              <h3 className="text-sm font-extrabold text-foreground flex items-center gap-1.5">
                Ticket de Venta
                <Chip size="sm" color="success" variant="flat" className="font-black text-[10px] h-4.5">
                  {totalUnits} u.
                </Chip>
              </h3>
              <p className="text-[10px] text-default-400">En mostrador en vivo</p>
            </div>
          </div>

          {cart.length > 0 && (
            <Button
              size="sm"
              variant="light"
              color="danger"
              className="h-7 text-xs font-bold"
              startContent={<FaTrash className="text-[10px]" />}
              onPress={onClearCart}
            >
              Vaciar
            </Button>
          )}
        </div>

        {/* Lista de Ítems del Ticket */}
        <div className="flex-1 overflow-y-auto min-h-0 p-3 flex flex-col gap-2 divide-y divide-default-100">
          {cart.length === 0 ? (
            <div className="h-full min-h-[220px] flex flex-col items-center justify-center text-center p-6 gap-2.5">
              <div className="p-4 rounded-2xl bg-default-100 text-default-400">
                <FaBarcode className="text-3xl" />
              </div>
              <p className="font-bold text-sm text-foreground">El carrito está listo</p>
              <p className="text-default-400 text-xs max-w-[220px]">
                Pasa un producto por la pistola lectora o selecciónalo del catálogo.
              </p>
              <Chip size="sm" variant="flat" className="text-[10px] font-mono text-default-400">
                Presiona [F2] para buscar
              </Chip>
            </div>
          ) : (
            cart.map((item) => {
              const isHighlighted = recentlyScannedId === item.inventory_id;
              const subtotal = (Number(item.price) || 0) * (Number(item.quantity) || 0);

              return (
                <div
                  key={item.inventory_id}
                  className={`pt-2 first:pt-0 flex items-center justify-between gap-2.5 transition-colors duration-150 rounded-xl p-1.5 ${
                    isHighlighted
                      ? "bg-emerald-500/15 ring-2 ring-emerald-500/50"
                      : "hover:bg-default-50"
                  }`}
                >
                  <div className="flex items-center gap-2 min-w-0 flex-1">
                    <div className="w-9 h-9 rounded-lg border border-default-200 bg-default-100 shrink-0 overflow-hidden flex items-center justify-center">
                      {!item.thumbnail ? (
                        <FaBoxesStacked className="text-default-400 text-xs" />
                      ) : (
                        <img
                          src={getImageUrl(item.thumbnail)}
                          alt={item.name}
                          loading="lazy"
                          decoding="async"
                          className="w-full h-full object-cover"
                          onError={(e: any) => {
                            e.currentTarget.src = "/favicon.ico";
                          }}
                        />
                      )}
                    </div>
                    <div className="flex flex-col min-w-0">
                      <span
                        className="font-bold text-xs text-foreground truncate max-w-[140px]"
                        title={item.name}
                      >
                        {item.name}
                      </span>
                      <div className="flex items-center gap-1.5 text-[10px] text-default-400">
                        <span>
                          <PriceDisplay amount={item.price} /> c/u
                        </span>
                        {item.sku && <span className="font-mono">#{item.sku}</span>}
                      </div>
                    </div>
                  </div>

                  {/* Stepper Cantidad */}
                  <div className="flex items-center bg-default-100 rounded-xl p-0.5 border border-default-200 shrink-0">
                    <Button
                      size="sm"
                      isIconOnly
                      aria-label={`Disminuir ${item.name}`}
                      variant="light"
                      className="h-6 w-6 min-w-6"
                      onPress={() => onUpdateQty(item.inventory_id, item.quantity - 1)}
                    >
                      <FaMinus className="text-[8px]" />
                    </Button>
                    <span className="font-black text-xs px-1 min-w-[22px] text-center">
                      {item.quantity}
                    </span>
                    <Button
                      size="sm"
                      isIconOnly
                      aria-label={`Aumentar ${item.name}`}
                      variant="light"
                      color="success"
                      className="h-6 w-6 min-w-6"
                      isDisabled={item.quantity >= item.stock_quantity}
                      onPress={() => {
                        onUpdateQty(item.inventory_id, item.quantity + 1);
                        scannerAudio.playSuccess();
                      }}
                    >
                      <FaPlus className="text-[8px]" />
                    </Button>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <span className="font-black text-xs text-emerald-600 dark:text-emerald-400 min-w-[55px] text-right">
                      <PriceDisplay amount={subtotal} />
                    </span>
                    <Button
                      size="sm"
                      isIconOnly
                      aria-label={`Quitar ${item.name}`}
                      variant="light"
                      className="h-6 w-6 min-w-6 text-default-300 hover:text-danger rounded-lg"
                      onPress={() => onRemoveItem(item.inventory_id)}
                    >
                      <FaTrash className="text-[10px]" />
                    </Button>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Pie del Ticket */}
        <div className="p-3.5 border-t border-default-200/80 bg-default-50/70 flex flex-col gap-3 shrink-0">
          <div className="flex items-center justify-between text-xs text-default-500">
            <span>Productos en carrito:</span>
            <span className="font-bold text-foreground">
              {cart.length} líneas ({totalUnits} unidades)
            </span>
          </div>

          <div className="flex items-baseline justify-between pt-1 border-t border-default-200/50">
            <span className="text-xs font-black text-default-500 uppercase tracking-wider">
              Total a Cobrar
            </span>
            <span className="text-2xl font-black text-emerald-600 dark:text-emerald-400">
              <PriceDisplay amount={totalAmount} />
            </span>
          </div>

          <Button
            size="lg"
            color="success"
            variant="solid"
            className="w-full font-black text-white bg-emerald-600 hover:bg-emerald-700 shadow-sm h-12 text-sm uppercase tracking-wide"
            startContent={<FaCashRegister className="text-base" />}
            isDisabled={cart.length === 0}
            onPress={onOpenCart}
          >
            Cobrar Venta [F4]
          </Button>
        </div>
      </Card>
    </div>
  );
};
