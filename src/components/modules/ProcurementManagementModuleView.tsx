import { useRef, useState } from 'react';
import {
  BarChart3,
  Building2,
  CheckCircle2,
  ClipboardCheck,
  FileSpreadsheet,
  PackageCheck,
  RotateCcw,
  ShoppingCart,
  Upload,
} from 'lucide-react';
import { WorkOrder } from '../../data/activitiesData';
import { FieldStateMap } from '../../types/fieldState';
import { evaluateConsumablesInventory } from '../../utils/consumablesInventory';
import { TankApi653EvaluationsMap } from '../../utils/api653SystemIntegration';
import {
  PROCURA_CORPORATE_META,
  ProcuraMasterItem,
  ProcuraPurchaseOrderDoc,
  ProcuraRequisitionDoc,
  ProcuraSupplierRecord,
  buildDefaultMasterItems,
  buildDefaultPurchaseOrders,
  buildDefaultRequisitions,
  buildDefaultSuppliers,
  computeProcuraMasterKpis,
  computeRequisitionLineBestUnitUsd,
  formatNextPurchaseOrderCode,
  loadProcuraMasterItems,
  loadProcuraPurchaseOrders,
  loadProcuraRequisitions,
  loadProcuraSuppliers,
  saveProcuraMasterItems,
  saveProcuraPurchaseOrders,
  saveProcuraRequisitions,
  saveProcuraSuppliers,
} from '../../utils/procuraMasterStorage';
import {
  exportProcuraSuiteXlsx,
  importMasterItemsFromXlsxFile,
} from '../../utils/procuraExports';
import { ProcuraMasterKpisTab } from './ProcuraMasterKpisTab';
import { ProcuraRequisitionTab } from './ProcuraRequisitionTab';
import { ProcuraPurchaseOrderTab } from './ProcuraPurchaseOrderTab';
import { ProcuraSuppliersTab } from './ProcuraSuppliersTab';
import { OfficialLogo } from '../OfficialLogo';

export interface ProcurementManagementModuleViewProps {
  workOrders?: WorkOrder[];
  fieldStateMap?: FieldStateMap;
  inventoryEval?: ReturnType<typeof evaluateConsumablesInventory>;
  tankApi653Evaluations?: TankApi653EvaluationsMap;
  programEpoch?: number;
  initialTab?: ProcuraSuiteTab;
  onReceiveRestock?: (consumableId: string, addedQty: number) => void;
  onUpdateReorderPoint?: (consumableId: string, nextReorderPoint: number) => void;
  onOpenPurchaseOrders?: () => void;
}

export type ProcuraSuiteTab = 'kpis' | 'requisiciones' | 'ordenes_compra' | 'proveedores';

