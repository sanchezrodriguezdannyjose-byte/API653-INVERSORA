import ExcelJS from 'exceljs';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { INSTITUTIONAL_META, withExternalMediaUrl } from './activitiesData';
import {
  addOfficialLogoToExcelWorksheet,
  drawOfficialLogoInPdf,
} from '../utils/officialLogoAsset';

export const COMPUTOS_METRICOS_PDF_PATH = withExternalMediaUrl(
  'assets/aistudio/EETT_TKO1_GTR_1__8b6327ce.pdf'
);

export interface ComputoMetricItem {
  codigo: string;
  codigoTablaPdf?: string;
  capituloCodigo: string;
  descripcion: string;
  unidad: string;
  cantidad: number;
  formaPagoNota?: string;
  alcanceTecnico?: string;
}

export interface ComputoMetricChapter {
  codigo: string;
  titulo: string;
  descripcionCapitulo: string;
  notaCapitulo?: string;
  items: ComputoMetricItem[];
}

export interface ComputoDocumentMetadata {
  organizacion: string;
  gerencia: string;
  titulo: string;
  codigoDocumento: string;
  revision: string;
  revisionDescripcion: string;
  fechaEmision: string;
  fechaSelloComision: string;
  tanqueReferencia: string;
  tipoTecho: string;
  diametroM: number;
  alturaM: number;
  producto: string;
  coordenadas: string;
  duracionContractualMeses: number;
  frentesSimultaneosMax: number;
  elaboradoPor: string;
  revisadoPor: string;
  aprobadoPor: string;
  equipoEspecificacionTecnica: string[];
  sistemasPintura: {
    codigo: string;
    aplicacion: string;
    preparacion: string;
    esquemaCapas: string;
    espesorTotalMils: string;
  }[];
  pdfPath: string;
}

export const COMPUTOS_DOCUMENT_META: ComputoDocumentMetadata = {
  organizacion: 'PDVSA — Gerencia Técnica (DECYSN)',
  gerencia: 'Gerencia Técnica · Ingeniería de Mantenimiento',
  titulo: 'ESPECIFICACIÓN TÉCNICA GTEC — MANTENIMIENTO PREVENTIVO (LIMPIEZA E INSPECCIÓN) TK 23-01 PD GUATIRE, ESTADO MIRANDA',
  codigoDocumento: 'GTEC-IM-ET-2023-009',
  revision: 'Rev. 4',
  revisionDescripcion: 'Incorporación de partidas sistema contra incendio',
  fechaEmision: '07/02/2025',
  fechaSelloComision: '16 SEP 2025',
  tanqueReferencia: 'TK 23-01',
  tipoTecho: 'Techo cónico',
  diametroM: 33.53,
  alturaM: 14.63,
  producto: 'DIESEL',
  coordenadas: '10.49049 N, -66.55672 E',
  duracionContractualMeses: 7,
  frentesSimultaneosMax: 3,
  elaboradoPor: 'José Machado (MACHADOJEQ)',
  revisadoPor: 'Jonathan Nieto (NIETOJN) / Alexander Vanegas (VANEGASA)',
  aprobadoPor: 'Jonathan Nieto (NIETOJN)',
  equipoEspecificacionTecnica: [
    'Bernardet Fajardo',
    'Dimas Chirinos',
    'Francisco Mata',
    'Gregory Soriano',
    'José Machado',
    'Jonathan Nieto',
    'Alexander Vanegas',
  ],
  sistemasPintura: [
    {
      codigo: 'Sistema 9B (Externo)',
      aplicacion: 'Cuerpo lado externo, techo lado externo, escalera, baranda, tuberías y plataforma',
      preparacion: 'Limpieza abrasiva con arena sílice (SSPC-SP10 / Near-White Blast)',
      esquemaCapas: 'Fondo epóxico alto espesor (4 + 4 mils) + Acabado esmalte poliuretano (2 mils)',
      espesorTotalMils: '10 mils DFT (Gris RAL 7001 / Baranda Amarillo RAL 1003)',
    },
    {
      codigo: 'Sistema 14B (Interno)',
      aplicacion: 'Cuerpo lado interno, piso interno y techo lado interno',
      preparacion: 'Limpieza abrasiva con arena sílice (SSPC-SP10 / Near-White Blast)',
      esquemaCapas: 'Epoxi 100% sólidos en 2 capas (8 + 8 mils)',
      espesorTotalMils: '16 mils DFT',
    },
  ],
  pdfPath: COMPUTOS_METRICOS_PDF_PATH,
};

