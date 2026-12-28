import { emitLocalStoreChanged } from '../utils/cloudSyncBus';
import { INSTITUTIONAL_META } from './activitiesData';
import type { DigitalSignatureRecord } from './cierreT2307Data';
import {
  ALL_COMPUTOS_METRICOS_ITEMS,
  COMPUTOS_DOCUMENT_META,
  COMPUTOS_METRICOS_CHAPTERS,
  COMPUTOS_METRICOS_PDF_PATH,
  ComputoMetricItem,
} from './computosMetricosData';
import {
  getLiveAllComputosItems,
  getLiveComputosChapters,
  getLiveNewPartidaEettDetail,
  getLiveNewPartidaMap,
} from '../utils/livePartidasCatalog';

// =====================================================================
// DOCUMENT METADATA & APPROVAL MATRIX (GTEC-IM-ET-2023-009 Rev. 4)
// =====================================================================

export interface EettApprovalMember {
  rolDocumento: 'Elaborado' | 'Revisado' | 'Revisado (Ambiente)' | 'Revisado (SI-HO)' | 'Aprobado';
  nombre: string;
  indicador: string;
  cargo: string;
  gerencia: string;
}

export const T2301_EETT_DOC_META = {
  codigoDocumento: 'GTEC-IM-ET-2023-009',
  revision: 'Rev. 4',
  descripcionRevision: 'Incorporación de partidas Sistema Contra Incendio',
  fechaEmision: '07/02/2025',
  fechaSelloComision: '16 SEP 2025',
  comisionSello: 'Comisión Única de Contratación PDVSA Mercado Nacional Distrito Metropolitano',
  titulo:
    'Mantenimiento Preventivo (Limpieza e Inspección) Tanque TK 23-01 — PD Guatire, Edo. Miranda',
  tanque: 'TK 23-01',
  tipoTecho: 'Techo cónico',
  diametroM: 33.53,
  alturaM: 14.63,
  producto: 'DIESEL',
  ubicacion: 'Planta de Distribución (PD) Guatire, Municipio Zamora, Estado Miranda',
  coordenadas: '10.49049 N, -66.55672 E',
  duracionMeses: 7,
  prorrogaAnticipacionDias: 15,
  garantiaMeses: 12,
  garantiaBaseLegal: 'Art. 1637 del Código Civil Venezolano (Secc. 18, págs. 92–93)',
  paginasPdfTotal: 250,
  paginasComputos: 'Págs. impares 1–11 (109 partidas, caps. 6.1–6.20)',
  paginasAlcance: 'Págs. 13–108 (Pág. 1–96 de 96: Alcance, Medición y Forma de Pago)',
  paginasEett: 'Págs. 109–249 (Pág. 1–141 de 141: Especificaciones Técnicas + Anexo A)',
  pdfPath: COMPUTOS_METRICOS_PDF_PATH,
  unidadesMedicionSecc5: [
    'act',
    'días',
    'kg',
    'km',
    'm',
    'm²',
    'm²/día',
    'm³',
    'm³ x km',
    'pza',
    'und',
  ],
  aprobadores: [
    {
      rolDocumento: 'Elaborado',
      nombre: 'José Machado',
      indicador: 'MACHADOJEQ',
      cargo: 'Sup. de Mantenimiento',
      gerencia: 'Gerencia Técnica',
    },
    {
      rolDocumento: 'Revisado',
      nombre: 'Jonathan Nieto / Alexander Vanegas',
      indicador: 'NIETOJN / VANEGASA',
      cargo: 'Supte. Ing. Mtto. / Analista Mtto.',
      gerencia: 'Gerencia Técnica',
    },
    {
      rolDocumento: 'Revisado (Ambiente)',
      nombre: 'Bernardet Fajardo',
      indicador: 'FAJARDOBL',
      cargo: 'Supte. de Ambiente',
      gerencia: 'DECYSN Dtto. Metropolitano',
    },
    {
      rolDocumento: 'Revisado (SI-HO)',
      nombre: 'Dimas Chirinos',
      indicador: 'CHIRINOSDGX',
      cargo: 'Supte. SI-HO',
      gerencia: 'DECYSN Dtto. Metropolitano',
    },
    {
      rolDocumento: 'Aprobado',
      nombre: 'Jonathan Nieto',
      indicador: 'NIETOJN',
      cargo: 'Supte. Ing. de Mantenimiento',
      gerencia: 'Gerencia Técnica',
    },
    {
      rolDocumento: 'Aprobado',
      nombre: 'Francisco Mata',
      indicador: 'MATAFO',
      cargo: 'Supte. Plantas y Poliductos',
      gerencia: 'DECYSN Dtto. Metropolitano',
    },
    {
      rolDocumento: 'Aprobado',
      nombre: 'Gregory Soriano',
      indicador: 'SORIANOG',
      cargo: 'Gerente Plantas y Poliductos',
      gerencia: 'Dtto. Metropolitano',
    },
  ] as EettApprovalMember[],
};

export const T2301_PRECONDICIONES_VALUACION = [
  {
    id: 'informe_2dias',
    titulo: 'Informe de Ejecución 2 días antes',
    referencia: 'Secc. 8 / Secc. 14 (pág. 72)',
    detalle:
      'La Contratista debe presentar valuación, soporte técnico, cómputos métricos ejecutados e informe fotográfico al menos 2 días antes del corte de cada valuación.',
  },
  {
    id: 'evaluacion_actuacion',
    titulo: 'Evaluación de Actuación adjunta',
    referencia: 'Secc. 14 (pág. 72)',
    detalle:
      'Cada valuación se acompaña de la Evaluación de Actuación del período emitida por la supervisión de PDVSA.',
  },
  {
    id: 'autorizacion_adicionales',
    titulo: 'Cero pagos sin autorización escrita previa',
    referencia: 'Secc. 8 / Consideraciones (pág. 65)',
    detalle:
      'No se reconocerán aumentos de obra ni trabajos adicionales sin autorización escrita previa del Representante de PDVSA / Comité de Contratación. Notificar desviaciones con ≥ 1 semana de antelación.',
  },
  {
    id: 'prelacion_planos',
    titulo: 'Prelación de dimensiones en planos',
    referencia: 'Secc. 5 (págs. 15–16)',
    detalle:
      'Las dimensiones indicadas en planos prevalecen sobre mediciones en sitio salvo autorización escrita expresa de PDVSA.',
  },
  {
    id: 'tiempo_climatico',
    titulo: 'Sin pago compensatorio por clima adverso',
    referencia: 'Consideraciones (pág. 69)',
    detalle:
      'No proceden pagos compensatorios por tiempos perdidos debido a lluvias o condiciones atmosféricas adversas que impidan arenado, pintura o trabajos en altura.',
  },
  {
    id: 'informe_final_cierre',
    titulo: 'Informe Técnico Final (condición de pago final)',
    referencia: 'Secc. 14 / Cierre',
    detalle:
      'El pago de la última valuación está condicionado a la entrega y aprobación del Informe Técnico Final (plazo: 10 días hábiles post-cierre; correcciones en 5 días hábiles sin costo adicional).',
  },
  {
    id: 'garantia_12m',
    titulo: 'Garantía de Buena Ejecución (12 meses)',
    referencia: 'Secc. 18 (págs. 92–93) · Art. 1637 Código Civil',
    detalle:
      'La Contratista responde por defectos de mano de obra, materiales, soldadura y recubrimientos durante 12 meses contados desde la aceptación provisional.',
  },
];

// =====================================================================
// PARTIDA-LEVEL EETT, MILESTONES, SUPPORTS & BOMS (6.1.1 – 6.20.1)
// =====================================================================

export interface PaymentMilestone {
  id: string;
  label: string;
  pct: number; // 0..100, sum = 100
}

export interface PartidaEettDetail {
  codigo: string;
  codigoDocumentoAlcance: string;
  paginaAlcanceRef: string;
  alcanceCompleto: string;
  medicion: string;
  formaPago: string;
  hitosPago: PaymentMilestone[];
  soportesExigidos: string[];
  normasAplicables: string[];
  bomAccesorios?: string[];
  alertaNota?: string;
}

const SINGLE_100: PaymentMilestone[] = [
  { id: 'h100', label: '100% — Partida ejecutada, inspeccionada y aceptada por PDVSA', pct: 100 },
];

