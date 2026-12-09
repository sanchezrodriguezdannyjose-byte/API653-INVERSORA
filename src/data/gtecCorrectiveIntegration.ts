import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import {
  INSTITUTIONAL_META,
  Modality,
  PHASE_GROUPS,
  PhaseId,
  TANK_INFO,
  TankId,
  WorkOrder,
} from './activitiesData';
import {
  ALL_COMPUTOS_METRICOS_ITEMS,
  COMPUTOS_DOCUMENT_META,
  COMPUTOS_METRICOS_CHAPTERS,
  ComputoMetricChapter,
  ComputoMetricItem,
} from './computosMetricosData';
import {
  ART_PREDEFINED_TEMPLATES,
  OPERATIONAL_FORMATS_META,
  OperationalFormatId,
  OperationalFormatPackage,
  buildFormatSummaryLines,
  createDefaultPackage,
} from '../utils/operationalFormatsData';
import { drawOfficialLogoInPdf } from '../utils/officialLogoAsset';

export interface GtecPieCheck {
  code: string;
  stage: string;
  parameter: string;
  acceptanceCriteria: string;
  frequency: string;
  instrumentOrStandard: string;
}

export interface GtecChapterProfile {
  capituloCodigo: string;
  tituloCorto: string;
  phaseId: PhaseId;
  modality: Modality;
  linkedArchetypeCodes: string[];
  linkedFormatIds: OperationalFormatId[];
  linkedFmtSgmCodes: string[];
  normasAplicables: string;
  permitType: 'Frío' | 'Caliente' | 'Espacio Confinado';
  artTemplateId: string;
  coatingSystem: 'Sistema 9B (Externo)' | 'Sistema 14B (Interno)' | 'Sistema 9B / 14B' | 'N/A';
  ndtMetodo:
    | 'Particulas Magneticas (MT)'
    | 'Liquidos Penetrantes (PT)'
    | 'Caja de Vacio'
    | 'Radiografia (RT)'
    | null;
  controlesSihoAmbiente: string;
  criteriosQcPie: string[];
  pieMatrix: GtecPieCheck[];
  materialesEquiposBase: string;
  stepsPreview: string[];
}

