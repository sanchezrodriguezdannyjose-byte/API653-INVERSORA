import ExcelJS from 'exceljs';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import {
  drawControlledDocHeader,
  formatControlledDateSlash,
  stampControlledDocPaginationAndFooter,
} from './controlledDocPdfHeader';
import {
  INSTITUTIONAL_META,
  PHASE_GROUPS,
  PhaseId,
  TankId,
  WorkOrder,
} from '../data/activitiesData';
import { FieldStateMap, getOrderStatus } from '../types/fieldState';
import {
  EvaluatedConsumableStatus,
  evaluateConsumablesInventory,
} from './consumablesInventory';
import {
  loadGeneralInventory,
  matchRequirementAgainstInventory,
} from './generalInventoryStorage';
import {
  TankApi653EvaluationsMap,
  summarizeTankApi653Status,
} from './api653SystemIntegration';
import {
  ArchiveFileRecord,
  generateUniqueArchiveId,
  loadLocalArchiveFiles,
  loadLocalArchiveFolders,
  recordArchiveMovement,
  saveLocalArchiveBlob,
  saveLocalArchiveFiles,
} from './archiveStorage';
import { addOfficialLogoToExcelWorksheet, drawOfficialLogoInPdf } from './officialLogoAsset';
import { emitLocalStoreChanged } from './cloudSyncBus';

export type ProcurementLifecycleStage =
  | 'solped'
  | 'cotizacion'
  | 'oc_emitida'
  | 'qa_trazabilidad'
  | 'almacen_preservacion'
  | 'liberada_obra';

export type ProcurementDisciplinePackageId =
  | 'siaho_aislamiento'
  | 'ndt_metrologia'
  | 'aceros_mtr'
  | 'soldadura_consumibles'
  | 'sellos_recubrimiento'
  | 'scada_pci_catodica';

export type ProcurementPriority = 'Crítica' | 'Alta' | 'Normal';

export interface ProcurementStageMeta {
  id: ProcurementLifecycleStage;
  stepNumber: number;
  label: string;
  shortLabel: string;
  isoClause: string;
  description: string;
}

export const PROCUREMENT_STAGES: ProcurementStageMeta[] = [
  {
    id: 'solped',
    stepNumber: 1,
    label: '1. Requisición Técnica (SOLPED)',
    shortLabel: 'SOLPED',
    isoClause: 'ISO 9001 Cl. 8.4.2',
    description: 'Especificación técnica vinculada a OT, tanque y norma rectora.',
  },
  {
    id: 'cotizacion',
    stepNumber: 2,
    label: '2. Evaluación Proveedor y Cotización',
    shortLabel: 'Cotización',
    isoClause: 'ISO 9001 Cl. 8.4.1',
    description: 'Homologación técnica de proveedor, plazo de entrega y cumplimiento.',
  },
  {
    id: 'oc_emitida',
    stepNumber: 3,
    label: '3. Orden de Compra Emitida (OC)',
    shortLabel: 'OC Emitida',
    isoClause: 'ISO 9001 Cl. 8.4.3',
    description: 'Orden formal emitida con cláusulas de certificación MTR/Calibración.',
  },
  {
    id: 'qa_trazabilidad',
    stepNumber: 4,
    label: '4. Inspección QA/QC y Trazabilidad',
    shortLabel: 'QA / MTR',
    isoClause: 'API 653 Sec. 7 / Cl. 8.6',
    description: 'Hold Point: validación MTR 3.1, calibración ISO 17025, lote y MSDS.',
  },
  {
    id: 'almacen_preservacion',
    stepNumber: 5,
    label: '5. Almacén y Preservación',
    shortLabel: 'Preservación',
    isoClause: 'ISO 9001 Cl. 8.5.4',
    description: 'Almacenamiento controlado (termos 120–150 °C, humedad, caducidad).',
  },
  {
    id: 'liberada_obra',
    stepNumber: 6,
    label: '6. Liberada a Frente de Obra (FME)',
    shortLabel: 'Liberada',
    isoClause: 'SGM / FME',
    description: 'Material o equipo liberado en sitio para ejecución segura de OT.',
  },
];

export interface ProcurementPackageDefinition {
  id: ProcurementDisciplinePackageId;
  title: string;
  shortTitle: string;
  norms: string;
  mandatoryDocs: string;
  preservationRule: string;
  holdPointNote: string;
}

export const PROCUREMENT_PACKAGES: ProcurementPackageDefinition[] = [
  {
    id: 'siaho_aislamiento',
    title: 'Paquete A · Aislamiento LOTO, Desgasificación y SIAHO',
    shortTitle: 'SIAHO / LOTO',
    norms: 'API Std 2015 / 2016 · OSHA 1910.146 · ANSI Z359.11 · NFPA 326',
    mandatoryDocs: 'Certificado calibración Multigas NIST, Certificación Ex/ATEX, Hojas MSDS, Certificado dieléctrico/arnés.',
    preservationRule: 'Almacenar equipos de respiración, detectores y arneses en área limpia, seca y libre de hidrocarburos.',
    holdPointNote: 'Ninguna apertura de manhole inicia sin bridas ciegas certificadas, LOTO y detector calibrado.',
  },
  {
    id: 'ndt_metrologia',
    title: 'Paquete B · Equipos NDT, Metrología y Ensayos de Integridad',
    shortTitle: 'NDT / Metrología',
    norms: 'API 653 Sec. 6 & Anexo B · ASME Sec. V · ASNT SNT-TC-1A · ISO 9001 Cl. 7.1.5',
    mandatoryDocs: 'Certificado de calibración vigente (< 12 meses) trazable ISO 17025, bloques patrón, líquidos libres de halógenos/azufre.',
    preservationRule: 'Resguardar transductores UT, cabezales MFL, yugos y estación total en estuches herméticos con sílica gel.',
    holdPointNote: 'Cualquier medición de espesor o Vacuum Box con instrumento sin calibración vigente se declara inválida.',
  },
  {
    id: 'aceros_mtr',
    title: 'Paquete C · Aceros Estructurales, Boquillas y Bridas (MTR 3.1)',
    shortTitle: 'Aceros MTR 3.1',
    norms: 'API 653 Sec. 5, 7 & 9 · API 650 Sec. 4 · ASTM A516 / A36 · ASME B16.5',
    mandatoryDocs: 'Certificado de Calidad de Molino (MTR EN 10204 3.1) con análisis químico, tracción e impacto Charpy.',
    preservationRule: 'Estibar planchas sobre durmientes separados del suelo húmedo con identificación de colada visible.',
    holdPointNote: 'Prohibido cortar o soldar chapa de fondo, anillo anular o cuerpo sin MTR 3.1 aprobado por QA/QC.',
  },
  {
    id: 'soldadura_consumibles',
    title: 'Paquete D · Consumibles de Soldadura, Abrasivos y Hornos',
    shortTitle: 'Soldadura AWS',
    norms: 'API 653 Sec. 11 · ASME Sec. IX · AWS A5.1 / D1.1 · ISO 9001 Cl. 8.5.4',
    mandatoryDocs: 'Certificado de lote AWS E6010/E7018 bajo hidrógeno, registros WPS/PQR, ficha técnica discos sin hierro.',
    preservationRule: 'Electrodos E7018 en latas selladas; al abrir, horneado a 260–315 °C y termos portátiles a 120–150 °C.',
    holdPointNote: 'Todo electrodo E7018 expuesto > 4 h fuera de termo portátil debe reacondicionarse o descartarse.',
  },
  {
    id: 'sellos_recubrimiento',
    title: 'Paquete E · Sellos Techo Flotante, Drenajes y Recubrimientos',
    shortTitle: 'Sellos / Pintura',
    norms: 'API 650 Anexo H · API RP 652 · API 2000 · SSPC-SP10 / PA 2 · NACE SP0188',
    mandatoryDocs: 'Certificado Viton/elastómero hidrocarburo, prueba cloruros abrasivo (< 25 ppm), hojas TDS/MSDS y lote/caducidad.',
    preservationRule: 'Pinturas epóxicas y poliuretanos entre 10–30 °C bajo techo ventilado (FIFO por fecha de vencimiento).',
    holdPointNote: 'Verificar perfil de anclaje Testex, DFT por capa SSPC-PA 2 y Holiday Test 100% sin poros.',
  },
  {
    id: 'scada_pci_catodica',
    title: 'Paquete F · Protección Catódica, Red Contra Incendio y SCADA',
    shortTitle: 'PC / SCI / SCADA',
    norms: 'API RP 651 · NFPA 11 / 15 / 25 / 70B / 780 · ISA-84 / IEC 61511 SIL-2',
    mandatoryDocs: 'Certificado SIL-2/UL/FM, pruebas FAT de transmisores radar/LAHH, curva de ánodos Mg/Zn y puesta a tierra.',
    preservationRule: 'Equipos electrónicos, PLCs y transmisores radar en empaque antiestático libre de humedad.',
    holdPointNote: 'Validar lazos de seguridad LAHH y cámaras de espuma NFPA 11 antes del Acta de Entrega Sec. 13.',
  },
];