// Helper to build consistent detailed records per chapter
function buildPartidaDetail(item: ComputoMetricItem): PartidaEettDetail {
  const code = item.codigo;
  const ch = item.capituloCodigo;
  const desc = item.descripcion;

  // Defaults by chapter (overridden below with exact PDF details for every special partida)
  let codigoDocumentoAlcance = code;
  let paginaAlcanceRef = 'Págs. 13–108';
  let alcanceCompleto = item.alcanceTecnico || desc;
  let medicion = `Se medirá por ${item.unidad} efectivamente ejecutada, verificada y aprobada en sitio por el Representante de PDVSA.`;
  let formaPago = `Se pagará al precio unitario contractual por cada ${item.unidad} medida y aprobada, previa entrega de soportes técnicos y fotográficos.`;
  let hitosPago: PaymentMilestone[] = SINGLE_100;
  let soportesExigidos: string[] = [
    'Cómputos métricos ejecutados firmados por PDVSA y Contratista',
    'Informe fotográfico antes / durante / después',
    'Permiso de trabajo SI-HO vigente (frío/caliente/espacio confinado)',
  ];
  let normasAplicables: string[] = ['GTEC-IM-ET-2023-009 Rev. 4', 'PDVSA SI-S-04', 'API Std 653'];
  let bomAccesorios: string[] | undefined;
  let alertaNota: string | undefined;

  if (ch === '6.1') {
    paginaAlcanceRef = 'Págs. 17–21 (Secc. 6.1)';
    normasAplicables = ['PDVSA HO-H-20 pto. 6.4', 'PDVSA SI-S-04', 'GTEC-IM-ET-2023-009 Rev. 4'];
    if (code === '6.1.1') {
      alcanceCompleto =
        'Comprende el traslado, descarga, posicionamiento y verificación de seguridad de todos los equipos mayores y menores, herramientas y personal necesario para ejecutar el mantenimiento del TK 23-01 en PD Guatire.';
      medicion = 'Actividad (act) única verificada al ingreso completo y operativo de equipos en planta.';
      formaPago = '100% al completar la movilización e instalación operativa de equipos avalada por PDVSA.';
      soportesExigidos = [
        'Acta de movilización e inspección pre-arranque de equipos',
        'Certificados SENCAMER / operatividad de equipos de izamiento y compresores',
        'Registro fotográfico de llegada y posicionamiento',
      ];
    } else if (code === '6.1.2') {
      alcanceCompleto =
        'Retiro de todos los equipos, herramientas, materiales sobrantes y limpieza final del área asignada una vez concluidos los trabajos de campo y pruebas.';
      medicion = 'Actividad (act) única verificada con el área completamente despejada y limpia.';
      formaPago = '100% al culminar la desmovilización y obtener conformidad de PDVSA.';
      soportesExigidos = [
        'Acta de desmovilización y entrega de área limpia',
        'Informe fotográfico de área liberada',
        'Constancia de retiro de residuos y sobrantes',
      ];
    } else if (code === '6.1.3') {
      alcanceCompleto =
        'Suministro, instalación, operación y retiro de 2 tráileres de oficina de 16,0 m² c/u (1 PDVSA + 1 Contratista), baños/sanitarios según PDVSA HO-H-20 pto. 6.4, agua potable/hielo, generador eléctrico, impresora 3-en-1 nueva c/ cartuchos, 2 escritorios, 2 sillas, archivo 3 gavetas, repisa 3 niveles, enfriador de agua mineral y resmas carta/oficio.';
      medicion = 'Actividad (act) dividida en dos hitos contractuales verificables en sitio.';
      formaPago = '70% al finalizar la construcción/instalación operativa y 30% al retirar y limpiar el área tras desmovilización.';
      hitosPago = [
        { id: 'h70', label: '70% — Instalación operativa completa (2 tráileres 16 m², sanitarios, mobiliario)', pct: 70 },
        { id: 'h30', label: '30% — Retiro final y limpieza de área tras desmovilización', pct: 30 },
      ];
      soportesExigidos = [
        'Acta de recepción de 2 tráileres (16 m² c/u) y dotación completa (Hito 70%)',
        'Verificación de sanitarios conforme PDVSA HO-H-20 pto. 6.4',
        'Acta de retiro y limpieza final del área (Hito 30%)',
        'Registro fotográfico de instalación y retiro',
      ];
      bomAccesorios = [
        '2 tráileres de 16,0 m² equipados (PDVSA + Contratista)',
        '1 impresora multifuncional 3-en-1 nueva con cartuchos',
        '2 escritorios, 2 sillas, 1 archivo 3 gavetas, 1 repisa 3 niveles',
        '1 enfriador de agua mineral + resmas carta/oficio',
        'Generador eléctrico y baños/sanitarios (HO-H-20 pto. 6.4)',
      ];
    }
  } else if (ch === '6.2') {
    paginaAlcanceRef = 'Págs. 22–31 (Secc. 6.2)';
    normasAplicables = [
      'API 2015',
      'API 2217A',
      'Decreto 2635 Arts. 49, 50 y 53',
      'Decreto 883 Art. 10',
      'PDVSA HO-H-16',
      'SSPC-SP-1',
    ];
    if (code === '6.2.1') {
      alcanceCompleto =
        'Aislamiento físico completo del TK 23-01 (ciegos/bridas ciegas en líneas de entrada, salida, drenaje, contra incendio e instrumentación) con etiquetado LOTO.';
      formaPago = '100% al quedar físicamente aislada la unidad y verificada por Operaciones y SI-HO PDVSA.';
      soportesExigidos = [
        'Lista de ciegos / esquema de aislamiento físico firmado',
        'Registro LOTO y permiso de trabajo',
        'Fotografías de bridas ciegas instaladas',
      ];
    } else if (code === '6.2.2') {
      alcanceCompleto =
        'Desgasificación y ventilación forzada del tanque hasta alcanzar atmósfera segura (LEL = 0%, O₂ 19,5–23,5%, H₂S/CO dentro de norma) conforme API 2015 y API 2217A.';
      formaPago = '100% al quedar debidamente desgasificada y ventilada la unidad con mediciones certificadas.';
      soportesExigidos = [
        'Certificado de atmósfera libre de gases (LEL/O₂/CO/H₂S)',
        'Certificado de calibración del detector continuo de gases (vig. 6 meses)',
        'Permiso de entrada a espacio confinado',
      ];
    } else if (code === '6.2.3') {
      alcanceCompleto =
        'Captación de muestras representativas y análisis fisicoquímico de lodos en laboratorio certificado por el MINEC, con cadena de custodia y supervisión ambiental permanente (Decreto 2635 Arts. 49–50: metales pesados → co-procesamiento térmico; bajo contenido → biotratamiento Art. 53).';
      soportesExigidos = [
        'Cadena de custodia firmada por Supervisor Ambiental y laboratorio',
        'Informe de laboratorio certificado MINEC (metales pesados e hidrocarburos)',
        'Registro RACDA del laboratorio',
      ];
    } else if (code === '6.2.4') {
      alcanceCompleto =
        'Suministro de cuadrilla de 8 trabajadores (jornada 8 h) equipada con equipos autocontenido (SCBA), bragas desechables y agua dulce externa por cisterna para recolección manual/mecánica de lodos. Incluye incineración de trapos y EPP impregnados con certificado.';
      medicion = 'Por día efectivo trabajado (días) con cuadrilla completa de 8 personas y dotación verificada.';
      soportesExigidos = [
        'Hoja de asistencia diaria de cuadrilla (8 trabajadores / 8 h)',
        'Certificado de incineración de trapos y EPP impregnados',
        'Control diario de EPP desechable y cisterna de agua dulce',
      ];
    } else if (code === '6.2.5') {
      alcanceCompleto =
        'Extracción y transporte de lodo contaminado con hidrocarburos mediante camiones vacuum con compuertas herméticas, manguera hasta 30 m y RACDA de transporte vigente hacia centro de manejo autorizado (distancia máx. 400 km).';
      medicion = 'En m³ × km efectivamente transportados, medidos por cubicación/ticket y hoja de ruta.';
      soportesExigidos = [
        'Planillas A y B de seguimiento ambiental',
        'RACDA vigente del transportista',
        'Manifiestos / tickets de recepción con volumen y kilometraje (≤ 400 km)',
      ];
    } else if (code === '6.2.6') {
      alcanceCompleto =
        'Tratamiento y disposición final de lodos contaminados en centro de manejo autorizado con RACDA y póliza ambiental vigente. Incluye vallas metálicas identificativas 1 m × 1,20 m con 2 soportes, enmiendas, biotratamiento o co-procesamiento térmico.';
      formaPago =
        '50% al iniciar el tratamiento (con caracterización fisicoquímica inicial) y 50% al finalizar (caracterización final, informe y certificado de disposición avalado por MINEC).';
      hitosPago = [
        { id: 'h50_ini', label: '50% — Inicio de tratamiento con caracterización fisicoquímica inicial', pct: 50 },
        { id: 'h50_fin', label: '50% — Finalización, caracterización final y certificado MINEC', pct: 50 },
      ];
      soportesExigidos = [
        'RACDA vigente y póliza ambiental del centro de manejo',
        'Caracterización fisicoquímica inicial (Hito 50% inicial)',
        'Caracterización fisicoquímica final e informe técnico (Hito 50% final)',
        'Certificado de disposición final avalado por el MINEC',
        'Registro fotográfico de vallas metálicas (1 × 1,20 m) y celda',
      ];
    } else if (code === '6.2.7') {
      alcanceCompleto =
        'Limpieza interna con agua dulce a presión (hidrojet) y desengrasante biodegradable aprobado por Ambiente (SSPC-SP-1), secado con trapos y aire comprimido. Control y disposición de efluentes según Decreto 883 Art. 10.';
      alertaNota =
        'Cómputos indican 4.050 m² ("paredes internas"); texto pág. 28 menciona "pared, piso y techo internamente". Confirmar alcance exacto en medición antes de valuar excedentes.';
      soportesExigidos = [
        'Ficha técnica del desengrasante biodegradable aprobado por Ambiente',
        'Manifiesto de manejo/disposición de efluentes (Decreto 883 Art. 10)',
        'Acta de liberación visual SSPC-SP-1 (paredes internas)',
      ];
    }
  } else if (ch === '6.3') {
    paginaAlcanceRef = 'Págs. 32–36 (Secc. 6.3)';
    normasAplicables = ['ASTM A-193 Gr B7', 'ASTM A-194 2H', 'ASME B16.5', 'ASME B16.20', 'SS-304L'];
    alcanceCompleto = `${desc}. Suministro nuevo con certificado de calidad de material, instalación y torque controlado con torquímetro certificado (ajuste final ≤ 600 lbf·ft). Empacaduras espirometálicas SS-304L RW o fibra comprimida libre de asbesto; kits catódicos tipo "F" RF en NPS 8", 14" y 16".`;
    soportesExigidos = [
      'Certificados de calidad de material (ASTM A-193 B7 / A-194 2H / empacadura)',
      'Certificado de calibración vigente del torquímetro (≤ 600 lbf·ft)',
      'Protocolo de apriete/torque en cruz firmado',
      'Nota de entrega y registro fotográfico',
    ];
    if (code === '6.3.11') {
      alertaNota = 'Verificar espesor contractual confirmado: 1/8" (corregido en cómputos verificados).';
    }
  } else if (ch === '6.4' || ch === '6.5' || ch === '6.7') {
    paginaAlcanceRef =
      ch === '6.4' ? 'Págs. 37–40 (Secc. 6.4)' : ch === '6.5' ? 'Págs. 41–46 (Secc. 6.5)' : 'Págs. 48–51 (Secc. 6.7)';
    normasAplicables = ['PDVSA H-221 AA1', 'API 594', 'API 598', 'API 6FD', 'ASME B16.34'];
    if (ch === '6.4') {
      alcanceCompleto = `${desc}. Desmontaje controlado, etiquetado, traslado ida/vuelta por la Contratista (si aplica) y resguardo de la válvula.`;
      soportesExigidos = [
        'Guía de desmontaje y estado inicial de válvula',
        'Registro fotográfico de válvula y caras bridadas protegidas',
      ];
    } else if (ch === '6.5') {
      alcanceCompleto = `${desc}. Mantenimiento mayor según PDVSA H-221 AA1 (compuerta Clase 150 RF A216 Gr. WCB 13Cr 125–200 AARH; retención Dual Check Lug wafer Mission Duo-Check II 15SPF), prueba hidrostática de asiento/cuerpo y colocación de placa inoxidable 8×5×0,32 cm (⅛") troquelada. Transporte ida y vuelta incluido.`;
      soportesExigidos = [
        'Protocolo de prueba hidrostática de válvula (API 598)',
        'Reporte de mantenimiento interno (lapeado, empaquetadura, sellos)',
        'Foto de placa SS 8×5×0,32 cm (⅛") troquelada instalada',
        'Carta de garantía',
      ];
      if (code === '6.5.3') {
        alertaNota =
          'DISCREPANCIA CONTRACTUAL: Cómputos listan 4 und. en 6.5.3 frente a 1 und. en 6.4.3 (desmontaje) y 6.7.3 (reinstalación). Validar cantidad real antes de autorizar pago.';
      }
    } else {
      alcanceCompleto = `${desc}. Reinstalación, alineación de bridas, empacaduras nuevas, torque controlado y verificación de estanqueidad operativa.`;
      soportesExigidos = [
        'Protocolo de reinstalación y torque de bridas',
        'Verificación operativa apertura/cierre sin fuga',
        'Registro fotográfico',
      ];
    }
  } else if (ch === '6.6') {
    paginaAlcanceRef = 'Pág. 47 (Secc. 6.6)';
    normasAplicables = ['NFPA 11', 'API RP 520'];
    alcanceCompleto =
      'Suministro e instalación de disco de ruptura de Ø 8" calibrado a 19–23 psi con porta disco para cámara de espuma (NFPA 11), con certificado de calidad y calibración del fabricante.';
    soportesExigidos = [
      'Certificado de calidad y presión de ruptura del fabricante (19–23 psi)',
      'Protocolo de instalación y registro fotográfico',
    ];
  } else if (ch === '6.8') {
    paginaAlcanceRef = 'Págs. 52–56 (Secc. 6.8)';
    normasAplicables = ['API 653', 'ASME IX', 'SSPC-SP5 / NACE 1', 'PDVSA O-201 Sistema 14B', 'ASTM D4417'];
    alcanceCompleto = `${desc}. Requiere esquemas previos de inspección, PQR/WPS/WPQ calificados para soldadura, ensayos END (tintes, caja vacío o rayos gamma según API 653). Arena sílice con cloruros ≤ 10 ppm; superficie interna ≤ 3 µg/cm² (Clorid Test®). Disposición de abrasivo usado en centro MINEC. Pintura airless/alta presión con asistencia técnica del proveedor y capa franja obligatoria.`;
    soportesExigidos = [
      'Esquema previo / mapeo de zonas intervenidas',
      'Certificado de cloruros arena (≤ 10 ppm) y sustrato (≤ 3 µg/cm²)',
      'Mediciones ambientales (HR ≤ 85%, T° ≥ 3°C sobre rocío, perfil 1,5–2,0 mils)',
      'Mediciones DFT Sistema 14B (16 mils) y Holiday Detector donde aplique',
      'WPS/PQR/WPQ y reportes END (si es soldadura)',
      'Manifiesto de disposición de abrasivo en centro MINEC',
    ];
  } else if (ch === '6.9') {
    paginaAlcanceRef = 'Págs. 57–61 (Secc. 6.9)';
    normasAplicables = ['API 653', 'SSPC-SP10 / SP5', 'PDVSA O-201 Sistema 9B', 'RAL 7001'];
    alcanceCompleto = `${desc}. Preparación abrasiva externa con arena sílice (disposición MINEC), aplicación Sistema 9B (epoxi 4+4 mils + poliuretano 2 mils = 10 mils DFT, RAL 7001), capa franja y capa neblina obligatoria con asistencia técnica del proveedor.`;
    if (code === '6.9.5') {
      alcanceCompleto =
        'Rotulación e identificación del TK 23-01: logotipos PDVSA, número de tanque, producto, capacidad, fechas de mantenimiento/inspección y avisos de seguridad reglamentarios conforme PDVSA O-201.';
    }
    soportesExigidos = [
      'Registro de condiciones ambientales (HR ≤ 85%, viento ≤ 15 km/h, T° ≥ 3°C sobre rocío)',
      'Control de espesores DFT Sistema 9B (10 mils) y adherencia',
      'Certificado de lote de pintura (≤ 3 meses fabricación)',
      'Manifiesto de disposición de abrasivo usado MINEC',
    ];
  } else if (ch === '6.10') {
    paginaAlcanceRef = 'Págs. 62–73 (Secc. 6.10)';
    normasAplicables = [
      'API 653',
      'ASME V Art. 7 Apénd. III',
      'ASME VIII Div. 1 Apénd. VI (UA-72/UA-73)',
      'SNT-TC-1A',
      'A/SA-36',
      'PDVSA O-201 Sistema 14B',
    ];
    if (code === '6.10.1') {
      alcanceCompleto =
        'Inspección electromagnética de piso mediante LFET/MFL (ASME V Art. 7 Apénd. III, operador certificado SNT-TC-1A, criterios aceptación ASME VIII Div. 1 Apénd. VI UA-73/UA-72) complementada con ultrasonido (UT) de respaldo para verificación de espesores remanentes.';
      soportesExigidos = [
        'Certificación Nivel II ASNT SNT-TC-1A del inspector',
        'Mapa/informe LFET/MFL de todas las láminas de piso',
        'Reporte UT de respaldo con ubicaciones de picaduras críticas',
      ];
    } else if (code === '6.10.2') {
      alcanceCompleto =
        'Remoción controlada del revestimiento existente de fibra de vidrio en piso y primer anillo de pared hasta 1 m de altura.';
    } else if (code === '6.10.3') {
      alcanceCompleto =
        'Incineración/disposición de desechos sólidos peligrosos (fibra de vidrio impregnada) transportados en volqueta de 7–9 m³ (máx. 400 km) con peso portátil calibrado.';
      formaPago =
        '70% al presentar Planillas A y B de seguimiento ambiental y 30% al entregar informe final, análisis fisicoquímico con cadena de custodia, certificados de disposición final y Carta de Conformidad / Finiquito Ambiental MINEC.';
      hitosPago = [
        { id: 'h70_ab', label: '70% — Entrega de Planillas A y B de seguimiento ambiental y tickets', pct: 70 },
        { id: 'h30_min', label: '30% — Informe final, análisis fisicoquímico, certificados y Finiquito MINEC', pct: 30 },
      ];
      soportesExigidos = [
        'Planillas A y B de seguimiento ambiental (Hito 70%)',
        'Tickets de pesaje portátil calibrado y volqueta 7–9 m³ (≤ 400 km)',
        'Análisis fisicoquímico con cadena de custodia (Hito 30%)',
        'Certificados de disposición final e informe final (Hito 30%)',
        'Carta de Conformidad / Finiquito Ambiental MINEC (Hito 30%)',
      ];
    } else if (code === '6.10.4') {
      alcanceCompleto =
        'Remoción de planchas deterioradas del piso (3/8" y ½" / 8–10 mm) y traslado bajo custodia estratégica hacia almacén CORPOEZ.';
      soportesExigidos = [
        'Acta de entrega/custodia estratégica firmada por CORPOEZ',
        'Mapeo de láminas removidas y pesos aproximados',
      ];
    } else if (code === '6.10.5' || code === '6.10.6') {
      alcanceCompleto = `${desc}. Suministro, fabricación e instalación de planchas de acero al carbono A/SA-36 de 3/8" (9,5 mm) con solape mínimo de 2" conforme API 650/653.`;
      soportesExigidos = [
        'Certificados de calidad de planchas A/SA-36 (3/8")',
        'WPS/PQR/WPQ calificados',
        'Reporte de inspección visual y prueba de caja de vacío / PT',
      ];
    } else if (code === '6.10.9') {
      alcanceCompleto =
        'Inspección por Partículas Magnéticas (MT) al 100% en la unión piso–pared ejecutada por inspector certificado Nivel II ASNT SNT-TC-1A.';
      soportesExigidos = [
        'Informe END MT 100% unión piso–pared',
        'Certificado Nivel II ASNT SNT-TC-1A',
      ];
    } else if (code === '6.10.10' || code === '6.10.11') {
      alcanceCompleto = `${desc}. Preparación abrasiva (6.10.10) y aplicación de Sistema 14B Epoxi 100% sólidos (8+8 = 16 mils DFT) con prueba obligatoria de Holiday Detector al 100% (6.10.11).`;
      soportesExigidos = [
        'Reporte de sales solubles (Cl ≤ 3 µg/cm²) y perfil de anclaje',
        'Reporte de espesores DFT (16 mils Sistema 14B)',
        'Certificado de prueba Holiday Detector 100% sin porosidad',
      ];
    }
  } else if (ch === '6.11') {
    paginaAlcanceRef = 'Págs. 74–78 (Secc. 6.11)';
    normasAplicables = ['API 650/653', 'PDVSA O-201 Sistema 9B', 'RAL 7001', 'API 2000'];
    if (code === '6.11.1') {
      alcanceCompleto =
        'Reparación de techo con parches de acero A-36 de ¼" (6,35 mm) soldados a solape, inspeccionados mediante caja de vacío (-8 a -3,5 psi) y líquidos penetrantes (PT).';
      soportesExigidos = [
        'Certificado material A-36 (6,35 mm / ¼")',
        'Reporte de prueba caja de vacío y líquidos penetrantes (PT)',
        'WPS/PQR/WPQ vigentes',
      ];
    } else if (code === '6.11.3') {
      alertaNota =
        'ERRATA DE UNIDAD EN PDF: El texto de Alcance/Forma de Pago (pág. 63 de 96) indica "metro cúbico (m³)", pero los Cómputos Métricos fijan "m²" (900 m²). Valuar en m² previa confirmación escrita de PDVSA.';
    } else if (code === '6.11.6' || code === '6.11.7') {
      alcanceCompleto = `${desc}. Suministro/mantenimiento de venteos libres Shand & Jurs Mod. 94241 (NPS 10" y 12"), ajuste 1–15 psi, base/pantalla/campana SS-316 y arandelas de baquelita.`;
      soportesExigidos = [
        'Certificado de calibración/prueba de apertura (1–15 psi)',
        'Ficha técnica Shand & Jurs Mod. 94241 (materiales SS-316)',
        'Registro fotográfico de instalación',
      ];
    }
  } else if (ch === '6.12') {
    paginaAlcanceRef = 'Págs. 79–82 (Secc. 6.12)';
    normasAplicables = ['API 653', 'PDVSA O-201 Sistema 14B', 'ASME IX'];
    if (code === '6.12.1' || code === '6.12.2') {
      alcanceCompleto = `${desc}. Sustitución/manejo de vigas IPN 200 con corrosión grado "D" y entrega del material removido en custodia estratégica CORPOEZ.`;
      soportesExigidos = [
        'Certificado de calidad acero estructural IPN 200',
        'Acta de entrega de vigas removidas a CORPOEZ',
        'Protocolo de soldadura e inspección visual',
      ];
    } else if (code === '6.12.4' || code === '6.12.5') {
      alcanceCompleto = `${desc}. Incluye columnas, vigas y correas internas bajo Sistema 14B (epoxi 100% sólidos 16 mils DFT).`;
    }
  } else if (ch === '6.13' || ch === '6.14' || ch === '6.15' || ch === '6.16') {
    paginaAlcanceRef = 'Págs. 83–88 (Seccs. 6.13–6.16)';
    normasAplicables = ['PDVSA O-201 Sistema 9B', 'RAL 7001', 'RAL 1003'];
    if (ch === '6.13') {
      alcanceCompleto = `${desc}. Sistema 9B; prohibido arenar elementos galvanizados en caliente.`;
    } else if (ch === '6.14') {
      alcanceCompleto = `${desc}. Acabado baranda perimetral en Amarillo Seguridad RAL 1003 (Sistema 9B).`;
    } else if (ch === '6.15') {
      alcanceCompleto = `${desc}. Tuberías asociadas Ø 16", 14", 8" y 6", flechas de flujo según PDVSA O-201 y pintura aluminio difuso en drenaje/entrada/salida.`;
    } else if (ch === '6.16') {
      alcanceCompleto = `${desc}. Plataforma de maniobra de válvulas con Sistema 9B (RAL 7001).`;
    }
    soportesExigidos = [
      'Control ambiental y espesores DFT Sistema 9B (10 mils)',
      'Verificación de color RAL (7001 / 1003 / aluminio difuso)',
      'Registro fotográfico antes y después',
    ];
  } else if (ch === '6.17') {
    paginaAlcanceRef = 'Págs. 88–90 (Secc. 6.17 — Rev. 4)';
    normasAplicables = ['NFPA 11', 'PDVSA O-201', 'RAL 3001', 'ASTM A-105', 'ASTM A-193 B7 / A-194 2H'];
    if (code === '6.17.1') {
      alcanceCompleto =
        'Suministro, fabricación e instalación de arreglo de prueba de espuma Ø 4" acabado en Rojo Contra Incendio RAL 3001.';
      bomAccesorios = [
        '1 cuello sockolet 4" 150# A-105',
        '1 niple 4" sch-40 A-105 de 20" (508 mm)',
        '1 válvula compuerta vástago ascendente 4" 150# bridada',
        '1 brida ciega 4" 150# A-105',
        '16 espárragos B7 5/8" × 3½"',
        '32 tuercas ASTM A-194 2H',
        '2 empacaduras espirometálicas SS-304 4"',
      ];
    } else if (code === '6.17.2') {
      alcanceCompleto =
        'Adecuación del sistema de formación de espuma desde reducción NPS 8"→4" hasta conexión Storz 5", acabado RAL 3001.';
      bomAccesorios = [
        '1 reducción NPS 8" → 4" + 1 brida WN 4" FF 150#',
        '1 arreglo bridado 4" c/ niple 200 mm sch-40 rosca NH 4"',
        '1 válvula compuerta 4" 150#',
        '16 espárragos B7 + 32 tuercas 2H',
        '2 empacaduras fibra aramida 4"',
        '1 adaptador codo 45° hembra NH 4" a 5" Storz lock c/ tapa',
      ];
    } else if (code === '6.17.3') {
      alcanceCompleto =
        'Mantenimiento integral del sistema de formación de espuma (PHB), limpieza mecánica, reposición de manómetro, malla aireador y empacaduras, acabado RAL 3001.';
      bomAccesorios = [
        '1 válvula NPS 10" vástago ascendente + 3 válvulas compuerta NPS 6"',
        '3 formadores PHB (limpieza mecánica, manómetro glicerina 0–300 psi 2", malla aireador)',
        '3 válvulas check NPS 8"',
        '16 espárragos B7 + 32 tuercas 2H',
        'Empacaduras fibra aramida: NPS 10" (2), NPS 8" (8), NPS 6" (6)',
      ];
    }
    soportesExigidos = [
      'Certificados de calidad de válvulas, bridas, espárragos y accesorios BOM',
      'Prueba hidrostática y operativa de formación/prueba de espuma (NFPA 11)',
      'Verificación de color Rojo Contra Incendio RAL 3001',
    ];
  } else if (ch === '6.18') {
    paginaAlcanceRef = 'Págs. 91–93 (Secc. 6.18 en Alcance)';
    // PDF cómputos imprimió 6.17.x bajo capítulo 6.18
    const suffix = code.split('.')[2] ?? '1';
    codigoDocumentoAlcance = `6.18.${suffix}`;
    normasAplicables = ['PDVSA 90619.1.091', 'PDVSA EM-26-04/02', 'API 2003', 'API 545', 'NFPA 70'];
    alertaNota =
      'NUMERACIÓN PDF: Impreso como 6.17.' + suffix + ' en la tabla de Cómputos Métricos (pág. 11), pero corresponde a 6.18.' + suffix + ' en el documento de Alcance, Medición y Forma de Pago.';
    if (code === '6.18.1') {
      alcanceCompleto =
        'Ejecución de 6 soldaduras exotérmicas para sistema de puesta a tierra del tanque (PDVSA 90619.1.091 / API 2003 / API 545 / NFPA 70) con medición de resistencia de malla.';
      soportesExigidos = [
        'Protocolo de medición de resistencia de puesta a tierra (telurómetro calibrado)',
        'Registro fotográfico de las 6 soldaduras exotérmicas',
      ];
    } else if (code === '6.18.2' || code === '6.18.3') {
      alcanceCompleto = `${desc}. Desmontaje/reinstalación de sensores/instrumentación de alto y bajo nivel con verificación de continuidad y lazo.`;
    } else if (code === '6.18.4') {
      alcanceCompleto =
        'Sistema eléctrico y alumbrado perimetral del tanque: 5 luminarias sodio alta presión 400W 208V R175 con fotocélula, 150 m de bancada subterránea y 30 m de escalera/canalización (PDVSA EM-26-04/02).';
      formaPago =
        '30% al inicio de evaluación/construcción de bancada, 20% por suministro e instalación de materiales y componentes, 30% al inicio de pruebas y 20% al finalizar pruebas y verificación aprobada por PDVSA.';
      hitosPago = [
        { id: 'h30_ini', label: '30% — Inicio evaluación / construcción de bancada (150 m)', pct: 30 },
        { id: 'h20_sum', label: '20% — Suministro e instalación materiales y 5 luminarias 400W', pct: 20 },
        { id: 'h30_pru', label: '30% — Inicio de pruebas eléctricas y aislamiento', pct: 30 },
        { id: 'h20_fin', label: '20% — Finalización pruebas y verificación aprobada por PDVSA', pct: 20 },
      ];
      soportesExigidos = [
        'Acta inicio construcción de bancada 150 m (Hito 30% inicial)',
        'Certificados y recepción de 5 luminarias SAP 400W 208V R175 + fotocélulas (Hito 20%)',
        'Protocolo de inicio de pruebas megger/continuidad (Hito 30% pruebas)',
        'Acta finalización de pruebas de iluminación y puesta en servicio PDVSA (Hito 20%)',
      ];
      bomAccesorios = [
        '5 luminarias sodio alta presión 400W 208V R175 c/ fotocélula',
        '150 m de bancada eléctrica subterránea',
        '30 m de escalera / canalización eléctrica',
      ];
    }
  } else if (ch === '6.19') {
    paginaAlcanceRef = 'Pág. 94 (Secc. 6.19 en Alcance)';
    codigoDocumentoAlcance = '6.19.1';
    alertaNota =
      'NUMERACIÓN PDF: Impreso como 6.18.1 en la tabla de Cómputos Métricos (pág. 11), pero corresponde a 6.19.1 en el documento de Alcance, Medición y Forma de Pago.';
    alcanceCompleto =
      'Aplicación de 106 m de sellador elástico tipo Sika construcción en la junta perimetral entre el plato anular del fondo y la berma de concreto/asfalto para evitar infiltración de humedad.';
    normasAplicables = ['ASTM C920', 'API 653'];
    soportesExigidos = [
      'Ficha técnica del sellador elástico tipo Sika',
      'Medición lineal firmada (106 m)',
      'Registro fotográfico continuo del perímetro sellado',
    ];
  } else if (ch === '6.20') {
    paginaAlcanceRef = 'Págs. 95–96 (Secc. 6.20 en Alcance)';
    normasAplicables = ['API 2550', 'ISO 7507-1/2/3', 'MPPEYP'];
    alcanceCompleto =
      'Recertificación de tablas de capacidad (API 2550) ejecutada por ente acreditado ante MPPEYP. Procedimiento técnico debe entregarse mínimo 10 días hábiles antes de las mediciones. Entregables: 3 copias impresas + 1 reproducible.';
    formaPago =
      '50% durante el desarrollo de la certificación en campo y 50% a la entrega del informe, tablas certificadas (3 copias + 1 reproducible) y aprobación PDVSA/MPPEYP.';
    hitosPago = [
      { id: 'h50_des', label: '50% — Desarrollo de mediciones y certificación en campo', pct: 50 },
      { id: 'h50_ent', label: '50% — Entrega informe, 3 copias + 1 reproducible y aprobación PDVSA/MPPEYP', pct: 50 },
    ];
    soportesExigidos = [
      'Acreditación vigente del ente calibrador ante MPPEYP',
      'Procedimiento técnico aprobado (≥ 10 días hábiles antes)',
      'Registro de mediciones de campo (Hito 50% desarrollo)',
      'Tablas de capacidad certificadas: 3 copias + 1 reproducible y aval PDVSA/MPPEYP (Hito 50% final)',
    ];
  }

  return {
    codigo: code,
    codigoDocumentoAlcance,
    paginaAlcanceRef,
    alcanceCompleto,
    medicion,
    formaPago,
    hitosPago,
    soportesExigidos,
    normasAplicables,
    bomAccesorios,
    alertaNota,
  };
}

