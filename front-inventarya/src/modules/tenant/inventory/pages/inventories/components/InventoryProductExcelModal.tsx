import { useState, useRef, useEffect } from "react";
import {
  Modal,
  ModalContent,
  ModalHeader,
  ModalBody,
  ModalFooter,
  Button,
  Tabs,
  Tab,
  Chip,
  Card,
  CardBody,
  Divider,
  ScrollShadow,
  Spinner,
} from "@nextui-org/react";
import {
  LuFileSpreadsheet,
  LuDownload,
  LuUploadCloud,
  LuFileText,
  LuCheckCircle,
  LuAlertTriangle,
  LuTrash2,
  LuRefreshCw,
  LuInfo,
  LuLayers,
  LuTag,
} from "react-icons/lu";
import { toast } from "sonner";
import { useProductsStore, ProductImportResult } from "@/modules/tenant/products/store/products/products.store";
import { useTenantBusinessTypeFieldsStore } from "@/modules/tenant/products/store/products/business-type-fields.store";

interface InventoryProductExcelModalProps {
  isOpen: boolean;
  onClose: () => void;
  totalProducts?: number;
  onSuccess?: () => void;
}

export const InventoryProductExcelModal = ({
  isOpen,
  onClose,
  totalProducts = 0,
  onSuccess,
}: InventoryProductExcelModalProps) => {
  const [activeTab, setActiveTab] = useState<string>("template");
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [isProcessing, setIsProcessing] = useState<boolean>(false);
  const [isDownloading, setIsDownloading] = useState<boolean>(false);
  const [importReport, setImportReport] = useState<ProductImportResult | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);

  // Store de productos para template / import / export
  const downloadTemplate = useProductsStore((state) => state.downloadTemplate);
  const exportProducts = useProductsStore((state) => state.exportProducts);
  const importProducts = useProductsStore((state) => state.importProducts);

  // Store de campos dinámicos por tipo de negocio
  const {
    fields: dynamicFields,
    businessType,
    isLoading: isLoadingFields,
    fetchFields,
  } = useTenantBusinessTypeFieldsStore();

  useEffect(() => {
    if (isOpen) {
      fetchFields();
    }
  }, [isOpen, fetchFields]);

  const handleResetImport = () => {
    setSelectedFile(null);
    setImportReport(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  const handleCloseModal = () => {
    handleResetImport();
    onClose();
  };

  // Validación estricta: solo Excel o CSV, máx 5MB
  const validateAndSetFile = (file: File) => {
    const maxSizeBytes = 5 * 1024 * 1024;
    if (file.size > maxSizeBytes) {
      toast.error("El archivo supera el límite permitido de 5MB");
      return;
    }
    const fileName = file.name.toLowerCase();
    const isExcel = fileName.endsWith(".xlsx") || fileName.endsWith(".xls");
    const isCsv = fileName.endsWith(".csv");
    if (!isExcel && !isCsv) {
      toast.error("Formato no válido. Solo se permiten archivos Excel (.xlsx, .xls) o CSV (.csv)");
      return;
    }
    setSelectedFile(file);
    setImportReport(null);
  };

  const handleFileInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) validateAndSetFile(file);
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    const file = e.dataTransfer.files?.[0];
    if (file) validateAndSetFile(file);
  };

  const handleDragOver = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
  };

  // Ejecutar importación con reporte detallado
  const handleExecuteImport = async () => {
    if (!selectedFile) {
      toast.error("Selecciona un archivo antes de importar");
      return;
    }
    setIsProcessing(true);
    try {
      const result = await importProducts(selectedFile);
      if (result.success && result.data) {
        setImportReport(result.data);
        if (result.data.resumen.no_importados === 0) {
          toast.success("¡Importación exitosa! Todos los productos fueron agregados.");
          if (onSuccess) onSuccess();
        } else if (result.data.resumen.importados > 0) {
          toast.warning("Importación parcial: revisa los registros no importados.");
          if (onSuccess) onSuccess();
        } else {
          toast.error("No se pudo importar ningún producto. Revisa el informe.");
        }
      } else {
        toast.error(result.error || "Error al procesar el archivo");
      }
    } finally {
      setIsProcessing(false);
    }
  };

  const handleDownloadTemplate = async (format: "xlsx" | "csv") => {
    setIsDownloading(true);
    try {
      await downloadTemplate(format);
      toast.success(`Plantilla descargada en formato ${format.toUpperCase()}`);
    } catch {
      toast.error("Error al descargar la plantilla");
    } finally {
      setIsDownloading(false);
    }
  };

  const handleExport = async (format: "xlsx" | "csv") => {
    setIsDownloading(true);
    try {
      await exportProducts(format);
      toast.success(`Catálogo exportado en formato ${format.toUpperCase()}`);
    } catch {
      toast.error("Error al exportar los productos");
    } finally {
      setIsDownloading(false);
    }
  };

  // Columnas base estructurales universales
  const baseColumns = [
    { label: "No.", required: false, desc: "Fila referencial." },
    { label: "Nombre", required: true, desc: "Nombre del producto en catálogo." },
    { label: "Categoría", required: false, desc: "Jerarquía separada por comas (ej: Alimentos,Lácteos)." },
    { label: "Marca", required: false, desc: "Marca del producto (si vacía: DESCONOCIDO)." },
    { label: "Unidad", required: false, desc: "Unidad de medida (si vacía: Unidad)." },
    { label: "Cantidad", required: false, desc: "Stock inicial en almacén central." },
    { label: "Precio compra", required: false, desc: "Costo unitario de compra." },
    { label: "Precio venta", required: false, desc: "Precio de venta al público." },
    { label: "Stock mínimo", required: false, desc: "Umbral para alertas de stock." },
    { label: "Fecha expiración", required: false, desc: "Fecha de caducidad (YYYY-MM-DD)." },
    { label: "Código de barras", required: false, desc: "Código de barras o EAN (formato texto)." },
  ];

  return (
    <Modal
      isOpen={isOpen}
      onClose={handleCloseModal}
      size="3xl"
      backdrop="blur"
      placement="center"
      classNames={{
        base: "border-none shadow-2xl rounded-3xl bg-background overflow-hidden max-h-[90vh]",
        header: "border-b border-divider/40 px-6 py-4",
        body: "px-6 py-4 overflow-y-auto",
        footer: "border-t border-divider/40 px-6 py-3",
      }}
    >
      <ModalContent>
        {() => (
          <>
            <ModalHeader className="flex items-center gap-2.5">
              <div className="p-2.5 rounded-xl bg-teal-100 dark:bg-teal-950/40 text-teal-700 dark:text-teal-400">
                <LuFileSpreadsheet size={22} />
              </div>
              <div className="flex flex-col">
                <div className="flex items-center gap-2">
                  <h3 className="text-base font-bold text-default-900 leading-tight">
                    Importar y Exportar Productos
                  </h3>
                  {businessType && (
                    <Chip size="sm" variant="flat" color="secondary" className="text-[11px] font-semibold h-5">
                      {businessType.name}
                    </Chip>
                  )}
                </div>
                <span className="text-[11px] text-default-400 font-normal">
                  Plantilla adaptada a tu tipo de negocio, carga masiva y exportación de datos
                </span>
              </div>
            </ModalHeader>

            <ModalBody className="flex flex-col gap-4">
              <Tabs
                selectedKey={activeTab}
                onSelectionChange={(key) => setActiveTab(key as string)}
                color="primary"
                variant="solid"
                radius="lg"
                size="sm"
                fullWidth
                classNames={{
                  tabList: "bg-default-100/60 p-1",
                  tab: "text-xs font-semibold h-8",
                }}
              >
                <Tab
                  key="template"
                  title={
                    <div className="flex items-center gap-1.5">
                      <LuDownload size={14} />
                      <span>Descargar plantilla</span>
                    </div>
                  }
                />
                <Tab
                  key="import"
                  title={
                    <div className="flex items-center gap-1.5">
                      <LuUploadCloud size={14} />
                      <span>Importar archivo</span>
                    </div>
                  }
                />
                <Tab
                  key="export"
                  title={
                    <div className="flex items-center gap-1.5">
                      <LuFileText size={14} />
                      <span>Exportar datos</span>
                    </div>
                  }
                />
              </Tabs>

              {/* PESTAÑA 1: DESCARGAR PLANTILLA DINÁMICA */}
              {activeTab === "template" && (
                <div className="flex flex-col gap-4">
                  <div className="p-3.5 rounded-2xl bg-teal-50/70 dark:bg-teal-950/20 border border-teal-200/50 dark:border-teal-800/40 flex items-start gap-3">
                    <LuInfo className="text-teal-600 dark:text-teal-400 text-lg shrink-0 mt-0.5" />
                    <div className="text-xs text-default-600 space-y-1">
                      <p className="font-semibold text-default-800">
                        Plantilla dinámica oficial para {businessType?.name || "tu negocio"}
                      </p>
                      <p>
                        La plantilla se genera automáticamente con las columnas estructurales del inventario más los campos específicos configurados para tu tipo de negocio.
                      </p>
                    </div>
                  </div>

                  {/* Estado de carga de campos dinámicos */}
                  {isLoadingFields && (
                    <div className="flex items-center justify-center py-6 gap-2 text-default-500 text-xs">
                      <Spinner size="sm" />
                      <span>Cargando configuración del tipo de negocio...</span>
                    </div>
                  )}

                  {/* Detalle de columnas de la plantilla */}
                  {!isLoadingFields && (
                    <div className="space-y-3">
                      <div>
                        <div className="flex items-center gap-1.5 mb-2">
                          <LuLayers size={14} className="text-default-500" />
                          <span className="text-xs font-bold text-default-700 uppercase tracking-wider">
                            Columnas Base (Universales)
                          </span>
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {baseColumns.map((col) => (
                            <Chip
                              key={col.label}
                              size="sm"
                              variant="flat"
                              color={col.required ? "danger" : "default"}
                              className="text-[11px]"
                            >
                              {col.label} {col.required && "*"}
                            </Chip>
                          ))}
                        </div>
                      </div>

                      <Divider className="my-1" />

                      <div>
                        <div className="flex items-center justify-between mb-2">
                          <div className="flex items-center gap-1.5">
                            <LuTag size={14} className="text-teal-600" />
                            <span className="text-xs font-bold text-teal-700 dark:text-teal-400 uppercase tracking-wider">
                              Campos Dinámicos: {businessType?.name || "General"} ({dynamicFields.length})
                            </span>
                          </div>
                        </div>

                        {dynamicFields.length === 0 ? (
                          <p className="text-xs text-default-400 italic">
                            No hay campos dinámicos adicionales configurados para este tipo de negocio.
                          </p>
                        ) : (
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            {dynamicFields.map((field) => (
                              <Card key={field.key} shadow="none" className="border border-divider/60 bg-default-50/50">
                                <CardBody className="p-2.5 flex flex-col gap-1">
                                  <div className="flex items-center justify-between gap-1">
                                    <span className="text-xs font-semibold text-default-900 truncate">
                                      {field.label}
                                    </span>
                                    <div className="flex items-center gap-1 shrink-0">
                                      <Chip size="sm" variant="dot" color={field.is_required ? "danger" : "default"} className="text-[10px] h-5 border-none">
                                        {field.is_required ? "Obligatorio" : "Opcional"}
                                      </Chip>
                                      <Chip size="sm" variant="flat" color="primary" className="text-[10px] h-5">
                                        {field.type}
                                      </Chip>
                                    </div>
                                  </div>
                                  {field.options && field.options.length > 0 && (
                                    <span className="text-[10px] text-default-400 truncate">
                                      Opciones: {field.options.join(", ")}
                                    </span>
                                  )}
                                </CardBody>
                              </Card>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  )}

                  {/* Botones de descarga */}
                  <div className="flex flex-col sm:flex-row items-center gap-2.5 pt-2">
                    <Button
                      color="primary"
                      className="w-full sm:w-auto flex-1 font-bold text-xs h-10 shadow-sm"
                      startContent={<LuFileSpreadsheet size={16} />}
                      isLoading={isDownloading}
                      onPress={() => handleDownloadTemplate("xlsx")}
                    >
                      Descargar Plantilla Excel (.xlsx)
                    </Button>
                    <Button
                      variant="flat"
                      className="w-full sm:w-auto font-semibold text-xs h-10"
                      startContent={<LuFileText size={16} />}
                      isLoading={isDownloading}
                      onPress={() => handleDownloadTemplate("csv")}
                    >
                      Descargar CSV (.csv)
                    </Button>
                  </div>
                </div>
              )}

              {/* PESTAÑA 2: IMPORTAR ARCHIVO */}
              {activeTab === "import" && (
                <div className="flex flex-col gap-4">
                  {!importReport ? (
                    <>
                      {/* Zona de Drag & Drop */}
                      <div
                        onDrop={handleDrop}
                        onDragOver={handleDragOver}
                        onClick={() => fileInputRef.current?.click()}
                        className={`border-2 border-dashed rounded-2xl p-6 flex flex-col items-center justify-center gap-2.5 cursor-pointer transition-all ${
                          selectedFile
                            ? "border-primary bg-primary-50/30 dark:bg-primary-950/20"
                            : "border-default-300 hover:border-primary/60 hover:bg-default-50/50"
                        }`}
                      >
                        <input
                          ref={fileInputRef}
                          type="file"
                          accept=".xlsx,.xls,.csv"
                          onChange={handleFileInputChange}
                          className="hidden"
                        />
                        <div className="p-3.5 rounded-2xl bg-primary-100 dark:bg-primary-950/40 text-primary">
                          <LuUploadCloud size={26} />
                        </div>
                        <div className="text-center">
                          <p className="text-xs font-bold text-default-800">
                            {selectedFile ? selectedFile.name : "Haz clic para subir o arrastra el archivo aquí"}
                          </p>
                          <p className="text-[11px] text-default-400 mt-0.5">
                            Formatos soportados: Excel (.xlsx, .xls) o CSV (.csv) — Máx. 5MB
                          </p>
                        </div>
                        {selectedFile && (
                          <div className="flex items-center gap-2 mt-1">
                            <Chip size="sm" variant="flat" color="primary" className="text-[11px]">
                              {(selectedFile.size / 1024).toFixed(1)} KB
                            </Chip>
                            <Button
                              isIconOnly
                              size="sm"
                              variant="light"
                              color="danger"
                              className="h-6 w-6 min-w-6"
                              onPress={handleResetImport}
                            >
                              <LuTrash2 size={13} />
                            </Button>
                          </div>
                        )}
                      </div>

                      {/* Botón de ejecución */}
                      <Button
                        color="primary"
                        className="w-full font-bold text-xs h-10 shadow-md shadow-primary/20"
                        startContent={<LuCheckCircle size={16} />}
                        isDisabled={!selectedFile || isProcessing}
                        isLoading={isProcessing}
                        onPress={handleExecuteImport}
                      >
                        {isProcessing ? "Procesando e importando productos..." : "Iniciar Importación al Almacén"}
                      </Button>
                    </>
                  ) : (
                    /* REPORTE DETALLADO TRAS IMPORTACIÓN */
                    <div className="flex flex-col gap-3.5">
                      <div className="grid grid-cols-3 gap-2">
                        <Card shadow="none" className="border border-divider/60 bg-default-50/50">
                          <CardBody className="p-2.5 text-center">
                            <span className="text-[11px] text-default-500 font-medium">Procesados</span>
                            <span className="text-base font-bold text-default-900">
                              {importReport.resumen.total_filas}
                            </span>
                          </CardBody>
                        </Card>
                        <Card shadow="none" className="border border-success-200 bg-success-50/30">
                          <CardBody className="p-2.5 text-center">
                            <span className="text-[11px] text-success-700 font-medium">Importados</span>
                            <span className="text-base font-bold text-success-700">
                              {importReport.resumen.importados}
                            </span>
                          </CardBody>
                        </Card>
                        <Card shadow="none" className="border border-danger-200 bg-danger-50/30">
                          <CardBody className="p-2.5 text-center">
                            <span className="text-[11px] text-danger-700 font-medium">No importados</span>
                            <span className="text-base font-bold text-danger-700">
                              {importReport.resumen.no_importados}
                            </span>
                          </CardBody>
                        </Card>
                      </div>

                      {/* Lista de Errores detallados */}
                      {importReport.errores && importReport.errores.length > 0 && (
                        <div className="flex flex-col gap-1.5">
                          <span className="text-xs font-bold text-danger flex items-center gap-1.5">
                            <LuAlertTriangle size={14} /> Registros con incidencias ({importReport.errores.length})
                          </span>
                          <ScrollShadow className="max-h-44 border border-danger-200/80 rounded-xl overflow-y-auto">
                            <table className="w-full text-left text-[11px]">
                              <thead className="bg-danger-50/80 text-danger-800 font-bold sticky top-0">
                                <tr>
                                  <th className="p-2">Fila</th>
                                  <th className="p-2">Producto</th>
                                  <th className="p-2">Motivo</th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-danger-100">
                                {importReport.errores.map((err, i) => (
                                  <tr key={i} className="hover:bg-danger-50/30">
                                    <td className="p-2 font-mono font-bold text-danger-700">{err.fila}</td>
                                    <td className="p-2 font-medium text-default-800">{err.nombre}</td>
                                    <td className="p-2 text-default-600">{err.motivo}</td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </ScrollShadow>
                        </div>
                      )}

                      {/* Botón para reiniciar */}
                      <Button
                        variant="flat"
                        size="sm"
                        startContent={<LuRefreshCw size={14} />}
                        onPress={handleResetImport}
                        className="font-semibold text-xs mt-1"
                      >
                        Importar otro archivo
                      </Button>
                    </div>
                  )}
                </div>
              )}

              {/* PESTAÑA 3: EXPORTAR DATOS */}
              {activeTab === "export" && (
                <div className="flex flex-col gap-4">
                  <div className="p-3.5 rounded-2xl bg-teal-50/70 dark:bg-teal-950/20 border border-teal-200/50 dark:border-teal-800/40 flex items-start gap-3">
                    <LuInfo className="text-teal-600 dark:text-teal-400 text-lg shrink-0 mt-0.5" />
                    <div className="text-xs text-default-600 space-y-1">
                      <p className="font-semibold text-default-800">
                        Exportación completa del catálogo con atributos dinámicos
                      </p>
                      <p>
                        Se incluirán los datos base de inventario y los campos propios de {businessType?.name || "tu negocio"} en columnas separadas.
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center justify-between p-3 rounded-xl border border-divider/60 bg-default-50/50">
                    <div className="flex flex-col">
                      <span className="text-xs font-bold text-default-800">Total de productos registrados</span>
                      <span className="text-[11px] text-default-400">Listos para exportar</span>
                    </div>
                    <Chip size="sm" variant="flat" color="primary" className="font-bold">
                      {totalProducts} productos
                    </Chip>
                  </div>

                  <div className="flex flex-col sm:flex-row items-center gap-2.5 pt-2">
                    <Button
                      color="primary"
                      className="w-full sm:w-auto flex-1 font-bold text-xs h-10 shadow-sm"
                      startContent={<LuFileSpreadsheet size={16} />}
                      isLoading={isDownloading}
                      onPress={() => handleExport("xlsx")}
                    >
                      Exportar a Excel (.xlsx)
                    </Button>
                    <Button
                      variant="flat"
                      className="w-full sm:w-auto font-semibold text-xs h-10"
                      startContent={<LuFileText size={16} />}
                      isLoading={isDownloading}
                      onPress={() => handleExport("csv")}
                    >
                      Exportar a CSV (.csv)
                    </Button>
                  </div>
                </div>
              )}
            </ModalBody>

            <ModalFooter>
              <Button size="sm" variant="flat" onPress={handleCloseModal}>
                Cerrar
              </Button>
            </ModalFooter>
          </>
        )}
      </ModalContent>
    </Modal>
  );
};
