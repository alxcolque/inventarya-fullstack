import React, { useEffect, useState } from "react";
import { LuChevronDown } from "react-icons/lu";
import { useSidebarContext } from "@/context/layout-context";

interface Props {
  title: string;
  children?: React.ReactNode;
  collapsible?: boolean;
  defaultOpen?: boolean;
  hasActiveChild?: boolean;
}

export const SidebarMenu = ({
  title,
  children,
  collapsible = true,
  defaultOpen = true,
  hasActiveChild = false,
}: Props) => {
  const { isCompact } = useSidebarContext();
  const [isOpen, setIsOpen] = useState(defaultOpen || hasActiveChild);

  useEffect(() => {
    if (hasActiveChild) {
      setIsOpen(true);
    }
  }, [hasActiveChild]);

  return (
    <div className="flex flex-col gap-1">
      {!isCompact ? (
        collapsible ? (
          <button
            type="button"
            onClick={() => setIsOpen((prev) => !prev)}
            aria-expanded={isOpen}
            className="w-full min-h-[34px] flex items-center justify-between px-3.5 pt-2 pb-1 text-[11px] font-bold text-default-500 hover:text-foreground uppercase tracking-wider select-none rounded-lg transition-colors"
          >
            <span className="truncate">{title}</span>
            <LuChevronDown
              size={14}
              className={`shrink-0 transition-transform duration-200 ${isOpen ? "rotate-0" : "-rotate-90"}`}
            />
          </button>
        ) : (
          <span className="text-[11px] font-bold text-default-400 uppercase tracking-wider px-3.5 pt-2 pb-0.5 select-none">
            {title}
          </span>
        )
      ) : (
        <div className="w-7 h-[1px] bg-divider/80 mx-auto my-1" />
      )}
      {(isCompact || isOpen) && (
        <div className="flex flex-col gap-1">
          {children}
        </div>
      )}
    </div>
  );
};