export const COMPUTOS_METRICOS_CHAPTERS: ComputoMetricChapter[] = [
  {
    codigo: '6.1',
    titulo: 'MOVILIZACIÓN Y DESMOVILIZACIÓN',
    descripcionCapitulo:
      'Movilización inicial de equipos mayores y menores, desmovilización final al cierre de obra e instalaciones provisionales de campo.',
    items: [
      {
        codigo: '6.1.1',
        capituloCodigo: '6.1',
        descripcion: 'Comprende la instalación de equipos',
        unidad: 'act',
        cantidad: 1,
        alcanceTecnico:
          'Traslado, posicionamiento, aterramiento y verificación operacional de compresores, máquinas de soldar, equipos de limpieza abrasiva, bombas y facilidades de arranque en Planta Guatire.',
        formaPagoNota: 'Medición por actividad completada (act) contra acta de verificación en sitio.',
      },
      {
        codigo: '6.1.2',
        capituloCodigo: '6.1',
        descripcion: 'Comprende la desmovilización de equipos.',
        unidad: 'act',
        cantidad: 1,
        alcanceTecnico:
          'Retiro ordenado de maquinarias, andamios, equipos portátiles y limpieza general del área de trabajo una vez concluidas las pruebas y entrega del tanque.',
        formaPagoNota: 'Medición por actividad completada (act) al liberar el frente de obra.',
      },
      {
        codigo: '6.1.3',
        capituloCodigo: '6.1',
        descripcion: 'Instalaciones provisionales',
        unidad: 'act',
        cantidad: 1,
        alcanceTecnico:
          'Suministro e instalación de facilidades provisionales de obra, incluyendo dos (2) tráileres de 16,0 m² equipados (uno para inspección PDVSA y uno para Contratista), baños portátiles y área de resguardo.',
        formaPagoNota: 'Forma de pago: 70% al finalizar construcción/instalación y 30% al retirar al cierre.',
      },
    ],
  },
  {
    codigo: '6.2',
    titulo: 'INERTIZACIÓN Y LIMPIEZA INTERNA',
    descripcionCapitulo:
      'Aislamiento, desgasificación, caracterización fisicoquímica, extracción y transporte de lodos en vacío, tratamiento y limpieza SSPC-SP-1.',
    items: [
      {
        codigo: '6.2.1',
        capituloCodigo: '6.2',
        descripcion: 'Aislamiento',
        unidad: 'act',
        cantidad: 1,
        alcanceTecnico:
          'Bloqueo positivo (LOTO) y colocación de bridas ciegas en líneas de entrada, salida, espuma y drenajes del tanque para garantizar atmósfera segura.',
        formaPagoNota: 'Medición por actividad completada (act) aprobada por Operaciones/SIHO-A PDVSA.',
      },
      {
        codigo: '6.2.2',
        capituloCodigo: '6.2',
        descripcion: 'Desgasificación',
        unidad: 'act',
        cantidad: 1,
        alcanceTecnico:
          'Ventilación forzada, extracción de vapores de hidrocarburo y monitoreo continuo de gases (LEL 0%, O₂ 20.9%, H₂S, CO) para permiso de ingreso en espacio confinado.',
        formaPagoNota: 'Medición por actividad completada (act) con certificación atmosférica diaria.',
      },
      {
        codigo: '6.2.3',
        capituloCodigo: '6.2',
        descripcion: 'Captación de muestras y análisis fisicoquímico de muestras de lodo',
        unidad: 'act',
        cantidad: 1,
        alcanceTecnico:
          'Toma de muestras compuestas de sedimentos en el interior del tanque con cadena de custodia y ensayos en laboratorio ambiental certificado.',
        formaPagoNota: 'Medición por actividad (act) contra entrega de resultados de laboratorio.',
      },
      {
        codigo: '6.2.4',
        capituloCodigo: '6.2',
        descripcion: 'Suministro de cuadrilla para la recolección de lodo.',
        unidad: 'días',
        cantidad: 30,
        alcanceTecnico:
          'Cuadrilla diaria de 8 trabajadores por jornada de 8 horas equipada con EPP para espacios confinados y herramientas antichispa para barrido y recolección de sedimentos.',
        formaPagoNota: 'Medición por días efectivos trabajados (base 8 trabajadores/día, jornada 8h).',
      },
      {
        codigo: '6.2.5',
        capituloCodigo: '6.2',
        descripcion:
          'Extracción y transporte de lodo contaminado con hidrocarburos en camiones de vacío hacia el centro de manejo de desechos peligrosos',
        unidad: 'm³ x km',
        cantidad: 124000,
        alcanceTecnico:
          'Succión mediante camiones de vacío autorizados (RACDA) y traslado de hasta 310 m³ de lodos/líquidos contaminados en ruta certificada de hasta 400 km hacia centro de manejo.',
        formaPagoNota: 'Medición en m³ × km (310 m³ × hasta 400 km = 124.000 m³×km) con guías de movilización.',
      },
      {
        codigo: '6.2.6',
        capituloCodigo: '6.2',
        descripcion:
          'Tratamiento y disposición final de lodos contaminados en centro de manejo de desechos peligrosos',
        unidad: 'm³',
        cantidad: 310,
        alcanceTecnico:
          'Recepción, tratamiento fisicoquímico/biológico y disposición final segura de 310 m³ de lodos hidrocarburados en instalación habilitada por MINEC.',
        formaPagoNota: 'Forma de pago: 50% al inicio de tratamiento / 50% contra certificado final MINEC.',
      },
      {
        codigo: '6.2.7',
        capituloCodigo: '6.2',
        descripcion:
          'Realizar limpieza con agua, desengrasante SSPC-SP-1 a las paredes internas del tanque',
        unidad: 'm²',
        cantidad: 4050,
        alcanceTecnico:
          'Lavado a presión con agua y agente desengrasante biodegradable conforme a norma SSPC-SP-1 sobre piso, paredes internas y superficie interna del techo.',
        formaPagoNota: 'Medición por metro cuadrado (m²) de superficie limpia liberada visualmente.',
      },
    ],
  },
  {
    codigo: '6.3',
    titulo: 'SUMINISTROS DE ACCESORIOS DE JUNTAS BRIDADAS Y AISLAMIENTO CATÓDICO',
    descripcionCapitulo:
      'Suministro certificado (MTR) de espárragos ASTM A-193 Gr B7 / tuercas ASTM A-194 2H, pernos hexagonales, empacaduras de fibra/espirometálicas y kits de aislamiento catódico.',
    items: [
      {
        codigo: '6.3.1',
        capituloCodigo: '6.3',
        descripcion:
          'Espárragos Ø 5/8" x 3-3/4" material ASTM A-193 Gr B7 y material de las tuercas ASTM A-194 2H en bridas de válvulas compuerta del sistema de bajo-bajo de NPS 2"',
        unidad: 'und.',
        cantidad: 24,
      },
      {
        codigo: '6.3.2',
        capituloCodigo: '6.3',
        descripcion:
          'Espárragos Ø 7/8" x 4-3/4" material ASTM A-193 Gr B7 y material de las tuercas ASTM A-194 2H en válvula de venteo de NPS 10"',
        unidad: 'und.',
        cantidad: 12,
      },
      {
        codigo: '6.3.3',
        capituloCodigo: '6.3',
        descripcion:
          'Espárragos Ø 5/8" x 4-3/4" material ASTM A-193 Gr B7 y material de las tuercas ASTM A-194 2H en válvula de venteo de NPS 12"',
        unidad: 'und.',
        cantidad: 12,
      },
      {
        codigo: '6.3.4',
        capituloCodigo: '6.3',
        descripcion:
          'Espárragos Ø 1" x 5-1/4" material ASTM A-193 Gr B7 y material de las tuercas ASTM A-194 2H para válvula de compuerta de NPS 14"',
        unidad: 'und.',
        cantidad: 24,
      },
      {
        codigo: '6.3.5',
        capituloCodigo: '6.3',
        descripcion:
          'Espárragos Ø 1" x 5-1/2" material ASTM A-193 Gr B7 y material de las tuercas ASTM A-194 2H para válvula de compuerta de NPS 16"',
        unidad: 'und.',
        cantidad: 32,
      },
      {
        codigo: '6.3.6',
        capituloCodigo: '6.3',
        descripcion:
          'Espárragos Ø 3/4" x 4" material ASTM A-193 Gr B7 y material de las tuercas ASTM A-194 2H en válvulas de compuerta y de bola de NPS 6"',
        unidad: 'und.',
        cantidad: 32,
      },
      {
        codigo: '6.3.7',
        capituloCodigo: '6.3',
        descripcion:
          'Espárragos Ø 3/4" x 4-1/2" material ASTM A-193 Gr B7 y material de las tuercas ASTM A-194 2H en válvulas de compuerta y de retención de NPS 8"',
        unidad: 'und.',
        cantidad: 40,
      },
      {
        codigo: '6.3.8',
        capituloCodigo: '6.3',
        descripcion:
          'Pernos hexagonales de Ø 3/4" x 3-1/2" material ASTM A-193 Gr B7 y material de las tuercas ASTM A-194 2H bocas de visita de NPS 24" del cuerpo y techo del tanque',
        unidad: 'und.',
        cantidad: 146,
      },
      {
        codigo: '6.3.9',
        capituloCodigo: '6.3',
        descripcion:
          'Pernos hexagonales de Ø 3/4" x 3-1/2" material ASTM A-193 Gr B7 y material de las tuercas ASTM A-194 2H bocas de visita de NPS 30" del cuerpo del tanque',
        unidad: 'und.',
        cantidad: 42,
      },
      {
        codigo: '6.3.10',
        capituloCodigo: '6.3',
        descripcion:
          'Empacaduras de fibra comprimidas de 1/8" de espesor para bocas de visita de NPS 24" del cuerpo y techo del tanque',
        unidad: 'und.',
        cantidad: 5,
      },
      {
        codigo: '6.3.11',
        capituloCodigo: '6.3',
        descripcion:
          'Empacaduras de fibra comprimidas de 1/8" de espesor para bocas de visita de NPS 30" del cuerpo del tanque',
        unidad: 'und.',
        cantidad: 1,
        alcanceTecnico:
          'Verificado en original PDF GTEC-IM-ET-2023-009 Rev. 4 (pág. 2): espesor impreso 1/8" (⅛").',
      },
      {
        codigo: '6.3.12',
        capituloCodigo: '6.3',
        descripcion:
          'Empacaduras espirometálicas AISI SS 304 L de 1/8" de espesor para bridas de NPS 2"',
        unidad: 'und.',
        cantidad: 5,
      },
      {
        codigo: '6.3.13',
        capituloCodigo: '6.3',
        descripcion:
          'Empacaduras espirometálicas AISI SS 304 L de 1/8" de espesor para la tubería de NPS 8" del sistema de espuma',
        unidad: 'und.',
        cantidad: 4,
      },
      {
        codigo: '6.3.14',
        capituloCodigo: '6.3',
        descripcion:
          'Empacaduras espirometálicas AISI SS 304 L de 1/8" de espesor en válvula de compuerta de NPS 2" del sistema de medición bajo bajo',
        unidad: 'und.',
        cantidad: 4,
      },
      {
        codigo: '6.3.15',
        capituloCodigo: '6.3',
        descripcion: 'kit de aislamiento catódico para NPS 8"',
        unidad: 'und.',
        cantidad: 1,
      },
      {
        codigo: '6.3.16',
        capituloCodigo: '6.3',
        descripcion: 'kit de aislamiento catódico para NPS 14"',
        unidad: 'und.',
        cantidad: 1,
      },
      {
        codigo: '6.3.17',
        capituloCodigo: '6.3',
        descripcion: 'kit de aislamiento catódico para NPS 16"',
        unidad: 'und.',
        cantidad: 1,
      },
    ],
  },
  {
    codigo: '6.4',
    titulo: 'DESMONTAJE DE VÁLVULAS',
    descripcionCapitulo:
      'Desmontaje, identificación, protección de caras bridadas y traslado a taller de válvulas asociadas al TK 23-01.',
    items: [
      {
        codigo: '6.4.1',
        capituloCodigo: '6.4',
        descripcion: 'Válvulas de alivio Ø 1" 800 # ajustada a 225 psig',
        unidad: 'und.',
        cantidad: 2,
      },
      {
        codigo: '6.4.2',
        capituloCodigo: '6.4',
        descripcion: 'Válvulas de compuertas de Ø 1" 800 #',
        unidad: 'und.',
        cantidad: 4,
      },
      {
        codigo: '6.4.3',
        capituloCodigo: '6.4',
        descripcion: 'Válvula de compuerta de Ø 2" 150 # WCB',
        unidad: 'und.',
        cantidad: 1,
      },
      {
        codigo: '6.4.4',
        capituloCodigo: '6.4',
        descripcion: 'Válvula de bola de Ø 6" 150 # WCB',
        unidad: 'und.',
        cantidad: 1,
      },
      {
        codigo: '6.4.5',
        capituloCodigo: '6.4',
        descripcion: 'Válvula de compuerta de Ø 6" 150 # WCB',
        unidad: 'und.',
        cantidad: 1,
      },
      {
        codigo: '6.4.6',
        capituloCodigo: '6.4',
        descripcion: 'Válvula de compuerta de Ø 8" 150 # WCB',
        unidad: 'und.',
        cantidad: 1,
      },
      {
        codigo: '6.4.7',
        capituloCodigo: '6.4',
        descripcion: 'Válvula de retención de Ø 8" 150 # WCB',
        unidad: 'und.',
        cantidad: 1,
      },
      {
        codigo: '6.4.8',
        capituloCodigo: '6.4',
        descripcion: 'Válvula de compuerta de Ø 14" 150 # WCB',
        unidad: 'und.',
        cantidad: 1,
      },
      {
        codigo: '6.4.9',
        capituloCodigo: '6.4',
        descripcion: 'Válvula de compuerta de Ø 16" 150 # WCB',
        unidad: 'und.',
        cantidad: 1,
      },
    ],
  },
  {
    codigo: '6.5',
    titulo: 'MANTENIMIENTO DE VÁLVULAS',
    descripcionCapitulo:
      'Desarme, limpieza, lapidado de asientos, reemplazo de sellos/empaquetaduras, calibración y prueba hidrostática en banco (API 598 / API 576).',
    items: [
      {
        codigo: '6.5.1',
        capituloCodigo: '6.5',
        descripcion: 'Válvulas de alivio Ø 1" con disparo a 225 psig',
        unidad: 'und.',
        cantidad: 2,
      },
      {
        codigo: '6.5.2',
        capituloCodigo: '6.5',
        descripcion: 'Válvulas de compuertas de Ø 1" 800 #',
        unidad: 'und.',
        cantidad: 4,
      },
      {
        codigo: '6.5.3',
        capituloCodigo: '6.5',
        descripcion: 'Válvula de compuerta de Ø 2" 150# WCB',
        unidad: 'und.',
        cantidad: 4,
        alcanceTecnico:
          'Nota de verificación PDF: la tabla impresa indica 4 und. en mantenimiento (6.5.3), mientras desmontaje (6.4.3) e instalación (6.7.3) indican 1 und.',
      },
      {
        codigo: '6.5.4',
        capituloCodigo: '6.5',
        descripcion: 'Válvula de bola de Ø 6" 150# WCB',
        unidad: 'und.',
        cantidad: 1,
      },
      {
        codigo: '6.5.5',
        capituloCodigo: '6.5',
        descripcion: 'Válvula de compuerta de Ø 6" 150# WCB',
        unidad: 'und.',
        cantidad: 1,
      },
      {
        codigo: '6.5.6',
        capituloCodigo: '6.5',
        descripcion: 'Válvula de compuerta de Ø 8" 150# WCB',
        unidad: 'und.',
        cantidad: 1,
      },
      {
        codigo: '6.5.7',
        capituloCodigo: '6.5',
        descripcion: 'Válvula de retención de Ø 8" 150# WCB',
        unidad: 'und.',
        cantidad: 1,
      },
      {
        codigo: '6.5.8',
        capituloCodigo: '6.5',
        descripcion: 'Válvula de compuerta de Ø 14" 150 # WCB',
        unidad: 'und.',
        cantidad: 1,
      },
      {
        codigo: '6.5.9',
        capituloCodigo: '6.5',
        descripcion: 'Válvula de compuerta de Ø 16" 150 # WCB',
        unidad: 'und.',
        cantidad: 1,
      },
    ],
  },
  {
    codigo: '6.6',
    titulo: 'SUMINISTRO DE DISCO DE RUPTURA',
    descripcionCapitulo:
      'Suministro de disco de ruptura calibrado con porta disco para protección de línea de espuma/alivio.',
    items: [
      {
        codigo: '6.6.1',
        capituloCodigo: '6.6',
        descripcion: 'Disco de ruptura de Ø 8" (19 a 23 psi) con porta disco',
        unidad: 'und.',
        cantidad: 1,
      },
    ],
  },
  {
    codigo: '6.7',
    titulo: 'INSTALACIÓN DE VÁLVULAS Y DISCO DE RUPTURA',
    descripcionCapitulo:
      'Instalación, alineación, torque controlado en cruz y prueba de estanqueidad de válvulas rehabilitadas y disco de ruptura.',
    items: [
      {
        codigo: '6.7.1',
        capituloCodigo: '6.7',
        descripcion: 'Válvulas de alivio Ø 1" con rango de ajuste 50-300 PSI # SW',
        unidad: 'und.',
        cantidad: 2,
      },
      {
        codigo: '6.7.2',
        capituloCodigo: '6.7',
        descripcion: 'Válvulas de compuertas de Ø 1" CLASE 150 # SW',
        unidad: 'und.',
        cantidad: 4,
      },
      {
        codigo: '6.7.3',
        capituloCodigo: '6.7',
        descripcion: 'Válvula de compuerta de Ø 2" CLASE 150 # RF WCB',
        unidad: 'und.',
        cantidad: 1,
      },
      {
        codigo: '6.7.4',
        capituloCodigo: '6.7',
        descripcion: 'Válvula de bola de Ø 6" CLASE 150# RF WCB',
        unidad: 'und.',
        cantidad: 1,
      },
      {
        codigo: '6.7.5',
        capituloCodigo: '6.7',
        descripcion: 'Válvula de compuerta de Ø 6" CLASE 150# RF WCB',
        unidad: 'und.',
        cantidad: 1,
      },
      {
        codigo: '6.7.6',
        capituloCodigo: '6.7',
        descripcion: 'Válvula de compuerta de Ø 8" CLASE 150# RF WCB',
        unidad: 'und.',
        cantidad: 1,
      },
      {
        codigo: '6.7.7',
        capituloCodigo: '6.7',
        descripcion: 'Válvula de retención de Ø 8" CLASE 150# RF WCB',
        unidad: 'und.',
        cantidad: 1,
      },
      {
        codigo: '6.7.8',
        capituloCodigo: '6.7',
        descripcion: 'Válvula de compuerta de Ø 14" CLASE 150 # RF WCB',
        unidad: 'und.',
        cantidad: 1,
      },
      {
        codigo: '6.7.9',
        capituloCodigo: '6.7',
        descripcion: 'Válvula de compuerta de Ø 16" CLASE 150 # RF WCB',
        unidad: 'und.',
        cantidad: 1,
      },
      {
        codigo: '6.7.10',
        capituloCodigo: '6.7',
        descripcion: 'Disco de ruptura de Ø 8" 19-23 PSI CON PORTA DISCO',
        unidad: 'und.',
        cantidad: 1,
      },
    ],
  },
  {
    codigo: '6.8',
    titulo: 'CUERPO LADO INTERNO',
    descripcionCapitulo:
      'Reparación metalmecánica de picaduras y cordones de soldadura, granallado abrasivo y recubrimiento epoxi 100% sólidos (Sistema 14B: 16 mils DFT).',
    items: [
      {
        codigo: '6.8.1',
        capituloCodigo: '6.8',
        descripcion: 'Rellenar con soldadura picaduras en las planchas del cuerpo del tanque',
        unidad: 'm²',
        cantidad: 2,
      },
      {
        codigo: '6.8.2',
        capituloCodigo: '6.8',
        descripcion: 'Reparación de cordones de soldadura en las planchas del cuerpo del tanque',
        unidad: 'm',
        cantidad: 10,
      },
      {
        codigo: '6.8.3',
        capituloCodigo: '6.8',
        descripcion:
          'Realizar limpieza abrasiva con arena silice a las planchas del cuerpo del tanque.',
        unidad: 'm²',
        cantidad: 1550,
      },
      {
        codigo: '6.8.4',
        capituloCodigo: '6.8',
        descripcion:
          'Suministro y aplicación de epoxi 100% sólido a las planchas del cuerpo del tanque',
        unidad: 'm²',
        cantidad: 1550,
        alcanceTecnico: 'Sistema 14B interno: 2 capas de 8 mils c/u (16 mils DFT total).',
      },
    ],
  },
  {
    codigo: '6.9',
    titulo: 'CUERPO LADO EXTERNO',
    descripcionCapitulo:
      'Reparación de soldaduras, limpieza abrasiva, sistema epoxi-poliuretano gris RAL 7001 (Sistema 9B: 10 mils DFT) y rotulación normativa.',
    items: [
      {
        codigo: '6.9.1',
        capituloCodigo: '6.9',
        descripcion:
          'Reparación de los cordones de soldaduras en las planchas del cuerpo del tanque',
        unidad: 'm',
        cantidad: 5,
      },
      {
        codigo: '6.9.2',
        capituloCodigo: '6.9',
        descripcion:
          'Realizar limpieza abrasiva con arena silice a las planchas del cuerpo lado externo del tanque.',
        unidad: 'm²',
        cantidad: 1550,
      },
      {
        codigo: '6.9.3',
        capituloCodigo: '6.9',
        descripcion:
          'Suministro y aplicación epoxi de alto espesor a las planchas del cuerpo del tanque',
        unidad: 'm²',
        cantidad: 1550,
        alcanceTecnico: 'Sistema 9B externo: 2 capas de fondo epóxico de 4 mils c/u (8 mils).',
      },
      {
        codigo: '6.9.4',
        capituloCodigo: '6.9',
        descripcion:
          'Suministro y aplicación de esmalte poliuretano gris RAL 7001 a las planchas del cuerpo del tanque',
        unidad: 'm²',
        cantidad: 1550,
        alcanceTecnico: 'Capa de acabado esmalte poliuretano Gris RAL 7001 de 2 mils (total Sistema 9B = 10 mils).',
      },
      {
        codigo: '6.9.5',
        capituloCodigo: '6.9',
        descripcion:
          'Identificar el tanque de acuerdo a la numeración de la planta, drenaje de fondo, de techo, entrada y salida de producto',
        unidad: 'act',
        cantidad: 1,
      },
    ],
  },
  {
    codigo: '6.10',
    titulo: 'PISO',
    descripcionCapitulo:
      'Inspección LFET/MFL al 100%, remoción e incineración de fibra de vidrio existente, reemplazo de planchas A/SA-36, soldadura, MT piso-pared y recubrimiento epoxi 100% sólidos.',
    items: [
      {
        codigo: '6.10.1',
        capituloCodigo: '6.10',
        descripcion:
          'Realizar prueba de baja frecuencia magnética (LFET) o Fuga de campo magnético (MFL)',
        unidad: 'm²',
        cantidad: 900,
      },
      {
        codigo: '6.10.2',
        capituloCodigo: '6.10',
        descripcion:
          'Remover la fibra de vidrio existente en el piso del tanque y en las paredes internas a una altura de un metro (1 m) en toda la periferia interna del tanque.',
        unidad: 'm²',
        cantidad: 1100,
      },
      {
        codigo: '6.10.3',
        capituloCodigo: '6.10',
        descripcion: 'Incineración de Desechos Sólidos Peligrosos (Fibra de Vidrio).',
        unidad: 'm³',
        cantidad: 8,
        formaPagoNota:
          'Forma de pago: 70% contra hojas de seguimiento/traslado y 30% contra informe y finiquito ambiental.',
      },
      {
        codigo: '6.10.4',
        capituloCodigo: '6.10',
        descripcion: 'Remoción de planchas material acero A/SA-36',
        unidad: 'kg',
        cantidad: 500,
      },
      {
        codigo: '6.10.5',
        capituloCodigo: '6.10',
        descripcion: 'Suministro de planchas material acero A/SA-36',
        unidad: 'kg',
        cantidad: 500,
      },
      {
        codigo: '6.10.6',
        capituloCodigo: '6.10',
        descripcion: 'Fabricación e instalación de planchas material acero A/SA-36',
        unidad: 'kg',
        cantidad: 500,
      },
      {
        codigo: '6.10.7',
        capituloCodigo: '6.10',
        descripcion: 'Rellenar con soldadura picaduras en planchas del piso del tanque',
        unidad: 'm²',
        cantidad: 2,
      },
      {
        codigo: '6.10.8',
        capituloCodigo: '6.10',
        descripcion:
          'Reparación de los cordones de soldaduras en las planchas del piso del tanque',
        unidad: 'm',
        cantidad: 20,
      },
      {
        codigo: '6.10.9',
        capituloCodigo: '6.10',
        descripcion:
          'Realizar ensayo de partículas magnética en la unión piso-pared al 100%',
        unidad: 'm',
        cantidad: 106,
      },
      {
        codigo: '6.10.10',
        capituloCodigo: '6.10',
        descripcion:
          'Realizar limpieza abrasiva con arena sílice a las planchas del piso del tanque',
        unidad: 'm²',
        cantidad: 900,
      },
      {
        codigo: '6.10.11',
        capituloCodigo: '6.10',
        descripcion: 'Suministro y aplicación de epoxi 100% sólidos a las planchas del piso',
        unidad: 'm²',
        cantidad: 900,
        alcanceTecnico: 'Sistema 14B interno: 2 capas de 8 mils c/u (16 mils DFT total).',
      },
    ],
  },
  {
    codigo: '6.11',
    titulo: 'TECHO LADO EXTERNO',
    descripcionCapitulo:
      'Reemplazo parcial de planchas de techo A/SA-36, soldadura, granallado, esquema epoxi-poliuretano RAL 7001 y mantenimiento de válvulas de venteo.',
    items: [
      {
        codigo: '6.11.1',
        capituloCodigo: '6.11',
        descripcion:
          'Suministro, fabricación e instalación parcial de planchas del techo material A/SA-36',
        unidad: 'kg',
        cantidad: 300,
      },
      {
        codigo: '6.11.2',
        capituloCodigo: '6.11',
        descripcion:
          'Reparación de los cordones de soldaduras en las planchas del techo del tanque',
        unidad: 'm',
        cantidad: 15,
      },
      {
        codigo: '6.11.3',
        capituloCodigo: '6.11',
        descripcion: 'Realizar limpieza abrasiva con arena sílice a las planchas del techo',
        unidad: 'm²',
        cantidad: 900,
        alcanceTecnico:
          'Nota técnica PDF: en tabla de Cómputos Métricos pág. 7 figura m² (900); en texto Alcance pág. 75 aparece errata impresa "m³".',
      },
      {
        codigo: '6.11.4',
        capituloCodigo: '6.11',
        descripcion:
          'Suministro y aplicación de fondo epóxico de alto espesor a las planchas del techo',
        unidad: 'm²',
        cantidad: 900,
      },
      {
        codigo: '6.11.5',
        capituloCodigo: '6.11',
        descripcion:
          'Suministro y aplicación de esmalte poliuretano RAL gris 7001, a las planchas del techo',
        unidad: 'm²',
        cantidad: 900,
      },
      {
        codigo: '6.11.6',
        capituloCodigo: '6.11',
        descripcion: 'Remoción de válvulas de venteo libre de Ø 10 y Ø 12"',
        unidad: 'und',
        cantidad: 2,
      },
      {
        codigo: '6.11.7',
        capituloCodigo: '6.11',
        descripcion: 'Mantenimiento e instalación de válvulas de venteos de Ø10 y Ø12"',
        unidad: 'und',
        cantidad: 2,
      },
    ],
  },
  {
    codigo: '6.12',
    titulo: 'TECHO LADO INTERNO',
    descripcionCapitulo:
      'Reemplazo de vigas soportes IPN de acero estructural, reparación de soldaduras, limpieza abrasiva y aplicación de epoxi 100% sólidos.',
    items: [
      {
        codigo: '6.12.1',
        capituloCodigo: '6.12',
        descripcion:
          'Remoción de vigas soportes IPN del techo del tanque de material acero estructural',
        unidad: 'kg',
        cantidad: 350,
      },
      {
        codigo: '6.12.2',
        capituloCodigo: '6.12',
        descripcion:
          'Suministro, fabricación e instalación de vigas soportes IPN del techo del tanque de material acero estructural',
        unidad: 'kg',
        cantidad: 350,
      },
      {
        codigo: '6.12.3',
        capituloCodigo: '6.12',
        descripcion: 'Reparación de cordones de soldadura en las planchas del techo',
        unidad: 'm',
        cantidad: 20,
      },
      {
        codigo: '6.12.4',
        capituloCodigo: '6.12',
        descripcion: 'Realizar limpieza abrasiva con arena sílice a las planchas del techo',
        unidad: 'm²',
        cantidad: 2600,
      },
      {
        codigo: '6.12.5',
        capituloCodigo: '6.12',
        descripcion: 'Suministro y aplicación de epoxi 100% sólido a las planchas del techo',
        unidad: 'm²',
        cantidad: 2600,
      },
    ],
  },
  {
    codigo: '6.13',
    titulo: 'ESCALERA ESPIRAL Y PLATAFORMA DE MEDICIÓN',
    descripcionCapitulo:
      'Preparación de superficie con arena sílice y esquema epoxi-poliuretano de la escalera helicoidal y plataforma superior de medición.',
    items: [
      {
        codigo: '6.13.1',
        capituloCodigo: '6.13',
        descripcion: 'Realizar limpieza abrasiva con arena silice a la escalera de espiral',
        unidad: 'm²',
        cantidad: 60,
      },
      {
        codigo: '6.13.2',
        capituloCodigo: '6.13',
        descripcion:
          'Suministro y aplicación de fondo epoxico de alto espesor a la escalera de espiral',
        unidad: 'm²',
        cantidad: 60,
      },
      {
        codigo: '6.13.3',
        capituloCodigo: '6.13',
        descripcion: 'Suministro y aplicación de esmalte poliuretano a la escalera de espiral',
        unidad: 'm²',
        cantidad: 60,
      },
    ],
  },
  {
    codigo: '6.14',
    titulo: 'BARANDA PERIMETRAL',
    descripcionCapitulo:
      'Limpieza abrasiva, fondo epóxico de alto espesor y acabado poliuretano amarillo seguridad RAL 1003 en baranda perimetral del techo.',
    items: [
      {
        codigo: '6.14.1',
        capituloCodigo: '6.14',
        descripcion:
          'Realizar limpieza abrasiva con arena silice a la baranda perimetral del tanque',
        unidad: 'm²',
        cantidad: 15,
      },
      {
        codigo: '6.14.2',
        capituloCodigo: '6.14',
        descripcion:
          'Suministro y aplicación de fondo epoxico de alto espesor a la baranda perimetral del tanque',
        unidad: 'm²',
        cantidad: 15,
      },
      {
        codigo: '6.14.3',
        capituloCodigo: '6.14',
        descripcion:
          'Suministro y aplicación esmalte poliuretano color amarillo RAL 1003 a la baranda perimetral del tanque',
        unidad: 'm²',
        cantidad: 15,
      },
    ],
  },
  {
    codigo: '6.15',
    titulo: 'TUBERIAS ASOCIADAS AL TANQUE',
    descripcionCapitulo:
      'Preparación de superficie y recubrimiento anticorrosivo de tuberías de entrada, salida, espuma, drenaje de fondo y soportes.',
    items: [
      {
        codigo: '6.15.1',
        capituloCodigo: '6.15',
        descripcion:
          'Realizar limpieza abrasiva con arena silice a las tuberías de entrada, salida, espuma, drenaje de fondo y soportes',
        unidad: 'm²',
        cantidad: 125,
      },
      {
        codigo: '6.15.2',
        capituloCodigo: '6.15',
        descripcion:
          'Suministro y aplicación de fondo epoxico de alto espesor a las tuberías de entrada, salida, espuma, drenaje de fondo y soportes',
        unidad: 'm²',
        cantidad: 125,
      },
      {
        codigo: '6.15.3',
        capituloCodigo: '6.15',
        descripcion:
          'Suministro y aplicación de esmalte poliuretano a las tuberías de entrada, salida, espuma, drenaje de fondo y soportes',
        unidad: 'm²',
        cantidad: 125,
      },
    ],
  },
  {
    codigo: '6.16',
    titulo: 'PLATAFORMA DE MANIOBRA DE VÁLVULAS',
    descripcionCapitulo:
      'Preparación de superficie y esquema completo epoxi-poliuretano en plataforma de cruce de tuberías de entrada y salida de producto.',
    items: [
      {
        codigo: '6.16.1',
        capituloCodigo: '6.16',
        descripcion:
          'Realizar limpieza abrasiva con arena silice a la plataforma de cruce de tuberías de entrada y salida de producto del tanque',
        unidad: 'm²',
        cantidad: 35,
      },
      {
        codigo: '6.16.2',
        capituloCodigo: '6.16',
        descripcion:
          'Suministro y aplicación de fondo epoxico de alto espesor a la plataforma de cruce de tuberías de entrada y salida de producto del tanque.',
        unidad: 'm²',
        cantidad: 35,
      },
      {
        codigo: '6.16.3',
        capituloCodigo: '6.16',
        descripcion:
          'Suministro y aplicación de esmalte poliuretano a la plataforma de cruce de tuberías de entrada y salida de producto del tanque.',
        unidad: 'm²',
        cantidad: 35,
      },
    ],
  },
  {
    codigo: '6.17',
    titulo: 'SISTEMA CONTRA INCENDIOS',
    descripcionCapitulo:
      'Partidas incorporadas en la Revisión 4 para fabricación de arreglo de prueba Ø 4", adecuación del sistema de formación de espuma y mantenimiento PHB.',
    notaCapitulo: 'Incorporado en Rev. 4 (07/02/2025).',
    items: [
      {
        codigo: '6.17.1',
        capituloCodigo: '6.17',
        descripcion:
          'Fabricación, Soldadura E Instalación De Arreglo Para Prueba Del Sistema De Espuma Contra Incendio De Ø 4".',
        unidad: 'act',
        cantidad: 1,
      },
      {
        codigo: '6.17.2',
        capituloCodigo: '6.17',
        descripcion: 'Adecuación Del Arreglo Del Sistema De Formación De Espuma.',
        unidad: 'act',
        cantidad: 1,
      },
      {
        codigo: '6.17.3',
        capituloCodigo: '6.17',
        descripcion: 'Mantenimiento Del Sistema De Formación De Espuma (Phb).',
        unidad: 'act',
        cantidad: 1,
      },
    ],
  },
  {
    codigo: '6.18',
    titulo: 'OBRAS ELÉCTRICAS',
    descripcionCapitulo:
      'Empalmes exotérmicos de puesta a tierra, desmontaje e instalación/adecuación de instrumentación de nivel alto-bajo y sistema eléctrico/alumbrado.',
    notaCapitulo:
      'Nota de trazabilidad PDF: en la tabla impresa pág. 11 el documento repite 6.17.1–6.17.4 por error editorial; en el Alcance (págs. 103–105) corresponden a 6.18.1–6.18.4.',
    items: [
      {
        codigo: '6.18.1',
        codigoTablaPdf: '6.17.1',
        capituloCodigo: '6.18',
        descripcion:
          'Realizar empalme con soldaduras exotérmicas del cable de aterramiento al tanque.',
        unidad: 'und',
        cantidad: 6,
      },
      {
        codigo: '6.18.2',
        codigoTablaPdf: '6.17.2',
        capituloCodigo: '6.18',
        descripcion:
          'Desmontaje del sistema de instrumentación de medición de alto y bajo de nivel del tanque',
        unidad: 'act',
        cantidad: 1,
      },
      {
        codigo: '6.18.3',
        codigoTablaPdf: '6.17.3',
        capituloCodigo: '6.18',
        descripcion:
          'Instalación y adecuación del sistema de instrumentación de alto y bajo nivel del tanque.',
        unidad: 'act',
        cantidad: 1,
      },
      {
        codigo: '6.18.4',
        codigoTablaPdf: '6.17.4',
        capituloCodigo: '6.18',
        descripcion: 'Sistema eléctrico y alumbrado del tanque.',
        unidad: 'act',
        cantidad: 1,
        formaPagoNota:
          'Forma de pago: 30% inicio bancada / 20% suministro e instalación / 30% inicio de pruebas / 20% cierre.',
      },
    ],
  },
  {
    codigo: '6.19',
    titulo: 'OBRAS CIVILES',
    descripcionCapitulo:
      'Sello perimetral elastomérico/bituminoso entre plato anular y berma de concreto del tanque.',
    notaCapitulo:
      'Nota de trazabilidad PDF: en la tabla impresa pág. 11 aparece numerado 6.18 / 6.18.1 y en Índice pág. 14 y Alcance pág. 106 como 6.19 / 6.19.1.',
    items: [
      {
        codigo: '6.19.1',
        codigoTablaPdf: '6.18.1',
        capituloCodigo: '6.19',
        descripcion:
          'Suministro y colocación de sellador entre las juntas del plato anular y la berma del tanque',
        unidad: 'm',
        cantidad: 106,
      },
    ],
  },
  {
    codigo: '6.20',
    titulo: 'TABLAS DE CAPACIDAD DE ALMACENAMIENTO',
    descripcionCapitulo:
      'Recertificación metrológica y emisión de tablas de aforo/capacidad de almacenamiento aprobadas para TK 23-01.',
    items: [
      {
        codigo: '6.20.1',
        capituloCodigo: '6.20',
        descripcion:
          'Realizar la re certificación de las tablas de capacidad de almacenamiento del tanque',
        unidad: 'act',
        cantidad: 1,
        formaPagoNota:
          'Forma de pago: 50% al desarrollo de certificación en campo / 50% al entregar informe y tablas aprobadas.',
      },
    ],
  },
];

