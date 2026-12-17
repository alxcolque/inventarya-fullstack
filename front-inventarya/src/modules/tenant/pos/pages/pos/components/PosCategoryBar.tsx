import React, { useCallback, useEffect, useRef, useState } from "react";
import { Button } from "@nextui-org/react";
import { FaChevronLeft, FaChevronRight } from "react-icons/fa6";
import { getLeafCategoryName } from "@/modules/tenant/pos/utils/category";

interface PosCategoryBarProps {
  categories: any[];
  activeCategory: string;
  onSelectCategory: (categoryKey: string) => void;
  totalLoadedCount: number;
}

export const PosCategoryBar: React.FC<PosCategoryBarProps> = React.memo(
  ({ categories, activeCategory, onSelectCategory, totalLoadedCount }) => {
    const categoriesScrollRef = useRef<HTMLDivElement>(null);
    const [canScrollLeft, setCanScrollLeft] = useState(false);
    const [canScrollRight, setCanScrollRight] = useState(false);

    const checkScroll = useCallback(() => {
      const el = categoriesScrollRef.current;
      if (!el) return;
      setCanScrollLeft(el.scrollLeft > 4);
      setCanScrollRight(el.scrollLeft + el.clientWidth < el.scrollWidth - 4);
    }, []);

    useEffect(() => {
      checkScroll();
      const el = categoriesScrollRef.current;
      if (!el) return;
      el.addEventListener("scroll", checkScroll, { passive: true });
      window.addEventListener("resize", checkScroll);
      return () => {
        el.removeEventListener("scroll", checkScroll);
        window.removeEventListener("resize", checkScroll);
      };
    }, [categories, checkScroll]);

    const handleScroll = (direction: "left" | "right") => {
      const el = categoriesScrollRef.current;
      if (!el) return;
      el.scrollBy({ left: direction === "left" ? -280 : 280, behavior: "smooth" });
      setTimeout(checkScroll, 320);
    };

    return (
      <div className="relative flex items-center w-full gap-1 sm:gap-1.5 min-w-0">
        {/* Flecha izquierda: oculta en celular para aprovechar scroll táctil natural */}
        <Button
          size="sm"
          isIconOnly
          variant="flat"
          color="default"
          aria-label="Ver categorías anteriores"
          title="Categorías anteriores"
          isDisabled={!canScrollLeft}
          className={`hidden sm:inline-flex h-7 w-7 min-w-7 rounded-full bg-background border border-default-200 shrink-0 transition-opacity ${
            canScrollLeft
              ? "opacity-100 hover:bg-default-100 cursor-pointer"
              : "opacity-25 cursor-not-allowed pointer-events-none"
          }`}
          onPress={() => handleScroll("left")}
        >
          <FaChevronLeft className="text-[11px] text-foreground" />
        </Button>

        {/* Contenedor desplazable en una sola fila */}
        <div
          ref={categoriesScrollRef}
          className="flex flex-nowrap items-center gap-1.5 overflow-x-auto w-full py-0.5 no-scrollbar scroll-smooth"
        >
          <Button
            size="sm"
            variant={activeCategory === "" ? "solid" : "flat"}
            color={activeCategory === "" ? "primary" : "default"}
            className="font-bold text-[11px] sm:text-xs shrink-0 h-7 px-3 rounded-full"
            onPress={() => onSelectCategory("")}
          >
            Todas ({totalLoadedCount})
          </Button>

          {categories.map((cat: any) => {
            const catKey = cat.slug || String(cat.id);
            const isSelected =
              activeCategory === catKey ||
              activeCategory === String(cat.id) ||
              activeCategory === cat.slug;
            return (
              <Button
                key={cat.id || cat.slug || cat.name}
                size="sm"
                variant={isSelected ? "solid" : "flat"}
                color={isSelected ? "primary" : "default"}
                className="font-semibold text-[11px] sm:text-xs shrink-0 h-7 px-3 border border-default-200 rounded-full"
                onPress={() => onSelectCategory(isSelected ? "" : catKey)}
              >
                <span
                  className="w-2 h-2 rounded-full mr-1 shrink-0"
                  style={{ backgroundColor: cat.color || "#6366f1" }}
                />
                <span>{getLeafCategoryName(cat.name)}</span>
                {cat.product_count !== undefined && cat.product_count > 0 && (
                  <span className="hidden sm:inline text-[10px] opacity-75 ml-1">
                    ({cat.product_count})
                  </span>
                )}
              </Button>
            );
          })}
        </div>

        {/* Flecha derecha: oculta en celular */}
        <Button
          size="sm"
          isIconOnly
          variant="flat"
          color="default"
          aria-label="Ver más categorías"
          title="Más categorías"
          isDisabled={!canScrollRight}
          className={`hidden sm:inline-flex h-7 w-7 min-w-7 rounded-full bg-background border border-default-200 shrink-0 transition-opacity ${
            canScrollRight
              ? "opacity-100 hover:bg-default-100 cursor-pointer"
              : "opacity-25 cursor-not-allowed pointer-events-none"
          }`}
          onPress={() => handleScroll("right")}
        >
          <FaChevronRight className="text-[11px] text-foreground" />
        </Button>
      </div>
    );
  }
);