export const GTEC_CHAPTER_PROFILES: Record<string, GtecChapterProfile> = {
  '6.1': {
    capituloCodigo: '6.1',
    tituloCorto: 'Movilización, Desmovilización e Instalaciones Provisionales',
    phaseId: 'FASE_I',
    modality: 'Preventivo',
    linkedArchetypeCodes: ['P01'],
    linkedFormatIds: ['IR-S-04', 'IR-S-17', 'SAP-PM'],
    linkedFmtSgmCodes: ['FMT-SGM-LOTO-1910'],
    normasAplicables: 'PDVSA IR-S-04 · IR-S-17 · COVENIN 2249 · LOPCYMAT',
    permitType: 'Frío',
    artTemplateId: 'izaje_andamios',
    coatingSystem: 'N/A',
    ndtMetodo: null,
    controlesSihoAmbiente:
      'Inspección previa de grúas/plataformas, demarcación de áreas provisionales, baños portátiles, extintores PQS 20 lb y kit antiderrames.',
    criteriosQcPie: [
      'Inventario físico de equipos mayores/menores al ingreso y salida de Planta Guatire (25% desmovilización al concluir).',
      'Certificación vigente de equipos de izaje y maquinarias en frente de obra.',
      'Aprobación de facilidades provisionales (comedor, vestuario, oficina, almacén) por Gerencia Técnica y SIHO.',
    ],
    pieMatrix: [
      {
        code: 'PIE-6.1-01',
        stage: 'Preliminar',
        parameter: 'Certificación y movilización de equipos/facilidades',
        acceptanceCriteria: '100% equipos inventariados, pólizas e izaje vigentes',
        frequency: 'Inicio / Cierre de Obra',
        instrumentOrStandard: 'PDVSA SI-S-04 / Lista de Chequeo',
      },
    ],
    materialesEquiposBase:
      'Tráiler oficina/comedor, baños portátiles, contenedores almacén, equipos de izaje certificados, delimitación y kit ambiental.',
    stepsPreview: [
      'Tramitar permisología IR-S-04 y charla de inducción SIHO-A en Planta Guatire.',
      'Movilizar e instalar facilidades provisionales (oficina, comedor, sanitarios, almacén y patio de maniobras).',
      'Verificar inventario de entrada y certificación de equipos mayores antes del inicio de actividades mecánicas.',
      'Al cierre de campaña, ejecutar desmovilización total, limpieza y entrega conforme del área.',
    ],
  },

  '6.2': {
    capituloCodigo: '6.2',
    tituloCorto: 'Desgasificación, Saneamiento, Extracción y Disposición de Lodos',
    phaseId: 'FASE_I',
    modality: 'Correctivo',
    linkedArchetypeCodes: ['P02', 'P03', 'P04', 'P05'],
    linkedFormatIds: ['IR-S-04', 'IR-S-17', 'CERT-EC', 'SAP-PM'],
    linkedFmtSgmCodes: ['FMT-SGM-SIAHO-2015', 'FMT-SGM-LOTO-1910'],
    normasAplicables: 'API 2015 / 2016 · OSHA 1910.146 · PDVSA IR-S-04 · Decreto 2635 (RACDA)',
    permitType: 'Espacio Confinado',
    artTemplateId: 'apertura_manhole',
    coatingSystem: 'N/A',
    ndtMetodo: null,
    controlesSihoAmbiente:
      'Bloqueo SAS/discos ciegos, ventilación forzada continua, iluminación 24V anti-explosiva, monitoreo atmosférico O2 19.5–23.5% / LEL=0% / H2S<1 ppm / CO<25 ppm, manejo RACDA Planilla A y B.',
    criteriosQcPie: [
      'Certificado de Entrada a Espacio Confinado vigente con vigía dedicado en boca de visita.',
      'Extracción y pesaje/aforo volumétrico (m³) de lodos hidrocarburos hacia planta de tratamiento autorizada RACDA.',
      'Fondo, paredes, techo y serpentines limpios, desengrasados y libres de residuos hidrocarburos para inspección END.',
    ],
    pieMatrix: [
      {
        code: 'PIE-6.2-01',
        stage: 'Atmósfera / Apertura',
        parameter: 'Pruebas O2, LEL, H2S y CO en espacio confinado',
        acceptanceCriteria: 'O2 19.5–23.5 %, LEL = 0 %, H2S < 1 ppm, CO < 25 ppm',
        frequency: 'Continuo / Cada turno',
        instrumentOrStandard: 'Multigas Calibrado NIST / API 2015',
      },
      {
        code: 'PIE-6.2-02',
        stage: 'Disposición Final',
        parameter: 'Trazabilidad volumen lodos y efluentes aceitosos',
        acceptanceCriteria: 'Planillas RACDA A y B firmadas por transportista y receptor',
        frequency: 'Por lote evacuado',
        instrumentOrStandard: 'Decreto 2635 / MINEC / SIHO-A',
      },
    ],
    materialesEquiposBase:
      'Camiones vacuum certificados, hidrolavadora alta presión, extractores neumáticos Ex, desengrasante biodegradable, tambores, mantas absorbentes y EPP químico/SCBA.',
    stepsPreview: [
      'Ejecutar aislamiento LOTO/SAS con discos ciegos y apertura controlada de bocas de visita (manholes).',
      'Instalar ventilación forzada, iluminación 24V Ex y verificar atmósfera segura (CERT-EC).',
      'Succionar sedimentos/lodos con camión vacuum, ejecutar lavado químico-mecánico y envasado para traslado.',
      'Emitir manifiestos RACDA Planilla A/B y certificar superficie interior limpia para inspección API 653.',
    ],
  },

  '6.3': {
    capituloCodigo: '6.3',
    tituloCorto: 'Suministros Varios (Espárragos, Empacaduras, Válvulas y Juntas)',
    phaseId: 'FASE_IV',
    modality: 'Correctivo',
    linkedArchetypeCodes: ['P15', 'P16'],
    linkedFormatIds: ['IR-S-04', 'PI-02-09-01', 'SAP-PM', 'PSSR'],
    linkedFmtSgmCodes: ['FMT-SGM-MEC-650H'],
    normasAplicables: 'ASME B16.5 · ASME B16.20 · ASTM A193 Gr. B7 · ASTM A194 Gr. 2H · API 650',
    permitType: 'Frío',
    artTemplateId: 'apertura_manhole',
    coatingSystem: 'N/A',
    ndtMetodo: null,
    controlesSihoAmbiente:
      'Verificación de trazabilidad MTR 3.1 en almacén, compatibilidad con Diésel/hidrocarburos (Viton/espirometálica grafito 304) y torque controlado en bridas.',
    criteriosQcPie: [
      'Inspección dimensional y de material en recepción: espárragos ASTM A193 B7 / tuercas A194 2H con certificado de lote.',
      'Empacaduras espirometálicas ASME B16.20 / láminas Viton 1/8" libres de fisuras y almacenadas horizontalmente.',
      'Registro de instalación y apriete en secuencia cruzada para boquillas, bocas de visita y válvulas.',
    ],
    pieMatrix: [
      {
        code: 'PIE-6.3-01',
        stage: 'Recepción QA/QC',
        parameter: 'Certificado MTR / Grado ASTM espárragos y empacaduras',
        acceptanceCriteria: '100% trazable a ASTM A193 B7 / ASME B16.20 sin corrosión',
        frequency: 'Por lote ingresado',
        instrumentOrStandard: 'EN 10204 3.1 / Calibrador Vernier',
      },
    ],
    materialesEquiposBase:
      'Espárragos ASTM A193 B7 con 2 tuercas hexagonales, empacaduras espirometálicas 24" y 12", válvulas de bola/compuerta 150#, lámina Viton y torquímetro calibrado.',
    stepsPreview: [
      'Recibir y verificar certificados MTR/calidad de espárragos, tuercas, válvulas y empacaduras en almacén.',
      'Sustituir tornillería y empacaduras de bocas de visita y boquillas inspeccionando caras de bridas (RF/FF).',
      'Aplicar torque progresivo en estrella según diámetro y clase 150#.',
      'Registrar verificación visual y hermeticidad durante prueba hidrostática y pre-arranque PSSR.',
    ],
  },

  '6.4': {
    capituloCodigo: '6.4',
    tituloCorto: 'Mantenimiento General, Cambio de Sellos y Reparación Boca de Visita',
    phaseId: 'FASE_IV',
    modality: 'Correctivo',
    linkedArchetypeCodes: ['P15', 'P16'],
    linkedFormatIds: ['IR-S-04', 'IR-S-17', 'PI-02-09-01', 'PI-02-02-01', 'SAP-PM'],
    linkedFmtSgmCodes: ['FMT-SGM-MEC-650H'],
    normasAplicables: 'API 653 Sec. 9 · API 650 Anexo H · ASME B16.5 · ASME Sec. IX',
    permitType: 'Caliente',
    artTemplateId: 'corte_soldadura',
    coatingSystem: 'N/A',
    ndtMetodo: 'Liquidos Penetrantes (PT)',
    controlesSihoAmbiente:
      'Permiso caliente con prueba LEL=0% si aplica corrección mecánica/soldadura en cuello de manhole, manta ignífuga y control de izaje de tapa de boca de visita.',
    criteriosQcPie: [
      'Limpieza total, rectificado de caras de asiento y verificación de planitud de bridas en bocas de visita.',
      'Ensayo PT / MT o prueba neumática en sellos/bocas de visita antes de puesta en servicio.',
      'Operatividad suave de bisagra pescante (davit) y sellado estanco sin fugas.',
    ],
    pieMatrix: [
      {
        code: 'PIE-6.4-01',
        stage: 'Ensamblaje Manhole',
        parameter: 'Alineación de brida, empacadura nueva y prueba hermeticidad',
        acceptanceCriteria: 'Cero fugas bajo columna hidrostática y torque verificado',
        frequency: '100% bocas de visita',
        instrumentOrStandard: 'API 653 / Torquímetro Calibrado',
      },
    ],
    materialesEquiposBase:
      'Planchas de refuerzo ASTM A36/A516, empacadura de repuesto, electrodos E7018, equipo PT, llaves de impacto/torquímetro.',
    stepsPreview: [
      'Desmontar tapa de boca de visita, inspeccionar cuello, cordones y cara de sellado.',
      'Ejecutar mantenimiento mecánico, reparación de asiento/soldadura si aplica y ensayo PT.',
      'Instalar empacadura nueva y espárragos ASTM A193 B7 con torque cruzado.',
      'Certificar hermeticidad en acta de inspección y PSSR.',
    ],
  },

  '6.5': {
    capituloCodigo: '6.5',
    tituloCorto: 'Desmontaje, Limpieza, Instalación y Prueba de Válvulas e Instrumentación',
    phaseId: 'FASE_IV',
    modality: 'Preventivo',
    linkedArchetypeCodes: ['P15', 'P16', 'RUT-INS01'],
    linkedFormatIds: ['IR-S-04', 'IR-S-17', 'PI-02-09-01', 'SAP-PM', 'PSSR'],
    linkedFmtSgmCodes: ['FMT-SGM-MEC-650H', 'FMT-SGM-INS-2350'],
    normasAplicables: 'API 598 · API 2000 · API RP 2350 · API 653 Sec. 6 · ASME B16.34',
    permitType: 'Frío',
    artTemplateId: 'izaje_andamios',
    coatingSystem: 'N/A',
    ndtMetodo: null,
    controlesSihoAmbiente:
      'Despresurización verificada, LOTO en válvulas de bloqueo, eslingas certificadas para desmontaje de válvulas PV / compuerta y retención de remanentes.',
    criteriosQcPie: [
      'Prueba de banco API 598 (cuerpo y asiento) y calibración de venteos de presión-vacío API 2000.',
      'Verificación de hermeticidad, apertura/cierre suave y ajuste de empaquetaduras.',
      'Comprobación de lazos de instrumentación de nivel/alarma alta (LAHH) API RP 2350.',
    ],
    pieMatrix: [
      {
        code: 'PIE-6.5-01',
        stage: 'Banco / Montaje',
        parameter: 'Prueba hidrostática cuerpo/asiento API 598 y venteo PV',
        acceptanceCriteria: 'Cero fuga permisible en asiento metálico/blando y calibración PV',
        frequency: '100% válvulas intervenidas',
        instrumentOrStandard: 'API 598 / API 2000 / Manómetro Calibrado',
      },
    ],
    materialesEquiposBase:
      'Banco de pruebas hidrostáticas, empacaduras, empaquetadura grafitada, solvente dieléctrico, kits de reparación de válvulas y grúa/señorita.',
    stepsPreview: [
      'Etiquetar, desmontar con bloqueo LOTO y trasladar válvulas PV / bloqueo / drenaje al banco de mantenimiento.',
      'Desarmar, limpiar internos, lapeado de asientos, cambio de sellos/empaquetaduras y prueba API 598.',
      'Reinstalar en boquillas del tanque con empacaduras nuevas y torque especificado.',
      'Validar operación de válvulas e instrumentación en protocolo PSSR.',
    ],
  },

  '6.6': {
    capituloCodigo: '6.6',
    tituloCorto: 'Suministro e Instalación de Accesorios, Boquillas y Válvulas PV',
    phaseId: 'FASE_IV',
    modality: 'Correctivo',
    linkedArchetypeCodes: ['P15', 'P16', 'RUT-INS01'],
    linkedFormatIds: ['IR-S-04', 'PI-02-09-01', 'PI-02-02-01', 'SAP-PM', 'PSSR'],
    linkedFmtSgmCodes: ['FMT-SGM-MEC-650H', 'FMT-SGM-SOL-653IX'],
    normasAplicables: 'API 650 · API 653 Sec. 9.9 · API 2000 · ASME Sec. IX · API 598',
    permitType: 'Caliente',
    artTemplateId: 'corte_soldadura',
    coatingSystem: 'N/A',
    ndtMetodo: 'Liquidos Penetrantes (PT)',
    controlesSihoAmbiente:
      'Inspección previa de bridas/accesorios en almacén, permiso caliente si requiere soldadura de refuerzo/boquilla, trabajo en altura con arnés doble eslinga en techo.',
    criteriosQcPie: [
      'Verificación de placa de características, clase 150#, tarado de presión/vacío en válvulas PV e arrestallamas.',
      'Ensayo PT/MT en soldaduras de boquillas nuevas y prueba neumática 15 psig en plancha de refuerzo (tell-tale hole).',
      'Verticalidad, proyección y orientación conforme a planos API 650.',
    ],
    pieMatrix: [
      {
        code: 'PIE-6.6-01',
        stage: 'Post-Soldadura',
        parameter: 'Prueba neumática chapa refuerzo (tell-tale) y PT/MT 100%',
        acceptanceCriteria: '15 psig sostenido sin burbujeo / Cero indicaciones lineales PT',
        frequency: '100% boquillas / refuerzos',
        instrumentOrStandard: 'API 650 Sec. 7.3.4 / ASME Sec. V',
      },
    ],
    materialesEquiposBase:
      'Válvulas PV/emergencia certificadas, arrestallamas, indicadores de nivel, tubería ASTM A106 Gr. B, bridas ASME B16.5, consumibles PT.',
    stepsPreview: [
      'Verificar recepción y certificados de calibración de válvulas PV, arrestallamas, medidores de nivel y boquillas.',
      'Ejecutar montaje mecánico o soldadura de boquilla/chapa de refuerzo según WPS aprobado.',
      'Realizar ensayo PT/MT 100% y prueba neumática 15 psig en orificio testigo.',
      'Documentar en formatos PI-02-02-01 y PSSR para cierre de obra.',
    ],
  },

  '6.7': {
    capituloCodigo: '6.7',
    tituloCorto: 'Desmontaje, Limpieza y Mantenimiento de Tubería de Drenaje y Enfriamiento',
    phaseId: 'FASE_IV',
    modality: 'Correctivo',
    linkedArchetypeCodes: ['P15', 'P17', 'RUT-SCI01'],
    linkedFormatIds: ['IR-S-04', 'PI-02-09-01', 'PI-02-02-01', 'SAP-PM'],
    linkedFmtSgmCodes: ['FMT-SGM-MEC-650H', 'FMT-SGM-SCI-NFPA'],
    normasAplicables: 'API 650 Anexo H / C · ASME B31.3 · NFPA 15 · PDVSA PI-02-02-01',
    permitType: 'Caliente',
    artTemplateId: 'corte_soldadura',
    coatingSystem: 'Sistema 9B (Externo)',
    ndtMetodo: 'Particulas Magneticas (MT)',
    controlesSihoAmbiente:
      'LOTO en línea de drenaje y sistema contra incendio, andamio certificado para anillos de enfriamiento en altura y manejo seguro de aguas aceitosas.',
    criteriosQcPie: [
      'Limpieza interna total de anillos rociadores / drenajes y verificación de aspersores libres de obstrucciones.',
      'Prueba hidrostática de línea de drenaje articulado / anillos de enfriamiento según PTS sin goteos.',
      'Alineación de soportes guía y juntas giratorias libres de trabamiento.',
    ],
    pieMatrix: [
      {
        code: 'PIE-6.7-01',
        stage: 'Prueba Hidrostática Línea',
        parameter: 'Estanqueidad línea drenaje / anillo rociador y flujo libre',
        acceptanceCriteria: 'Presión sostenida sin caída ni exudación durante prueba PTS',
        frequency: '100% circuitos intervenidos',
        instrumentOrStandard: 'API 650 Anexo H / NFPA 15 / Manómetro Calibrado',
      },
    ],
    materialesEquiposBase:
      'Tubería ASTM A53/A106 Sch 40/80, boquillas aspersoras bronce, juntas giratorias/mangueras drenaje, soportes, abrazaderas.',
    stepsPreview: [
      'Aislar circuito, desmontar tramos de tubería de drenaje y anillos de enfriamiento.',
      'Ejecutar limpieza hidráulica/mecánica y sustitución de tramos o boquillas corroídas.',
      'Montar tubería verificando pendiente/alineación y ejecutar prueba hidrostática de flujo/estanqueidad.',
      'Aplicar esquema recubrimiento 9B y liberar para PSSR.',
    ],
  },

  '6.8': {
    capituloCodigo: '6.8',
    tituloCorto: 'Preparación de Superficie y Recubrimiento de Estructura de Techo Interno',
    phaseId: 'FASE_V',
    modality: 'Preventivo',
    linkedArchetypeCodes: ['P18', 'P19', 'P21'],
    linkedFormatIds: ['IR-S-04', 'IR-S-17', 'CERT-EC', 'PDVSA-O201', 'SAP-PM'],
    linkedFmtSgmCodes: ['FMT-SGM-REC-SSPC'],
    normasAplicables: 'PDVSA O-201 · SSPC-SP10 / NACE 2 · NACE SP0188 · ISO 8502-6/9 · SSPC-PA 2',
    permitType: 'Espacio Confinado',
    artTemplateId: 'sandblasting_pintura',
    coatingSystem: 'Sistema 14B (Interno)',
    ndtMetodo: null,
    controlesSihoAmbiente:
      'Escafandra con aire respirable Grado D en sandblasting, extracción de polvo/solventes en espacio confinado, punto de rocío Delta T >= 3°C, HR <= 85%, disposición de abrasivo usado.',
    criteriosQcPie: [
      'Medición de sales solubles (Cloruros <= 10 ppm / Bresle <= 3 µg/cm²) antes de chorreado/aplicación.',
      'Grado SSPC-SP10 (Metal Casi Blanco) y perfil de anclaje Testex 2.0–3.5 mils.',
      'Sistema 14B Epoxi 100% sólidos en 2 capas (8 + 8 = 16 mils DFT según SSPC-PA 2) y detección de discontinuidades Holiday Test 100%.',
    ],
    pieMatrix: [
      {
        code: 'PIE-6.8-01',
        stage: 'Pre-Pintura / Superficie',
        parameter: 'Cloruros, Delta T (>=3°C), HR (<=85%) y Perfil Testex',
        acceptanceCriteria: 'SSPC-SP10, Perfil 2.0–3.5 mils, Cloruros <=10 ppm',
        frequency: 'Cada jornada y frente',
        instrumentOrStandard: 'PDVSA O-201 / Higrómetro / Cinta Testex / Bresle',
      },
      {
        code: 'PIE-6.8-02',
        stage: 'Post-Curado',
        parameter: 'Espesor de película seca DFT y Holiday Test',
        acceptanceCriteria: '16 mils DFT (Sistema 14B) y cero porosidades en Holiday',
        frequency: '100% estructura pintada',
        instrumentOrStandard: 'SSPC-PA 2 / PosiTector / NACE SP0188',
      },
    ],
    materialesEquiposBase:
      'Compresor industrial, tolva sandblasting con hombre-muerto, arena sílice certificada libre cloruros, Sistema 14B Epoxi 100% sólidos, airless y medidores NACE.',
    stepsPreview: [
      'Instalar ventilación forzada, andamios certificados bajo techo y verificar CERT-EC.',
      'Ejecutar limpieza abrasiva SSPC-SP10 midiendo perfil Testex, cloruros y condiciones psicrométricas.',
      'Aplicar 2 capas de Sistema 14B Epoxi 100% sólidos (8 + 8 mils) respetando ventana de repintado.',
      'Validar espesor DFT (16 mils) según SSPC-PA 2 y Holiday Test en formato PDVSA-O201.',
    ],
  },

  '6.9': {
    capituloCodigo: '6.9',
    tituloCorto: 'Desarmado de Estructura de Techo, Limpieza y Andamios',
    phaseId: 'FASE_III',
    modality: 'Correctivo',
    linkedArchetypeCodes: ['P11', 'P14'],
    linkedFormatIds: ['IR-S-04', 'IR-S-17', 'CERT-EC', 'PI-02-02-01', 'SAP-PM'],
    linkedFmtSgmCodes: ['FMT-SGM-SOL-653IX', 'FMT-SGM-SIAHO-2015'],
    normasAplicables: 'API 653 Sec. 9.11 · API 650 Sec. 5.10 · COVENIN 2116 (Andamios) · ASME IX',
    permitType: 'Espacio Confinado',
    artTemplateId: 'izaje_andamios',
    coatingSystem: 'N/A',
    ndtMetodo: 'Particulas Magneticas (MT)',
    controlesSihoAmbiente:
      'Certificación de andamios (tarjeta verde) hasta altura total de techo (14.6 m), arnés 100% doble cabo de vida, delimitación de caída de objetos e iluminación 24V.',
    criteriosQcPie: [
      'Armado de andamios certificados con barandas, rodapiés y arriostramiento según carga estructural.',
      'Mapeo e identificación de vigas, cabriadas, correas y láminas de techo desmontadas/reemplazadas.',
      'Ensayos PT/MT en uniones estructurales críticas de columna central y anillo superior.',
    ],
    pieMatrix: [
      {
        code: 'PIE-6.9-01',
        stage: 'Andamiaje / Estructura',
        parameter: 'Estabilidad andamios, aplome columnas y juntas estructurales',
        acceptanceCriteria: 'Tarjeta verde COVENIN 2116 / Cero fisuras MT en vigas',
        frequency: 'Diario y post-armado',
        instrumentOrStandard: 'COVENIN 2116 / API 653 Sec. 9.11',
      },
    ],
    materialesEquiposBase:
      'Andamios multidireccionales certificados, planchas ASTM A36, perfiles estructurales IPE/UPN, eslingas, diferenciales y equipo oxicorte/soldadura.',
    stepsPreview: [
      'Armar andamios certificados en interior del tanque cubriendo altura completa hasta el techo.',
      'Desmontar láminas y elementos estructurales dañados (vigas/cabriadas) con maniobra controlada.',
      'Limpiar e inspeccionar elementos reutilizables y preparar bordes de láminas nuevas.',
      'Registrar avance mecánico y liberación en formato SAP-PM y PI-02-02-01.',
    ],
  },

  '6.10': {
    capituloCodigo: '6.10',
    tituloCorto: 'Inspección NDT (LFET/MFL, UT, MT, Vacío), Reparación Piso/Cuerpo y Recubrimiento',
    phaseId: 'FASE_II',
    modality: 'Predictivo',
    linkedArchetypeCodes: ['P06', 'P07', 'P08', 'P09', 'P10', 'P11', 'P12', 'P13', 'RUT-M01'],
    linkedFormatIds: ['CERT-EC', 'PI-02-03-01', 'PI-02-02-01', 'API653-ASENT', 'PDVSA-O201', 'SAP-PM'],
    linkedFmtSgmCodes: ['FMT-SGM-NDT-653', 'FMT-SGM-SOL-653IX', 'FMT-SGM-API653-C1'],
    normasAplicables: 'API 653 Sec. 4, 6, 9, 12 · ASME Sec. V & IX · ASNT SNT-TC-1A · PDVSA PI-02-03-01 / PI-02-02-01',
    permitType: 'Espacio Confinado',
    artTemplateId: 'inspeccion_end',
    coatingSystem: 'Sistema 14B (Interno)',
    ndtMetodo: 'Particulas Magneticas (MT)',
    controlesSihoAmbiente:
      'Espacio confinado certificado, ventilación forzada para ensayos MT/PT/soldadura, equipo calibrado ISO 17025 y manejo de escoria de soldadura.',
    criteriosQcPie: [
      'Barrido LFET/MFL al 100% de planchas de fondo y prueba UT de confirmación (t_actual vs t_min API 653).',
      'Prueba de Partículas Magnéticas (MT) 100% en junta piso-pared (106 m aprox.) y Caja de Vacío (-3.5 a -8 psi) en 100% juntas de piso.',
      'Recubrimiento Sistema 14B (16 mils DFT + Holiday Test 100%) en fondo interior y 1er anillo (0.5 m mínimo).',
    ],
    pieMatrix: [
      {
        code: 'PIE-6.10-01',
        stage: 'Evaluación Fondo/Cuerpo',
        parameter: 'Barrido LFET/MFL + Ultrasonido UT (anillos, piso, techo)',
        acceptanceCriteria: 'Mapa de espesores vs t_min API 653 Sec. 4.3/4.4',
        frequency: '100% superficie escaneable',
        instrumentOrStandard: 'PDVSA PI-02-03-01 / API 653 / ASNT Nivel II',
      },
      {
        code: 'PIE-6.10-02',
        stage: 'Integridad Soldaduras',
        parameter: 'MT junta piso-pared (100%) y Caja de Vacío (-3.5 a -8 psi)',
        acceptanceCriteria: 'Cero fisuras ni burbujeo jabonoso (5 s mín. por tramo)',
        frequency: '100% cordones piso/parches',
        instrumentOrStandard: 'PDVSA PI-02-02-01 / API 650 Sec. 7.3.3',
      },
    ],
    materialesEquiposBase:
      'Escáner MFL/LFET, medidor UT 38DL, yugo electromagnético MT, caja de vacío con bomba, planchas ASTM A36/A516, electrodos E7018/E6010, Sistema 14B.',
    stepsPreview: [
      'Ejecutar chorreado SSPC-SP6/SP10 previo para barrido LFET/MFL 100% en piso y grilla UT en anillos y techo.',
      'Emitir mapa de indicaciones y ejecutar reparaciones con parches/planchas nuevas bajo WPS ASME IX.',
      'Inspeccionar 100% de juntas con Caja de Vacío (-3.5 a -8 psi) y junta piso-pared con MT 100%.',
      'Aplicar Sistema 14B (16 mils DFT) en fondo y comprobar con Holiday Test en formato PDVSA-O201.',
    ],
  },

  '6.11': {
    capituloCodigo: '6.11',
    tituloCorto: 'Reparación, Sustitución Parcial y Recubrimiento de Techo',
    phaseId: 'FASE_III',
    modality: 'Correctivo',
    linkedArchetypeCodes: ['P14', 'P18', 'P19'],
    linkedFormatIds: ['IR-S-04', 'IR-S-17', 'PI-02-02-01', 'PDVSA-O201', 'SAP-PM'],
    linkedFmtSgmCodes: ['FMT-SGM-SOL-653IX', 'FMT-SGM-REC-SSPC'],
    normasAplicables: 'API 653 Sec. 9.11 · API 650 Sec. 5.10 · ASME IX · PDVSA O-201',
    permitType: 'Caliente',
    artTemplateId: 'corte_soldadura',
    coatingSystem: 'Sistema 9B / 14B',
    ndtMetodo: 'Caja de Vacio',
    controlesSihoAmbiente:
      'Línea de vida horizontal certificada sobre techo, doble eslinga, permiso caliente LEL=0% y manta ignífuga bajo cordones de solape.',
    criteriosQcPie: [
      'Planchas nuevas ASTM A36 con solape mínimo 1" (25 mm) soldadas por filete continuo lado superior.',
      'Prueba de Caja de Vacío (-3.5 a -8 psi) en 100% de cordones nuevos y parches de techo.',
      'Preparación SSPC-SP10, Sistema 14B (16 mils) lado interno y Sistema 9B (10 mils RAL 7001/blanco) lado externo.',
    ],
    pieMatrix: [
      {
        code: 'PIE-6.11-01',
        stage: 'Estanqueidad Techo',
        parameter: 'Caja de vacío en cordones de láminas nuevas y parches',
        acceptanceCriteria: 'Cero fugas/burbujas a -3.5/-8 psi durante 5 s mínimo',
        frequency: '100% juntas reparadas',
        instrumentOrStandard: 'API 653 / Caja de Vacío Calibrada',
      },
    ],
    materialesEquiposBase:
      'Láminas ASTM A36 e=3/16" o 1/4", electrodos E6010/E7018, caja de vacío, arena sílice, Sistemas 9B y 14B.',
    stepsPreview: [
      'Demarcar láminas de techo bajo espesor mínimo (<2.3 mm API 653) y desmontar con grúa.',
      'Presentar láminas nuevas con solape mínimo 25 mm y soldar con secuencia alternada para evitar pandeo.',
      'Inspeccionar cordones con Caja de Vacío / PT y certificar cero discontinuidades.',
      'Ejecutar limpieza abrasiva SSPC-SP10 y recubrimiento Sistema 14B (interno) / Sistema 9B (externo).',
    ],
  },

  '6.12': {
    capituloCodigo: '6.12',
    tituloCorto: 'Preparación de Superficie y Pintura Externa de Tanque (Sistema 9B)',
    phaseId: 'FASE_V',
    modality: 'Preventivo',
    linkedArchetypeCodes: ['P18', 'P19', 'P20', 'P21'],
    linkedFormatIds: ['IR-S-04', 'IR-S-17', 'PDVSA-O201', 'SAP-PM'],
    linkedFmtSgmCodes: ['FMT-SGM-REC-SSPC'],
    normasAplicables: 'PDVSA O-201 · SSPC-SP10 · SSPC-PA 2 · ISO 8502-6 · ASTM D4541',
    permitType: 'Frío',
    artTemplateId: 'sandblasting_pintura',
    coatingSystem: 'Sistema 9B (Externo)',
    ndtMetodo: null,
    controlesSihoAmbiente:
      'Mallas de contención perimetral contra polvo abrasivo, escafandra aire Grado D, trabajo en altura con andamio colgante/multidireccional certificado.',
    criteriosQcPie: [
      'Limpieza abrasiva SSPC-SP10 en cuerpo externo, techo externo, escalera, barandas y tuberías; cloruros <= 10 ppm.',
      'Sistema 9B: Fondo Epóxico (4+4 mils) + Poliuretano (2 mils) = 10 mils DFT total (Cuerpo/Techo Gris RAL 7001; Barandas Amarillo RAL 1003).',
      'Rotulación normativa PDVSA (código TK 23-01, producto DIÉSEL, rombo NFPA 704 y capacidad).',
    ],
    pieMatrix: [
      {
        code: 'PIE-6.12-01',
        stage: 'Pintura Externa 9B',
        parameter: 'SSPC-SP10, Perfil 2.0–3.5 mils y DFT Total 10 mils',
        acceptanceCriteria: 'Cumple SSPC-PA 2 (10 mils ± tolerancia), adherencia >= 500 psi',
        frequency: 'Cada anillo / techo / baranda',
        instrumentOrStandard: 'PDVSA O-201 / PosiTector / ASTM D4541',
      },
    ],
    materialesEquiposBase:
      'Abrasivo arena sílice, Fondo Epóxico alto espesor, Acabado Poliuretano RAL 7001 / RAL 1003 / Rojo RAL 3001, plantillas de rotulación y equipos airless.',
    stepsPreview: [
      'Lavar a presión para remoción de sales/grasas y ejecutar chorreado SSPC-SP10.',
      'Medir perfil Testex, cloruros, humedad relativa (<=85%) y Delta T (>=3°C).',
      'Aplicar 2 capas de epóxico (4+4 mils) y acabado poliuretano (2 mils) hasta 10 mils DFT.',
      'Ejecutar rotulación oficial y registrar mediciones finales en PDVSA-O201.',
    ],
  },

  '6.13': {
    capituloCodigo: '6.13',
    tituloCorto: 'Reparación / Fabricación de Escalera Helicoidal, Pasarelas y Barandas',
    phaseId: 'FASE_IV',
    modality: 'Correctivo',
    linkedArchetypeCodes: ['P16'],
    linkedFormatIds: ['IR-S-04', 'IR-S-17', 'PI-02-02-01', 'PDVSA-O201', 'SAP-PM'],
    linkedFmtSgmCodes: ['FMT-SGM-MEC-650H', 'FMT-SGM-REC-SSPC'],
    normasAplicables: 'OSHA 1910.23 / 1910.25 · API 650 Sec. 5.8.10 · AWS D1.1 · PDVSA O-201',
    permitType: 'Caliente',
    artTemplateId: 'corte_soldadura',
    coatingSystem: 'Sistema 9B (Externo)',
    ndtMetodo: 'Liquidos Penetrantes (PT)',
    controlesSihoAmbiente:
      'Andamiaje de respaldo al desmontar peldaños/pasamanos, delimitación inferior por caída de chispas, arnés doble cabo de vida 100%.',
    criteriosQcPie: [
      'Verificación geométrica OSHA/API 650: altura baranda 1070 mm, rodapié 100 mm, peldaños antideslizantes grating nivelados.',
      'Inspección visual y PT al 100% en ménsulas soldadas a la envolvente del tanque.',
      'Pintura Sistema 9B con acabado Amarillo Seguridad RAL 1003 en pasamanos y barandas.',
    ],
    pieMatrix: [
      {
        code: 'PIE-6.13-01',
        stage: 'Fabricación / Montaje',
        parameter: 'Dimensiones OSHA, soldaduras ménsulas PT y pintura RAL 1003',
        acceptanceCriteria: 'Cero fisuras PT en ménsulas y cumplimiento altura 1070 mm',
        frequency: '100% tramos y barandas',
        instrumentOrStandard: 'API 650 Sec. 5.8.10 / AWS D1.1 / O-201',
      },
    ],
    materialesEquiposBase:
      'Rejilla metálica antideslizante (grating), tubería/pletina ASTM A36 para pasamanos y rodapié, pernos galvanizados, E7018, Sistema 9B RAL 1003.',
    stepsPreview: [
      'Inspeccionar escalera helicoidal, peldaños y pasarelas superiores identificando zonas con pérdida de espesor.',
      'Desmontar y reemplazar peldaños grating, barandas y ménsulas de sujeción bajo WPS AWS D1.1.',
      'Ejecutar ensayo PT en uniones estructurales soldadas a la envolvente.',
      'Aplicar Sistema 9B (Amarillo RAL 1003 en barandas) y validar acceso seguro.',
    ],
  },

  '6.14': {
    capituloCodigo: '6.14',
    tituloCorto: 'Suministro e Instalación de Láminas / Membrana de Piso y Parches',
    phaseId: 'FASE_III',
    modality: 'Correctivo',
    linkedArchetypeCodes: ['P11', 'P12', 'P13'],
    linkedFormatIds: ['IR-S-04', 'IR-S-17', 'CERT-EC', 'PI-02-02-01', 'SAP-PM'],
    linkedFmtSgmCodes: ['FMT-SGM-SOL-653IX', 'FMT-SGM-NDT-653'],
    normasAplicables: 'API 653 Sec. 9.10 · API 650 Sec. 5.4 / 7.3.3 · ASME Sec. IX',
    permitType: 'Espacio Confinado',
    artTemplateId: 'corte_soldadura',
    coatingSystem: 'Sistema 14B (Interno)',
    ndtMetodo: 'Caja de Vacio',
    controlesSihoAmbiente:
      'Monitoreo continuo O2/LEL/H2S/CO, extracción de humos de soldadura en fondo interior, certificación de soldadores ASME IX y manta ignífuga.',
    criteriosQcPie: [
      'Certificado MTR 3.1 ASTM A36 / A516 Gr. 70 en planchas nuevas y distancia mínima entre parches/juntas según API 653 Sec. 9.10.',
      'Soldadura en 2 pases mínimo en filetes de solape; inspección visual + Caja de Vacío 100% (-3.5 a -8 psi).',
      'Prueba de MT 100% en junta anular / piso-envolvente tras reparación térmica.',
    ],
    pieMatrix: [
      {
        code: 'PIE-6.14-01',
        stage: 'Pre-Soldadura',
        parameter: 'Trazabilidad MTR 3.1, radios de parches (>=150 mm) y solapes',
        acceptanceCriteria: 'Cumple distancias y geometría API 653 Sec. 9.10',
        frequency: '100% parches y planchas',
        instrumentOrStandard: 'API 653 Sec. 9.10 / EN 10204 3.1',
      },
      {
        code: 'PIE-6.14-02',
        stage: 'Post-Soldadura',
        parameter: 'Caja de Vacío (-3.5 a -8 psi) y MT en junta piso-pared',
        acceptanceCriteria: 'Cero burbujas en vacío y cero fisuras superficiales MT',
        frequency: '100% longitud soldada',
        instrumentOrStandard: 'PDVSA PI-02-02-01 / ASME Sec. V',
      },
    ],
    materialesEquiposBase:
      'Planchas ASTM A36 (e=1/4" a 5/16") con MTR 3.1, electrodos E6010/E7018 en termos portátiles 120–150°C, caja de vacío y yugo MT.',
    stepsPreview: [
      'Verificar MTR 3.1 y trazar parches con esquinas redondeadas (R >= 50 mm) o planchas nuevas de fondo.',
      'Ejecutar biselado/preparación, punteado y soldadura de filete en dos pasadas bajo WPS calificado.',
      'Realizar inspección visual, Caja de Vacío 100% y MT en zonas adyacentes a junta piso-pared.',
      'Registrar calificación de soldador y juntas aceptadas en PI-02-02-01.',
    ],
  },

  '6.15': {
    capituloCodigo: '6.15',
    tituloCorto: 'Asentamiento Diferencial, Topografía, Verticalidad y Protección Catódica',
    phaseId: 'FASE_II',
    modality: 'Predictivo',
    linkedArchetypeCodes: ['P06', 'P09', 'CBM-PC'],
    linkedFormatIds: ['IR-S-04', 'PI-02-09-01', 'API653-ASENT', 'SAP-PM'],
    linkedFmtSgmCodes: ['FMT-SGM-NDT-653', 'FMT-SGM-CP-0169'],
    normasAplicables: 'API 653 Anexo B & Sec. 10.5 · API RP 651 · NACE SP0169 · IEEE 80',
    permitType: 'Frío',
    artTemplateId: 'inspeccion_end',
    coatingSystem: 'N/A',
    ndtMetodo: null,
    controlesSihoAmbiente:
      'Verificación de puesta a tierra antes de medir potenciales catódicos, calibración vigente ISO 17025 en estación total y telurómetro.',
    criteriosQcPie: [
      'Levantamiento de asentamiento perimetral (min. 16 estaciones) y verticalidad <= H/100 (máx. 127 mm) según API 653 Anexo B.',
      'Curva coseno de asentamiento fuera de plano vs S_max admisible.',
      'Potenciales de protección catódica ON/OFF <= -850 mV vs Cu/CuSO4 (API RP 651) y resistencia puesta a tierra <= 5 Ohm.',
    ],
    pieMatrix: [
      {
        code: 'PIE-6.15-01',
        stage: 'Topografía API 653',
        parameter: 'Asentamiento perimetral, interno y verticalidad de envolvente',
        acceptanceCriteria: 'Asentamiento <= S_max Anexo B y plomada <= H/100',
        frequency: 'Pre / Post-Prueba Hidrostática',
        instrumentOrStandard: 'API 653 Anexo B / Estación Total Calibrada',
      },
      {
        code: 'PIE-6.15-02',
        stage: 'Protección Catódica',
        parameter: 'Potencial estructura-suelo y continuidad eléctrica',
        acceptanceCriteria: 'Potencial <= -850 mV CSE / Puesta a tierra <= 5 Ohm',
        frequency: 'Por punto de prueba / ánodo',
        instrumentOrStandard: 'API RP 651 / Electrodo Cu/CuSO4',
      },
    ],
    materialesEquiposBase:
      'Estación total calibrada, prisma, nivel óptico, ánodos de sacrificio/rectificador, soldadura exotérmica, cable #6 AWG, electrodo Cu/CuSO4.',
    stepsPreview: [
      'Realizar levantamiento topográfico perimetral e interno (pre-prueba y post-prueba hidrostática).',
      'Procesar cálculos de pandeo/asentamiento fuera de plano en formato API653-ASENT.',
      'Inspeccionar/reponer sistema de protección catódica y medir potenciales ON/OFF en cajas de medición.',
      'Validar resistencia de puesta a tierra y registrar dictamen estructural.',
    ],
  },

  '6.16': {
    capituloCodigo: '6.16',
    tituloCorto: 'Prueba Hidrostática, Drenaje de Agua y Puesta en Servicio (API 653 Sec. 12/13)',
    phaseId: 'FASE_VI',
    modality: 'Preventivo',
    linkedArchetypeCodes: ['P22', 'P23', 'P24', 'RUT-INS01'],
    linkedFormatIds: ['IR-S-04', 'PI-02-09-01', 'API653-ASENT', 'SAP-PM', 'PSSR'],
    linkedFmtSgmCodes: ['FMT-SGM-ENT-653', 'FMT-SGM-INS-2350'],
    normasAplicables: 'API 653 Sec. 12.3 & Sec. 13 · API 650 Sec. 7.3.6 · PDVSA SI-S-20 (PSSR)',
    permitType: 'Frío',
    artTemplateId: 'inspeccion_end',
    coatingSystem: 'N/A',
    ndtMetodo: null,
    controlesSihoAmbiente:
      'Control de tasa de llenado (<= 0.3–0.5 m/h según estabilidad), evacuación controlada del agua de prueba tras análisis físico-químico y retiro formal de discos ciegos SAS.',
    criteriosQcPie: [
      'Llenado escalonado 25% / 50% / 75% / 100% con monitoreo topográfico de asentamiento por etapa y retención 24 horas a nivel máximo.',
      'Inspección visual de 100% soldaduras de cuerpo, boquillas y junta piso-pared sin exudación ni fugas.',
      'Acta PSSR completada al 100% con retiro de discos ciegos SAS, calibración de instrumentos y entrega a Operaciones.',
    ],
    pieMatrix: [
      {
        code: 'PIE-6.16-01',
        stage: 'Hidrostática Escalonada',
        parameter: 'Llenado 25-50-75-100%, asentamiento y retención 24 h',
        acceptanceCriteria: 'Cero fugas y asentamiento estable dentro de Anexo B',
        frequency: 'Cada escalón + 24 h final',
        instrumentOrStandard: 'API 653 Sec. 12.3 / Topografía / Manómetro',
      },
      {
        code: 'PIE-6.16-02',
        stage: 'Cierre PSSR',
        parameter: 'Retiro SAS, puesta a tierra, dossier QA/QC y firma triple',
        acceptanceCriteria: '6/6 puntos PSSR OK y firmas Operaciones/SIAHO/Mant.',
        frequency: 'Entrega final de activo',
        instrumentOrStandard: 'PDVSA SI-S-20 / API 653 Sec. 13',
      },
    ],
    materialesEquiposBase:
      'Motobombas de llenado/vaciado, mangueras contra incendio/transferencia, manómetros calibrados, estación total, empacaduras finales de cierre.',
    stepsPreview: [
      'Cerrar bocas de visita verificando limpieza final, torque y disposición de venteos abiertos durante llenado.',
      'Ejecutar llenado hidrostático por etapas (25/50/75/100%) midiendo verticalidad y asentamiento en cada pausa.',
      'Mantener nivel máximo 24 h e inspeccionar soldaduras/boquillas; drenar agua conforme a norma ambiental.',
      'Completar retiro de discos ciegos SAS, inspección interior final si aplica y firmar Acta PSSR.',
    ],
  },

  '6.17': {
    capituloCodigo: '6.17',
    tituloCorto: 'Sistema Contra Incendio (SCI · Rev. 4: Cámaras de Espuma y Anillos)',
    phaseId: 'FASE_IV',
    modality: 'Correctivo',
    linkedArchetypeCodes: ['P17', 'RUT-SCI01'],
    linkedFormatIds: ['IR-S-04', 'IR-S-17', 'PI-02-09-01', 'PI-02-02-01', 'PDVSA-O201', 'SAP-PM', 'PSSR'],
    linkedFmtSgmCodes: ['FMT-SGM-SCI-NFPA'],
    normasAplicables: 'NFPA 11 · NFPA 15 · NFPA 25 · ASME B31.3 · PDVSA O-201 (Rojo RAL 3001)',
    permitType: 'Caliente',
    artTemplateId: 'corte_soldadura',
    coatingSystem: 'Sistema 9B (Externo)',
    ndtMetodo: 'Liquidos Penetrantes (PT)',
    controlesSihoAmbiente:
      'Coordinación con Bomberos de Planta Guatire antes de intervenir red contra incendio, trabajo en altura sobre andamio certificado y aislamiento temporal de ramal.',
    criteriosQcPie: [
      'Prueba hidrostática de tuberías de solución espumante y anillos de enfriamiento a 1.5x presión de trabajo (mín. 150–200 psi por 2 h).',
      'Verificación de sellos frangibles de vidrio en cámaras de espuma NFPA 11 y patrón de descarga de boquillas.',
      'Pintura Sistema 9B acabado Rojo Seguridad RAL 3001 en toda la red contra incendio.',
    ],
    pieMatrix: [
      {
        code: 'PIE-6.17-01',
        stage: 'Integridad SCI',
        parameter: 'Prueba hidrostática red espuma/enfriamiento y sellos vidrio',
        acceptanceCriteria: '150–200 psi por 2 h sin caída ni fugas; descarga uniforme',
        frequency: '100% circuitos SCI',
        instrumentOrStandard: 'NFPA 11 / NFPA 15 / NFPA 25 / ASME B31.3',
      },
    ],
    materialesEquiposBase:
      'Cámaras de espuma tipo II NFPA 11, placas orificio, tubería ASTM A53/A106 Sch 40, boquillas aspersoras, válvulas OS&Y, pintura Sistema 9B Rojo RAL 3001.',
    stepsPreview: [
      'Aislar ramal SCI en coordinación con custodia de planta y desmontar tramos/cámaras de espuma corroídas.',
      'Fabricar, soldar y montar nueva tubería de espuma y anillos rociadores con soportes galvanizados.',
      'Ejecutar ensayo PT en soldaduras y prueba hidrostática NFPA 11/15 con verificación de flujo.',
      'Aplicar Sistema 9B Rojo RAL 3001 y validar operatividad en PSSR.',
    ],
  },

  '6.18': {
    capituloCodigo: '6.18',
    tituloCorto: 'Obras Eléctricas (Puesta a Tierra, Iluminación, Canalización y Pararrayos)',
    phaseId: 'FASE_IV',
    modality: 'Preventivo',
    linkedArchetypeCodes: ['P17', 'CBM-PC'],
    linkedFormatIds: ['IR-S-04', 'IR-S-17', 'PI-02-09-01', 'SAP-PM', 'PSSR'],
    linkedFmtSgmCodes: ['FMT-SGM-CP-0169', 'FMT-SGM-SCI-NFPA'],
    normasAplicables: 'NFPA 70 (NEC Art. 500/501) · NFPA 780 · API RP 2003 · IEEE 80 · CODELECTRA',
    permitType: 'Caliente',
    artTemplateId: 'corte_soldadura',
    coatingSystem: 'N/A',
    ndtMetodo: null,
    controlesSihoAmbiente:
      'Bloqueo eléctrico LOTO cero energía, equipos clasificados Clase I Div. 1/2 a prueba de explosión, verificación LEL=0% para soldadura exotérmica en malla de tierra.',
    criteriosQcPie: [
      'Medición de resistencia de puesta a tierra con telurómetro calibrado: <= 5 Ohm en malla perimetral del tanque.',
      'Continuidad eléctrica entre cuerpo, techo/escalera y barras de tierra mediante cables flexibles/soldadura exotérmica.',
      'Pruebas de aislamiento Megger (>= 100 MOhm) en circuitos de iluminación perimetral y cajas Ex.',
    ],
    pieMatrix: [
      {
        code: 'PIE-6.18-01',
        stage: 'Seguridad Eléctrica',
        parameter: 'Resistencia de puesta a tierra y continuidad pararrayos',
        acceptanceCriteria: 'Resistencia <= 5 Ohm y continuidad < 1 Ohm en uniones',
        frequency: '100% electrodos / puntos',
        instrumentOrStandard: 'API RP 2003 / NFPA 780 / Telurómetro Calibrado',
      },
    ],
    materialesEquiposBase:
      'Varillas Copperweld 5/8"x2.4m, cable cobre desnudo #2/0 AWG, moldes y cargas exotérmicas, tubería conduit RGS, luminarias LED Ex, telurómetro y Megger.',
    stepsPreview: [
      'Verificar desconexión eléctrica (LOTO) y evaluar estado de malla de puesta a tierra y canalizaciones.',
      'Hincar electrodos Copperweld, instalar conductor #2/0 AWG y ejecutar uniones exotérmicas.',
      'Instalar/reponer luminarias y cajas a prueba de explosión (Clase I Div. 1/2) y sello cortafuego.',
      'Medir resistencia de tierra (<= 5 Ohm) y resistencia de aislamiento para liberación PSSR.',
    ],
  },

  '6.19': {
    capituloCodigo: '6.19',
    tituloCorto: 'Obras Civiles (Anillo de Concreto, Dique de Contención y Drenajes)',
    phaseId: 'FASE_V',
    modality: 'Correctivo',
    linkedArchetypeCodes: ['P06', 'P21', 'P22'],
    linkedFormatIds: ['IR-S-04', 'PI-02-09-01', 'API653-ASENT', 'SAP-PM', 'PSSR'],
    linkedFmtSgmCodes: ['FMT-SGM-ENT-653', 'FMT-SGM-NDT-653'],
    normasAplicables: 'API 650 Anexo B · ACI 318 · COVENIN 1753 · NFPA 30 Sec. 22.11 (Diques)',
    permitType: 'Frío',
    artTemplateId: 'izaje_andamios',
    coatingSystem: 'N/A',
    ndtMetodo: null,
    controlesSihoAmbiente:
      'Control de ruido/polvo en escarificación de concreto, disposición de escombros en botadero autorizado y sellado bituminoso/elastomerico de junta tanque-anillo.',
    criteriosQcPie: [
      'Resistencia a la compresión de cilindros de concreto estructural f\'c >= 250–280 kgf/cm² a 28 días.',
      'Sello impermeable elastomérico/poliuretano en interfaz anillo de concreto-chapa anular para evitar infiltración de agua bajo el fondo.',
      'Integridad de muros de dique de contención, losas de drenaje y trampas de grasa conforme a NFPA 30.',
    ],
    pieMatrix: [
      {
        code: 'PIE-6.19-01',
        stage: 'Obra Civil / Sello',
        parameter: 'Resistencia concreto f\'c y sello perimetral anillo-fondo',
        acceptanceCriteria: 'f\'c >= 250 kgf/cm² y cordón sellador continuo sin grietas',
        frequency: 'Por vaciado / 100% perímetro',
        instrumentOrStandard: 'ACI 318 / API 653 / NFPA 30',
      },
    ],
    materialesEquiposBase:
      'Concreto premezclado f\'c 250–280 kgf/cm², mortero epóxico grouting sin retracción, acero de refuerzo, sellador poliuretano resistente a hidrocarburos.',
    stepsPreview: [
      'Escarificar zonas fisuradas del anillo de concreto, dique y tanquillas de drenaje.',
      'Restituir armadura de refuerzo, encofrar y vaciar concreto/mortero estructural sin retracción.',
      'Instalar cordón de respaldo y sello elastomérico perimetral entre chapa anular y anillo.',
      'Verificar nivelación, pendiente de drenaje pluvial y liberar dique para PSSR.',
    ],
  },

  '6.20': {
    capituloCodigo: '6.20',
    tituloCorto: 'Calibración Volumétrica y Tablas de Capacidad (MPPEYP / API 2550)',
    phaseId: 'FASE_VI',
    modality: 'Preventivo',
    linkedArchetypeCodes: ['P23', 'P24', 'RUT-INS01'],
    linkedFormatIds: ['IR-S-04', 'PI-02-09-01', 'API653-ASENT', 'SAP-PM', 'PSSR'],
    linkedFmtSgmCodes: ['FMT-SGM-ENT-653', 'FMT-SGM-INS-2350'],
    normasAplicables: 'API MPMS Cap. 2.2A / API 2550 · ISO 7507-1 · Normativa MPPEYP / SENCAMER',
    permitType: 'Frío',
    artTemplateId: 'inspeccion_end',
    coatingSystem: 'N/A',
    ndtMetodo: null,
    controlesSihoAmbiente:
      'Trabajo seguro en techo/perímetro para mediciones de strapping/electro-ópticas con estación total calibrada ISO 17025 y cero producto explosivo durante aforo.',
    criteriosQcPie: [
      'Medición certificada de diámetros por anillo (OTM/ORL), espesores de chapa, inclinación y volumen muerto de fondo (deadwood).',
      'Generación de Tabla de Calibración Volumétrica milimétrica (Litros/Barriles/m³) aprobada por SENCAMER / MPPEYP.',
      'Verificación de referencia de escotilla de aforo (datum plate) y altura de referencia.',
    ],
    pieMatrix: [
      {
        code: 'PIE-6.20-01',
        stage: 'Metrología / Aforo',
        parameter: 'Calibración OTM/ORL y emisión de Tablas de Capacidad',
        acceptanceCriteria: 'Incertidumbre <= ±0.1% y aval certificado MPPEYP/SENCAMER',
        frequency: 'Post-reparación / Post-hidrostática',
        instrumentOrStandard: 'API MPMS 2.2A / ISO 7507-1 / SENCAMER',
      },
    ],
    materialesEquiposBase:
      'Estación total láser calibrada, cinta de medición certificada NIST/SENCAMER, plomada de aforo, dinamómetro y software de cálculo API MPMS.',
    stepsPreview: [
      'Realizar mediciones de campo (circunferencia/estación total en cada anillo, fondo y datum plate) post-hidrostática.',
      'Descontar volúmenes internos (deadwood: columnas, serpentines, tuberías internas, boca de visita).',
      'Procesar cálculos y emitir Tablas de Capacidad Oficiales por milímetro y centímetro.',
      'Tramitar certificación ante MPPEYP/SENCAMER y anexar al Dossier Final de Entrega PSSR.',
    ],
  },
};

