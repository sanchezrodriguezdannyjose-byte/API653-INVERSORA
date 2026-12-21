import {
  AlignmentType,
  BorderStyle,
  Document,
  Footer,
  Header,
  ImageRun,
  Packer,
  PageNumber,
  Paragraph,
  ShadingType,
  Table,
  TableCell,
  TableRow,
  TextRun,
  VerticalAlign,
  WidthType,
} from 'docx';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { INSTITUTIONAL_META, TANK_INFO, TankId } from '../data/activitiesData';
import {
  cleanControlledText,
  drawControlledDocHeader,
  drawControlledSectionHeading,
  drawControlledSignatureStrip,
  formatControlledDateSlash,
  stampControlledDocPaginationAndFooter,
} from './controlledDocPdfHeader';
import { loadOtPhotoEvidencesForPdf } from './evidenceStorage';
import { OFFICIAL_LOGO_ASPECT_RATIO, OFFICIAL_LOGO_PNG_BASE64 } from './officialLogoBase64';
import { dataUrlToUint8Array } from './testigosValuacionData';
import { emitLocalStoreChanged } from './cloudSyncBus';

export type FormatCategoryId = 'seguridad' | 'inspeccion' | 'recubrimientos' | 'mantenimiento';

export type OperationalFormatId =
  | 'IR-S-04'
  | 'IR-S-17'
  | 'CERT-EC'
  | 'PI-02-09-01'
  | 'PI-02-03-01'
  | 'PI-02-02-01'
  | 'API653-ASENT'
  | 'PDVSA-O201'
  | 'SAP-PM'
  | 'PSSR';

export type SectionIndicatorState = 'completado' | 'alerta' | 'pendiente';
export type PackageLifecycleStatus = 'Borrador' | 'En Proceso' | 'Con Alerta' | 'Completado';

export interface FormatCategoryMeta {
  id: FormatCategoryId;
  label: string;
  shortLabel: string;
  norma: string;
  formatIds: OperationalFormatId[];
}

export interface OperationalFormatMeta {
  id: OperationalFormatId;
  categoryId: FormatCategoryId;
  code: string;
  title: string;
  shortTitle: string;
  norma: string;
}

export const FORMAT_CATEGORIES: FormatCategoryMeta[] = [
  {
    id: 'seguridad',
    label: 'Seguridad (IR-S)',
    shortLabel: 'Seguridad',
    norma: 'PDVSA IR-S-04 / IR-S-17 / OSHA 1910.146',
    formatIds: ['IR-S-04', 'IR-S-17', 'CERT-EC'],
  },
  {
    id: 'inspeccion',
    label: 'Inspección (API 653 / PI)',
    shortLabel: 'Inspección',
    norma: 'API 653 / PDVSA PI-02-09-01 / PI-02-03-01 / PI-02-02-01',
    formatIds: ['PI-02-09-01', 'PI-02-03-01', 'PI-02-02-01', 'API653-ASENT'],
  },
  {
    id: 'recubrimientos',
    label: 'Recubrimientos (O-201)',
    shortLabel: 'Recubrimientos',
    norma: 'PDVSA O-201 / SSPC-SP10 / NACE SP0188',
    formatIds: ['PDVSA-O201'],
  },
  {
    id: 'mantenimiento',
    label: 'Mantenimiento (SAP PM / Cierre)',
    shortLabel: 'Mantenimiento',
    norma: 'SAP PM / API 653 / PSSR',
    formatIds: ['SAP-PM', 'PSSR'],
  },
];

export const OPERATIONAL_FORMATS_META: Record<OperationalFormatId, OperationalFormatMeta> = {
  'IR-S-04': {
    id: 'IR-S-04',
    categoryId: 'seguridad',
    code: 'IR-S-04',
    title: 'Permiso de Trabajo Frío / Caliente',
    shortTitle: 'Permiso IR-S-04',
    norma: 'PDVSA IR-S-04',
  },
  'IR-S-17': {
    id: 'IR-S-17',
    categoryId: 'seguridad',
    code: 'IR-S-17',
    title: 'Análisis de Riesgos en el Trabajo (ART)',
    shortTitle: 'ART IR-S-17',
    norma: 'PDVSA IR-S-17',
  },
  'CERT-EC': {
    id: 'CERT-EC',
    categoryId: 'seguridad',
    code: 'CERT-EC',
    title: 'Certificado de Entrada a Espacio Confinado',
    shortTitle: 'Espacio Confinado',
    norma: 'PDVSA IR-S-04 / API 2015 / OSHA 1910.146',
  },
  'PI-02-09-01': {
    id: 'PI-02-09-01',
    categoryId: 'inspeccion',
    code: 'PI-02-09-01',
    title: 'Inspección en Marcha',
    shortTitle: 'Insp. Marcha',
    norma: 'PDVSA PI-02-09-01 / API 653 Secc. 6.3',
  },
  'PI-02-03-01': {
    id: 'PI-02-03-01',
    categoryId: 'inspeccion',
    code: 'PI-02-03-01',
    title: 'Espesores por Ultrasonido',
    shortTitle: 'Ultrasonido UT',
    norma: 'PDVSA PI-02-03-01 / API 653 Secc. 4.3',
  },
  'PI-02-02-01': {
    id: 'PI-02-02-01',
    categoryId: 'inspeccion',
    code: 'PI-02-02-01 / PI-06-06-02',
    title: 'END y Soldadura (MT / PT / Vacío / Calificación)',
    shortTitle: 'END y Soldadura',
    norma: 'PDVSA PI-02-02-01 / PI-06-06-02 / ASME IX',
  },
  'API653-ASENT': {
    id: 'API653-ASENT',
    categoryId: 'inspeccion',
    code: 'API 653 Anexo B',
    title: 'Asentamiento y Verticalidad',
    shortTitle: 'Asent. y Verticalidad',
    norma: 'API 653 Anexo B / Secc. 10.5',
  },
  'PDVSA-O201': {
    id: 'PDVSA-O201',
    categoryId: 'recubrimientos',
    code: 'PDVSA O-201',
    title: 'Control de Preparación de Superficie y Recubrimientos',
    shortTitle: 'Recubrimientos O-201',
    norma: 'PDVSA O-201 / SSPC-SP10 / ISO 8502-6',
  },
  'SAP-PM': {
    id: 'SAP-PM',
    categoryId: 'mantenimiento',
    code: 'SAP PM',
    title: 'Aviso y Orden de Trabajo (SAP PM)',
    shortTitle: 'Aviso / OT SAP PM',
    norma: 'SAP PM / Control Operacional API 653',
  },
  PSSR: {
    id: 'PSSR',
    categoryId: 'mantenimiento',
    code: 'PSSR',
    title: 'Lista de Verificación de Entrega y Puesta en Servicio / Pre-Arranque',
    shortTitle: 'Cierre PSSR',
    norma: 'PDVSA SI-S-20 / API 653 Secc. 13',
  },
};

export interface ArtTemplateOption {
  id: string;
  label: string;
  actividad: string;
  peligros: string;
  controles: string;
  epp: string;
}

export const ART_PREDEFINED_TEMPLATES: ArtTemplateOption[] = [
  {
    id: 'apertura_manhole',
    label: '1. Apertura Manhole y Remoción de Lodos',
    actividad: 'Desenervado, bloqueo SAS, apertura de boca de visita 24 pulg y extracción de lodos',
    peligros: 'Atmósfera inflamable (LEL > 0 %), presencia de H2S, deficiencia O2, contacto con hidrocarburos',
    controles: 'Aislamiento con discos ciegos SAS, lavado vapor/agua, monitoreo continuo O2/LEL/H2S/CO, ventilación forzada, vigía dedicado',
    epp: 'Braga ignífuga, respirador cartucho vapores orgánicos/H2S o SCBA, guantes nitrilo, botas seguridad, arnés rescate',
  },
  {
    id: 'izaje_andamios',
    label: '2. Izaje de Cargas y Trabajo en Altura / Andamios',
    actividad: 'Armado de andamios certificados y maniobra de izaje de láminas/accesorios en techo',
    peligros: 'Caída a distinto nivel, caída de objetos, volcamiento o falla de eslingas, viento > 32 km/h',
    controles: 'Certificado de andamio verde, delimitación zona de exclusión, inspección pre-uso de grúa/eslingas, doble cabo de vida 100 %',
    epp: 'Arnés cuerpo completo doble eslinga con absorbedor, casco con barboquejo, lentes seguridad, guantes vaqueta',
  },
  {
    id: 'corte_soldadura',
    label: '3. Corte y Soldadura en Caliente (SMAW / FCAW)',
    actividad: 'Corte oxiacetilénico y soldadura de parche/fondo/envolvente en láminas API 650/653',
    peligros: 'Chispas/ignición de vapores, radiación arco eléctrico, humos metálicos, electrocución, quemaduras',
    controles: 'Prueba de explosividad LEL = 0 %, manta ignífuga, extintor PQS 20 lb a 3 m, observador de fuego 30 min post-trabajo, puesta a tierra',
    epp: 'Careta soldar filtro #10-12, delantal y mangas cuero, guantes caña larga, respirador humos P100, botas dieléctricas',
  },
  {
    id: 'sandblasting_pintura',
    label: '4. Sandblasting y Pintura Industrial (PDVSA O-201)',
    actividad: 'Limpieza abrasiva a metal casi blanco SSPC-SP10 y aplicación epóxica/poliuretano',
    peligros: 'Proyección abrasivo alta presión, polvo sílice/pintura, vapores solventes, energía estática',
    controles: 'Válvula hombre-muerto en boquilla, acoples con guayas de seguridad, tierra en tolva, control Delta T >= 3 C y HR <= 85 %',
    epp: 'Escafandra chorreado con aire respirable grado D, braga tyvek/cuero, protección auditiva doble, guantes químicos',
  },
  {
    id: 'inspeccion_end',
    label: '5. Inspección END (UT / MT / PT / Vacío / Asentamiento)',
    actividad: 'Medición de espesores UT, partículas magnéticas, líquidos penetrantes, caja de vacío y topografía',
    peligros: 'Posturas forzadas, resbalones en techo/fondo, exposición a solventes penetrantes, trabajo cerca de bordes',
    controles: 'Iluminación 24 V anti-explosiva, limpieza previa de cordones, ventilación si usa aerosoles, línea de vida en techo',
    epp: 'Casco, lentes, guantes nitrilo/mecánicos, mascarilla vapores orgánicos, botas antideslizantes',
  },
];