export function ProcurementManagementModuleView({
  initialTab = 'kpis',
  onOpenPurchaseOrders,
}: ProcurementManagementModuleViewProps) {
  const [activeTab, setActiveTab] = useState<ProcuraSuiteTab>(initialTab);
  const [masterItems, setMasterItems] = useState<ProcuraMasterItem[]>(loadProcuraMasterItems);
  const [requisitions, setRequisitions] = useState<ProcuraRequisitionDoc[]>(loadProcuraRequisitions);
  const [purchaseOrders, setPurchaseOrders] = useState<ProcuraPurchaseOrderDoc[]>(loadProcuraPurchaseOrders);
  const [suppliers, setSuppliers] = useState<ProcuraSupplierRecord[]>(loadProcuraSuppliers);
  const [selectedOcIdForJump, setSelectedOcIdForJump] = useState<string | null>(null);
  const [toast, setToast] = useState<{ tone: 'ok' | 'err'; message: string } | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const kpis = computeProcuraMasterKpis(masterItems);

  const notify = (tone: 'ok' | 'err', message: string) => {
    setToast({ tone, message });
    window.setTimeout(() => {
      setToast((curr) => (curr?.message === message ? null : curr));
    }, 4500);
  };

  const handleChangeMasterItems = (next: ProcuraMasterItem[]) => {
    setMasterItems(next);
    saveProcuraMasterItems(next);
  };

  const handleChangeRequisitions = (next: ProcuraRequisitionDoc[]) => {
    setRequisitions(next);
    saveProcuraRequisitions(next);
  };

  const handleChangePurchaseOrders = (next: ProcuraPurchaseOrderDoc[]) => {
    setPurchaseOrders(next);
    saveProcuraPurchaseOrders(next);
  };

  const handleChangeSuppliers = (next: ProcuraSupplierRecord[]) => {
    setSuppliers(next);
    saveProcuraSuppliers(next);
  };

  const handleGeneratePurchaseOrderFromReq = (
    req: ProcuraRequisitionDoc,
    supplierName: string
  ) => {
    const matchingLines = req.lines.filter(
      (l) => l.awardedSupplier.toLowerCase() === supplierName.toLowerCase()
    );
    if (matchingLines.length === 0) {
      notify('err', `No hay ítems adjudicados a ${supplierName} en ${req.code}.`);
      return;
    }

    const sup = suppliers.find(
      (s) => s.businessName.toLowerCase() === supplierName.toLowerCase()
    );
    const nextCode = formatNextPurchaseOrderCode(purchaseOrders);
    const created: ProcuraPurchaseOrderDoc = {
      id: `oc-${Date.now()}`,
      ocNumber: nextCode,
      requisitionCode: req.code,
      supplierId: sup?.id ?? '',
      supplierName: sup?.businessName ?? supplierName,
      supplierRif: sup?.rif ?? 'J-000000000',
      supplierFiscalAddress: sup?.fiscalAddress ?? 'Guatire, Edo. Miranda',
      supplierContact: sup?.contactName ?? 'Contacto Comercial',
      supplierPhoneEmail: sup ? `${sup.phone} / ${sup.email}` : '—',
      paymentCondition: sup?.paymentTerms ?? 'Contado / Transferencia',
      deliveryAddress: PROCURA_CORPORATE_META.lugarEntrega,
      companyReceiver: PROCURA_CORPORATE_META.receptorEmpresa,
      issueDateYmd: new Date().toISOString().slice(0, 10),
      bankAccountToTransfer: sup ? `${sup.bankName} ${sup.bankAccount}` : 'Por Confirmar',
      bankHolderOrMobilePay: sup?.mobilePayInfo ?? '',
      supplierQuoteRef: req.code,
      currency: 'USD ($)',
      bcvRateVes: purchaseOrders[0]?.bcvRateVes ?? 64.5,
      status: 'Emitida',
      deliveryDeadline: '48 horas en Terrinca',
      freightUsd: 0,
      applyIva: req.applyIva,
      billingClause: `Facturación fiscal obligatoria a nombre de ${PROCURA_CORPORATE_META.empresa}, RIF ${PROCURA_CORPORATE_META.rif}, indicando el N° de OC (${nextCode}) y Contrato ${PROCURA_CORPORATE_META.contrato}.`,
      warrantyClause:
        'Garantía y verificación técnica conforme a especificaciones de la requisición al recibir en almacén Terrinca.',
      lines: matchingLines.map((l, idx) => ({
        id: `oc-gen-${Date.now()}-${idx}`,
        itemNumber: idx + 1,
        partNumber: l.requisitionRef,
        description: l.description,
        equipmentApplication: `Tanques PD Guatire (${l.category})`,
        quantity: l.quantity,
        unit: l.unit,
        unitPriceUsd: computeRequisitionLineBestUnitUsd(l),
        discountPct: 0,
      })),
    };

    const nextOcs = [...purchaseOrders, created];
    handleChangePurchaseOrders(nextOcs);
    setSelectedOcIdForJump(created.id);
    setActiveTab('ordenes_compra');
    notify('ok', `Orden de Compra ${nextCode} generada desde ${req.code} para ${supplierName}.`);
  };

  const handleExportFullXlsx = () => {
    void exportProcuraSuiteXlsx({
      masterItems,
      requisitions,
      purchaseOrders,
      suppliers,
    })
      .then(() => {
        notify('ok', 'Libro completo Excel (.xlsx) descargado con las 4 hojas corporativas.');
      })
      .catch(() => {
        notify('err', 'No se pudo generar el archivo Excel.');
      });
  };

  const handleImportXlsx = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const imported = await importMasterItemsFromXlsxFile(file);
      handleChangeMasterItems(imported);
      notify('ok', `${imported.length} ítems importados desde "${file.name}" a Control Maestro.`);
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Error al importar el archivo Excel.');
    }
  };

  const handleRestoreDefaults = () => {
    const defItems = buildDefaultMasterItems();
    const defReqs = buildDefaultRequisitions();
    const defOcs = buildDefaultPurchaseOrders();
    const defSups = buildDefaultSuppliers();
    handleChangeMasterItems(defItems);
    handleChangeRequisitions(defReqs);
    handleChangePurchaseOrders(defOcs);
    handleChangeSuppliers(defSups);
    notify('ok', 'Datos reales iniciales restaurados (134 ítems, COT-2026-EXP-00001, OC-2026-00001 y 5 proveedores).');
  };

  return (
    <div className="space-y-5">
      {/* Corporate Procura Header */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
        <div className="flex flex-col gap-4 xl:flex-row xl:items-center xl:justify-between">
          <div className="flex items-start gap-4">
            <div className="shrink-0 rounded-xl border border-slate-200 bg-white p-2 shadow-2xs">
              <OfficialLogo framed={false} heightPx={46} />
            </div>
            <div>
              <div className="text-[11px] font-extrabold uppercase tracking-widest text-sky-800">
                {PROCURA_CORPORATE_META.empresa} · RIF: {PROCURA_CORPORATE_META.rif} · Contrato {PROCURA_CORPORATE_META.contrato}
              </div>
              <h2 className="mt-0.5 text-lg font-extrabold tracking-tight text-slate-900 sm:text-xl">
                SISTEMA INTEGRAL DE PROCURA Y LOGÍSTICA — PD GUATIRE
              </h2>
              <p className="mt-0.5 text-xs text-slate-600">
                {PROCURA_CORPORATE_META.proyecto} · {kpis.totalItems} ítems · {kpis.uniqueRequisitions} requisiciones · {purchaseOrders.length} OC(s) emitida(s)
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <input
              ref={fileInputRef}
              type="file"
              accept=".xlsx"
              onChange={(e) => void handleImportXlsx(e)}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md border border-slate-300 bg-white px-3 text-xs font-bold text-slate-800 hover:bg-slate-50"
            >
              <Upload className="h-3.5 w-3.5 text-sky-700" />
              Importar Excel (.xlsx)
            </button>

            <button
              type="button"
              onClick={handleExportFullXlsx}
              className="inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md bg-emerald-700 px-3 text-xs font-bold text-white hover:bg-emerald-800"
            >
              <FileSpreadsheet className="h-3.5 w-3.5" />
              Exportar Libro (.xlsx)
            </button>

            <button
              type="button"
              onClick={handleRestoreDefaults}
              className="inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Restaurar Base 2026
            </button>

            {onOpenPurchaseOrders && (
              <button
                type="button"
                onClick={onOpenPurchaseOrders}
                className="inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md border border-sky-300 bg-sky-50 px-3 text-xs font-bold text-sky-900 hover:bg-sky-100"
              >
                <PackageCheck className="h-3.5 w-3.5" />
                Almacén y QR
              </button>
            )}
          </div>
        </div>

        {/* 4-Module Switcher */}
        <div className="mt-4 flex flex-wrap gap-2 border-t border-slate-200 pt-3">
          <button
            type="button"
            onClick={() => setActiveTab('kpis')}
            className={`inline-flex items-center gap-2 whitespace-nowrap rounded-lg border px-3.5 py-2 text-xs font-bold transition-colors ${
              activeTab === 'kpis'
                ? 'border-slate-900 bg-slate-900 text-white'
                : 'border-slate-300 bg-slate-50 text-slate-800 hover:bg-slate-100'
            }`}
          >
            <BarChart3 className="h-4 w-4" />
            1. Control Maestro e Indicadores KPIs ({kpis.totalItems})
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('requisiciones')}
            className={`inline-flex items-center gap-2 whitespace-nowrap rounded-lg border px-3.5 py-2 text-xs font-bold transition-colors ${
              activeTab === 'requisiciones'
                ? 'border-sky-700 bg-sky-700 text-white'
                : 'border-slate-300 bg-slate-50 text-slate-800 hover:bg-slate-100'
            }`}
          >
            <ClipboardCheck className="h-4 w-4" />
            2. Requisiciones y Análisis ({requisitions.length})
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('ordenes_compra')}
            className={`inline-flex items-center gap-2 whitespace-nowrap rounded-lg border px-3.5 py-2 text-xs font-bold transition-colors ${
              activeTab === 'ordenes_compra'
                ? 'border-emerald-700 bg-emerald-700 text-white'
                : 'border-slate-300 bg-slate-50 text-slate-800 hover:bg-slate-100'
            }`}
          >
            <ShoppingCart className="h-4 w-4" />
            3. Órdenes de Compra / Servicio ({purchaseOrders.length})
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('proveedores')}
            className={`inline-flex items-center gap-2 whitespace-nowrap rounded-lg border px-3.5 py-2 text-xs font-bold transition-colors ${
              activeTab === 'proveedores'
                ? 'border-indigo-700 bg-indigo-700 text-white'
                : 'border-slate-300 bg-slate-50 text-slate-800 hover:bg-slate-100'
            }`}
          >
            <Building2 className="h-4 w-4" />
            4. Directorio de Proveedores ({suppliers.length})
          </button>
        </div>

        {toast && (
          <div
            className={`mt-3 flex items-center gap-2 rounded-lg border px-3.5 py-2 text-xs font-semibold ${
              toast.tone === 'ok'
                ? 'border-emerald-300 bg-emerald-50 text-emerald-900'
                : 'border-rose-300 bg-rose-50 text-rose-900'
            }`}
          >
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>{toast.message}</span>
          </div>
        )}
      </section>

      {activeTab === 'kpis' && (
        <ProcuraMasterKpisTab
          items={masterItems}
          suppliers={suppliers}
          onChangeItems={handleChangeMasterItems}
          onExportXlsx={handleExportFullXlsx}
          onNotify={notify}
        />
      )}

      {activeTab === 'requisiciones' && (
        <ProcuraRequisitionTab
          requisitions={requisitions}
          masterItems={masterItems}
          suppliers={suppliers}
          onChangeRequisitions={handleChangeRequisitions}
          onGeneratePurchaseOrderFromReq={handleGeneratePurchaseOrderFromReq}
          onNotify={notify}
        />
      )}

      {activeTab === 'ordenes_compra' && (
        <ProcuraPurchaseOrderTab
          purchaseOrders={purchaseOrders}
          suppliers={suppliers}
          activeOrderIdFromParent={selectedOcIdForJump}
          onChangePurchaseOrders={handleChangePurchaseOrders}
          onNotify={notify}
        />
      )}

      {activeTab === 'proveedores' && (
        <ProcuraSuppliersTab
          suppliers={suppliers}
          onChangeSuppliers={handleChangeSuppliers}
          onNotify={notify}
        />
      )}
    </div>
  );
}