export const ALL_GTEC_CHAPTER_CODES = COMPUTOS_METRICOS_CHAPTERS.map((c) => c.codigo);

export function getGtecProfileForChapter(chapterCode: string): GtecChapterProfile {
  return (
    GTEC_CHAPTER_PROFILES[chapterCode] ??
    GTEC_CHAPTER_PROFILES['6.10']
  );
}

export function getGtecProfileForPartida(partidaCode: string): {
  chapter: ComputoMetricChapter | undefined;
  item: ComputoMetricItem | undefined;
  profile: GtecChapterProfile;
} {
  const item = ALL_COMPUTOS_METRICOS_ITEMS.find(
    (it) => it.codigo === partidaCode || it.codigoTablaPdf === partidaCode
  );
  const chapCode =
    item?.capituloCodigo ??
    (partidaCode.match(/^6\.\d+/)?.[0] || '6.10');
  const chapter = COMPUTOS_METRICOS_CHAPTERS.find((c) => c.codigo === chapCode);
  return {
    chapter,
    item,
    profile: getGtecProfileForChapter(chapCode),
  };
}

export function getGtecChaptersForArchetype(archetypeCode: string): {
  chapter: ComputoMetricChapter;
  profile: GtecChapterProfile;
}[] {
  const results: { chapter: ComputoMetricChapter; profile: GtecChapterProfile }[] = [];
  for (const chapter of COMPUTOS_METRICOS_CHAPTERS) {
    const profile = GTEC_CHAPTER_PROFILES[chapter.codigo];
    if (profile && profile.linkedArchetypeCodes.includes(archetypeCode)) {
      results.push({ chapter, profile });
    }
  }
  return results;
}