export const ALL_COMPUTOS_METRICOS_ITEMS: ComputoMetricItem[] =
  COMPUTOS_METRICOS_CHAPTERS.flatMap((chap) => chap.items);

export interface ComputoPricingEntry {
  unitPriceUsd: number;
  executedQty: number;
  notes?: string;
}

export type ComputoPricingMap = Record<string, ComputoPricingEntry>;

const COMPUTOS_PRICING_STORAGE_KEY = 'sgm_api653_computos_metricos_pricing_v1';

export function loadComputosPricingMap(): ComputoPricingMap {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(COMPUTOS_PRICING_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, Partial<ComputoPricingEntry>>;
    const clean: ComputoPricingMap = {};
    Object.entries(parsed).forEach(([code, entry]) => {
      if (!entry || typeof entry !== 'object') return;
      clean[code] = {
        unitPriceUsd: Math.max(0, Number(entry.unitPriceUsd) || 0),
        executedQty: Math.max(0, Number(entry.executedQty) || 0),
        notes: typeof entry.notes === 'string' ? entry.notes : undefined,
      };
    });
    return clean;
  } catch {
    return {};
  }
}

export function saveComputosPricingMap(map: ComputoPricingMap): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(COMPUTOS_PRICING_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // Ignore storage error
  }
}