export const PARTIDA_EETT_MAP: Record<string, PartidaEettDetail> = Object.fromEntries(
  ALL_COMPUTOS_METRICOS_ITEMS.map((item) => [item.codigo, buildPartidaDetail(item)])
);

// =====================================================================
// ESPECIFICACIONES TÉCNICAS (PÁGS. 109–249 — 21 SECCIONES + ANEXO A)
// =====================================================================

export interface EettSectionSummary {
  num: string;
  titulo: string;
  resumen: string;
  impactoValuacion: string;
}

export const EETT_SECCIONES_RESUMEN: EettSectionSummary[] = [
  { num: '1', titulo: 'Introducción y Objeto', resumen: 'Lineamientos técnicos para mantenimiento preventivo (limpieza e inspección) del Tanque TK 23-01 (Diesel, Ø 33,53 m × H 14,63 m) en PD Guatire.', impactoValuacion: 'Define el alcance integral aplicable a las 109 partidas.' },
  { num: '2', titulo: 'Ubicación Geográfica', resumen: 'PD Guatire, Municipio Zamora, Edo. Miranda (10.49049 N, -66.55672 E).', impactoValuacion: 'Base de logística, distancias de transporte (≤ 400 km) y movilización.' },
  { num: '3', titulo: 'Alcance General del Servicio', resumen: 'Aislamiento, desgasificación, limpieza, inspección END/LFET, reparación de láminas/techo/vigas, recubrimientos 9B/14B, SCI, electricidad, civiles y recertificación.', impactoValuacion: 'Ningún costo oculto fuera de lo explícito procede sin autorización escrita.' },
  { num: '4', titulo: 'Duración y Prórrogas', resumen: '7 meses calendario de ejecución. Toda solicitud de prórroga debe presentarse con ≥ 15 días de anticipación debidamente justificada.', impactoValuacion: 'Rige el cronograma de valuaciones mensuales y multas/penalizaciones.' },
  { num: '5', titulo: 'Normas y Códigos Aplicables', resumen: 'PDVSA, COVENIN, API (650/653/2015/2217A/2550), ASME (V/VIII/IX/B16), ASTM, ISO, NACE/AMPP, NFPA (11/70), SSPC.', impactoValuacion: 'Condición de aceptación técnica para autorizar pago de cada partida.' },
  { num: '6', titulo: 'Documentación y Entregables', resumen: 'Informe de Ejecución 2 días antes de cada valuación, Evaluación de Actuación, dossier QA/QC e Informe Técnico Final (10 días hábiles post-cierre).', impactoValuacion: 'Prerrequisito obligatorio para emitir valuaciones y el pago final.' },
  { num: '7', titulo: 'Personal Clave Exigido', resumen: 'Ing. Residente (P-5), Planificador (P-3), QA/QC, Lic. RR.LL., Insp. Calidad (TS-3), Insp. SIHO (TS-3), Sup. Ambiental (≥3 años), Coord. Calidad (≥5 años ISO 9000), Insp. END Nivel II ASNT SNT-TC-1A.', impactoValuacion: 'Personal no acreditado impide la ejecución y certificación de actividades.' },
  { num: '8', titulo: 'Trabajos Adicionales y Desviaciones', resumen: 'Prohibido ejecutar aumentos o adicionales sin aprobación escrita previa de PDVSA. Notificar desviaciones con ≥ 1 semana de antelación.', impactoValuacion: 'El sistema alerta automáticamente cuando Cant. Acumulada > Cant. Contratada.' },
  { num: '9', titulo: 'Suministro de Materiales', resumen: 'Materiales nuevos con certificados de calidad/colada de fábrica; tornillería A-193 B7/A-194 2H, planchas A/SA-36, pinturas lotes ≤ 3 meses.', impactoValuacion: 'Exige certificados de origen adjuntos en la valuación.' },
  { num: '10', titulo: 'Inspección y Ensayos (QA/QC & END)', resumen: 'LFET/MFL + UT respaldo, MT 100% unión piso–pared, PT/caja vacío en parches, Holiday Detector 100% interno.', impactoValuacion: 'Partidas de reparación/revestimiento solo se valúan con END liberado.' },
  { num: '11', titulo: 'Equipos y Maquinaria Mínima', resumen: 'Compresor 185–1200 CFM, cisterna 10.000 L, volqueta 8–10 m³, pick-up, vacuum hermético, grúas SENCAMER (vig. ≤ 1 año), andamios SI-S-27.', impactoValuacion: 'Condiciona la aprobación de la partida 6.1.1 (movilización).' },
  { num: '12', titulo: 'Manejo de Materiales Removidos (CORPOEZ)', resumen: 'Planchas y vigas removidas quedan bajo custodia estratégica de PDVSA/CORPOEZ con acta de entrega firmada.', impactoValuacion: 'Soporte requerido para cobrar 6.10.4 y 6.12.1.' },
  { num: '13', titulo: 'Condiciones Ambientales y Desechos', resumen: 'Cumplimiento Decreto 2635 (Arts. 49/50/53), Decreto 883 (Art. 10), Planillas A y B, RACDA transporte y disposición, Finiquito MINEC.', impactoValuacion: 'Habilita el pago de hitos 50/50 (6.2.6) y 70/30 (6.10.3).' },
  { num: '14', titulo: 'Informes de Valuación y Medición', resumen: 'Valuación acompañada de soporte técnico, cómputos ejecutados, informe fotográfico (2 días antes) y Evaluación de Actuación.', impactoValuacion: 'Regla central automatizada en la pestaña "Valuación Automatizada".' },
  { num: '15', titulo: 'Limpieza Interna y Desgasificación', resumen: 'Ventilación forzada, atmósfera segura, desengrasante biodegradable, manejo de efluentes y protección contra lluvia.', impactoValuacion: 'No hay pagos compensatorios por clima adverso.' },
  { num: '16', titulo: 'Seguridad Industrial e Higiene (SI-HO)', resumen: '16.1: Ambulancia servicio básico + paramédico + conductor. 10 extintores PQS Tipo C, detector continuo gases, 4 radios Clase I Div 1, 1 SCBA.', impactoValuacion: 'ALERTA: Ambulancia obligatoria sin partida separada en cómputos.' },
  { num: '17', titulo: 'Relaciones Laborales', resumen: 'Cumplimiento de LOTTT, convención colectiva petrolera, transporte de personal y dotación de agua potable/hielo.', impactoValuacion: 'Soporte laboral / solvencia para aprobación administrativa de pagos.' },
  { num: '18', titulo: 'Garantía de Buena Ejecución', resumen: 'Garantía de 12 meses conforme Art. 1637 del Código Civil desde la aceptación provisional.', impactoValuacion: 'Respaldada por la retención de fiel cumplimiento configurable.' },
  { num: '19', titulo: 'Izamiento y Trabajo en Altura', resumen: 'Grúas certificadas SENCAMER (vig. ≤ 1 año), aparejadores certificados y andamios inspeccionados bajo PDVSA SI-S-27.', impactoValuacion: 'Requisito SI-HO para liberar permisos en pared, techo y escalera.' },
  { num: '20', titulo: 'Herramientas Calibradas', resumen: 'Torquímetro certificado (ajuste final ≤ 600 lbf·ft), peso portátil calibrado (fibra de vidrio), medidores DFT/rugosidad/rocío.', impactoValuacion: 'Certificados de calibración vigentes requeridos en dossier de valuación.' },
  { num: '21', titulo: 'Procedimientos Críticos (Pintura y Caja de Vacío)', resumen: '21.3/21.4/21.9: Pintura (T°≥3°C sobre rocío, HR≤85%, sustrato≤50°C, viento≤15 km/h, repintado≤3 h, sales solubles Tablas 1/1A/1B, tamices #16/#35). 21.6: Caja de vacío 15×76×12 cm (-8 a -3,5 psi).', impactoValuacion: 'ALERTA: Caja de vacío exigida sin partida separada en cómputos.' },
  { num: 'Anexo A', titulo: 'Etiquetas de Puntos de Inspección END', resumen: 'NDT Inspection Point Labels (Russell Fraser Sales Pty Ltd), rango térmico -40°C a +149°C.', impactoValuacion: 'Identificación trazable en campo para respaldar 6.10.1, 6.10.9 y 6.11.1.' },
];

