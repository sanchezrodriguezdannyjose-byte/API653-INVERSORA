import { INSTITUTIONAL_META } from './activitiesData';
import type { DigitalSignatureRecord } from './cierreT2307Data';

export const COMUNICADO_PARALIZACION_STORAGE_KEY =
  'sgm_comunicado_paralizacion_provisional_v2';
export const COMUNICADO_PARALIZACION_DOC_CODE = 'SGM-COM-PAR-001';
export const COMUNICADO_PARALIZACION_DOC_KEY = 'comunicado_paralizacion';

export interface DeliveredDocumentItem {
  id: string;
  item: string;
  partida: string;
  descripcion: string;
  unidad: string;
  cantidad: string;
}

export interface ComunicadoParalizacionState {
  documentCode: string;
  revision: string;
  dateYmd: string;
  correlativo: string;
  location: string;
  contractNumber: string;
  specRef: string;
  tankCode: string;
  minutaRef: string;
  cartaEntregaRef: string;
  recipientName: string;
  recipientRole: string;
  recipientOrg: string;
  ccRecipients: string;
  senderName: string;
  senderRole: string;
  pdvsaCcName: string;
  pdvsaCcRole: string;
  stoppageType: 'Paralización Provisional';
  durationDays: number;
  startDateYmd: string;
  subject: string;
  documentStatus: string;
  greetingText: string;
  openingParagraph: string;
  backgroundParagraph: string;
  proposalParagraph: string;
  formatRequestParagraph: string;
  deliveredDocsIntro: string;
  deliveredDocuments: DeliveredDocumentItem[];
  closingParagraph: string;
  receivedDateText: string;
  signatures: {
    elaborado?: DigitalSignatureRecord;
    recibido?: DigitalSignatureRecord;
    conocimiento?: DigitalSignatureRecord;
  };
  updatedAtIso: string;
}