export interface NormativeCheckItem {
  id: string;
  label: string;
  done: boolean;
}

export interface NormativeProcurementItem {
  id: string;
  code: string;
  packageId: ProcurementDisciplinePackageId;
  title: string;
  description: string;
  phaseId: PhaseId;
  tankTag: TankId | 'Todos';
  linkedOts: string;
  normaRefs: string;
  quantity: number;
  unit: string;
  estimatedCostUsd: number;
  priority: ProcurementPriority;
  stage: ProcurementLifecycleStage;
  supplierName: string;
  ocNumber: string;
  targetDateYmd: string;
  deliveryLocation: string;
  qaRequirements: string;
  preservationSpec: string;
  checklist: NormativeCheckItem[];
  notes: string;
  linkedConsumableId?: string;
  manualStockAvailable?: number;
  restockSyncedQty?: number;
  estimatedLeadTimeDays?: number;
  isCustom?: boolean;
  updatedAtIso: string;
}

const NORMATIVE_PROCUREMENT_KEY = 'sgm_api653_normative_procurement_v1';

function buildChecks(labels: string[]): NormativeCheckItem[] {
  return labels.map((label, idx) => ({
    id: `chk-${idx + 1}`,
    label,
    done: false,
  }));
}

export function buildDefaultNormativeProcurements(): NormativeProcurementItem[] {
  const nowIso = new Date().toISOString();
  const baseDate = INSTITUTIONAL_META.inicioCampana;

  return [
    {
      id: 'proc-norm-01',
      code: 'PRO-653-001',
      packageId: 'siaho_aislamiento',
      title: 'Bridas Ciegas (Raquetas ASME B16.48) y Kits de Bloqueo LOTO',
      description:
        'Juego completo de raquetas calibradas de acero al carbono para líneas de entrada/salida, drenaje y espuma + candados y tarjetas LOTO personales.',
      phaseId: 'FASE_I',
      tankTag: 'Todos',
      linkedOts: 'OT-23-01-P01, OT-23-02-P01 .. OT-23-08-P01',
      normaRefs: 'API Std 2015 · OSHA 1910.147 (LOTO) · ASME B16.48',
      quantity: 3,
      unit: 'Juegos',
      estimatedCostUsd: 4200,
      priority: 'Crítica',
      stage: 'solped',
      supplierName: 'Por adjudicar',
      ocNumber: '',
      targetDateYmd: baseDate,
      deliveryLocation: 'Almacén Central Planta / Patio Tanques',
      qaRequirements: 'Espesor certificado según rating ANSI 150#, estampa de presión y junta nueva.',
      preservationSpec: 'Proteger caras de sellado con grasa anticorrosiva y tapones.',
      checklist: buildChecks([
        'Especificación dimensional de diámetros NPS por boquilla verificada',
        'Certificado de espesor y rating ASME B16.48 validado',
        'Kit LOTO y tarjetas de aislamiento positivo aprobados por SIAHO',
      ]),
      notes: 'Indispensable previo a apertura de manholes en Fase I.',
      updatedAtIso: nowIso,
    },
    {
      id: 'proc-norm-02',
      code: 'PRO-653-002',
      packageId: 'siaho_aislamiento',
      title: 'Monitores Multigas 4 Gases (LEL/O₂/H₂S/CO), Gas Patrón y Extractores Ex',
      description:
        'Detectores portátiles con bomba de muestreo para espacios confinados, cilindros de gas patrón para bump-test diario y extractores Venturi neumáticos.',
      phaseId: 'FASE_I',
      tankTag: 'Todos',
      linkedOts: 'OT-23-01-P02, OT-23-01-P03, OT-23-02-P02',
      normaRefs: 'API Std 2015 / RP 2016 · OSHA 1910.146 · NFPA 326',
      quantity: 6,
      unit: 'Equipos',
      estimatedCostUsd: 6850,
      priority: 'Crítica',
      stage: 'solped',
      supplierName: 'Por adjudicar',
      ocNumber: '',
      targetDateYmd: baseDate,
      deliveryLocation: 'Caseta SIAHO Frente de Obra',
      qaRequirements: 'Certificado de calibración vigente trazable NIST + gas patrón vigente.',
      preservationSpec: 'Carga completa diaria y verificación bump-test antes de cada turno.',
      checklist: buildChecks([
        'Certificado de calibración < 6 meses y sensores O₂/LEL/H₂S/CO vigentes',
        'Cilindro gas patrón con fecha de vencimiento vigente',
        'Puesta a tierra antiestática de extractores Venturi verificada',
      ]),
      notes: 'Hold Point SIAHO obligatorio antes de permiso de entrada.',
      updatedAtIso: nowIso,
    },
    {
      id: 'proc-norm-03',
      code: 'PRO-653-003',
      packageId: 'siaho_aislamiento',
      title: 'Equipos de Limpieza HP (3,000–5,000 PSI), Bombas Ex y Tambores Borra',
      description:
        'Bombas neumáticas de diafragma certificadas Ex/ATEX, mangueras antiestáticas, hidrolavadoras y tambores homologados UN para manejo de borras.',
      phaseId: 'FASE_I',
      tankTag: 'Todos',
      linkedOts: 'OT-23-01-P04, OT-23-01-P05, OT-23-02-P04',
      normaRefs: 'API RP 2016 · Normativa Ambiental · ATEX / Ex',
      quantity: 3,
      unit: 'Frentes',
      estimatedCostUsd: 5400,
      priority: 'Alta',
      stage: 'solped',
      supplierName: 'Por adjudicar',
      ocNumber: '',
      targetDateYmd: baseDate,
      deliveryLocation: 'Área Dique / Zona Saneamiento',
      qaRequirements: 'Certificación Ex para bombas neumáticas y prueba de mangueras HP.',
      preservationSpec: 'Contención secundaria bajo bombas y drenaje limpio al final de jornada.',
      checklist: buildChecks([
        'Certificado Ex/ATEX de bombas de trasiego de borra',
        'Manómetros y válvulas de alivio de hidrolavadora calibrados',
        'Manifiesto de disposición ambiental de borras autorizado',
      ]),
      notes: 'Asegura saneamiento continuo de fondo y pared en los 8 tanques de Planta Guatire.',
      updatedAtIso: nowIso,
    },
    {
      id: 'proc-norm-04',
      code: 'PRO-653-004',
      packageId: 'siaho_aislamiento',
      title: 'Dotación EPP Especializado (Arneses ANSI Z359.11, SCBA, Caretas 6G)',
      description:
        'Arneses de 4 argollas con doble eslinga y absorbedor de impacto, equipos de respiración autónoma SCBA/línea de aire, trajes Tyvek y caretas de soldador.',
      phaseId: 'FASE_I',
      tankTag: 'Todos',
      linkedOts: 'P02–P24 · Control SIAHO EPP',
      normaRefs: 'ANSI/ASSP Z359.11 · NIOSH / NFPA 1981 · OSHA 1910.132',
      quantity: 30,
      unit: 'Kits EPP',
      estimatedCostUsd: 7900,
      priority: 'Crítica',
      stage: 'solped',
      supplierName: 'Por adjudicar',
      ocNumber: '',
      targetDateYmd: baseDate,
      deliveryLocation: 'Almacén SIAHO / Cuadrillas',
      qaRequirements: 'Etiquetas de inspección anual intactas y pruebas hidrostáticas de cilindros SCBA.',
      preservationSpec: 'Almacenar arneses colgados en gabinete ventilado sin exposición UV ni solventes.',
      checklist: buildChecks([
        'Certificación ANSI Z359.11 de arneses y líneas de vida',
        'Prueba hidrostática vigente de botellas SCBA y reguladores',
        'Registro de entrega nominal firmado en módulo SIAHO',
      ]),
      notes: 'Cobertura para personal de los 8 tanques de Planta Guatire en ciclos escalonados.',
      updatedAtIso: nowIso,
    },
    {
      id: 'proc-norm-05',
      code: 'PRO-653-005',
      packageId: 'ndt_metrologia',
      title: 'Servicio / Equipos Barrido Magnético MFL y Medidores UT Calibrados',
      description:
        'Escáner MFL para mapeo 100% de láminas de fondo + medidores ultrasónicos A-Scan/B-Scan, acoplante ultrasónico libre de halógenos y bloques patrón.',
      phaseId: 'FASE_II',
      tankTag: 'Todos',
      linkedOts: 'OT-23-01-P07, OT-23-01-P09, OT-23-02-P07',
      normaRefs: 'API 653 Sec. 4.4 & 6 · ASME Sec. V Art. 5 · ASNT SNT-TC-1A',
      quantity: 2,
      unit: 'Paquetes NDT',
      estimatedCostUsd: 11500,
      priority: 'Crítica',
      stage: 'solped',
      supplierName: 'Por adjudicar',
      ocNumber: '',
      targetDateYmd: baseDate,
      deliveryLocation: 'Frente Inspección QA/QC',
      qaRequirements: 'Certificados calibración ISO 17025, bloques escalonados ASTM A36 y calificación Nivel II/III.',
      preservationSpec: 'Estuches rígidos climatizados, limpieza de imanes MFL tras cada tanque.',
      checklist: buildChecks([
        'Certificado de calibración vigente (< 12 meses) de equipos MFL y UT',
        'Bloques patrón de espesores certificados disponibles en obra',
        'Certificados vigentes ASNT SNT-TC-1A Nivel II/III del personal NDT',
      ]),
      notes: 'Ruta crítica Fase II; define cálculos de t_min y MRT en Calculadora API 653.',
      updatedAtIso: nowIso,
    },
    {
      id: 'proc-norm-06',
      code: 'PRO-653-006',
      packageId: 'ndt_metrologia',
      title: 'Kits Ensayos NDT (MT/PT, Caja de Vacío Sec. 8.6 y Estación Total Anexo B)',
      description:
        'Yugo electromagnético AC/DC con partículas húmedas fluorescentes/visibles, líquidos penetrantes ASTM E165, caja de vacío 5 PSI + solución jabonosa y estación total.',
      phaseId: 'FASE_II',
      tankTag: 'Todos',
      linkedOts: 'OT-23-01-P08, OT-23-01-P10, OT-23-01-P21',
      normaRefs: 'API 653 Anexo B & Sec. 8.6 · ASME Sec. V Art. 6, 7 & 10',
      quantity: 3,
      unit: 'Kits',
      estimatedCostUsd: 4950,
      priority: 'Alta',
      stage: 'solped',
      supplierName: 'Por adjudicar',
      ocNumber: '',
      targetDateYmd: baseDate,
      deliveryLocation: 'Almacén QA/QC',
      qaRequirements: 'Certificado bajo contenido de azufre/halógenos en PT, prueba pesa patrón yugo 4.5 kg AC.',
      preservationSpec: 'Aerosoles PT/MT en gabinete fresco; verificación de sello de goma en caja de vacío.',
      checklist: buildChecks([
        'Certificado lote libre de halógenos/azufre en tintas penetrantes',
        'Prueba de levantamiento de pesa patrón en yugo magnético verificada',
        'Certificado de calibración de estación total y vacuómetro (0–15 PSI)',
      ]),
      notes: 'Requerido tanto en diagnóstico Fase II como en pruebas finales Fase V/VI.',
      linkedConsumableId: 'CONS-TINTES',
      updatedAtIso: nowIso,
    },
    {
      id: 'proc-norm-07',
      code: 'PRO-653-007',
      packageId: 'aceros_mtr',
      title: 'Láminas de Acero Estructural ASTM A516 Gr. 70 / A36 con MTR 3.1',
      description:
        'Planchas de acero al carbono para reemplazo de chapa anular, fondo nominal (1/4" y 5/16") e insertos/parches en virola inferior.',
      phaseId: 'FASE_III',
      tankTag: 'Todos',
      linkedOts: 'OT-23-01-P11, OT-23-01-P12, OT-23-01-P13',
      normaRefs: 'API 653 Sec. 5, 7 & 9 · API 650 Sec. 4 · EN 10204 3.1',
      quantity: 18,
      unit: 'Láminas',
      estimatedCostUsd: 24500,
      priority: 'Crítica',
      stage: 'solped',
      supplierName: 'Por adjudicar',
      ocNumber: '',
      targetDateYmd: baseDate,
      deliveryLocation: 'Patio de Prefabricación',
      qaRequirements: 'MTR 3.1 original coincidente con número de colada troquelado en cada lámina.',
      preservationSpec: 'Estibar con pendiente de drenaje sobre listones de madera y marcar colada en esquina.',
      checklist: buildChecks([
        'MTR 3.1 original revisado (composición química, fluencia, tracción)',
        'Verificación de energía Charpy / exención Fractura Frágil Sec. 5',
        'Trazabilidad física de número de colada troquelado en plancha confirmada',
      ]),
      notes: 'Material de mayor impacto presupuestario; ajustar cantidad tras mapeo MFL.',
      updatedAtIso: nowIso,
    },
    {
      id: 'proc-norm-08',
      code: 'PRO-653-008',
      packageId: 'aceros_mtr',
      title: 'Boquillas, Bridas Cuello Soldable ASME B16.5 y Placas Refuerzo Tell-Tale',
      description:
        'Boquillas NPS 2"–24", bridas WN RF ASTM A105, espárragos ASTM A193 B7 / tuercas 2H, empacaduras espirometálicas y placas refuerzo con niple 1/4" NPT.',
      phaseId: 'FASE_III',
      tankTag: 'Todos',
      linkedOts: 'OT-23-01-P14, OT-23-02-P14 .. OT-23-08-P14',
      normaRefs: 'API 653 Sec. 9.9 · API 650 Sec. 5.7 · ASME B16.5 / B16.20',
      quantity: 12,
      unit: 'Conjuntos',
      estimatedCostUsd: 8600,
      priority: 'Alta',
      stage: 'solped',
      supplierName: 'Por adjudicar',
      ocNumber: '',
      targetDateYmd: baseDate,
      deliveryLocation: 'Almacén Mecánico',
      qaRequirements: 'MTR 3.1 para bridas A105 y tubería A106 Gr. B + prueba neumática tell-tale 15 PSI.',
      preservationSpec: 'Protectores plásticos en caras RF de bridas y roscas lubricadas.',
      checklist: buildChecks([
        'MTR 3.1 de bridas ASTM A105 y cuellos ASTM A106 Gr. B validado',
        'Roscado 1/4" NPT de agujero testigo (tell-tale) y manómetro 15 PSI disponibles',
        'Empacaduras espirometálicas nuevas certificadas sin daños mecánicos',
      ]),
      notes: 'Cubre alteraciones y reemplazo de boquillas corroídas.',
      updatedAtIso: nowIso,
    },
    {
      id: 'proc-norm-09',
      code: 'PRO-653-009',
      packageId: 'soldadura_consumibles',
      title: 'Electrodos AWS E7018 / E6010 + Hornos Secadores y Termos Portátiles',
      description:
        'Electrodos de bajo hidrógeno E7018 (3/32" y 1/8"), raíz E6010 (1/8"), horno estacionario de mantenimiento (260–315 °C) y 6 termos portátiles (120–150 °C).',
      phaseId: 'FASE_III',
      tankTag: 'Todos',
      linkedOts: 'OT-23-01-P11, OT-23-01-P12, OT-23-01-P13, OT-23-01-P14',
      normaRefs: 'API 653 Sec. 11 · ASME Sec. IX · AWS A5.1 / D1.1',
      quantity: 1100,
      unit: 'kg + Hornos',
      estimatedCostUsd: 5200,
      priority: 'Crítica',
      stage: 'solped',
      supplierName: 'Por adjudicar',
      ocNumber: '',
      targetDateYmd: baseDate,
      deliveryLocation: 'Pañol de Soldadura (Climatizado)',
      qaRequirements: 'Certificado de lote por colada AWS A5.1 + termómetro calibrado en horno y termos.',
      preservationSpec: 'Termos eléctricos energizados 120–150 °C en sitio; latas selladas herméticamente.',
      checklist: buildChecks([
        'Certificado de composición y lote de electrodos AWS E6010 / E7018',
        'Hornos estacionarios (260–315 °C) y termos portátiles (120–150 °C) operativos',
        'Sincronizado con WPS/PQR aprobados y control de consumo en Bitácora',
      ]),
      notes: 'Vinculado directamente al inventario de Consumibles Críticos (CONS-E7018 / CONS-E6010).',
      linkedConsumableId: 'CONS-E7018',
      updatedAtIso: nowIso,
    },
    {
      id: 'proc-norm-10',
      code: 'PRO-653-010',
      packageId: 'soldadura_consumibles',
      title: 'Discos de Corte/Desbaste, Gratas y Abrasivo Granalla (SSPC-SP10)',
      description:
        'Discos abrasivos de desbaste 7" y corte 4.5" libres de hierro/azufre, gratas copa trenzadas y abrasivo granalla angular certificado para preparación metal casi blanco.',
      phaseId: 'FASE_V',
      tankTag: 'Todos',
      linkedOts: 'OT-23-01-P19, P11–P14',
      normaRefs: 'SSPC-SP10 / NACE No. 2 · ISO 8501-1 Sa 2.5 · ASTM D4940',
      quantity: 22,
      unit: 'Toneladas / Cajas',
      estimatedCostUsd: 6400,
      priority: 'Alta',
      stage: 'solped',
      supplierName: 'Por adjudicar',
      ocNumber: '',
      targetDateYmd: baseDate,
      deliveryLocation: 'Almacén Seco / Zona Sandblasting',
      qaRequirements: 'Ensayo de conductividad/cloruros (< 25 ppm) y ausencia de aceite en abrasivo.',
      preservationSpec: 'Tarimas elevadas cubiertas con lona impermeable para evitar humedad en granalla.',
      checklist: buildChecks([
        'Certificado de abrasivo libre de cloruros, sales solubles y aceite',
        'Fecha de vencimiento y RPM máximas verificadas en discos abrasivos',
        'Stock de seguridad alineado con Consumibles Críticos (CONS-DI-*)',
      ]),
      notes: 'Crítico para alcanzar perfil de anclaje 2.0–3.0 mils antes de recubrimiento.',
      linkedConsumableId: 'CONS-DISCO-DESB',
      updatedAtIso: nowIso,
    },
    {
      id: 'proc-norm-11',
      code: 'PRO-653-011',
      packageId: 'sellos_recubrimiento',
      title: 'Sistema Recubrimiento Epóxico Fenólico (API 652) + Poliuretano + QA/QC',
      description:
        'Primario rico en zinc, epóxico fenólico alto espesor para fondo/zona inmersión y poliuretano alifático UV exterior + cinta Testex, medidor DFT y Holiday Detector.',
      phaseId: 'FASE_V',
      tankTag: 'Todos',
      linkedOts: 'OT-23-01-P19, OT-23-01-P20, OT-23-02-P19',
      normaRefs: 'API RP 652 · SSPC-PA 2 · NACE SP0188 · ASTM D4417',
      quantity: 380,
      unit: 'Galones',
      estimatedCostUsd: 16800,
      priority: 'Crítica',
      stage: 'solped',
      supplierName: 'Por adjudicar',
      ocNumber: '',
      targetDateYmd: baseDate,
      deliveryLocation: 'Bodega Pinturas (10–30 °C)',
      qaRequirements: 'TDS, MSDS, certificados de lote A+B, calibración DFT y Holiday Detector NACE SP0188.',
      preservationSpec: 'Mantener kits A/B bajo sombra a 10–30 °C; respetar vida útil de mezcla (pot-life).',
      checklist: buildChecks([
        'Hojas Técnicas (TDS), MSDS y certificados de lote/caducidad verificados',
        'Termohigrómetro, cinta Testex y medidor DFT calibrados para SSPC-PA 2',
        'Holiday Detector alto voltaje calibrado según espesor seco API 652',
      ]),
      notes: 'Vinculado a consumibles CONS-EPOX y CONS-THINNER en bitácora.',
      linkedConsumableId: 'CONS-EPOX',
      updatedAtIso: nowIso,
    },
    {
      id: 'proc-norm-12',
      code: 'PRO-653-012',
      packageId: 'sellos_recubrimiento',
      title: 'Sellos Primarios/Secundarios Techo Flotante (API 650 Anexo H)',
      description:
        'Sello primario tipo zapata metálica pantógrafo / espuma resiliente y sello secundario tipo limpiador en elastómero Viton resistente a aromáticos y vapores.',
      phaseId: 'FASE_IV',
      tankTag: 'Todos',
      linkedOts: 'OT-23-03-P15 .. OT-23-07-P15 (Techos Flotantes)',
      normaRefs: 'API 650 Anexo H · API 653 Sec. 4.2 · Control Emisiones',
      quantity: 5,
      unit: 'Sistemas Anillo',
      estimatedCostUsd: 21000,
      priority: 'Crítica',
      stage: 'solped',
      supplierName: 'Por adjudicar',
      ocNumber: '',
      targetDateYmd: baseDate,
      deliveryLocation: 'Almacén Sistemas Críticos',
      qaRequirements: 'Certificado de compatibilidad química Viton, herrajes SS 304/316 y shunts puesta a tierra.',
      preservationSpec: 'Almacenar elastómeros sin dobleces forzados, alejados de luz solar y ozono.',
      checklist: buildChecks([
        'Levantamiento de circunferencia exacta y gap anular verificado',
        'Certificado de material Viton / SS 316 en tornillería y shunts API 545',
        'Control de paso de galga (clearance) aprobado tras montaje',
      ]),
      notes: 'Artículo de largo plazo (long-lead item); requisitar desde Fase I.',
      updatedAtIso: nowIso,
    },
    {
      id: 'proc-norm-13',
      code: 'PRO-653-013',
      packageId: 'sellos_recubrimiento',
      title: 'Sistema Drenaje Articulado Techo, Juntas Chiksan y Válvulas P-V',
      description:
        'Tubería rígida articulada o manguera blindada Coflexip para drenaje de aguas pluviales de techo flotante, juntas giratorias Chiksan, válvulas P-V y arrestallamas.',
      phaseId: 'FASE_IV',
      tankTag: 'Todos',
      linkedOts: 'OT-23-03-P16 .. OT-23-07-P16 (Drenajes Techo Flotante)',
      normaRefs: 'API 650 Anexo H.4.4 · API Std 2000 · Prueba Hidrostática',
      quantity: 5,
      unit: 'Conjuntos',
      estimatedCostUsd: 13200,
      priority: 'Alta',
      stage: 'solped',
      supplierName: 'Por adjudicar',
      ocNumber: '',
      targetDateYmd: baseDate,
      deliveryLocation: 'Almacén Mecánico',
      qaRequirements: 'Certificado de prueba hidrostática en fábrica de juntas giratorias y calibración P-V.',
      preservationSpec: 'Tapar extremos bridados y proteger sellos de juntas giratorias.',
      checklist: buildChecks([
        'Prueba hidrostática previa de juntas giratorias / manguera Coflexip',
        'Curva de tarado de válvulas presión-vacío conforme API 2000',
        'Verificación libre interferencia de carrera completa de techo flotante',
      ]),
      notes: 'Evita colapso o hundimiento del techo flotante durante lluvias.',
      updatedAtIso: nowIso,
    },
    {
      id: 'proc-norm-14',
      code: 'PRO-653-014',
      packageId: 'scada_pci_catodica',
      title: 'Sistema Protección Catódica (Ánodos, Electrodos Cu/CuSO₄ y Rectificador)',
      description:
        'Ánodos galvánicos o lecho de ánodos de corriente impresa, relleno coque calcinado, cables HMWPE, cajas de derivación y celdas permanentes de referencia.',
      phaseId: 'RUTINAS',
      tankTag: 'Todos',
      linkedOts: 'CBM-PC · OT Protección Catódica',
      normaRefs: 'API RP 651 · NACE SP0169 · API 653 Sec. 4.4',
      quantity: 3,
      unit: 'Sistemas PC',
      estimatedCostUsd: 9400,
      priority: 'Alta',
      stage: 'solped',
      supplierName: 'Por adjudicar',
      ocNumber: '',
      targetDateYmd: baseDate,
      deliveryLocation: 'Almacén Eléctrico',
      qaRequirements: 'Certificado de composición de ánodos, calibre aislamiento HMWPE y celda calibrada.',
      preservationSpec: 'Celdas de referencia en posición vertical hidratadas; cables en carrete sellado.',
      checklist: buildChecks([
        'Certificado de eficiencia electroquímica de ánodos',
        'Aislamiento HMWPE y empalmes encapsulados resina epóxica verificados',
        'Lectura potencial ON/OFF ≥ -850 mV CSE validada en puesta en marcha',
      ]),
      notes: 'Integrado con criterio de corrosión externa de fondo en Calculadora API 653.',
      updatedAtIso: nowIso,
    },
    {
      id: 'proc-norm-15',
      code: 'PRO-653-015',
      packageId: 'scada_pci_catodica',
      title: 'Cámaras de Espuma, Boquillas Diluvio y Discos de Ruptura SCI (NFPA 11/15)',
      description:
        'Cámaras generadoras de espuma con sello de vidrio/ruptura para aro superior, anillos de enfriamiento por diluvio y válvulas del sistema contra incendio.',
      phaseId: 'FASE_IV',
      tankTag: 'Todos',
      linkedOts: 'OT-23-01-P17 .. OT-23-08-P17',
      normaRefs: 'NFPA 11 · NFPA 15 · NFPA 25 · UL/FM Listed',
      quantity: 8,
      unit: 'Sistemas SCI',
      estimatedCostUsd: 14700,
      priority: 'Crítica',
      stage: 'solped',
      supplierName: 'Por adjudicar',
      ocNumber: '',
      targetDateYmd: baseDate,
      deliveryLocation: 'Almacén Sistemas Críticos',
      qaRequirements: 'Listado UL/FM obligatorio, certificado de presión de estallido de discos de ruptura.',
      preservationSpec: 'Discos de ruptura en caja rígida original; prohibido golpear o rayar membranas.',
      checklist: buildChecks([
        'Certificación UL/FM en cámaras de espuma y boquillas de diluvio',
        'Certificado de tarado de discos de ruptura y sellos de vapor',
        'Prueba funcional hidráulica de anillo de diluvio programada (P21)',
      ]),
      notes: 'Artículo crítico SIAHO para autorización de llenado final.',
      updatedAtIso: nowIso,
    },
    {
      id: 'proc-norm-16',
      code: 'PRO-653-016',
      packageId: 'scada_pci_catodica',
      title: 'Instrumentación SCADA/PLC (Radar SIL-2, LAHH, Pararrayos y Tierra)',
      description:
        'Transmisores de nivel radar sin contacto, interruptores independientes de nivel alto-alto (LAHH), módulos I/O PLC, shunts de techo y mallas puesta a tierra.',
      phaseId: 'FASE_IV',
      tankTag: 'Todos',
      linkedOts: 'OT-23-01-P18 .. OT-23-08-P23 · Módulo SCADA',
      normaRefs: 'API 2350 · IEC 61511 SIL-2 · NFPA 70 / 780 · API 545',
      quantity: 8,
      unit: 'Lazos',
      estimatedCostUsd: 18300,
      priority: 'Crítica',
      stage: 'solped',
      supplierName: 'Por adjudicar',
      ocNumber: '',
      targetDateYmd: baseDate,
      deliveryLocation: 'Almacén Instrumentación / Cuarto Control',
      qaRequirements: 'Certificado SIL-2 (LAHH/Radar), clasificación Zona 0/1 Ex ia/Ex d, protocolo FAT/SAT.',
      preservationSpec: 'Cajas antiestáticas con desecante en cuarto con aire acondicionado.',
      checklist: buildChecks([
        'Certificado SIL-2 y clasificación Ex ia/Ex d para área clasificada',
        'Calibración de rango 4–20 mA / HART verificada en banco',
        'Medición de resistencia puesta a tierra (< 5 Ohm) y shunts NFPA 780',
      ]),
      notes: 'Enlazado directamente con el Módulo SCADA/PLC del sistema.',
      updatedAtIso: nowIso,
    },
    {
      id: 'proc-norm-17',
      code: 'PRO-653-017',
      packageId: 'ndt_metrologia',
      title: 'Andamios Certificados, Iluminación Antiexplosiva 24V y Deshumidificadores',
      description:
        'Andamios tubulares certificados con rodapiés, reflectores Ex 24V para interior de tanque y deshumidificadores industriales para control de punto de rocío.',
      phaseId: 'FASE_V',
      tankTag: 'Todos',
      linkedOts: 'OT-23-01-P06, OT-23-01-P19, OT-23-01-P20',
      normaRefs: 'OSHA 1926 Subpart L · NFPA 70 Art. 500 · SSPC-PA 2',
      quantity: 3,
      unit: 'Paquetes Obra',
      estimatedCostUsd: 8100,
      priority: 'Alta',
      stage: 'solped',
      supplierName: 'Por adjudicar',
      ocNumber: '',
      targetDateYmd: baseDate,
      deliveryLocation: 'Patio Tanques',
      qaRequirements: 'Etiquetas de inspección de andamios (tarjeta verde), certificación Ex 24V en luminarias.',
      preservationSpec: 'Tableros portátiles con protección GFCI y cobertura contra lluvia.',
      checklist: buildChecks([
        'Inspección de tuberías, abrazaderas y tablones antideslizantes',
        'Prueba eléctrica de transformadores 24V y reflectores Ex',
        'Capacidad de deshumidificador para mantener HR < 85% y ΔT ≥ 3 °C',
      ]),
      notes: 'Habilita trabajo seguro en altura y calidad de pintura en clima húmedo.',
      updatedAtIso: nowIso,
    },
    {
      id: 'proc-norm-18',
      code: 'PRO-653-018',
      packageId: 'aceros_mtr',
      title: 'Kit Prueba Hidrostática, FME (Exclusión Extraños) y Placa Sec. 13.1',
      description:
        'Caudalímetros, manógrafos calibrados, mangueras llenado/drenaje, cubiertas FME de manholes y placas metálicas troqueladas de certificación API 653 Sec. 13.1.',
      phaseId: 'FASE_VI',
      tankTag: 'Todos',
      linkedOts: 'OT-23-01-P21, OT-23-01-P22, OT-23-01-P24',
      normaRefs: 'API 653 Sec. 12.3 & Sec. 13.1 · Control FME',
      quantity: 8,
      unit: 'Kits Cierre',
      estimatedCostUsd: 3650,
      priority: 'Normal',
      stage: 'solped',
      supplierName: 'Por adjudicar',
      ocNumber: '',
      targetDateYmd: baseDate,
      deliveryLocation: 'Almacén QA/QC',
      qaRequirements: 'Calibración vigente de registradores de presión/nivel y placa inoxidable grabada Sec. 13.1.',
      preservationSpec: 'Proteger carátulas de manógrafos y resguardar placas troqueladas hasta cierre.',
      checklist: buildChecks([
        'Certificado de calibración de manómetros y registrador hidrostático',
        'Bitácora de conteo FME (herramientas y trapos) lista para cierre',
        'Datos de Placa Sec. 13.1 validados por Inspector Autorizado API 653',
      ]),
      notes: 'Cierra el ciclo de procura hasta el Dossier Final As-Built.',
      updatedAtIso: nowIso,
    },
  ];
}