export const EETT_PERSONAL_CLAVE = [
  { cargo: 'Ingeniero Residente', clasificacion: 'P-5', requisito: 'Responsable técnico integral en obra y firma de cómputos/valuaciones.' },
  { cargo: 'Ingeniero Planificador', clasificacion: 'P-3', requisito: 'Control de cronograma (7 meses), avance físico y alertas de prórroga (≥ 15 días).' },
  { cargo: 'Ingeniero QA/QC', clasificacion: 'Acreditado', requisito: 'Aseguramiento y control de calidad, dossier técnico y liberación de hitos.' },
  { cargo: 'Lic. Relaciones Laborales', clasificacion: 'Universitario', requisito: 'Gestión LOTTT, asistencias, solvencias y soporte laboral.' },
  { cargo: 'Inspector de Calidad', clasificacion: 'TS-3', requisito: 'Verificación diaria de torque, soldadura, blasting, sales y DFT.' },
  { cargo: 'Inspector SI-HO', clasificacion: 'TS-3', requisito: 'Permisos de trabajo, monitoreo atmosférico, ambulancia, andamios e izamiento.' },
  { cargo: 'Supervisor Ambiental', clasificacion: '≥ 3 años exp.', requisito: 'Cadena de custodia, Planillas A/B, RACDA, efluentes y finiquito MINEC.' },
  { cargo: 'Coordinador de Calidad', clasificacion: '≥ 5 años exp.', requisito: 'SGC ISO 9000, auditoría de protocolos y revisión de Informe Técnico Final.' },
  { cargo: 'Inspector END Nivel II', clasificacion: 'ASNT SNT-TC-1A', requisito: 'Ejecución/certificación de LFET/MFL, UT, MT, PT y caja de vacío.' },
];

