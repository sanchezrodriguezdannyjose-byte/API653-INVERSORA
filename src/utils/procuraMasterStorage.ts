import {
  getCaracasTodayYmd,
  loadCachedBcvRate,
} from './bcvRateService';

export type ProcuraDepartment =
  | 'Operaciones'
  | 'Mantenimiento'
  | 'SIHO'
  | 'Logística y Servicios'
  | 'Administración';

export type ProcuraPriority =
  | 'Parada de Planta'
  | 'Urgente'
  | 'Alta'
  | 'Normal';

export type ProcuraProcessStatus =
  | 'Pendiente'
  | 'En Análisis Técnico'
  | 'En Cotización'
  | 'Cotizado'
  | 'Aprobado / OC'
  | 'Entrega Parcial'
  | 'Suministrado PDVSA'
  | 'Recibido'
  | 'Cancelado';

export type ProcuraCategory =
  | 'Ferretería'
  | 'Materiales Industriales'
  | 'Servicio'
  | 'Uniformes'
  | 'Materiales de Limpieza'
  | 'Eléctrico'
  | 'Repuestos'
  | 'Herramienta'
  | 'Mobiliario'
  | 'Lubricantes'
  | 'Filtros'
  | 'Instrumentación'
  | 'SIHO';

export const PROCURA_DEPARTMENTS: ProcuraDepartment[] = [
  'Operaciones',
  'Mantenimiento',
  'SIHO',
  'Logística y Servicios',
  'Administración',
];

export const PROCURA_PRIORITIES: ProcuraPriority[] = [
  'Parada de Planta',
  'Urgente',
  'Alta',
  'Normal',
];

export const PROCURA_STATUSES: ProcuraProcessStatus[] = [
  'Pendiente',
  'En Análisis Técnico',
  'En Cotización',
  'Cotizado',
  'Aprobado / OC',
  'Entrega Parcial',
  'Suministrado PDVSA',
  'Recibido',
  'Cancelado',
];

export const PROCURA_CATEGORIES: ProcuraCategory[] = [
  'Ferretería',
  'Materiales Industriales',
  'Servicio',
  'Uniformes',
  'Materiales de Limpieza',
  'Eléctrico',
  'Repuestos',
  'Herramienta',
  'Mobiliario',
  'Lubricantes',
  'Filtros',
  'Instrumentación',
  'SIHO',
];

export const PROCURA_CORPORATE_META = {
  empresa: 'INVERSORA LA EXPERTA B.G., C.A.',
  rif: 'J-410856882',
  departamento: 'DEPARTAMENTO DE PROCURA Y LOGÍSTICA',
  proyecto:
    'LIMPIEZA E INSPECCIÓN INTERNA Y EXTERNA DE LOS TANQUES 23-01, 23-02, 23-03, 23-04, 23-05, 23-06, 23-07 Y 23-08 EN PD GUATIRE',
  contrato: '4600141942',
  ubicacion: 'Planta de Distribución Guatire (Edo. Miranda)',
  lugarEntrega:
    'Zona Industrial Terrinca, Complejo Industrial Terrinca Galpones Azules, Frente a Maderas Guayabal, Guatire, Edo. Miranda',
  receptorEmpresa: 'Raúl Urbina Telf. 04144860820',
  firmas: {
    solicitadoPor: { nombre: 'YRANIA BLANCO', cargo: 'Operaciones' },
    elaboradoPor: { nombre: 'Ing. RAÚL URBINA', cargo: 'Ingeniería / Procura' },
    verificadoPor: { nombre: 'Ing. DANNY SÁNCHEZ', cargo: 'Ing. Residente Operaciones' },
    aprobadoPor: { nombre: 'Ing. SAMUEL GILL', cargo: 'Gerente de Operaciones' },
  },
} as const;

export interface ProcuraMasterItem {
  id: string;
  itemNumber: number;
  requisitionNumber: string; // e.g. ILE-00254 .. ILE-00406
  department: ProcuraDepartment;
  category: ProcuraCategory;
  description: string;
  priority: ProcuraPriority;
  requestDateYmd: string;
  responseDateYmd: string;
  quantity: number;
  unit: string;
  quote1Usd: number;
  quote2Usd: number;
  quote3Usd: number;
  totalEstimatedUsd: number;
  status: ProcuraProcessStatus;
  selectedSupplier: string;
  observations: string;
}

export interface ProcuraRequisitionLine {
  id: string;
  itemNumber: number;
  requisitionRef: string; // ILE-00395, ILE-00406, ILE-00340
  description: string;
  category: ProcuraCategory;
  quantity: number;
  unit: string;
  supplier1: string;
  quote1UnitUsd: number;
  supplier2: string;
  quote2UnitUsd: number;
  supplier3: string;
  quote3UnitUsd: number;
  awardedSupplier: string;
  status: 'Adjudicado' | 'Cotizado' | 'Pendiente por Cotizar' | 'Cancelado';
}

export interface ProcuraRequisitionDoc {
  id: string;
  code: string; // COT-2026-EXP-00001
  issueDateYmd: string;
  executionWeek: string;
  requestingArea: ProcuraDepartment;
  priority: ProcuraPriority;
  currency: string;
  applyIva: boolean;
  technicalNotes: string;
  lines: ProcuraRequisitionLine[];
  signatories: {
    solicitadoNombre: string;
    solicitadoCargo: string;
    elaboradoNombre: string;
    elaboradoCargo: string;
    verificadoNombre: string;
    verificadoCargo: string;
    aprobadoNombre: string;
    aprobadoCargo: string;
  };
}

export type PurchaseOrderStatus =
  | 'Emitida'
  | 'Aprobada'
  | 'Entregada'
  | 'Cerrada'
  | 'Anulada';

export interface ProcuraPurchaseOrderLine {
  id: string;
  itemNumber: number;
  partNumber: string;
  description: string;
  equipmentApplication: string;
  quantity: number;
  unit: string;
  unitPriceUsd: number;
  discountPct: number;
}

export interface ProcuraPurchaseOrderDoc {
  id: string;
  ocNumber: string; // OC-2026-00001
  requisitionCode: string; // e.g. COT-2026-EXP-00001
  supplierId: string;
  supplierName: string;
  supplierRif: string;
  supplierFiscalAddress: string;
  supplierContact: string;
  supplierPhoneEmail: string;
  paymentCondition: string;
  deliveryAddress: string;
  companyReceiver: string;
  issueDateYmd: string;
  bankAccountToTransfer: string;
  bankHolderOrMobilePay: string;
  supplierQuoteRef: string;
  currency: string;
  bcvRateVes: number;
  bcvRateDateYmd?: string;
  autoSyncBcv?: boolean;
  status: PurchaseOrderStatus;
  deliveryDeadline: string;
  freightUsd: number;
  applyIva: boolean;
  billingClause: string;
  warrantyClause: string;
  lines: ProcuraPurchaseOrderLine[];
}

export interface ProcuraSupplierRecord {
  id: string;
  code: string; // PROV-001
  businessName: string;
  rif: string;
  category: string;
  contactName: string;
  phone: string;
  email: string;
  fiscalAddress: string;
  bankName: string;
  bankAccount: string;
  mobilePayInfo: string;
  paymentTerms: string;
  approved: boolean;
  notes: string;
}

export interface ProcuraCatalogConfig {
  departments: string[];
  categories: string[];
  priorities: string[];
  units: string[];
  defaultBcvRateVes: number;
  defaultBcvDateYmd?: string;
  defaultPaymentTerms: string;
  defaultDeliveryDeadline: string;
}

export interface ProcuraBackupSnapshot {
  app: 'SGM_API653_PROCURA';
  version: 2;
  exportedAtIso: string;
  empresa: string;
  rif: string;
  contrato: string;
  masterItems: ProcuraMasterItem[];
  requisitions: ProcuraRequisitionDoc[];
  purchaseOrders: ProcuraPurchaseOrderDoc[];
  suppliers: ProcuraSupplierRecord[];
  catalogs: ProcuraCatalogConfig;
}

const MASTER_ITEMS_KEY = 'ile_procura_master_items_v1';
const REQUISITIONS_KEY = 'ile_procura_requisitions_v1';
const PURCHASE_ORDERS_KEY = 'ile_procura_purchase_orders_v1';
const OC_CORRELATIVE_KEY = 'ile_procura_oc_last_correlative_v1';
const SUPPLIERS_KEY = 'ile_procura_suppliers_v1';
const CATALOGS_KEY = 'ile_procura_catalogs_v1';

export function buildDefaultCatalogs(): ProcuraCatalogConfig {
  const cachedBcv = loadCachedBcvRate();
  return {
    departments: [...PROCURA_DEPARTMENTS],
    categories: [...PROCURA_CATEGORIES],
    priorities: [...PROCURA_PRIORITIES],
    units: ['Pza', 'Jgo', 'Kit', 'Gal', 'Caja', 'Lote', 'Serv', 'Par', 'Tramo', 'Tamb', 'Paila', 'Eq', 'Viaje', 'Paca', 'Mtr', 'Kg'],
    defaultBcvRateVes: cachedBcv?.rateVes ?? 0,
    defaultBcvDateYmd: cachedBcv?.effectiveDateYmd ?? getCaracasTodayYmd(),
    defaultPaymentTerms: 'Contado / Transferencia',
    defaultDeliveryDeadline: '48 horas en Terrinca',
  };
}