export function getGtecChaptersForFmtSgm(formatoNormativo: string): {
  chapter: ComputoMetricChapter;
  profile: GtecChapterProfile;
}[] {
  const results: { chapter: ComputoMetricChapter; profile: GtecChapterProfile }[] = [];
  for (const chapter of COMPUTOS_METRICOS_CHAPTERS) {
    const profile = GTEC_CHAPTER_PROFILES[chapter.codigo];
    if (profile && profile.linkedFmtSgmCodes.includes(formatoNormativo)) {
      results.push({ chapter, profile });
    }
  }
  return results;
}

/**
 * Generates an accurate PDVSA Valuación / Testigo technical summary across ALL 20 chapters (6.1 - 6.20)
 * of GTEC-IM-ET-2023-009 Rev. 4.
 */
export function suggestTechnicalSummaryForGtecPartida(
  codigo: string,
  descripcion: string,
  lugar?: string
): string {
  const area = lugar?.trim() || 'el Tanque T 23-01 (Planta de Distribución Guatire)';
  const { chapter, item, profile } = getGtecProfileForPartida(codigo);
  const cleanDesc = (item?.descripcion || descripcion || 'actividad contratada')
    .replace(/\.$/, '')
    .trim();
  const unitNote = item ? ` (${item.cantidad.toLocaleString('es-VE')} ${item.unidad})` : '';
  const alcanceNote = item?.alcanceTecnico ? ` ${item.alcanceTecnico}` : '';

  switch (profile.capituloCodigo) {
    case '6.1':
      return `Ejecución de la partida ${codigo} (${cleanDesc}${unitNote}) en ${area}, cumpliendo movilización/instalación de facilidades provisionales, permisos IR-S-04 y verificación SIHO-A según GTEC-IM-ET-2023-009 Rev. 4.`;
    case '6.2':
      return `Saneamiento y desgasificación bajo Certificado de Espacio Confinado en ${area}, correspondiente a la partida ${codigo}: ${cleanDesc}${unitNote}. Monitoreo atmosférico O2/LEL/H2S/CO conforme a API 2015 y disposición controlada de lodos con trazabilidad RACDA Planilla A/B.`;
    case '6.3':
      return `Suministro e instalación conforme a especificaciones de la partida ${codigo} (${cleanDesc}${unitNote}) en ${area}, validando trazabilidad ASTM A193 B7 / ASME B16.20 y torque controlado en bridas.`;
    case '6.4':
    case '6.5':
    case '6.6':
      return `Intervención mecánica y prueba de accesorios en ${area} para la partida ${codigo}: ${cleanDesc}${unitNote}. Verificación de hermeticidad, pruebas de banco API 598 / API 2000 y control dimensional bajo normas API 653 / ASME.${alcanceNote}`;
    case '6.7':
      return `Mantenimiento y limpieza de circuito de drenaje / enfriamiento en ${area} bajo la partida ${codigo}: ${cleanDesc}${unitNote}, garantizando alineación de soportes, destape de boquillas y prueba hidrostática libre de fugas.`;
    case '6.8':
    case '6.12':
      return `Preparación de superficie abrasiva SSPC-SP10 (Metal Casi Blanco) y aplicación de recubrimiento ${profile.coatingSystem} en ${area} para la partida ${codigo}: ${cleanDesc}${unitNote}. Control de Delta T >= 3°C, HR <= 85%, cloruros <= 10 ppm, perfil Testex (2.0–3.5 mils), espesor DFT SSPC-PA 2 y Holiday Test según PDVSA O-201.`;
    case '6.9':
      return `Armado de andamios certificados (COVENIN 2116) y trabajos mecánicos en estructura de techo en ${area} correspondientes a la partida ${codigo}: ${cleanDesc}${unitNote}, bajo permiso de trabajo vigente y aseguramiento de uniones API 653 Sec. 9.11.`;
    case '6.10':
      return `Inspección no destructiva (LFET/MFL, UT, MT, Caja de Vacío) y saneamiento estructural de piso/cuerpo en ${area} bajo la partida ${codigo}: ${cleanDesc}${unitNote}, ejecutada conforme a API 653, ASME Sec. V/IX y PDVSA PI-02-03-01 / PI-02-02-01.${alcanceNote}`;
    case '6.11':
    case '6.14':
      return `Fabricación, soldadura calificada ASME IX y reemplazo/reparación de láminas en ${area} para la partida ${codigo}: ${cleanDesc}${unitNote}. Ensayos 100% con Caja de Vacío (-3.5 a -8 psi) / MT y control de estanqueidad API 653 Sec. 9.`;
    case '6.13':
      return `Fabricación, montaje e inspección de escalera helicoidal, pasarelas y barandas de seguridad en ${area} bajo la partida ${codigo}: ${cleanDesc}${unitNote}, cumpliendo OSHA 1910.23, API 650, ensayo PT en ménsulas y pintura Sistema 9B Amarillo RAL 1003.`;
    case '6.15':
      return `Levantamiento topográfico de asentamiento y verticalidad (API 653 Anexo B) / control de protección catódica (API RP 651) en ${area} para la partida ${codigo}: ${cleanDesc}${unitNote}, validado con instrumentación calibrada ISO 17025.`;
    case '6.16':
      return `Ejecución de protocolo de prueba hidrostática escalonada (25/50/75/100% + 24 h), monitoreo de asentamiento y entrega PSSR en ${area} según partida ${codigo}: ${cleanDesc}${unitNote}, conforme a API 653 Sec. 12/13.`;
    case '6.17':
      return `Instalación y prueba del Sistema Contra Incendio (SCI Rev. 4) en ${area} para la partida ${codigo}: ${cleanDesc}${unitNote}, cumpliendo NFPA 11/15/25, prueba hidrostática sin caída de presión y acabado Rojo Seguridad RAL 3001.`;
    case '6.18':
      return `Ejecución de obras eléctricas y sistema de puesta a tierra en ${area} correspondientes a la partida ${codigo}: ${cleanDesc}${unitNote}, con certificación de resistencia <= 5 Ohm, sellos Ex Clase I Div. 1/2 y normativa NFPA 70/780 / API RP 2003.`;
    case '6.19':
      return `Ejecución de obras civiles (anillo de concreto, dique de contención y drenajes) en ${area} para la partida ${codigo}: ${cleanDesc}${unitNote}, cumpliendo resistencia f'c >= 250 kgf/cm² (ACI 318), sello perimetral elastomérico y NFPA 30.`;
    case '6.20':
      return `Calibración geométrica y emisión de Tablas de Capacidad volumétrica en ${area} bajo la partida ${codigo}: ${cleanDesc}${unitNote}, ejecutada conforme a API MPMS 2.2A / API 2550 y lineamientos MPPEYP / SENCAMER.`;
    default:
      return `Ejecución de actividad técnica en ${area} correspondiente a la partida ${codigo} (${chapter?.titulo ?? 'GTEC-IM-ET-2023-009'}): ${cleanDesc}${unitNote}, bajo supervisión QA/QC y SIHO-A.`;
  }
}