export const EETT_EQUIPOS_SIHO = [
  { item: 'Ambulancia servicio básico + paramédico + conductor', ref: 'Secc. 16.1', nota: 'Obligatoria permanente; NO tiene partida separada en cómputos.' },
  { item: 'Caja de vacío 15×76×12 cm (-8 a -3,5 psi)', ref: 'Secc. 21.6', nota: 'Obligatoria para pruebas de soldadura; NO tiene partida separada en cómputos.' },
  { item: '10 extintores PQS Tipo C', ref: 'Secc. 16', nota: 'Distribuidos en frentes de trabajo, soldadura y almacén temporal.' },
  { item: '1 detector continuo de gases (vig. calibración 6 meses)', ref: 'Secc. 16 / 6.2.2', nota: 'Monitoreo LEL / O₂ / H₂S / CO en espacio confinado.' },
  { item: '4 radios intrínsecamente seguros Clase I Div. 1 Gr. D', ref: 'Secc. 16', nota: 'Cobertura radial de 100 km.' },
  { item: '1 equipo autocontenido SCBA presión positiva', ref: 'Secc. 16 / 6.2.4', nota: 'Adicional a dotación de cuadrilla de lodos.' },
  { item: 'Torquímetro certificado (ajuste final ≤ 600 lbf·ft)', ref: 'Secc. 20 / 6.3', nota: 'Certificado vigente requerido para bridas y válvulas.' },
  { item: 'Compresor 185–1200 CFM + cisterna 10.000 L + volqueta 8–10 m³ + pick-up', ref: 'Secc. 11', nota: 'Flota base de ejecución, lavado, arena y fibra de vidrio.' },
  { item: 'Grúas / izamiento SENCAMER (vig. ≤ 1 año) + andamios SI-S-27', ref: 'Secc. 19', nota: 'Inspección certificada previa a su uso.' },
  { item: 'Vehículo de transporte de personal', ref: 'Secc. 11 / 17', nota: 'Cumplimiento SI-HO y traslados diarios.' },
];

export const EETT_SISTEMAS_PINTURA = {
  sistemas: [
    {
      codigo: 'Sistema 9B (Externo)',
      esquema: 'Fondo epóxico (4 mils) + 2da capa epóxico (4 mils, ventana 8–72 h) + Poliuretano (2 mils, ventana 72 h)',
      espesorTotal: '10 mils DFT',
      perfil: '1,5 – 2,0 mils',
      colores: 'Cuerpo/Techo: Gris RAL 7001 · Baranda: Amarillo RAL 1003 · SCI: Rojo RAL 3001',
    },
    {
      codigo: 'Sistema 14B (Interno)',
      esquema: 'Epoxi 100% sólidos (8 mils) + 2da capa Epoxi 100% sólidos (8 mils, ventana 72 h)',
      espesorTotal: '16 mils DFT',
      perfil: '1,5 – 2,0 mils (SSPC-SP5 / NACE 1)',
      colores: 'Inmersión Diesel · Holiday Detector 100% obligatorio en piso (6.10.11)',
    },
  ],
  condicionesAplicacion: [
    'Lotes de pintura con ≤ 3 meses de fabricación',
    'Temperatura del sustrato ≥ 3°C sobre el punto de rocío',
    'Humedad relativa (HR) ≤ 85%',
    'Temperatura del sustrato ≤ 50°C',
    'Velocidad del viento ≤ 15 km/h',
    'Distancia de pistola: ~30 cm (capa franja obligatoria + neblina exterior)',
    'Tiempo máximo de repintado tras blasting: 3 horas',
    'Tamices de arena sílice: #16 / #35 (cloruros arena ≤ 10 ppm)',
  ],
  salesSolubles: [
    { condicion: 'Inmersión bajo riesgo (0–60°C)', cl: '≤ 3 µg/cm²', no3: '≤ 5 µg/cm²', so4: '≤ 10 µg/cm²' },
    { condicion: 'Inmersión alta temp. (> 60°C)', cl: '0 µg/cm²', no3: '0 µg/cm²', so4: '0 µg/cm²' },
    { condicion: 'Atmosférico (externo)', cl: '5–10 µg/cm²', no3: '10–15 µg/cm²', so4: '15–25 µg/cm²' },
    { condicion: 'Bajo aislamiento', cl: '0 µg/cm²', no3: '0 µg/cm²', so4: '0 µg/cm²' },
  ],
};

export const EETT_NORMAS_CATEGORIAS = [
  { categoria: 'PDVSA', normas: ['O-201 (Pintura/Sistemas 9B y 14B)', 'H-221 AA1 (Válvulas)', 'HO-H-20 pto. 6.4 (Sanitarios)', 'HO-H-16 (Espacios Confinados)', 'SI-S-04 / SI-S-27 (Andamios)', '90619.1.091 (Puesta a tierra)', 'EM-26-04/02 (Alumbrado)'] },
  { categoria: 'API', normas: ['API 650 (Tanques soldados)', 'API 653 (Inspección/Reparación)', 'API 594 / 598 / 6FD (Válvulas)', 'API 2000 (Venteo)', 'API 2003 / 545 (Aterramiento)', 'API 2015 / 2217A (Limpieza/Desgasificación)', 'API 2550 (Calibración)'] },
  { categoria: 'ASME / ASTM', normas: ['ASME V Art. 7 Apénd. III (MFL/LFET)', 'ASME VIII Div. 1 Apénd. VI (UA-72/73)', 'ASME IX (WPS/PQR/WPQ)', 'ASME B16.5 / B16.20', 'ASTM A/SA-36', 'ASTM A-105 / A-193 B7 / A-194 2H', 'ASTM C920 / D4417'] },
  { categoria: 'SSPC / NACE / ISO / NFPA / Nacional', normas: ['SSPC-SP1 / SP5 / SP10 (NACE 1)', 'ASNT SNT-TC-1A Nivel II', 'ISO 7507-1/2/3 & ISO 9000', 'NFPA 11 (Espuma) / NFPA 70 (Eléctrico)', 'COVENIN', 'Decreto 2635 Arts. 49, 50, 53', 'Decreto 883 Art. 10', 'Art. 1637 Código Civil'] },
];

// =====================================================================
// CRITICAL CONTRACTUAL DISCREPANCIES (FOUND IN 250-PAGE AUDIT)
// =====================================================================

export interface ContractualDiscrepancy {
  id: string;
  severidad: 'ALTA' | 'MEDIA' | 'CONTROL';
  referencia: string;
  titulo: string;
  detalle: string;
  explicacionSencilla: string;
  impactoValuacion: string;
  accionRecomendada: string;
  affectedCodes: string[];
  autoFixLabel: string;
  autoFixSummary: string;
  autoFixPartidaNote: string;
  observacionAppend: string;
}

