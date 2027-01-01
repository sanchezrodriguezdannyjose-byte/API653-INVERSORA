import { type TankId } from '../data/activitiesData';
import type { ActivityArchetype, WorkOrder } from '../data/activitiesData';
import type { FieldStateMap } from '../types/fieldState';
import type { PersonnelMember } from '../types/personnel';
import type { QaQualityReportRecord } from './qaReportPdf';
import type { TankApi653EvaluationsMap } from './api653SystemIntegration';
import type { OperationalFormatId } from './operationalFormatsData';
import {
  captureExportBlob,
  getEmailWorkspaceContext,
  inferMimeFromFilename,
} from './emailDocumentRegistry';

export type ModuleDocFormat = 'pdf' | 'docx' | 'xlsx' | 'csv';

export interface ModuleGeneratedDocDescriptor {
  id: string;
  title: string;
  code: string;
  filename: string;
  format: ModuleDocFormat;
  moduleGroup: string;
  matchKeywords: string[];
  primaryForKeywords?: string[];
  loadBlob: () => Promise<Blob>;
}

const OPERATIONAL_FORMAT_IDS: OperationalFormatId[] = [
  'IR-S-04',
  'IR-S-17',
  'CERT-EC',
  'PI-02-09-01',
  'PI-02-03-01',
  'PI-02-02-01',
  'API653-ASENT',
  'PDVSA-O201',
  'SAP-PM',
  'PSSR',
];

function safeLoadLogo(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function normalizeText(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

function readLocalJsonArray<T>(key: string): T[] {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as T[]) : [];
  } catch {
    return [];
  }
}

