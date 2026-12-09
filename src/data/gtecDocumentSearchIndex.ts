import {
  ALL_COMPUTOS_METRICOS_ITEMS,
  COMPUTOS_DOCUMENT_META,
  COMPUTOS_METRICOS_CHAPTERS,
} from './computosMetricosData';
import {
  GTEC_CHAPTER_PROFILES,
  getGtecProfileForChapter,
} from './gtecCorrectiveIntegration';

export type GtecSearchCategory =
  | 'procedimiento'
  | 'actividad'
  | 'calculo'
  | 'siho'
  | 'pie'
  | 'materiales_pintura'
  | 'documento_general';

export const GTEC_SEARCH_CATEGORY_LABELS: Record<GtecSearchCategory, string> = {
  procedimiento: 'Procedimientos',
  actividad: 'Actividades y Partidas',
  calculo: 'Cálculos y Tolerancias',
  siho: 'SIHO-A y Seguridad',
  pie: 'Inspección PIE / END',
  materiales_pintura: 'Materiales y Pintura',
  documento_general: 'Documento y Normativa',
};

export interface GtecSearchEntry {
  id: string;
  category: GtecSearchCategory;
  code: string;
  title: string;
  subtitle: string;
  summary: string;
  fullText: string;
  chapterCode?: string;
  partidaCode?: string;
  normaRef?: string;
  tags: string[];
  details: { label: string; value: string }[];
}