export interface FormatSectionStatus {
  id: string;
  title: string;
  state: SectionIndicatorState;
  summary: string;
}

export interface IrS04Data {
  numeroPermiso: string;
  tipoTrabajo: 'Frio' | 'Caliente' | 'Altura' | 'Excavacion';
  fechaEmision: string;
  horaInicio: string;
  horaFin: string;
  ubicacionExacta: string;
  descripcionActividad: string;
  bloqueoSasAplicado: boolean;
  desgasificadoVerificado: boolean;
  extintorDisponible: boolean;
  areaDelimitada: boolean;
  emisorNombre: string;
  ejecutorNombre: string;
  custodioSiahoNombre: string;
  o2Pct: string;
  lelPct: string;
  h2sPpm: string;
  observaciones: string;
}

export interface IrS17Data {
  numeroArt: string;
  templateId: string;
  actividad: string;
  secuenciaPasos: string;
  peligrosIdentificados: string;
  medidasControl: string;
  eppRequerido: string;
  trabajadoresNotificados: string;
  supervisorFirma: string;
  siahoFirma: string;
}

export interface CertEcData {
  numeroCertificado: string;
  espacioDesignado: string;
  ventilacionActiva: boolean;
  iluminacion24V: boolean;
  vigiaAsignado: string;
  rescateDisponible: boolean;
  o2Pct: string;
  lelPct: string;
  h2sPpm: string;
  coPpm: string;
  horaMedicion: string;
  entrantesAutorizados: string;
  observaciones: string;
}

export interface Pi020901Data {
  numeroInspeccion: string;
  estadoOperativo: 'En Servicio' | 'Fuera de Servicio / Parada';
  cimentacionAnillo: 'Conforme' | 'Con Observacion' | 'Critico';
  cuerpoEnvolvente: 'Conforme' | 'Con Observacion' | 'Critico';
  techoDrenajes: 'Conforme' | 'Con Observacion' | 'Critico';
  boquillasValvulas: 'Conforme' | 'Con Observacion' | 'Critico';
  sistemaPuestaTierra: 'Conforme' | 'Con Observacion' | 'Critico';
  observacionesHallazgos: string;
  inspectorApiNombre: string;
}

export interface Pi020301Data {
  numeroReporte: string;
  equipoUltrasonido: string;
  diametroFt: string;
  alturaLiquidoFt: string;
  gravedadEspecifica: string;
  esfuerzoAdmisiblePsi: string;
  eficienciaJunta: string;
  espesorNominalMm: string;
  espesorMedidoMinMm: string;
  tasaCorrosionMmAno: string;
  puntosMedidos: string;
  inspectorEndNombre: string;
}

export interface Pi020201Data {
  numeroReporte: string;
  metodoEnd: 'Particulas Magneticas (MT)' | 'Liquidos Penetrantes (PT)' | 'Caja de Vacio' | 'Radiografia (RT)';
  juntasEvaluadas: string;
  juntasAceptadas: string;
  juntasRechazadas: string;
  codigoSoldador: string;
  wpsAplicado: string;
  consumibleSoldadura: string;
  criterioAceptacion: string;
  observaciones: string;
  inspectorEndNombre: string;
}

export interface Api653AsentData {
  numeroEstudio: string;
  instrumentoTopografico: string;
  numeroEstaciones: string;
  alturaTanqueMm: string;
  longitudArcoLFt: string;
  esfuerzoFPsi: string;
  moduloEPsi: string;
  asentamientoMedidoMm: string;
  desviacionVerticalMm: string;
  evaluacionPandeo: 'Apto para Servicio' | 'Requiere Renivelacion' | 'Critico';
  observaciones: string;
  responsableTecnico: string;
}

export interface PdvsaO201Data {
  numeroControl: string;
  elementoPintado: string;
  gradoPreparacion: 'SSPC-SP10 Metal Casi Blanco' | 'SSPC-SP6 Comercial' | 'SSPC-SP11 Herramienta Mecanica';
  tempSustratoC: string;
  tempRocioC: string;
  humedadRelativaPct: string;
  perfilAnclajeMils: string;
  clorurosPpm: string;
  sistemaRecubrimiento: string;
  espesorSecoDftMils: string;
  pruebaHolidayPass: boolean;
  inspectorNaceNombre: string;
}

export interface SapPmData {
  numeroAviso: string;
  numeroOrdenSap: string;
  ubicacionTecnica: string;
  claseOrden: 'PM02 Preventivo' | 'PM03 Parada Mayor' | 'PM01 Inspección';
  puestoTrabajo: string;
  hhPlanificadas: string;
  hhReales: string;
  materialesConsumidos: string;
  descripcionTrabajos: string;
  cierreTecnicoTeco: boolean;
  planificadorNombre: string;
}

export interface PssrData {
  numeroActa: string;
  equipoVerificado: string;
  pruebaHidrostaticaOk: boolean;
  retiroDiscosCiegosOk: boolean;
  puestaTierraSiahoOk: boolean;
  instrumentacionValvulasOk: boolean;
  dossierQaQcCompleto: boolean;
  capacitacionOperadoresOk: boolean;
  pendientesMenor: string;
  aprobadoOperaciones: string;
  aprobadoSiaho: string;
  aprobadoMantenimiento: string;
}

export interface OperationalFormatPackage {
  id: string;
  tank: TankId;
  correlative: string;
  linkedOtCode: string;
  packageTitle: string;
  createdAt: string;
  updatedAt: string;
  irS04: IrS04Data;
  irS17: IrS17Data;
  certEc: CertEcData;
  pi020901: Pi020901Data;
  pi020301: Pi020301Data;
  pi020201: Pi020201Data;
  api653Asent: Api653AsentData;
  pdvsaO201: PdvsaO201Data;
  sapPm: SapPmData;
  pssr: PssrData;
}

const STORAGE_KEY = 'sgm_api653_operational_formats_v1';

const TANK_BASE_DIMS: Record<TankId, { diamFt: string; altFt: string; altMm: string; grav: string }> =
  (() => {
    const map = {} as Record<TankId, { diamFt: string; altFt: string; altMm: string; grav: string }>;
    INSTITUTIONAL_META.tanques.forEach((tankId) => {
      const info = TANK_INFO[tankId];
      map[tankId] = {
        diamFt: (info.diameterM / 0.3048).toFixed(2),
        altFt: (info.heightM / 0.3048).toFixed(2),
        altMm: String(Math.round(info.heightM * 1000)),
        grav: info.fuelType === 'Gasolina' ? '0.74' : info.fuelType === 'Diésel' ? '0.85' : '0.88',
      };
    });
    return map;
  })();

