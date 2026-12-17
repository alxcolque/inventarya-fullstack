import React from "react";
import { Button } from "@nextui-org/react";
import { FaCartShopping, FaCashRegister } from "react-icons/fa6";
import { PriceDisplay } from "@/components/ui/PriceDisplay";

interface PosMobileCheckoutBarProps {
  cartCount: number;
  totalUnits: number;
  totalAmount: number;
  onOpenCart: () => void;
}

export const PosMobileCheckoutBar: React.FC<PosMobileCheckoutBarProps> = React.memo(
  ({ cartCount, totalUnits, totalAmount, onOpenCart }) => {
    if (cartCount <= 0) {
      return null;
    }

    return (
      <div className="lg:hidden fixed bottom-[calc(var(--pos-bottom-nav-height,54px)+env(safe-area-inset-bottom,0px))] inset-x-0 bg-background/95 border-t border-default-200 px-3 py-1.5 z-40 flex items-center justify-between gap-2 shadow-sm">
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-8 h-8 rounded-lg bg-emerald-500/10 text-emerald-600 flex items-center justify-center shrink-0">
            <FaCartShopping className="text-xs" />
          </div>
          <div className="flex flex-col min-w-0 leading-tight">
            <span className="text-[10px] text-default-500 font-semibold truncate">
              {totalUnits} producto(s)
            </span>
            <span className="text-sm font-black text-emerald-600 dark:text-emerald-400 whitespace-nowrap">
              <PriceDisplay amount={totalAmount} />
            </span>
          </div>
        </div>

        <Button
          color="success"
          variant="solid"
          size="sm"
          className="font-black text-white bg-emerald-600 hover:bg-emerald-700 px-4 h-9 min-w-[108px]"
          startContent={<FaCashRegister className="text-xs" />}
          onPress={onOpenCart}
        >
          Cobrar
        </Button>
      </div>
    );
  }
);