export function loadNormativeProcurementItems(): NormativeProcurementItem[] {
  if (typeof window === 'undefined') return buildDefaultNormativeProcurements();
  try {
    const raw = window.localStorage.getItem(NORMATIVE_PROCUREMENT_KEY);
    if (raw === null) {
      const defaults = buildDefaultNormativeProcurements();
      window.localStorage.setItem(NORMATIVE_PROCUREMENT_KEY, JSON.stringify(defaults));
      return defaults;
    }
    const parsed = JSON.parse(raw) as unknown;
    if (Array.isArray(parsed)) {
      return parsed as NormativeProcurementItem[];
    }
    const defaults = buildDefaultNormativeProcurements();
    window.localStorage.setItem(NORMATIVE_PROCUREMENT_KEY, JSON.stringify(defaults));
    return defaults;
  } catch {
    return buildDefaultNormativeProcurements();
  }
}

export function saveNormativeProcurementItems(items: NormativeProcurementItem[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(NORMATIVE_PROCUREMENT_KEY, JSON.stringify(items));
    emitLocalStoreChanged('normative_procurement');
  } catch {
    // Ignore storage quota errors
  }
}

export function resetNormativeProcurementToZero(): NormativeProcurementItem[] {
  saveNormativeProcurementItems([]);
  return [];
}