export function createDefaultPackage(
  tank: TankId,
  correlative: string,
  linkedOtCode?: string
): OperationalFormatPackage {
  const now = new Date().toISOString();
  const ymd = now.slice(0, 10);
  const dims = TANK_BASE_DIMS[tank];
  const info = TANK_INFO[tank];
  const tpl = ART_PREDEFINED_TEMPLATES[0];
  const otFallback = linkedOtCode || `OT-${tank.replace('T-', '')}-P01`;

  return {
    id: `PKG_${tank}_${correlative}_${Date.now()}`,
    tank,
    correlative,
    linkedOtCode: otFallback,
    packageTitle: `Paquete Operativo Integral ${tank} · ${correlative}`,
    createdAt: now,
    updatedAt: now,
    irS04: {
      numeroPermiso: `PT-${tank.replace('T-', '')}-001`,
      tipoTrabajo: 'Frio',
      fechaEmision: ymd,
      horaInicio: '07:00',
      horaFin: '15:00',
      ubicacionExacta: `Patio de Tanques · Activo ${tank}`,
      descripcionActividad: 'Apertura, saneamiento, inspección API 653 y trabajos mecánicos programados',
      bloqueoSasAplicado: true,
      desgasificadoVerificado: true,
      extintorDisponible: true,
      areaDelimitada: true,
      emisorNombre: 'Custodio de Planta',
      ejecutorNombre: 'Ing. Residente Mecánico',
      custodioSiahoNombre: 'Inspector SIAHO',
      o2Pct: '20.9',
      lelPct: '0',
      h2sPpm: '0',
      observaciones: 'Cumplir verificación atmosférica al inicio de jornada y tras cada pausa.',
    },
    irS17: {
      numeroArt: `ART-${tank.replace('T-', '')}-001`,
      templateId: tpl.id,
      actividad: tpl.actividad,
      secuenciaPasos: '1. Verificar bloqueo SAS y PT\n2. Medir gases O2/LEL/H2S/CO\n3. Ejecutar tarea según procedimiento\n4. Orden y limpieza al cierre',
      peligrosIdentificados: tpl.peligros,
      medidasControl: tpl.controles,
      eppRequerido: tpl.epp,
      trabajadoresNotificados: 'Cuadrilla Multidisciplinaria (Soldadura / Mecánica / QA-QC)',
      supervisorFirma: 'Supervisor de Frente',
      siahoFirma: 'Inspector SIAHO',
    },
    certEc: {
      numeroCertificado: `EC-${tank.replace('T-', '')}-001`,
      espacioDesignado: `Interior Tanque ${tank} (Fondo / Envolvente)`,
      ventilacionActiva: true,
      iluminacion24V: true,
      vigiaAsignado: 'Vigía SIAHO Certificado',
      rescateDisponible: true,
      o2Pct: '20.9',
      lelPct: '0',
      h2sPpm: '0',
      coPpm: '0',
      horaMedicion: '07:15',
      entrantesAutorizados: 'Inspector API 653, Ayudante END, Mecánico Limpieza',
      observaciones: 'Registro horario de atmósfera obligatorio mientras haya personal adentro.',
    },
    pi020901: {
      numeroInspeccion: `PI09-${tank.replace('T-', '')}-001`,
      estadoOperativo: 'Fuera de Servicio / Parada',
      cimentacionAnillo: 'Conforme',
      cuerpoEnvolvente: 'Conforme',
      techoDrenajes: 'Conforme',
      boquillasValvulas: 'Conforme',
      sistemaPuestaTierra: 'Conforme',
      observacionesHallazgos: 'Anillo de concreto, soldaduras visibles y puesta a tierra verificadas sin anomalías críticas.',
      inspectorApiNombre: 'Inspector Certificado API 653',
    },
    pi020301: {
      numeroReporte: `UT-${tank.replace('T-', '')}-001`,
      equipoUltrasonido: 'Olympus 38DL Plus · Palpador D790 5 MHz',
      diametroFt: dims.diamFt,
      alturaLiquidoFt: dims.altFt,
      gravedadEspecifica: dims.grav,
      esfuerzoAdmisiblePsi: '23200',
      eficienciaJunta: '0.85',
      espesorNominalMm: '12.70',
      espesorMedidoMinMm: '11.85',
      tasaCorrosionMmAno: '0.08',
      puntosMedidos: `Anillos + Fondo + Techo ${info.roofType} (${info.fuelType}) · 120 puntos grilla`,
      inspectorEndNombre: 'Inspector END Nivel II UT',
    },
    pi020201: {
      numeroReporte: `END-${tank.replace('T-', '')}-001`,
      metodoEnd: 'Particulas Magneticas (MT)',
      juntasEvaluadas: '24',
      juntasAceptadas: '24',
      juntasRechazadas: '0',
      codigoSoldador: 'ASME IX S-04',
      wpsAplicado: 'WPS-API650-SMAW-01',
      consumibleSoldadura: 'E7018 1/8 pulg',
      criterioAceptacion: 'Cero fisuras, cero porosidades lineales, cero socavado > 0.4 mm',
      observaciones: 'Juntas piso-envolvente y parches evaluados al 100 % con resultado satisfactorio.',
      inspectorEndNombre: 'Inspector END Nivel II MT/PT',
    },
    api653Asent: {
      numeroEstudio: `ASENT-${tank.replace('T-', '')}-001`,
      instrumentoTopografico: 'Estación Total Calibrada / Nivel Óptico',
      numeroEstaciones: '16',
      alturaTanqueMm: dims.altMm,
      longitudArcoLFt: '23.56',
      esfuerzoFPsi: '23200',
      moduloEPsi: '29000000',
      asentamientoMedidoMm: '8.5',
      desviacionVerticalMm: '18.0',
      evaluacionPandeo: 'Apto para Servicio',
      observaciones: 'Lecturas perimetrales de asentamiento uniforme y plomada dentro de tolerancia API 653.',
      responsableTecnico: 'Topógrafo / Ing. API 653',
    },
    pdvsaO201: {
      numeroControl: `O201-${tank.replace('T-', '')}-001`,
      elementoPintado: `Envolvente Exterior y Fondo Interior ${tank}`,
      gradoPreparacion: 'SSPC-SP10 Metal Casi Blanco',
      tempSustratoC: '34.5',
      tempRocioC: '24.0',
      humedadRelativaPct: '68',
      perfilAnclajeMils: '2.6',
      clorurosPpm: '12',
      sistemaRecubrimiento: 'Primer Epóxico Rico en Zinc + Epóxico Poliamida + Poliuretano',
      espesorSecoDftMils: '11.5',
      pruebaHolidayPass: true,
      inspectorNaceNombre: 'Inspector Recubrimientos NACE / O-201',
    },
    sapPm: {
      numeroAviso: `AV-${tank.replace('T-', '')}-2026`,
      numeroOrdenSap: otFallback,
      ubicacionTecnica: `INV-EXP-PATIO-${tank}`,
      claseOrden: 'PM03 Parada Mayor',
      puestoTrabajo: 'MEC-TANQUES-01',
      hhPlanificadas: '240',
      hhReales: '0',
      materialesConsumidos: 'Electrodos E7018, discos corte/desbaste, abrasivo granalla, epóxico O-201',
      descripcionTrabajos: 'Ejecución de alcance mecánico, inspección API 653 y recubrimiento según EDT.',
      cierreTecnicoTeco: false,
      planificadorNombre: INSTITUTIONAL_META.planificador,
    },
    pssr: {
      numeroActa: `PSSR-${tank.replace('T-', '')}-001`,
      equipoVerificado: `Tanque Cilíndrico Vertical ${tank}`,
      pruebaHidrostaticaOk: false,
      retiroDiscosCiegosOk: false,
      puestaTierraSiahoOk: true,
      instrumentacionValvulasOk: false,
      dossierQaQcCompleto: false,
      capacitacionOperadoresOk: false,
      pendientesMenor: 'Completar prueba hidrostática y retiro final de discos ciegos SAS para firma PSSR.',
      aprobadoOperaciones: '',
      aprobadoSiaho: '',
      aprobadoMantenimiento: '',
    },
  };
}

function buildSeedOperationalPackages(): OperationalFormatPackage[] {
  return INSTITUTIONAL_META.tanques.map((tank) => {
    const code = tank.replace('T-', '');
    return createDefaultPackage(tank, `PKG-${code}-001`, `OT-${code}-P01`);
  });
}

export function loadOperationalPackages(): OperationalFormatPackage[] {
  if (typeof window === 'undefined') {
    return buildSeedOperationalPackages();
  }
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      const seed = buildSeedOperationalPackages();
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(seed));
      return seed;
    }
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed) && parsed.length > 0) {
      const validSet = new Set<string>(INSTITUTIONAL_META.tanques);
      const validExisting = (parsed as OperationalFormatPackage[]).filter((p) =>
        validSet.has(p.tank)
      );
      if (validExisting.length > 0) {
        const normalizedExisting = validExisting.map((p) => {
          const currentPlanner = p.sapPm?.planificadorNombre?.trim();
          if (!currentPlanner || currentPlanner === 'Planificador SAP PM') {
            return {
              ...p,
              sapPm: {
                ...p.sapPm,
                planificadorNombre: INSTITUTIONAL_META.planificador,
              },
            };
          }
          return p;
        });
        const covered = new Set(normalizedExisting.map((p) => p.tank));
        const missing = buildSeedOperationalPackages().filter((p) => !covered.has(p.tank));
        return [...normalizedExisting, ...missing];
      }
    }
  } catch {
    // fallback below
  }
  return buildSeedOperationalPackages();
}

export function saveOperationalPackages(packages: OperationalFormatPackage[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(packages));
    emitLocalStoreChanged('operational_formats');
  } catch {
    // ignore storage quota
  }
}

function num(val: string, fallback = 0): number {
  const n = Number(val);
  return Number.isFinite(n) ? n : fallback;
}

export function computeUtCalculations(data: Pi020301Data) {
  const D = Math.max(1, num(data.diametroFt, 100));
  const H = Math.max(2, num(data.alturaLiquidoFt, 40));
  const G = Math.max(0.5, num(data.gravedadEspecifica, 0.88));
  const S = Math.max(1000, num(data.esfuerzoAdmisiblePsi, 23200));
  const E = Math.min(1, Math.max(0.5, num(data.eficienciaJunta, 0.85)));
  const tMinIn = (2.6 * D * (H - 1) * G) / (S * E);
  const tMinMm = tMinIn * 25.4;
  const tActualMm = Math.max(0, num(data.espesorMedidoMinMm, 0));
  const cr = Math.max(0.01, num(data.tasaCorrosionMmAno, 0.08));
  const vidaRemanenteAnos = (tActualMm - tMinMm) / cr;

  return {
    tMinMm: Number(tMinMm.toFixed(2)),
    tActualMm: Number(tActualMm.toFixed(2)),
    vidaRemanenteAnos: Number(vidaRemanenteAnos.toFixed(1)),
    cumpleEspesor: tActualMm >= tMinMm,
    formulaPlain:
      't_min = (2.6 * D * (H - 1) * G) / (S * E)  |  Vida_Remanente = (t_actual - t_min) / Tasa_Corrosion',
  };
}

export function computeAsentamientoCalculations(data: Api653AsentData) {
  const L = Math.max(1, num(data.longitudArcoLFt, 23.56));
  const f = Math.max(1000, num(data.esfuerzoFPsi, 23200));
  const E = Math.max(1000000, num(data.moduloEPsi, 29000000));
  const altMm = Math.max(1000, num(data.alturaTanqueMm, 12192));
  const Hft = altMm / 304.8;
  const sMaxIn = (L * L * f) / (2 * E * Math.max(1, Hft));
  const sMaxMm = sMaxIn * 25.4;
  const maxVerticalMm = Math.min(127, altMm / 100);
  const sMedidoMm = Math.max(0, num(data.asentamientoMedidoMm, 0));
  const vMedidoMm = Math.max(0, num(data.desviacionVerticalMm, 0));

  return {
    sMaxMm: Number(sMaxMm.toFixed(2)),
    maxVerticalMm: Number(maxVerticalMm.toFixed(1)),
    cumpleAsentamiento: sMedidoMm <= sMaxMm,
    cumpleVerticalidad: vMedidoMm <= maxVerticalMm,
    formulaPlain:
      'S_max = (L^2 * f) / (2 * E * H)  |  Verticalidad <= H / 100 (max 127 mm)',
  };
}