export function resetComputosPricingToZero(): ComputoPricingMap {
  const empty: ComputoPricingMap = {};
  saveComputosPricingMap(empty);
  return empty;
}

export interface ComputoMetricOverrideEntry {
  descripcion?: string;
  unidad?: string;
  cantidad?: number;
  categoria?: string;
}

export type ComputoMetricOverridesMap = Record<string, ComputoMetricOverrideEntry>;

const COMPUTOS_OVERRIDES_STORAGE_KEY = 'sgm_api653_computos_metricos_overrides_v1';

export function loadComputosOverridesMap(): ComputoMetricOverridesMap {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(COMPUTOS_OVERRIDES_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, Partial<ComputoMetricOverrideEntry>>;
    const clean: ComputoMetricOverridesMap = {};
    Object.entries(parsed).forEach(([code, entry]) => {
      if (!entry || typeof entry !== 'object') return;
      clean[code] = {
        descripcion: typeof entry.descripcion === 'string' ? entry.descripcion : undefined,
        unidad: typeof entry.unidad === 'string' ? entry.unidad : undefined,
        cantidad:
          typeof entry.cantidad === 'number' && Number.isFinite(entry.cantidad)
            ? Math.max(0, entry.cantidad)
            : undefined,
        categoria: typeof entry.categoria === 'string' ? entry.categoria : undefined,
      };
    });
    return clean;
  } catch {
    return {};
  }
}