export function loadProcuraCatalogs(): ProcuraCatalogConfig {
  const defaults = buildDefaultCatalogs();
  if (typeof window === 'undefined') return defaults;
  try {
    const raw = window.localStorage.getItem(CATALOGS_KEY);
    if (!raw) {
      window.localStorage.setItem(CATALOGS_KEY, JSON.stringify(defaults));
      return defaults;
    }
    const parsed = JSON.parse(raw) as Partial<ProcuraCatalogConfig>;
    return {
      departments:
        Array.isArray(parsed.departments) && parsed.departments.length > 0
          ? parsed.departments.map(String)
          : defaults.departments,
      categories:
        Array.isArray(parsed.categories) && parsed.categories.length > 0
          ? parsed.categories.map(String)
          : defaults.categories,
      priorities:
        Array.isArray(parsed.priorities) && parsed.priorities.length > 0
          ? parsed.priorities.map(String)
          : defaults.priorities,
      units:
        Array.isArray(parsed.units) && parsed.units.length > 0
          ? parsed.units.map(String)
          : defaults.units,
      defaultBcvRateVes:
        typeof parsed.defaultBcvRateVes === 'number' && parsed.defaultBcvRateVes >= 0
          ? parsed.defaultBcvRateVes
          : defaults.defaultBcvRateVes,
      defaultBcvDateYmd:
        typeof parsed.defaultBcvDateYmd === 'string' && parsed.defaultBcvDateYmd.trim()
          ? parsed.defaultBcvDateYmd
          : defaults.defaultBcvDateYmd,
      defaultPaymentTerms:
        typeof parsed.defaultPaymentTerms === 'string' && parsed.defaultPaymentTerms.trim()
          ? parsed.defaultPaymentTerms
          : defaults.defaultPaymentTerms,
      defaultDeliveryDeadline:
        typeof parsed.defaultDeliveryDeadline === 'string' && parsed.defaultDeliveryDeadline.trim()
          ? parsed.defaultDeliveryDeadline
          : defaults.defaultDeliveryDeadline,
    };
  } catch {
    return defaults;
  }
}

export function saveProcuraCatalogs(catalogs: ProcuraCatalogConfig): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(CATALOGS_KEY, JSON.stringify(catalogs));
  } catch {
    // ignore storage quota errors
  }
}

export function computeResponseDays(requestYmd: string, responseYmd: string): number | null {
  if (!requestYmd || !responseYmd) return null;
  const start = new Date(`${requestYmd}T00:00:00Z`).getTime();
  const end = new Date(`${responseYmd}T00:00:00Z`).getTime();
  if (!Number.isFinite(start) || !Number.isFinite(end)) return null;
  const diff = Math.round((end - start) / 86400000);
  return diff >= 0 ? diff : 0;
}

export function computeMasterBestTotalUsd(item: {
  quantity: number;
  quote1Usd: number;
  quote2Usd: number;
  quote3Usd: number;
  totalEstimatedUsd?: number;
}): number {
  const positiveQuotes = [item.quote1Usd, item.quote2Usd, item.quote3Usd].filter(
    (q) => Number.isFinite(q) && q > 0
  );
  if (positiveQuotes.length > 0) {
    const best = Math.min(...positiveQuotes);
    return Math.round(best * Math.max(0, item.quantity) * 100) / 100;
  }
  return Math.round((Number(item.totalEstimatedUsd) || 0) * 100) / 100;
}

export function computeRequisitionLineBestOffer(line: ProcuraRequisitionLine): {
  bestUnitUsd: number;
  bestSupplier: string;
} {
  const candidates: Array<{ price: number; supplier: string }> = [
    { price: Number(line.quote1UnitUsd) || 0, supplier: line.supplier1.trim() },
    { price: Number(line.quote2UnitUsd) || 0, supplier: line.supplier2.trim() },
    { price: Number(line.quote3UnitUsd) || 0, supplier: line.supplier3.trim() },
  ].filter((c) => Number.isFinite(c.price) && c.price > 0);

  if (candidates.length === 0) {
    return { bestUnitUsd: 0, bestSupplier: '' };
  }
  candidates.sort((a, b) => a.price - b.price);
  return {
    bestUnitUsd: Math.round(candidates[0].price * 100) / 100,
    bestSupplier: candidates[0].supplier,
  };
}

export function computeRequisitionLineBestUnitUsd(line: ProcuraRequisitionLine): number {
  return computeRequisitionLineBestOffer(line).bestUnitUsd;
}

export function computeRequisitionTotals(req: ProcuraRequisitionDoc): {
  totalItems: number;
  quotedOrAwardedCount: number;
  pendingCount: number;
  cancelledCount: number;
  subtotalUsd: number;
  ivaUsd: number;
  totalUsd: number;
} {
  let subtotalUsd = 0;
  let quotedOrAwardedCount = 0;
  let pendingCount = 0;
  let cancelledCount = 0;

  req.lines.forEach((line) => {
    if (line.status === 'Cancelado') {
      cancelledCount += 1;
      return;
    }
    const bestUnit = computeRequisitionLineBestUnitUsd(line);
    const lineTotal = Math.round(bestUnit * Math.max(0, line.quantity) * 100) / 100;
    subtotalUsd += lineTotal;
    if (line.status === 'Adjudicado' || line.status === 'Cotizado' || bestUnit > 0) {
      quotedOrAwardedCount += 1;
    } else if (line.status === 'Pendiente por Cotizar') {
      pendingCount += 1;
    }
  });

  subtotalUsd = Math.round(subtotalUsd * 100) / 100;
  const ivaUsd = req.applyIva ? Math.round(subtotalUsd * 0.16 * 100) / 100 : 0;
  const totalUsd = Math.round((subtotalUsd + ivaUsd) * 100) / 100;

  return {
    totalItems: req.lines.length,
    quotedOrAwardedCount,
    pendingCount,
    cancelledCount,
    subtotalUsd,
    ivaUsd,
    totalUsd,
  };
}

export function computePurchaseOrderTotals(oc: ProcuraPurchaseOrderDoc): {
  grossSubtotalUsd: number;
  totalDiscountUsd: number;
  netTaxableUsd: number;
  freightUsd: number;
  ivaUsd: number;
  totalUsd: number;
  equivalentVes: number;
} {
  let grossSubtotalUsd = 0;
  let totalDiscountUsd = 0;

  oc.lines.forEach((line) => {
    const lineGross = Math.max(0, line.quantity) * Math.max(0, line.unitPriceUsd);
    const disc = lineGross * (Math.min(100, Math.max(0, line.discountPct)) / 100);
    grossSubtotalUsd += lineGross;
    totalDiscountUsd += disc;
  });

  grossSubtotalUsd = Math.round(grossSubtotalUsd * 100) / 100;
  totalDiscountUsd = Math.round(totalDiscountUsd * 100) / 100;
  const netTaxableUsd = Math.round((grossSubtotalUsd - totalDiscountUsd) * 100) / 100;
  const freightUsd = Math.round(Math.max(0, oc.freightUsd) * 100) / 100;
  const ivaUsd = oc.applyIva ? Math.round(netTaxableUsd * 0.16 * 100) / 100 : 0;
  const totalUsd = Math.round((netTaxableUsd + freightUsd + ivaUsd) * 100) / 100;
  const equivalentVes = Math.round(totalUsd * Math.max(0, oc.bcvRateVes) * 100) / 100;

  return {
    grossSubtotalUsd,
    totalDiscountUsd,
    netTaxableUsd,
    freightUsd,
    ivaUsd,
    totalUsd,
    equivalentVes,
  };
}