function normalizeForSearch(raw: string): string {
  return raw
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

const STATIC_ENGINEERING_CALCS: Omit<GtecSearchEntry, 'fullText'>[] = [
  {
    id: 'CALC-01',
    category: 'calculo',
    code: 'CALC-API653-ESPESORES',
    title: 'Cálculo de Espesor Mínimo Requerido (t_min), Tasa de Corrosión y Vida Remanente',
    subtitle: 'Integridad Mecánica de Anillos del Cuerpo y Fondo (API 653 / API 650)',
    summary:
      't_min = 2.6 · D · (H - 1) · G / (S · E); Tasa CR = (t_prev - t_act) / Δt; Vida Remanente RL = (t_act - t_min) / CR.',
    chapterCode: '6.10',
    normaRef: 'API 653 Secc. 4.3 · API 650 Secc. 5.6 · PDVSA PI-02-03-01',
    tags: ['t_min', 'espesor', 'ultrasonido', 'corrosión', 'vida remanente', 'cuerpo', 'fondo', 'cálculo'],
    details: [
      {
        label: 'Fórmula Cuerpo (API 653 Sec. 4.3.3)',
        value: 't_min = [2.6 · D · (H - 1) · G] / (S · E) [en pulgadas, D en pies, H altura de llenado en pies]',
      },
      {
        label: 'Tasa de Corrosión (CR)',
        value: 'CR = (t_inicial - t_actual) / años_servicio [mpy o mm/año].',
      },
      {
        label: 'Vida Remanente (RL)',
        value: 'RL = (t_actual - t_min) / CR. Si RL < intervalo de inspección o t_actual < t_min, requiere reemplazo o parche soldado.',
      },
      {
        label: 'Espesor Mínimo Fondo',
        value: '0.10 in (2.54 mm) sin revestimiento interno reforzado o 0.05 in (1.27 mm) con revestimiento fibra/epóxico calificado.',
      },
    ],
  },
  {
    id: 'CALC-02',
    category: 'calculo',
    code: 'CALC-GEOM-TK2301',
    title: 'Parámetros Geométricos, Áreas Superficiales y Capacidad de Diseño (TK 23-01)',
    subtitle: 'Tanque Referencia de Techo Cónico · Producto DIESEL · PD Guatire',
    summary:
      'Ø 33.53 m × H 14.63 m · Área fondo ≈ 882.9 m² · Área envolvente ≈ 1,541 m² · Volumen geométrico ≈ 12,918 m³ (~81,250 bls).',
    chapterCode: '6.15',
    normaRef: 'GTEC-IM-ET-2023-009 Rev. 4 · API 650',
    tags: ['TK 23-01', '33.53', '14.63', 'diesel', 'área', 'volumen', 'capacidad', 'geometría', 'guatire'],
    details: [
      { label: 'Diámetro Nominal (D)', value: '33.53 m (110 ft) · Radio R = 16.765 m' },
      { label: 'Altura del Cuerpo (H)', value: '14.63 m (48 ft) · Techo Cónico Soportado' },
      { label: 'Área Circular Fondo', value: 'A_fondo = π · R² ≈ 882.9 m²' },
      { label: 'Área Cilíndrica Cuerpo', value: 'A_cuerpo = π · D · H ≈ 1,541.0 m² (por cara)' },
      { label: 'Volumen Geométrico Bruto', value: 'V = π · R² · H ≈ 12,918 m³ (≈ 81,250 barriles)' },
      { label: 'Coordenadas de Sitio', value: '10.49049 N, -66.55672 E (PD Guatire, Edo. Miranda)' },
    ],
  },
  {
    id: 'CALC-03',
    category: 'calculo',
    code: 'CALC-ASENT-VERT',
    title: 'Cálculo de Asentamiento Diferencial, Verticalidad y Redondez',
    subtitle: 'Levantamiento Topográfico antes, durante y después de Prueba Hidrostática',
    summary:
      'Estaciones perimetrales ≤ 9.75 m (mín. 12–16 puntos en Ø 33.53 m); verticalidad máx. H/100 (≤ 127 mm); redondez ±13 mm a ±25 mm.',
    chapterCode: '6.14',
    normaRef: 'API 653 Anexo B · API 650 Secc. 7.5',
    tags: ['asentamiento', 'verticalidad', 'plomada', 'redondez', 'topografía', 'anexo b', 'flecha'],
    details: [
      {
        label: 'Espaciamiento Máx. Puntos (API 653 B.2)',
        value: 'Circunferencia π·33.53 = 105.3 m; espaciamiento ≤ 9.75 m (32 ft) → mínimo 12 a 16 estaciones.',
      },
      {
        label: 'Asentamiento Fuera de Plano (S_max)',
        value: 'S_max = (L² · Y) / (2 · E_s · H) según ajuste cosenoidal API 653 B.3.2.',
      },
      {
        label: 'Tolerancia de Verticalidad (Plomada)',
        value: 'Desviación máxima ≤ 1/100 de la altura total (H/100), sin exceder 127 mm (5 pulg).',
      },
      {
        label: 'Tolerancia de Redondez (Radio)',
        value: '±13 mm en los primeros 300 mm arriba del fondo y máx. ±25 mm en anillos superiores para Ø < 45 m.',
      },
    ],
  },
  {
    id: 'CALC-04',
    category: 'calculo',
    code: 'CALC-HIDRO-24H',
    title: 'Cálculo y Protocolo Escalonado de Prueba Hidrostática (25/50/75/100%)',
    subtitle: 'Llenado Controlado, Estabilización 24 Horas y Calidad del Agua',
    summary:
      'Etapas 25%, 50%, 75% y 100% de altura de diseño; retención mínima 24 h al 100%; cloruros en agua ≤ 50 ppm; registro continuo de nivelación.',
    chapterCode: '6.16',
    normaRef: 'API 650 Secc. 7.3.5 · API 653 Secc. 12.3',
    tags: ['hidrostática', 'prueba', 'llenado', '24 horas', 'cloruros', 'agua', '25%', '50%', '75%', '100%'],
    details: [
      {
        label: 'Escalones de Llenado',
        value: '25% (3.66 m) → 50% (7.32 m) → 75% (10.97 m) → 100% (14.63 m o nivel máx. diseño).',
      },
      {
        label: 'Tiempo de Retención (Hold Time)',
        value: 'Estabilización intermedia entre escalones para nivelación topográfica y mínimo 24 horas continuas al 100% sin caída de nivel ni exudación.',
      },
      {
        label: 'Calidad del Agua de Prueba',
        value: 'Agua limpia libre de sedimentos y aceites; cloruros recomendados ≤ 50 ppm (drenaje y secado inmediato post-prueba).',
      },
      {
        label: 'Venteo Obligatorio',
        value: 'Válvulas de venteo y bocas de visita superiores abiertas durante llenado y drenaje para evitar colapso por vacío o sobrepresión.',
      },
    ],
  },
  {
    id: 'CALC-05',
    category: 'calculo',
    code: 'CALC-O201-PINTURA',
    title: 'Cálculos Ambientales de Pintura, Punto de Rocío, Cloruros y DFT (9B / 14B)',
    subtitle: 'Control de Preparación de Superficie SSPC-SP10 y Recubrimientos PDVSA O-201',
    summary:
      'ΔT (T_acero - T_rocío) ≥ 3 °C · HR ≤ 85% · Sales Bresle ≤ 10 ppm · Testex 2.0–3.5 mils · DFT 9B = 10 mils · DFT 14B = 16 mils · Adherencia ≥ 500 psi.',
    chapterCode: '6.13',
    normaRef: 'PDVSA O-201 · SSPC-SP10 · ISO 8502-6 · ASTM D4541 · NACE SP0188',
    tags: ['rocío', 'humedad', '9B', '14B', 'DFT', 'mils', 'testex', 'cloruros', 'bresle', 'holiday', 'adherencia', 'pintura'],
    details: [
      {
        label: 'Condición Psicrométrica Obligatoria',
        value: 'T_sustrato ≥ T_rocío + 3 °C (ΔT ≥ 3 °C) y Humedad Relativa HR ≤ 85%.',
      },
      {
        label: 'Limpieza y Perfil de Anclaje',
        value: 'Limpieza abrasiva SSPC-SP10 (Metal Casi Blanco); perfil en cinta réplica Testex entre 2.0 y 3.5 mils (50–89 µm).',
      },
      {
        label: 'Contaminación Salina (Bresle ISO 8502-6)',
        value: 'Cloruros solubles ≤ 10 ppm (≤ 2 µg/cm²) previo a aplicar capa de imprimación.',
      },
      {
        label: 'Espesores Secos DFT y Holiday Test',
        value: 'Sistema 9B Externo = 10 mils (4+4+2); Sistema 14B Interno = 16 mils (8+8); detección de porosidad 100% Holiday Test (NACE SP0188) y adherencia ≥ 500 psi.',
      },
    ],
  },
  {
    id: 'CALC-06',
    category: 'calculo',
    code: 'CALC-END-SOLDADURA',
    title: 'Parámetros de Soldadura y Ensayos No Destructivos (Caja Vacío, Neumática, RT, MT, PT)',
    subtitle: 'Calificación ASME IX y Criterios de Aceptación API 650 / 653',
    summary:
      'Caja de vacío -3.5 a -8 psig (≥ 10 s); prueba neumática refuerzos 15 psig; socavación máx. 0.4 mm vertical / 0.8 mm horizontal.',
    chapterCode: '6.10',
    normaRef: 'API 650 Secc. 7.2 / 8.1 · API 653 Secc. 12 · ASME V & IX · PDVSA PI-02-02-01',
    tags: ['caja de vacio', 'vacío', '15 psig', 'neumática', 'socavación', 'radiografía', 'MT', 'PT', 'ASME IX', 'WPS'],
    details: [
      {
        label: 'Caja de Vacío (Fondo y Traslapes)',
        value: 'Presión negativa de -3.5 a -8 psig (0.24 a 0.55 bar) con solución jabonosa formadora de burbujas durante ≥ 10 segundos por tramo.',
      },
      {
        label: 'Prueba Neumática de Planchas de Refuerzo',
        value: 'Presurización por orificio testigo de 1/4" NPT a 15 psig (103 kPa) durante ≥ 15 min sin burbujeo ni caída de presión.',
      },
      {
        label: 'Tolerancias Visuales de Soldadura (API 650)',
        value: 'Socavación máx. ≤ 0.4 mm (1/64") en juntas verticales y ≤ 0.8 mm (1/32") en juntas horizontales; cero grietas, porosidad superficial o falta de fusión.',
      },
      {
        label: 'Ensayos Volumétricos / Superficiales',
        value: 'RT en uniones a tope del cuerpo (API 650 Sec. 8.1); MT/PT en soldaduras de filete cuerpo-fondo, boquillas y pasos de raíz.',
      },
    ],
  },
  {
    id: 'CALC-07',
    category: 'calculo',
    code: 'CALC-TORQUE-VALVULAS',
    title: 'Secuencia de Torqueo Controlado en Bridas y Pruebas de Válvulas (API 598 / API 2000)',
    subtitle: 'Ensamblaje Mecánico de Boquillas, Manholes y Válvulas P-V',
    summary:
      'Apriete en cruz 30% → 60% → 100% + pasada circular; hermeticidad API 598 (cero fugas); calibración P-V API 2000 (±3%).',
    chapterCode: '6.7',
    normaRef: 'ASME PCC-1 · API 598 · API 2000 · ASTM A193 B7 / A194 2H',
    tags: ['torque', 'brida', 'espárragos', 'ASME PCC-1', 'API 598', 'API 2000', 'válvulas', 'P-V', 'calibración'],
    details: [
      {
        label: 'Secuencia de Torqueo en Cruz (ASME PCC-1)',
        value: 'Pasada 1 al 30%, Pasada 2 al 60%, Pasada 3 al 100% del torque especificado + Pasada 4 circular de verificación al 100%.',
      },
      {
        label: 'Prueba Hidrostática de Válvulas (API 598)',
        value: 'Prueba de cuerpo a 1.5× presión nominal y prueba de cierre de asiento sin goteo ni fuga detectable durante tiempo normativo.',
      },
      {
        label: 'Válvulas de Presión y Vacío (API 2000)',
        value: 'Verificación y calibración en banco de presión de apertura/alivio y vacío con tolerancia ±3% respecto a placa de diseño.',
      },
    ],
  },
  {
    id: 'CALC-08',
    category: 'calculo',
    code: 'CALC-CIV-ELEC-SCI-AFORO',
    title: 'Parámetros Civiles, Eléctricos, Sistema Contra Incendios y Aforo Volumétrico',
    subtitle: 'Obras de Dique/Anillo, Puesta a Tierra, SCI NFPA 11/15 y SENCAMER',
    summary:
      'Concreto f\'c ≥ 250 kgf/cm² · Tierra ≤ 5 Ohm · Megger ≥ 100 MOhm · SCI 150–200 psi · Calibración volumétrica ±0.1% (cada 3 mm).',
    chapterCode: '6.17',
    normaRef: 'COVENIN 1753 · IEEE 80 · NEC 500 · NFPA 11/15 · API MPMS 2.2A · SENCAMER',
    tags: ['concreto', '250 kgf', 'tierra', 'ohm', 'megger', 'SCI', 'espuma', 'anillo', 'NFPA', 'SENCAMER', 'aforo', '2.2A'],
    details: [
      {
        label: 'Obras Civiles y Anillo Perimetral (Cap. 6.19)',
        value: 'Concreto estructural f\'c ≥ 250 kgf/cm² (24.5 MPa), relación a/c ≤ 0.45, acero fy = 4200 kgf/cm², sello elastomérico tanque-anillo resistente a hidrocarburos.',
      },
      {
        label: 'Sistema Eléctrico y Puesta a Tierra (Cap. 6.18)',
        value: 'Resistencia malla de puesta a tierra ≤ 5 Ohm (Telurómetro calibrado), aislamiento Megger ≥ 100 MOhm a 500/1000 VDC, accesorios Clase I Div. 1/2.',
      },
      {
        label: 'Sistema Contra Incendios SCI (Cap. 6.17)',
        value: 'Prueba hidrostática en líneas de anillo de enfriamiento y cámaras de espuma a 150–200 psi por 2 h sin fugas (NFPA 11 / NFPA 15).',
      },
      {
        label: 'Calibración / Aforo Volumétrico (Cap. 6.20)',
        value: 'Levantamiento óptico/láser bajo API MPMS 2.2A y tabla de aforo oficial certificada SENCAMER por incrementos de 3 mm con incertidumbre ≤ ±0.1%.',
      },
    ],
  },
];

const STATIC_SIHO_ENTRIES: Omit<GtecSearchEntry, 'fullText'>[] = [
  {
    id: 'SIHO-01',
    category: 'siho',
    code: 'SIHO-ATM-EC',
    title: 'Monitoreo Atmosférico y Certificado de Entrada a Espacio Confinado (CERT-EC)',
    subtitle: 'Límites Permisibles Antes y Durante Toda Intervención Interna en Tanques',
    summary:
      'O2: 19.5% – 23.5% · LEL: 0% · H2S < 1 ppm · CO < 25 ppm · Ventilación forzada continua, iluminación 24V Ex y vigía permanente en manhole.',
    chapterCode: '6.2',
    normaRef: 'PDVSA IR-S-04 · API 2015 / 2016 · OSHA 1910.146',
    tags: ['O2', 'LEL', 'H2S', 'CO', 'atmósfera', 'explosimetría', 'espacio confinado', 'CERT-EC', 'vigía', 'ventilación'],
    details: [
      { label: 'Oxígeno (O2)', value: 'Rango estricto 19.5% a 23.5% medido en parte superior, media e inferior del tanque.' },
      { label: 'Gases Inflamables (LEL)', value: '0% LEL obligatorio para trabajos en caliente; bloqueo inmediato si > 0%.' },
      { label: 'Gases Tóxicos', value: 'H2S < 1 ppm y CO < 25 ppm (lectura registrada cada 2 h o de forma continua).' },
      { label: 'Equipos Auxiliares Ex', value: 'Extractores neumáticos/Ex conectados a tierra, lámparas ≤ 24V antiexplosivas y equipo de rescate con trípode/arnés.' },
    ],
  },
  {
    id: 'SIHO-02',
    category: 'siho',
    code: 'SIHO-LOTO-SAS',
    title: 'Aislamiento Seguro de Planta (SAS / LOTO) con Discos Ciegos y Candados',
    subtitle: 'Segregación Positiva de Líneas de Producto, Vapor, Drenajes y Energía Eléctrica',
    summary:
      'Instalación de discos ciegos verificados por diámetro/rating, cierre de válvulas raíz, tarjetas y candados departamentales registrados.',
    chapterCode: '6.2',
    normaRef: 'PDVSA SI-S-04 · OSHA 1910.147 · FMT-SGM-LOTO-1910',
    tags: ['LOTO', 'SAS', 'discos ciegos', 'bloqueo', 'aislamiento', 'candado', 'energía cero'],
    details: [
      { label: 'Aislamiento Mecánico', value: 'Instalación de discos ciegos en todas las líneas de entrada/salida de DIESEL, recirculación y drenaje.' },
      { label: 'Aislamiento Eléctrico', value: 'Apertura de seccionadores de mezcladores, instrumentación y bombas; verificación de energía cero.' },
      { label: 'Control de Bloqueo', value: 'Caja de bloqueo múltiple con registro de llaves bajo custodia del Autorizante PDVSA y Ejecutor.' },
    ],
  },
  {
    id: 'SIHO-03',
    category: 'siho',
    code: 'SIHO-PERMISOS-ART',
    title: 'Sistema de Permisos de Trabajo (IR-S-04) y Análisis de Riesgos (IR-S-17 / ART)',
    subtitle: 'Permisología Diaria de Trabajo en Frío, Trabajo en Caliente y Trabajos en Altura',
    summary:
      'Emisión diaria de Permiso IR-S-04, Análisis de Riesgos IR-S-17 en sitio, extintores PQS 20 lb, manta ignífuga, vigía de fuego y arnés desde 1.80 m.',
    chapterCode: '6.1',
    normaRef: 'PDVSA IR-S-04 · IR-S-17 · COVENIN 1042 · COVENIN 2116',
    tags: ['IR-S-04', 'IR-S-17', 'ART', 'AST', 'permiso', 'caliente', 'frío', 'altura', 'andamios', 'vigía fuego'],
    details: [
      { label: 'Trabajo en Caliente', value: 'Requiere prueba LEL = 0%, retiro de combustibles a ≥ 11 m, mamparas ignífugas, extintores PQS y vigía de fuego hasta 30 min post-corte.' },
      { label: 'Trabajo en Altura (≥ 1.80 m)', value: 'Andamios certificados COVENIN 2116 con tarjeta verde, barandas, rodapiés y arnés de cuerpo entero con doble eslinga y absorbedor.' },
      { label: 'Charla Pre-Jornada', value: 'Lectura y firma obligatoria del ART IR-S-17 por el 100% de la cuadrilla antes de iniciar labor.' },
    ],
  },
  {
    id: 'SIHO-04',
    category: 'siho',
    code: 'SIHO-RACDA-AMBIENTE',
    title: 'Gestión Ambiental y Disposición Final de Desechos Peligrosos (RACDA A y B)',
    subtitle: 'Lodos Hidrocarburos, Escoria/Sílice Contaminada, Solventes y Aguas Aceitosas',
    summary:
      'Almacenamiento temporal en tambores/contenedores herméticos rotulados, pesaje/aforo y transporte con empresa RACDA y Planillas A/B.',
    chapterCode: '6.3',
    normaRef: 'Decreto 2635 · Ley Penal del Ambiente · PDVSA MA-01-02-12',
    tags: ['RACDA', 'lodos', 'desechos', 'peligrosos', 'planilla A', 'planilla B', 'ambiente', 'sílice', 'solventes'],
    details: [
      { label: 'Lodos y Borras (Cap. 6.2 / 6.3)', value: 'Extracción, envasado en tambores/totes certificados, cadena de custodia y disposición térmica/tratamiento autorizado.' },
      { label: 'Residuos de Sandblasting y Pintura', value: 'Contención con lonas/mallas en perímetro, recolección diaria de sílice gastada y envases vacíos de solventes/epóxicos.' },
      { label: 'Trazabilidad Documental', value: 'Manifiesto de Transporte (Planilla A) y Certificado de Disposición Final (Planilla B) anexos al Dossier As-Built.' },
    ],
  },
];

const STATIC_GENERAL_ENTRIES: Omit<GtecSearchEntry, 'fullText'>[] = [
  {
    id: 'DOC-01',
    category: 'documento_general',
    code: COMPUTOS_DOCUMENT_META.codigoDocumento,
    title: `${COMPUTOS_DOCUMENT_META.codigoDocumento} (${COMPUTOS_DOCUMENT_META.revision}) — Identificación General y Equipo Técnico`,
    subtitle: COMPUTOS_DOCUMENT_META.titulo,
    summary: `Organización: ${COMPUTOS_DOCUMENT_META.organizacion} · Emisión ${COMPUTOS_DOCUMENT_META.fechaEmision} · Sello Comisión ${COMPUTOS_DOCUMENT_META.fechaSelloComision} · ${COMPUTOS_DOCUMENT_META.duracionContractualMeses} meses · Máx. ${COMPUTOS_DOCUMENT_META.frentesSimultaneosMax} frentes.`,
    normaRef: 'PDVSA DECYSN · GTEC-IM-ET-2023-009 Rev. 4',
    tags: ['GTEC-IM-ET-2023-009', 'Rev. 4', 'DECYSN', 'equipo', 'Machado', 'Nieto', 'Vanegas', 'comisión', 'plazo'],
    details: [
      { label: 'Código y Revisión', value: `${COMPUTOS_DOCUMENT_META.codigoDocumento} · ${COMPUTOS_DOCUMENT_META.revision} (${COMPUTOS_DOCUMENT_META.revisionDescripcion})` },
      { label: 'Fechas Oficiales', value: `Emisión: ${COMPUTOS_DOCUMENT_META.fechaEmision} · Sello Comisión: ${COMPUTOS_DOCUMENT_META.fechaSelloComision}` },
      { label: 'Elaboración / Revisión / Aprobación', value: `Elaboró: ${COMPUTOS_DOCUMENT_META.elaboradoPor} · Revisó: ${COMPUTOS_DOCUMENT_META.revisadoPor} · Aprobó: ${COMPUTOS_DOCUMENT_META.aprobadoPor}` },
      { label: 'Equipo de Especificación', value: COMPUTOS_DOCUMENT_META.equipoEspecificacionTecnica.join(', ') },
      { label: 'Condiciones Contractuales', value: `Duración contractual: ${COMPUTOS_DOCUMENT_META.duracionContractualMeses} meses · Frentes simultáneos máx.: ${COMPUTOS_DOCUMENT_META.frentesSimultaneosMax}` },
    ],
  },
  {
    id: 'DOC-02',
    category: 'documento_general',
    code: 'DOC-MEDICION-PAGO',
    title: 'Criterios Generales de Medición, Valuación, Libro de Obra y Dossier Final',
    subtitle: 'Reglas de Control de Calidad, Trazabilidad y Cierre Técnico de Campaña',
    summary:
      'Medición en obra por partida ejecutada y liberada con PIE/testigo fotográfico conforme; Dossier As-Built con certificados MTR, WPS, END y SENCAMER.',
    normaRef: 'GTEC-IM-ET-2023-009 Rev. 4 · API 653 Secc. 13',
    tags: ['medición', 'pago', 'valuación', 'dossier', 'as-built', 'MTR', 'libro de obra', 'cierre'],
    details: [
      { label: 'Condición de Pago', value: 'Toda partida requiere aprobación previa de los puntos de espera (Hold Points) del PIE y registro de campo firmado.' },
      { label: 'Trazabilidad de Materiales', value: 'Certificados de calidad de lámina/tubería (EN 10204 3.1 / MTR), lotes de pintura y consumibles de soldadura.' },
      { label: 'Entregables de Cierre', value: 'Libro de Obra diario, Expediente de Pruebas END e Hidrostática, Tabla de Aforo SENCAMER y Planos As-Built.' },
    ],
  },
];

let cachedIndex: GtecSearchEntry[] | null = null;

export function getGtecDocumentSearchIndex(): GtecSearchEntry[] {
  if (cachedIndex) return cachedIndex;

  const entries: GtecSearchEntry[] = [];

  // 1. Static Engineering Calculations, SIHO-A & Document Meta
  for (const calc of STATIC_ENGINEERING_CALCS) {
    entries.push({
      ...calc,
      fullText: normalizeForSearch(
        [
          calc.code,
          calc.title,
          calc.subtitle,
          calc.summary,
          calc.normaRef ?? '',
          ...calc.tags,
          ...calc.details.map((d) => `${d.label} ${d.value}`),
        ].join(' ')
      ),
    });
  }

  for (const siho of STATIC_SIHO_ENTRIES) {
    entries.push({
      ...siho,
      fullText: normalizeForSearch(
        [
          siho.code,
          siho.title,
          siho.subtitle,
          siho.summary,
          siho.normaRef ?? '',
          ...siho.tags,
          ...siho.details.map((d) => `${d.label} ${d.value}`),
        ].join(' ')
      ),
    });
  }

  for (const docEntry of STATIC_GENERAL_ENTRIES) {
    entries.push({
      ...docEntry,
      fullText: normalizeForSearch(
        [
          docEntry.code,
          docEntry.title,
          docEntry.subtitle,
          docEntry.summary,
          docEntry.normaRef ?? '',
          ...docEntry.tags,
          ...docEntry.details.map((d) => `${d.label} ${d.value}`),
        ].join(' ')
      ),
    });
  }

  // 2. Coating systems & material references
  COMPUTOS_DOCUMENT_META.sistemasPintura.forEach((sis, idx) => {
    const details = [
      { label: 'Sistema', value: sis.codigo },
      { label: 'Aplicación', value: sis.aplicacion },
      { label: 'Preparación de Superficie', value: sis.preparacion },
      { label: 'Esquema de Capas', value: sis.esquemaCapas },
      { label: 'Espesor Seco (DFT)', value: sis.espesorTotalMils },
    ];
    entries.push({
      id: `MAT-PINT-${idx + 1}`,
      category: 'materiales_pintura',
      code: sis.codigo,
      title: `${sis.codigo} — Esquema de Pintura y Preparación PDVSA O-201`,
      subtitle: sis.aplicacion,
      summary: `${sis.preparacion} · ${sis.esquemaCapas} · ${sis.espesorTotalMils}`,
      chapterCode: '6.13',
      normaRef: 'PDVSA O-201 · SSPC-SP10',
      tags: ['pintura', 'O-201', 'SSPC-SP10', 'DFT', sis.codigo],
      details,
      fullText: normalizeForSearch(
        [sis.codigo, sis.aplicacion, sis.preparacion, sis.esquemaCapas, sis.espesorTotalMils].join(' ')
      ),
    });
  });

  // 3. Per-chapter Procedures, SIHO-A, Materials, PIE Checks & Activities
  for (const chapter of COMPUTOS_METRICOS_CHAPTERS) {
    const profile = GTEC_CHAPTER_PROFILES[chapter.codigo] ?? getGtecProfileForChapter(chapter.codigo);

    // Chapter overview activity
    const chapDetails: { label: string; value: string }[] = [
      { label: 'Capítulo', value: `${chapter.codigo} — ${chapter.titulo}` },
      { label: 'Descripción / Alcance', value: chapter.descripcionCapitulo },
      { label: 'Normativa', value: profile.normasAplicables },
      { label: 'Modalidad / Permiso', value: `${profile.modality} · Permiso ${profile.permitType}` },
      { label: 'Partidas Incluidas', value: `${chapter.items.length} partidas (${chapter.items.map((i) => i.codigo).join(', ')})` },
    ];
    if (chapter.notaCapitulo) {
      chapDetails.push({ label: 'Nota / Medición', value: chapter.notaCapitulo });
    }
    entries.push({
      id: `CAP-${chapter.codigo}`,
      category: 'actividad',
      code: `Cap. ${chapter.codigo}`,
      title: `Capítulo ${chapter.codigo}: ${chapter.titulo}`,
      subtitle: `${chapter.items.length} partidas · ${profile.modality} · ${profile.normasAplicables}`,
      summary: chapter.descripcionCapitulo,
      chapterCode: chapter.codigo,
      normaRef: profile.normasAplicables,
      tags: ['capítulo', chapter.codigo, profile.modality, profile.permitType],
      details: chapDetails,
      fullText: normalizeForSearch(
        [
          chapter.codigo,
          chapter.titulo,
          chapter.descripcionCapitulo,
          chapter.notaCapitulo ?? '',
          profile.normasAplicables,
          profile.modality,
        ].join(' ')
      ),
    });

    // Chapter Procedure (stepsPreview + QC criteria)
    entries.push({
      id: `PROC-${chapter.codigo}`,
      category: 'procedimiento',
      code: `PROC-${chapter.codigo}`,
      title: `Procedimiento Ejecutivo — Cap. ${chapter.codigo}: ${profile.tituloCorto}`,
      subtitle: `${profile.stepsPreview.length} pasos operativos · Normativa: ${profile.normasAplicables}`,
      summary: profile.stepsPreview.join(' → '),
      chapterCode: chapter.codigo,
      normaRef: profile.normasAplicables,
      tags: ['procedimiento', 'pasos', 'secuencia', chapter.codigo, profile.permitType],
      details: [
        ...profile.stepsPreview.map((st, idx) => ({
          label: `Paso ${idx + 1}`,
          value: st,
        })),
        ...profile.criteriosQcPie.map((qc, idx) => ({
          label: `Criterio QC ${idx + 1}`,
          value: qc,
        })),
      ],
      fullText: normalizeForSearch(
        [
          chapter.codigo,
          chapter.titulo,
          profile.tituloCorto,
          profile.normasAplicables,
          ...profile.stepsPreview,
          ...profile.criteriosQcPie,
        ].join(' ')
      ),
    });

    // Chapter SIHO-A Control
    entries.push({
      id: `SIHO-CAP-${chapter.codigo}`,
      category: 'siho',
      code: `SIHO-${chapter.codigo}`,
      title: `Controles SIHO-A y Ambiente — Cap. ${chapter.codigo} (${chapter.titulo})`,
      subtitle: `Permiso: ${profile.permitType} · Formatos: ${profile.linkedFormatIds.join(', ')}`,
      summary: profile.controlesSihoAmbiente,
      chapterCode: chapter.codigo,
      normaRef: profile.normasAplicables,
      tags: ['SIHO-A', 'permiso', profile.permitType, ...profile.linkedFormatIds, chapter.codigo],
      details: [
        { label: 'Permiso Requerido', value: profile.permitType },
        { label: 'Controles SIHO-A / Ambiente', value: profile.controlesSihoAmbiente },
        { label: 'Formatos Vinculados', value: `${profile.linkedFormatIds.join(' · ')} / ${profile.linkedFmtSgmCodes.join(' · ')}` },
      ],
      fullText: normalizeForSearch(
        [
          chapter.codigo,
          chapter.titulo,
          profile.permitType,
          profile.controlesSihoAmbiente,
          ...profile.linkedFormatIds,
          ...profile.linkedFmtSgmCodes,
        ].join(' ')
      ),
    });

    // Chapter Materials & Equipment
    entries.push({
      id: `MAT-CAP-${chapter.codigo}`,
      category: 'materiales_pintura',
      code: `MAT-${chapter.codigo}`,
      title: `Materiales, Consumibles y Equipos — Cap. ${chapter.codigo} (${chapter.titulo})`,
      subtitle:
        profile.coatingSystem !== 'N/A'
          ? `${profile.coatingSystem} · Equipos y Consumibles`
          : 'Materiales, Herramientas y Equipos de Campo',
      summary: profile.materialesEquiposBase,
      chapterCode: chapter.codigo,
      normaRef: profile.normasAplicables,
      tags: ['materiales', 'equipos', profile.coatingSystem, chapter.codigo],
      details: [
        { label: 'Materiales y Equipos Base', value: profile.materialesEquiposBase },
        { label: 'Sistema Recubrimiento', value: profile.coatingSystem },
        { label: 'END Asociado', value: profile.ndtMetodo ?? 'No aplica / según partida' },
      ],
      fullText: normalizeForSearch(
        [
          chapter.codigo,
          chapter.titulo,
          profile.materialesEquiposBase,
          profile.coatingSystem,
          profile.ndtMetodo ?? '',
        ].join(' ')
      ),
    });

    // Chapter PIE inspection rows
    profile.pieMatrix.forEach((pie) => {
      entries.push({
        id: `PIE-${chapter.codigo}-${pie.code}`,
        category: 'pie',
        code: pie.code,
        title: `${pie.code}: ${pie.parameter}`,
        subtitle: `Cap. ${chapter.codigo} (${chapter.titulo}) · Etapa: ${pie.stage}`,
        summary: `Criterio: ${pie.acceptanceCriteria} · Frecuencia: ${pie.frequency} · Norma/Equipo: ${pie.instrumentOrStandard}`,
        chapterCode: chapter.codigo,
        normaRef: pie.instrumentOrStandard,
        tags: ['PIE', pie.code, pie.stage, profile.ndtMetodo ?? 'QC', chapter.codigo],
        details: [
          { label: 'Etapa de Control', value: pie.stage },
          { label: 'Parámetro / Ensayo', value: pie.parameter },
          { label: 'Criterio de Aceptación', value: pie.acceptanceCriteria },
          { label: 'Frecuencia', value: pie.frequency },
          { label: 'Norma / Instrumento', value: pie.instrumentOrStandard },
        ],
        fullText: normalizeForSearch(
          [
            chapter.codigo,
            chapter.titulo,
            pie.code,
            pie.stage,
            pie.parameter,
            pie.acceptanceCriteria,
            pie.frequency,
            pie.instrumentOrStandard,
            profile.ndtMetodo ?? '',
          ].join(' ')
        ),
      });
    });
  }

  // 4. All 109 Individual Partidas
  for (const item of ALL_COMPUTOS_METRICOS_ITEMS) {
    const profile = getGtecProfileForChapter(item.capituloCodigo);
    const chapter = COMPUTOS_METRICOS_CHAPTERS.find((c) => c.codigo === item.capituloCodigo);
    const details: { label: string; value: string }[] = [
      { label: 'Código Partida', value: item.codigoTablaPdf ? `${item.codigo} (Tabla PDF ${item.codigoTablaPdf})` : item.codigo },
      { label: 'Capítulo', value: `${item.capituloCodigo} — ${chapter?.titulo ?? profile.tituloCorto}` },
      { label: 'Cantidad Contractual', value: `${item.cantidad.toLocaleString('es-VE')} ${item.unidad}` },
      { label: 'Alcance Técnico', value: item.alcanceTecnico || chapter?.descripcionCapitulo || item.descripcion },
      { label: 'Normativa / Permiso', value: `${profile.normasAplicables} · Permiso ${profile.permitType}` },
    ];
    if (item.formaPagoNota || chapter?.notaCapitulo) {
      details.push({
        label: 'Medición y Forma de Pago',
        value: item.formaPagoNota || chapter?.notaCapitulo || '',
      });
    }
    entries.push({
      id: `PART-${item.codigo}`,
      category: 'actividad',
      code: item.codigo,
      title: item.descripcion,
      subtitle: `Cap. ${item.capituloCodigo} · ${item.cantidad.toLocaleString('es-VE')} ${item.unidad}${item.codigoTablaPdf ? ` · Ref. PDF ${item.codigoTablaPdf}` : ''}`,
      summary: item.alcanceTecnico || chapter?.descripcionCapitulo || item.descripcion,
      chapterCode: item.capituloCodigo,
      partidaCode: item.codigo,
      normaRef: profile.normasAplicables,
      tags: ['partida', item.codigo, item.unidad, item.capituloCodigo, profile.modality],
      details,
      fullText: normalizeForSearch(
        [
          item.codigo,
          item.codigoTablaPdf ?? '',
          item.descripcion,
          item.unidad,
          String(item.cantidad),
          item.alcanceTecnico ?? '',
          item.formaPagoNota ?? '',
          chapter?.titulo ?? '',
          chapter?.descripcionCapitulo ?? '',
          profile.normasAplicables,
        ].join(' ')
      ),
    });
  }

  cachedIndex = entries;
  return cachedIndex;
}

export function searchGtecDocument(
  rawQuery: string,
  options?: { category?: GtecSearchCategory | 'todos'; chapterCode?: string }
): GtecSearchEntry[] {
  const index = getGtecDocumentSearchIndex();
  const terms = normalizeForSearch(rawQuery.trim())
    .split(/\s+/)
    .filter((t) => t.length > 0);

  return index.filter((entry) => {
    if (options?.category && options.category !== 'todos' && entry.category !== options.category) {
      return false;
    }
    if (options?.chapterCode && options.chapterCode !== 'Todos' && entry.chapterCode !== options.chapterCode) {
      return false;
    }
    if (terms.length === 0) return true;
    return terms.every((term) => entry.fullText.includes(term));
  });
}