export function computeCoatingCalculations(data: PdvsaO201Data) {
  const tSust = num(data.tempSustratoC, 0);
  const tRocio = num(data.tempRocioC, 0);
  const deltaT = Number((tSust - tRocio).toFixed(1));
  const hr = num(data.humedadRelativaPct, 100);
  const perfil = num(data.perfilAnclajeMils, 0);
  const cloruros = num(data.clorurosPpm, 999);

  const okDeltaT = deltaT >= 3;
  const okHr = hr <= 85;
  const okPerfil = perfil >= 2.0 && perfil <= 3.5;
  const okCloruros = cloruros < 25;

  return {
    deltaT,
    okDeltaT,
    okHr,
    okPerfil,
    okCloruros,
    allAmbientOk: okDeltaT && okHr && okPerfil && okCloruros && data.pruebaHolidayPass,
    formulaPlain:
      'Delta_T = T_sustrato - T_rocio >= 3 C  |  HR <= 85 %  |  Perfil Testex: 2.0 a 3.5 mils  |  Cloruros: < 25 ppm',
  };
}

export function evaluateFormatSections(
  pkg: OperationalFormatPackage,
  formatId: OperationalFormatId
): FormatSectionStatus[] {
  switch (formatId) {
    case 'IR-S-04': {
      const d = pkg.irS04;
      const o2 = num(d.o2Pct, 0);
      const lel = num(d.lelPct, 100);
      const h2s = num(d.h2sPpm, 100);
      const atmOk = o2 >= 19.5 && o2 <= 23.5 && lel === 0 && h2s < 1;
      const sasOk = d.bloqueoSasAplicado && d.desgasificadoVerificado && d.extintorDisponible && d.areaDelimitada;
      const firmasOk = Boolean(d.emisorNombre.trim() && d.ejecutorNombre.trim() && d.custodioSiahoNombre.trim());
      return [
        {
          id: 'datos',
          title: '1. Datos del Permiso y Alcance',
          state: d.numeroPermiso.trim() && d.descripcionActividad.trim() ? 'completado' : 'pendiente',
          summary: `${d.tipoTrabajo} · ${d.numeroPermiso || 'Sin número'}`,
        },
        {
          id: 'atmosfera',
          title: '2. Pruebas de Gases y Aislamiento SAS',
          state: atmOk && sasOk ? 'completado' : 'alerta',
          summary: atmOk
            ? `O2 ${d.o2Pct} % | LEL ${d.lelPct} % | H2S ${d.h2sPpm} ppm`
            : 'Fuera de rango seguro o bloqueo SAS incompleto',
        },
        {
          id: 'firmas',
          title: '3. Autorización Emisor / Ejecutor / SIAHO',
          state: firmasOk ? 'completado' : 'pendiente',
          summary: firmasOk ? '3 responsables registrados' : 'Faltan responsables de firma',
        },
      ];
    }

    case 'IR-S-17': {
      const d = pkg.irS17;
      return [
        {
          id: 'plantilla',
          title: '1. Plantilla y Descripción de Tarea',
          state: d.actividad.trim() && d.secuenciaPasos.trim() ? 'completado' : 'pendiente',
          summary: ART_PREDEFINED_TEMPLATES.find((t) => t.id === d.templateId)?.label || 'Personalizado',
        },
        {
          id: 'peligros',
          title: '2. Peligros, Controles y EPP Específico',
          state:
            d.peligrosIdentificados.trim() && d.medidasControl.trim() && d.eppRequerido.trim()
              ? 'completado'
              : 'alerta',
          summary: d.medidasControl.trim() ? 'Controles y EPP documentados' : 'Completar controles de riesgo',
        },
        {
          id: 'validacion',
          title: '3. Divulgación a Cuadrilla y Validación',
          state:
            d.trabajadoresNotificados.trim() && d.supervisorFirma.trim() && d.siahoFirma.trim()
              ? 'completado'
              : 'pendiente',
          summary: d.supervisorFirma || 'Pendiente firma',
        },
      ];
    }

    case 'CERT-EC': {
      const d = pkg.certEc;
      const o2 = num(d.o2Pct, 0);
      const lel = num(d.lelPct, 100);
      const h2s = num(d.h2sPpm, 100);
      const co = num(d.coPpm, 100);
      const atmOk = o2 >= 19.5 && o2 <= 23.5 && lel === 0 && h2s < 1 && co < 25;
      const reqOk = d.ventilacionActiva && d.iluminacion24V && d.rescateDisponible && Boolean(d.vigiaAsignado.trim());
      return [
        {
          id: 'condiciones',
          title: '1. Ventilación, Iluminación 24 V y Rescate',
          state: reqOk ? 'completado' : 'alerta',
          summary: reqOk ? `Vigía: ${d.vigiaAsignado}` : 'Falta requisito crítico de espacio confinado',
        },
        {
          id: 'gases',
          title: '2. Monitoreo Atmosférico (O2 / LEL / H2S / CO)',
          state: atmOk ? 'completado' : 'alerta',
          summary: atmOk
            ? `O2 ${d.o2Pct}% | LEL ${d.lelPct}% | H2S ${d.h2sPpm} ppm | CO ${d.coPpm} ppm`
            : 'ALERTA: Atmósfera fuera de límites permitidos',
        },
        {
          id: 'entrantes',
          title: '3. Registro de Entrantes Autorizados',
          state: d.entrantesAutorizados.trim() ? 'completado' : 'pendiente',
          summary: d.horaMedicion ? `Última lectura ${d.horaMedicion}` : 'Pendiente hora',
        },
      ];
    }

    case 'PI-02-09-01': {
      const d = pkg.pi020901;
      const items = [
        d.cimentacionAnillo,
        d.cuerpoEnvolvente,
        d.techoDrenajes,
        d.boquillasValvulas,
        d.sistemaPuestaTierra,
      ];
      const hasCritico = items.includes('Critico');
      const hasObs = items.includes('Con Observacion');
      return [
        {
          id: 'identificacion',
          title: '1. Condición Operativa del Activo',
          state: d.numeroInspeccion.trim() ? 'completado' : 'pendiente',
          summary: d.estadoOperativo,
        },
        {
          id: 'componentes',
          title: '2. Evaluación Estructural y Accesorios',
          state: hasCritico ? 'alerta' : hasObs ? 'alerta' : 'completado',
          summary: hasCritico
            ? 'Hallazgo CRÍTICO detectado'
            : hasObs
            ? 'Con observaciones por atender'
            : '5/5 sistemas conformes',
        },
        {
          id: 'cierre',
          title: '3. Hallazgos e Inspector API 653',
          state: d.inspectorApiNombre.trim() && d.observacionesHallazgos.trim() ? 'completado' : 'pendiente',
          summary: d.inspectorApiNombre || 'Pendiente firma inspector',
        },
      ];
    }

    case 'PI-02-03-01': {
      const d = pkg.pi020301;
      const calc = computeUtCalculations(d);
      return [
        {
          id: 'parametros',
          title: '1. Parámetros de Diseño API 653 (D, H, G, S, E)',
          state: num(d.diametroFt) > 0 && num(d.esfuerzoAdmisiblePsi) > 0 ? 'completado' : 'pendiente',
          summary: `D=${d.diametroFt} ft · H=${d.alturaLiquidoFt} ft · G=${d.gravedadEspecifica}`,
        },
        {
          id: 'calculo',
          title: '2. Lecturas UT, t_min y Vida Remanente',
          state: calc.cumpleEspesor ? 'completado' : 'alerta',
          summary: `t_actual ${calc.tActualMm} mm vs t_min ${calc.tMinMm} mm · Vida ${calc.vidaRemanenteAnos} años`,
        },
        {
          id: 'equipo',
          title: '3. Equipo Calibrado e Inspector Nivel II',
          state: d.equipoUltrasonido.trim() && d.inspectorEndNombre.trim() ? 'completado' : 'pendiente',
          summary: d.equipoUltrasonido || 'Pendiente equipo UT',
        },
      ];
    }

    case 'PI-02-02-01': {
      const d = pkg.pi020201;
      const rej = num(d.juntasRechazadas, 0);
      return [
        {
          id: 'metodo',
          title: '1. Método END, WPS y Consumible',
          state: d.wpsAplicado.trim() && d.consumibleSoldadura.trim() ? 'completado' : 'pendiente',
          summary: `${d.metodoEnd} · ${d.wpsAplicado}`,
        },
        {
          id: 'resultados',
          title: '2. Conteo de Juntas Evaluadas y Rechazos',
          state: rej > 0 ? 'alerta' : num(d.juntasEvaluadas) > 0 ? 'completado' : 'pendiente',
          summary: `${d.juntasAceptadas}/${d.juntasEvaluadas} aceptadas · ${rej} rechazadas`,
        },
        {
          id: 'criterio',
          title: '3. Estampa Soldador e Inspector Nivel II',
          state: d.codigoSoldador.trim() && d.inspectorEndNombre.trim() ? 'completado' : 'pendiente',
          summary: `${d.codigoSoldador || 'Sin estampa'} · ${d.inspectorEndNombre || 'Sin inspector'}`,
        },
      ];
    }

    case 'API653-ASENT': {
      const d = pkg.api653Asent;
      const calc = computeAsentamientoCalculations(d);
      const okAll = calc.cumpleAsentamiento && calc.cumpleVerticalidad && d.evaluacionPandeo === 'Apto para Servicio';
      return [
        {
          id: 'levantamiento',
          title: '1. Instrumentación y Estaciones Topográficas',
          state: d.instrumentoTopografico.trim() && num(d.numeroEstaciones) > 0 ? 'completado' : 'pendiente',
          summary: `${d.numeroEstaciones} estaciones · ${d.instrumentoTopografico}`,
        },
        {
          id: 'tolerancias',
          title: '2. Cálculo S_max y Verticalidad <= H / 100',
          state: okAll ? 'completado' : 'alerta',
          summary: `Asent. ${d.asentamientoMedidoMm}/${calc.sMaxMm} mm · Vert. ${d.desviacionVerticalMm}/${calc.maxVerticalMm} mm`,
        },
        {
          id: 'dictamen',
          title: '3. Dictamen Estructural y Responsable',
          state: d.responsableTecnico.trim() ? 'completado' : 'pendiente',
          summary: d.evaluacionPandeo,
        },
      ];
    }

    case 'PDVSA-O201': {
      const d = pkg.pdvsaO201;
      const calc = computeCoatingCalculations(d);
      return [
        {
          id: 'ambiente',
          title: '1. Condiciones Ambientales (Delta_T >= 3 C y HR <= 85 %)',
          state: calc.okDeltaT && calc.okHr ? 'completado' : 'alerta',
          summary: `Delta_T=${calc.deltaT} C · HR=${d.humedadRelativaPct} %`,
        },
        {
          id: 'superficie',
          title: '2. Perfil Testex, Cloruros y Preparación',
          state: calc.okPerfil && calc.okCloruros ? 'completado' : 'alerta',
          summary: `${d.perfilAnclajeMils} mils · Cloruros ${d.clorurosPpm} ppm`,
        },
        {
          id: 'pelicula',
          title: '3. Espesor Seco DFT y Holiday Test',
          state: d.pruebaHolidayPass && num(d.espesorSecoDftMils) > 0 && d.inspectorNaceNombre.trim() ? 'completado' : 'alerta',
          summary: `DFT ${d.espesorSecoDftMils} mils · Holiday ${d.pruebaHolidayPass ? 'APROBADO' : 'RECHAZADO'}`,
        },
      ];
    }

    case 'SAP-PM': {
      const d = pkg.sapPm;
      return [
        {
          id: 'cabecera',
          title: '1. Aviso, Orden SAP PM y Ubicación Técnica',
          state: d.numeroAviso.trim() && d.numeroOrdenSap.trim() ? 'completado' : 'pendiente',
          summary: `${d.numeroOrdenSap} · ${d.claseOrden}`,
        },
        {
          id: 'recursos',
          title: '2. Horas Hombre (HH) y Materiales Consumidos',
          state: d.materialesConsumidos.trim() && num(d.hhPlanificadas) > 0 ? 'completado' : 'pendiente',
          summary: `Plan ${d.hhPlanificadas} HH · Real ${d.hhReales} HH`,
        },
        {
          id: 'cierre',
          title: '3. Notificación Final y Cierre Técnico TECO',
          state: d.cierreTecnicoTeco ? 'completado' : 'pendiente',
          summary: d.cierreTecnicoTeco ? 'Orden con estatus TECO' : 'Abierta en ejecución',
        },
      ];
    }

    case 'PSSR': {
      const d = pkg.pssr;
      const checks = [
        d.pruebaHidrostaticaOk,
        d.retiroDiscosCiegosOk,
        d.puestaTierraSiahoOk,
        d.instrumentacionValvulasOk,
        d.dossierQaQcCompleto,
        d.capacitacionOperadoresOk,
      ];
      const countOk = checks.filter(Boolean).length;
      const allSigned = Boolean(
        d.aprobadoOperaciones.trim() && d.aprobadoSiaho.trim() && d.aprobadoMantenimiento.trim()
      );
      return [
        {
          id: 'verificacion',
          title: '1. Checklist Pre-Arranque PSSR (6 Puntos Críticos)',
          state: countOk === 6 ? 'completado' : countOk >= 3 ? 'pendiente' : 'alerta',
          summary: `${countOk}/6 requisitos verificados`,
        },
        {
          id: 'pendientes',
          title: '2. Lista de Pendientes Menores (Punch List)',
          state: d.pendientesMenor.trim() ? 'completado' : 'pendiente',
          summary: d.pendientesMenor ? 'Punch list documentado' : 'Sin observaciones',
        },
        {
          id: 'firmas',
          title: '3. Firmas de Entrega Operaciones / SIAHO / Mant.',
          state: allSigned ? 'completado' : 'pendiente',
          summary: allSigned ? '3/3 aprobaciones de entrega' : 'Faltan firmas de entrega',
        },
      ];
    }
  }
}