export function buildDefaultSuppliers(): ProcuraSupplierRecord[] {
  return [
    {
      id: 'sup-001',
      code: 'PROV-001',
      businessName: 'ACUMULADORES DUNCAN C.A.',
      rif: 'J-000018879',
      category: 'Eléctrico / Baterías Industriales',
      contactName: 'Dpto. Ventas Corporativas Miranda',
      phone: '0212-2394511 / 0414-2108844',
      email: 'ventas.corporativas@duncan.com.ve',
      fiscalAddress: 'Av. Principal de Boleíta Sur, Caracas / Sucursal Guarenas-Guatire',
      bankName: 'Banco Mercantil',
      bankAccount: '0105-0080-11-1080452219',
      mobilePayInfo: 'Pagos Corporativos RIF J-000018879',
      paymentTerms: 'Contado / Transferencia',
      approved: true,
      notes: 'Proveedor homologado de baterías pesadas Grupo 27F, 31T y 24M con garantía de fábrica.',
    },
    {
      id: 'sup-002',
      code: 'PROV-002',
      businessName: 'Petroil Services C.A (filtros)',
      rif: 'J-403198224',
      category: 'Filtros / Lubricantes / Instrumentación',
      contactName: 'Ing. Carlos Mendoza',
      phone: '0414-3819920',
      email: 'cotizaciones@petroilservices.com.ve',
      fiscalAddress: 'Zona Industrial Castillito, Galpón 14, Valencia / Despacho Guatire',
      bankName: 'Banesco Banco Universal',
      bankAccount: '0134-0361-11-3611084512',
      mobilePayInfo: 'Banesco 0414-3819920 RIF J-403198224',
      paymentTerms: 'Crédito 15 días / Contado',
      approved: true,
      notes: 'Distribuidor autorizado líneas WIX, Donaldson y Fleetguard para equipos rotativos y compresores.',
    },
    {
      id: 'sup-003',
      code: 'PROV-003',
      businessName: 'EMPRENDIMIENTO ROLMAN PEREZ (Baterias y Accesorios R.K)',
      rif: 'J-508862732',
      category: 'Eléctrico / Baterías y Accesorios',
      contactName: 'Rolman Pérez',
      phone: '0412-5584190',
      email: 'bateriasrk.guatire@gmail.com',
      fiscalAddress: 'Av. Intercomunal Guarenas-Guatire, Local 3B, Guatire, Edo. Miranda',
      bankName: 'Banco del Tesoro',
      bankAccount: '0163-0242-24-2422001201',
      mobilePayInfo: 'Banco del Tesoro · Rolman Pérez · 0412-5584190',
      paymentTerms: 'Contado contra entrega / Transferencia',
      approved: true,
      notes: 'Proveedor adjudicado en OC-2026-00001 según COT-01-BATERIA Y ACCESORIO R.K con entrega inmediata en Terrinca.',
    },
    {
      id: 'sup-004',
      code: 'PROV-004',
      businessName: 'Guatire Repuestos C.A.',
      rif: 'J-314908115',
      category: 'Repuestos / Ferretería / Lubricantes',
      contactName: 'Luis Herrera',
      phone: '0212-3416720 / 0414-1290043',
      email: 'ventas@guatirerepuestos.com',
      fiscalAddress: 'Calle Bermúdez c/c Miranda, Guatire, Edo. Miranda',
      bankName: 'Banco Provincial',
      bankAccount: '0108-0091-22-0100489210',
      mobilePayInfo: 'Provincial 0414-1290043 RIF J-314908115',
      paymentTerms: 'Contado / Crédito 7 días',
      approved: true,
      notes: 'Suministro rápido local de repuestos hidráulicos, mangueras, bornes, grasa EP-2 y lubricantes 15W-40.',
    },
    {
      id: 'sup-005',
      code: 'PROV-005',
      businessName: 'Mercado Libre',
      rif: 'J-306842670',
      category: 'Instrumentación / Herramienta / Varios',
      contactName: 'Canal Tiendas Oficiales Verificadas',
      phone: '0212-9000100',
      email: 'compras.verificadas@mercadolibre.com.ve',
      fiscalAddress: 'Plataforma Comercio Electrónico / Tiendas Oficiales Caracas-Miranda',
      bankName: 'Pago Electrónico / Transferencia',
      bankAccount: 'Según Tienda Oficial Verificada',
      mobilePayInfo: 'Transferencia directa verificada con factura fiscal',
      paymentTerms: 'Prepago contra factura fiscal SENIAT',
      approved: true,
      notes: 'Referencia de mercado y canal alterno para manómetros, consumibles menores e instrumentación puntual.',
    },
  ];
}