/**
 * Automatically populates ALL 10 Operational Formats inside an OperationalFormatPackage
 * from a GTEC-IM-ET-2023-009 Rev. 4 chapter (6.1 - 6.20), specific partida, and/or WorkOrder.
 */
export function buildAutoPopulatedPackageForGtec(input: {
  tank: TankId;
  correlative: string;
  chapterCode: string;
  partidaCode?: string;
  workOrder?: WorkOrder;
  existingPackage?: OperationalFormatPackage;
  activeUserName?: string;
}): OperationalFormatPackage {
  const {
    tank,
    correlative,
    chapterCode,
    partidaCode,
    workOrder,
    existingPackage,
    activeUserName,
  } = input;

  const base = existingPackage
    ? { ...existingPackage }
    : createDefaultPackage(tank, correlative, workOrder?.otCode);

  const chapter = COMPUTOS_METRICOS_CHAPTERS.find((c) => c.codigo === chapterCode);
  const item = partidaCode
    ? chapter?.items.find((i) => i.codigo === partidaCode || i.codigoTablaPdf === partidaCode) ||
      ALL_COMPUTOS_METRICOS_ITEMS.find((i) => i.codigo === partidaCode)
    : chapter?.items[0];

  const profile = getGtecProfileForChapter(chapter?.codigo ?? chapterCode);
  const artTpl =
    ART_PREDEFINED_TEMPLATES.find((t) => t.id === profile.artTemplateId) ??
    ART_PREDEFINED_TEMPLATES[0];
  const tankCode = tank.replace('T-', '');
  const todayYmd = new Date().toISOString().slice(0, 10);
  const activityLabel = item
    ? `Partida ${item.codigo} — ${item.descripcion} (${item.cantidad.toLocaleString('es-VE')} ${item.unidad})`
    : `Cap. ${profile.capituloCodigo} — ${chapter?.titulo ?? profile.tituloCorto}`;
  const otRef =
    workOrder?.otCode ||
    `OT-${tankCode}-${profile.linkedArchetypeCodes[0] ?? 'P01'}`;

  const info = TANK_INFO[tank];
  const executor = activeUserName?.trim() || INSTITUTIONAL_META.residente;
  const specSummary = item?.alcanceTecnico || chapter?.descripcionCapitulo || profile.tituloCorto;

  return {
    ...base,
    tank,
    linkedOtCode: otRef,
    packageTitle: `${tank} · ${item ? `Partida ${item.codigo}` : `Cap. ${profile.capituloCodigo}`} — ${profile.tituloCorto}`,
    updatedAt: new Date().toISOString(),
    irS04: {
      ...base.irS04,
      numeroPermiso: `PT-${tankCode}-${profile.capituloCodigo.replace('.', '')}`,
      tipoTrabajo: profile.permitType === 'Caliente' ? 'Caliente' : 'Frio',
      fechaEmision: todayYmd,
      ubicacionExacta: `Planta Guatire · ${tank} (${info.fuelType} · ${info.roofType})`,
      descripcionActividad: `${activityLabel}. Alcance: ${specSummary}`,
      bloqueoSasAplicado: true,
      desgasificadoVerificado: true,
      extintorDisponible: true,
      areaDelimitada: true,
      emisorNombre: base.irS04.emisorNombre || 'Custodio Planta Guatire',
      ejecutorNombre: executor,
      custodioSiahoNombre: base.irS04.custodioSiahoNombre || 'Inspector SIAHO',
      observaciones: `GTEC-IM-ET-2023-009 Rev. 4 (${profile.capituloCodigo}). ${profile.controlesSihoAmbiente}`,
    },
    irS17: {
      ...base.irS17,
      numeroArt: `ART-${tankCode}-${profile.capituloCodigo.replace('.', '')}`,
      templateId: artTpl.id,
      actividad: activityLabel,
      secuenciaPasos: profile.stepsPreview.map((st, idx) => `${idx + 1}. ${st}`).join('\n'),
      peligrosIdentificados: artTpl.peligros,
      medidasControl: `${artTpl.controles}. ${profile.controlesSihoAmbiente}`,
      eppRequerido: artTpl.epp,
      supervisorFirma: executor,
    },
    certEc: {
      ...base.certEc,
      numeroCertificado: `EC-${tankCode}-${profile.capituloCodigo.replace('.', '')}`,
      espacioDesignado:
        profile.permitType === 'Espacio Confinado'
          ? `Interior ${tank} — ${profile.tituloCorto} (${item?.codigo ?? profile.capituloCodigo})`
          : `Área / Interior ${tank} (${info.label})`,
      ventilacionActiva: true,
      iluminacion24V: true,
      rescateDisponible: true,
      observaciones: `Requerido por ${profile.normasAplicables}. ${profile.controlesSihoAmbiente}`,
    },
    pi020901: {
      ...base.pi020901,
      numeroInspeccion: `PI09-${tankCode}-${profile.capituloCodigo.replace('.', '')}`,
      estadoOperativo: 'Fuera de Servicio / Parada',
      observacionesHallazgos: `${activityLabel}. Criterios PIE: ${profile.criteriosQcPie.join(' | ')}`,
      inspectorApiNombre: base.pi020901.inspectorApiNombre || 'Inspector Certificado API 653',
    },
    pi020301: {
      ...base.pi020301,
      numeroReporte: `UT-${tankCode}-${profile.capituloCodigo.replace('.', '')}`,
      puntosMedidos: `${tank} · ${item?.codigo ?? profile.capituloCodigo}: ${profile.tituloCorto} (${info.diameterM}m x ${info.heightM}m)`,
    },
    pi020201: {
      ...base.pi020201,
      numeroReporte: `END-${tankCode}-${profile.capituloCodigo.replace('.', '')}`,
      metodoEnd: profile.ndtMetodo ?? base.pi020201.metodoEnd,
      criterioAceptacion: profile.criteriosQcPie[0] || base.pi020201.criterioAceptacion,
      observaciones: `${activityLabel}. Normas: ${profile.normasAplicables}`,
    },
    api653Asent: {
      ...base.api653Asent,
      numeroEstudio: `ASENT-${tankCode}-${profile.capituloCodigo.replace('.', '')}`,
      observaciones: `Control Anexo B vinculado a ${item?.codigo ?? profile.capituloCodigo} (${profile.tituloCorto}) en ${tank}.`,
    },
    pdvsaO201: {
      ...base.pdvsaO201,
      numeroControl: `O201-${tankCode}-${profile.capituloCodigo.replace('.', '')}`,
      elementoPintado: `${tank} — ${item?.descripcion || profile.tituloCorto}`,
      gradoPreparacion: 'SSPC-SP10 Metal Casi Blanco',
      clorurosPpm: '10',
      sistemaRecubrimiento:
        profile.coatingSystem === 'Sistema 14B (Interno)'
          ? 'Sistema 14B (Interno): Epoxi 100% sólidos en 2 capas (8 + 8 mils = 16 mils DFT)'
          : profile.coatingSystem === 'Sistema 9B (Externo)'
            ? 'Sistema 9B (Externo): Fondo epóxico alto espesor (4 + 4 mils) + Poliuretano (2 mils) = 10 mils DFT'
            : profile.coatingSystem === 'Sistema 9B / 14B'
              ? 'Sistema 14B Interno (16 mils) / Sistema 9B Externo (10 mils DFT)'
              : base.pdvsaO201.sistemaRecubrimiento,
      espesorSecoDftMils:
        profile.coatingSystem === 'Sistema 14B (Interno)'
          ? '16.0'
          : profile.coatingSystem === 'Sistema 9B (Externo)'
            ? '10.0'
            : base.pdvsaO201.espesorSecoDftMils,
      pruebaHolidayPass: true,
    },
    sapPm: {
      ...base.sapPm,
      numeroAviso: `AV-${tankCode}-${profile.capituloCodigo.replace('.', '')}`,
      numeroOrdenSap: otRef,
      claseOrden:
        profile.modality === 'Correctivo'
          ? 'PM01 Correctivo'
          : profile.modality === 'Preventivo'
            ? 'PM02 Preventivo'
            : 'PM03 Parada Mayor',
      materialesConsumidos: profile.materialesEquiposBase,
      descripcionTrabajos: `${activityLabel}. ${specSummary}${item?.formaPagoNota ? ` Forma de pago/medición: ${item.formaPagoNota}` : ''}`,
      planificadorNombre: INSTITUTIONAL_META.planificador,
    },
    pssr: {
      ...base.pssr,
      numeroActa: `PSSR-${tankCode}-${profile.capituloCodigo.replace('.', '')}`,
      equipoVerificado: `${tank} (${info.label}) · Cap. ${profile.capituloCodigo}`,
      pendientesMenor: `Validar cierre QA/QC de ${item?.codigo ?? profile.capituloCodigo} (${profile.criteriosQcPie[0] ?? 'Según GTEC Rev. 4'}).`,
    },
  };
}