export function saveComputosOverridesMap(map: ComputoMetricOverridesMap): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(COMPUTOS_OVERRIDES_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // Ignore storage error
  }
}

export function buildComputosMetricosJsonArray(
  overridesMap: ComputoMetricOverridesMap = {},
  liveChapters: ComputoMetricChapter[] = COMPUTOS_METRICOS_CHAPTERS,
  newCodeSet: Set<string> = new Set()
): Array<{
  item: string;
  categoria: string;
  descripcion: string;
  unidad: string;
  cantidad: number | null;
  nuevaPartidaEett?: boolean;
}> {
  const rows: Array<{
    item: string;
    categoria: string;
    descripcion: string;
    unidad: string;
    cantidad: number | null;
    nuevaPartidaEett?: boolean;
  }> = [];

  liveChapters.forEach((chap) => {
    const catLabel =
      chap.codigo === '6.19' ? `${chap.titulo} (6.18 en doc.)` : chap.titulo;
    rows.push({
      item: chap.codigo,
      categoria: catLabel,
      descripcion: '',
      unidad: '',
      cantidad: null,
    });

    chap.items.forEach((it) => {
      const ov = overridesMap[it.codigo];
      const itemLabel = it.codigoTablaPdf
        ? `${it.codigo} (${it.codigoTablaPdf} en doc.)`
        : it.codigo;
      const isNew = newCodeSet.has(it.codigo) || newCodeSet.has(it.codigo.toLowerCase());
      rows.push({
        item: itemLabel,
        categoria: ov?.categoria ?? chap.titulo,
        descripcion: ov?.descripcion ?? it.descripcion,
        unidad: ov?.unidad ?? it.unidad,
        cantidad: ov?.cantidad ?? it.cantidad,
        ...(isNew ? { nuevaPartidaEett: true } : {}),
      });
    });
  });

  return rows;
}