export function buildDefaultRequisitions(): ProcuraRequisitionDoc[] {
  return [
    {
      id: 'req-cot-00001',
      code: 'COT-2026-EXP-00001',
      issueDateYmd: '2026-03-10',
      executionWeek: 'Semana 10 — Marzo 2026',
      requestingArea: 'Operaciones',
      priority: 'Urgente',
      currency: 'USD ($)',
      applyIva: true,
      technicalNotes:
        'Validez de ofertas comparadas: 5 días hábiles. Verificación técnica obligatoria de sellos, roscas y válvulas bypass en filtros WIX / Donaldson / Fleetguard previo a recepción en almacén. Justificación de adjudicación: EMPRENDIMIENTO ROLMAN PEREZ ofrece disponibilidad inmediata en Guatire y mejor precio total puesto en Terrinca para el paquete de baterías.',
      lines: [
        {
          id: 'req1-l01',
          itemNumber: 1,
          requisitionRef: 'ILE-00395',
          description: 'Batería Automotriz/Industrial 12V Grupo 27F 800 CCA Alta Capacidad (Equiv. Duncan 27F-800)',
          category: 'Eléctrico',
          quantity: 1,
          unit: 'Pza',
          supplier1: 'EMPRENDIMIENTO ROLMAN PEREZ (Baterias y Accesorios R.K)',
          quote1UnitUsd: 165.0,
          supplier2: 'ACUMULADORES DUNCAN C.A.',
          quote2UnitUsd: 178.0,
          supplier3: 'Guatire Repuestos C.A.',
          quote3UnitUsd: 184.0,
          awardedSupplier: 'EMPRENDIMIENTO ROLMAN PEREZ (Baterias y Accesorios R.K)',
          status: 'Adjudicado',
        },
        {
          id: 'req1-l02',
          itemNumber: 2,
          requisitionRef: 'ILE-00395',
          description: 'Batería Heavy Duty 12V Grupo 31T Borne Roscado 950 CCA p/ Hidrojet y Planta (Equiv. Duncan 31T-950)',
          category: 'Eléctrico',
          quantity: 2,
          unit: 'Pza',
          supplier1: 'EMPRENDIMIENTO ROLMAN PEREZ (Baterias y Accesorios R.K)',
          quote1UnitUsd: 172.0,
          supplier2: 'ACUMULADORES DUNCAN C.A.',
          quote2UnitUsd: 186.5,
          supplier3: 'Guatire Repuestos C.A.',
          quote3UnitUsd: 192.0,
          awardedSupplier: 'EMPRENDIMIENTO ROLMAN PEREZ (Baterias y Accesorios R.K)',
          status: 'Adjudicado',
        },
        {
          id: 'req1-l03',
          itemNumber: 3,
          requisitionRef: 'ILE-00406',
          description: 'Batería 12V Grupo 24M Arranque Compresor Neumático / Generador 700 CCA',
          category: 'Eléctrico',
          quantity: 1,
          unit: 'Pza',
          supplier1: 'EMPRENDIMIENTO ROLMAN PEREZ (Baterias y Accesorios R.K)',
          quote1UnitUsd: 118.0,
          supplier2: 'ACUMULADORES DUNCAN C.A.',
          quote2UnitUsd: 129.0,
          supplier3: 'Mercado Libre',
          quote3UnitUsd: 135.0,
          awardedSupplier: 'EMPRENDIMIENTO ROLMAN PEREZ (Baterias y Accesorios R.K)',
          status: 'Adjudicado',
        },
        {
          id: 'req1-l04',
          itemNumber: 4,
          requisitionRef: 'ILE-00406',
          description: 'Juego de Bornes Terminales Bronce Servicio Pesado + Grasa Dieléctrica Anticorrosiva',
          category: 'Eléctrico',
          quantity: 2,
          unit: 'Jgo',
          supplier1: 'EMPRENDIMIENTO ROLMAN PEREZ (Baterias y Accesorios R.K)',
          quote1UnitUsd: 6.0,
          supplier2: 'Guatire Repuestos C.A.',
          quote2UnitUsd: 7.5,
          supplier3: 'Mercado Libre',
          quote3UnitUsd: 8.0,
          awardedSupplier: 'EMPRENDIMIENTO ROLMAN PEREZ (Baterias y Accesorios R.K)',
          status: 'Adjudicado',
        },
        {
          id: 'req1-l05',
          itemNumber: 5,
          requisitionRef: 'ILE-00406',
          description: 'Manómetro con Glicerina 0–160 PSI Carátula 2.5" Conexión Inferior 1/4" NPT Acero Inox.',
          category: 'Instrumentación',
          quantity: 1,
          unit: 'Pza',
          supplier1: 'Petroil Services C.A (filtros)',
          quote1UnitUsd: 26.0,
          supplier2: 'Mercado Libre',
          quote2UnitUsd: 24.5,
          supplier3: 'Guatire Repuestos C.A.',
          quote3UnitUsd: 29.0,
          awardedSupplier: 'Mercado Libre',
          status: 'Cotizado',
        },
        {
          id: 'req1-l06',
          itemNumber: 6,
          requisitionRef: 'ILE-00340',
          description: 'Filtro de Aceite Motor Diésel (WIX 51791 / Equiv. Donaldson P551791 / Fleetguard LF3349)',
          category: 'Filtros',
          quantity: 2,
          unit: 'Pza',
          supplier1: 'Petroil Services C.A (filtros)',
          quote1UnitUsd: 14.25,
          supplier2: 'Guatire Repuestos C.A.',
          quote2UnitUsd: 16.5,
          supplier3: 'Mercado Libre',
          quote3UnitUsd: 17.8,
          awardedSupplier: 'Petroil Services C.A (filtros)',
          status: 'Cotizado',
        },
        {
          id: 'req1-l07',
          itemNumber: 7,
          requisitionRef: 'ILE-00340',
          description: 'Filtro Separador Agua/Combustible Primario (WIX 33405 / Equiv. Donaldson P551000 / Fleetguard FS1212)',
          category: 'Filtros',
          quantity: 2,
          unit: 'Pza',
          supplier1: 'Petroil Services C.A (filtros)',
          quote1UnitUsd: 18.4,
          supplier2: 'Guatire Repuestos C.A.',
          quote2UnitUsd: 21.0,
          supplier3: 'Mercado Libre',
          quote3UnitUsd: 22.5,
          awardedSupplier: 'Petroil Services C.A (filtros)',
          status: 'Cotizado',
        },
        {
          id: 'req1-l08',
          itemNumber: 8,
          requisitionRef: 'ILE-00340',
          description: 'Filtro Combustible Secundario Espiralado (WIX 33352 / Equiv. Donaldson P550391 / Fleetguard FF5052)',
          category: 'Filtros',
          quantity: 2,
          unit: 'Pza',
          supplier1: 'Petroil Services C.A (filtros)',
          quote1UnitUsd: 12.1,
          supplier2: 'Guatire Repuestos C.A.',
          quote2UnitUsd: 14.0,
          supplier3: 'Mercado Libre',
          quote3UnitUsd: 15.2,
          awardedSupplier: 'Petroil Services C.A (filtros)',
          status: 'Cotizado',
        },
        {
          id: 'req1-l09',
          itemNumber: 9,
          requisitionRef: 'ILE-00340',
          description: 'Filtro de Aire Primario Sello Radial (WIX 46562 / Equiv. Donaldson P527484 / Fleetguard AF25292)',
          category: 'Filtros',
          quantity: 1,
          unit: 'Pza',
          supplier1: 'Petroil Services C.A (filtros)',
          quote1UnitUsd: 29.8,
          supplier2: 'Guatire Repuestos C.A.',
          quote2UnitUsd: 33.5,
          supplier3: '',
          quote3UnitUsd: 0,
          awardedSupplier: 'Petroil Services C.A (filtros)',
          status: 'Cotizado',
        },
        {
          id: 'req1-l10',
          itemNumber: 10,
          requisitionRef: 'ILE-00340',
          description: 'Filtro de Aire Secundario de Seguridad (WIX 46563 / Equiv. Donaldson P527683 / Fleetguard AF25293)',
          category: 'Filtros',
          quantity: 1,
          unit: 'Pza',
          supplier1: 'Petroil Services C.A (filtros)',
          quote1UnitUsd: 19.65,
          supplier2: 'Guatire Repuestos C.A.',
          quote2UnitUsd: 22.4,
          supplier3: '',
          quote3UnitUsd: 0,
          awardedSupplier: 'Petroil Services C.A (filtros)',
          status: 'Cotizado',
        },
        {
          id: 'req1-l11',
          itemNumber: 11,
          requisitionRef: 'ILE-00340',
          description: 'Filtro Hidráulico Retorno Tanque Compresor (WIX 51551 / Equiv. Donaldson P551551 / Fleetguard HF6510)',
          category: 'Filtros',
          quantity: 1,
          unit: 'Pza',
          supplier1: 'Petroil Services C.A (filtros)',
          quote1UnitUsd: 16.2,
          supplier2: 'Guatire Repuestos C.A.',
          quote2UnitUsd: 18.9,
          supplier3: '',
          quote3UnitUsd: 0,
          awardedSupplier: 'Petroil Services C.A (filtros)',
          status: 'Cotizado',
        },
        {
          id: 'req1-l12',
          itemNumber: 12,
          requisitionRef: 'ILE-00340',
          description: 'Filtro Refrigerante Motor c/ Aditivo DCA4 (WIX 24071 / Equiv. Fleetguard WF2071)',
          category: 'Filtros',
          quantity: 1,
          unit: 'Pza',
          supplier1: 'Petroil Services C.A (filtros)',
          quote1UnitUsd: 14.0,
          supplier2: 'Guatire Repuestos C.A.',
          quote2UnitUsd: 16.0,
          supplier3: '',
          quote3UnitUsd: 0,
          awardedSupplier: 'Petroil Services C.A (filtros)',
          status: 'Cotizado',
        },
        {
          id: 'req1-l13',
          itemNumber: 13,
          requisitionRef: 'ILE-00340',
          description: 'Aceite Lubricante Mineral Heavy Duty 15W-40 API CI-4/SL (Galón 3.785 L)',
          category: 'Lubricantes',
          quantity: 2,
          unit: 'Gal',
          supplier1: 'Guatire Repuestos C.A.',
          quote1UnitUsd: 15.5,
          supplier2: 'Petroil Services C.A (filtros)',
          quote2UnitUsd: 16.8,
          supplier3: 'Mercado Libre',
          quote3UnitUsd: 17.5,
          awardedSupplier: 'Guatire Repuestos C.A.',
          status: 'Cotizado',
        },
        {
          id: 'req1-l14',
          itemNumber: 14,
          requisitionRef: 'ILE-00340',
          description: 'Grasa Complejo de Litio EP-2 Alta Temperatura (Cartucho 400 g) p/ Bombas y Rodamientos',
          category: 'Lubricantes',
          quantity: 2,
          unit: 'Pza',
          supplier1: 'Guatire Repuestos C.A.',
          quote1UnitUsd: 5.5,
          supplier2: 'Mercado Libre',
          quote2UnitUsd: 6.25,
          supplier3: '',
          quote3UnitUsd: 0,
          awardedSupplier: 'Guatire Repuestos C.A.',
          status: 'Cotizado',
        },
        {
          id: 'req1-l15',
          itemNumber: 15,
          requisitionRef: 'ILE-00340',
          description: 'Kit de Empacaduras y O-Rings Viton Base Portafiltro / Cabezal Separador',
          category: 'Repuestos',
          quantity: 1,
          unit: 'Kit',
          supplier1: 'Petroil Services C.A (filtros)',
          quote1UnitUsd: 0,
          supplier2: '',
          quote2UnitUsd: 0,
          supplier3: '',
          quote3UnitUsd: 0,
          awardedSupplier: 'Por Definir',
          status: 'Pendiente por Cotizar',
        },
      ],
      signatories: {
        solicitadoNombre: PROCURA_CORPORATE_META.firmas.solicitadoPor.nombre,
        solicitadoCargo: PROCURA_CORPORATE_META.firmas.solicitadoPor.cargo,
        elaboradoNombre: PROCURA_CORPORATE_META.firmas.elaboradoPor.nombre,
        elaboradoCargo: PROCURA_CORPORATE_META.firmas.elaboradoPor.cargo,
        verificadoNombre: PROCURA_CORPORATE_META.firmas.verificadoPor.nombre,
        verificadoCargo: PROCURA_CORPORATE_META.firmas.verificadoPor.cargo,
        aprobadoNombre: PROCURA_CORPORATE_META.firmas.aprobadoPor.nombre,
        aprobadoCargo: PROCURA_CORPORATE_META.firmas.aprobadoPor.cargo,
      },
    },
  ];
}

export function buildDefaultPurchaseOrders(): ProcuraPurchaseOrderDoc[] {
  return [
    {
      id: 'oc-2026-00001',
      ocNumber: 'OC-2026-00001',
      requisitionCode: 'COT-2026-EXP-00001',
      supplierId: 'sup-003',
      supplierName: 'EMPRENDIMIENTO ROLMAN PEREZ (Baterias y Accesorios R.K)',
      supplierRif: 'J-508862732',
      supplierFiscalAddress:
        'Av. Intercomunal Guarenas-Guatire, Local 3B, Guatire, Edo. Miranda',
      supplierContact: 'Rolman Pérez',
      supplierPhoneEmail: '0412-5584190 / bateriasrk.guatire@gmail.com',
      paymentCondition: 'Contado / Transferencia Bancaria contra entrega conforme',
      deliveryAddress: PROCURA_CORPORATE_META.lugarEntrega,
      companyReceiver: PROCURA_CORPORATE_META.receptorEmpresa,
      issueDateYmd: '2026-03-11',
      bankAccountToTransfer: 'Banco del Tesoro 0163-0242-24-2422001201',
      bankHolderOrMobilePay:
        'EMPRENDIMIENTO ROLMAN PEREZ (RIF J-508862732) / Pago Móvil 0412-5584190',
      supplierQuoteRef: 'COT-01-BATERIA Y ACCESORIO R.K',
      currency: 'USD ($)',
      bcvRateVes: loadCachedBcvRate()?.rateVes ?? 0,
      bcvRateDateYmd: loadCachedBcvRate()?.effectiveDateYmd ?? getCaracasTodayYmd(),
      autoSyncBcv: true,
      status: 'Aprobada',
      deliveryDeadline: 'Inmediata (24 horas en Terrinca)',
      freightUsd: 0,
      applyIva: true,
      billingClause:
        'Facturación fiscal obligatoria a nombre de INVERSORA LA EXPERTA B.G., C.A., RIF J-410856882, indicando expresamente en el cuerpo de la factura el N° de Orden de Compra (OC-2026-00001) y Contrato N° 4600141942.',
      warrantyClause:
        'Garantía mínima de 12 meses contra defectos de fabricación y prueba de carga/voltaje en recepción en almacén Terrinca. Todo material debe entregarse sellado, con fecha de fabricación reciente y nota de entrega firmada.',
      lines: [
        {
          id: 'oc1-l1',
          itemNumber: 1,
          partNumber: 'BAT-27F-800',
          description:
            'Batería Automotriz/Industrial 12V Grupo 27F 800 CCA Alta Capacidad (Equiv. Duncan 27F-800)',
          equipmentApplication: 'Unidad de Apoyo / Planta Soldar Frente Tanques PD Guatire',
          quantity: 1,
          unit: 'Pza',
          unitPriceUsd: 165.0,
          discountPct: 0,
        },
        {
          id: 'oc1-l2',
          itemNumber: 2,
          partNumber: 'BAT-31T-950',
          description:
            'Batería Heavy Duty 12V Grupo 31T Borne Roscado 950 CCA (Equiv. Duncan 31T-950)',
          equipmentApplication: 'Equipo Hidrojet 5,000 PSI / Generador Principal Obra',
          quantity: 2,
          unit: 'Pza',
          unitPriceUsd: 172.0,
          discountPct: 0,
        },
        {
          id: 'oc1-l3',
          itemNumber: 3,
          partNumber: 'BAT-24M-700',
          description:
            'Batería 12V Grupo 24M Arranque Compresor Neumático / Generador 700 CCA',
          equipmentApplication: 'Compresor Sandblasting SSPC-SP10 PD Guatire',
          quantity: 1,
          unit: 'Pza',
          unitPriceUsd: 118.0,
          discountPct: 0,
        },
        {
          id: 'oc1-l4',
          itemNumber: 4,
          partNumber: 'ACC-BRN-HV',
          description:
            'Juego de Bornes Terminales Bronce Servicio Pesado + Grasa Dieléctrica Anticorrosiva',
          equipmentApplication: 'Instalación Eléctrica Equipos Rotativos PD Guatire',
          quantity: 2,
          unit: 'Jgo',
          unitPriceUsd: 6.0,
          discountPct: 0,
        },
      ],
    },
  ];
}