export function getFormatOverallState(
  pkg: OperationalFormatPackage,
  formatId: OperationalFormatId
): SectionIndicatorState {
  const sections = evaluateFormatSections(pkg, formatId);
  if (sections.some((s) => s.state === 'alerta')) return 'alerta';
  if (sections.every((s) => s.state === 'completado')) return 'completado';
  return 'pendiente';
}

export function computePackageStatus(pkg: OperationalFormatPackage): PackageLifecycleStatus {
  const allIds = Object.keys(OPERATIONAL_FORMATS_META) as OperationalFormatId[];
  const states = allIds.map((id) => getFormatOverallState(pkg, id));
  if (states.some((s) => s === 'alerta')) return 'Con Alerta';
  if (states.every((s) => s === 'completado')) return 'Completado';
  if (states.some((s) => s === 'completado')) return 'En Proceso';
  return 'Borrador';
}

export function buildFormatSummaryLines(
  pkg: OperationalFormatPackage,
  formatId: OperationalFormatId
): Array<[string, string]> {
  switch (formatId) {
    case 'IR-S-04':
      return [
        ['Nro. Permiso', pkg.irS04.numeroPermiso],
        ['Tipo de Trabajo', pkg.irS04.tipoTrabajo],
        ['Fecha / Horario', `${pkg.irS04.fechaEmision} (${pkg.irS04.horaInicio} a ${pkg.irS04.horaFin})`],
        ['Ubicación', pkg.irS04.ubicacionExacta],
        ['Gases (O2 / LEL / H2S)', `${pkg.irS04.o2Pct} % / ${pkg.irS04.lelPct} % / ${pkg.irS04.h2sPpm} ppm`],
        ['Bloqueo SAS / Desgasificado', `${pkg.irS04.bloqueoSasAplicado ? 'SI' : 'NO'} / ${pkg.irS04.desgasificadoVerificado ? 'SI' : 'NO'}`],
        ['Extintor / Área Delimitada', `${pkg.irS04.extintorDisponible ? 'SI' : 'NO'} / ${pkg.irS04.areaDelimitada ? 'SI' : 'NO'}`],
        ['Responsables', `Emisor: ${pkg.irS04.emisorNombre} | Ejecutor: ${pkg.irS04.ejecutorNombre} | SIAHO: ${pkg.irS04.custodioSiahoNombre}`],
        ['Actividad', pkg.irS04.descripcionActividad],
        ['Observaciones', pkg.irS04.observaciones],
      ];
    case 'IR-S-17':
      return [
        ['Nro. ART', pkg.irS17.numeroArt],
        ['Actividad', pkg.irS17.actividad],
        ['Secuencia de Pasos', pkg.irS17.secuenciaPasos],
        ['Peligros Identificados', pkg.irS17.peligrosIdentificados],
        ['Medidas de Control', pkg.irS17.medidasControl],
        ['EPP Requerido', pkg.irS17.eppRequerido],
        ['Personal Notificado', pkg.irS17.trabajadoresNotificados],
        ['Validación', `Supervisor: ${pkg.irS17.supervisorFirma} | SIAHO: ${pkg.irS17.siahoFirma}`],
      ];
    case 'CERT-EC':
      return [
        ['Nro. Certificado', pkg.certEc.numeroCertificado],
        ['Espacio Confinado', pkg.certEc.espacioDesignado],
        ['Ventilación / Iluminación 24V / Rescate', `${pkg.certEc.ventilacionActiva ? 'SI' : 'NO'} / ${pkg.certEc.iluminacion24V ? 'SI' : 'NO'} / ${pkg.certEc.rescateDisponible ? 'SI' : 'NO'}`],
        ['Criterio Gases', 'O2: 19.5 % a 23.5 % | LEL: 0 % | H2S: < 1 ppm | CO: < 25 ppm'],
        ['Medición Real', `O2: ${pkg.certEc.o2Pct} % | LEL: ${pkg.certEc.lelPct} % | H2S: ${pkg.certEc.h2sPpm} ppm | CO: ${pkg.certEc.coPpm} ppm (${pkg.certEc.horaMedicion})`],
        ['Vigía Asignado', pkg.certEc.vigiaAsignado],
        ['Entrantes Autorizados', pkg.certEc.entrantesAutorizados],
        ['Observaciones', pkg.certEc.observaciones],
      ];
    case 'PI-02-09-01':
      return [
        ['Nro. Inspección', pkg.pi020901.numeroInspeccion],
        ['Estado Operativo', pkg.pi020901.estadoOperativo],
        ['Cimentación y Anillo', pkg.pi020901.cimentacionAnillo],
        ['Cuerpo / Envolvente', pkg.pi020901.cuerpoEnvolvente],
        ['Techo y Drenajes', pkg.pi020901.techoDrenajes],
        ['Boquillas y Válvulas', pkg.pi020901.boquillasValvulas],
        ['Puesta a Tierra', pkg.pi020901.sistemaPuestaTierra],
        ['Inspector API 653', pkg.pi020901.inspectorApiNombre],
        ['Hallazgos', pkg.pi020901.observacionesHallazgos],
      ];
    case 'PI-02-03-01': {
      const calc = computeUtCalculations(pkg.pi020301);
      return [
        ['Nro. Reporte UT', pkg.pi020301.numeroReporte],
        ['Equipo / Palpador', pkg.pi020301.equipoUltrasonido],
        ['Fórmula API 653', calc.formulaPlain],
        ['Variables', `D=${pkg.pi020301.diametroFt} ft | H=${pkg.pi020301.alturaLiquidoFt} ft | G=${pkg.pi020301.gravedadEspecifica} | S=${pkg.pi020301.esfuerzoAdmisiblePsi} psi | E=${pkg.pi020301.eficienciaJunta}`],
        ['Espesor Mínimo Calculado (t_min)', `${calc.tMinMm} mm`],
        ['Espesor Mínimo Medido (t_actual)', `${calc.tActualMm} mm (Nominal: ${pkg.pi020301.espesorNominalMm} mm)`],
        ['Tasa de Corrosión / Vida Remanente', `${pkg.pi020301.tasaCorrosionMmAno} mm/año | ${calc.vidaRemanenteAnos} años`],
        ['Resultado Estructural', calc.cumpleEspesor ? 'CUMPLE (t_actual >= t_min)' : 'ALERTA (Espesor por debajo de t_min)'],
        ['Puntos Medidos / Inspector', `${pkg.pi020301.puntosMedidos} | ${pkg.pi020301.inspectorEndNombre}`],
      ];
    }
    case 'PI-02-02-01':
      return [
        ['Nro. Reporte END', pkg.pi020201.numeroReporte],
        ['Método Aplicado', pkg.pi020201.metodoEnd],
        ['WPS / Consumible / Soldador', `${pkg.pi020201.wpsAplicado} | ${pkg.pi020201.consumibleSoldadura} | ${pkg.pi020201.codigoSoldador}`],
        ['Juntas Evaluadas / Aceptadas / Rechazadas', `${pkg.pi020201.juntasEvaluadas} / ${pkg.pi020201.juntasAceptadas} / ${pkg.pi020201.juntasRechazadas}`],
        ['Criterio de Aceptación', pkg.pi020201.criterioAceptacion],
        ['Inspector END Nivel II', pkg.pi020201.inspectorEndNombre],
        ['Observaciones', pkg.pi020201.observaciones],
      ];
    case 'API653-ASENT': {
      const calc = computeAsentamientoCalculations(pkg.api653Asent);
      return [
        ['Nro. Estudio', pkg.api653Asent.numeroEstudio],
        ['Instrumento / Estaciones', `${pkg.api653Asent.instrumentoTopografico} (${pkg.api653Asent.numeroEstaciones} estaciones)`],
        ['Fórmula API 653', calc.formulaPlain],
        ['Asentamiento Medido vs S_max', `${pkg.api653Asent.asentamientoMedidoMm} mm vs ${calc.sMaxMm} mm (${calc.cumpleAsentamiento ? 'CUMPLE' : 'EXCEDE'})`],
        ['Verticalidad Medida vs Límite', `${pkg.api653Asent.desviacionVerticalMm} mm vs ${calc.maxVerticalMm} mm (${calc.cumpleVerticalidad ? 'CUMPLE' : 'EXCEDE'})`],
        ['Evaluación Pandeo / Dictamen', pkg.api653Asent.evaluacionPandeo],
        ['Responsable Técnico', pkg.api653Asent.responsableTecnico],
        ['Observaciones', pkg.api653Asent.observaciones],
      ];
    }
    case 'PDVSA-O201': {
      const calc = computeCoatingCalculations(pkg.pdvsaO201);
      return [
        ['Nro. Control O-201', pkg.pdvsaO201.numeroControl],
        ['Elemento / Preparación', `${pkg.pdvsaO201.elementoPintado} | ${pkg.pdvsaO201.gradoPreparacion}`],
        ['Criterio Ambiental O-201', calc.formulaPlain],
        ['T_sustrato / T_rocio / Delta_T', `${pkg.pdvsaO201.tempSustratoC} C / ${pkg.pdvsaO201.tempRocioC} C / Delta_T = ${calc.deltaT} C (${calc.okDeltaT ? 'CUMPLE' : 'ALERTA'})`],
        ['Humedad Relativa HR', `${pkg.pdvsaO201.humedadRelativaPct} % (${calc.okHr ? 'CUMPLE <= 85 %' : 'ALERTA'})`],
        ['Perfil Anclaje / Cloruros', `${pkg.pdvsaO201.perfilAnclajeMils} mils / ${pkg.pdvsaO201.clorurosPpm} ppm`],
        ['Sistema / DFT / Holiday', `${pkg.pdvsaO201.sistemaRecubrimiento} | DFT: ${pkg.pdvsaO201.espesorSecoDftMils} mils | Holiday: ${pkg.pdvsaO201.pruebaHolidayPass ? 'APROBADO' : 'RECHAZADO'}`],
        ['Inspector Recubrimientos', pkg.pdvsaO201.inspectorNaceNombre],
      ];
    }
    case 'SAP-PM':
      return [
        ['Aviso / Orden SAP PM', `${pkg.sapPm.numeroAviso} / ${pkg.sapPm.numeroOrdenSap}`],
        ['Ubicación Técnica / Clase', `${pkg.sapPm.ubicacionTecnica} | ${pkg.sapPm.claseOrden}`],
        ['Puesto de Trabajo', pkg.sapPm.puestoTrabajo],
        ['HH Planificadas vs Reales', `${pkg.sapPm.hhPlanificadas} HH / ${pkg.sapPm.hhReales} HH`],
        ['Materiales Consumidos', pkg.sapPm.materialesConsumidos],
        ['Descripción Trabajos', pkg.sapPm.descripcionTrabajos],
        ['Estatus Cierre Técnico TECO', pkg.sapPm.cierreTecnicoTeco ? 'CERRADA (TECO)' : 'EN EJECUCION'],
        ['Planificador SAP PM', pkg.sapPm.planificadorNombre],
      ];
    case 'PSSR':
      return [
        ['Nro. Acta PSSR', pkg.pssr.numeroActa],
        ['Equipo Verificado', pkg.pssr.equipoVerificado],
        ['Prueba Hidrostática / Discos Ciegos', `${pkg.pssr.pruebaHidrostaticaOk ? 'SI' : 'PENDIENTE'} / ${pkg.pssr.retiroDiscosCiegosOk ? 'SI' : 'PENDIENTE'}`],
        ['Puesta a Tierra / Instrumentación', `${pkg.pssr.puestaTierraSiahoOk ? 'SI' : 'PENDIENTE'} / ${pkg.pssr.instrumentacionValvulasOk ? 'SI' : 'PENDIENTE'}`],
        ['Dossier QA-QC / Capacitación', `${pkg.pssr.dossierQaQcCompleto ? 'SI' : 'PENDIENTE'} / ${pkg.pssr.capacitacionOperadoresOk ? 'SI' : 'PENDIENTE'}`],
        ['Pendientes Menores (Punch List)', pkg.pssr.pendientesMenor],
        ['Aprobación Operaciones', pkg.pssr.aprobadoOperaciones || 'Pendiente'],
        ['Aprobación SIAHO / Mantenimiento', `${pkg.pssr.aprobadoSiaho || 'Pendiente'} / ${pkg.pssr.aprobadoMantenimiento || 'Pendiente'}`],
      ];
  }
}

