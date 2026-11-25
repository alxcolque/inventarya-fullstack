import React, { useEffect } from "react";
import {
  SidebarStyles,
  SidebarHeaderStyles,
  SidebarBodyStyles,
  SidebarFooterStyles,
  SidebarOverlayStyles,
  SidebarItemStyles,
} from "./sidebar.styles";
import { SidebarItem } from "./sidebar-item";
import { SidebarMenu } from "./sidebar-menu";
import { useSidebarContext } from "@/context/layout-context";
import { useLocation, useNavigate } from "react-router-dom";
import {
  Button,
  Tooltip,
  Dropdown,
  DropdownTrigger,
  DropdownMenu,
  DropdownItem,
  DropdownSection,
  Select,
  SelectItem,
} from "@nextui-org/react";
import { LuX, LuChevronLeft, LuChevronRight, LuStore, LuChevronDown } from "react-icons/lu";
import { AppLogo, INVENTARYA_LOGO_PATH } from "@/components/branding/AppLogo";
import { useShopsStore } from "@/modules/tenant/pos/store/shops/shops.store";
import { IShopResponse } from "@/modules/tenant/pos/interfaces/shops/shop-response";
import { getImageUrl } from "@/utils";

interface Props {
  title?: string;
  subtitle?: string;
  logo?: string;
  links: {
    section?: string;
    items: {
      title: string;
      icon: React.ReactNode;
      href: string;
    }[];
  }[];
  shops?: IShopResponse[];
  showPosDropdown?: boolean;
}