export const T2301_DISCREPANCIAS_CONTRACTUALES: ContractualDiscrepancy[] = [
  {
    id: 'disc-653',
    severidad: 'ALTA',
    referencia: '6.5.3 vs 6.4.3 / 6.7.3 (Pág. 3 y págs. 41–51)',
    titulo: 'Cantidad discordante en válvula compuerta Ø 2" 150# WCB',
    detalle:
      'La partida de mantenimiento 6.5.3 indica 4 und. en Cómputos Métricos, mientras que el desmontaje (6.4.3) y la reinstalación (6.7.3) indican solamente 1 und.',
    explicacionSencilla:
      'En palabras simples: el presupuesto pide hacerle mantenimiento a 4 válvulas de 2 pulgadas, pero solo pide quitar y volver a poner 1. Si no se aclara cuál número es el real en el tanque, podrías cobrar 3 válvulas de más o quedarte sin partida para desmontar y montar las otras 3.',
    impactoValuacion: 'Riesgo de sobrevaluar hasta 3 und. adicionales de mantenimiento sin sustento físico de campo.',
    accionRecomendada: 'Confirmar conteo real de válvulas Ø 2" en el TK 23-01 mediante minuta antes de aprobar valuación.',
    affectedCodes: ['6.5.3', '6.4.3', '6.7.3'],
    autoFixLabel: 'Limitar 6.5.3 a 1 und. y dejar constancia',
    autoFixSummary:
      'Ajusta preventivamente la cantidad de 6.5.3 a máximo 1 und. (igualando a 6.4.3 y 6.7.3), agrega nota de conciliación en las tres partidas y deja constancia en observaciones.',
    autoFixPartidaNote:
      '[Corrección disc-653] Cantidad preventiva limitada a 1 und. (conciliación pendiente contra 6.4.3/6.7.3 por conteo físico).',
    observacionAppend:
      'Se aplica criterio preventivo en 6.5.3 (tope 1 und. igualado a 6.4.3 y 6.7.3) sujeto a acta de conteo físico en campo con PDVSA.',
  },
  {
    id: 'disc-6113',
    severidad: 'ALTA',
    referencia: '6.11.3 (Pág. 63 de 96 vs Cómputos)',
    titulo: 'Errata de unidad: "m³" en Alcance vs "m²" en Cómputos',
    detalle:
      'El texto de Alcance y Forma de Pago para limpieza/blasting de techo externo (6.11.3) imprime "metro cúbico (m³)", pero los Cómputos Métricos especifican "m²" (900 m²).',
    explicacionSencilla:
      'El limpiado y chorro de arena de un techo siempre se mide en área (metros cuadrados, m²), nunca en volumen (metros cúbicos, m³). Fue un error de tipeo en el PDF anexo que puede frenar el pago en Control de Contratos.',
    impactoValuacion: 'Inconsistencia documental al momento de liquidar mediciones ante Control de Contratos.',
    accionRecomendada: 'Dejar constancia escrita de que la medición de 6.11.3 se liquida en m² (área superficial de techo).',
    affectedCodes: ['6.11.3'],
    autoFixLabel: 'Normalizar nota de unidad a m²',
    autoFixSummary:
      'Inserta la fe de erratas en la partida 6.11.3 y en las observaciones generales confirmando que se mide y liquida en m² (900 m² de área superficial).',
    autoFixPartidaNote:
      '[Corrección disc-6113] Unidad normalizada a m² (área superficial de techo externo, fe de erratas frente a "m³" en pág. 63).',
    observacionAppend:
      'Fe de erratas aplicada a partida 6.11.3: la medición y liquidación contractual se efectúa en metros cuadrados (m²), conforme a cómputos métricos (900 m²).',
  },
  {
    id: 'disc-617-619',
    severidad: 'MEDIA',
    referencia: 'Capítulos 6.17, 6.18 y 6.19 (Pág. 11 vs págs. 91–94)',
    titulo: 'Desfase de numeración entre Cómputos y Alcance',
    detalle:
      'En los Cómputos Métricos (pág. 11), Obras Eléctricas imprime 6.17.1–6.17.4 bajo el título 6.18, y Obras Civiles imprime 6.18 / 6.18.1. En Alcance y Forma de Pago están numeradas correctamente 6.18.1–6.18.4 y 6.19.1.',
    explicacionSencilla:
      'En la página 11 del PDF se repitió el número 6.17 (que en Rev. 4 ya se le dio a Contra Incendios). Por eso Obras Eléctricas y Civiles aparecen con códigos viejos en la tabla, aunque más adelante en el documento sí están bien numeradas como 6.18 y 6.19.',
    impactoValuacion: 'Riesgo de cruce erróneo de códigos al emitir actas de valuación o facturas.',
    accionRecomendada: 'Usar ambos códigos (código normalizado 6.18/6.19 y código impreso en PDF) en la valuación y exportaciones.',
    affectedCodes: ['6.18.1', '6.18.2', '6.18.3', '6.18.4', '6.19.1'],
    autoFixLabel: 'Etiquetar equivalencia 6.18 / 6.19',
    autoFixSummary:
      'Registra la equivalencia entre código normalizado (6.18.x / 6.19.1) y el impreso en BOQ pág. 11 (6.17.x / 6.18.1) en todas las partidas afectadas.',
    autoFixPartidaNote:
      '[Corrección disc-617-619] Código normalizado Rev. 4 verificado (cruzado contra numeración impresa en BOQ pág. 11).',
    observacionAppend:
      'Se adopta la numeración normalizada Rev. 4: Cap. 6.17 (SCI), Cap. 6.18.1–6.18.4 (Obras Eléctricas) y Cap. 6.19.1 (Obras Civiles).',
  },
  {
    id: 'disc-toc',
    severidad: 'MEDIA',
    referencia: 'Tabla de Contenido (Pág. 14)',
    titulo: 'Índice omite el capítulo 6.17 (Sistema Contra Incendios)',
    detalle:
      'La Tabla de Contenido conserva la numeración previa a Rev. 4 (listando 6.17 Eléctricas, 6.18 Civiles, 6.19 Tablas), aunque el cuerpo del documento sí incorpora 6.17 SCI y recorre hasta 6.20.',
    explicacionSencilla:
      'Cuando PDVSA sacó la Rev. 4 para añadir el sistema contra incendios, olvidó actualizar la página del índice. Si alguien audita la valuación mirando solo el índice, pensará que el capítulo 6.17 no existe o está mal numerado.',
    impactoValuacion: 'Confusión en auditorías documentales si solo se revisa el índice.',
    accionRecomendada: 'Anexar referencia al sello de Rev. 4 ("Incorporación de partidas sistema contra incendio") en cada dossier de valuación.',
    affectedCodes: ['6.17.1', '6.17.2', '6.17.3'],
    autoFixLabel: 'Anexar constancia Rev. 4 (SCI)',
    autoFixSummary:
      'Agrega la nota de trazabilidad al sello de Rev. 4 en las partidas 6.17.1–6.17.3 y en las observaciones del período.',
    autoFixPartidaNote:
      '[Corrección disc-toc] Partida respaldada por Rev. 4 ("Incorporación de partidas sistema contra incendio", sello 16 SEP 2025).',
    observacionAppend:
      'El índice en pág. 14 mantiene numeración pre-Rev. 4; el cuerpo oficial del contrato incorpora Cap. 6.17 SCI hasta Cap. 6.20 (sello 16 SEP 2025).',
  },
  {
    id: 'disc-amb-vbox',
    severidad: 'ALTA',
    referencia: 'Secc. 16.1 (Ambulancia) y Secc. 21.6 (Caja de Vacío)',
    titulo: 'Exigencias obligatorias sin partida separada en cómputos',
    detalle:
      'Las Especificaciones Técnicas exigen ambulancia de servicio básico con paramédico y conductor, así como caja de vacío (15×76×12 cm, -8 a -3,5 psi), pero ninguna tiene partida independiente en los Cómputos Métricos.',
    explicacionSencilla:
      'El contrato te obliga a tener ambulancia con paramédico y equipo de caja de vacío para probar soldaduras, pero no creó un renglón para cobrártelos por separado. Eso significa que deben quedar claros en gastos generales/PU o solicitarse como partida nueva según Secc. 8.',
    impactoValuacion: 'Afecta la estructura de costos indirectos / gastos generales y precios unitarios (PU).',
    accionRecomendada: 'Verificar que estén prorrateadas en gastos administrativos o costos de las partidas de soldadura/END antes de cerrar PU.',
    affectedCodes: ['6.1.1', '6.10.6', '6.10.8'],
    autoFixLabel: 'Documentar prorrateo / control Secc. 8',
    autoFixSummary:
      'Añade nota de verificación de costos indirectos en 6.1.1 (ambulancia) y en 6.10.6/6.10.8 (prueba de caja de vacío) y la constancia en observaciones.',
    autoFixPartidaNote:
      '[Corrección disc-amb-vbox] Verificar inclusión de costo indirecto (ambulancia Secc. 16.1 / caja de vacío Secc. 21.6) o tramite Secc. 8.',
    observacionAppend:
      'Se deja constancia de revisión de prorrateo en GG/PU para ambulancia permanente (Secc. 16.1) y prueba de caja de vacío (Secc. 21.6).',
  },
  {
    id: 'disc-627',
    severidad: 'CONTROL',
    referencia: '6.2.7 (Pág. 28) y 6.10.1',
    titulo: 'Alcance de lavado interno (4.050 m²) y UT de respaldo',
    detalle:
      'Los cómputos de 6.2.7 indican "paredes internas" (4.050 m²), mientras el texto de pág. 28 menciona "pared, piso y techo internamente". En 6.10.1, verificar la inclusión de UT de respaldo junto con LFET/MFL.',
    explicacionSencilla:
      'La tabla de 6.2.7 solo dice "paredes", pero un tanque de Ø 33,53 m × 14,63 m tiene ~1.541 m² de pared; para llegar a 4.050 m² también se incluyen piso, techo y vigas. Conviene dejar claro qué se lava y si el ultrasonido de respaldo está incluido en 6.10.1.',
    impactoValuacion: 'Posibles reclamos por diferencias de área lavada o pruebas ultrasónicas adicionales.',
    accionRecomendada: 'Levantar medición real en campo y respaldar con actas firmadas por PDVSA.',
    affectedCodes: ['6.2.7', '6.10.1'],
    autoFixLabel: 'Registrar acta de áreas y UT respaldo',
    autoFixSummary:
      'Agrega nota de verificación geométrica real en 6.2.7 y control de UT de respaldo en 6.10.1, más constancia en observaciones.',
    autoFixPartidaNote:
      '[Corrección disc-627] Medición respaldada con área interna real (pared+piso+techo/vigas) y protocolo UT de respaldo según acta.',
    observacionAppend:
      'Partida 6.2.7 conciliada por medición geométrica real interna (pared, piso, techo/estructura) y 6.10.1 sujeta a soporte UT de respaldo.',
  },
  {
    id: 'disc-espesores',
    severidad: 'CONTROL',
    referencia: '6.11.1 (Pág. 60) vs 6.10.4–6.10.6',
    titulo: 'Diferenciación de espesores techo (¼") vs piso/anular (⅜" / ½")',
    detalle:
      'Los parches de techo (6.11.1) son de acero A-36 ¼" (6,35 mm), mientras que las láminas de piso/anular (6.10.4–6.10.6) son de ⅜" (9,5 mm) / ½" (8–10 mm).',
    explicacionSencilla:
      'El acero del techo es más delgado (¼") que el del piso (⅜" o ½"), por lo que tienen precios y pesos por metro distintos. Esta alerta evita mezclar kilos de planchas de techo con kilos de piso al facturar.',
    impactoValuacion: 'Prevención de cobro cruzado entre materiales de distinto espesor y precio unitario.',
    accionRecomendada: 'Verificar certificados de colada/calidad por espesor antes de validar cada partida.',
    affectedCodes: ['6.11.1', '6.10.4', '6.10.5', '6.10.6'],
    autoFixLabel: 'Vincular control de colada por espesor',
    autoFixSummary:
      'Agrega recordatorio obligatorio de separación de certificados de colada (¼" en techo vs. ⅜"/½" en piso) en las partidas afectadas.',
    autoFixPartidaNote:
      '[Corrección disc-espesores] Validar certificado de colada ASTM A-36 por espesor antes de liquidar (techo 1/4" vs piso 3/8"-1/2").',
    observacionAppend:
      'Se exige trazabilidad separada de certificados de calidad/colada para acero A-36 de techo (1/4", 6.11.1) y piso/anular (3/8"-1/2", 6.10.4–6.10.6).',
  },
];

// =====================================================================
// AUTOMATED VALUATION STORE & CALCULATION ENGINE
// =====================================================================

export type ValuationStatus = 'Borrador' | 'En Revisión' | 'Aprobada';
export type ValuationCurrency = 'USD' | 'VES';

export interface ValuationPartidaEntry {
  qtyThisPeriod: number;
  checkedMilestones: string[]; // IDs of PaymentMilestone completed in this period or cumulatively
  checkedSoportes: string[]; // strings or indexes checked
  nota: string;
  autorizacionAdicionalRef: string;
}

export interface ValuationSignatureSlot {
  id: string;
  label: string;
  name: string;
  role: string;
  organization: string;
  signature?: DigitalSignatureRecord;
}

export interface ValuationPeriod {
  id: string;
  numero: number;
  codigoDocumento: string;
  revision: string;
  titulo: string;
  fechaCorte: string; // YYYY-MM-DD
  periodoDesde: string;
  periodoHasta: string;
  estado: ValuationStatus;
  moneda: ValuationCurrency;
  ivaPct: number;
  retencionFielCumplimientoPct: number;
  retencionLaboralPct: number;
  amortizacionAnticipoPct: number;
  informeEjecucionEntregado2Dias: boolean;
  evaluacionActuacionAdjunta: boolean;
  observaciones: string;
  entries: Record<string, ValuationPartidaEntry>;
  signatures: ValuationSignatureSlot[];
  resolvedDiscrepancies?: string[];
}

export interface ValuationStore {
  version: number;
  unitPrices: Record<string, number>;
  periods: ValuationPeriod[];
  activePeriodId: string;
}

const STORAGE_KEY = 'sgm_api653_valuaciones_t2301_v1';

export function createDefaultValuationSignatures(): ValuationSignatureSlot[] {
  return [
    {
      id: 'elaborado_contratista',
      label: 'Elaborado (Contratista)',
      name: INSTITUTIONAL_META.residente,
      role: 'Ingeniero Residente (P-5)',
      organization: INSTITUTIONAL_META.empresa,
    },
    {
      id: 'revisado_qaqc',
      label: 'Control Calidad / QA-QC',
      name: '',
      role: 'Ingeniero QA/QC / Insp. Nivel II',
      organization: INSTITUTIONAL_META.empresa,
    },
    {
      id: 'revisado_pdvsa',
      label: 'Revisado (PDVSA Mtto.)',
      name: 'José Machado',
      role: 'Sup. de Mantenimiento (MACHADOJEQ)',
      organization: 'PDVSA — Gerencia Técnica',
    },
    {
      id: 'conformidad_pdvsa',
      label: 'Aprobación / Conformidad',
      name: 'Jonathan Nieto',
      role: 'Supte. Ing. Mtto. (NIETOJN)',
      organization: 'PDVSA — DECYSN Dtto. Metropolitano',
    },
  ];
}