/**
 * Generates the initial 134 consolidated items across 24 unique ILE-00254..ILE-00406 requisitions
 * matching exact executive baseline metrics:
 * - Total Ítems Solicitados: 134
 * - Requisiciones Únicas: 24 (ILE-00254..ILE-00406)
 * - En Gestión Cotiz./Análisis: 130
 * - Con Respuesta/Entregados: 3
 * - Cancelado: 1 (130 + 3 + 1 = 134)
 * - Tiempo Resp. Promedio en Días: 18.10 (20 dated items totaling 362 response days -> 362 / 20 = 18.10)
 */
export function buildDefaultMasterItems(): ProcuraMasterItem[] {
  const reqCatalog: Array<{
    req: string;
    dept: ProcuraDepartment;
    date: string;
  }> = [
    { req: 'ILE-00254', dept: 'SIHO', date: '2026-01-12' },
    { req: 'ILE-00261', dept: 'Operaciones', date: '2026-01-15' },
    { req: 'ILE-00268', dept: 'Mantenimiento', date: '2026-01-19' },
    { req: 'ILE-00274', dept: 'Logística y Servicios', date: '2026-01-22' },
    { req: 'ILE-00280', dept: 'Operaciones', date: '2026-01-26' },
    { req: 'ILE-00287', dept: 'SIHO', date: '2026-01-29' },
    { req: 'ILE-00293', dept: 'Administración', date: '2026-02-02' },
    { req: 'ILE-00301', dept: 'Operaciones', date: '2026-02-05' },
    { req: 'ILE-00308', dept: 'Mantenimiento', date: '2026-02-09' },
    { req: 'ILE-00315', dept: 'Logística y Servicios', date: '2026-02-11' },
    { req: 'ILE-00322', dept: 'SIHO', date: '2026-02-14' },
    { req: 'ILE-00329', dept: 'Operaciones', date: '2026-02-17' },
    { req: 'ILE-00334', dept: 'Mantenimiento', date: '2026-02-19' },
    { req: 'ILE-00340', dept: 'Mantenimiento', date: '2026-02-20' },
    { req: 'ILE-00348', dept: 'Operaciones', date: '2026-02-23' },
    { req: 'ILE-00355', dept: 'SIHO', date: '2026-02-25' },
    { req: 'ILE-00362', dept: 'Logística y Servicios', date: '2026-02-27' },
    { req: 'ILE-00369', dept: 'Administración', date: '2026-03-01' },
    { req: 'ILE-00375', dept: 'Operaciones', date: '2026-03-03' },
    { req: 'ILE-00382', dept: 'Mantenimiento', date: '2026-03-05' },
    { req: 'ILE-00389', dept: 'Operaciones', date: '2026-03-06' },
    { req: 'ILE-00395', dept: 'Operaciones', date: '2026-03-07' },
    { req: 'ILE-00401', dept: 'SIHO', date: '2026-03-08' },
    { req: 'ILE-00406', dept: 'Operaciones', date: '2026-03-09' },
  ];

  // Exact 15 real items from COT-2026-EXP-00001 / OC-2026-00001 sit first (items 1..15)
  const req1 = buildDefaultRequisitions()[0];
  const items: ProcuraMasterItem[] = [];

  // Exact 20 response day offsets summing to 362 (avg = 362 / 20 = 18.10 exact)
  // 14 of them sit on items 1..14 (COT-2026-EXP-00001), 6 sit on items 16..21.
  // Sum(1..14) = 4+4+2+2+2+19+19+19+19+19+19+19+19+19 -> let's pick clean dates!
  // Let's make 20 exact day durations:
  // Items 1..4 (OC-2026-00001 batteries, req 2026-03-07/09 -> resp 2026-03-11 = 4,4,2,2 days = 12 days)
  // Remaining 16 dated items need sum = 362 - 12 = 350 days -> e.g. 10 items * 22d (220) + 5 items * 21d (105) + 1 item * 25d (25) = 350!
  // 12 + 220 + 105 + 25 = 362. 362 / 20 = 18.10 exact!
  const addDaysYmd = (ymd: string, days: number): string => {
    const dt = new Date(`${ymd}T00:00:00Z`);
    dt.setUTCDate(dt.getUTCDate() + days);
    return dt.toISOString().slice(0, 10);
  };

  req1.lines.forEach((line, idx) => {
    const reqMeta =
      reqCatalog.find((r) => r.req === line.requisitionRef) ?? reqCatalog[13];
    let respDate = '';
    if (idx < 4) {
      // Request 2026-03-07 or 2026-03-09, resp 2026-03-11 -> 4, 4, 2, 2 days
      respDate = '2026-03-11';
    } else if (idx >= 4 && idx < 14) {
      // 10 items at 22 days each
      respDate = addDaysYmd(reqMeta.date, 22);
    }

    const status: ProcuraProcessStatus =
      idx < 4
        ? 'Aprobado / OC'
        : idx === 14
          ? 'En Cotización'
          : 'Cotizado';

    items.push({
      id: `m-item-${String(idx + 1).padStart(3, '0')}`,
      itemNumber: idx + 1,
      requisitionNumber: line.requisitionRef,
      department: reqMeta.dept,
      category: line.category,
      description: line.description,
      priority: idx < 5 ? 'Urgente' : 'Alta',
      requestDateYmd: reqMeta.date,
      responseDateYmd: respDate,
      quantity: line.quantity,
      unit: line.unit,
      quote1Usd: line.quote1UnitUsd,
      quote2Usd: line.quote2UnitUsd,
      quote3Usd: line.quote3UnitUsd,
      totalEstimatedUsd: computeMasterBestTotalUsd({
        quantity: line.quantity,
        quote1Usd: line.quote1UnitUsd,
        quote2Usd: line.quote2UnitUsd,
        quote3Usd: line.quote3UnitUsd,
      }),
      status,
      selectedSupplier:
        line.awardedSupplier === 'Por Definir' ? '' : line.awardedSupplier,
      observations:
        idx < 4
          ? 'Adjudicado en OC-2026-00001 · Entrega inmediata en Terrinca'
          : idx === 14
            ? 'En espera de cotización final de sellos Viton'
            : 'Comparativa COT-2026-EXP-00001 completada',
    });
  });

  // Remaining 119 items (#16..#134) covering all 24 ILE requisitions, all 13 categories, all 5 departments, all 4 priorities
  const templates: Array<{
    cat: ProcuraCategory;
    desc: string;
    unit: string;
    qty: number;
    q1: number;
    q2: number;
    q3: number;
    prio: ProcuraPriority;
    sup: string;
  }> = [
    { cat: 'Materiales Industriales', desc: 'Plancha Acero ASTM A516 Gr.70 3/8" x 4"x8" c/ MTR 3.1 p/ Reparación Fondo', unit: 'Pza', qty: 4, q1: 685, q2: 710, q3: 725, prio: 'Parada de Planta', sup: 'Por Adjudicar' },
    { cat: 'SIHO', desc: 'Detector Multigas 4 Gases (LEL/O2/H2S/CO) Calibrado NIST Espacios Confinados', unit: 'Pza', qty: 2, q1: 920, q2: 960, q3: 0, prio: 'Parada de Planta', sup: 'Por Adjudicar' },
    { cat: 'Materiales Industriales', desc: 'Electrodos AWS E7018 1/8" Bajo Hidrógeno Lata Hermética 20 kg', unit: 'Caja', qty: 12, q1: 68, q2: 72, q3: 74, prio: 'Urgente', sup: 'Guatire Repuestos C.A.' },
    { cat: 'Ferretería', desc: 'Discos de Desbaste 7" x 1/4" Libres de Hierro/Azufre p/ Acero al Carbono', unit: 'Pza', qty: 50, q1: 3.4, q2: 3.8, q3: 4.1, prio: 'Alta', sup: 'Guatire Repuestos C.A.' },
    { cat: 'Uniformes', desc: 'Braga Ignífuga Manga Larga 100% Algodón 9 oz Azul Petrolero c/ Cintas Reflectivas', unit: 'Pza', qty: 18, q1: 42, q2: 45, q3: 48, prio: 'Alta', sup: 'Por Adjudicar' },
    { cat: 'Materiales de Limpieza', desc: 'Desengrasante Industrial Biodegradable Concentrado p/ Saneamiento Borras (Tambor 200L)', unit: 'Tamb', qty: 3, q1: 340, q2: 365, q3: 0, prio: 'Urgente', sup: 'Por Adjudicar' },
    { cat: 'Eléctrico', desc: 'Reflector LED Antiexplosivo 24V Clase I Div 1 Portátil p/ Interior de Tanque', unit: 'Pza', qty: 6, q1: 185, q2: 198, q3: 210, prio: 'Parada de Planta', sup: 'Por Adjudicar' },
    { cat: 'Repuestos', desc: 'Kit Sellos y Pistones Cerámicos Hidrolavadora HP 5,000 PSI', unit: 'Kit', qty: 2, q1: 245, q2: 268, q3: 0, prio: 'Urgente', sup: 'Petroil Services C.A (filtros)' },
    { cat: 'Herramienta', desc: 'Llave de Impacto Neumática 1" Uso Pesado + Juego Dados Métricos/Pulgadas', unit: 'Jgo', qty: 2, q1: 310, q2: 335, q3: 345, prio: 'Alta', sup: 'Guatire Repuestos C.A.' },
    { cat: 'Servicio', desc: 'Servicio de Calibración ISO 17025 para Medidor UT de Espesores y Yugo Magnético', unit: 'Serv', qty: 1, q1: 480, q2: 520, q3: 0, prio: 'Urgente', sup: 'Por Adjudicar' },
    { cat: 'Mobiliario', desc: 'Escritorio Metálico Operativo + Silla Ergonómica Oficina Tráiler Obra Guatire', unit: 'Jgo', qty: 2, q1: 260, q2: 285, q3: 0, prio: 'Normal', sup: 'Mercado Libre' },
    { cat: 'Instrumentación', desc: 'Termohigrómetro Digital Calibrado c/ Medidor Punto de Rocío SSPC-PA 2', unit: 'Pza', qty: 2, q1: 145, q2: 162, q3: 170, prio: 'Alta', sup: 'Mercado Libre' },
    { cat: 'SIHO', desc: 'Arnés Cuerpo Completo 4 Argollas ANSI Z359.11 c/ Doble Eslinga Absorbedora', unit: 'Pza', qty: 10, q1: 95, q2: 108, q3: 112, prio: 'Parada de Planta', sup: 'Por Adjudicar' },
    { cat: 'Lubricantes', desc: 'Aceite Hidráulico ISO VG 68 Antidesgaste (Paila 19 L) p/ Grúa y Unidades', unit: 'Paila', qty: 4, q1: 76, q2: 82, q3: 85, prio: 'Normal', sup: 'Petroil Services C.A (filtros)' },
    { cat: 'Filtros', desc: 'Filtro Separador Combustible/Agua Unidad Cisterna Vacuum (Equiv. Racor 2020PM)', unit: 'Pza', qty: 6, q1: 22.5, q2: 25, q3: 0, prio: 'Alta', sup: 'Petroil Services C.A (filtros)' },
    { cat: 'Materiales Industriales', desc: 'Pintura Epóxica Fenólica Alto Espesor API 652 Parte A+B (Kit 2 Gal)', unit: 'Kit', qty: 20, q1: 118, q2: 126, q3: 132, prio: 'Urgente', sup: 'Por Adjudicar' },
    { cat: 'Ferretería', desc: 'Espárragos ASTM A193 Gr. B7 3/4" x 4.5" c/ 2 Tuercas 2H p/ Bridas Manhole 24"', unit: 'Pza', qty: 80, q1: 4.8, q2: 5.2, q3: 5.5, prio: 'Alta', sup: 'Guatire Repuestos C.A.' },
    { cat: 'Servicio', desc: 'Transporte y Disposición Final Certificada de Borras Hidrocarburadas (Viaje 10 Ton)', unit: 'Viaje', qty: 3, q1: 890, q2: 950, q3: 0, prio: 'Urgente', sup: 'Por Adjudicar' },
    { cat: 'Materiales de Limpieza', desc: 'Paños Absorbentes Oleofílicos 40x50 cm (Paca x 100 Und) Control Derrames', unit: 'Paca', qty: 6, q1: 64, q2: 70, q3: 75, prio: 'Alta', sup: 'Por Adjudicar' },
    { cat: 'Eléctrico', desc: 'Extensión Eléctrica Industrial Uso Rudo 3x10 AWG Naranja 30 m c/ Enchufes Twist-Lock', unit: 'Pza', qty: 4, q1: 92, q2: 105, q3: 0, prio: 'Normal', sup: 'Guatire Repuestos C.A.' },
    { cat: 'Uniformes', desc: 'Botas de Seguridad Puntera Acero / Dieléctrica Suela Hidrocarburos (Tallas 39–44)', unit: 'Par', qty: 16, q1: 48, q2: 54, q3: 58, prio: 'Alta', sup: 'Por Adjudicar' },
    { cat: 'Herramienta', desc: 'Juego Manómetros Prueba Hidrostática + Bomba Manual Presurización 0–300 PSI', unit: 'Kit', qty: 1, q1: 380, q2: 415, q3: 0, prio: 'Normal', sup: 'Mercado Libre' },
    { cat: 'Repuestos', desc: 'Manguera Alta Presión 1/2" 6,000 PSI Tramo 15 m c/ Acoples Rápidos Inox', unit: 'Tramo', qty: 3, q1: 145, q2: 160, q3: 0, prio: 'Urgente', sup: 'Petroil Services C.A (filtros)' },
    { cat: 'SIHO', desc: 'Equipo Respiración Autónoma SCBA 4500 PSI Cilindro Fibra Carbono 45 min', unit: 'Eq', qty: 2, q1: 1450, q2: 1580, q3: 0, prio: 'Parada de Planta', sup: 'Por Adjudicar' },
  ];

  // Status distribution for items 16..134 (total 119 items):
  // Items 1..15 already have: 4 'Aprobado / OC', 10 'Cotizado', 1 'En Cotización' (15 in management, 0 delivered, 0 cancelled)
  // We need TOTAL across all 134 items:
  // - In management (Pendiente, En Análisis Técnico, En Cotización, Cotizado, Aprobado / OC, Entrega Parcial) = 130 -> 115 more needed!
  // - Responded/Delivered (Suministrado PDVSA, Recibido) = 3 -> 3 items!
  // - Cancelado = 1 -> 1 item!
  // Total 115 + 3 + 1 = 119!
  // Also response dates for 6 more items (#16..#21): 5 items * 21 days + 1 item * 25 days = 130 days (+ 220 + 12 = 362 / 20 = 18.10 exact!).

  const managementCycle: ProcuraProcessStatus[] = [
    'Pendiente',
    'En Análisis Técnico',
    'En Cotización',
    'Cotizado',
    'Aprobado / OC',
    'Entrega Parcial',
  ];

  for (let i = 0; i < 119; i += 1) {
    const itemNum = 16 + i;
    const reqMeta = reqCatalog[i % reqCatalog.length];
    const tpl = templates[i % templates.length];

    let status: ProcuraProcessStatus;
    if (i < 2) {
      status = 'Recibido';
    } else if (i === 2) {
      status = 'Suministrado PDVSA';
    } else if (i === 3) {
      status = 'Cancelado';
    } else {
      status = managementCycle[(i - 4) % managementCycle.length];
    }

    let respDate = '';
    if (i < 5) {
      respDate = addDaysYmd(reqMeta.date, 21);
    } else if (i === 5) {
      respDate = addDaysYmd(reqMeta.date, 25);
    }

    const q1 = status === 'Pendiente' || status === 'En Análisis Técnico' ? 0 : tpl.q1;
    const q2 = status === 'Pendiente' || status === 'En Análisis Técnico' ? 0 : tpl.q2;
    const q3 = status === 'Pendiente' || status === 'En Análisis Técnico' ? 0 : tpl.q3;

    const estTotal =
      q1 > 0
        ? computeMasterBestTotalUsd({
            quantity: tpl.qty,
            quote1Usd: q1,
            quote2Usd: q2,
            quote3Usd: q3,
          })
        : Math.round(tpl.q1 * tpl.qty * 100) / 100;

    items.push({
      id: `m-item-${String(itemNum).padStart(3, '0')}`,
      itemNumber: itemNum,
      requisitionNumber: reqMeta.req,
      department: reqMeta.dept,
      category: tpl.cat,
      description: `${tpl.desc} [Lote ${Math.floor(i / reqCatalog.length) + 1}]`,
      priority: tpl.prio,
      requestDateYmd: reqMeta.date,
      responseDateYmd: respDate,
      quantity: tpl.qty,
      unit: tpl.unit,
      quote1Usd: q1,
      quote2Usd: q2,
      quote3Usd: q3,
      totalEstimatedUsd: estTotal,
      status,
      selectedSupplier:
        status === 'Suministrado PDVSA'
          ? 'Suministro Directo PDVSA'
          : status === 'Cancelado'
            ? 'N/A (Cancelado)'
            : tpl.sup,
      observations:
        status === 'Suministrado PDVSA'
          ? 'Material suministrado en sitio por almacén PDVSA PD Guatire'
          : status === 'Recibido'
            ? 'Recibido conforme en Almacén Terrinca'
            : status === 'Cancelado'
              ? 'Reemplazado por especificación técnica actualizada'
              : `Seguimiento Contrato 4600141942 · Frente Tanques 23-01 a 23-08`,
    });
  }

  return items;
}