export interface GtecActivityPreset {
  name: string;
  shortName: string;
  phaseId: PhaseId;
  modality: Modality;
  edt: string;
  norma: string;
  permitType: string;
  limitesSiaho: string;
  criterioQaQc: string;
  equipos: string;
  herramientas: string;
  instrumentos: string;
  materiales: string;
  eppEspecializado: string;
  nivel4Steps: string[];
}

export function buildActivityPresetFromGtec(
  chapterCode: string,
  partidaCode?: string
): GtecActivityPreset {
  const chapter = COMPUTOS_METRICOS_CHAPTERS.find((c) => c.codigo === chapterCode);
  const item = partidaCode
    ? chapter?.items.find((i) => i.codigo === partidaCode || i.codigoTablaPdf === partidaCode) ||
      ALL_COMPUTOS_METRICOS_ITEMS.find((i) => i.codigo === partidaCode)
    : chapter?.items[0];
  const profile = getGtecProfileForChapter(chapter?.codigo ?? chapterCode);
  const phaseObj = PHASE_GROUPS.find((p) => p.id === profile.phaseId);
  const artTpl =
    ART_PREDEFINED_TEMPLATES.find((t) => t.id === profile.artTemplateId) ??
    ART_PREDEFINED_TEMPLATES[0];

  const fullName = item
    ? `[GTEC ${item.codigo}] ${item.descripcion}`
    : `[GTEC ${profile.capituloCodigo}] ${chapter?.titulo ?? profile.tituloCorto}`;

  return {
    name: fullName.slice(0, 140),
    shortName: (item ? `${item.codigo} · ${item.descripcion}` : profile.tituloCorto).slice(0, 64),
    phaseId: profile.phaseId,
    modality: profile.modality,
    edt: `${phaseObj?.edt ?? '3.0'}.${profile.capituloCodigo.replace('6.', '')}`,
    norma: profile.normasAplicables,
    permitType:
      profile.permitType === 'Espacio Confinado'
        ? 'IR-S-04 Espacio Confinado + ART'
        : profile.permitType === 'Caliente'
          ? 'IR-S-04 En Caliente + ART'
          : 'IR-S-04 En Frío + ART',
    limitesSiaho: profile.controlesSihoAmbiente,
    criterioQaQc: profile.criteriosQcPie.join(' | '),
    equipos: profile.materialesEquiposBase,
    herramientas: 'Herramientas certificadas antichispa / mecánicas / izaje según PTS GTEC-IM-ET-2023-009',
    instrumentos:
      profile.pieMatrix.map((p) => p.instrumentOrStandard).join(' · ') ||
      'Multigas NIST, PosiTector, UT, Estación Total ISO 17025',
    materiales: `${profile.materialesEquiposBase}${item ? ` (Partida ${item.codigo}: ${item.cantidad.toLocaleString('es-VE')} ${item.unidad})` : ''}`,
    eppEspecializado: artTpl.epp,
    nivel4Steps: [
      ...profile.stepsPreview,
      ...(item?.formaPagoNota ? [`Validación para certificación/medición: ${item.formaPagoNota}`] : []),
    ],
  };
}