export function restoreDefaultNormativeProcurements(): NormativeProcurementItem[] {
  const defaults = buildDefaultNormativeProcurements();
  saveNormativeProcurementItems(defaults);
  return defaults;
}

export interface SystemDetectedProcurementAlert {
  id: string;
  severity: 'critica' | 'alta' | 'info';
  sourceModule: string;
  title: string;
  detail: string;
  normaRef: string;
  suggestedPackageId: ProcurementDisciplinePackageId;
  suggestedTank: TankId | 'Todos';
  suggestedPhaseId: PhaseId;
  suggestedLinkedOts: string;
  suggestedConsumableId?: string;
  suggestedQuantity: number;
  suggestedUnit: string;
  suggestedCostUsd: number;
}

export interface NormativeItemSystemContext {
  linkedConsumable: EvaluatedConsumableStatus | null;
  availableStock: number;
  stockSourceLabel: string;
  netRequiredQty: number;
  hasStockDeficit: boolean;
  reorderPoint: number | null;
  daysOfCover: number | null;
  matchedOtsCount: number;
  activeOtsCount: number;
  completedOtsCount: number;
  phaseHhPct: number;
  api653WorstStatus: 'CUMPLE' | 'ADVERTENCIA' | 'NO CUMPLE' | 'PENDIENTE';
}