export function createNewValuationPeriod(numero: number): ValuationPeriod {
  const today = new Date().toISOString().slice(0, 10);
  const padNum = String(numero).padStart(2, '0');
  return {
    id: `val-${numero}-${Date.now()}`,
    numero,
    codigoDocumento: `VAL-T2301-${padNum}`,
    revision: '00',
    titulo: `Valuación N° ${padNum} — Mantenimiento Preventivo TK 23-01 (PD Guatire)`,
    fechaCorte: today,
    periodoDesde: today,
    periodoHasta: today,
    estado: 'Borrador',
    moneda: 'USD',
    ivaPct: 16,
    retencionFielCumplimientoPct: 10,
    retencionLaboralPct: 5,
    amortizacionAnticipoPct: 0,
    informeEjecucionEntregado2Dias: false,
    evaluacionActuacionAdjunta: false,
    observaciones:
      'Valuación emitida conforme a GTEC-IM-ET-2023-009 Rev. 4 (Sello Comisión Única 16 SEP 2025). Verificar prerrequisitos de informe (2 días antes), evaluación de actuación y soportes obligatorios antes de tramitar pago.',
    entries: {},
    signatures: createDefaultValuationSignatures(),
    resolvedDiscrepancies: [],
  };
}

export function createDefaultValuationStore(): ValuationStore {
  const firstPeriod = createNewValuationPeriod(1);
  return {
    version: 1,
    unitPrices: {},
    periods: [firstPeriod],
    activePeriodId: firstPeriod.id,
  };
}

export function loadValuationStore(): ValuationStore {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return createDefaultValuationStore();
    const parsed = JSON.parse(raw) as Partial<ValuationStore>;
    if (!parsed || !Array.isArray(parsed.periods) || parsed.periods.length === 0) {
      return createDefaultValuationStore();
    }
    const activePeriodId =
      parsed.activePeriodId && parsed.periods.some((p) => p.id === parsed.activePeriodId)
        ? parsed.activePeriodId
        : parsed.periods[0].id;
    return {
      version: 1,
      unitPrices: parsed.unitPrices ?? {},
      periods: parsed.periods.map((p) => ({
        ...createNewValuationPeriod(p.numero ?? 1),
        ...p,
        entries: p.entries ?? {},
        signatures:
          Array.isArray(p.signatures) && p.signatures.length > 0
            ? p.signatures
            : createDefaultValuationSignatures(),
        resolvedDiscrepancies: Array.isArray(p.resolvedDiscrepancies)
          ? p.resolvedDiscrepancies.filter((x): x is string => typeof x === 'string')
          : [],
      })),
      activePeriodId,
    };
  } catch {
    return createDefaultValuationStore();
  }
}

export function saveValuationStore(store: ValuationStore): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(store));
    emitLocalStoreChanged('t2301_valuaciones');
  } catch {
    // Ignore storage quota errors silently
  }
}

// =====================================================================
// PURE CALCULATION ENGINE
// =====================================================================

export interface PartidaValuationRow {
  item: ComputoMetricItem;
  eett: PartidaEettDetail;
  unitPrice: number;
  qtyContractual: number;
  qtyPrevious: number;
  qtyThisPeriod: number;
  qtyAccumulated: number;
  qtyBalance: number;
  amtContractual: number;
  amtPrevious: number;
  amtThisPeriod: number;
  amtAccumulated: number;
  amtBalance: number;
  pctPrevious: number;
  pctThisPeriod: number;
  pctAccumulated: number;
  milestonePctThisPeriod: number | null;
  checkedMilestones: string[];
  checkedSoportes: string[];
  soportesRatio: number; // 0..1
  soportesComplete: boolean;
  exceedsContractual: boolean;
  missingAdditionalAuth: boolean;
  hasDiscrepancyAlert: boolean;
  eligibleForPayment: boolean;
  nota: string;
  autorizacionAdicionalRef: string;
  isNewPartida?: boolean;
  refEvaluacion?: string;
}

export interface ChapterValuationSummary {
  codigo: string;
  titulo: string;
  partidasCount: number;
  amtContractual: number;
  amtPrevious: number;
  amtThisPeriod: number;
  amtAccumulated: number;
  amtBalance: number;
  pctFinancial: number;
  pctPhysical: number;
  soportesPendingCount: number;
  exceedCount: number;
}

export interface ValuationPeriodSummary {
  period: ValuationPeriod;
  rows: PartidaValuationRow[];
  chapters: ChapterValuationSummary[];
  totalPartidas: number;
  partidasActivasPeriodo: number;
  partidasConPrecio: number;
  totalContractual: number;
  totalPrevious: number;
  subtotalThisPeriod: number;
  totalAccumulated: number;
  totalBalance: number;
  pctFinancialPrevious: number;
  pctFinancialThisPeriod: number;
  pctFinancialAccumulated: number;
  pctPhysicalPrevious: number;
  pctPhysicalThisPeriod: number;
  pctPhysicalAccumulated: number;
  amortizacionAnticipoAmt: number;
  baseImponibleIva: number;
  ivaAmt: number;
  totalFacturadoConIva: number;
  retencionFielCumplimientoAmt: number;
  retencionLaboralAmt: number;
  netoAPagar: number;
  exceedAlertsCount: number;
  soportesIncompleteActiveCount: number;
  readyForSubmission: boolean;
}

export function computeValuationPeriod(
  store: ValuationStore,
  periodId: string
): ValuationPeriodSummary {
  const ordered = [...store.periods].sort((a, b) => a.numero - b.numero);
  const period = ordered.find((p) => p.id === periodId) ?? ordered[0];
  const prevPeriods = ordered.filter((p) => p.numero < period.numero);

  const liveItems = getLiveAllComputosItems();
  const liveChapters = getLiveComputosChapters();
  const newPartidaMap = getLiveNewPartidaMap();

  const rows: PartidaValuationRow[] = liveItems.map((item) => {
    const newEntry = newPartidaMap.get(item.codigo);
    const eett: PartidaEettDetail =
      PARTIDA_EETT_MAP[item.codigo] ??
      (getLiveNewPartidaEettDetail(item.codigo) as PartidaEettDetail | null) ?? {
        codigo: item.codigo,
        codigoDocumentoAlcance: item.codigo,
        paginaAlcanceRef: `Secc. ${item.capituloCodigo}`,
        alcanceCompleto: item.alcanceTecnico || item.descripcion,
        medicion: `Por ${item.unidad} ejecutada y aprobada.`,
        formaPago: item.formaPagoNota || `Por ${item.unidad} liquidada.`,
        hitosPago: [{ id: 'h100', label: '100% ejecutada', pct: 100 }],
        soportesExigidos: ['Cómputos métricos firmados', 'Informe fotográfico'],
        normasAplicables: ['GTEC-IM-ET-2023-009 Rev. 4'],
      };
    const unitPrice = Math.max(0, Number(store.unitPrices[item.codigo] ?? 0) || 0);
    const qtyContractual = Number(item.cantidad) || 0;

    let qtyPrevious = 0;
    for (const prev of prevPeriods) {
      const prevEntry = prev.entries[item.codigo];
      if (prevEntry && Number.isFinite(prevEntry.qtyThisPeriod)) {
        qtyPrevious += prevEntry.qtyThisPeriod;
      }
    }

    const entry = period.entries[item.codigo];
    const qtyThisPeriod = Math.max(0, Number(entry?.qtyThisPeriod ?? 0) || 0);
    const qtyAccumulated = qtyPrevious + qtyThisPeriod;
    const qtyBalance = qtyContractual - qtyAccumulated;

    const amtContractual = qtyContractual * unitPrice;
    const amtPrevious = qtyPrevious * unitPrice;
    const amtThisPeriod = qtyThisPeriod * unitPrice;
    const amtAccumulated = qtyAccumulated * unitPrice;
    const amtBalance = amtContractual - amtAccumulated;

    const pctPrevious = qtyContractual > 0 ? (qtyPrevious / qtyContractual) * 100 : 0;
    const pctThisPeriod = qtyContractual > 0 ? (qtyThisPeriod / qtyContractual) * 100 : 0;
    const pctAccumulated = qtyContractual > 0 ? (qtyAccumulated / qtyContractual) * 100 : 0;

    const checkedMilestones = entry?.checkedMilestones ?? [];
    const milestonePctThisPeriod =
      eett.hitosPago.length > 1
        ? eett.hitosPago
            .filter((h) => checkedMilestones.includes(h.id))
            .reduce((sum, h) => sum + h.pct, 0)
        : null;

    const checkedSoportes = entry?.checkedSoportes ?? [];
    const requiredCount = eett.soportesExigidos.length;
    const checkedValid = checkedSoportes.filter((s) => eett.soportesExigidos.includes(s)).length;
    const soportesRatio = requiredCount > 0 ? checkedValid / requiredCount : 1;
    const soportesComplete = requiredCount === 0 || checkedValid >= requiredCount;

    const exceedsContractual = qtyAccumulated > qtyContractual + 1e-6;
    const autorizacionAdicionalRef = (entry?.autorizacionAdicionalRef ?? '').trim();
    const missingAdditionalAuth = exceedsContractual && !autorizacionAdicionalRef;
    const hasDiscrepancyAlert = Boolean(eett.alertaNota);

    const eligibleForPayment =
      qtyThisPeriod > 0 && soportesComplete && !missingAdditionalAuth;

    return {
      item,
      eett,
      unitPrice,
      qtyContractual,
      qtyPrevious,
      qtyThisPeriod,
      qtyAccumulated,
      qtyBalance,
      amtContractual,
      amtPrevious,
      amtThisPeriod,
      amtAccumulated,
      amtBalance,
      pctPrevious,
      pctThisPeriod,
      pctAccumulated,
      milestonePctThisPeriod,
      checkedMilestones,
      checkedSoportes,
      soportesRatio,
      soportesComplete,
      exceedsContractual,
      missingAdditionalAuth,
      hasDiscrepancyAlert,
      eligibleForPayment,
      nota: entry?.nota ?? '',
      autorizacionAdicionalRef,
      isNewPartida: Boolean(newEntry),
      refEvaluacion: newEntry?.refEvaluacion,
    };
  });

  const chapters: ChapterValuationSummary[] = liveChapters.map((ch) => {
    const chRows = rows.filter((r) => r.item.capituloCodigo === ch.codigo);
    const amtContractual = chRows.reduce((s, r) => s + r.amtContractual, 0);
    const amtPrevious = chRows.reduce((s, r) => s + r.amtPrevious, 0);
    const amtThisPeriod = chRows.reduce((s, r) => s + r.amtThisPeriod, 0);
    const amtAccumulated = chRows.reduce((s, r) => s + r.amtAccumulated, 0);
    const amtBalance = amtContractual - amtAccumulated;
    const pctFinancial = amtContractual > 0 ? (amtAccumulated / amtContractual) * 100 : 0;
    const pctPhysical =
      chRows.length > 0
        ? chRows.reduce((s, r) => s + Math.min(100, r.pctAccumulated), 0) / chRows.length
        : 0;
    const soportesPendingCount = chRows.filter(
      (r) => r.qtyThisPeriod > 0 && !r.soportesComplete
    ).length;
    const exceedCount = chRows.filter((r) => r.missingAdditionalAuth).length;

    return {
      codigo: ch.codigo,
      titulo: ch.titulo,
      partidasCount: chRows.length,
      amtContractual,
      amtPrevious,
      amtThisPeriod,
      amtAccumulated,
      amtBalance,
      pctFinancial,
      pctPhysical,
      soportesPendingCount,
      exceedCount,
    };
  });

  const totalContractual = rows.reduce((s, r) => s + r.amtContractual, 0);
  const totalPrevious = rows.reduce((s, r) => s + r.amtPrevious, 0);
  const subtotalThisPeriod = rows.reduce((s, r) => s + r.amtThisPeriod, 0);
  const totalAccumulated = rows.reduce((s, r) => s + r.amtAccumulated, 0);
  const totalBalance = totalContractual - totalAccumulated;

  const pctFinancialPrevious =
    totalContractual > 0 ? (totalPrevious / totalContractual) * 100 : 0;
  const pctFinancialThisPeriod =
    totalContractual > 0 ? (subtotalThisPeriod / totalContractual) * 100 : 0;
  const pctFinancialAccumulated =
    totalContractual > 0 ? (totalAccumulated / totalContractual) * 100 : 0;

  // Equal-weight physical average (capped at 100% per partida) when prices aren't all loaded
  const pctPhysicalPrevious =
    rows.length > 0
      ? rows.reduce((s, r) => s + Math.min(100, r.pctPrevious), 0) / rows.length
      : 0;
  const pctPhysicalThisPeriod =
    rows.length > 0
      ? rows.reduce((s, r) => s + Math.max(0, Math.min(100, r.pctAccumulated) - Math.min(100, r.pctPrevious)), 0) /
        rows.length
      : 0;
  const pctPhysicalAccumulated =
    rows.length > 0
      ? rows.reduce((s, r) => s + Math.min(100, r.pctAccumulated), 0) / rows.length
      : 0;

  const amortizacionAnticipoAmt =
    subtotalThisPeriod * (Math.max(0, period.amortizacionAnticipoPct) / 100);
  const baseImponibleIva = Math.max(0, subtotalThisPeriod - amortizacionAnticipoAmt);
  const ivaAmt = baseImponibleIva * (Math.max(0, period.ivaPct) / 100);
  const totalFacturadoConIva = baseImponibleIva + ivaAmt;
  const retencionFielCumplimientoAmt =
    subtotalThisPeriod * (Math.max(0, period.retencionFielCumplimientoPct) / 100);
  const retencionLaboralAmt =
    subtotalThisPeriod * (Math.max(0, period.retencionLaboralPct) / 100);
  const netoAPagar =
    totalFacturadoConIva - retencionFielCumplimientoAmt - retencionLaboralAmt;

  const partidasActivasPeriodo = rows.filter((r) => r.qtyThisPeriod > 0).length;
  const partidasConPrecio = rows.filter((r) => r.unitPrice > 0).length;
  const exceedAlertsCount = rows.filter((r) => r.missingAdditionalAuth).length;
  const soportesIncompleteActiveCount = rows.filter(
    (r) => r.qtyThisPeriod > 0 && !r.soportesComplete
  ).length;

  const readyForSubmission =
    partidasActivasPeriodo > 0 &&
    exceedAlertsCount === 0 &&
    soportesIncompleteActiveCount === 0 &&
    period.informeEjecucionEntregado2Dias &&
    period.evaluacionActuacionAdjunta;

  return {
    period,
    rows,
    chapters,
    totalPartidas: rows.length,
    partidasActivasPeriodo,
    partidasConPrecio,
    totalContractual,
    totalPrevious,
    subtotalThisPeriod,
    totalAccumulated,
    totalBalance,
    pctFinancialPrevious,
    pctFinancialThisPeriod,
    pctFinancialAccumulated,
    pctPhysicalPrevious,
    pctPhysicalThisPeriod,
    pctPhysicalAccumulated,
    amortizacionAnticipoAmt,
    baseImponibleIva,
    ivaAmt,
    totalFacturadoConIva,
    retencionFielCumplimientoAmt,
    retencionLaboralAmt,
    netoAPagar,
    exceedAlertsCount,
    soportesIncompleteActiveCount,
    readyForSubmission,
  };
}