export async function getModuleGeneratedDocsCatalogAsync(): Promise<ModuleGeneratedDocDescriptor[]> {
  const ctx = getEmailWorkspaceContext();
  const workOrders = (ctx?.workOrders ?? []) as WorkOrder[];
  const archetypes = (ctx?.archetypes ?? []) as ActivityArchetype[];
  const fieldStateMap = (ctx?.fieldStateMap ?? {}) as FieldStateMap;
  const programStartDate = ctx?.programStartDate || new Date().toISOString().slice(0, 10);
  const qaReports = (ctx?.qaReports ?? []) as QaQualityReportRecord[];
  const roster = (ctx?.roster ?? []) as PersonnelMember[];
  const tankApi653Evaluations = (ctx?.tankApi653Evaluations ?? {}) as TankApi653EvaluationsMap;

  const todayYmd = new Date().toISOString().slice(0, 10);
  const items: ModuleGeneratedDocDescriptor[] = [];

  // 1. REVISIÓN PLAN Y PROCURA
  items.push({
    id: 'mod-revision-plan-procura-pdf',
    title: 'Revisión Integrada de Plan de Ejecución y Procura',
    code: 'SGM-REV-PLAN-PROC-001',
    filename: `Revision_Plan_Ejecucion_y_Procura_${todayYmd}.pdf`,
    format: 'pdf',
    moduleGroup: 'Revisión Plan y Procura',
    matchKeywords: ['revision plan', 'plan y procura', 'cruce en vivo', 'procura'],
    primaryForKeywords: ['revision plan', 'plan y procura'],
    loadBlob: async () => {
      const { buildPlanProcuraReviewSnapshot, buildRevisionPlanProcuraPdfBlob } = await import(
        './revisionPlanProcuraEngine'
      );
      const snap = buildPlanProcuraReviewSnapshot({
        workOrders,
        archetypes,
        fieldStateMap,
        tankApi653Evaluations,
        todayYmd,
      });
      return buildRevisionPlanProcuraPdfBlob({ snapshot: snap });
    },
  });

  // 2. PROCEDIMIENTOS WPS / PQR (API 653 Sec. 7)
  items.push({
    id: 'mod-wps-pqr-pdf',
    title: 'Registro Maestro de Procedimientos de Soldadura (WPS / PQR)',
    code: 'FMT-SGM-ING-653-WPS',
    filename: `Registro_Maestro_WPS_PQR_API653_${todayYmd}.pdf`,
    format: 'pdf',
    moduleGroup: 'Procedimientos WPS / PQR',
    matchKeywords: ['wps', 'pqr', 'soldadura'],
    primaryForKeywords: ['wps', 'pqr', 'soldadura'],
    loadBlob: async () => {
      const [{ loadWpsPqrRecords }, { exportWpsPqrPdf }] = await Promise.all([
        import('../data/wpsPqrApi653Data'),
        import('./wpsPqrApi653Exports'),
      ]);
      const captured = await captureExportBlob(() => {
        exportWpsPqrPdf(loadWpsPqrRecords());
      });
      if (!captured) throw new Error('No se pudo generar el PDF de WPS / PQR.');
      return captured.blob;
    },
  });
  items.push({
    id: 'mod-wps-pqr-xlsx',
    title: 'Registro Maestro WPS / PQR y Soldadores WPQ (Excel)',
    code: 'FMT-SGM-ING-653-WPS',
    filename: `Registro_Maestro_WPS_PQR_API653_${todayYmd}.xlsx`,
    format: 'xlsx',
    moduleGroup: 'Procedimientos WPS / PQR',
    matchKeywords: ['wps', 'pqr', 'soldadura'],
    loadBlob: async () => {
      const [{ loadWpsPqrRecords }, { exportWpsPqrExcel }] = await Promise.all([
        import('../data/wpsPqrApi653Data'),
        import('./wpsPqrApi653Exports'),
      ]);
      const captured = await captureExportBlob(async () => {
        await exportWpsPqrExcel(loadWpsPqrRecords());
      });
      if (!captured) throw new Error('No se pudo generar el Excel de WPS / PQR.');
      return captured.blob;
    },
  });

  // 3. VÁLVULAS, BRIDAS Y COMPRAS (Cap. 6.3–6.7)
  const loadValvesPayload = async () => {
    const [catalogMod, partsMod, exportsMod] = await Promise.all([
      import('../data/valvesFlangesCatalogData'),
      import('../data/equipmentPartsBreakdownData'),
      import('./valvesFlangesExports'),
    ]);
    let selectionMap: Record<string, { included: boolean; qty: number; nota?: string }> = {};
    try {
      const raw = window.localStorage.getItem(catalogMod.CATALOG_REQUISITION_STORAGE_KEY);
      if (raw) {
        selectionMap = JSON.parse(raw) as Record<
          string,
          { included: boolean; qty: number; nota?: string }
        >;
      } else {
        catalogMod.VALVES_FLANGES_CATALOG.forEach((it) => {
          selectionMap[it.codigo] = {
            included: it.cantidadComputo > 0,
            qty: it.cantidadComputo,
          };
        });
      }
    } catch {
      catalogMod.VALVES_FLANGES_CATALOG.forEach((it) => {
        selectionMap[it.codigo] = {
          included: it.cantidadComputo > 0,
          qty: it.cantidadComputo,
        };
      });
    }
    let partsRegistry = {};
    try {
      const rawParts = window.localStorage.getItem(partsMod.PARTS_REGISTRY_STORAGE_KEY);
      if (rawParts) partsRegistry = JSON.parse(rawParts) as Record<string, unknown>;
    } catch {
      partsRegistry = {};
    }
    const bomLines = catalogMod.buildConsolidatedBomLines(
      catalogMod.VALVES_FLANGES_CATALOG,
      selectionMap
    );
    return {
      items: catalogMod.VALVES_FLANGES_CATALOG,
      selectionMap,
      bomLines,
      partsRegistry,
      exportsMod,
    };
  };

  items.push({
    id: 'mod-valves-pdf',
    title: 'Solicitud de Compras — Válvulas, Bridas y Disco de Ruptura',
    code: 'FMT-SGM-PRO-653-VBD',
    filename: `Solicitud_Compras_Valvulas_Bridas_${todayYmd}.pdf`,
    format: 'pdf',
    moduleGroup: 'Válvulas, Bridas y Compras',
    matchKeywords: ['valvula', 'brida', 'disco', 'compras', 'tornilleria'],
    primaryForKeywords: ['valvula', 'brida'],
    loadBlob: async () => {
      const payload = await loadValvesPayload();
      const captured = await captureExportBlob(() => {
        payload.exportsMod.exportSolicitudComprasPdf({
          items: payload.items,
          selectionMap: payload.selectionMap,
          bomLines: payload.bomLines,
          partsRegistry: payload.partsRegistry,
        });
      });
      if (!captured) throw new Error('No se pudo generar el PDF de Válvulas y Bridas.');
      return captured.blob;
    },
  });
  items.push({
    id: 'mod-valves-xlsx',
    title: 'Solicitud de Compras — Válvulas y Bridas (Excel)',
    code: 'FMT-SGM-PRO-653-VBD',
    filename: `Solicitud_Compras_Valvulas_Bridas_${todayYmd}.xlsx`,
    format: 'xlsx',
    moduleGroup: 'Válvulas, Bridas y Compras',
    matchKeywords: ['valvula', 'brida', 'disco', 'compras'],
    loadBlob: async () => {
      const payload = await loadValvesPayload();
      const captured = await captureExportBlob(async () => {
        await payload.exportsMod.exportSolicitudComprasExcel({
          items: payload.items,
          selectionMap: payload.selectionMap,
          bomLines: payload.bomLines,
          partsRegistry: payload.partsRegistry,
        });
      });
      if (!captured) throw new Error('No se pudo generar el Excel de Válvulas y Bridas.');
      return captured.blob;
    },
  });
  items.push({
    id: 'mod-valves-csv',
    title: 'Solicitud de Compras — Válvulas y Bridas (CSV)',
    code: 'FMT-SGM-PRO-653-VBD',
    filename: `Solicitud_Compras_Valvulas_Bridas_${todayYmd}.csv`,
    format: 'csv',
    moduleGroup: 'Válvulas, Bridas y Compras',
    matchKeywords: ['valvula', 'brida', 'disco', 'compras'],
    loadBlob: async () => {
      const payload = await loadValvesPayload();
      const captured = await captureExportBlob(() => {
        payload.exportsMod.exportSolicitudComprasCsv(payload.bomLines);
      });
      if (!captured) throw new Error('No se pudo generar el CSV de Válvulas y Bridas.');
      return captured.blob;
    },
  });

  // 4. PROCURA Y LOGÍSTICA
  items.push({
    id: 'mod-procura-matrix-pdf',
    title: 'Matriz Maestra de Procura Normativa',
    code: 'SGM-PRO-MAT-001',
    filename: `Matriz_Procura_Normativa_${todayYmd}.pdf`,
    format: 'pdf',
    moduleGroup: 'Procura y Logística',
    matchKeywords: ['procura', 'logistica', 'compras', 'suministro'],
    primaryForKeywords: ['procura y logistica'],
    loadBlob: async () => {
      const [procMod, consMod] = await Promise.all([
        import('./procurementNormativeEngine'),
        import('./consumablesInventory'),
      ]);
      const procItems = procMod.loadNormativeProcurementItems();
      const consumablesEval = consMod.evaluateConsumablesInventory({
        configMap: consMod.loadConsumablesConfig(),
        logEntries: [],
        workOrders,
        fieldStateMap,
        todayYmd,
      });
      const audit = procMod.evaluateSystemProcurementNeeds({
        items: procItems,
        workOrders,
        fieldStateMap,
        consumablesEval,
        tankApi653Evaluations,
      });
      return procMod.buildProcurementMatrixPdfBlob(procItems, audit);
    },
  });

  // 5. REPORTES EJECUTIVOS / TABLERO / KPIs / PLANIFICACIÓN / OT
  items.push({
    id: 'mod-status-pdf',
    title: 'Reporte de Estado General de Actividades',
    code: 'SGM-REP-EST-001',
    filename: `Reporte_Estado_General_${todayYmd}.pdf`,
    format: 'pdf',
    moduleGroup: 'Tablero Ejecutivo SGM',
    matchKeywords: [
      'tablero ejecutivo',
      'estado general',
      'tanques',
      'programa de mantenimiento',
      'planificacion',
      'kanban',
      'alertas',
      'pareto',
      'telemetria',
      'reportes',
      'calibracion',
      'limpieza',
      'fibra',
    ],
    primaryForKeywords: ['tablero ejecutivo', 'programa de mantenimiento', 'tanques', 'kanban'],
    loadBlob: async () => {
      const { generateStatusReportPdfBlob } = await import('./mobilePrint');
      return generateStatusReportPdfBlob({
        workOrders,
        archetypes,
        fieldStateMap,
        tankFilter: 'Todos',
        phaseFilter: 'Todas',
        modalityFilter: 'Todas',
        searchQuery: '',
        includeNotes: true,
        granularity: '28',
      });
    },
  });
  items.push({
    id: 'mod-weekly-pdf',
    title: 'Informe Semanal de Actividades, HH y Cumplimiento',
    code: 'SGM-INF-SEM-001',
    filename: `Informe_Semanal_${todayYmd}.pdf`,
    format: 'pdf',
    moduleGroup: 'Reportes e Historial',
    matchKeywords: ['semanal', 'planificacion', 'reportes', 'seguimiento', 'tablero ejecutivo'],
    primaryForKeywords: ['planificacion', 'semanal'],
    loadBlob: async () => {
      const { generateWeeklyReportPdfBlob } = await import('./mobilePrint');
      return generateWeeklyReportPdfBlob({
        workOrders,
        archetypes,
        fieldStateMap,
        referenceDate: new Date(),
        programStartDate,
      });
    },
  });
  items.push({
    id: 'mod-history-pdf',
    title: `Informe Consolidado Histórico de Órdenes (${workOrders.length} OT)`,
    code: 'SGM-INF-HIST-001',
    filename: `Consolidado_Historico_OT_${todayYmd}.pdf`,
    format: 'pdf',
    moduleGroup: 'Órdenes de Trabajo',
    matchKeywords: ['ordenes de trabajo', 'historial', 'reportes', 'cronograma', 'gantt', 'ot'],
    primaryForKeywords: ['ordenes de trabajo', 'reportes e historial'],
    loadBlob: async () => {
      const { generateConsolidatedHistoryPdfBlob } = await import('./mobilePrint');
      return generateConsolidatedHistoryPdfBlob({
        workOrders,
        archetypes,
        fieldStateMap,
        programStartDate,
      });
    },
  });
  items.push({
    id: 'mod-tracking-pdf',
    title: 'Auditoría Consolidada de Comentarios, Notas y Firmas',
    code: 'SGM-AUD-SEG-001',
    filename: `Auditoria_Notas_Firmas_${todayYmd}.pdf`,
    format: 'pdf',
    moduleGroup: 'Seguimiento y Progreso',
    matchKeywords: ['seguimiento', 'firmas', 'notas', 'progreso', 'auditoria'],
    primaryForKeywords: ['seguimiento y progreso'],
    loadBlob: async () => {
      const { generateTrackingAuditPdfBlob } = await import('./mobilePrint');
      return generateTrackingAuditPdfBlob({
        workOrders,
        archetypes,
        fieldStateMap,
        programStartDate,
      });
    },
  });
  items.push({
    id: 'mod-monthly-kpi-pdf',
    title: 'Informe Mensual Consolidado de Indicadores (KPIs)',
    code: 'SGM-INF-KPI-001',
    filename: `Informe_Mensual_KPIs_${todayYmd.slice(0, 7)}.pdf`,
    format: 'pdf',
    moduleGroup: 'Indicadores de Gestión',
    matchKeywords: ['indicadores', 'kpi', 'telemetria', 'pareto', 'tablero'],
    primaryForKeywords: ['indicadores de gestion', 'telemetria', 'pareto'],
    loadBlob: async () => {
      const { generateMonthlyKpiPdfBlob } = await import('./mobilePrint');
      return generateMonthlyKpiPdfBlob({
        workOrders,
        archetypes,
        fieldStateMap,
        programStartDate,
        monthKey: todayYmd.slice(0, 7),
      });
    },
  });

  // 6. PERSONAL Y CUADRILLAS
  items.push({
    id: 'mod-org-pdf',
    title: `Organigrama y Nómina de Personal (${roster.length} integrantes)`,
    code: 'SGM-RH-ORG-001',
    filename: `Organigrama_Nomina_${todayYmd}.pdf`,
    format: 'pdf',
    moduleGroup: 'Personal y Cuadrillas',
    matchKeywords: ['personal', 'cuadrillas', 'organigrama', 'nomina'],
    primaryForKeywords: ['personal y cuadrillas'],
    loadBlob: async () => {
      const { generateOrgChartPdfBlob } = await import('./orgChartPdf');
      return generateOrgChartPdfBlob(roster);
    },
  });

  // 7. NORMATIVA / ISO 9001 / CÓMPUTOS
  items.push({
    id: 'mod-iso9001-pdf',
    title: 'Documento Maestro de Mantenimiento ISO 9001:2026',
    code: 'MM-ISO-9001-2026',
    filename: `Documento_Maestro_ISO_9001_2026_${todayYmd}.pdf`,
    format: 'pdf',
    moduleGroup: 'Norma API 653 y Formatos',
    matchKeywords: [
      'norma api 653',
      'compendio',
      'centro tecnologico',
      'manual tecnico',
      'computos metricos',
      'iso',
      'brochure',
    ],
    primaryForKeywords: ['norma api 653', 'compendio maestro', 'computos metricos', 'manual tecnico'],
    loadBlob: async () => {
      const { generateIso9001MasterPdfBlob } = await import('./iso9001PdfExport');
      return generateIso9001MasterPdfBlob({
        archetypes,
        workOrders,
        fieldStateMap,
        programStartDate,
      });
    },
  });

  // 8. AUDITORÍA TPM
  const loadTpmPayload = async () => {
    const [tpmStorageMod, consMod, corrMod, dossierMod] = await Promise.all([
      import('./tpmAuditStorage'),
      import('./consumablesInventory'),
      import('./correctiveReportsHistory'),
      import('./tpmAuditDossierExport'),
    ]);
    const state = tpmStorageMod.loadTpmAuditState(roster);
    const consumablesEval = consMod.evaluateConsumablesInventory({
      configMap: consMod.loadConsumablesConfig(),
      logEntries: [],
      workOrders,
      fieldStateMap,
      todayYmd,
    });
    const evaluation = tpmStorageMod.evaluateTpmAuditSystem({
      state,
      workOrders,
      archetypes,
      fieldStateMap,
      consumablesItems: consumablesEval.items,
      correctiveReports: corrMod.loadCorrectiveReportsHistory(),
    });
    return { state, evaluation, dossierMod };
  };
  items.push({
    id: 'mod-tpm-pdf',
    title: 'Dossier Unificado de Auditoría TPM — 7 Pruebas (PDF)',
    code: 'SGM-TPM-AUD-001',
    filename: `Dossier_Auditoria_TPM_${todayYmd}.pdf`,
    format: 'pdf',
    moduleGroup: 'Auditoría TPM · 7 Pruebas',
    matchKeywords: ['tpm', 'auditoria tpm', '7 pruebas'],
    primaryForKeywords: ['auditoria tpm'],
    loadBlob: async () => {
      const { state, evaluation, dossierMod } = await loadTpmPayload();
      return dossierMod.generateTpmAuditDossierPdfBlob({
        state,
        evaluation,
        workOrders,
        archetypes,
        fieldStateMap,
      });
    },
  });
  items.push({
    id: 'mod-tpm-docx',
    title: 'Dossier Unificado de Auditoría TPM — 7 Pruebas (Word)',
    code: 'SGM-TPM-AUD-001',
    filename: `Dossier_Auditoria_TPM_${todayYmd}.docx`,
    format: 'docx',
    moduleGroup: 'Auditoría TPM · 7 Pruebas',
    matchKeywords: ['tpm', 'auditoria tpm', '7 pruebas'],
    loadBlob: async () => {
      const { state, evaluation, dossierMod } = await loadTpmPayload();
      return dossierMod.generateTpmAuditDossierDocxBlob({
        state,
        evaluation,
        workOrders,
        fieldStateMap,
      });
    },
  });

  // 9. LIBRO DE OBRAS (lazy load records inside generators)
  const {
    buildLibroObrasDocxFilename,
    buildLibroObrasPdfFilename,
    createBlankLibroObrasRecord,
    loadLibroObrasRecords,
  } = await import('./libroObrasData');
  const savedFolios = loadLibroObrasRecords();
  savedFolios.slice(0, 12).forEach((folioRec, idx) => {
    const fLabel = folioRec.folioNumero || 'S/N';
    items.push({
      id: `mod-libro-pdf-${folioRec.id}`,
      title: `Libro de Obras — Folio ${fLabel} (PDF)`,
      code: `CIV-LO-${fLabel}`,
      filename: buildLibroObrasPdfFilename(folioRec),
      format: 'pdf',
      moduleGroup: 'Libro de Obras',
      matchKeywords: ['libro de obras', 'folio', 'control diario'],
      primaryForKeywords: idx === 0 ? ['libro de obras'] : undefined,
      loadBlob: async () => {
        const { buildLibroObrasPdfBlob } = await import('./libroObrasExports');
        return buildLibroObrasPdfBlob(folioRec);
      },
    });
    items.push({
      id: `mod-libro-docx-${folioRec.id}`,
      title: `Libro de Obras — Folio ${fLabel} (Word)`,
      code: `CIV-LO-${fLabel}`,
      filename: buildLibroObrasDocxFilename(folioRec),
      format: 'docx',
      moduleGroup: 'Libro de Obras',
      matchKeywords: ['libro de obras', 'folio', 'control diario'],
      loadBlob: async () => {
        const { buildLibroObrasDocxBlob } = await import('./libroObrasExports');
        return buildLibroObrasDocxBlob(folioRec);
      },
    });
  });

  const blankLibro = createBlankLibroObrasRecord('32');
  items.push({
    id: 'mod-libro-template-pdf',
    title: 'Libro de Obras — Plantilla Control Diario (PDF)',
    code: 'CIV-LO-XVI',
    filename: buildLibroObrasPdfFilename(blankLibro),
    format: 'pdf',
    moduleGroup: 'Libro de Obras',
    matchKeywords: ['libro de obras', 'plantilla'],
    primaryForKeywords: savedFolios.length === 0 ? ['libro de obras'] : undefined,
    loadBlob: async () => {
      const { buildLibroObrasPdfBlob } = await import('./libroObrasExports');
      return buildLibroObrasPdfBlob(blankLibro);
    },
  });
  items.push({
    id: 'mod-libro-template-docx',
    title: 'Libro de Obras — Plantilla Control Diario (Word)',
    code: 'CIV-LO-XVI',
    filename: buildLibroObrasDocxFilename(blankLibro),
    format: 'docx',
    moduleGroup: 'Libro de Obras',
    matchKeywords: ['libro de obras', 'plantilla'],
    loadBlob: async () => {
      const { buildLibroObrasDocxBlob } = await import('./libroObrasExports');
      return buildLibroObrasDocxBlob(blankLibro);
    },
  });

  // 10. TESTIGOS FOTOGRÁFICOS
  const testigoDataMod = await import('./testigosValuacionData');
  items.push({
    id: 'mod-testigo-pdf',
    title: 'Testigo Fotográfico de Valuación PDVSA (PDF)',
    code: 'PDVSA-VAL-6.2.4',
    filename: testigoDataMod.buildTestigoPdfFilename('6.2.4', 'TANQUE 23-07', '17'),
    format: 'pdf',
    moduleGroup: 'Testigos Fotográficos',
    matchKeywords: ['testigo', 'valuacion'],
    primaryForKeywords: ['testigos fotograficos', 'valuaciones'],
    loadBlob: async () => {
      const { buildTestigoValuacionPdfBlob } = await import('./testigosValuacionDocx');
      return buildTestigoValuacionPdfBlob({
        form: testigoDataMod.createInitialTestigoFormState(),
        photos: { antes: null, durante: null, despues: null },
        logos: {
          contratistaDataUrl:
            safeLoadLogo(testigoDataMod.TESTIGO_LOGO_CONTRATISTA_KEY) ||
            testigoDataMod.DEFAULT_CONTRATISTA_LOGO_DATA_URL,
          pdvsaDataUrl: safeLoadLogo(testigoDataMod.TESTIGO_LOGO_PDVSA_KEY),
        },
      });
    },
  });
  items.push({
    id: 'mod-testigo-docx',
    title: 'Testigo Fotográfico de Valuación PDVSA (Word)',
    code: 'PDVSA-VAL-6.2.4',
    filename: testigoDataMod.buildTestigoDocxFilename('6.2.4', 'TANQUE 23-07', '17'),
    format: 'docx',
    moduleGroup: 'Testigos Fotográficos',
    matchKeywords: ['testigo', 'valuacion'],
    loadBlob: async () => {
      const { buildTestigoValuacionDocxBlob } = await import('./testigosValuacionDocx');
      return buildTestigoValuacionDocxBlob({
        form: testigoDataMod.createInitialTestigoFormState(),
        photos: { antes: null, durante: null, despues: null },
        logos: {
          contratistaDataUrl:
            safeLoadLogo(testigoDataMod.TESTIGO_LOGO_CONTRATISTA_KEY) ||
            testigoDataMod.DEFAULT_CONTRATISTA_LOGO_DATA_URL,
          pdvsaDataUrl: safeLoadLogo(testigoDataMod.TESTIGO_LOGO_PDVSA_KEY),
        },
      });
    },
  });

  // 11. CIERRE T23-07
  try {
    const { loadCierreT2307State } = await import('../data/cierreT2307Data');
    const cierreState = loadCierreT2307State();
    const cierreDate =
      cierreState.minuta.issueDateYmd || cierreState.minuta.dateYmd || todayYmd;
    const minutaCode = cierreState.minuta.documentCode || 'MIN-SGM-653-T2307';
    const informeCode = cierreState.drainReport.documentCode || 'INF-SGM-653-DF-T2307';

    items.push({
      id: 'mod-cierre-minuta-pdf',
      title: 'Minuta de Cierre Mecánico — T 23-07 (PDF)',
      code: minutaCode,
      filename: `Minuta_Cierre_T2307_${cierreDate}.pdf`,
      format: 'pdf',
      moduleGroup: 'Cierre T23-07 (Minuta + Reportaje)',
      matchKeywords: ['cierre t23-07', 'cierre t 23-07', 'minuta cierre', 'drenaje'],
      primaryForKeywords: ['cierre t23-07'],
      loadBlob: async () => (await import('./cierreT2307PdfExport')).buildMinutaCierreT2307PdfBlob(cierreState),
    });
    items.push({
      id: 'mod-cierre-minuta-docx',
      title: 'Minuta de Cierre Mecánico — T 23-07 (Word)',
      code: minutaCode,
      filename: `Minuta_Cierre_T2307_${cierreDate}.docx`,
      format: 'docx',
      moduleGroup: 'Cierre T23-07 (Minuta + Reportaje)',
      matchKeywords: ['cierre t23-07', 'minuta cierre'],
      loadBlob: async () => (await import('./cierreT2307DocxExport')).buildMinutaCierreT2307DocxBlob(cierreState),
    });
    items.push({
      id: 'mod-cierre-checklist-pdf',
      title: 'Checklist Verificación 15 Puntos — T 23-07 (PDF)',
      code: `CHK-${minutaCode}`,
      filename: `Checklist_15Pts_T2307_${cierreDate}.pdf`,
      format: 'pdf',
      moduleGroup: 'Cierre T23-07 (Minuta + Reportaje)',
      matchKeywords: ['cierre t23-07', 'checklist'],
      loadBlob: async () => (await import('./cierreT2307PdfExport')).buildChecklistCierreT2307PdfBlob(cierreState),
    });
    items.push({
      id: 'mod-cierre-checklist-docx',
      title: 'Checklist Verificación 15 Puntos — T 23-07 (Word)',
      code: `CHK-${minutaCode}`,
      filename: `Checklist_15Pts_T2307_${cierreDate}.docx`,
      format: 'docx',
      moduleGroup: 'Cierre T23-07 (Minuta + Reportaje)',
      matchKeywords: ['cierre t23-07', 'checklist'],
      loadBlob: async () => (await import('./cierreT2307DocxExport')).buildChecklistCierreT2307DocxBlob(cierreState),
    });
    items.push({
      id: 'mod-cierre-drenaje-pdf',
      title: 'Informe Drenaje de Techo Ø 6" — T 23-07 (PDF)',
      code: informeCode,
      filename: `Informe_Drenaje_T2307_${cierreDate}.pdf`,
      format: 'pdf',
      moduleGroup: 'Cierre T23-07 (Minuta + Reportaje)',
      matchKeywords: ['cierre t23-07', 'drenaje'],
      loadBlob: async () =>
        (await import('./cierreT2307PdfExport')).buildInformeDrenajeT2307PdfDoc(cierreState).output('blob'),
    });
    items.push({
      id: 'mod-cierre-drenaje-docx',
      title: 'Informe Drenaje de Techo Ø 6" — T 23-07 (Word)',
      code: informeCode,
      filename: `Informe_Drenaje_T2307_${cierreDate}.docx`,
      format: 'docx',
      moduleGroup: 'Cierre T23-07 (Minuta + Reportaje)',
      matchKeywords: ['cierre t23-07', 'drenaje'],
      loadBlob: async () => (await import('./cierreT2307DocxExport')).buildInformeDrenajeT2307DocxBlob(cierreState),
    });
  } catch {
    // ignore
  }

  // 12. MINUTA TÉCNICA T23-01
  try {
    const { loadMinutaT2301State } = await import('../data/minutaT2301Data');
    const m2301 = loadMinutaT2301State();
    const mDate = m2301.issueDateYmd || m2301.dateYmd || todayYmd;
    const mCode = m2301.documentCode || 'SGM-MIN-T2301-001';
    items.push({
      id: 'mod-minuta-t2301-pdf',
      title: 'Minuta Técnica de Alcance y Espuma (6.17.1) — T 23-01 (PDF)',
      code: mCode,
      filename: `MINUTA_TECNICA_T23-01_${mDate}.pdf`,
      format: 'pdf',
      moduleGroup: 'Minuta Técnica T23-01',
      matchKeywords: ['minuta tecnica', 't23-01', 'espuma', 'contraincendios'],
      primaryForKeywords: ['minuta tecnica t23-01', 'contraincendios t23-01'],
      loadBlob: async () => (await import('./minutaT2301Exports')).buildMinutaT2301PdfBlob(m2301),
    });
    items.push({
      id: 'mod-minuta-t2301-docx',
      title: 'Minuta Técnica de Alcance y Espuma (6.17.1) — T 23-01 (Word)',
      code: mCode,
      filename: `MINUTA_TECNICA_T23-01_${mDate}.docx`,
      format: 'docx',
      moduleGroup: 'Minuta Técnica T23-01',
      matchKeywords: ['minuta tecnica', 't23-01', 'espuma', 'contraincendios'],
      loadBlob: async () => (await import('./minutaT2301Exports')).buildMinutaT2301DocxBlob(m2301),
    });
  } catch {
    // ignore
  }

  // 13. INICIO MANTTO. API 653 (8 Tanques)
  try {
    const [{ loadInicioApi653Store }, { TANK_INFO }] = await Promise.all([
      import('../data/inicioApi653Data'),
      import('../data/activitiesData'),
    ]);
    const inicioStore = loadInicioApi653Store();
    const tankIds = Object.keys(inicioStore.tanks) as TankId[];
    tankIds.forEach((tankId, idx) => {
      const rec = inicioStore.tanks[tankId];
      if (!rec) return;
      const tankLabel = TANK_INFO[tankId]?.displayCode ?? tankId;
      items.push({
        id: `mod-inicio-${tankId}-order-pdf`,
        title: `Orden de Inicio API 653 — ${tankLabel} (PDF)`,
        code: rec.orderCode,
        filename: `${rec.orderCode}_${tankId}.pdf`,
        format: 'pdf',
        moduleGroup: 'Inicio Mantto. API 653 (8 Tanques)',
        matchKeywords: ['inicio mantto', 'inicio api 653', 'arranque', tankId.toLowerCase()],
        primaryForKeywords: idx === 0 ? ['inicio mantto'] : undefined,
        loadBlob: async () => (await import('./inicioApi653Exports')).buildInicioOrderPdfDoc(rec).output('blob'),
      });
      items.push({
        id: `mod-inicio-${tankId}-minuta-pdf`,
        title: `Minuta de Inicio API 653 — ${tankLabel} (PDF)`,
        code: rec.minutaCode,
        filename: `${rec.minutaCode}_${tankId}.pdf`,
        format: 'pdf',
        moduleGroup: 'Inicio Mantto. API 653 (8 Tanques)',
        matchKeywords: ['inicio mantto', 'inicio api 653', tankId.toLowerCase()],
        loadBlob: async () => (await import('./inicioApi653Exports')).buildInicioMinutaPdfDoc(rec).output('blob'),
      });
      items.push({
        id: `mod-inicio-${tankId}-checklist-pdf`,
        title: `Checklist de Arranque API 653 — ${tankLabel} (PDF)`,
        code: rec.checklistCode,
        filename: `${rec.checklistCode}_${tankId}.pdf`,
        format: 'pdf',
        moduleGroup: 'Inicio Mantto. API 653 (8 Tanques)',
        matchKeywords: ['inicio mantto', 'inicio api 653', tankId.toLowerCase()],
        loadBlob: async () => (await import('./inicioApi653Exports')).buildInicioChecklistPdfDoc(rec).output('blob'),
      });
      items.push({
        id: `mod-inicio-${tankId}-report-pdf`,
        title: `Informe Preliminar API 653 — ${tankLabel} (PDF)`,
        code: rec.reportCode,
        filename: `${rec.reportCode}_${tankId}.pdf`,
        format: 'pdf',
        moduleGroup: 'Inicio Mantto. API 653 (8 Tanques)',
        matchKeywords: ['inicio mantto', 'inicio api 653', tankId.toLowerCase()],
        loadBlob: async () =>
          (await import('./inicioApi653Exports')).buildInicioPreliminaryReportPdfDoc(rec).output('blob'),
      });
      items.push({
        id: `mod-inicio-${tankId}-order-docx`,
        title: `Orden de Inicio API 653 — ${tankLabel} (Word)`,
        code: rec.orderCode,
        filename: `${rec.orderCode}_${tankId}.docx`,
        format: 'docx',
        moduleGroup: 'Inicio Mantto. API 653 (8 Tanques)',
        matchKeywords: ['inicio mantto', 'inicio api 653', tankId.toLowerCase()],
        loadBlob: async () => (await import('./inicioApi653Exports')).buildInicioDocxBlob('order', rec),
      });
    });
  } catch {
    // ignore
  }

  // 14. TRAZABILIDAD & REPORTES DIARIOS CORRECTIVOS
  items.push({
    id: 'mod-trace-pdf',
    title: 'Reporte Consolidado de Trazabilidad y Avances (PDF)',
    code: 'SGM-TRZ-001',
    filename: `Trazabilidad_Consolidada_${todayYmd}.pdf`,
    format: 'pdf',
    moduleGroup: 'Reportes e Historial',
    matchKeywords: ['trazabilidad', 'reportes', 'historial', 'correctivo'],
    loadBlob: async () => {
      const [traceMod, corrMod] = await Promise.all([
        import('./consolidatedTraceabilityReport'),
        import('./correctiveReportsHistory'),
      ]);
      const traceMeta = traceMod.loadTraceabilityMeta();
      const traceData = traceMod.buildConsolidatedTraceabilityData(
        corrMod.loadCorrectiveReportsHistory(),
        'Todos'
      );
      return traceMod.buildConsolidatedTraceabilityPdfDoc(traceData, traceMeta).output('blob');
    },
  });
  items.push({
    id: 'mod-trace-docx',
    title: 'Reporte Consolidado de Trazabilidad y Avances (Word)',
    code: 'SGM-TRZ-001',
    filename: `Trazabilidad_Consolidada_${todayYmd}.docx`,
    format: 'docx',
    moduleGroup: 'Reportes e Historial',
    matchKeywords: ['trazabilidad', 'reportes', 'historial', 'correctivo'],
    loadBlob: async () => {
      const [traceMod, corrMod] = await Promise.all([
        import('./consolidatedTraceabilityReport'),
        import('./correctiveReportsHistory'),
      ]);
      const traceMeta = traceMod.loadTraceabilityMeta();
      const traceData = traceMod.buildConsolidatedTraceabilityData(
        corrMod.loadCorrectiveReportsHistory(),
        'Todos'
      );
      return traceMod.buildConsolidatedTraceabilityDocxBlob(traceData, traceMeta);
    },
  });

  const { loadCorrectiveReportsHistory } = await import('./correctiveReportsHistory');
  const correctiveReports = loadCorrectiveReportsHistory();
  if (correctiveReports.length > 0) {
    items.push({
      id: 'mod-corr-consol-pdf',
      title: 'Informe Consolidado Correctivo y Testigos (PDF)',
      code: 'SGM-CORR-CONS',
      filename: `Consolidado_Correctivo_${todayYmd}.pdf`,
      format: 'pdf',
      moduleGroup: 'Reportes e Historial',
      matchKeywords: ['correctivo', 'reportes', 'testigos'],
      loadBlob: async () => {
        const { generateConsolidatedCorrectivePdfBlob } = await import('./correctiveConsolidatedExport');
        return generateConsolidatedCorrectivePdfBlob({
          scopeAsset: 'Todos',
          reports: correctiveReports,
          workOrders,
          archetypes,
          fieldStateMap,
          photos: [],
        });
      },
    });
    items.push({
      id: 'mod-corr-consol-docx',
      title: 'Informe Consolidado Correctivo y Testigos (Word)',
      code: 'SGM-CORR-CONS',
      filename: `Consolidado_Correctivo_${todayYmd}.docx`,
      format: 'docx',
      moduleGroup: 'Reportes e Historial',
      matchKeywords: ['correctivo', 'reportes', 'testigos'],
      loadBlob: async () => {
        const { generateConsolidatedCorrectiveDocxBlob } = await import('./correctiveConsolidatedExport');
        return generateConsolidatedCorrectiveDocxBlob({
          scopeAsset: 'Todos',
          reports: correctiveReports,
          workOrders,
          archetypes,
          fieldStateMap,
          photos: [],
        });
      },
    });

    correctiveReports.slice(0, 6).forEach((rep) => {
      items.push({
        id: `mod-corr-${rep.id}-pdf`,
        title: `${rep.reportTitle || 'Reporte Diario'} — ${rep.code} (PDF)`,
        code: rep.code,
        filename: `${rep.code}_${rep.dateYmd}.pdf`,
        format: 'pdf',
        moduleGroup: 'Reportes e Historial',
        matchKeywords: ['reportes', 'correctivo', rep.asset.toLowerCase()],
        loadBlob: async () =>
          (await import('./correctiveReportsHistory')).generateCorrectiveReportPdfBlob(rep),
      });
      items.push({
        id: `mod-corr-${rep.id}-docx`,
        title: `${rep.reportTitle || 'Reporte Diario'} — ${rep.code} (Word)`,
        code: rep.code,
        filename: `${rep.code}_${rep.dateYmd}.docx`,
        format: 'docx',
        moduleGroup: 'Reportes e Historial',
        matchKeywords: ['reportes', 'correctivo', rep.asset.toLowerCase()],
        loadBlob: async () =>
          (await import('./correctiveConsolidatedExport')).generateCorrectiveSingleDocxBlob(rep),
      });
    });
  }

  // 15. PRUEBAS HIDROSTÁTICAS PTS
  const { loadHydrostaticReports } = await import('./hydrostaticTestReports');
  const ptsReports = loadHydrostaticReports();
  ptsReports.slice(0, 6).forEach((rec) => {
    items.push({
      id: `mod-pts-${rec.id}-pdf`,
      title: `Prueba Hidrostática PTS — ${rec.tankDisplayCode} (PDF)`,
      code: rec.reportCode || rec.ptsCode,
      filename: `${(rec.reportCode || rec.ptsCode).replace(/[^a-zA-Z0-9_-]/g, '_')}.pdf`,
      format: 'pdf',
      moduleGroup: 'Reportes e Historial',
      matchKeywords: ['hidrostatica', 'pts', 'reportes'],
      loadBlob: async () =>
        (await import('./hydrostaticTestReports')).generateHydrostaticReportPdfBlob(rec),
    });
    items.push({
      id: `mod-pts-${rec.id}-docx`,
      title: `Prueba Hidrostática PTS — ${rec.tankDisplayCode} (Word)`,
      code: rec.reportCode || rec.ptsCode,
      filename: `${(rec.reportCode || rec.ptsCode).replace(/[^a-zA-Z0-9_-]/g, '_')}.docx`,
      format: 'docx',
      moduleGroup: 'Reportes e Historial',
      matchKeywords: ['hidrostatica', 'pts', 'reportes'],
      loadBlob: async () =>
        (await import('./hydrostaticTestReports')).generateHydrostaticReportDocxBlob(rec),
    });
  });

  // 16. FORMATOS OPERACIONALES GUARDADOS
  const { OPERATIONAL_FORMATS_META, loadOperationalPackages } = await import('./operationalFormatsData');
  const opPackages = loadOperationalPackages();
  opPackages.slice(0, 2).forEach((pkg) => {
    OPERATIONAL_FORMAT_IDS.forEach((fmtId) => {
      const meta = OPERATIONAL_FORMATS_META[fmtId];
      if (!meta) return;
      items.push({
        id: `mod-fmt-${pkg.id}-${fmtId}-pdf`,
        title: `${meta.title} — ${pkg.tank} (PDF)`,
        code: `${meta.code}-${pkg.correlative}`,
        filename: `${meta.code}_${pkg.tank}_${pkg.correlative}.pdf`,
        format: 'pdf',
        moduleGroup: 'Norma API 653 y Formatos',
        matchKeywords: ['formatos', 'operacionales', 'siaho', 'ir-s'],
        loadBlob: async () =>
          (await (await import('./operationalFormatsData')).buildOperationalFormatPdfBlob(pkg, fmtId)).blob,
      });
    });
  });

  // 17. QA/QC REPORTES GUARDADOS
  qaReports.slice(0, 8).forEach((qa) => {
    const wo = workOrders.find((w) => w.otCode === qa.otCode);
    const arch = wo ? archetypes.find((a) => a.code === wo.archetypeCode) : undefined;
    if (!wo || !arch) return;
    items.push({
      id: `mod-qa-${qa.otCode}`,
      title: `Reporte QA/QC — ${qa.otCode} (${wo.tank})`,
      code: qa.reportCode || qa.otCode,
      filename: `Reporte_QAQC_${qa.otCode}.pdf`,
      format: 'pdf',
      moduleGroup: 'Seguimiento y Progreso',
      matchKeywords: ['qa/qc', 'calidad', 'seguimiento', wo.otCode.toLowerCase()],
      loadBlob: async () => {
        const [{ generateQaQualityReportPdfBlob }, { EMPTY_ORDER_STATE }] = await Promise.all([
          import('./qaReportPdf'),
          import('../types/fieldState'),
        ]);
        return generateQaQualityReportPdfBlob({
          workOrder: wo,
          archetype: arch,
          orderState: fieldStateMap[wo.otCode] ?? EMPTY_ORDER_STATE,
          reportRecord: qa,
          tankApi653Record: tankApi653Evaluations[wo.tank],
        });
      },
    });
  });

  // 18. CHARLAS DIARIAS SIHO / SIAHO
  const sihoTalks = readLocalJsonArray<{
    id: string;
    topicId: string;
    title: string;
    topicCode: string;
    talkDateYmd: string;
  }>('sgm_siaho_daily_talks_v1');
  if (sihoTalks.length === 0) {
    // Check via lazy import so we match the real storage key automatically
    const { SIAHO_DAILY_TOPIC_CATALOG, loadSiahoDailyTalks } = await import('./siahoDailyTalks');
    loadSiahoDailyTalks().slice(0, 8).forEach((log, idx) => {
      const topic =
        SIAHO_DAILY_TOPIC_CATALOG.find((t) => t.id === log.topicId) ??
        SIAHO_DAILY_TOPIC_CATALOG[0];
      if (!topic) return;
      items.push({
        id: `mod-siho-${log.id}`,
        title: `Charla Diaria SIHO — ${log.title}`,
        code: log.topicCode || 'SIHO-5MIN',
        filename: `Charla_SIHO_${log.talkDateYmd}_${log.topicCode}.pdf`,
        format: 'pdf',
        moduleGroup: 'Charlas Diarias SIHO',
        matchKeywords: ['siho', 'siaho', 'charla', 'seguridad y salud'],
        primaryForKeywords: idx === 0 ? ['charlas diarias siho', 'seguridad y salud'] : undefined,
        loadBlob: async () =>
          (await import('./siahoDailyTalks')).generateSihoDailyTalkPdfBlob({
            topic,
            dateYmd: log.talkDateYmd,
            log,
          }),
      });
    });
  }

  return items;
}