export function resolveNormativeItemSystemContext(params: {
  item: NormativeProcurementItem;
  workOrders: WorkOrder[];
  fieldStateMap: FieldStateMap;
  consumablesEval: ReturnType<typeof evaluateConsumablesInventory>;
  tankApi653Evaluations: TankApi653EvaluationsMap;
}): NormativeItemSystemContext {
  const { item, workOrders, fieldStateMap, consumablesEval, tankApi653Evaluations } = params;

  const linkedConsumable = item.linkedConsumableId
    ? consumablesEval.items.find((c) => c.def.id === item.linkedConsumableId) ?? null
    : null;

  const generalItems = loadGeneralInventory();
  const invMatch = !linkedConsumable
    ? matchRequirementAgainstInventory({
        description: `${item.title} ${item.description}`,
        partNumber: item.code,
        requiredQty: item.quantity,
        generalItems,
        criticalConsumables: consumablesEval.items,
      })
    : null;

  const availableStock = linkedConsumable
    ? linkedConsumable.currentStock
    : invMatch && invMatch.matchedSource
      ? Math.max(invMatch.availableStock, Number(item.manualStockAvailable) || 0)
      : Math.max(0, Number(item.manualStockAvailable) || 0);

  const stockSourceLabel = linkedConsumable
    ? `Inventario Vivo (${linkedConsumable.def.code})`
    : invMatch && invMatch.matchedSource
      ? `Inv. General (${invMatch.matchedItemCode})`
      : 'Existencia en Obra';

  const netRequiredQty = Math.max(0, Math.round((item.quantity - availableStock) * 10) / 10);
  const hasStockDeficit =
    netRequiredQty > 0 || Boolean(linkedConsumable?.isBelowReorderPoint);

  // Match OTs either explicitly named in item.linkedOts or matching phaseId + tankTag
  const explicitOtCodes = new Set(
    (item.linkedOts.match(/OT-\d{4}-P\d{2}/gi) ?? []).map((s) => s.toUpperCase())
  );
  const matchedOrders = workOrders.filter((wo) => {
    if (explicitOtCodes.size > 0 && explicitOtCodes.has(wo.otCode.toUpperCase())) return true;
    const tankMatch = item.tankTag === 'Todos' || wo.tank === item.tankTag;
    return tankMatch && wo.phaseId === item.phaseId;
  });

  let activeOtsCount = 0;
  let completedOtsCount = 0;
  let totalHh = 0;
  let doneHh = 0;

  matchedOrders.forEach((wo) => {
    const st = getOrderStatus(fieldStateMap[wo.otCode]);
    if (st === 'En Ejecución') activeOtsCount += 1;
    if (st === 'Completada') completedOtsCount += 1;
    totalHh += wo.hh;
    const rec = fieldStateMap[wo.otCode];
    if (st === 'Completada') {
      doneHh += wo.hh;
    } else if (rec && rec.checkedSteps) {
      const stepsCount = Object.values(rec.checkedSteps).filter(Boolean).length;
      if (stepsCount > 0) doneHh += Math.min(wo.hh, wo.hh * (stepsCount / 5));
    }
  });

  const tanksToCheck: TankId[] =
    item.tankTag === 'Todos' ? [...INSTITUTIONAL_META.tanques] : [item.tankTag];
  let api653WorstStatus: NormativeItemSystemContext['api653WorstStatus'] = 'PENDIENTE';
  tanksToCheck.forEach((tId) => {
    const summary = summarizeTankApi653Status(tankApi653Evaluations[tId]);
    if (summary.status === 'NO CUMPLE') {
      api653WorstStatus = 'NO CUMPLE';
    } else if (summary.status === 'ADVERTENCIA' && api653WorstStatus !== 'NO CUMPLE') {
      api653WorstStatus = 'ADVERTENCIA';
    } else if (
      summary.status === 'CUMPLE' &&
      api653WorstStatus === 'PENDIENTE'
    ) {
      api653WorstStatus = 'CUMPLE';
    }
  });

  return {
    linkedConsumable,
    availableStock,
    stockSourceLabel,
    netRequiredQty,
    hasStockDeficit,
    reorderPoint: linkedConsumable ? linkedConsumable.reorderPoint : null,
    daysOfCover: linkedConsumable ? linkedConsumable.daysOfCover30d : null,
    matchedOtsCount: matchedOrders.length,
    activeOtsCount,
    completedOtsCount,
    phaseHhPct: totalHh > 0 ? Math.round((doneHh / totalHh) * 100) : 0,
    api653WorstStatus,
  };
}