export function computeCrossValuationSeries(store: ValuationStore) {
  const ordered = [...store.periods].sort((a, b) => a.numero - b.numero);
  return ordered.map((p) => {
    const s = computeValuationPeriod(store, p.id);
    return {
      id: p.id,
      numero: p.numero,
      label: `Val. N° ${String(p.numero).padStart(2, '0')}`,
      fechaCorte: p.fechaCorte,
      estado: p.estado,
      subtotalPeriodo: s.subtotalThisPeriod,
      acumulado: s.totalAccumulated,
      netoAPagar: s.netoAPagar,
      pctFinancialAccum: s.pctFinancialAccumulated,
      pctPhysicalAccum: s.pctPhysicalAccumulated,
    };
  });
}

export function parseUnitPricesFromCsv(rawText: string): {
  prices: Record<string, number>;
  matchedCount: number;
} {
  const validCodes = new Set(getLiveAllComputosItems().map((i) => i.codigo));
  const prices: Record<string, number> = {};
  let matchedCount = 0;

  const lines = rawText.split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    // Support semicolon, tab, or comma separation
    const parts = trimmed.split(/[;\t,]+/).map((p) => p.trim().replace(/^["']|["']$/g, ''));
    if (parts.length < 2) continue;
    const code = parts[0];
    if (!validCodes.has(code)) continue;
    // Take last numeric column or second column
    const rawNum = parts[1].replace(/[^0-9.,-]/g, '');
    // Handle es-VE vs en-US decimals
    let normalized = rawNum;
    if (rawNum.includes(',') && rawNum.includes('.')) {
      normalized =
        rawNum.lastIndexOf(',') > rawNum.lastIndexOf('.')
          ? rawNum.replace(/\./g, '').replace(',', '.')
          : rawNum.replace(/,/g, '');
    } else if (rawNum.includes(',')) {
      normalized = rawNum.replace(',', '.');
    }
    const val = Number(normalized);
    if (Number.isFinite(val) && val >= 0) {
      prices[code] = val;
      matchedCount += 1;
    }
  }
  return { prices, matchedCount };
}

export function getDocumentMetaRef() {
  return {
    ...COMPUTOS_DOCUMENT_META,
    ...T2301_EETT_DOC_META,
  };
}

// =====================================================================
// LIVE DISCREPANCY DETECTOR FOR AUTO-CORRECTION
// =====================================================================

export type LiveDiscrepancyKind =
  | 'exceed_contractual'
  | 'milestone_mismatch'
  | 'missing_soportes'
  | 'missing_unit_price'
  | 'valve_653_cap'
  | 'missing_precondition_informe'
  | 'missing_precondition_eval';

export interface LiveValuationDiscrepancy {
  id: string;
  kind: LiveDiscrepancyKind;
  severidad: 'ALTA' | 'MEDIA' | 'CONTROL';
  codigoPartida?: string;
  titulo: string;
  explicacionSencilla: string;
  detalleTecnico: string;
  autoFixLabel: string;
  autoFixable: boolean;
}

export function detectLiveValuationDiscrepancies(
  summary: ValuationPeriodSummary
): LiveValuationDiscrepancy[] {
  const issues: LiveValuationDiscrepancy[] = [];

  for (const row of summary.rows) {
    const code = row.item.codigo;

    // 1. Over-contractual quantity without written authorization (Secc. 8)
    if (row.missingAdditionalAuth) {
      const excess = Number((row.qtyAccumulated - row.qtyContractual).toFixed(3));
      const maxAllowed = Math.max(0, Number((row.qtyContractual - row.qtyPrevious).toFixed(3)));
      issues.push({
        id: `live-exceed-${code}`,
        kind: 'exceed_contractual',
        severidad: 'ALTA',
        codigoPartida: code,
        titulo: `Exceso sobre cantidad contratada en partida ${code}`,
        explicacionSencilla:
          `Se cargó más cantidad de la que permite el contrato (+${excess} ${row.item.unidad}). PDVSA rechaza pagos por encima del cómputo original si no hay autorización escrita previa (Secc. 8).`,
        detalleTecnico: `Acumulado: ${row.qtyAccumulated} ${row.item.unidad} vs. Contratado: ${row.qtyContractual} ${row.item.unidad}. Tope permitido en esta valuación: ${maxAllowed} ${row.item.unidad}.`,
        autoFixLabel: `Ajustar al tope (${maxAllowed} ${row.item.unidad})`,
        autoFixable: true,
      });
    }

    // 2. Milestone payment percentage mismatch
    if (row.eett.hitosPago.length > 1 && row.milestonePctThisPeriod !== null) {
      const expectedQty = Number(((row.qtyContractual * row.milestonePctThisPeriod) / 100).toFixed(4));
      if (Math.abs(row.qtyThisPeriod - expectedQty) > 0.001) {
        issues.push({
          id: `live-milestone-${code}`,
          kind: 'milestone_mismatch',
          severidad: 'MEDIA',
          codigoPartida: code,
          titulo: `Cantidad desalineada con hitos de pago en ${code}`,
          explicacionSencilla:
            `Esta partida se paga por hitos porcentuales, pero la cantidad escrita (${row.qtyThisPeriod}) no coincide con los hitos que marcaste (${row.milestonePctThisPeriod}% = ${expectedQty} ${row.item.unidad}).`,
          detalleTecnico: `Hitos marcados: ${row.milestonePctThisPeriod}% → debería valer ${expectedQty} ${row.item.unidad} (actual: ${row.qtyThisPeriod} ${row.item.unidad}).`,
          autoFixLabel: `Sincronizar a ${expectedQty} ${row.item.unidad}`,
          autoFixable: true,
        });
      }
    }

    // 3. Active partida missing mandatory EETT supports
    if (row.qtyThisPeriod > 0 && !row.soportesComplete) {
      const missing = row.eett.soportesExigidos.filter((s) => !row.checkedSoportes.includes(s));
      issues.push({
        id: `live-soporte-${code}`,
        kind: 'missing_soportes',
        severidad: 'MEDIA',
        codigoPartida: code,
        titulo: `Soportes obligatorios incompletos en ${code}`,
        explicacionSencilla:
          `La partida ${code} tiene avance cargado, pero faltan ${missing.length} soporte(s) por verificar. Sin estos recaudos, la factura puede ser devuelta en revisión administrativa.`,
        detalleTecnico: `Faltan: ${missing.join(' · ')}`,
        autoFixLabel: 'Marcar soportes como verificados',
        autoFixable: true,
      });
    }

    // 4. Active partida with unit price = 0
    if (row.qtyThisPeriod > 0 && row.unitPrice <= 0) {
      issues.push({
        id: `live-pu-${code}`,
        kind: 'missing_unit_price',
        severidad: 'ALTA',
        codigoPartida: code,
        titulo: `Partida activa ${code} sin precio unitario`,
        explicacionSencilla:
          `Se registró avance (${row.qtyThisPeriod} ${row.item.unidad}), pero el precio unitario está en 0. Por eso el monto a cobrar aparece en cero y subestima el total de la valuación.`,
        detalleTecnico: 'Requiere asignar un precio unitario contractual real o importar el archivo CSV de precios.',
        autoFixLabel: 'Ir a asignar P.U.',
        autoFixable: false,
      });
    }

    // 5. Special contractual alert on 6.5.3 (>1 und without auth)
    if (code === '6.5.3' && row.qtyAccumulated > 1 && !row.autorizacionAdicionalRef) {
      issues.push({
        id: 'live-653-cap',
        kind: 'valve_653_cap',
        severidad: 'ALTA',
        codigoPartida: '6.5.3',
        titulo: 'Mantenimiento de válvula 2" (6.5.3) supera 1 und. desmontada',
        explicacionSencilla:
          'Se cargó mantenimiento para más de 1 válvula de 2", pero el desmontaje (6.4.3) y la instalación (6.7.3) solo contemplan 1 válvula. Ajustar evita objeciones hasta que se firme el conteo real.',
        detalleTecnico: `6.5.3 acumulado actual: ${row.qtyAccumulated} und. vs. 1 und. en 6.4.3 y 6.7.3.`,
        autoFixLabel: 'Limitar 6.5.3 a 1 und.',
        autoFixable: true,
      });
    }
  }

  // 6. Valuation-level preconditions when there are active partidas
  if (summary.partidasActivasPeriodo > 0) {
    if (!summary.period.informeEjecucionEntregado2Dias) {
      issues.push({
        id: 'live-pre-informe',
        kind: 'missing_precondition_informe',
        severidad: 'MEDIA',
        titulo: 'Falta confirmar entrega del Informe de Ejecución (2 días antes)',
        explicacionSencilla:
          'Según la Secc. 14 de la EETT, el informe de ejecución y soporte fotográfico deben entregarse al menos 2 días antes del corte de valuación.',
        detalleTecnico: 'Prerrequisito global de envío pendiente para tramitar el período.',
        autoFixLabel: 'Marcar como entregado',
        autoFixable: true,
      });
    }
    if (!summary.period.evaluacionActuacionAdjunta) {
      issues.push({
        id: 'live-pre-eval',
        kind: 'missing_precondition_eval',
        severidad: 'CONTROL',
        titulo: 'Falta adjuntar la Evaluación de Actuación del período',
        explicacionSencilla:
          'PDVSA exige adjuntar la Evaluación de Actuación emitida por supervisión junto con cada valuación para liberar el trámite de pago.',
        detalleTecnico: 'Prerrequisito global de envío pendiente en la cabecera del período.',
        autoFixLabel: 'Marcar como adjunta',
        autoFixable: true,
      });
    }
  }

  return issues;
}