export function matchCatalogDocsForModule(
  catalog: ModuleGeneratedDocDescriptor[],
  moduleTitle: string
): ModuleGeneratedDocDescriptor[] {
  const normTitle = normalizeText(moduleTitle || '');
  if (!normTitle) return catalog.slice(0, 8);

  const primary = catalog.filter((item) =>
    (item.primaryForKeywords ?? []).some((kw) => normTitle.includes(normalizeText(kw)))
  );
  const secondary = catalog.filter(
    (item) =>
      !primary.includes(item) &&
      (normalizeText(item.moduleGroup) === normTitle ||
        item.matchKeywords.some((kw) => normTitle.includes(normalizeText(kw))))
  );

  return [...primary, ...secondary];
}

export function findDefaultDocForModule(
  catalog: ModuleGeneratedDocDescriptor[],
  moduleTitle: string
): ModuleGeneratedDocDescriptor | null {
  const normTitle = normalizeText(moduleTitle || '');
  if (!normTitle) return null;

  const exactPrimary = catalog.find((item) =>
    (item.primaryForKeywords ?? []).some((kw) => normTitle.includes(normalizeText(kw)))
  );
  if (exactPrimary) return exactPrimary;

  const exactGroup = catalog.find((item) => normalizeText(item.moduleGroup) === normTitle);
  if (exactGroup) return exactGroup;

  return null;
}

export function getMimeForModuleDoc(doc: ModuleGeneratedDocDescriptor): string {
  return inferMimeFromFilename(
    doc.filename,
    doc.format === 'pdf'
      ? 'application/pdf'
      : doc.format === 'docx'
        ? 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
        : doc.format === 'xlsx'
          ? 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
          : 'text/csv'
  );
}