export interface SystemProcurementAudit {
  totalItems: number;
  releasedCount: number;
  qaApprovedCount: number;
  releasedPct: number;
  checklistTotal: number;
  checklistDone: number;
  compliancePct: number;
  totalBudgetUsd: number;
  committedBudgetUsd: number;
  criticalPendingCount: number;
  itemsWithStockDeficit: number;
  detectedAlerts: SystemDetectedProcurementAlert[];
}

export function evaluateSystemProcurementNeeds(params: {
  items: NormativeProcurementItem[];
  workOrders: WorkOrder[];
  fieldStateMap: FieldStateMap;
  consumablesEval: ReturnType<typeof evaluateConsumablesInventory>;
  tankApi653Evaluations: TankApi653EvaluationsMap;
}): SystemProcurementAudit {
  const { items, workOrders, fieldStateMap, consumablesEval, tankApi653Evaluations } = params;

  const releasedCount = items.filter((i) => i.stage === 'liberada_obra').length;
  const qaApprovedCount = items.filter((i) =>
    ['qa_trazabilidad', 'almacen_preservacion', 'liberada_obra'].includes(i.stage)
  ).length;

  let checklistTotal = 0;
  let checklistDone = 0;
  let totalBudgetUsd = 0;
  let committedBudgetUsd = 0;
  let criticalPendingCount = 0;

  let itemsWithStockDeficit = 0;

  items.forEach((item) => {
    checklistTotal += item.checklist.length;
    checklistDone += item.checklist.filter((c) => c.done).length;
    totalBudgetUsd += Math.max(0, Number(item.estimatedCostUsd) || 0);
    if (
      ['oc_emitida', 'qa_trazabilidad', 'almacen_preservacion', 'liberada_obra'].includes(
        item.stage
      )
    ) {
      committedBudgetUsd += Math.max(0, Number(item.estimatedCostUsd) || 0);
    }
    if (item.priority === 'Crítica' && item.stage !== 'liberada_obra') {
      criticalPendingCount += 1;
    }
    const ctx = resolveNormativeItemSystemContext({
      item,
      workOrders,
      fieldStateMap,
      consumablesEval,
      tankApi653Evaluations,
    });
    if (ctx.hasStockDeficit && item.stage !== 'liberada_obra') {
      itemsWithStockDeficit += 1;
    }
  });

  const detectedAlerts: SystemDetectedProcurementAlert[] = [];

  // 1. Live consumables below reorder point from Bitácora
  consumablesEval.belowReorderItems.forEach((c: EvaluatedConsumableStatus) => {
    const isWeldingOrAbrasive =
      c.def.category === 'Electrodos' || c.def.category === 'Discos de Desbaste';
    detectedAlerts.push({
      id: `sys-alert-cons-${c.def.id}`,
      severity: 'critica',
      sourceModule: 'Bitácora Consumibles',
      title: `Reposición urgente: ${c.def.name}`,
      detail: `Stock actual ${c.currentStock} ${c.def.unit} por debajo de punto de pedido (${c.reorderPoint} ${c.def.unit}). Sugerido pedir ${c.suggestedOrderQty} ${c.def.unit}.`,
      normaRef: isWeldingOrAbrasive ? 'API 653 Sec. 11 / AWS A5.1' : 'API RP 652 / SSPC',
      suggestedPackageId: isWeldingOrAbrasive ? 'soldadura_consumibles' : 'sellos_recubrimiento',
      suggestedTank: 'Todos',
      suggestedPhaseId: isWeldingOrAbrasive ? 'FASE_III' : 'FASE_V',
      suggestedLinkedOts: c.def.linkedOcCode,
      suggestedConsumableId: c.def.id,
      suggestedQuantity: Math.max(1, c.suggestedOrderQty || c.def.recommendedOrderQty),
      suggestedUnit: c.def.unit,
      suggestedCostUsd: Math.round((c.suggestedOrderQty || c.def.recommendedOrderQty) * 18),
    });
  });

  // 2. API 653 Integrity Evaluations requiring steel plates or coating barriers
  INSTITUTIONAL_META.tanques.forEach((tankId) => {
    const rec = tankApi653Evaluations[tankId];
    const summary = summarizeTankApi653Status(rec);
    if (summary.evaluatedCount > 0 && summary.status !== 'CUMPLE') {
      detectedAlerts.push({
        id: `sys-alert-api653-${tankId}`,
        severity: summary.nonCompliantCount > 0 ? 'critica' : 'alta',
        sourceModule: 'Calculadora API 653',
        title: `Procura preventiva/técnica requerida en ${tankId} (${summary.status})`,
        detail: `Evaluación API 653 (${summary.evaluatedCount}/5 pasos) reporta ${summary.nonCompliantCount} no conformidades y ${summary.warningCount} advertencias. Verificar suministro de planchas ASTM A516 + MTR 3.1 y recubrimiento API 652.`,
        normaRef: 'API 653 Sec. 4, 7 & 9',
        suggestedPackageId: 'aceros_mtr',
        suggestedTank: tankId,
        suggestedPhaseId: 'FASE_III',
        suggestedLinkedOts: `OT-${tankId.replace('T-', '')}-P11, P12, P13`,
        suggestedQuantity: 4,
        suggestedUnit: 'Láminas + Kit',
        suggestedCostUsd: 6200,
      });
    }
  });

  // 3. Active Work Orders in execution without released phase procurement (or without any procurement when starting from 0)
  const activeExecutionPhases = new Set<PhaseId>();
  workOrders.forEach((wo) => {
    if (getOrderStatus(fieldStateMap[wo.otCode]) === 'En Ejecución') {
      activeExecutionPhases.add(wo.phaseId);
    }
  });
  activeExecutionPhases.forEach((phaseId) => {
    const allInPhase = items.filter((i) => i.phaseId === phaseId);
    const pendingInPhase = allInPhase.filter((i) => i.stage !== 'liberada_obra');
    if (allInPhase.length === 0 || pendingInPhase.length > 0) {
      const pMeta = PHASE_GROUPS.find((p) => p.id === phaseId);
      detectedAlerts.push({
        id: `sys-alert-phase-${phaseId}`,
        severity: 'alta',
        sourceModule: 'Campo OT en Ejecución',
        title:
          allInPhase.length === 0
            ? `Suministros requeridos para ${pMeta?.roman ?? phaseId} en ejecución`
            : `${pendingInPhase.length} procura(s) pendiente(s) en ${pMeta?.roman ?? phaseId} activa`,
        detail: `Hay órdenes en ejecución en ${pMeta?.shortTitle ?? phaseId} que requieren liberación QA/QC y existencias disponibles en frente de obra.`,
        normaRef: pMeta?.norma ?? 'API 653',
        suggestedPackageId:
          phaseId === 'FASE_I'
            ? 'siaho_aislamiento'
            : phaseId === 'FASE_II'
              ? 'ndt_metrologia'
              : phaseId === 'FASE_III'
                ? 'aceros_mtr'
                : phaseId === 'FASE_IV'
                  ? 'scada_pci_catodica'
                  : 'sellos_recubrimiento',
        suggestedTank: 'Todos',
        suggestedPhaseId: phaseId,
        suggestedLinkedOts: pendingInPhase[0]?.linkedOts || `${phaseId} Activa`,
        suggestedQuantity: 1,
        suggestedUnit: 'Lote',
        suggestedCostUsd: 2500,
      });
    }
  });

  return {
    totalItems: items.length,
    releasedCount,
    qaApprovedCount,
    releasedPct: items.length > 0 ? Math.round((releasedCount / items.length) * 100) : 0,
    checklistTotal,
    checklistDone,
    compliancePct:
      checklistTotal > 0 ? Math.round((checklistDone / checklistTotal) * 100) : 0,
    totalBudgetUsd,
    committedBudgetUsd,
    criticalPendingCount,
    itemsWithStockDeficit,
    detectedAlerts,
  };
}