export async function buildComputosMetricosExcelBlob(
  pricingMap: ComputoPricingMap,
  overridesMap: ComputoMetricOverridesMap = {},
  liveChapters: ComputoMetricChapter[] = COMPUTOS_METRICOS_CHAPTERS,
  newCodeSet: Set<string> = new Set()
): Promise<Blob> {
  const totalLiveItems = liveChapters.reduce((acc, c) => acc + c.items.length, 0);
  const totalNewItems = liveChapters.reduce(
    (acc, c) => acc + c.items.filter((i) => newCodeSet.has(i.codigo) || newCodeSet.has(i.codigo.toLowerCase())).length,
    0
  );
  const workbook = new ExcelJS.Workbook();
  workbook.creator = INSTITUTIONAL_META.empresa;
  workbook.created = new Date();

  const ws = workbook.addWorksheet('Cómputos Métricos TK 23-01', {
    views: [{ state: 'frozen', ySplit: 6 }],
  });

  ws.columns = [
    { width: 12 },
    { width: 14 },
    { width: 64 },
    { width: 12 },
    { width: 14 },
    { width: 14 },
    { width: 14 },
    { width: 16 },
    { width: 18 },
    { width: 18 },
    { width: 34 },
  ];

  ws.getRow(1).height = 38;
  ws.getRow(2).height = 20;
  ws.getRow(3).height = 18;
  ws.getRow(4).height = 18;

  addOfficialLogoToExcelWorksheet(workbook, ws, {
    tlCol: 0,
    tlRow: 0,
    heightPx: 44,
  });

  ws.mergeCells('C1:K1');
  const titleCell = ws.getCell('C1');
  titleCell.value = `CÓMPUTOS MÉTRICOS OFICIALES · ${COMPUTOS_DOCUMENT_META.codigoDocumento} (${COMPUTOS_DOCUMENT_META.revision})`;
  titleCell.font = { bold: true, size: 13, color: { argb: 'FF0F172A' } };
  titleCell.alignment = { vertical: 'middle', horizontal: 'left' };

  ws.mergeCells('C2:K2');
  const subCell = ws.getCell('C2');
  subCell.value = COMPUTOS_DOCUMENT_META.titulo;
  subCell.font = { bold: true, size: 10, color: { argb: 'FF1E3A8A' } };

  ws.mergeCells('A3:K3');
  ws.getCell('A3').value =
    `Equipo: ${COMPUTOS_DOCUMENT_META.tanqueReferencia} (${COMPUTOS_DOCUMENT_META.tipoTecho} · Ø ${COMPUTOS_DOCUMENT_META.diametroM} m × H ${COMPUTOS_DOCUMENT_META.alturaM} m · ${COMPUTOS_DOCUMENT_META.producto}) · Emisión: ${COMPUTOS_DOCUMENT_META.fechaEmision} · Sello Comisión: ${COMPUTOS_DOCUMENT_META.fechaSelloComision}`;
  ws.getCell('A3').font = { size: 9, color: { argb: 'FF334155' } };

  ws.mergeCells('A4:K4');
  ws.getCell('A4').value =
    `Total Capítulos: ${liveChapters.length} (6.1 a 6.20) · Total Partidas: ${totalLiveItems}${totalNewItems > 0 ? ` (${totalNewItems} nueva(s) EETT en AMARILLO)` : ''} · Contratista: ${INSTITUTIONAL_META.empresa}`;
  ws.getCell('A4').font = { size: 9, color: { argb: totalNewItems > 0 ? 'FF713F12' : 'FF475569' }, bold: totalNewItems > 0 };

  const headerRow = ws.getRow(6);
  headerRow.values = [
    'Partida',
    'Ref. PDF',
    'Descripción de la Partida / Capítulo',
    'Unidad',
    'Cant. Contrato',
    'Cant. Ejecutada',
    '% Avance',
    'P.U. (USD)',
    'Monto Contrato (USD)',
    'Monto Ejecutado (USD)',
    'Forma de Pago / Nota Técnica',
  ];
  headerRow.height = 24;
  headerRow.eachCell((cell) => {
    cell.font = { bold: true, size: 9, color: { argb: 'FFFFFFFF' } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0F172A' } };
    cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
    cell.border = {
      top: { style: 'thin', color: { argb: 'FFCBD5E1' } },
      bottom: { style: 'thin', color: { argb: 'FFCBD5E1' } },
      left: { style: 'thin', color: { argb: 'FFCBD5E1' } },
      right: { style: 'thin', color: { argb: 'FFCBD5E1' } },
    };
  });

  let rowIdx = 7;
  let grandTotalContrato = 0;
  let grandTotalEjecutado = 0;

  liveChapters.forEach((chap) => {
    const chapRow = ws.getRow(rowIdx++);
    ws.mergeCells(`A${chapRow.number}:K${chapRow.number}`);
    const chapTitle =
      chap.codigo === '6.19' ? `${chap.titulo} (6.18 en doc.)` : chap.titulo;
    chapRow.getCell(1).value = `${chap.codigo} — ${chapTitle}${chap.notaCapitulo ? ` (${chap.notaCapitulo})` : ''}`;
    chapRow.getCell(1).font = { bold: true, size: 9.5, color: { argb: 'FF0C4A6E' } };
    chapRow.getCell(1).fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: 'FFE0F2FE' },
    };
    chapRow.height = 20;

    chap.items.forEach((item) => {
      const ov = overridesMap[item.codigo];
      const effDesc = ov?.descripcion ?? item.descripcion;
      const effUnit = ov?.unidad ?? item.unidad;
      const effQty = ov?.cantidad ?? item.cantidad;
      const entry = pricingMap[item.codigo] ?? { unitPriceUsd: 0, executedQty: 0 };
      const pct = effQty > 0 ? Math.min(1, entry.executedQty / effQty) : 0;
      const montoContrato = effQty * entry.unitPriceUsd;
      const montoEjecutado = entry.executedQty * entry.unitPriceUsd;
      grandTotalContrato += montoContrato;
      grandTotalEjecutado += montoEjecutado;
      const isNew = newCodeSet.has(item.codigo) || newCodeSet.has(item.codigo.toLowerCase());

      const r = ws.getRow(rowIdx++);
      r.values = [
        item.codigoTablaPdf ? `${item.codigo} (${item.codigoTablaPdf} en doc.)` : isNew ? `${item.codigo} [NUEVA]` : item.codigo,
        isNew ? 'NUEVA EETT' : item.codigoTablaPdf ?? item.codigo,
        effDesc,
        effUnit,
        effQty,
        entry.executedQty,
        pct,
        entry.unitPriceUsd,
        montoContrato,
        montoEjecutado,
        entry.notes || item.formaPagoNota || item.alcanceTecnico || '',
      ];
      if (isNew) {
        for (let c = 1; c <= 11; c++) {
          r.getCell(c).fill = {
            type: 'pattern',
            pattern: 'solid',
            fgColor: { argb: 'FFFEF08A' },
          };
          r.getCell(c).border = {
            top: { style: 'thin', color: { argb: 'FFEAB308' } },
            bottom: { style: 'thin', color: { argb: 'FFEAB308' } },
            left: { style: 'thin', color: { argb: 'FFCBD5E1' } },
            right: { style: 'thin', color: { argb: 'FFCBD5E1' } },
          };
        }
      }
      r.getCell(1).font = { bold: true, size: 9, color: { argb: isNew ? 'FF713F12' : 'FF0F172A' } };
      r.getCell(2).font = { bold: isNew, size: 8.5, color: { argb: isNew ? 'FF713F12' : 'FF334155' } };
      r.getCell(4).alignment = { horizontal: 'center', vertical: 'middle' };
      r.getCell(5).numFmt = '#,##0.##';
      r.getCell(6).numFmt = '#,##0.##';
      r.getCell(7).numFmt = '0.0%';
      r.getCell(8).numFmt = '$#,##0.00';
      r.getCell(9).numFmt = '$#,##0.00';
      r.getCell(10).numFmt = '$#,##0.00';
      r.getCell(3).alignment = { wrapText: true, vertical: 'middle' };
      r.getCell(11).alignment = { wrapText: true, vertical: 'middle' };
    });
  });

  const totalRow = ws.getRow(rowIdx + 1);
  ws.mergeCells(`A${totalRow.number}:H${totalRow.number}`);
  totalRow.getCell(1).value = `TOTAL GENERAL CÓMPUTOS MÉTRICOS (${totalLiveItems} PARTIDAS${totalNewItems > 0 ? ` · ${totalNewItems} NUEVA(S)` : ''})`;
  totalRow.getCell(1).font = { bold: true, size: 10 };
  totalRow.getCell(9).value = grandTotalContrato;
  totalRow.getCell(9).numFmt = '$#,##0.00';
  totalRow.getCell(9).font = { bold: true, size: 10 };
  totalRow.getCell(10).value = grandTotalEjecutado;
  totalRow.getCell(10).numFmt = '$#,##0.00';
  totalRow.getCell(10).font = { bold: true, size: 10 };

  const buffer = await workbook.xlsx.writeBuffer();
  return new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
}

