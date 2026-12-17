import React from "react";
import {
  Button,
  Dropdown,
  DropdownItem,
  DropdownMenu,
  DropdownTrigger,
} from "@nextui-org/react";
import { FaArrowRotateLeft, FaBoxesStacked, FaEllipsisVertical } from "react-icons/fa6";

interface PosActionsMenuProps {
  canReturnToWarehouse: boolean;
  canViewInventory: boolean;
  onOpenReturnModal: () => void;
  onNavigateInventory: () => void;
}

export const PosActionsMenu: React.FC<PosActionsMenuProps> = React.memo(
  ({
    canReturnToWarehouse,
    canViewInventory,
    onOpenReturnModal,
    onNavigateInventory,
  }) => {
    if (!canReturnToWarehouse && !canViewInventory) {
      return null;
    }

    const items: React.ReactElement[] = [];
    if (canReturnToWarehouse) {
      items.push(
        <DropdownItem
          key="return-to-warehouse"
          startContent={<FaArrowRotateLeft className="text-xs text-warning" />}
          description="Devolver stock al almacén central"
          onPress={onOpenReturnModal}
        >
          Devolver al almacén
        </DropdownItem>
      );
    }
    if (canViewInventory) {
      items.push(
        <DropdownItem
          key="manage-inventory"
          startContent={<FaBoxesStacked className="text-xs text-primary" />}
          description="Ir al inventario de almacén"
          onPress={onNavigateInventory}
        >
          Gestión de inventario
        </DropdownItem>
      );
    }

    return (
      <Dropdown placement="bottom-end">
        <DropdownTrigger>
          <Button
            size="sm"
            variant="flat"
            isIconOnly
            aria-label="Acciones administrativas del POS"
            title="Acciones administrativas"
            className="h-8 w-8 min-w-8 sm:h-9 sm:w-auto sm:px-2.5 border border-default-200 bg-background text-default-700 shrink-0"
          >
            <FaEllipsisVertical className="text-xs" />
            <span className="hidden sm:inline ml-1 text-xs font-semibold">Acciones</span>
          </Button>
        </DropdownTrigger>
        <DropdownMenu aria-label="Acciones administrativas del POS">
          {items}
        </DropdownMenu>
      </Dropdown>
    );
  }
);