export function buildCorrectiveReportPresetFromGtec(
  chapterCode: string,
  partidaCode?: string,
  assetLabel = 'Tanque 23-01'
) {
  const chapter = COMPUTOS_METRICOS_CHAPTERS.find((c) => c.codigo === chapterCode);
  const item = partidaCode
    ? chapter?.items.find((i) => i.codigo === partidaCode || i.codigoTablaPdf === partidaCode) ||
      ALL_COMPUTOS_METRICOS_ITEMS.find((i) => i.codigo === partidaCode)
    : chapter?.items[0];
  const profile = getGtecProfileForChapter(chapter?.codigo ?? chapterCode);

  const actTitle = item
    ? `Partida ${item.codigo} · ${item.descripcion}`
    : `${profile.capituloCodigo} · ${chapter?.titulo ?? profile.tituloCorto}`;

  return {
    activityMain: `Mantenimiento Correctivo · Cap. ${profile.capituloCodigo} (${profile.tituloCorto})`,
    objective: `Ejecutar y documentar el avance técnico, controles SIHO-A y criterios de aceptación PIE de la partida ${item?.codigo ?? profile.capituloCodigo} en ${assetLabel} conforme a ${COMPUTOS_DOCUMENT_META.codigoDocumento} (${COMPUTOS_DOCUMENT_META.revision}).`,
    activityTitle: actTitle,
    activityDesc: `${item?.alcanceTecnico || chapter?.descripcionCapitulo || profile.tituloCorto} Normativa aplicable: ${profile.normasAplicables}.`,
    evidenceFront: `${assetLabel} — Frente ${profile.tituloCorto}`,
    evidenceObserved: `Cuadrilla ejecutando ${actTitle} bajo criterios PIE: ${profile.criteriosQcPie[0] ?? 'Control QA/QC vigente'}.`,
    evidenceSiho: profile.controlesSihoAmbiente,
  };
}

/**
 * Generates an automatic consolidated PDF Packet containing the GTEC-IM-ET-2023-009 Rev. 4
 * structured Technical Record, Responsibilities, SIHO-A Controls, PIE Plan, Operational Formats,
 * and Formal Approval Signatures, with the official company logo aligned in a controlled header.
 */