export const Sidebar = ({
  title = "Inventarya",
  subtitle,
  logo,
  links,
  shops: propShops,
  showPosDropdown = true,
}: Props) => {
  const { collapsed, setCollapsed, isCompact, toggleCompact } = useSidebarContext();
  const navigate = useNavigate();
  const location = useLocation();

  const storeShops = useShopsStore((state) => state.shops);
  const getShops = useShopsStore((state) => state.getShops);

  useEffect(() => {
    if (showPosDropdown && (!storeShops || storeShops.length === 0)) {
      getShops();
    }
  }, [showPosDropdown, storeShops, getShops]);

  const effectiveShops = propShops ?? storeShops;
  const hasShops = Boolean(showPosDropdown && effectiveShops && effectiveShops.length > 0);

  const brandLogo = logo || INVENTARYA_LOGO_PATH;
  const brandTitle = title || "Inventarya";

  const isPosActive =
    location.pathname.startsWith("/tienda") || location.pathname.startsWith("/pos");

  const allItemHrefs = links.flatMap((s) => s.items.map((i) => i.href));
  const checkItemActive = (href: string) => {
    const currentFull = `${location.pathname}${location.search}`;
    if (href.includes("?")) {
      return currentFull === href;
    }
    if (location.pathname === href) {
      return true;
    }
    if (href === "/" || href === "/dashboard") {
      return false;
    }
    if (!location.pathname.startsWith(href + "/")) {
      return false;
    }
    return !allItemHrefs.some(
      (other) =>
        other !== href &&
        other.length > href.length &&
        (location.pathname === other || location.pathname.startsWith(other + "/"))
    );
  };

  return (
    <aside
      className={`h-[100dvh] max-h-[100dvh] ${
        collapsed ? "z-[25] pointer-events-auto" : "z-0 pointer-events-none md:pointer-events-auto"
      } md:z-[20] sticky top-0 shrink-0`}
    >
      {/* Mobile backdrop overlay */}
      {collapsed ? (
        <div
          className={SidebarOverlayStyles()}
          onClick={() => setCollapsed(false)}
          aria-hidden="true"
        />
      ) : null}

      <div
        data-sidebar-scroll="true"
        className={SidebarStyles({
          collapsed: collapsed,
          compact: isCompact,
        })}
        style={{
          scrollbarWidth: "none",
          msOverflowStyle: "none",
          WebkitOverflowScrolling: "touch",
        }}
      >
        {/* Sidebar Header: Logo & Branding */}
        <div className={SidebarHeaderStyles()}>
          <div className="flex items-center justify-between w-full gap-2 px-1">
            <div
              className="flex items-center gap-3 cursor-pointer group select-none min-w-0"
              onClick={() => {
                navigate("/dashboard");
                if (window.innerWidth < 768) setCollapsed(false);
              }}
              title={brandTitle}
            >
              {/* Logo icon container */}
              <div className="w-10 h-10 shrink-0 flex items-center justify-center rounded-xl bg-content2 border border-divider shadow-xs group-hover:scale-105 transition-transform overflow-hidden">
                <AppLogo
                  src={brandLogo}
                  alt={brandTitle}
                  className="w-7 h-7 rounded-md"
                />
              </div>

              {/* Title & Subtitle (hidden in compact mode) */}
              {!isCompact && (
                <div className="flex flex-col min-w-0">
                  <h3 className="text-base font-extrabold text-foreground tracking-tight m-0 leading-tight truncate">
                    {brandTitle}
                  </h3>
                  {subtitle && (
                    <span className="text-[11px] font-semibold text-default-400 tracking-tight truncate uppercase">
                      {subtitle}
                    </span>
                  )}
                </div>
              )}
            </div>

            {/* Mobile close button ('X') */}
            <Button
              isIconOnly
              size="sm"
              variant="light"
              className="md:hidden text-default-500 hover:text-foreground shrink-0"
              onPress={() => setCollapsed(false)}
              aria-label="Cerrar menú"
            >
              <LuX className="w-5 h-5" />
            </Button>
          </div>
        </div>

        {/* Sidebar Body: Scrollable Navigation Items (Invisible scrollbar & flexible) */}
        <div
          data-sidebar-body="true"
          className={SidebarBodyStyles()}
          style={{
            scrollbarWidth: "none",
            msOverflowStyle: "none",
            WebkitOverflowScrolling: "touch",
          }}
        >
          {/* 1. Puntos de Ventas: oculto sin sucursal, normal con 1 sucursal, Select con 2+ sucursales */}
          {hasShops && (
            <div className="flex flex-col gap-1 pb-1">
              {!isCompact ? (
                <span className="text-[11px] font-bold text-default-400 uppercase tracking-wider px-3.5 pt-1 pb-0.5 select-none">
                  Puntos de Ventas
                </span>
              ) : (
                <div className="w-7 h-[1px] bg-divider/80 mx-auto my-1" />
              )}

              {effectiveShops.length === 1 ? (
                <SidebarItem
                  title="Puntos de Ventas"
                  icon={<LuStore className="w-5 h-5" />}
                  href={`/tienda/${effectiveShops[0].slug || effectiveShops[0].id}`}
                  isActive={isPosActive}
                />
              ) : !isCompact ? (
                <div className="px-1.5">
                  <Select
                    aria-label="Puntos de Ventas"
                    placeholder="Seleccionar sucursal"
                    size="sm"
                    variant="flat"
                    startContent={<LuStore className="w-4 h-4 text-primary shrink-0" />}
                    onSelectionChange={(keys) => {
                      const selectedKey = Array.from(keys)[0];
                      if (!selectedKey) return;
                      navigate(`/tienda/${String(selectedKey)}`);
                      if (window.innerWidth < 768) {
                        setCollapsed(false);
                      }
                    }}
                    classNames={{
                      trigger: "h-10 rounded-xl bg-default-100/80 hover:bg-default-200/70",
                      value: "text-xs font-semibold text-foreground",
                    }}
                  >
                    {effectiveShops.map((shop) => (
                      <SelectItem
                        key={shop.slug || String(shop.id)}
                        textValue={shop.name}
                      >
                        {shop.name}
                      </SelectItem>
                    ))}
                  </Select>
                </div>
              ) : (
                <Dropdown
                  placement="right-start"
                  offset={14}
                  classNames={{
                    content:
                      "z-[300] bg-content1 border border-divider shadow-2xl rounded-2xl p-1 min-w-[230px] max-w-[280px]",
                  }}
                >
                  <DropdownTrigger>
                    <button
                      type="button"
                      className={SidebarItemStyles({
                        isActive: isPosActive,
                        compact: isCompact,
                      })}
                      aria-label="Puntos de Ventas"
                      title="Puntos de Ventas"
                    >
                      {isPosActive && (
                        <span className="absolute left-0.5 top-2 bottom-2 w-1 bg-primary rounded-r-full transition-all" />
                      )}
                      <div
                        className={`shrink-0 transition-transform duration-200 group-hover:scale-110 ${
                          isPosActive
                            ? "text-primary"
                            : "text-default-500 group-hover:text-foreground"
                        }`}
                      >
                        <LuStore className="w-5 h-5" />
                      </div>
                    </button>
                  </DropdownTrigger>
                  <DropdownMenu
                    aria-label="Seleccionar Sucursal para Punto de Venta"
                    variant="flat"
                    onAction={(key) => {
                      navigate(`/tienda/${String(key)}`);
                      if (window.innerWidth < 768) {
                        setCollapsed(false);
                      }
                    }}
                    className="p-1 max-h-[280px] overflow-y-auto no-scrollbar scrollbar-none"
                  >
                    <DropdownSection title={`Puntos de Ventas (${effectiveShops.length})`}>
                      {effectiveShops.map((shop) => (
                        <DropdownItem key={shop.slug || String(shop.id)}>
                          {shop.name}
                        </DropdownItem>
                      ))}
                    </DropdownSection>
                  </DropdownMenu>
                </Dropdown>
              )}
            </div>
          )}

          {/* 2. Módulos y Secciones Estándar (Máximo 2 niveles) */}
          {links.map((section, idx) => {
            const hasActiveChild = section.items.some((item) => checkItemActive(item.href));
            return (
              <React.Fragment key={idx}>
                {section.section ? (
                  <SidebarMenu title={section.section} hasActiveChild={hasActiveChild}>
                    {section.items.map((item, itemIdx) => (
                      <SidebarItem
                        key={itemIdx}
                        title={item.title}
                        icon={item.icon}
                        href={item.href}
                        isActive={checkItemActive(item.href)}
                      />
                    ))}
                  </SidebarMenu>
                ) : (
                  <div className="flex flex-col gap-1">
                    {section.items.map((item, itemIdx) => (
                      <SidebarItem
                        key={itemIdx}
                        title={item.title}
                        icon={item.icon}
                        href={item.href}
                        isActive={checkItemActive(item.href)}
                      />
                    ))}
                  </div>
                )}
              </React.Fragment>
            );
          })}
        </div>

        {/* Sidebar Footer: Desktop Collapse Toggle */}
        <div className={SidebarFooterStyles()}>
          <div
            className={`hidden md:flex items-center ${
              isCompact ? "justify-center" : "justify-between"
            } w-full px-1 py-1`}
          >
            {!isCompact && (
              <div className="flex items-center gap-2 text-default-400 select-none">
                <span className="w-2 h-2 rounded-full bg-success animate-pulse shrink-0" />
                <span className="text-[11px] font-semibold tracking-tight text-default-500 truncate">
                  Inventarya
                </span>
              </div>
            )}

            <Tooltip
              content={isCompact ? "Expandir menú lateral" : "Colapsar menú lateral"}
              placement="right"
              offset={14}
              delay={80}
              closeDelay={50}
              className="font-medium text-xs px-2.5 py-1"
            >
              <Button
                isIconOnly
                size="sm"
                variant="light"
                className="text-default-500 hover:text-foreground hover:bg-default-100 dark:hover:bg-default-100/60 rounded-xl transition-all active:scale-95"
                onPress={toggleCompact}
                aria-label={isCompact ? "Expandir menú lateral" : "Colapsar menú lateral"}
              >
                {isCompact ? (
                  <LuChevronRight className="w-4 h-4" />
                ) : (
                  <LuChevronLeft className="w-4 h-4" />
                )}
              </Button>
            </Tooltip>
          </div>
        </div>
      </div>
    </aside>
  );
};