function getLocalTodayYmd(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function createInitialComunicadoParalizacionState(
  todayYmd?: string
): ComunicadoParalizacionState {
  const dateYmd = todayYmd || getLocalTodayYmd();

  return {
    documentCode: COMUNICADO_PARALIZACION_DOC_CODE,
    revision: '01',
    dateYmd,
    correlativo: 'ILE-COM-2026-001',
    location: INSTITUTIONAL_META.planta,
    contractNumber: '4600141942',
    specRef: 'GTEC-IM-ET-2023-009 Rev. 4',
    tankCode: 'T-23-01 / T-23-07',
    minutaRef: 'SGM-MIN-T2301-001',
    cartaEntregaRef:
      'Carta de Entrega suscrita por el Ing. Freddy (resguardada en carpeta del contrato)',
    recipientName: 'Ing. Miguel Freites',
    recipientRole: 'Representante / Gerencia de Contrato PDVSA',
    recipientOrg: 'PDVSA — Mercado Nacional — Planta de Distribución Guatire',
    ccRecipients:
      'Ing. Gustavo Fajardo (Inspectoría PDVSA) · Archivo de Contrato',
    senderName: 'Ing. Danny Sánchez',
    senderRole: 'Ingeniero Residente',
    pdvsaCcName: 'Ing. Gustavo Fajardo',
    pdvsaCcRole: 'Inspector / Representante PDVSA',
    stoppageType: 'Paralización Provisional',
    durationDays: 20,
    startDateYmd: dateYmd,
    subject:
      'Comunicado Oficial sobre Solicitud de Paralización Provisional de Mutuo Acuerdo (≤ 20 días), Requerimiento del Formato Oficial PDVSA y Entrega de Anexos Certificados (Tanque T23-07) — Contrato N° 4600141942',
    documentStatus: 'Emitido para Acuse de Recibo y Formato Oficial PDVSA',
    greetingText: 'Respetado Ingeniero,',
    openingParagraph:
      'Reciba un cordial saludo en nombre de Inversora La Experta B.G., C.A. (RIF J-410856882). Por medio de la presente nos dirigimos a usted de manera formal en el marco del Contrato N° 4600141942 («Limpieza e Inspección Interna y Externa de los Tanques 23-01, 23-02, 23-03, 23-04, 23-05, 23-06, 23-07 y 23-08 en Planta de Distribución Guatire»), con el propósito de notificar la conveniencia de formalizar una Paralización Provisional de Mutuo Acuerdo, solicitar el formato oficial establecido por PDVSA para dicho trámite y dejar constancia de los documentos y anexos certificados que se anexan y entregan formalmente.',
    backgroundParagraph:
      'Como antecedente documental que reposa en la carpeta física y digital del contrato, se deja constancia de la Carta de Entrega emitida por el Ing. Freddy, así como de las mesas técnicas de revisión del alcance contractual sostenidas durante los últimos dos (2) días de trabajo (documentadas en la Minuta Técnica SGM-MIN-T2301-001), en las cuales se expuso la situación del alcance contractual que actualmente impide el avance correspondiente para la ejecución de las pruebas de integridad bajo ensayos no destructivos (END / NDT).',
    proposalParagraph:
      'En atención a las condiciones técnicas revisadas, y con el propósito de resguardar la integridad de los activos, la calidad de las inspecciones, la seguridad del personal y la estricta transparencia contractual, nuestra representada considera prudente y técnicamente procedente aplicar una Paralización Provisional de Mutuo Acuerdo por un lapso igual o menor a veinte (20) días continuos. Se precisa expresamente que dicha medida corresponde a una Paralización Provisional (≤ 20 días continuos) y no a una Paralización Definitiva, a objeto de permitir la definición de las aclaratorias y acciones contractuales antes de reanudar las pruebas de integridad bajo ensayos no destructivos (END).',
    formatRequestParagraph:
      'En virtud de que PDVSA dispone de sus formatos oficiales normalizados para la tramitación de paralización de contrato (diferenciando entre paralización provisional y paralización definitiva), solicitamos atentamente al Ing. Miguel Freites facilitar el formato oficial de Paralización Provisional correspondiente a este contrato, a fin de llenarlo, suscribirlo de mutuo acuerdo y anexarlo debidamente junto con la Carta de Entrega del Ing. Freddy. Agradecemos de igual forma la recepción formal y acuse de recibo del presente comunicado y de los documentos entregados que se relacionan a continuación.',
    deliveredDocsIntro:
      'Mediante el presente comunicado se deja constancia de la entrega formal del Informe de Calibración y las Tablas de Capacidad del Tanque T23-07, certificadas por el Ministerio del Poder Popular de Hidrocarburos, según el detalle de la Nota de Entrega del 23/12/2026:',
    deliveredDocuments: [
      {
        id: 'doc-01',
        item: '1',
        partida: '6.13.1',
        descripcion:
          'INFORME DE CALIBRACIÓN Y TABLA DE CAPACIDAD PARA PRODUCTO GASOLINA SUPER PREMIUM (GSP)',
        unidad: 'JUG.',
        cantidad: '1',
      },
      {
        id: 'doc-02',
        item: '1',
        partida: '6.13.1',
        descripcion:
          'INFORME DE CALIBRACIÓN Y TABLA DE CAPACIDAD PARA PRODUCTO GASOLINA PREMIUM (GP)',
        unidad: 'JUG.',
        cantidad: '1',
      },
      {
        id: 'doc-03',
        item: '1',
        partida: '6.13.1',
        descripcion:
          'INFORME DE CALIBRACIÓN Y TABLA DE CAPACIDAD PARA PRODUCTO DIESEL (DSL)',
        unidad: 'JUG.',
        cantidad: '1',
      },
    ],
    closingParagraph:
      'Reiteramos nuestra total disposición para sostener las reuniones técnicas de conciliación que su Gerencia estime convenientes y reanudar de inmediato el cronograma una vez formalizadas las definiciones correspondientes. Sin más a que hacer referencia, queda de usted atentamente,',
    receivedDateText: '',
    signatures: {},
    updatedAtIso: new Date().toISOString(),
  };
}

export function loadComunicadoParalizacionState(
  todayYmd?: string
): ComunicadoParalizacionState {
  const fallback = createInitialComunicadoParalizacionState(todayYmd);
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = window.localStorage.getItem(COMUNICADO_PARALIZACION_STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<ComunicadoParalizacionState>;
    const clampedDays =
      typeof parsed.durationDays === 'number' && Number.isFinite(parsed.durationDays)
        ? Math.max(1, Math.min(20, Math.round(parsed.durationDays)))
        : fallback.durationDays;

    return {
      ...fallback,
      ...parsed,
      durationDays: clampedDays,
      deliveredDocuments: Array.isArray(parsed.deliveredDocuments)
        ? parsed.deliveredDocuments
        : fallback.deliveredDocuments,
      signatures: parsed.signatures ?? {},
    };
  } catch {
    return fallback;
  }
}

export function saveComunicadoParalizacionState(
  state: ComunicadoParalizacionState
): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(
      COMUNICADO_PARALIZACION_STORAGE_KEY,
      JSON.stringify(state)
    );
  } catch {
    // Ignore storage quota issues
  }
}
