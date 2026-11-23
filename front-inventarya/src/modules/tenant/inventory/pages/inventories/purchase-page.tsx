import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Button, Card, CardBody } from "@nextui-org/react";
import { FaCartPlus, FaWarehouse } from "react-icons/fa6";
import { DynamicBreadcrumbs } from "@/components";
import { ModalRegisterPurchase } from "./modal-register-purchase";

export const PurchasePage: React.FC = () => {
  const navigate = useNavigate();
  const [isPurchaseModalOpen, setIsPurchaseModalOpen] = useState(true);

  return (
    <div className="my-2 px-3 sm:px-4 max-w-6xl mx-auto w-full flex flex-col gap-3">
      <div>
        <DynamicBreadcrumbs title="Comprar para Almacén" />
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 mt-1">
          <div>
            <h1 className="text-lg font-bold text-foreground flex items-center gap-2">
              <FaCartPlus className="text-primary" />
              Comprar para Almacén
            </h1>
            <p className="text-xs text-default-500">
              Registra compras a proveedores directamente en el inventario del almacén central.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Button
              size="sm"
              variant="flat"
              startContent={<FaWarehouse />}
              onPress={() => navigate("/inventories")}
            >
              Ver Inventario
            </Button>
            <Button
              size="sm"
              color="primary"
              startContent={<FaCartPlus />}
              onPress={() => setIsPurchaseModalOpen(true)}
            >
              Registrar Compra
            </Button>
          </div>
        </div>
      </div>

      <Card className="shadow-none border border-divider">
        <CardBody className="p-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
          <div className="text-sm text-default-600">
            Flujo: <b>Proveedor → Compra → Almacén Central</b>. Todos los productos ingresados quedarán disponibles para su distribución a sucursales.
          </div>
          <Button
            size="sm"
            color="primary"
            variant="flat"
            onPress={() => setIsPurchaseModalOpen(true)}
          >
            Abrir Registro de Compra
          </Button>
        </CardBody>
      </Card>

      <ModalRegisterPurchase
        isOpen={isPurchaseModalOpen}
        onClose={() => setIsPurchaseModalOpen(false)}
        onSuccess={() => {
          setIsPurchaseModalOpen(false);
          navigate("/inventories");
        }}
      />
    </div>
  );
};