export function buildProcurementMatrixPdfBlob(
  items: NormativeProcurementItem[],
  audit: SystemProcurementAudit
): Blob {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();

  const issueYmd = new Date().toISOString().slice(0, 10);
  const procGeom = drawControlledDocHeader(doc, {
    title: 'MATRIZ MAESTRA DE PROCURA NORMATIVA - SGM API 653 / ISO 9001:2026',
    subtitle: `${INSTITUTIONAL_META.documentoMaster} | Control de Compras y Materiales Críticos`,
    documentCode: 'SGM-PRO-MAT-001',
    revision: '00',
    issueDateLabel: formatControlledDateSlash(issueYmd),
    marginX: 10,
    headerY: 8,
    compact: true,
  });
  void pageWidth;

  autoTable(doc, {
    startY: procGeom.contentTopY + 1,
    margin: { left: 10, right: 10, bottom: 13 },
    head: [
      [
        'Total Ítems',
        'Liberados a Obra',
        'Cumplimiento Normativo',
        'Presupuesto Estimado',
        'Comprometido en OC',
        'Críticos Pendientes',
      ],
    ],
    body: [
      [
        String(audit.totalItems),
        `${audit.releasedCount}/${audit.totalItems} (${audit.releasedPct}%)`,
        `${audit.checklistDone}/${audit.checklistTotal} (${audit.compliancePct}%)`,
        `$${audit.totalBudgetUsd.toLocaleString('en-US')}`,
        `$${audit.committedBudgetUsd.toLocaleString('en-US')}`,
        String(audit.criticalPendingCount),
      ],
    ],
    theme: 'grid',
    headStyles: { fillColor: [3, 105, 161] },
    styles: { fontSize: 8.5, halign: 'center' },
  });

  const stageLabelMap = new Map(PROCUREMENT_STAGES.map((s) => [s.id, s.shortLabel]));
  const startY =
    ((doc as jsPDF & { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 48) + 5;

  autoTable(doc, {
    startY,
    head: [
      [
        'Código',
        'Requisición / Especificación',
        'Tanque / Fase',
        'Normativa Aplicable',
        'Cant.',
        'Etapa ISO 8.4',
        'Proveedor / OC',
        'Checks QA',
        'Est. USD',
      ],
    ],
    body: items.map((item) => {
      const doneChecks = item.checklist.filter((c) => c.done).length;
      return [
        item.code,
        item.title,
        `${item.tankTag} · ${item.phaseId}`,
        item.normaRefs,
        `${item.quantity} ${item.unit}`,
        stageLabelMap.get(item.stage) ?? item.stage,
        `${item.supplierName || '—'}${item.ocNumber ? ` (${item.ocNumber})` : ''}`,
        `${doneChecks}/${item.checklist.length}`,
        `$${item.estimatedCostUsd.toLocaleString('en-US')}`,
      ];
    }),
    theme: 'striped',
    headStyles: { fillColor: [15, 23, 42] },
    styles: { fontSize: 7.2, cellPadding: 1.8 },
    columnStyles: {
      0: { cellWidth: 21 },
      1: { cellWidth: 52 },
      3: { cellWidth: 44 },
    },
  });

  stampControlledDocPaginationAndFooter(doc, {
    geom: procGeom,
    documentCode: 'SGM-PRO-MAT-001',
    revision: '00',
    dateLabel: formatControlledDateSlash(issueYmd),
    extraNote: 'Matriz de Procura Normativa',
    pageNumbersWithHeader: [1],
  });

  return doc.output('blob');
}

function styleProcurementBannerSheet(
  workbook: ExcelJS.Workbook,
  ws: ExcelJS.Worksheet,
  colCount: number,
  title: string,
  subtitle: string
): void {
  const lastCol = ws.getColumn(colCount).letter;
  const endBannerCol = colCount > 1 ? ws.getColumn(colCount - 1).letter : lastCol;

  ws.mergeCells(`A1:${endBannerCol}1`);
  const c1 = ws.getCell('A1');
  c1.value = `${INSTITUTIONAL_META.empresa}  |  ${INSTITUTIONAL_META.rif}  |  SGM API 653`;
  c1.font = { name: 'Calibri', size: 12, bold: true, color: { argb: 'FFFFFFFF' } };
  c1.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0F172A' } };
  c1.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };
  ws.getRow(1).height = 24;

  ws.mergeCells(`A2:${endBannerCol}2`);
  const c2 = ws.getCell('A2');
  c2.value = title;
  c2.font = { name: 'Calibri', size: 10.5, bold: true, color: { argb: 'FFFFFFFF' } };
  c2.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0369A1' } };
  c2.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };
  ws.getRow(2).height = 20;

  ws.mergeCells(`A3:${endBannerCol}3`);
  const c3 = ws.getCell('A3');
  c3.value = subtitle;
  c3.font = { name: 'Calibri', size: 9, italic: true, color: { argb: 'FF334155' } };
  c3.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF1F5F9' } };
  c3.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };
  ws.getRow(3).height = 18;

  if (colCount > 1) {
    ws.mergeCells(`${lastCol}1:${lastCol}3`);
    const logoCell = ws.getCell(`${lastCol}1`);
    logoCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFFFFFF' } };
    logoCell.border = {
      top: { style: 'thin', color: { argb: 'FFCBD5E1' } },
      left: { style: 'medium', color: { argb: 'FF0369A1' } },
      bottom: { style: 'thin', color: { argb: 'FFCBD5E1' } },
      right: { style: 'thin', color: { argb: 'FFCBD5E1' } },
    };
    addOfficialLogoToExcelWorksheet(workbook, ws, {
      tlCol: colCount - 1 + 0.18,
      tlRow: 0.12,
      heightPx: 66,
    });
  }

  ws.getRow(4).height = 8;
}