export function buildFormatWhatsAppUrl(
  pkg: OperationalFormatPackage,
  formatId: OperationalFormatId
): string {
  const meta = OPERATIONAL_FORMATS_META[formatId];
  const sections = evaluateFormatSections(pkg, formatId);
  const overall = getFormatOverallState(pkg, formatId).toUpperCase();
  const rows = buildFormatSummaryLines(pkg, formatId)
    .slice(0, 6)
    .map(([k, v]) => `- ${k}: ${v}`)
    .join('\n');

  const text = [
    `PDVSA / SGM API 653 - ${meta.code}`,
    `Formato: ${meta.title}`,
    `Equipo: ${pkg.tank} | Paquete: ${pkg.correlative} | OT: ${pkg.linkedOtCode}`,
    `Estado Formato: ${overall} | Estado Paquete: ${computePackageStatus(pkg)}`,
    ``,
    rows,
    ``,
    `Secciones: ${sections.map((s) => `${s.title.split('.')[0]}=${s.state.toUpperCase()}`).join(', ')}`,
    `Sistema disenado por: Ing. Danny Jose Sanchez Rodriguez`,
  ].join('\n');

  return `https://wa.me/584241321731?text=${encodeURIComponent(text)}`;
}

export async function buildOperationalFormatPdfBlob(
  pkg: OperationalFormatPackage,
  formatId: OperationalFormatId
): Promise<{ blob: Blob; fileName: string }> {
  const meta = OPERATIONAL_FORMATS_META[formatId];
  const sections = evaluateFormatSections(pkg, formatId);
  const rows = buildFormatSummaryLines(pkg, formatId);
  const packageStatus = computePackageStatus(pkg);
  const formatState = getFormatOverallState(pkg, formatId).toUpperCase();

  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'letter',
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const marginX = 14;
  const contentW = pageWidth - marginX * 2;
  const issueDateYmd = (pkg.updatedAt || new Date().toISOString()).slice(0, 10);
  const issueDateLabel = formatControlledDateSlash(issueDateYmd);

  const headerOpts = {
    title: meta.title,
    subtitle: `Activo: ${pkg.tank} · OT: ${pkg.linkedOtCode} · Norma: ${meta.norma} · Correlativo: ${pkg.correlative}`,
    documentCode: meta.code,
    revision: '04',
    issueDateLabel,
    marginX,
  };

  const geom = drawControlledDocHeader(doc, headerOpts);
  const tableMargin = { top: geom.contentTopY, left: marginX, right: marginX, bottom: 18 };
  const redrawHeaderOnNewPage = (data: { pageNumber: number }) => {
    if (data.pageNumber > 1) {
      drawControlledDocHeader(doc, headerOpts, geom);
    }
  };

  const getLastY = (fallback: number) =>
    (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? fallback;

  // 1. DATOS GENERALES Y CONTROL DOCUMENTAL
  let y = drawControlledSectionHeading(
    doc,
    geom.contentTopY,
    '1. DATOS GENERALES Y CONTROL DOCUMENTAL',
    marginX,
    contentW
  );

  autoTable(doc, {
    startY: y,
    margin: tableMargin,
    theme: 'grid',
    styles: { fontSize: 7.8, cellPadding: 2.2, textColor: [15, 23, 42] },
    columnStyles: {
      0: { cellWidth: 36, fontStyle: 'bold', fillColor: [241, 245, 249], textColor: [30, 41, 59] },
      1: { cellWidth: contentW / 2 - 36 },
      2: { cellWidth: 36, fontStyle: 'bold', fillColor: [241, 245, 249], textColor: [30, 41, 59] },
      3: { cellWidth: contentW / 2 - 36 },
    },
    body: [
      ['Empresa Ejecutora:', INSTITUTIONAL_META.empresa, 'RIF:', INSTITUTIONAL_META.rif],
      ['Equipo Activo:', pkg.tank, 'Correlativo / Paquete:', pkg.correlative],
      ['OT Vinculada:', pkg.linkedOtCode, 'Estado Formato:', formatState],
      ['Estado Paquete:', packageStatus, 'Actualizado:', pkg.updatedAt.slice(0, 16).replace('T', ' ')],
      [
        'Planificación:',
        pkg.sapPm.planificadorNombre || INSTITUTIONAL_META.planificador,
        'Responsable Campo:',
        pkg.irS04.ejecutorNombre || 'Supervisor de Frente',
      ],
      ['Ubicación:', INSTITUTIONAL_META.planta, 'Norma Aplicable:', meta.norma],
    ].map((r) => r.map((v) => cleanControlledText(v))),
    didDrawPage: redrawHeaderOnNewPage,
  });

  // 2. VERIFICACIÓN POR SECCIONES DEL FORMATO
  y = getLastY(y + 30) + 5;
  if (y > pageHeight - 40) {
    doc.addPage();
    drawControlledDocHeader(doc, headerOpts, geom);
    y = geom.contentTopY;
  }
  y = drawControlledSectionHeading(
    doc,
    y,
    '2. VERIFICACIÓN POR SECCIONES DEL FORMATO',
    marginX,
    contentW
  );

  autoTable(doc, {
    startY: y,
    margin: tableMargin,
    theme: 'grid',
    styles: { fontSize: 7.7, cellPadding: 2.1, textColor: [15, 23, 42] },
    headStyles: { fillColor: [30, 41, 59], textColor: [255, 255, 255], fontStyle: 'bold', fontSize: 7.8 },
    head: [['Sección', 'Estado', 'Criterio / Resumen Técnico']],
    body: sections.map((s) => [
      cleanControlledText(s.title),
      cleanControlledText(s.state.toUpperCase()),
      cleanControlledText(s.summary),
    ]),
    didDrawPage: redrawHeaderOnNewPage,
  });

  // 3. PARÁMETROS DE CAMPO Y REGISTRO TÉCNICO
  y = getLastY(y + 28) + 5;
  if (y > pageHeight - 40) {
    doc.addPage();
    drawControlledDocHeader(doc, headerOpts, geom);
    y = geom.contentTopY;
  }
  y = drawControlledSectionHeading(
    doc,
    y,
    '3. PARÁMETROS DE CAMPO / CRITERIO TÉCNICO',
    marginX,
    contentW
  );

  autoTable(doc, {
    startY: y,
    margin: tableMargin,
    theme: 'grid',
    styles: { fontSize: 7.7, cellPadding: 2.1, overflow: 'linebreak', textColor: [15, 23, 42] },
    headStyles: { fillColor: [15, 55, 95], textColor: [255, 255, 255], fontStyle: 'bold', fontSize: 7.8 },
    columnStyles: {
      0: { cellWidth: 56, fontStyle: 'bold', fillColor: [248, 250, 252], textColor: [30, 41, 59] },
      1: { cellWidth: contentW - 56, textColor: [15, 23, 42] },
    },
    head: [['Parámetro de Campo / Criterio Técnico', 'Valor Registrado / Cálculo / Observación']],
    body: rows.map(([k, v]) => [cleanControlledText(k), cleanControlledText(v)]),
    didDrawPage: redrawHeaderOnNewPage,
  });

  // 4. REGISTRO FOTOGRÁFICO DE CAMPO
  const formatEvidenceKey = `FMT-${pkg.correlative}-${formatId}`;
  const fmtPhotos = await loadOtPhotoEvidencesForPdf(formatEvidenceKey);
  const otPhotos = fmtPhotos.length === 0 ? await loadOtPhotoEvidencesForPdf(pkg.linkedOtCode) : [];
  const photos = fmtPhotos.length > 0 ? fmtPhotos : otPhotos.slice(0, 2);

  if (photos.length > 0) {
    doc.addPage();
    drawControlledDocHeader(doc, headerOpts, geom);
    let yCursor = drawControlledSectionHeading(
      doc,
      geom.contentTopY,
      `4. REGISTRO FOTOGRÁFICO DE CAMPO — ${meta.code} (${pkg.tank})`,
      marginX,
      contentW
    );
    for (const p of photos.slice(0, 4)) {
      if (yCursor > pageHeight - 78) {
        doc.addPage();
        drawControlledDocHeader(doc, headerOpts, geom);
        yCursor = geom.contentTopY;
      }
      doc.setFontSize(8.0);
      doc.setFont('helvetica', 'bold');
      doc.setTextColor(15, 23, 42);
      doc.text(
        cleanControlledText(`${p.title} (${p.createdAt.slice(0, 16).replace('T', ' ')})`),
        marginX,
        yCursor + 3
      );
      yCursor += 5;
      try {
        const aspect = p.width > 0 && p.height > 0 ? p.height / p.width : 0.75;
        const imgW = 88;
        const imgH = Math.min(58, imgW * aspect);
        doc.addImage(p.dataUrl, 'JPEG', marginX, yCursor, imgW, imgH);
        yCursor += imgH + 7;
      } catch {
        yCursor += 6;
      }
    }
    y = yCursor;
  } else {
    y = getLastY(y + 20) + 6;
  }

  // 5. FIRMAS DE APROBACIÓN Y CONTROL
  if (y > pageHeight - 54) {
    doc.addPage();
    drawControlledDocHeader(doc, headerOpts, geom);
    y = geom.contentTopY;
  }
  const sigSectionTitle =
    photos.length > 0 ? '5. FIRMAS DE APROBACIÓN Y CONTROL' : '4. FIRMAS DE APROBACIÓN Y CONTROL';
  y = drawControlledSectionHeading(doc, y, sigSectionTitle, marginX, contentW);
  drawControlledSignatureStrip(doc, y, marginX, contentW, [
    {
      label: 'ELABORÓ / CAMPO',
      name: pkg.irS04.ejecutorNombre || 'Supervisor de Frente',
      role: 'Supervisor Ejecutor',
      organization: INSTITUTIONAL_META.empresa,
    },
    {
      label: 'REVISÓ / SIHO-A',
      name: pkg.irS04.custodioSiahoNombre || 'Inspector SIHO-A / QA-QC',
      role: 'Seguridad Industrial / Calidad',
      organization: INSTITUTIONAL_META.empresa,
    },
    {
      label: 'PLANIFICACIÓN',
      name: pkg.sapPm.planificadorNombre || INSTITUTIONAL_META.planificador,
      role: 'Planificadora Principal',
      organization: INSTITUTIONAL_META.empresa,
    },
    {
      label: 'APROBÓ / CUSTODIO',
      name: INSTITUTIONAL_META.residente,
      role: 'Ingeniero Residente',
      organization: INSTITUTIONAL_META.empresa,
    },
  ]);

  // Unified Controlled Pagination & Footer matching Official Reports and Minutes
  stampControlledDocPaginationAndFooter(doc, {
    geom,
    documentCode: meta.code,
    revision: '04',
    dateLabel: issueDateLabel,
    extraNote: `${pkg.tank} · ${pkg.correlative}`,
  });

  const blob = doc.output('blob');
  const fileName = `SGM_${meta.id}_${pkg.tank}_${pkg.correlative}.pdf`;
  return { blob, fileName };
}

export async function buildOperationalFormatDocxBlob(
  pkg: OperationalFormatPackage,
  formatId: OperationalFormatId
): Promise<{ blob: Blob; fileName: string }> {
  const meta = OPERATIONAL_FORMATS_META[formatId];
  const sections = evaluateFormatSections(pkg, formatId);
  const rows = buildFormatSummaryLines(pkg, formatId);
  const packageStatus = computePackageStatus(pkg);
  const formatState = getFormatOverallState(pkg, formatId).toUpperCase();
  const issueDateYmd = (pkg.updatedAt || new Date().toISOString()).slice(0, 10);
  const issueDateLabel = formatControlledDateSlash(issueDateYmd);
  const companyName = INSTITUTIONAL_META.empresa.toUpperCase();

  const thinBorder = { style: BorderStyle.SINGLE, size: 4, color: 'CBD5E1' } as const;
  const gridBorders = { top: thinBorder, bottom: thinBorder, left: thinBorder, right: thinBorder };

  const logoChildren: Paragraph[] = [];
  try {
    const logoBytes = dataUrlToUint8Array(OFFICIAL_LOGO_PNG_BASE64);
    const height = 46;
    const width = Math.round(height * (OFFICIAL_LOGO_ASPECT_RATIO || 1.4));
    logoChildren.push(
      new Paragraph({
        alignment: AlignmentType.CENTER,
        children: [
          new ImageRun({
            data: logoBytes,
            type: 'png',
            transformation: { width, height },
          }),
        ],
      })
    );
  } catch {
    logoChildren.push(new Paragraph({ text: 'SGM', alignment: AlignmentType.CENTER }));
  }

  const ctrlRow = (label: string, value: string, bold = false) =>
    new TableRow({
      children: [
        new TableCell({
          width: { size: 1100, type: WidthType.DXA },
          shading: { type: ShadingType.CLEAR, color: 'auto', fill: 'F1F5F9' },
          borders: gridBorders,
          verticalAlign: VerticalAlign.CENTER,
          children: [
            new Paragraph({
              children: [new TextRun({ text: label, bold: true, size: 14, color: '0F172A' })],
            }),
          ],
        }),
        new TableCell({
          width: { size: 2200, type: WidthType.DXA },
          borders: gridBorders,
          verticalAlign: VerticalAlign.CENTER,
          children: [
            new Paragraph({
              children: [new TextRun({ text: value, bold, size: 14, color: '1E293B' })],
            }),
          ],
        }),
      ],
    });

  const headerTable = new Table({
    width: { size: 10660, type: WidthType.DXA },
    borders: gridBorders,
    rows: [
      new TableRow({
        children: [
          new TableCell({
            width: { size: 2000, type: WidthType.DXA },
            verticalAlign: VerticalAlign.CENTER,
            borders: gridBorders,
            children: logoChildren,
          }),
          new TableCell({
            width: { size: 5360, type: WidthType.DXA },
            verticalAlign: VerticalAlign.CENTER,
            borders: gridBorders,
            children: [
              new Paragraph({
                alignment: AlignmentType.LEFT,
                spacing: { after: 40 },
                children: [
                  new TextRun({
                    text: `${companyName} | ${INSTITUTIONAL_META.rif}`,
                    bold: true,
                    size: 14,
                    color: 'B91C1C',
                  }),
                ],
              }),
              new Paragraph({
                spacing: { after: 40 },
                children: [
                  new TextRun({
                    text: meta.title.toUpperCase(),
                    bold: true,
                    size: 19,
                    color: '0F172A',
                  }),
                ],
              }),
              new Paragraph({
                children: [
                  new TextRun({
                    text: `Activo: ${pkg.tank} · OT: ${pkg.linkedOtCode} · Norma: ${meta.norma} · Correlativo: ${pkg.correlative}`,
                    size: 14,
                    color: '475569',
                  }),
                ],
              }),
            ],
          }),
          new TableCell({
            width: { size: 3300, type: WidthType.DXA },
            verticalAlign: VerticalAlign.CENTER,
            borders: gridBorders,
            children: [
              new Table({
                width: { size: 3300, type: WidthType.DXA },
                rows: [
                  ctrlRow('Código:', meta.code, true),
                  ctrlRow('Revisión:', '04', true),
                  ctrlRow('Emisión:', issueDateLabel),
                  new TableRow({
                    children: [
                      new TableCell({
                        width: { size: 1100, type: WidthType.DXA },
                        shading: { type: ShadingType.CLEAR, color: 'auto', fill: 'F1F5F9' },
                        borders: gridBorders,
                        children: [
                          new Paragraph({
                            children: [new TextRun({ text: 'Página:', bold: true, size: 14, color: '0F172A' })],
                          }),
                        ],
                      }),
                      new TableCell({
                        width: { size: 2200, type: WidthType.DXA },
                        borders: gridBorders,
                        children: [
                          new Paragraph({
                            children: [
                              new TextRun({ children: [PageNumber.CURRENT], size: 14, color: '1E293B' }),
                              new TextRun({ text: ' de ', size: 14, color: '1E293B' }),
                              new TextRun({ children: [PageNumber.TOTAL_PAGES], size: 14, color: '1E293B' }),
                            ],
                          }),
                        ],
                      }),
                    ],
                  }),
                ],
              }),
            ],
          }),
        ],
      }),
    ],
  });

  const sectionHeading = (title: string) =>
    new Paragraph({
      spacing: { before: 180, after: 80 },
      border: { bottom: { style: BorderStyle.SINGLE, size: 6, color: '94A3B8' } },
      children: [new TextRun({ text: title, bold: true, size: 19, color: '0F172A' })],
    });

  const cell = (text: string, opts?: { bold?: boolean; fill?: string; width?: number }) =>
    new TableCell({
      width: opts?.width ? { size: opts.width, type: WidthType.DXA } : undefined,
      shading: opts?.fill ? { type: ShadingType.CLEAR, color: 'auto', fill: opts.fill } : undefined,
      borders: gridBorders,
      margins: { top: 60, bottom: 60, left: 100, right: 100 },
      children: [
        new Paragraph({
          children: [
            new TextRun({
              text: String(text ?? ''),
              bold: opts?.bold,
              size: 16,
              color: opts?.fill === '1E293B' || opts?.fill === '0F375F' ? 'FFFFFF' : '0F172A',
            }),
          ],
        }),
      ],
    });

  const doc = new Document({
    sections: [
      {
        properties: {
          page: {
            margin: { top: 720, bottom: 720, left: 790, right: 790, header: 400, footer: 400 },
          },
        },
        headers: {
          default: new Header({
            children: [headerTable, new Paragraph({ text: '', spacing: { after: 60 } })],
          }),
        },
        footers: {
          default: new Footer({
            children: [
              new Paragraph({
                border: { top: { style: BorderStyle.SINGLE, size: 4, color: 'CBD5E1' } },
                spacing: { before: 60 },
                children: [
                  new TextRun({
                    text: `${companyName} · ${INSTITUTIONAL_META.rif} · ${meta.code} · Rev. 04 · ${issueDateLabel} · ${pkg.tank} (${pkg.correlative})`,
                    size: 13,
                    color: '64748B',
                  }),
                ],
              }),
            ],
          }),
        },
        children: [
          sectionHeading('1. DATOS GENERALES Y CONTROL DOCUMENTAL'),
          new Table({
            width: { size: 10660, type: WidthType.DXA },
            rows: [
              new TableRow({
                children: [
                  cell('Empresa Ejecutora:', { bold: true, fill: 'F1F5F9', width: 2200 }),
                  cell(INSTITUTIONAL_META.empresa, { width: 3130 }),
                  cell('RIF:', { bold: true, fill: 'F1F5F9', width: 2000 }),
                  cell(INSTITUTIONAL_META.rif, { width: 3330 }),
                ],
              }),
              new TableRow({
                children: [
                  cell('Equipo Activo:', { bold: true, fill: 'F1F5F9', width: 2200 }),
                  cell(pkg.tank, { width: 3130 }),
                  cell('Correlativo:', { bold: true, fill: 'F1F5F9', width: 2000 }),
                  cell(pkg.correlative, { width: 3330 }),
                ],
              }),
              new TableRow({
                children: [
                  cell('OT Vinculada:', { bold: true, fill: 'F1F5F9', width: 2200 }),
                  cell(pkg.linkedOtCode, { width: 3130 }),
                  cell('Estado Formato:', { bold: true, fill: 'F1F5F9', width: 2000 }),
                  cell(`${formatState} (Paquete: ${packageStatus})`, { width: 3330 }),
                ],
              }),
              new TableRow({
                children: [
                  cell('Planificación:', { bold: true, fill: 'F1F5F9', width: 2200 }),
                  cell(pkg.sapPm.planificadorNombre || INSTITUTIONAL_META.planificador, { width: 3130 }),
                  cell('Responsable Campo:', { bold: true, fill: 'F1F5F9', width: 2000 }),
                  cell(pkg.irS04.ejecutorNombre || 'Supervisor de Frente', { width: 3330 }),
                ],
              }),
            ],
          }),

          sectionHeading('2. VERIFICACIÓN POR SECCIONES DEL FORMATO'),
          new Table({
            width: { size: 10660, type: WidthType.DXA },
            rows: [
              new TableRow({
                children: [
                  cell('Sección', { bold: true, fill: '1E293B', width: 3200 }),
                  cell('Estado', { bold: true, fill: '1E293B', width: 1600 }),
                  cell('Criterio / Resumen Técnico', { bold: true, fill: '1E293B', width: 5860 }),
                ],
              }),
              ...sections.map(
                (s) =>
                  new TableRow({
                    children: [
                      cell(s.title, { bold: true, width: 3200 }),
                      cell(s.state.toUpperCase(), { width: 1600 }),
                      cell(s.summary, { width: 5860 }),
                    ],
                  })
              ),
            ],
          }),

          sectionHeading('3. PARÁMETROS DE CAMPO / CRITERIO TÉCNICO'),
          new Table({
            width: { size: 10660, type: WidthType.DXA },
            rows: [
              new TableRow({
                children: [
                  cell('Parámetro de Campo / Criterio Técnico', { bold: true, fill: '0F375F', width: 3600 }),
                  cell('Valor Registrado / Cálculo / Observación', { bold: true, fill: '0F375F', width: 7060 }),
                ],
              }),
              ...rows.map(
                ([k, v]) =>
                  new TableRow({
                    children: [
                      cell(k, { bold: true, fill: 'F8FAFC', width: 3600 }),
                      cell(v, { width: 7060 }),
                    ],
                  })
              ),
            ],
          }),

          sectionHeading('4. FIRMAS DE APROBACIÓN Y CONTROL'),
          new Table({
            width: { size: 10660, type: WidthType.DXA },
            rows: [
              new TableRow({
                children: [
                  cell('ELABORÓ / CAMPO', { bold: true, fill: 'F1F5F9', width: 2665 }),
                  cell('REVISÓ / SIHO-A', { bold: true, fill: 'F1F5F9', width: 2665 }),
                  cell('PLANIFICACIÓN', { bold: true, fill: 'F1F5F9', width: 2665 }),
                  cell('APROBÓ / CUSTODIO', { bold: true, fill: 'F1F5F9', width: 2665 }),
                ],
              }),
              new TableRow({
                children: [
                  cell(`\n\n____________________\n${pkg.irS04.ejecutorNombre || 'Supervisor de Frente'}\nSupervisor Ejecutor`, { width: 2665 }),
                  cell(`\n\n____________________\n${pkg.irS04.custodioSiahoNombre || 'Inspector SIHO-A / QA-QC'}\nSIHO-A / Calidad`, { width: 2665 }),
                  cell(`\n\n____________________\n${pkg.sapPm.planificadorNombre || INSTITUTIONAL_META.planificador}\nPlanificadora Principal`, { width: 2665 }),
                  cell(`\n\n____________________\n${INSTITUTIONAL_META.residente}\nIngeniero Residente`, { width: 2665 }),
                ],
              }),
            ],
          }),
        ],
      },
    ],
  });

  const blob = await Packer.toBlob(doc);
  const fileName = `SGM_${meta.id}_${pkg.tank}_${pkg.correlative}.docx`;
  return { blob, fileName };
}