export function loadProcuraMasterItems(): ProcuraMasterItem[] {
  if (typeof window === 'undefined') return buildDefaultMasterItems();
  try {
    const raw = window.localStorage.getItem(MASTER_ITEMS_KEY);
    if (!raw) {
      const defaults = buildDefaultMasterItems();
      window.localStorage.setItem(MASTER_ITEMS_KEY, JSON.stringify(defaults));
      return defaults;
    }
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) && parsed.length > 0 ? parsed : buildDefaultMasterItems();
  } catch {
    return buildDefaultMasterItems();
  }
}

export function saveProcuraMasterItems(items: ProcuraMasterItem[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(MASTER_ITEMS_KEY, JSON.stringify(items));
  } catch {
    // ignore storage quota errors
  }
}

export function loadProcuraRequisitions(): ProcuraRequisitionDoc[] {
  if (typeof window === 'undefined') return buildDefaultRequisitions();
  try {
    const raw = window.localStorage.getItem(REQUISITIONS_KEY);
    if (!raw) {
      const defaults = buildDefaultRequisitions();
      window.localStorage.setItem(REQUISITIONS_KEY, JSON.stringify(defaults));
      return defaults;
    }
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) && parsed.length > 0 ? parsed : buildDefaultRequisitions();
  } catch {
    return buildDefaultRequisitions();
  }
}