export async function buildProcurementMatrixExcelBlob(
  items: NormativeProcurementItem[],
  audit: SystemProcurementAudit
): Promise<Blob> {
  const stageLabelMap = new Map(PROCUREMENT_STAGES.map((s) => [s.id, s.label]));
  const pkgMap = new Map(PROCUREMENT_PACKAGES.map((p) => [p.id, p.shortTitle]));

  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'Ing. Danny José Sánchez Rodríguez — SGM API 653';
  workbook.company = INSTITUTIONAL_META.empresa;
  workbook.created = new Date();

  const generatedLabel = new Date().toLocaleString('es-VE');

  const wsMatrix = workbook.addWorksheet('Matriz_Procura_Normativa', {
    views: [{ state: 'frozen', ySplit: 5 }],
  });
  wsMatrix.columns = [
    { width: 14 },
    { width: 22 },
    { width: 32 },
    { width: 12 },
    { width: 12 },
    { width: 20 },
    { width: 24 },
    { width: 12 },
    { width: 10 },
    { width: 12 },
    { width: 24 },
    { width: 24 },
    { width: 18 },
    { width: 14 },
    { width: 16 },
    { width: 14 },
    { width: 34 },
  ];
  styleProcurementBannerSheet(
    workbook,
    wsMatrix,
    17,
    'MATRIZ MAESTRA DE PROCURA NORMATIVA — API 653 / ISO 9001 CL. 8.4',
    `Documento: ${INSTITUTIONAL_META.documentoMaster}   ·   Tanques: ${INSTITUTIONAL_META.tanques.join(', ')}   ·   Generado: ${generatedLabel}`
  );

  const headerRow = wsMatrix.getRow(5);
  headerRow.values = [
    'Código',
    'Paquete Normativo',
    'Título / Requerimiento',
    'Fase',
    'Tanque',
    'OT Vinculadas',
    'Normativa',
    'Cantidad',
    'Unidad',
    'Prioridad',
    'Etapa Ciclo ISO 8.4',
    'Proveedor',
    'N° OC',
    'Fecha Meta',
    'Presupuesto USD',
    'Cumplimiento QA',
    'Requisitos QA/QC y Preservación',
  ];
  headerRow.height = 26;
  for (let c = 1; c <= 17; c += 1) {
    const cell = headerRow.getCell(c);
    cell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FFFFFFFF' } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E293B' } };
    cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
  }
  wsMatrix.autoFilter = 'A5:Q5';

  items.forEach((item, idx) => {
    const done = item.checklist.filter((c) => c.done).length;
    const r = wsMatrix.getRow(6 + idx);
    r.values = [
      item.code,
      pkgMap.get(item.packageId) ?? item.packageId,
      item.title,
      item.phaseId,
      item.tankTag,
      item.linkedOts,
      item.normaRefs,
      item.quantity,
      item.unit,
      item.priority,
      stageLabelMap.get(item.stage) ?? item.stage,
      item.supplierName,
      item.ocNumber || 'Pendiente',
      item.targetDateYmd,
      item.estimatedCostUsd,
      `${done}/${item.checklist.length}`,
      `${item.qaRequirements} | ${item.preservationSpec}`,
    ];
    r.height = 22;
    const bg = idx % 2 === 1 ? 'FFF8FAFC' : 'FFFFFFFF';
    for (let c = 1; c <= 17; c += 1) {
      const cell = r.getCell(c);
      cell.font = { name: 'Calibri', size: 9.5, color: { argb: 'FF0F172A' } };
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: bg } };
      cell.alignment = { vertical: 'middle', wrapText: true };
      cell.border = {
        top: { style: 'thin', color: { argb: 'FFCBD5E1' } },
        left: { style: 'thin', color: { argb: 'FFCBD5E1' } },
        bottom: { style: 'thin', color: { argb: 'FFCBD5E1' } },
        right: { style: 'thin', color: { argb: 'FFCBD5E1' } },
      };
    }
    r.getCell(15).numFmt = '"$"#,##0.00';
    r.getCell(15).alignment = { vertical: 'middle', horizontal: 'right' };
  });

  const wsSummary = workbook.addWorksheet('Resumen_Ejecutivo', {
    views: [{ state: 'frozen', ySplit: 5 }],
  });
  wsSummary.columns = [{ width: 42 }, { width: 28 }];
  styleProcurementBannerSheet(
    workbook,
    wsSummary,
    2,
    'RESUMEN EJECUTIVO DE PROCURA NORMATIVA',
    `Documento: ${INSTITUTIONAL_META.documentoMaster}   ·   Generado: ${generatedLabel}`
  );

  const sumHeader = wsSummary.getRow(5);
  sumHeader.values = ['Indicador de Procura Normativa', 'Valor'];
  sumHeader.height = 24;
  for (let c = 1; c <= 2; c += 1) {
    const cell = sumHeader.getCell(c);
    cell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FFFFFFFF' } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E293B' } };
    cell.alignment = { vertical: 'middle', horizontal: 'center' };
  }

  const summaryRows: Array<[string, string | number, string?]> = [
    ['Empresa / Razón Social', `${INSTITUTIONAL_META.empresa} (${INSTITUTIONAL_META.rif})`],
    ['Total Requisiciones', audit.totalItems, '#,##0'],
    ['Liberadas a Frente de Obra', `${audit.releasedCount} (${audit.releasedPct}%)`],
    ['Cumplimiento Requisitos Normativos', `${audit.compliancePct}%`],
    ['Presupuesto Total Estimado USD', audit.totalBudgetUsd, '"$"#,##0.00'],
    ['Comprometido en OC USD', audit.committedBudgetUsd, '"$"#,##0.00'],
    ['Ítems Críticos Pendientes', audit.criticalPendingCount, '#,##0'],
  ];
  summaryRows.forEach(([label, value, fmt], idx) => {
    const r = wsSummary.getRow(6 + idx);
    r.values = [label, value];
    r.height = 22;
    const bg = idx % 2 === 1 ? 'FFF8FAFC' : 'FFFFFFFF';
    for (let c = 1; c <= 2; c += 1) {
      const cell = r.getCell(c);
      cell.font = {
        name: 'Calibri',
        size: 10,
        bold: c === 2,
        color: { argb: c === 2 ? 'FF0369A1' : 'FF0F172A' },
      };
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: bg } };
      cell.border = {
        top: { style: 'thin', color: { argb: 'FFCBD5E1' } },
        left: { style: 'thin', color: { argb: 'FFCBD5E1' } },
        bottom: { style: 'thin', color: { argb: 'FFCBD5E1' } },
        right: { style: 'thin', color: { argb: 'FFCBD5E1' } },
      };
    }
    if (fmt) r.getCell(2).numFmt = fmt;
  });

  const buffer = await workbook.xlsx.writeBuffer();
  return new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
}

export async function saveProcurementMatrixToArchiver(
  items: NormativeProcurementItem[],
  audit: SystemProcurementAudit,
  prebuiltExcel?: {
    blob: Blob;
    fileName: string;
    extension: 'XLSX' | 'XLS';
    mimeType: string;
    notes: string;
  }
): Promise<{ pdfName: string; xlsName: string }> {
  const stamp = new Date().toISOString().slice(0, 10);
  const pdfName = `Matriz_Procura_Normativa_API653_${stamp}.pdf`;
  const xlsName = prebuiltExcel?.fileName ?? `Matriz_Procura_Normativa_API653_${stamp}.xlsx`;

  const pdfBlob = buildProcurementMatrixPdfBlob(items, audit);
  const xlsBlob = prebuiltExcel?.blob ?? (await buildProcurementMatrixExcelBlob(items, audit));

  const folders = loadLocalArchiveFolders();
  const targetFolderId = folders.some((f) => f.id === '13_procura_scada_kpi')
    ? '13_procura_scada_kpi'
    : folders[0]?.id ?? '13_procura_scada_kpi';

  const existingFiles = loadLocalArchiveFiles();
  const nowIso = new Date().toISOString();

  const pdfId = generateUniqueArchiveId('proc_pdf');
  const xlsId = generateUniqueArchiveId('proc_xls');

  await saveLocalArchiveBlob(pdfId, pdfBlob);
  await saveLocalArchiveBlob(xlsId, xlsBlob);

  const newRecords: ArchiveFileRecord[] = [
    {
      id: pdfId,
      ownerId: 'dispositivo',
      folderId: targetFolderId,
      name: pdfName,
      extension: 'PDF',
      mimeType: 'application/pdf',
      fileCategory: 'document',
      sizeBytes: pdfBlob.size,
      chunkCount: 1,
      tankTag: 'Todos',
      otCode: 'PROCURA-API653',
      notes: `Matriz maestra de Procura Normativa (${audit.totalItems} ítems, ${audit.compliancePct}% cumplimiento QA/QC).`,
      sourceType: 'system_sync',
      uploadedByEmail: 'Módulo Procura Normativa',
      createdAtIso: nowIso,
      updatedAtIso: nowIso,
      syncedToCloud: true,
    },
    {
      id: xlsId,
      ownerId: 'dispositivo',
      folderId: targetFolderId,
      name: xlsName,
      extension: prebuiltExcel?.extension ?? 'XLSX',
      mimeType:
        prebuiltExcel?.mimeType ??
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      fileCategory: 'spreadsheet',
      sizeBytes: xlsBlob.size,
      chunkCount: 1,
      tankTag: 'Todos',
      otCode: 'PROCURA-API653',
      notes:
        prebuiltExcel?.notes ??
        `Libro Excel (.xlsx) de Procura Normativa (${audit.totalItems} ítems).`,
      sourceType: 'system_sync',
      uploadedByEmail: 'Módulo Procura Normativa',
      createdAtIso: nowIso,
      updatedAtIso: nowIso,
      syncedToCloud: true,
    },
  ];

  const filteredExisting = existingFiles.filter(
    (f) => f.name !== pdfName && f.name !== xlsName
  );
  saveLocalArchiveFiles([...newRecords, ...filteredExisting]);
  recordArchiveMovement(
    'file_upload',
    `Procura Normativa archivada (${pdfName} + ${xlsName})`,
    `Guardado permanente en carpeta "${targetFolderId}" (${audit.totalItems} requisiciones normativas).`
  );

  return { pdfName, xlsName };
}