export function buildGtecPartidaFormatPacketPdfBlob(input: {
  tank: TankId;
  chapterCode: string;
  partidaCode?: string;
  pkg?: OperationalFormatPackage;
  workOrder?: WorkOrder;
}): { blob: Blob; fileName: string } {
  const { tank, chapterCode, partidaCode, pkg, workOrder } = input;
  const resolvedPkg =
    pkg ??
    buildAutoPopulatedPackageForGtec({
      tank,
      correlative: `PKG-${tank.replace('T-', '')}-GTEC`,
      chapterCode,
      partidaCode,
      workOrder,
    });

  const chapter = COMPUTOS_METRICOS_CHAPTERS.find((c) => c.codigo === chapterCode);
  const item = partidaCode
    ? chapter?.items.find((i) => i.codigo === partidaCode || i.codigoTablaPdf === partidaCode)
    : chapter?.items[0];
  const profile = getGtecProfileForChapter(chapter?.codigo ?? chapterCode);

  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'letter' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const marginX = 14;
  const contentW = pageWidth - marginX * 2;
  const headerTop = 10;
  const headerH = 22;
  const tableMargin = { top: 36, left: marginX, right: marginX, bottom: 16 };
  const safeCode = (item?.codigo ?? profile.capituloCodigo).replace(/[^a-zA-Z0-9.-]/g, '_');
  const today = new Date().toISOString().slice(0, 10);
  const tankInfo = TANK_INFO[tank];

  const getLastY = (fallback: number) =>
    (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? fallback;

  // 1. Objeto, Alcance y Control de Identificación
  autoTable(doc, {
    startY: 36,
    margin: tableMargin,
    theme: 'grid',
    head: [['1. OBJETO, ALCANCE Y CONTROL DE IDENTIFICACIÓN', 'ESPECIFICACIÓN TÉCNICA']],
    headStyles: { fillColor: [15, 23, 42], textColor: 255, fontSize: 8.1, fontStyle: 'bold' },
    styles: { fontSize: 7.7, cellPadding: 2, textColor: [15, 23, 42], overflow: 'linebreak' },
    columnStyles: {
      0: { cellWidth: 48, fontStyle: 'bold', fillColor: [248, 250, 252] },
      1: { cellWidth: contentW - 48 },
    },
    body: [
      ['Capítulo GTEC', `${profile.capituloCodigo} — ${chapter?.titulo ?? profile.tituloCorto}`],
      [
        'Partida / Ítem',
        item
          ? `${item.codigo} · ${item.descripcion} (${item.cantidad.toLocaleString('es-VE')} ${item.unidad})`
          : `Alcance integral del capítulo ${profile.capituloCodigo} (${chapter?.items.length ?? 0} partidas)`,
      ],
      [
        'Activo / Tanque',
        `${tank} — ${tankInfo.fuelType} (Ø ${tankInfo.diameterM} m × H ${tankInfo.heightM} m · PD Guatire, Edo. Miranda)`,
      ],
      [
        'Objeto y Alcance',
        item?.alcanceTecnico || chapter?.descripcionCapitulo || profile.tituloCorto,
      ],
      ...(item?.formaPagoNota || chapter?.notaCapitulo
        ? [['Medición y Pago', item?.formaPagoNota || chapter?.notaCapitulo || '']]
        : []),
    ],
  });

  // 2. Responsabilidades, Roles y Trazabilidad del Personal
  autoTable(doc, {
    startY: getLastY(75) + 4,
    margin: tableMargin,
    theme: 'grid',
    head: [['2. RESPONSABILIDAD / ROL TÉCNICO', 'ASIGNACIÓN Y TRAZABILIDAD']],
    headStyles: { fillColor: [30, 41, 59], textColor: 255, fontSize: 8, fontStyle: 'bold' },
    styles: { fontSize: 7.6, cellPadding: 1.9, textColor: [15, 23, 42], overflow: 'linebreak' },
    columnStyles: {
      0: { cellWidth: 48, fontStyle: 'bold', fillColor: [248, 250, 252] },
      1: { cellWidth: contentW - 48 },
    },
    body: [
      ['Elaboración / Ingeniería', `${COMPUTOS_DOCUMENT_META.elaboradoPor} · Revisó: ${COMPUTOS_DOCUMENT_META.revisadoPor}`],
      ['Aprobación Técnica', COMPUTOS_DOCUMENT_META.aprobadoPor],
      ['Planificación y Control', `${INSTITUTIONAL_META.planificador} · Correlativo: ${resolvedPkg.correlative}`],
      ['Ejecución y OT Ref.', `OT ${resolvedPkg.linkedOtCode} · Responsable Frente: ${resolvedPkg.irS04.ejecutorNombre || resolvedPkg.sapPm.planificadorNombre || 'Supervisor de Campo'}`],
    ],
  });

  // 3. Especificaciones Técnicas, Normativa y Secuencia Ejecutiva
  autoTable(doc, {
    startY: getLastY(110) + 4,
    margin: tableMargin,
    theme: 'grid',
    head: [['3. ESPECIFICACIONES TÉCNICAS, NORMATIVA Y PROCEDIMIENTO', 'CRITERIO / DESCRIPCIÓN']],
    headStyles: { fillColor: [3, 105, 161], textColor: 255, fontSize: 8, fontStyle: 'bold' },
    styles: { fontSize: 7.6, cellPadding: 1.9, textColor: [15, 23, 42], overflow: 'linebreak' },
    columnStyles: {
      0: { cellWidth: 48, fontStyle: 'bold', fillColor: [248, 250, 252] },
      1: { cellWidth: contentW - 48 },
    },
    body: [
      ['Normativa Aplicable', profile.normasAplicables],
      ['Recubrimiento y END', `${profile.coatingSystem} · Ensayo No Destructivo: ${profile.ndtMetodo ?? 'Según alcance'}`],
      ['Materiales y Equipos', profile.materialesEquiposBase],
      [
        'Secuencia Ejecutiva',
        profile.stepsPreview.map((s, idx) => `${idx + 1}. ${s}`).join('\n'),
      ],
      [
        'Criterios QC / Medición',
        profile.criteriosQcPie.map((c, idx) => `• (${idx + 1}) ${c}`).join('\n'),
      ],
    ],
  });

  // 4. Controles Operacionales SIHO-A, Permisología y Ambiente
  autoTable(doc, {
    startY: getLastY(140) + 4,
    margin: tableMargin,
    theme: 'grid',
    head: [['4. CONTROLES OPERACIONALES SIHO-A, PERMISOS Y AMBIENTE', 'REQUISITO OBLIGATORIO']],
    headStyles: { fillColor: [180, 83, 9], textColor: 255, fontSize: 8, fontStyle: 'bold' },
    styles: { fontSize: 7.6, cellPadding: 1.9, textColor: [15, 23, 42], overflow: 'linebreak' },
    columnStyles: {
      0: { cellWidth: 48, fontStyle: 'bold', fillColor: [255, 251, 235] },
      1: { cellWidth: contentW - 48 },
    },
    body: [
      ['Tipo de Permiso', `${profile.permitType} · Formatos: ${profile.linkedFormatIds.join(' · ')}`],
      ['Controles SIHO-A / Atmosf.', profile.controlesSihoAmbiente],
      ['Trazabilidad SGM', profile.linkedFmtSgmCodes.join(' · ')],
    ],
  });

  // 5. Plan de Inspección y Ensayo (PIE) & Criterios de Aceptación
  autoTable(doc, {
    startY: getLastY(170) + 4,
    margin: tableMargin,
    theme: 'grid',
    head: [['5. Código PIE', 'Etapa', 'Parámetro / Ensayo', 'Criterio de Aceptación', 'Frecuencia', 'Norma / Equipo', 'C / NC']],
    headStyles: { fillColor: [3, 105, 161], textColor: 255, fontSize: 7.5, fontStyle: 'bold' },
    styles: { fontSize: 7.2, cellPadding: 1.7, textColor: [15, 23, 42], overflow: 'linebreak' },
    columnStyles: {
      6: { cellWidth: 14, halign: 'center', fontStyle: 'bold' },
    },
    body: profile.pieMatrix.map((row) => [
      row.code,
      row.stage,
      row.parameter,
      row.acceptanceCriteria,
      row.frequency,
      row.instrumentOrStandard,
      '[ ] C  [ ] NC',
    ]),
  });

  // 6. Auto-generated Operational Formats from linkedFormatIds (+ IR-S-04, IR-S-17, SAP-PM, PSSR)
  const formatQueue = Array.from(
    new Set<OperationalFormatId>([
      ...profile.linkedFormatIds,
      'IR-S-04',
      'IR-S-17',
      'SAP-PM',
      'PSSR',
    ])
  );

  for (let idx = 0; idx < formatQueue.length; idx += 1) {
    const fmtId = formatQueue[idx];
    const meta = OPERATIONAL_FORMATS_META[fmtId];
    const rows = buildFormatSummaryLines(resolvedPkg, fmtId);
    let nextY = getLastY(180) + 5;
    if (nextY > pageHeight - 52) {
      doc.addPage();
      nextY = 36;
    }

    autoTable(doc, {
      startY: nextY,
      margin: tableMargin,
      theme: 'grid',
      head: [[`6.${idx + 1} FORMATO OPERATIVO: ${meta.code} — ${meta.title}`, `Referencia: ${meta.norma}`]],
      headStyles: { fillColor: [30, 41, 59], textColor: 255, fontSize: 7.7, fontStyle: 'bold' },
      styles: { fontSize: 7.4, cellPadding: 1.8, textColor: [15, 23, 42], overflow: 'linebreak' },
      columnStyles: {
        0: { cellWidth: 50, fontStyle: 'bold', fillColor: [248, 250, 252] },
        1: { cellWidth: contentW - 50 },
      },
      body: rows,
    });
  }

  // 7. Verificación Final, Revisión y Firmas de Aprobación
  let sigY = getLastY(200) + 6;
  if (sigY > pageHeight - 48) {
    doc.addPage();
    sigY = 36;
  }

  autoTable(doc, {
    startY: sigY,
    margin: tableMargin,
    theme: 'grid',
    styles: { fontSize: 7.4, cellPadding: 2.2, textColor: [15, 23, 42], minCellHeight: 17 },
    headStyles: { fillColor: [15, 23, 42], textColor: 255, fontSize: 7.8, fontStyle: 'bold' },
    head: [[
      '7. EJECUTOR / CONTRATISTA',
      'INSPECTOR QA/QC & SIHO-A',
      'GERENCIA TÉCNICA / APROBACIÓN',
    ]],
    body: [[
      `Nombre: ${resolvedPkg.irS04.ejecutorNombre || 'Supervisor de Frente'}\nC.I. / CIV: ____________________\nFirma y Sello: _________________\nFecha: ${today}`,
      `Nombre: ${resolvedPkg.irS04.custodioSiahoNombre || 'Inspector QA-QC / SIHO-A'}\nC.I. / CIV: ____________________\nFirma y Sello: _________________\nFecha: ${today}`,
      `Nombre: ${resolvedPkg.sapPm.planificadorNombre || INSTITUTIONAL_META.planificador}\nC.I. / CIV: ____________________\nFirma y Sello: _________________\nFecha: ${today}`,
    ]],
  });

  // Stamp structured Document Control Header with official company logo + Footer on every page
  const pageCount = doc.getNumberOfPages();
  const logoColW = 36;
  const rightColW = 54;
  const centerColW = contentW - logoColW - rightColW;

  for (let p = 1; p <= pageCount; p += 1) {
    doc.setPage(p);

    doc.setFillColor(255, 255, 255);
    doc.setDrawColor(100, 116, 139);
    doc.setLineWidth(0.3);
    doc.rect(marginX, headerTop, contentW, headerH, 'FD');

    doc.line(marginX + logoColW, headerTop, marginX + logoColW, headerTop + headerH);
    doc.line(
      marginX + logoColW + centerColW,
      headerTop,
      marginX + logoColW + centerColW,
      headerTop + headerH
    );

    // Official Logo cleanly centered inside left cell
    drawOfficialLogoInPdf(doc, marginX + 2.5, headerTop + 2, logoColW - 5, headerH - 4, false);

    // Center institutional title block
    const centerX = marginX + logoColW + centerColW / 2;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.8);
    doc.setTextColor(15, 23, 42);
    doc.text(INSTITUTIONAL_META.empresa.toUpperCase(), centerX, headerTop + 5.2, { align: 'center' });

    doc.setFontSize(7.1);
    doc.setTextColor(3, 105, 161);
    doc.text(`RIF: ${INSTITUTIONAL_META.rif}  ·  SGM API 653`, centerX, headerTop + 9.4, {
      align: 'center',
    });

    doc.setFontSize(7.8);
    doc.setTextColor(15, 23, 42);
    doc.text('EXPEDIENTE DE MANTENIMIENTO CORRECTIVO Y FORMATOS PIE', centerX, headerTop + 14.3, {
      align: 'center',
      maxWidth: centerColW - 4,
    });

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.8);
    doc.setTextColor(71, 85, 105);
    doc.text(
      `${COMPUTOS_DOCUMENT_META.codigoDocumento} (${COMPUTOS_DOCUMENT_META.revision}) · Cap. ${profile.capituloCodigo}`,
      centerX,
      headerTop + 19.6,
      { align: 'center', maxWidth: centerColW - 4 }
    );

    // Right Document Control Grid
    const rightX = marginX + logoColW + centerColW;
    const rowH = headerH / 4;
    for (let r = 1; r <= 3; r += 1) {
      doc.line(rightX, headerTop + rowH * r, marginX + contentW, headerTop + rowH * r);
    }
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.7);
    doc.setTextColor(30, 41, 59);
    doc.text(`Código: GTEC-${safeCode}`, rightX + 2, headerTop + 3.8);
    doc.text(`Rev.: 04 (${COMPUTOS_DOCUMENT_META.fechaEmision})`, rightX + 2, headerTop + 9.3);
    doc.text(`Activo / OT: ${tank} · ${resolvedPkg.linkedOtCode}`, rightX + 2, headerTop + 14.8);
    doc.text(`Página: ${p} de ${pageCount}`, rightX + 2, headerTop + 20.3);

    // Footer
    doc.setDrawColor(203, 213, 225);
    doc.setLineWidth(0.25);
    doc.line(marginX, pageHeight - 13, pageWidth - marginX, pageHeight - 13);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.1);
    doc.setTextColor(100, 116, 139);
    doc.text(
      `${INSTITUTIONAL_META.empresa} · Expediente GTEC ${item?.codigo ?? profile.capituloCodigo} · ${tank} · Sistema diseñado por: Ing. Danny José Sánchez Rodríguez`,
      marginX,
      pageHeight - 8.5
    );
    doc.text(`Pág. ${p} de ${pageCount}`, pageWidth - marginX, pageHeight - 8.5, {
      align: 'right',
    });
  }

  const fileName = `Formato_GTEC_${safeCode}_${tank}.pdf`;
  return {
    blob: doc.output('blob'),
    fileName,
  };
}