export function buildComputosMetricosPdfBlob(
  pricingMap: ComputoPricingMap,
  overridesMap: ComputoMetricOverridesMap = {},
  liveChapters: ComputoMetricChapter[] = COMPUTOS_METRICOS_CHAPTERS,
  newCodeSet: Set<string> = new Set()
): Blob {
  const totalLiveItems = liveChapters.reduce((acc, c) => acc + c.items.length, 0);
  const totalNewItems = liveChapters.reduce(
    (acc, c) => acc + c.items.filter((i) => newCodeSet.has(i.codigo) || newCodeSet.has(i.codigo.toLowerCase())).length,
    0
  );
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'letter' });
  const pageWidth = doc.internal.pageSize.getWidth();

  drawOfficialLogoInPdf(doc, 12, 9, 34, 13, true);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(15, 23, 42);
  doc.text(
    `CÓMPUTOS MÉTRICOS OFICIALES · ${COMPUTOS_DOCUMENT_META.codigoDocumento} (${COMPUTOS_DOCUMENT_META.revision})`,
    50,
    14
  );

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(51, 65, 85);
  doc.text(
    `${COMPUTOS_DOCUMENT_META.titulo} | Equipo: ${COMPUTOS_DOCUMENT_META.tanqueReferencia} (${COMPUTOS_DOCUMENT_META.diametroM}m x ${COMPUTOS_DOCUMENT_META.alturaM}m · ${COMPUTOS_DOCUMENT_META.producto})`,
    50,
    19
  );
  doc.text(
    `${liveChapters.length} Capítulos (6.1 a 6.20) · ${totalLiveItems} Partidas${totalNewItems > 0 ? ` (${totalNewItems} nueva(s) en amarillo)` : ''} · Emisión: ${COMPUTOS_DOCUMENT_META.fechaEmision} · Sello Comisión: ${COMPUTOS_DOCUMENT_META.fechaSelloComision}`,
    50,
    23.5
  );

  const bodyRows: (string | { content: string; colSpan?: number; styles?: Record<string, unknown> })[][] = [];
  let totalContrato = 0;
  let totalEjecutado = 0;

  liveChapters.forEach((chap) => {
    const chapTitle =
      chap.codigo === '6.19' ? `${chap.titulo} (6.18 en doc.)` : chap.titulo;
    bodyRows.push([
      {
        content: `${chap.codigo} — ${chapTitle} (${chap.items.length} partidas)`,
        colSpan: 8,
        styles: {
          fillColor: [224, 242, 254],
          textColor: [12, 74, 110],
          fontStyle: 'bold',
          fontSize: 7.5,
        },
      },
    ]);

    chap.items.forEach((item) => {
      const ov = overridesMap[item.codigo];
      const effDesc = ov?.descripcion ?? item.descripcion;
      const effUnit = ov?.unidad ?? item.unidad;
      const effQty = ov?.cantidad ?? item.cantidad;
      const entry = pricingMap[item.codigo] ?? { unitPriceUsd: 0, executedQty: 0 };
      const pct = effQty > 0 ? Math.min(100, (entry.executedQty / effQty) * 100) : 0;
      const mContrato = effQty * entry.unitPriceUsd;
      const mEjecutado = entry.executedQty * entry.unitPriceUsd;
      totalContrato += mContrato;
      totalEjecutado += mEjecutado;
      const isNew = newCodeSet.has(item.codigo) || newCodeSet.has(item.codigo.toLowerCase());
      const cellStyles = isNew ? { fillColor: [254, 240, 138], textColor: [113, 63, 18] } : undefined;
      const codeTxt = item.codigoTablaPdf
        ? `${item.codigo} (${item.codigoTablaPdf} en doc.)`
        : isNew
          ? `${item.codigo} [NUEVA]`
          : item.codigo;

      if (cellStyles) {
        bodyRows.push([
          { content: codeTxt, styles: { ...cellStyles, fontStyle: 'bold' } },
          { content: effDesc, styles: cellStyles },
          { content: effUnit, styles: cellStyles },
          { content: effQty.toLocaleString('es-VE'), styles: cellStyles },
          { content: entry.executedQty.toLocaleString('es-VE'), styles: cellStyles },
          { content: `${pct.toFixed(1)}%`, styles: cellStyles },
          { content: `$ ${entry.unitPriceUsd.toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`, styles: cellStyles },
          { content: `$ ${mContrato.toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`, styles: cellStyles },
        ]);
      } else {
        bodyRows.push([
          codeTxt,
          effDesc,
          effUnit,
          effQty.toLocaleString('es-VE'),
          entry.executedQty.toLocaleString('es-VE'),
          `${pct.toFixed(1)}%`,
          `$ ${entry.unitPriceUsd.toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`,
          `$ ${mContrato.toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`,
        ]);
      }
    });
  });

  bodyRows.push([
    {
      content: `TOTAL GENERAL (${totalLiveItems} PARTIDAS${totalNewItems > 0 ? ` · ${totalNewItems} NUEVA(S)` : ''}) · Ejecutado: $ ${totalEjecutado.toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`,
      colSpan: 7,
      styles: { fontStyle: 'bold', fillColor: [241, 245, 249], halign: 'right' },
    },
    {
      content: `$ ${totalContrato.toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`,
      styles: { fontStyle: 'bold', fillColor: [241, 245, 249], halign: 'right' },
    },
  ]);

  autoTable(doc, {
    startY: 28,
    margin: { left: 10, right: 10, bottom: 12 },
    head: [
      [
        'Partida',
        'Descripción',
        'Und.',
        'Cant. Cont.',
        'Cant. Ejec.',
        '% Avance',
        'P.U. (USD)',
        'Subtotal (USD)',
      ],
    ],
    body: bodyRows,
    styles: {
      fontSize: 7,
      cellPadding: 1.6,
      valign: 'middle',
      textColor: [15, 23, 42],
    },
    headStyles: {
      fillColor: [15, 23, 42],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: 7.2,
    },
    columnStyles: {
      0: { cellWidth: 24, fontStyle: 'bold' },
      1: { cellWidth: 'auto' },
      2: { cellWidth: 15, halign: 'center' },
      3: { cellWidth: 21, halign: 'right' },
      4: { cellWidth: 21, halign: 'right' },
      5: { cellWidth: 16, halign: 'right' },
      6: { cellWidth: 24, halign: 'right' },
      7: { cellWidth: 28, halign: 'right' },
    },
    didDrawPage: (data) => {
      const pageH = doc.internal.pageSize.getHeight();
      doc.setFontSize(7);
      doc.setTextColor(100, 116, 139);
      doc.text(
        `${INSTITUTIONAL_META.empresa} · Cómputos Métricos ${COMPUTOS_DOCUMENT_META.codigoDocumento} · Pág. ${data.pageNumber}`,
        pageWidth - 10,
        pageH - 5,
        { align: 'right' }
      );
    },
  });

  return doc.output('blob');
}