export function saveProcuraRequisitions(reqs: ProcuraRequisitionDoc[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(REQUISITIONS_KEY, JSON.stringify(reqs));
  } catch {
    // ignore
  }
}

export function loadProcuraPurchaseOrders(): ProcuraPurchaseOrderDoc[] {
  const cachedBcv = loadCachedBcvRate();
  const hydrateOrder = (oc: ProcuraPurchaseOrderDoc): ProcuraPurchaseOrderDoc => {
    const autoSync = oc.autoSyncBcv !== false;
    const isEditableBcv = oc.status === 'Emitida' || oc.status === 'Aprobada';
    if (cachedBcv && autoSync && isEditableBcv) {
      return {
        ...oc,
        autoSyncBcv: true,
        bcvRateVes: cachedBcv.rateVes,
        bcvRateDateYmd: cachedBcv.effectiveDateYmd,
      };
    }
    return {
      ...oc,
      autoSyncBcv: oc.autoSyncBcv !== false,
    };
  };

  if (typeof window === 'undefined') return buildDefaultPurchaseOrders().map(hydrateOrder);
  try {
    const raw = window.localStorage.getItem(PURCHASE_ORDERS_KEY);
    if (!raw) {
      const defaults = buildDefaultPurchaseOrders().map(hydrateOrder);
      window.localStorage.setItem(PURCHASE_ORDERS_KEY, JSON.stringify(defaults));
      saveOcCorrelative(getMaxOcSequenceFromList(defaults));
      return defaults;
    }
    const parsed = JSON.parse(raw);
    const list: ProcuraPurchaseOrderDoc[] =
      Array.isArray(parsed) && parsed.length > 0
        ? (parsed as ProcuraPurchaseOrderDoc[]).map(hydrateOrder)
        : buildDefaultPurchaseOrders().map(hydrateOrder);
    const maxSeq = getMaxOcSequenceFromList(list);
    saveOcCorrelative(Math.max(loadSavedOcCorrelative(list), maxSeq));
    return list;
  } catch {
    return buildDefaultPurchaseOrders().map(hydrateOrder);
  }
}

export function saveProcuraPurchaseOrders(ocs: ProcuraPurchaseOrderDoc[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(PURCHASE_ORDERS_KEY, JSON.stringify(ocs));
    const maxSeq = getMaxOcSequenceFromList(ocs);
    saveOcCorrelative(Math.max(loadSavedOcCorrelative(ocs), maxSeq));
  } catch {
    // ignore
  }
}

export function loadProcuraSuppliers(): ProcuraSupplierRecord[] {
  if (typeof window === 'undefined') return buildDefaultSuppliers();
  try {
    const raw = window.localStorage.getItem(SUPPLIERS_KEY);
    if (!raw) {
      const defaults = buildDefaultSuppliers();
      window.localStorage.setItem(SUPPLIERS_KEY, JSON.stringify(defaults));
      return defaults;
    }
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) && parsed.length > 0 ? parsed : buildDefaultSuppliers();
  } catch {
    return buildDefaultSuppliers();
  }
}

export function saveProcuraSuppliers(sups: ProcuraSupplierRecord[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(SUPPLIERS_KEY, JSON.stringify(sups));
  } catch {
    // ignore
  }
}

export interface ProcuraMasterKpis {
  totalItems: number;
  uniqueRequisitions: number;
  inManagementCount: number;
  respondedOrDeliveredCount: number;
  avgResponseDays: number;
  totalEstimatedUsd: number;
}

const IN_MANAGEMENT_STATUSES = new Set<ProcuraProcessStatus>([
  'Pendiente',
  'En Análisis Técnico',
  'En Cotización',
  'Cotizado',
  'Aprobado / OC',
  'Entrega Parcial',
]);

const DELIVERED_STATUSES = new Set<ProcuraProcessStatus>([
  'Suministrado PDVSA',
  'Recibido',
]);

export function computeProcuraMasterKpis(items: ProcuraMasterItem[]): ProcuraMasterKpis {
  const uniqueReqs = new Set<string>();
  let inManagementCount = 0;
  let respondedOrDeliveredCount = 0;
  let respDaysSum = 0;
  let respDaysCount = 0;
  let totalEstimatedUsd = 0;

  items.forEach((it) => {
    if (it.requisitionNumber.trim()) uniqueReqs.add(it.requisitionNumber.trim());
    if (IN_MANAGEMENT_STATUSES.has(it.status)) inManagementCount += 1;
    if (DELIVERED_STATUSES.has(it.status)) respondedOrDeliveredCount += 1;
    const d = computeResponseDays(it.requestDateYmd, it.responseDateYmd);
    if (d !== null) {
      respDaysSum += d;
      respDaysCount += 1;
    }
    if (it.status !== 'Cancelado') {
      totalEstimatedUsd += Number(it.totalEstimatedUsd) || 0;
    }
  });

  return {
    totalItems: items.length,
    uniqueRequisitions: uniqueReqs.size,
    inManagementCount,
    respondedOrDeliveredCount,
    avgResponseDays: respDaysCount > 0 ? Number((respDaysSum / respDaysCount).toFixed(2)) : 0,
    totalEstimatedUsd: Math.round(totalEstimatedUsd * 100) / 100,
  };
}

export function formatNextRequisitionCode(reqs: ProcuraRequisitionDoc[]): string {
  let maxNum = 0;
  reqs.forEach((r) => {
    const m = r.code.match(/(\d+)$/);
    if (m) maxNum = Math.max(maxNum, Number(m[1]));
  });
  return `COT-2026-EXP-${String(maxNum + 1).padStart(5, '0')}`;
}

export function parseOcSequenceNumber(ocNumber: string): number {
  const m = String(ocNumber || '').match(/(\d+)$/);
  return m ? Math.max(0, Number(m[1]) || 0) : 0;
}

export function getMaxOcSequenceFromList(ocs: ProcuraPurchaseOrderDoc[]): number {
  let maxNum = 0;
  ocs.forEach((o) => {
    maxNum = Math.max(maxNum, parseOcSequenceNumber(o.ocNumber));
  });
  return maxNum;
}

export function loadSavedOcCorrelative(ocs: ProcuraPurchaseOrderDoc[] = []): number {
  const listMax = getMaxOcSequenceFromList(ocs);
  if (typeof window === 'undefined') return Math.max(1, listMax);
  try {
    const raw = window.localStorage.getItem(OC_CORRELATIVE_KEY);
    const parsed = raw ? Number(raw) : 0;
    const best = Math.max(1, Number.isFinite(parsed) ? Math.floor(parsed) : 0, listMax);
    return best;
  } catch {
    return Math.max(1, listMax);
  }
}

export function saveOcCorrelative(seq: number): number {
  const clean = Math.max(1, Math.floor(Number(seq) || 1));
  if (typeof window !== 'undefined') {
    try {
      const existingRaw = window.localStorage.getItem(OC_CORRELATIVE_KEY);
      const existingNum = existingRaw ? Math.floor(Number(existingRaw) || 0) : 0;
      const monotonic = Math.max(existingNum, clean);
      window.localStorage.setItem(OC_CORRELATIVE_KEY, String(monotonic));
      return monotonic;
    } catch {
      // ignore
    }
  }
  return clean;
}

export function formatOcCodeFromSequence(seq: number): string {
  const year = Number(getCaracasTodayYmd().slice(0, 4)) || 2026;
  return `OC-${year}-${String(Math.max(1, Math.floor(seq))).padStart(5, '0')}`;
}

export function formatNextPurchaseOrderCode(ocs: ProcuraPurchaseOrderDoc[]): string {
  const currentMax = Math.max(loadSavedOcCorrelative(ocs), getMaxOcSequenceFromList(ocs));
  return formatOcCodeFromSequence(currentMax + 1);
}

export function allocateNextPurchaseOrderCode(ocs: ProcuraPurchaseOrderDoc[]): {
  code: string;
  seq: number;
} {
  const currentMax = Math.max(loadSavedOcCorrelative(ocs), getMaxOcSequenceFromList(ocs));
  const nextSeq = currentMax + 1;
  const savedSeq = saveOcCorrelative(nextSeq);
  return {
    code: formatOcCodeFromSequence(savedSeq),
    seq: savedSeq,
  };
}

export async function syncServerOcCorrelative(
  action: 'sync' | 'allocate',
  clientSeq: number
): Promise<number> {
  try {
    const res = await fetch('/api/procura/oc-correlative', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action, seq: Math.max(1, Math.floor(clientSeq)) }),
    });
    if (res.ok) {
      const data = (await res.json()) as { ok?: boolean; lastSeq?: number };
      if (data.ok && typeof data.lastSeq === 'number' && Number.isFinite(data.lastSeq)) {
        return saveOcCorrelative(data.lastSeq);
      }
    }
  } catch {
    // Offline fallback stays in localStorage
  }
  return saveOcCorrelative(clientSeq);
}

export interface ProcuraBreakdownRow {
  label: string;
  count: number;
  pct: number;
  totalUsd: number;
}

export function computeMasterBreakdowns(
  items: ProcuraMasterItem[],
  catalogs?: Partial<ProcuraCatalogConfig>
): {
  byStatus: ProcuraBreakdownRow[];
  byDepartment: ProcuraBreakdownRow[];
  byPriority: ProcuraBreakdownRow[];
  byCategory: ProcuraBreakdownRow[];
} {
  const totalCount = items.length;
  const buildGroup = (labels: string[], picker: (it: ProcuraMasterItem) => string): ProcuraBreakdownRow[] => {
    const orderedLabels = Array.from(
      new Set([
        ...labels,
        ...items.map((it) => picker(it)).filter((v) => v && v.trim().length > 0),
      ])
    );
    return orderedLabels.map((label) => {
      const matched = items.filter((it) => picker(it) === label);
      const count = matched.length;
      const pct = totalCount > 0 ? Math.round((count / totalCount) * 1000) / 10 : 0;
      const totalUsd = matched.reduce((sum, it) => {
        if (it.status === 'Cancelado') return sum;
        return sum + (Number(it.totalEstimatedUsd) || 0);
      }, 0);
      return {
        label,
        count,
        pct,
        totalUsd: Math.round(totalUsd * 100) / 100,
      };
    });
  };

  return {
    byStatus: buildGroup(PROCURA_STATUSES, (it) => it.status),
    byDepartment: buildGroup(catalogs?.departments ?? PROCURA_DEPARTMENTS, (it) => it.department),
    byPriority: buildGroup(catalogs?.priorities ?? PROCURA_PRIORITIES, (it) => it.priority),
    byCategory: buildGroup(catalogs?.categories ?? PROCURA_CATEGORIES, (it) => it.category),
  };
}

export function recalculateMasterItem(item: ProcuraMasterItem): ProcuraMasterItem {
  return {
    ...item,
    totalEstimatedUsd:
      item.status === 'Cancelado'
        ? 0
        : computeMasterBestTotalUsd({
            quantity: item.quantity,
            quote1Usd: item.quote1Usd,
            quote2Usd: item.quote2Usd,
            quote3Usd: item.quote3Usd,
            totalEstimatedUsd: item.totalEstimatedUsd,
          }),
  };
}

export function buildProcuraBackupSnapshot(params: {
  masterItems: ProcuraMasterItem[];
  requisitions: ProcuraRequisitionDoc[];
  purchaseOrders: ProcuraPurchaseOrderDoc[];
  suppliers: ProcuraSupplierRecord[];
  catalogs: ProcuraCatalogConfig;
}): ProcuraBackupSnapshot {
  return {
    app: 'SGM_API653_PROCURA',
    version: 2,
    exportedAtIso: new Date().toISOString(),
    empresa: PROCURA_CORPORATE_META.empresa,
    rif: PROCURA_CORPORATE_META.rif,
    contrato: PROCURA_CORPORATE_META.contrato,
    masterItems: params.masterItems,
    requisitions: params.requisitions,
    purchaseOrders: params.purchaseOrders,
    suppliers: params.suppliers,
    catalogs: params.catalogs,
  };
}

export function parseProcuraBackupSnapshot(rawJson: string): {
  masterItems: ProcuraMasterItem[];
  requisitions: ProcuraRequisitionDoc[];
  purchaseOrders: ProcuraPurchaseOrderDoc[];
  suppliers: ProcuraSupplierRecord[];
  catalogs: ProcuraCatalogConfig;
} {
  const parsed = JSON.parse(rawJson) as Partial<ProcuraBackupSnapshot> | null;
  if (!parsed || typeof parsed !== 'object') {
    throw new Error('El archivo JSON de respaldo no es válido.');
  }
  const hasAny =
    Array.isArray(parsed.masterItems) ||
    Array.isArray(parsed.requisitions) ||
    Array.isArray(parsed.purchaseOrders) ||
    Array.isArray(parsed.suppliers);
  if (!hasAny) {
    throw new Error('El archivo JSON no contiene datos de Procura y Logística.');
  }

  const defaultsCatalog = buildDefaultCatalogs();
  const catalogs: ProcuraCatalogConfig = parsed.catalogs
    ? {
        departments:
          Array.isArray(parsed.catalogs.departments) && parsed.catalogs.departments.length > 0
            ? parsed.catalogs.departments.map(String)
            : defaultsCatalog.departments,
        categories:
          Array.isArray(parsed.catalogs.categories) && parsed.catalogs.categories.length > 0
            ? parsed.catalogs.categories.map(String)
            : defaultsCatalog.categories,
        priorities:
          Array.isArray(parsed.catalogs.priorities) && parsed.catalogs.priorities.length > 0
            ? parsed.catalogs.priorities.map(String)
            : defaultsCatalog.priorities,
        units:
          Array.isArray(parsed.catalogs.units) && parsed.catalogs.units.length > 0
            ? parsed.catalogs.units.map(String)
            : defaultsCatalog.units,
        defaultBcvRateVes:
          typeof parsed.catalogs.defaultBcvRateVes === 'number' &&
          parsed.catalogs.defaultBcvRateVes >= 0
            ? parsed.catalogs.defaultBcvRateVes
            : defaultsCatalog.defaultBcvRateVes,
        defaultPaymentTerms:
          typeof parsed.catalogs.defaultPaymentTerms === 'string' &&
          parsed.catalogs.defaultPaymentTerms.trim()
            ? parsed.catalogs.defaultPaymentTerms
            : defaultsCatalog.defaultPaymentTerms,
        defaultDeliveryDeadline:
          typeof parsed.catalogs.defaultDeliveryDeadline === 'string' &&
          parsed.catalogs.defaultDeliveryDeadline.trim()
            ? parsed.catalogs.defaultDeliveryDeadline
            : defaultsCatalog.defaultDeliveryDeadline,
      }
    : loadProcuraCatalogs();

  return {
    masterItems: Array.isArray(parsed.masterItems)
      ? parsed.masterItems.map(recalculateMasterItem)
      : loadProcuraMasterItems(),
    requisitions: Array.isArray(parsed.requisitions)
      ? parsed.requisitions
      : loadProcuraRequisitions(),
    purchaseOrders: Array.isArray(parsed.purchaseOrders)
      ? parsed.purchaseOrders
      : loadProcuraPurchaseOrders(),
    suppliers: Array.isArray(parsed.suppliers)
      ? parsed.suppliers
      : loadProcuraSuppliers(),
    catalogs,
  };
}

