import { Modality } from './activitiesData';

export interface Iso9001ClauseSpec {
  clause: string;
  title: string;
  revision2026Highlight: string;
  objective: string;
  requirements: string[];
  maintenanceApplication: string;
  evidenceAndFormats: string[];
  responsibleRole: string;
  kpis: string[];
}

export type AssetSystemGroup =
  | 'Sistema 100 · Tanques Atmosféricos'
  | 'Sistema 200 · STAA y Auxiliares'
  | 'Sistema 300 · Red SCI y Control';

export interface ComponentBreakdownSpec {
  id: string;
  code: string;
  systemGroup: AssetSystemGroup;
  mmProgramCodes: string[];
  name: string;
  category: 'Tanque / Estructura' | 'Sistemas Auxiliares' | 'Equipos Rotativos y Eléctricos' | 'Seguridad y Control';
  criticality: 'Crítica' | 'Alta' | 'Media';
  isoClauses: string[];
  applicableStandards: string;
  subcomponents: string[];
  failureModes: string[];
  scheduledOtCodes: string[];
  complementaryMaintenances: string[];
  inspectionAndAcceptance: string;
  metrologyAndTools: string;
  criticalSparesAndMaterials: string;
}

export interface ComplementaryMaintenanceTask {
  id: string;
  code: string;
  mmProgramCode: string;
  componentId: string;
  componentName: string;
  title: string;
  modality: Modality;
  frequency: string;
  isoClause: string;
  norma: string;
  scopeAndProcedure: string;
  acceptanceCriteria: string;
  responsible: string;
  requiredInstruments: string;
}

export interface FrequencyNomenclatureSpec {
  code: string;
  label: string;
  interval: string;
  description: string;
}

export interface MasterAnnualMatrixRow {
  code: string;
  sistemaEquipo: string;
  disciplina: 'Mecánica' | 'Eléctrica' | 'Instrumentación' | 'Neumát./Hidr.' | 'Seguridad/Hidr.' | 'Predictivo' | 'Predictivo NDT';
  actividad: string;
  months: [string, string, string, string, string, string, string, string, string, string, string, string];
  sopId: string;
  linkedOtCodes: string[];
  linkedComplementaryCodes: string[];
}

export interface OperatingProcedureStepMm {
  stepTitle: string;
  detail: string;
}

export interface OperatingProcedureMmSpec {
  id: string;
  sectionNum: string;
  programCodes: string;
  title: string;
  norma: string;
  systemScope: string;
  toolsAndEquipment: string[];
  steps: OperatingProcedureStepMm[];
  linkedOtCodes: string[];
  linkedSubsystemIds: string[];
}

export interface PredictiveNdtSpec {
  id: string;
  mmCode: string;
  technique: string;
  equipment: string;
  instrumentation: string;
  frequency: string;
  alarmCriteria: string;
  linkedOtCodes: string[];
  linkedComplementaryCodes: string[];
}

export interface EfficiencyPillarSpec {
  id: string;
  number: string;
  title: string;
  isoClause: string;
  summary: string;
  practices: string[];
  impactMetrics: string;
}

export interface MetrologyEquipmentSpec {
  instrument: string;
  controlledActivity: string;
  calibrationFrequency: string;
  referenceStandard: string;
  acceptanceTolerance: string;
  isoClause: string;
}

export const ISO_9001_DOC_META = {
  code: 'DOC-SGM-ISO9001-2026-REV01',
  masterManualCode: 'MM-MANT-API-001',
  standard: 'ISO 9001:2026 + Manual Maestro MP/MPd (MM-MANT-API-001)',
  transitionNote:
    'Sustituye a ISO 9001:2015, integra nativamente Amd 1:2024 (Cambio Climático) y unifica el Manual Maestro de Mantenimiento Preventivo y Predictivo MM-MANT-API-001 (Taxonomía Sistemas 100/200/300, Matriz M1–M12, SOPs 3.1–3.6, Programa END y Protocolos SIAHO).',
  scope:
    'Gestión integral de mantenimiento mayor (Fast-Tracking), rutinas preventivas M1–M12 en servicio y predictivo CBM/END para Sistemas 100 (Tanques T-23-01 a T-23-08 de Planta Guatire), Sistema 200 (Bombas de Trasiego, Separadores API/CPI/DAF, Aire de Instrumentos, HPU) y Sistema 300 (Red Contra Incendio SCI e Instrumentación API RP 2350).',
};

export const ISO_9001_CLAUSES: Iso9001ClauseSpec[] = [
  {
    clause: 'Capítulo 4',
    title: 'Contexto de la Organización y Resiliencia Climática',
    revision2026Highlight:
      'ISO 9001:2026 incorpora de forma nativa las exigencias de cambio climático (antes Amd 1:2024) y resiliencia operativa frente a interrupciones externas.',
    objective:
      'Determinar cuestiones internas/externas, requisitos de partes interesadas y límites físicos-normativos que condicionan la disponibilidad e integridad de los tanques y equipos.',
    requirements: [
      '4.1 Análisis del entorno operativo: exposición ambiental (lluvias torrenciales, radiación UV, humedad relativa costera/industrial), corrosión atmosférica y suelo agresivo bajo el fondo.',
      '4.2 Partes interesadas pertinentes: Operaciones de planta, Ingeniería de Confiabilidad, Inspectores Autorizados API 653, SIAHO, Autoridad Ambiental, Contratistas de Soldadura/NDT y Proveedores de aceros/revestimientos.',
      '4.3 Alcance documentado del SGC de Mantenimiento: cobertura de los 8 tanques disponibles en Planta Guatire (T-23-01 a T-23-08), bombas API 610, tableros CCM, rectificadores de protección catódica, SCI e instrumentación API 2350.',
      '4.4 Enfoque basado en procesos: interacción entre Planificación EDT, Bloqueo/Saneamiento, Inspección NDT, Reparación Calificada, Protección Anticorrosiva, Pruebas Finales y Rutinas CBM.',
    ],
    maintenanceApplication:
      'Dimensionar drenajes articulados de techo flotante y bombas de achique de dique para eventos pluviométricos severos; ajustar ventanas de granallado y pintura considerando punto de rocío (+3 °C sobre chapa) y humedad relativa (< 85%).',
    evidenceAndFormats: [
      'Matriz de Contexto, Partes Interesadas y Riesgos Climáticos en Mantenimiento',
      'Mapa de Procesos del SGM API 653 (Fases I–VI + Rutinas CBM)',
      'Alcance Técnico de Campaña Fast-Tracking (DOC-SGM-653-20261117)',
    ],
    responsibleRole: 'Nivel I · Ingeniero Residente y Gerencia de Operaciones',
    kpis: ['100% cumplimiento normativo API/ASME/NFPA', 'Cero paradas no planificadas por evento climático'],
  },
  {
    clause: 'Capítulo 5',
    title: 'Liderazgo, Cultura de Calidad y Comportamiento Ético',
    revision2026Highlight:
      'ISO 9001:2026 refuerza explícitamente el compromiso de la dirección con la cultura de calidad, la integridad ética de los datos y la rendición de cuentas.',
    objective:
      'Garantizar dirección técnica visible, autoridad independiente para QA/QC y SIAHO, y tolerancia cero ante manipulación de mediciones o liberación sin pruebas.',
    requirements: [
      '5.1 Liderazgo y compromiso: asignación oportuna de recursos humanos (9 especialidades), equipos certificados y autoridad para detener trabajos inseguros o fuera de especificación.',
      '5.1.2 Cultura de calidad y ética técnica: prohibición estricta de alterar espesores UT/MFL, presiones de prueba hidrostática/neumática, tiempos de secado o listas FME.',
      '5.2 Política de Calidad del Mantenimiento: enfocada en Cero Fugas, Cero Accidentes SIAHO, Confiabilidad Mecánica y Mejora Continua.',
      '5.3 Roles, responsabilidades y autoridades: segregación clara entre quien ejecuta (Nivel IV Frente), quien inspecciona calidad (Nivel III QA/QC), quien habilita seguridad (Nivel II SIAHO) y quien aprueba ingeniería (Nivel I Residente).',
    ],
    maintenanceApplication:
      'Ninguna OT puede pasar a estado Completada sin verificación real de pasos por nivel y registro de las 4 firmas independientes (Niveles I–IV), asegurando independencia de criterio del Inspector API 653 y del Supervisor SIAHO.',
    evidenceAndFormats: [
      'Política Integrada de Calidad y Mantenimiento ISO 9001:2026',
      'Organigrama Funcional Niveles I–V y Matriz RACI de Firmas por OT',
      'Actas de Charlas Diarias ART y Compromiso Ético de Inspectores NDT',
    ],
    responsibleRole: 'Nivel I · Ingeniero Residente / Dirección de Planta',
    kpis: ['100% OT cerradas con 4 firmas válidas', '0 no conformidades éticas o metrológicas'],
  },
  {
    clause: 'Capítulo 6',
    title: 'Planificación, Gestión de Riesgos/Oportunidades y Objetivos',
    revision2026Highlight:
      'Clarifica la separación y trazabilidad entre gestión de riesgos operativos, oportunidades de mejora y planificación de cambios técnicos.',
    objective:
      'Anticipar desviaciones de ruta crítica, fallas de suministro y riesgos de integridad estructural mediante planificación estructurada y alertas tempranas.',
    requirements: [
      '6.1 Acciones para abordar riesgos y oportunidades: identificación de riesgos críticos (perforación de fondo, fractura frágil, atmósfera LEL > 0%, falla de sello o drenaje, desabastecimiento de repuestos).',
      '6.2 Objetivos de calidad del mantenimiento y planificación para lograrlos: metas medibles de cumplimiento de cronograma, HH ganadas vs. ejecutadas, cero retrabajos de soldadura y vida útil de recubrimiento ≥ 15 años.',
      '6.3 Planificación de los cambios: cualquier modificación de espesor mínimo (t_min), cambio de ruta de parche/inserto, reprogramación de inicio o adición de actividad complementaria requiere análisis de impacto técnico.',
    ],
    maintenanceApplication:
      'Uso del Cronograma Maestro Fast-Tracking (desfase de 14 días entre tanques), sistema automático de alertas visuales < 48 horas antes del vencimiento de cada OT, detección de desviación de HH y análisis Pareto 80/20 para atacar los pocos vitales.',
    evidenceAndFormats: [
      'Cronograma Maestro EDT / Gantt y Botón de Inicio de Programa',
      'Matriz de Riesgos Operativos API 653 / SIAHO y Plan de Mitigación',
      'Tablero de Alertas < 48h, Desviaciones HH y Diagrama de Pareto ABC',
    ],
    responsibleRole: 'Nivel I · Planificación e Ingeniería de Confiabilidad',
    kpis: ['Desviación de HH ≤ ±5%', '100% alertas < 48h atendidas antes de vencimiento', 'Cumplimiento semanal ≥ 95%'],
  },
  {
    clause: 'Capítulo 7',
    title: 'Apoyo: Recursos, Metrología, Competencias y Transformación Digital',
    revision2026Highlight:
      'Actualiza el manejo del conocimiento organizacional, la trazabilidad de sistemas digitales (operación offline/móvil) y la competencia técnica verificada.',
    objective:
      'Asegurar personal calificado, equipos calibrados con trazabilidad metrológica, información documentada controlada y herramientas digitales resilientes en campo.',
    requirements: [
      '7.1.3 Infraestructura: talleres móviles, compresores con post-enfriador, hornos de electrodos, andamios certificados, sistemas de ventilación Venturi y rescate.',
      '7.1.4 Ambiente para la operación de los procesos: control psicrométrico para pintura (HR < 85%, chapa ≥ +3 °C sobre punto de rocío), iluminación ≥ 1,000 lux para NDT/Vacuum Box y ventilación continua.',
      '7.1.5 Recursos de seguimiento y medición (Metrología): calibración vigente de MFL, UT, manómetros, vacuómetros, torquímetros, explosímetros, Testex, PosiTector, Holiday detector, cámaras IR y colectores FFT.',
      '7.2 y 7.3 Competencia y toma de conciencia: certificación API 653 Anexo D, NDT Nivel II/III ASNT SNT-TC-1A, Soldadores 6G ASME Sec. IX, Termógrafos y Analistas de Vibraciones.',
      '7.5 Información documentada y digitalización: control de versiones de los 14 formatos FMT-SGM, respaldo local robusto y operación 100% offline mediante Service Worker PWA.',
    ],
    maintenanceApplication:
      'Verificación de nómina certificada en el módulo Personal Completo, registro fotográfico/video testigo por cada OT desde dispositivos móviles y consulta offline de los documentos normativos PDF en zona de tanques sin señal.',
    evidenceAndFormats: [
      'Directorio de Personal Completo con Certificaciones, Vacunas/Sangre y Vencimientos',
      'Certificados de Calibración Metrológica Vigentes (Trazables a patrones nacionales/NIST)',
      'Repositorio Offline PWA (Service Worker + localStorage sincronizado + Testigos por OT)',
    ],
    responsibleRole: 'Niveles I, II y III · RRHH Técnico, Metrología y QA/QC',
    kpis: ['100% instrumentos con calibración vigente', '100% soldadores y NDT con credencial activa'],
  },
  {
    clause: 'Capítulo 8',
    title: 'Operación: Suministros, Ejecución Controlada, FME y Liberación',
    revision2026Highlight:
      'Refuerza el control de resiliencia en la cadena de suministro externa y la trazabilidad extremo a extremo de materiales y subcontratistas.',
    objective:
      'Controlar cada fase de ejecución del mantenimiento desde la requisición de materiales hasta la entrega formal del tanque y sus equipos auxiliares.',
    requirements: [
      '8.1 y 8.2 Planificación y requisitos del servicio: definición exacta de alcances API 653, criterios de aceptación y requisitos legales/SIAHO antes de intervenir.',
      '8.4 Control de procesos, productos y servicios suministrados externamente: recepción e inspección de planchas ASTM con certificado MTR 3.1, lotes de electrodos AWS E6010/E7018, sistemas epóxicos, sellos Viton, discos de ruptura SCI y servicios NDT externos.',
      '8.5.1 y 8.5.2 Producción del servicio e identificación/trazabilidad: ejecución paso a paso Niveles I–V, Puntos de Espera (Hold/Witness Points), estampa de soldador en cada cordón y mapeo As-Built.',
      '8.5.4 Preservación: almacenamiento de electrodos en hornos a 120–150 °C, aislamiento de abrasivos secos y protección de bridas/instrumentos.',
      '8.6 Liberación de productos y servicios: cierre escalonado mediante Vacuum Box 5–8 PSI, conteo FME cero (exclusión de materiales extraños), retiro total de raquetas LOTO, prueba hidrostática y Dossier As-Built.',
    ],
    maintenanceApplication:
      'Cada OT del panel integra su secuencia de pasos por niveles, límites SIAHO, EPP específico, herramientas, materiales y criterio de aceptación QA/QC para liberación formal antes de pasar a la siguiente actividad predecesora.',
    evidenceAndFormats: [
      'Órdenes de Compra y Dossier de Certificados de Calidad MTR 3.1',
      'Listas de Chequeo Ejecutadas de las 96+ OT (FMT-SGM-LOTO / SIAHO / NDT / SOL / REC / ENT / MM-001)',
      'Acta de Conteo FME Cero, Matriz de Retiro de Raquetas y Acta de Entrega Final',
    ],
    responsibleRole: 'Niveles III y IV · QA/QC, Compras Técnicas y Supervisión de Frente',
    kpis: ['Rechazo en soldadura ≤ 2%', '100% trazabilidad MTR/estampa', '0 incidentes FME al arranque'],
  },
  {
    clause: 'Capítulo 9',
    title: 'Evaluación del Desempeño, Indicadores y Auditoría',
    revision2026Highlight:
      'Integra analítica operativa en tiempo real para toma de decisiones basada en evidencia y auditorías de eficacia del mantenimiento.',
    objective:
      'Medir objetivamente la eficacia del programa de mantenimiento, el desempeño de cuadrillas, la confiabilidad de los activos y la satisfacción de Operaciones.',
    requirements: [
      '9.1 Seguimiento, medición, análisis y evaluación: monitoreo diario de avance físico vs. planificado, HH ejecutadas vs. planificadas (últimos 7 días y acumulado), curva de valor ganado y tasas de corrosión.',
      '9.1.2 Satisfacción del cliente interno (Operaciones): evaluación post-entrega de disponibilidad, ausencia de fugas, operación estable de sellos, bombas y SCI.',
      '9.2 Auditoría interna de mantenimiento: auditorías periódicas al cumplimiento de LOTO, vigencia de WPS/PQR, control de hornos E7018, registros SSPC-PA2 y bitácoras CBM.',
      '9.3 Revisión por la dirección: consolidación histórica de todas las OT (PDF consolidado + hoja de cálculo CSV) y análisis Pareto ABC para realimentar el presupuesto y próximos ciclos API 653.',
    ],
    maintenanceApplication:
      'Uso integrado de Indicadores de Gestión (gráfico HH últimos 7 días, KPIs por tanque/fase), Seguimiento y Progreso (alertas de exceso HH), Diagrama de Pareto 80/20 y Exportación Histórica Consolidada.',
    evidenceAndFormats: [
      'Tablero de Indicadores de Gestión y Curva HH 7 Días',
      'Informe Semanal PDF e Informe Consolidado Histórico OT (PDF + CSV)',
      'Informe de Análisis Pareto 80/20 y Actas de Auditoría Interna ISO 9001',
    ],
    responsibleRole: 'Niveles I y III · Ingeniería Residente y Aseguramiento de Calidad',
    kpis: ['Índice de Desempeño de Cronograma SPI ≥ 0.95', 'Índice de Costo/HH CPI ≥ 0.95'],
  },
  {
    clause: 'Capítulo 10',
    title: 'Mejora Continua, No Conformidades y Confiabilidad (RCM / RBI)',
    revision2026Highlight:
      'Vincula el tratamiento de no conformidades directamente con lecciones aprendidas, resiliencia y optimización del ciclo de vida de activos.',
    objective:
      'Eliminar causas raíz de fallas repetitivas, defectos de ejecución o desviaciones de cronograma e incorporar mejoras preventivas y predictivas.',
    requirements: [
      '10.1 Mejora continua: actualización de frecuencias de inspección basada en riesgo (RBI API 653 Sec. 6.4.3), incorporación de recubrimientos de mayor desempeño y digitalización de campo.',
      '10.2 No conformidad y acción correctiva: apertura de Reporte de No Conformidad (NCR) ante poros en Vacuum Box, fallas Holiday, vibración Zona C/D ISO 10816, ΔT > 15 °C en CCM o potencial catódico < -850 mV; análisis de causa raíz (5 Porqués / Ishikawa) y verificación de eficacia.',
      '10.3 Retroalimentación al Programa de Mantenimiento: conversión de hallazgos predictivos (CBM) y rutinas mensuales en órdenes preventivas planificadas (Limpieza e Inspección) antes de que ocurra falla funcional.',
    ],
    maintenanceApplication:
      'Las alertas de revisión en campo, las desviaciones de HH y las soluciones propuestas por Zona A del Diagrama de Pareto alimentan directamente la actualización de los procedimientos y del plan de mantenimiento complementario.',
    evidenceAndFormats: [
      'Registro de No Conformidades (NCR) y Acciones Correctivas / Preventivas (CAPA)',
      'Bitácora de Fallas y Tendencias CBM (IRT, Vibraciones, Protección Catódica, UT)',
      'Actualización Anual del Plan Maestro de Mantenimiento ISO 9001:2026',
    ],
    responsibleRole: 'Todos los Niveles (I–V) liderados por Ingeniería y QA/QC',
    kpis: ['100% NCR cerradas en plazo', 'Reducción ≥ 20% en recurrencia de fallas CBM'],
  },
];

export const SYSTEM_COMPONENTS: ComponentBreakdownSpec[] = [
  {
    id: 'comp-cimentacion',
    code: 'SUB-01',
    systemGroup: 'Sistema 100 · Tanques Atmosféricos',
    mmProgramCodes: ['MEC-02', 'ELE-01'],
    name: 'Cimentación, Anillo de Concreto, Dique de Contención y Sub-base',
    category: 'Tanque / Estructura',
    criticality: 'Alta',
    isoClauses: ['4.1 (Clima/Suelo)', '7.1.3', '8.5.1', '9.1'],
    applicableStandards: 'API 653 Anexo B · API 650 Anexo B · NFPA 30 · ACI 318',
    subcomponents: [
      'Anillo perimetral de concreto armado (ringwall) y pernos de anclaje (si aplica)',
      'Junta sellante bituminosa / elastomérica entre proyección anular y concreto',
      'Colchón arenoso / suelo compactado / membrana de prevención de fugas (RPB) bajo fondo',
      'Muros de contención del dique, piso del cubeto, canaletas perimetrales y válvulas de drenaje pluvial normalmente cerradas',
      'Canales de drenaje superficial y pendiente de escorrentía externa',
    ],
    failureModes: [
      'Asentamiento diferencial, planar o distorsión de borde (API 653 Anexo B) generando esfuerzos en pared y fondo',
      'Ingreso de agua de lluvia bajo el anillo anular por junta sellante agrietada (corrosión soil-side acelerada)',
      'Socavación de talud o fisuración del concreto por sobrecarga hidrostática o sismo',
      'Obstrucción de drenajes de dique o válvulas de descarga dejadas abiertas (riesgo ambiental)',
    ],
    scheduledOtCodes: ['P06', 'P11', 'RUT-M01', 'CBM-PC'],
    complementaryMaintenances: [
      'CMP-01: Inspección y limpieza de drenajes del dique, verificación de cierre y candado en válvulas de drenaje tras cada lluvia (NFPA 30)',
      'CMP-02: Resellado perimetral con mástico poliuretánico/bituminoso entre chapa anular y anillo de concreto para evitar filtración de agua bajo el fondo',
      'Nivelación topográfica de control (Estación Total en 8–16 puntos) cada 12–24 meses en servicio para monitorear asentamientos',
    ],
    inspectionAndAcceptance:
      'Asentamiento dentro de límites API 653 Anexo B (B.3); junta anillo-fondo 100% hermética sin grietas; cubeto impermeable y válvulas de drenaje cerradas con sello de control.',
    metrologyAndTools:
      'Estación Total calibrada (precisión ≤ 1 mm), nivel óptico, escuadra de inspección, galgas de grietas y equipo de inyección epóxica/sellador.',
    criticalSparesAndMaterials:
      'Sellador elastomérico resistente a hidrocarburos/UV, mortero estructural sin retracción, arena lavada seca/asfalto para colchón de base, geomembrana HDPE.',
  },
  {
    id: 'comp-fondo',
    code: 'SUB-02',
    systemGroup: 'Sistema 100 · Tanques Atmosféricos',
    mmProgramCodes: ['MEC-02', 'MEC-05', 'MPD-02'],
    name: 'Fondo del Tanque, Chapa Anular y Zona Crítica (3")',
    category: 'Tanque / Estructura',
    criticality: 'Crítica',
    isoClauses: ['6.1', '7.1.5', '8.4', '8.5.1', '8.6'],
    applicableStandards: 'API 653 Sec. 4.4, 6.4, 9.10 · API RP 652 · ASME Sec. V y IX · NACE SP0188',
    subcomponents: [
      'Planchas centrales de fondo traslapadas (1/4" nominal típico)',
      'Chapa anular perimetral soldada a tope con plancha de respaldo',
      'Zona Crítica (franja interna de 3" / 75 mm desde borde interno de pared + unión pared-fondo)',
      'Sumidero de drenaje (sump) y placas de apoyo de patas de techo flotante',
      'Revestimiento interno epóxico fenólico / reforzado con fibra de vidrio (API 652)',
    ],
    failureModes: [
      'Corrosión inferior (soil-side) por humedad atrapada o falla de protección catódica',
      'Corrosión por picaduras (pitting) en fase acuosa ácida/salina (top-side) y bajo sedimentos/borras',
      'Agrietamiento por fatiga en unión T pared-fondo debido a asentamiento diferencial o ciclos térmicos',
      'Falla prematura de recubrimiento por granallado deficiente, polvo residual o poros (pinholes)',
    ],
    scheduledOtCodes: ['P04', 'P07', 'P09', 'P11', 'P12', 'P18', 'P19', 'P20', 'P21', 'P22'],
    complementaryMaintenances: [
      'CMP-03: Drenaje periódico de agua decantada en fondo (water draw-off) y monitoreo de sedimentos/sulfatorreductores para reducir corrosión microbiológica (MIC)',
      'Seguimiento anual de tasa de corrosión proyectada (MRT = t_actual - Cr·años ≥ 0.100" sin revestimiento ó ≥ 0.050" con revestimiento API 652)',
    ],
    inspectionAndAcceptance:
      'MFL 100% + confirmación UT A-Scan; MRT dentro de norma API 653 Sec. 4.4; Vacuum Box 5–8 PSI sin burbujas en 100% soldaduras; SSPC-SP10 (perfil 2.5–3.5 mils); DFT 12–16 mils; Holiday Test 0 fallas.',
    metrologyAndTools:
      'Escáner MFL + placa patrón, medidor UT A-Scan/B-Scan, galga de picaduras, horno E7018, cinta Testex + micrómetro, sicrómetro, PosiTector 6000, Holiday detector, caja de vacío.',
    criticalSparesAndMaterials:
      'Planchas ASTM A36 / A283 Gr. C / A516 Gr. 70 con MTR 3.1, electrodos AWS E6010 / E7018 certificados, abrasivo libre de sílice, sistema epóxico fenólico altos sólidos, solución jabonosa sin haluros.',
  },
  {
    id: 'comp-envolvente',
    code: 'SUB-03',
    systemGroup: 'Sistema 100 · Tanques Atmosféricos',
    mmProgramCodes: ['MEC-02', 'MEC-05', 'MPD-02'],
    name: 'Envolvente Cilíndrica (Virolas 1..N), Costuras y Zona Interfaz',
    category: 'Tanque / Estructura',
    criticality: 'Crítica',
    isoClauses: ['5.1.2', '7.1.5', '8.4', '8.5.1', '8.6'],
    applicableStandards: 'API 653 Sec. 4.3, 5, 9.2–9.8 · ASME Sec. V, VIII y IX · SSPC-SP10 / PA2',
    subcomponents: [
      'Virola #1 (inferior de mayor espesor) hasta virola superior y anillo de coronamiento (top angle / wind girder)',
      'Soldaduras verticales (juntas longitudinales a tope) y circunferenciales',
      'Placas de desgaste y zona de interfaz líquido-vapor',
      'Sistema de pintura exterior anticorrosiva y acabado reflectivo poliuretano alifático',
    ],
    failureModes: [
      'Adelgazamiento general o localizado por debajo de t_min (Sec. 4.3.3) en virola 1 o interfaz líquido-vapor',
      'Riesgo de fractura frágil en aceros antiguos ante descenso brusco de temperatura en prueba hidrostática (Sec. 5)',
      'Distorsiones geométricas (peaking en soldaduras verticales, banding en horizontales, pérdida de verticalidad > 1/100 H)',
      'Delaminación de pintura exterior y corrosión bajo aislamiento o en soldaduras de filete',
    ],
    scheduledOtCodes: ['P06', 'P08', 'P09', 'P13', 'P18', 'P19', 'P20', 'P21'],
    complementaryMaintenances: [
      'CMP-04: Campaña de medición UT en servicio en estaciones CML fijas de los 4 cuadrantes cardinales cada 2–5 años según vida remanente (API 653 Sec. 6.3.3)',
      'Retoque preventivo puntual (spot repair) de recubrimiento exterior ante daños mecánicos o ampollamiento localizado para evitar avance de picaduras',
    ],
    inspectionAndAcceptance:
      't_actual ≥ t_min en todas las virolas; insertos con esquinas R ≥ 6" y separación Fig. 9.1; RT/PAUT 100% en costuras verticales nuevas y uniones T; verticalidad ≤ 1/100 H (máx. 5"); DFT exterior poliuretano 6–8 mils.',
    metrologyAndTools:
      'Medidor UT eco-a-eco con bloque escalonado, equipo RT / PAUT Phased Array, regla de 36" (banding) y plantilla curva de 36" (peaking), plomada óptica/Estación Total, pirómetro IR.',
    criticalSparesAndMaterials:
      'Planchas roladas ASTM A516 Gr. 70 / A36 con MTR 3.1, aporte ER70S-2 / E7018, imprimante epóxico rico en zinc, capa intermedia epóxica y esmalte poliuretano alifático.',
  },
  {
    id: 'comp-techo',
    code: 'SUB-04',
    systemGroup: 'Sistema 100 · Tanques Atmosféricos',
    mmProgramCodes: ['MEC-01', 'ELE-01'],
    name: 'Techo Flotante, Pontones, Patas de Soporte y Sellos Anulares',
    category: 'Tanque / Estructura',
    criticality: 'Crítica',
    isoClauses: ['4.1 (Clima)', '6.1', '8.5.1', '8.6', '10.2'],
    applicableStandards: 'API 650 Anexo C y H · API 653 Sec. 6 y 9.11 · NFPA 11 / 30',
    subcomponents: [
      'Cubierta central del techo flotante y compartimientos estancos de pontones perimetrales',
      'Sello primario (zapata mecánica + cortina de Viton/Uretano) y sello secundario limpiador (wiper)',
      'Patas soporte telescópicas (operación alta/baja), camisas guía y pines de bloqueo',
      'Sistema de drenaje pluvial del techo: sumidero con válvula check y tubería articulada (swivel joints) o manguera coflexip',
      'Escalera rodante autoajustable, rieles de rodadura, poste antirrotación y shunts de puesta a tierra del techo',
    ],
    failureModes: [
      'Hundimiento parcial o inclinación del techo por filtración de producto en pontones o drenaje pluvial tapado/roto durante lluvias intensas',
      'Pérdida de estanqueidad en sellos primarios/secundarios (brechas > 1/8" o 1/2") aumentando emisiones VOC y riesgo de incendio en borde anular',
      'Trabamiento de patas soporte o rotura de shunts eléctricos de puesta a tierra (riesgo de descarga por rayo)',
      'Fuga en juntas giratorias (swivel joints) del drenaje articulado contaminando agua pluvial o perdiendo producto',
    ],
    scheduledOtCodes: ['P10', 'P13', 'P15', 'P16', 'RUT-M01'],
    complementaryMaintenances: [
      'CMP-05: Inspección mensual de flotabilidad, nivelación visual del techo, verificación de ausencia de líquido dentro de pontones y apertura controlada del drenaje pluvial en piso después de lluvias',
      'Lubricación de ruedas/bisagras de escalera rodante y verificación de continuidad de los shunts de puesta a tierra techo-pared (mínimo cada 3 metros según NFPA 780)',
    ],
    inspectionAndAcceptance:
      'Pontones estancos sin caída a 2–3 PSI x 15 min; galga de 1/8" y 1/2" conforme en 100% del perímetro de sellos; drenaje articulado probado a 50 PSI x 60 min sin fugas y movimiento suave en todo el recorrido.',
    metrologyAndTools:
      'Manómetro patrón 0–15 PSI (resolución 0.1 PSI), bomba y manómetro 0–100 PSI certificado, nivel láser rotativo, galgas API (1/8", 1/2", 1-1/2"), explosímetro.',
    criticalSparesAndMaterials:
      'Kits de sello primario zapata/Viton y sello secundario UV, flejes/tornillería AISI 316, kits de rodamientos/sellos para swivel joints, tubería 4" Sch 80 ASTM A106 Gr. B, empacaduras de tapas de pontón.',
  },
  {
    id: 'comp-accesorios',
    code: 'SUB-05',
    systemGroup: 'Sistema 100 · Tanques Atmosféricos',
    mmProgramCodes: ['MEC-01', 'MEC-02', 'MEC-05'],
    name: 'Boquillas, Manholes, Escaleras Helicoidales, Plataformas y Válvulas P-V',
    category: 'Tanque / Estructura',
    criticality: 'Alta',
    isoClauses: ['7.1.3', '8.5.1', '8.5.4', '8.6'],
    applicableStandards: 'API 653 Sec. 9.9 · API 650 · API Std 2000 · ASME B16.5 / PCC-1 · OSHA 1910',
    subcomponents: [
      'Boquillas de succión, descarga, drenaje, instrumentación y placas de refuerzo (repads) con agujero testigo 1/4" NPT',
      'Manholes de pared (24"/36") y techo, puertas de limpieza (cleanout doors) y bocas de aforo',
      'Válvulas de Presión y Vacío (P-V), venteos de emergencia y arrestallamas (flame arresters)',
      'Escaleras helicoidales, peldaños grating antideslizantes, barandas (1.07 m), rodapiés y plataformas superiores',
    ],
    failureModes: [
      'Corrosión por rendija (crevice corrosion) en placas repad sin sello o en cuellos de boquillas',
      'Caras de bridas picadas o torque desigual causando goteo de hidrocarburo en uniones bridadas',
      'Obstrucción por parafina/óxido o pegado de platos en válvulas P-V y celdas de arrestallamas (riesgo de sobrepresión o colapso por vacío)',
      'Peldaños grating sueltos o barandas corroídas comprometiendo seguridad de acceso en altura',
    ],
    scheduledOtCodes: ['P01', 'P03', 'P14', 'P23', 'RUT-M01'],
    complementaryMaintenances: [
      'CMP-06: Desmontaje semestral/anual, limpieza ultrasónica o con solvente de celdas de arrestallamas y calibración en banco de válvulas P-V según API 2000 (verificando apertura presión/vacío y asiento hermético)',
      'Inspección trimestral de apriete en bridas críticas, integridad de barandas/escaleras y estado de bocas de aforo auto-cerrables',
    ],
    inspectionAndAcceptance:
      'Prueba neumática de placas repad a 15 PSI con jabonadura sin burbujas; MT/PT en soldadura cuello-pared; torque cruzado ASME PCC-1 en 100% bridas y manholes; platos P-V operando sin trabamiento dentro de ±5% del tarado.',
    metrologyAndTools:
      'Torquímetros calibrados, banco móvil de prueba de válvulas P-V, manómetro/vacuómetro columna de agua/PSI, kit MT/PT, calibrador de filetes.',
    criticalSparesAndMaterials:
      'Bridas ASME B16.5 Weld Neck, placas repad con orificio testigo, empacaduras espirometálicas SS316/grafito, espárragos ASTM A193 B7 / A194 2H, rejilla grating galvanizada, empacaduras Viton para P-V.',
  },
  {
    id: 'comp-rotativos',
    code: 'SUB-06',
    systemGroup: 'Sistema 200 · STAA y Auxiliares',
    mmProgramCodes: ['MEC-03', 'ELE-02', 'MPD-01'],
    name: 'Equipos Rotativos: Bombas de Trasiego / SCI, Sellos y Motores',
    category: 'Equipos Rotativos y Eléctricos',
    criticality: 'Crítica',
    isoClauses: ['6.1', '7.1.3', '7.1.5', '9.1', '10.2'],
    applicableStandards: 'ISO 10816-3 / ISO 20816 · API 610 · API 682 · NFPA 25 · NEMA MG-1',
    subcomponents: [
      'Bombas centrífugas de trasiego de producto, bombas de desplazamiento positivo y bombas auxiliares de achique / AODD',
      'Motobombas diésel y electrobombas del Sistema Contra Incendios (SCI) + bomba Jockey',
      'Sellos mecánicos simples/dobles (API 682, planes 11/52/53), acoples flexibles y recipientes amortiguadores',
      'Rodamientos lado acople/libre, cajas de grasa/aceite, impulsores y anillos de desgaste',
      'Motores eléctricos NEMA Premium / IEC Ex d, variadores de frecuencia (VFD), arrancadores suaves (Soft Starters) y cajas de conexión',
    ],
    failureModes: [
      'Desalineación eje motor-bomba o desbalanceo generando vibración alta (Zona C/D ISO 10816-3) y rotura prematura de rodamientos',
      'Fuga en sello mecánico por cavitación, operación en seco o desgaste de caras (riesgo de incendio/LEL)',
      'Degradación de lubricante (contaminación por agua o exceso/falta de grasa) causando sobrecalentamiento de rodamientos',
      'Degradación de aislamiento en bobinados del motor eléctrico o falla de arranque de motobomba diésel SCI',
    ],
    scheduledOtCodes: ['P02', 'CBM-VIB', 'CBM-IRT'],
    complementaryMaintenances: [
      'CMP-07: Rutina mensual/trimestral de análisis de vibraciones FFT triaxial, ultrasonido acústico en rodamientos y relubricación controlada por emboladas con grasa EP-2 (ISO 10816-3)',
      'CMP-08: Prueba semanal de arranque automático/manual de motobombas SCI (30 min diésel / 10 min eléctrica según NFPA 25) con registro de presión de descarga, baterías y combustible',
      'CMP-09: Mantenimiento preventivo semestral/anual de motores eléctricos: limpieza de aletas, verificación de resistencia de aislamiento (Megger ≥ 100 MΩ), torque en borneras y alineación láser de ejes (≤ 0.05 mm)',
    ],
    inspectionAndAcceptance:
      'Vibración global < 4.5 mm/s RMS (Zona A/B ISO 10816-3); desalineación angular/paralela dentro de tolerancia láser API 610; sellos mecánicos sin goteo; índice de polarización eléctrica PI ≥ 2.0.',
    metrologyAndTools:
      'Analizador de vibraciones FFT triaxial Ex, alineador láser de ejes, detector ultrasónico acústico, engrasadora calibrada, megóhmetro 1000V, tacómetro óptico.',
    criticalSparesAndMaterials:
      'Sellos mecánicos de cartucho API 682, kits de rodamientos SKF/FAG certificados, acoples flexibles/elastómeros, lainas calibradas inox, grasa compleja de litio EP-2, filtros/aceite motor diésel SCI.',
  },
  {
    id: 'comp-electrico-cp',
    code: 'SUB-07',
    systemGroup: 'Sistema 100 · Tanques Atmosféricos',
    mmProgramCodes: ['ELE-01', 'ELE-02', 'MPD-01'],
    name: 'Sistema Eléctrico (CCM/VFD), Puesta a Tierra, Pararrayos y Protección Catódica',
    category: 'Equipos Rotativos y Eléctricos',
    criticality: 'Crítica',
    isoClauses: ['4.1', '7.1.3', '7.1.5', '8.5.1', '9.1'],
    applicableStandards: 'ISO 18434-1 · NFPA 70B · NETA MTS · NACE SP0169 · API RP 651 · NFPA 780',
    subcomponents: [
      'Centros de Control de Motores (CCM), interruptores principales, contactores, relés térmicos/diferenciales, VFD, Soft Starters y bancos de condensadores',
      'Transformadores-rectificadores de Protección Catódica por corriente impresa, cajas de unión y lecho de ánodos',
      'Estaciones de monitoreo y electrodos de referencia permanentes/portátiles Cu/CuSO₄',
      'Malla perimetral de puesta a tierra del tanque, conexiones exotérmicas, pararrayos, shunts de techo y luminarias Clase I Div. 1 y 2',
    ],
    failureModes: [
      'Puntos calientes en bornes, barras o contactores flojos en CCM (ΔT > 15 °C) con riesgo de arco eléctrico e incendio',
      'Subprotección catódica (potencial > -850 mV vs Cu/CuSO₄) dejando fondo expuesto a corrosión acelerada del suelo',
      'Sobreprotección catódica (potencial < -1200 mV) provocando desprendimiento catódico de revestimientos cercanos o fragilización',
      'Aumento de resistencia de puesta a tierra (> 5 Ω) por corrosión de conectores o suelo seco (riesgo ante descargas atmosféricas)',
    ],
    scheduledOtCodes: ['P01', 'CBM-IRT', 'CBM-PC'],
    complementaryMaintenances: [
      'CMP-10: Termografía infrarroja trimestral/semestral en CCM bajo carga ≥ 40% (ISO 18434-1) y limpieza dieléctrica/reapriete anual en parada eléctrica programada con protocolo LOTO y EPP Arc-Flash',
      'CMP-11: Lectura mensual de voltaje/amperaje en rectificadores de Protección Catódica y levantamiento semestral de potenciales ON/OFF Cu/CuSO₄ en 8 puntos por tanque + medición anual de malla de tierra (< 5 Ω)',
    ],
    inspectionAndAcceptance:
      'ΔT entre fases en CCM < 10 °C (NETA MTS); potencial estructura-suelo entre -850 mV y -1200 mV vs Cu/CuSO₄ (NACE SP0169); resistencia de puesta a tierra < 5 Ω (NFPA 780).',
    metrologyAndTools:
      'Cámara termográfica IR (≥ 320×240 px) calibrada, pinza amperimétrica True-RMS, multímetro ≥ 10 MΩ, electrodo Cu/CuSO₄ saturado, telurómetro digital 3/4 polos.',
    criticalSparesAndMaterials:
      'Contactores, relés de sobrecarga y fusibles de respaldo, diodos/puentes rectificadores CP, ánodos de sacrificio/titanio MMO, conectores bimetálicos y moldes exotérmicos, grasa conductiva antioxidante.',
  },
  {
    id: 'comp-sci-inst',
    code: 'SUB-08',
    systemGroup: 'Sistema 300 · Red SCI y Control',
    mmProgramCodes: ['SCI-01', 'INS-01'],
    name: 'Sistema Contra Incendios (SCI), Instrumentación (API 2350) y Seguridad',
    category: 'Seguridad y Control',
    criticality: 'Crítica',
    isoClauses: ['4.2', '6.1', '7.1.5', '8.2', '8.6'],
    applicableStandards: 'NFPA 11 / 15 / 25 · API RP 2350 · IEC 61511 · ISA-5.1 · OSHA 1910.147 · API 2015',
    subcomponents: [
      'Cámaras de espuma (foam makers) con vidrio frangible borosilicato, tanques concentrado AFFF/AR-AFFF y proporcionadores Venturi o presión balanceada',
      'Anillos de enfriamiento con boquillas aspersoras de bronce, válvulas de diluvio y monitores oscilantes',
      'Detectores ópticos de llama UV/IR triple espectro, lazo detección térmica lineal, fusibles neumáticos, presostatos en cascada y panel central F&G',
      'Medidores automáticos de nivel ATG (radar), transmisores RTD Pt100, presión diferencial dP, alarmas LAHH independientes (API RP 2350) y válvulas motorizadas MOV en SCADA/PLC',
      'Puntos de aislamiento LOTO, estaciones de monitoreo atmosférico y detectores fijos de gas LEL/H₂S en dique',
    ],
    failureModes: [
      'Boquillas aspersoras obstruidas por óxido/insectos o discos frangibles fisurados permitiendo ingreso de vapores al cabezal de espuma',
      'Descalibración o deriva de transmisores de nivel/radar ATG generando riesgo crítico de sobrellenado del tanque',
      'Falla de válvula de diluvio, proporcionador o lazo de detección F&G impidiendo respuesta automática en emergencia',
      'Sensores de gas LEL/H₂S fuera de calibración comprometiendo alertas tempranas en operación',
    ],
    scheduledOtCodes: ['P01', 'P05', 'P17', 'P23', 'RUT-SCI01', 'RUT-INS01'],
    complementaryMaintenances: [
      'CMP-12: Verificación trimestral y prueba funcional semestral/anual de lazos ATG, alarma independiente LAHH + cierre MOV (API RP 2350) y calibración/bump-test mensual de detectores fijos de gas',
      'Inspección semanal de motobombas SCI (NFPA 25), revisión mensual de cámaras de espuma y prueba anual de concentrado espumógeno y flujo Pitot',
    ],
    inspectionAndAcceptance:
      'Discos frangibles calibrados (15–25 PSI); 100% boquillas despejadas; prueba hidrostática y Pitot SCI ≥ 65% presión a 150% caudal; contraste ATG vs aforo ≤ ±3 mm y disparo LAHH/MOV 100% operativo.',
    metrologyAndTools:
      'Manómetros calibrados 0–300 PSI, cinta métrica de aforo certificada ±3 mm (API MPMS), tubo Pitot, refractómetro AFFF, comunicador HART, cilindros de gas patrón LEL/H₂S/O₂/CO.',
    criticalSparesAndMaterials:
      'Discos de ruptura de vidrio borosilicato calibrados, concentrado AFFF/AR-AFFF, boquillas aspersoras de bronce, filtros canasta SCI, empacaduras cámaras de espuma, sensores catalíticos/electroquímicos.',
  },
  {
    id: 'comp-staa-separadores',
    code: 'SUB-09',
    systemGroup: 'Sistema 200 · STAA y Auxiliares',
    mmProgramCodes: ['MEC-04', 'INS-02'],
    name: 'Sistema de Tratamiento de Aguas Aceitosas (STAA), Separadores API/CPI/DAF y PLC',
    category: 'Sistemas Auxiliares',
    criticality: 'Alta',
    isoClauses: ['4.1', '6.1', '7.1.5', '8.5.1', '9.1'],
    applicableStandards: 'API Publ. 421 · ASME Sec. VIII Div. 1 · ISA-5.1 · IEC 61511 · SSPC-SP10',
    subcomponents: [
      'Separadores gravimétricos API, paquetes de placas coalescentes inclinadas (CPI) y celdas de flotación por aire disuelto (DAF)',
      'Desnatadores (skimmers) rotativos, rasquetas de fondo/superficie y recipientes presurizados ASME Sec. VIII',
      'Bombas centrífugas y de desplazamiento positivo para trasiego de lodos, natas y agua tratada',
      'Analizadores en línea Oil-in-Water (fluorescencia UV/IR), transmisores pH/ORP, turbidímetros y caudalímetros electromagnéticos/ultrasónicos',
      'Transmisores de presión diferencial (dP) en filtros, lazos de control PID y PLC redundante con respaldo de programa',
    ],
    failureModes: [
      'Taponamiento de placas coalescentes CPI o boquillas saturadoras DAF por incrustaciones, sólidos y crudo pesado',
      'Desincronización o atasco de cadenas/rasquetas en skimmers generando arrastre de hidrocarburo al efluente (> 10–15 ppm)',
      'Ensuciamiento de celda óptica en analizador Oil-in-Water o electrodo pH generando falsas lecturas ambientales',
      'Pérdida de sintonización PID o corrupción de lógica en PLC afectando balance hidráulico del STAA',
    ],
    scheduledOtCodes: ['P04', 'RUT-STAA'],
    complementaryMaintenances: [
      'CMP-13: Limpieza mensual/trimestral de placas coalescentes CPI, ajuste de skimmers rotativos, despresurización de boquillas DAF y calibración cero/span de analizadores Oil-in-Water y pH/ORP',
      'CMP-14: Ajuste de lazos de control PID (4–20 mA) y respaldo completo encriptado de lógica PLC y pantallas HMI',
    ],
    inspectionAndAcceptance:
      'Efluente tratada dentro de límite ambiental (< 10–15 ppm Oil-in-Water); placas coalescentes 100% despejadas; error de lazos 4–20 mA y analizadores < 1% F.S. tras contraste con laboratorio.',
    metrologyAndTools:
      'Calibrador multifunción mA/HART, soluciones buffer certificadas pH 4/7/10, turbidímetro patrón, kit toma de muestras ambientales y software de respaldo PLC/HMI.',
    criticalSparesAndMaterials:
      'Paquetes de placas coalescentes PP/FRP, cuchillas y cadenas de skimmers, boquillas saturadoras DAF, electrodos pH/ORP, lámparas UV/celdas analizadoras, fusibles e interfaces I/O PLC.',
  },
  {
    id: 'comp-aire-hpu',
    code: 'SUB-10',
    systemGroup: 'Sistema 200 · STAA y Auxiliares',
    mmProgramCodes: ['HID-01', 'INS-02'],
    name: 'Sistema de Aire de Instrumentos, Válvulas Neumáticas y Unidades Hidráulicas (HPU)',
    category: 'Sistemas Auxiliares',
    criticality: 'Alta',
    isoClauses: ['7.1.3', '7.1.5', '8.5.1', '8.5.4', '9.1'],
    applicableStandards: 'ISA-7.0.01 · ISO 8573-1 · ISO 4406 · ISO 3722 · ASME Sec. VIII',
    subcomponents: [
      'Compresores de aire tipo tornillo libre de aceite y post-enfriadores',
      'Secadores regenerativos de aire por adsorción (desecante) y tanques pulmón ASME Sec. VIII',
      'Unidades de acondicionamiento FRL (Filtro, Regulador, Lubricador), líneas de distribución y válvulas de control neumáticas con posicionadores electroneumáticos',
      'Unidades Hidráulicas de Potencia (HPU), acumulador de vejiga, filtros de retorno de alta presión y actuadores electrohidráulicos de compuertas y válvulas MOV/ESDV',
    ],
    failureModes: [
      'Presencia de humedad o condensado en red de aire de instrumentos (> -40 °C punto de rocío) bloqueando posicionadores',
      'Contaminación del fluido hidráulico HPU por partículas o agua (> ISO 4406 18/16/13) causando agarrotamiento de servoválvulas',
      'Saturación de elementos filtrantes (dP > 2.5 bar) o pérdida de precarga de nitrógeno en acumuladores HPU',
      'Fugas de aire en racores/diafragmas elevando ciclos de carga de compresores y degradando tiempo de cierre ESDV',
    ],
    scheduledOtCodes: ['P01', 'P23', 'RUT-HID01'],
    complementaryMaintenances: [
      'CMP-14: Purga semanal de trampas de condensado y tanques pulmón, control mensual de punto de rocío (≤ -40 °C), muestreo trimestral/semestral de aceite HPU (ISO 4406 18/16/13) y prueba de carrera 0–100% en actuadores',
    ],
    inspectionAndAcceptance:
      'Presión aire de instrumentos estable 6.0–7.0 bar; punto de rocío ≤ -40 °C; limpieza aceite hidráulico ≤ ISO 4406 18/16/13 con agua < 200 ppm; dP filtros < 2.5 bar; carrera actuadores suave sin histéresis > 1%.',
    metrologyAndTools:
      'Higrómetro portátil de punto de rocío, manómetros digitales de precisión, kit de muestreo limpio ISO 3722, detector ultrasónico de fugas de aire, comunicador HART.',
    criticalSparesAndMaterials:
      'Cartuchos coalescentes y desecante de alúmina activada, filtros hidráulicos 5–10 µm, kits de sellos Viton/Buna-N para actuadores y FRL, aceite hidráulico ISO VG 46 antidesgaste.',
  },
];

export const COMPLEMENTARY_MAINTENANCE_TASKS: ComplementaryMaintenanceTask[] = [
  {
    id: 'cmp-01',
    code: 'CMP-01',
    mmProgramCode: 'MEC-02',
    componentId: 'comp-cimentacion',
    componentName: 'Cimentación y Dique',
    title: 'Limpieza de Drenajes del Dique y Control de Válvulas de Achique Post-Lluvia',
    modality: 'Preventivo',
    frequency: 'Mensual y Post-Lluvia',
    isoClause: '4.1 / 8.5.1',
    norma: 'NFPA 30 · API 653',
    scopeAndProcedure:
      'Retirar sedimentos, maleza y desechos en canaletas del cubeto; verificar ausencia de iridiscencia de hidrocarburos antes de autorizar drenaje controlado y asegurar válvula cerrada con precinto/candado al finalizar.',
    acceptanceCriteria: 'Cubeto libre de agua estancada e hidrocarburos; válvula de drenaje cerrada y precintada.',
    responsible: 'Operador de Área + Supervisor SIAHO',
    requiredInstruments: 'Kit detector de trazas de hidrocarburo / papel indicador, candados de control',
  },
  {
    id: 'cmp-02',
    code: 'CMP-02',
    mmProgramCode: 'MEC-02',
    componentId: 'comp-cimentacion',
    componentName: 'Anillo de Concreto y Fondo',
    title: 'Inspección y Resellado de Junta Bituminosa Anillo-Chapa Anular + Control Topográfico',
    modality: 'Preventivo',
    frequency: 'Semestral / Anual',
    isoClause: '4.1 / 7.1.3',
    norma: 'API 653 Anexo B',
    scopeAndProcedure:
      'Limpiar junta perimetral entre proyección del fondo y anillo de concreto, retirar sellador cuarteado y aplicar mástico elastomérico impermeable; ejecutar nivelación óptica en 8 puntos de referencia.',
    acceptanceCriteria: 'Junta 100% sellada sin filtración pluvial; asentamiento diferencial dentro de API 653 B.3.',
    responsible: 'Inspector Civil / Topógrafo + Cuadrilla Mantenimiento',
    requiredInstruments: 'Estación Total / Nivel óptico calibrado, raspadores antichispa, pistola calafateo',
  },
  {
    id: 'cmp-03',
    code: 'CMP-03',
    mmProgramCode: 'MEC-01',
    componentId: 'comp-fondo',
    componentName: 'Fondo del Tanque',
    title: 'Drenaje Controlado de Agua Decantada (Water Draw-Off) y Control Corrosión Interna',
    modality: 'Preventivo',
    frequency: 'Semanal / Quincenal',
    isoClause: '6.1 / 8.5.1',
    norma: 'API 653 Sec. 4.4 · NACE',
    scopeAndProcedure:
      'Purgar fase acuosa acumulada en el sumidero de fondo hacia sistema cerrado de tratamiento para evitar formación de celdas de corrosión ácida o bacterias sulfatorreductoras (MIC); muestrear pH y cloruros trimestralmente.',
    acceptanceCriteria: 'Mínima fase acuosa libre en fondo; muestras pH 6.0–8.5 registradas en bitácora.',
    responsible: 'Operador de Tanques + Laboratorio de Corrosión',
    requiredInstruments: 'Válvula de purga con hombre muerto, medidor portátil de pH/conductividad',
  },
  {
    id: 'cmp-04',
    code: 'CMP-04',
    mmProgramCode: 'MPD-02',
    componentId: 'comp-envolvente',
    componentName: 'Envolvente Cilíndrica',
    title: 'Campaña UT en Servicio sobre Puntos CML y Retoque Anticorrosivo Exterior',
    modality: 'Predictivo',
    frequency: 'Anual / Bienal (según Cr)',
    isoClause: '7.1.5 / 9.1',
    norma: 'API 653 Sec. 6.3.3 · SSPC',
    scopeAndProcedure:
      'Medir espesores ultrasónicos en servicio en estaciones CML permanentes de todas las virolas y recalcular tasa de corrosión; ejecutar limpieza manual SSPC-SP2/SP3 y retoque epóxico-poliuretano en daños mecánicos de pintura.',
    acceptanceCriteria: 'Lecturas t_actual > t_min; variación histórica documentada; película exterior íntegra sin óxido activo.',
    responsible: 'Inspector NDT Nivel II + Pintor Industrial',
    requiredInstruments: 'Medidor UT eco-a-eco calibrado, bloque patrón escalonado, PosiTector DFT',
  },
  {
    id: 'cmp-05',
    code: 'CMP-05',
    mmProgramCode: 'MEC-01 / ELE-01',
    componentId: 'comp-techo',
    componentName: 'Techo Flotante y Sellos',
    title: 'Verificación de Flotabilidad, Drenaje de Cubierta, Escalera Rodante y Shunts Eléctricos',
    modality: 'Preventivo',
    frequency: 'Mensual y Post-Lluvia',
    isoClause: '4.1 / 8.5.1',
    norma: 'API 650 Anexo H · NFPA 780',
    scopeAndProcedure:
      'Inspeccionar nivelación del techo y presencia de líquido dentro de compartimientos de pontón; drenar agua de lluvia desde cubierta verificando válvula check; lubricar ejes de escalera rodante y comprobar continuidad de shunts techo-pared.',
    acceptanceCriteria: 'Pontones secos; cubierta sin empozamiento; escalera desliza sin trabas; continuidad eléctrica de shunts.',
    responsible: 'Inspector API 653 / Operador + Técnico Mecánico',
    requiredInstruments: 'Explosímetro multigas, llave de inspección de tapas de pontón, multímetro Ex',
  },
  {
    id: 'cmp-06',
    code: 'CMP-06',
    mmProgramCode: 'MEC-02',
    componentId: 'comp-accesorios',
    componentName: 'Válvulas P-V y Arrestallamas',
    title: 'Limpieza de Celdas Arrestallamas y Calibración en Banco de Válvulas Presión-Vacío',
    modality: 'Preventivo',
    frequency: 'Semestral',
    isoClause: '7.1.5 / 8.5.1',
    norma: 'API Std 2000 · NFPA 30',
    scopeAndProcedure:
      'Desmontar bajo permiso LOTO, limpiar rejillas del arrestallamas eliminando gomas y óxido, inspeccionar diafragmas/asientos de Viton de la válvula P-V y calibrar presión de apertura/cierre en banco de prueba.',
    acceptanceCriteria: 'Celdas 100% despejadas; apertura P-V dentro de ±5% del set nominal sin fuga previa al tarado.',
    responsible: 'Técnico Instrumentista / Mecánico + Inspector QA/QC',
    requiredInstruments: 'Banco móvil de calibración P-V, manómetro/vacuómetro certificado, kit limpieza',
  },
  {
    id: 'cmp-07',
    code: 'CMP-07',
    mmProgramCode: 'MEC-03 / MPD-01',
    componentId: 'comp-rotativos',
    componentName: 'Bombas de Trasiego y SCI',
    title: 'Programa Predictivo de Vibraciones FFT, Ultrasonido y Tribología/Relubricación',
    modality: 'Predictivo',
    frequency: 'Mensual / Trimestral',
    isoClause: '7.1.5 / 9.1 / 10.2',
    norma: 'ISO 10816-3 / 20816 · API 610',
    scopeAndProcedure:
      'Recolectar espectros FFT triaxiales (H, V, Axial) y lecturas de ultrasonido en cajas de rodamientos; verificar estado de aceite en mirilla o re-engrasar rodamientos con dosis medida EP-2; inspeccionar ausencia de goteo en sellos mecánicos.',
    acceptanceCriteria: 'Vibración ≤ 4.5 mm/s RMS (Zona A/B); temperatura caja rodamientos < 70 °C; sello mecánico seco.',
    responsible: 'Analista Vibraciones Nivel II + Mecánico Equipos Rotativos',
    requiredInstruments: 'Colector FFT triaxial Ex, detector ultrasónico, pirómetro IR, engrasadora calibrada',
  },
  {
    id: 'cmp-08',
    code: 'CMP-08',
    mmProgramCode: 'SCI-01',
    componentId: 'comp-rotativos',
    componentName: 'Motobombas Sistema Contra Incendio',
    title: 'Prueba Operativa Semanal de Arranque y Prueba Anual de Curva Caudal-Presión SCI',
    modality: 'Preventivo',
    frequency: 'Semanal / Anual',
    isoClause: '6.1 / 8.5.1 / 9.1',
    norma: 'NFPA 25 · NFPA 20',
    scopeAndProcedure:
      'Arranque semanal sin flujo (30 min motor diésel / 10 min eléctrico) verificando presión aceite, refrigerante, cargadores de baterías, nivel combustible y presión de arranque automático; prueba anual al 100% y 150% de caudal nominal.',
    acceptanceCriteria: 'Arranque automático < 10 s; curva hidráulica dentro de ≥ 95% de placa de fábrica.',
    responsible: 'Operador SCI + Técnico Mecánico Equipos Rotativos',
    requiredInstruments: 'Manómetros calibrados, tubo Pitot / caudalímetro ultrasónico, tacómetro, hidrómetro baterías',
  },
  {
    id: 'cmp-09',
    code: 'CMP-09',
    mmProgramCode: 'MEC-03 / ELE-02',
    componentId: 'comp-rotativos',
    componentName: 'Motores Eléctricos y Acoples',
    title: 'Alineación Láser de Ejes, Megger de Aislamiento y Limpieza de Motores Ex d',
    modality: 'Preventivo',
    frequency: 'Semestral / Anual',
    isoClause: '7.1.3 / 7.1.5 / 8.5.1',
    norma: 'NEMA MG-1 · IEEE 43 · API 610',
    scopeAndProcedure:
      'Bajo bloqueo LOTO, limpiar carcasa y ventilador, medir resistencia de aislamiento (Megger 1000V) e índice de polarización (PI), revisar holgura de elastómero de acople y verificar/corregir alineación láser con lainas inox.',
    acceptanceCriteria: 'Resistencia aislamiento ≥ 100 MΩ y PI ≥ 2.0; desalineación láser ≤ 0.05 mm paralela y ≤ 0.05 mm/100 mm angular.',
    responsible: 'Electricista Industrial + Mecánico Rotativo',
    requiredInstruments: 'Megóhmetro digital certificado, alineador láser de ejes, comparador de carátula',
  },
  {
    id: 'cmp-10',
    code: 'CMP-10',
    mmProgramCode: 'ELE-02 / MPD-01',
    componentId: 'comp-electrico-cp',
    componentName: 'Tableros CCM y Fuerza',
    title: 'Termografía Infrarroja bajo Carga y Mantenimiento Eléctrico Preventivo en CCM',
    modality: 'Predictivo',
    frequency: 'Trimestral (IR) / Anual (CCM)',
    isoClause: '7.1.5 / 8.5.1 / 10.2',
    norma: 'ISO 18434-1 · NFPA 70B · NETA MTS',
    scopeAndProcedure:
      'Inspección termográfica trimestral sobre barras, interruptores y contactores de bombas de crudo/SCI con carga ≥ 40%; mantenimiento anual sin tensión (LOTO + EPP Arc-Flash) para aspirado dieléctrico, prueba de disparo de relés y torqueo de bornes.',
    acceptanceCriteria: 'ΔT < 10 °C entre fases (ΔT > 15 °C genera orden preventiva programada inmediata); 100% bornes torqueados.',
    responsible: 'Termógrafo Nivel I/II + Electricista Alta/Baja Tensión',
    requiredInstruments: 'Cámara termográfica IR ≥ 320×240 px, pinza amperimétrica, torquímetro aislado 1000V',
  },
  {
    id: 'cmp-11',
    code: 'CMP-11',
    mmProgramCode: 'ELE-01',
    componentId: 'comp-electrico-cp',
    componentName: 'Protección Catódica y Tierra',
    title: 'Monitoreo Mensual de Rectificador, Potenciales Cu/CuSO₄ y Malla de Tierra',
    modality: 'Predictivo',
    frequency: 'Mensual / Semestral / Anual',
    isoClause: '4.1 / 7.1.5 / 9.1',
    norma: 'NACE SP0169 · API RP 651 · NFPA 780',
    scopeAndProcedure:
      'Registrar mensualmente Vdc/Idc del rectificador; medir semestralmente potencial ON/Instant OFF con electrodo Cu/CuSO₄ en 8 puntos del anillo; medir resistencia de malla de puesta a tierra (< 5 Ω) y continuidad de shunts.',
    acceptanceCriteria: 'Potencial entre -850 mV y -1200 mV vs Cu/CuSO₄; resistencia de puesta a tierra < 5.0 Ω.',
    responsible: 'Especialista Corrosión / Electricista',
    requiredInstruments: 'Multímetro ≥ 10 MΩ, electrodo Cu/CuSO₄ saturado, telurómetro digital 3/4 polos',
  },
  {
    id: 'cmp-12',
    code: 'CMP-12',
    mmProgramCode: 'INS-01 / SCI-01',
    componentId: 'comp-sci-inst',
    componentName: 'Instrumentación API 2350 y Gas',
    title: 'Contraste Radar ATG (±3 mm), Proof Test LAHH + Cierre MOV y Sensores LEL',
    modality: 'Preventivo',
    frequency: 'Mensual (ATG/Gas) / Semestral (LAHH)',
    isoClause: '6.1 / 7.1.5 / 8.6',
    norma: 'API RP 2350 · API MPMS · IEC 61511 · ISA-5.1',
    scopeAndProcedure:
      'Comparar lectura de transmisor radar ATG contra cinta de aforo manual certificada (±3 mm) y ajustar vía HART; ejecutar Proof Test semestral del interruptor independiente LAHH (bypass controlado) verificando alarma en sala de control y cierre automático de válvulas motorizadas MOV; calibrar/bump-test mensual de detectores LEL/H₂S.',
    acceptanceCriteria: 'Diferencia ATG vs aforo ≤ ±3 mm; disparo LAHH y cierre MOV 100% operativo; error LEL/H₂S ≤ ±2% F.S.',
    responsible: 'Instrumentista Senior + Operaciones + SIAHO',
    requiredInstruments: 'Cinta aforo certificada API MPMS, comunicador HART, calibrador de lazo mA, gas patrón',
  },
  {
    id: 'cmp-13',
    code: 'CMP-13',
    mmProgramCode: 'MEC-04 / INS-02',
    componentId: 'comp-staa-separadores',
    componentName: 'STAA (Separadores API / CPI / DAF)',
    title: 'Limpieza de Placas Coalescentes, Skimmers, Boquillas DAF y Calibración Oil-in-Water/pH',
    modality: 'Preventivo',
    frequency: 'Mensual / Trimestral',
    isoClause: '4.1 / 7.1.5 / 8.5.1',
    norma: 'API Publ. 421 · ASME Sec. VIII · ISA-5.1',
    scopeAndProcedure:
      'Drenar lodos pesados de tolvas inferiores, extraer paquetes coalescentes CPI para lavado a baja presión, revisar tensión de cadenas/rasquetas en skimmers rotativos, despresurizar y limpiar boquillas saturadoras DAF; limpiar celdas ópticas y calibrar cero/span de analizadores Oil-in-Water (UV/IR) y sondas pH/ORP.',
    acceptanceCriteria: 'Placas y boquillas 100% despejadas; hidrocarburo en efluente < 10–15 ppm; analizadores contrastados < 1% F.S.',
    responsible: 'Mecánico STAA + Instrumentista de Procesos',
    requiredInstruments: 'Hidrolavadora industrial, soluciones buffer pH 4/7/10, turbidímetro portátil, comunicador HART',
  },
  {
    id: 'cmp-14',
    code: 'CMP-14',
    mmProgramCode: 'HID-01 / INS-02',
    componentId: 'comp-aire-hpu',
    componentName: 'Aire Instrumentos, HPU y PLC',
    title: 'Purga de Aire (S), Análisis Aceite HPU (ISO 4406), Actuadores, Lazos PID y Respaldo PLC',
    modality: 'Preventivo',
    frequency: 'Semanal (Purga) / Trimestral-Semestral (HPU/PLC)',
    isoClause: '7.1.3 / 7.1.5 / 7.5',
    norma: 'ISO 8573-1 · ISO 4406 · ISO 3722 · IEC 61511',
    scopeAndProcedure:
      'Purgar semanalmente trampas de condensado y tanques pulmón verificando presión 6.0–7.0 bar y punto de rocío ≤ -40 °C; muestrear aceite hidráulico HPU bajo ISO 3722 (conteo ISO 4406 18/16/13 y dP filtros < 2.5 bar); inyectar señales simuladas 4–20 mA a posicionadores verificando carrera 0–100% (histéresis < 1%) y generar respaldo encriptado de PLC/HMI.',
    acceptanceCriteria: 'Punto de rocío ≤ -40 °C; limpieza aceite HPU ≤ 18/16/13; histéresis actuadores < 1%; backup PLC verificado.',
    responsible: 'Instrumentista / Técnico Hidráulico + Especialista Control',
    requiredInstruments: 'Higrómetro punto de rocío, kit muestreo ISO 3722, calibrador multifunción mA/HART, estación programación PLC',
  },
];

export const METROLOGY_REQUIREMENTS: MetrologyEquipmentSpec[] = [
  {
    instrument: 'Escáner MFL de Fondo (Magnetic Flux Leakage)',
    controlledActivity: 'Escaneo 100% de láminas de piso (P07)',
    calibrationFrequency: 'Anual + Verificación diaria con placa patrón',
    referenceStandard: 'API 653 Sec. 6.4 / ASTM E570',
    acceptanceTolerance: 'Detección ≥ 20% pérdida de espesor en placa patrón',
    isoClause: '7.1.5.1 / 7.1.5.2',
  },
  {
    instrument: 'Medidor / Detector Ultrasónico UT A-Scan y Phased Array',
    controlledActivity: 'Espesores en pared, techo y verificación MFL (P07, P08, CMP-04)',
    calibrationFrequency: 'Anual + Calibración 2 puntos pre-jornada',
    referenceStandard: 'ASME Sec. V Art. 4 y 5 / ASTM E797',
    acceptanceTolerance: '± 0.1 mm sobre bloque escalonado ASTM A36 certificado',
    isoClause: '7.1.5.1 / 8.5.1',
  },
  {
    instrument: 'Explosímetro Multigas (O₂, LEL, H₂S, CO, PID)',
    controlledActivity: 'Certificación Espacio Confinado y Trabajos en Caliente (P01–P24)',
    calibrationFrequency: 'Calibración cada 180 días + Bump-Test diario',
    referenceStandard: 'API 2015 / NFPA 326 / OSHA 1910.146',
    acceptanceTolerance: 'O₂ 20.9% ±0.2%, LEL 0%, respuesta bump-test < 30 s',
    isoClause: '7.1.4 / 7.1.5',
  },
  {
    instrument: 'Manómetros y Vacuómetros (Vacuum Box / Hidrostática / Pontones)',
    controlledActivity: 'Pruebas de pontones (P10), drenaje (P16), repads (P14) y Vacuum Box (P22)',
    calibrationFrequency: 'Cada 6 meses con certificado trazable',
    referenceStandard: 'API 650 Sec. 7.3.3 / ASME B40.100',
    acceptanceTolerance: 'Exactitud ≤ ±1% fondo de escala (resolución 0.1 PSI en pontones)',
    isoClause: '7.1.5.2 / 8.6',
  },
  {
    instrument: 'Sicrómetro / Termohigrómetro y Medidores Testex / PosiTector DFT / Holiday',
    controlledActivity: 'Sand Blasting SSPC-SP10 y Revestimiento Epóxico (P18–P21)',
    calibrationFrequency: 'Anual + Láminas patrón DFT en sitio',
    referenceStandard: 'ASTM D4417 / SSPC-PA2 / NACE SP0188',
    acceptanceTolerance: 'Chapa ≥ +3 °C sobre punto de rocío; DFT 12–16 mils; Holiday 67.5V / 100V/mil',
    isoClause: '7.1.4 / 7.1.5 / 8.5.1',
  },
  {
    instrument: 'Torquímetros Manuales e Hidráulicos',
    controlledActivity: 'Cegado LOTO (P01), cierre de manholes y bridas ASME (P23)',
    calibrationFrequency: 'Anual o cada 5,000 ciclos',
    referenceStandard: 'ASME PCC-1 / ISO 6789',
    acceptanceTolerance: '± 3% a ± 4% del torque objetivo cruzado',
    isoClause: '7.1.5 / 8.5.1',
  },
  {
    instrument: 'Cámara Termográfica IR, Colector FFT y Telurómetro / Cu-CuSO₄',
    controlledActivity: 'Rutinas Predictivas CBM en CCM, Bombas y Protección Catódica (CBM-IRT, CBM-VIB, CBM-PC)',
    calibrationFrequency: 'Anual con certificado trazable',
    referenceStandard: 'ISO 18434-1 / ISO 10816-3 / NACE SP0169',
    acceptanceTolerance: 'IR ±2 °C o 2%; FFT ±2% amplitud; Multímetro ≥ 10 MΩ; Tierra < 5.0 Ω',
    isoClause: '7.1.5 / 9.1',
  },
  {
    instrument: 'Comunicador HART, Calibrador Multifunción mA y Cinta Aforo API MPMS',
    controlledActivity: 'Contraste ATG radar, prueba LAHH/MOV y calibración Oil-in-Water/pH/PID (INS-01, INS-02, P23)',
    calibrationFrequency: 'Anual con certificado trazable',
    referenceStandard: 'API RP 2350 / API MPMS / IEC 61511 / ISA-5.1',
    acceptanceTolerance: 'Contraste ATG ≤ ±3 mm; Error lazo 4–20 mA < 1% F.S.',
    isoClause: '7.1.5 / 8.5.1',
  },
  {
    instrument: 'Higrómetro Punto de Rocío, Kit Muestreo ISO 3722, Refractómetro AFFF y Tubo Pitot',
    controlledActivity: 'Control Aire Instrumentos, aceite HPU y pruebas de flujo/espuma SCI (HID-01, SCI-01, P17)',
    calibrationFrequency: 'Semestral / Anual con certificado trazable',
    referenceStandard: 'ISO 8573-1 / ISO 4406 / ISO 3722 / NFPA 11 & 25',
    acceptanceTolerance: 'Punto rocío ≤ -40 °C; Aceite ISO 18/16/13; Presión Pitot ≥ 65% a 150% flujo',
    isoClause: '7.1.5 / 8.6',
  },
  {
    instrument: 'Detector Ultrasónico Heterodino Aerotransportado',
    controlledActivity: 'Detección temprana de fugas de aire comprimido/vacío, válvulas pasantes y descargas parciales (MPD)',
    calibrationFrequency: 'Anual con certificado trazable',
    referenceStandard: 'ASTM E1002 / ISO 18436-8',
    acceptanceTolerance: 'Sensibilidad ≥ 35–40 kHz sin saturación ambiental; verificación acústica comparativa',
    isoClause: '7.1.5 / 9.1',
  },
];

export const FREQUENCY_NOMENCLATURE_MM001: FrequencyNomenclatureSpec[] = [
  { code: 'S', label: 'Semanal', interval: 'Cada 7 días', description: 'Arranque motobombas SCI (NFPA 25) y purga de aire de instrumentos.' },
  { code: 'M', label: 'Mensual', interval: 'Cada 30 días', description: 'Sellos/pontones en tanques, bombas trasiego, STAA, ATG, vibraciones FFT.' },
  { code: 'T', label: 'Trimestral', interval: 'Cada 90 días', description: 'Topografía/DFT, placas STAA, termografía IRT en CCM, shunts y mallas.' },
  { code: 'SM', label: 'Semestral', interval: 'Cada 180 días', description: 'Alineación láser, potenciales Cu/CuSO₄ ON/OFF, Proof Test LAHH API 2350, aceite HPU.' },
  { code: 'A', label: 'Anual', interval: 'Cada 365 días', description: 'Megger CCM, backup PLC, prueba caudal Pitot y espumógeno SCI, UT en servicio.' },
  { code: 'PM', label: 'Parada Mayor', interval: '5–10 años', description: 'Rehabilitación integral fuera de servicio API 653 (MFL 100%, Vacuum Box, SSPC-SP10).' },
];

export const MASTER_ANNUAL_MATRIX_MM001: MasterAnnualMatrixRow[] = [
  {
    code: 'MEC-01',
    sistemaEquipo: 'Tanques Guatire (T-23-01 a T-23-08)',
    disciplina: 'Mecánica',
    actividad: 'Inspección sellos techo flotante, pontones y drenajes',
    months: ['M', 'M', 'M/T', 'M', 'M', 'M/T', 'M', 'M', 'M/T', 'M', 'M', 'M/T'],
    sopId: 'sop-3-1',
    linkedOtCodes: ['RUT-M01', 'P10', 'P15', 'P16'],
    linkedComplementaryCodes: ['CMP-03', 'CMP-05'],
  },
  {
    code: 'MEC-02',
    sistemaEquipo: 'Tanques (Cuerpo / Piso / Anillo)',
    disciplina: 'Mecánica',
    actividad: 'Topografía asentamiento, pintura (DFT) y válvulas PVV',
    months: ['—', '—', 'T', '—', '—', 'T', '—', '—', 'T', '—', '—', 'T/A'],
    sopId: 'sop-3-1',
    linkedOtCodes: ['P06', 'P18', 'P19', 'P20'],
    linkedComplementaryCodes: ['CMP-01', 'CMP-02', 'CMP-06'],
  },
  {
    code: 'MEC-03',
    sistemaEquipo: 'Bombas Trasiego y STAA',
    disciplina: 'Mecánica',
    actividad: 'Sellos mecánicos, lubricación y alineación láser',
    months: ['M', 'M', 'M', 'M', 'M', 'SM', 'M', 'M', 'M', 'M', 'M', 'SM/A'],
    sopId: 'sop-3-3',
    linkedOtCodes: ['P02', 'CBM-VIB'],
    linkedComplementaryCodes: ['CMP-07', 'CMP-09'],
  },
  {
    code: 'MEC-04',
    sistemaEquipo: 'Separadores API / CPI / DAF',
    disciplina: 'Mecánica',
    actividad: 'Limpieza placas coalescentes, skimmers y tolvas de lodos',
    months: ['M', 'M', 'M/T', 'M', 'M', 'M/T', 'M', 'M', 'M/T', 'M', 'M', 'M/T'],
    sopId: 'sop-3-3',
    linkedOtCodes: ['RUT-STAA', 'P04'],
    linkedComplementaryCodes: ['CMP-13'],
  },
  {
    code: 'ELE-01',
    sistemaEquipo: 'Techo Flotante y Catódica',
    disciplina: 'Eléctrica',
    actividad: 'Continuidad shunts, puesta a tierra y potenciales Cu/CuSO₄',
    months: ['—', '—', 'T', '—', '—', 'T/SM', '—', '—', 'T', '—', '—', 'T/SM'],
    sopId: 'sop-3-4',
    linkedOtCodes: ['CBM-PC'],
    linkedComplementaryCodes: ['CMP-05', 'CMP-11'],
  },
  {
    code: 'ELE-02',
    sistemaEquipo: 'Motores, VFD y Tableros CCM',
    disciplina: 'Eléctrica',
    actividad: 'Filtros VFD, torque bornes, Megger 1000 VDC e índice IP',
    months: ['—', '—', 'T', '—', '—', 'T', '—', '—', 'T', '—', '—', 'T/A'],
    sopId: 'sop-3-4',
    linkedOtCodes: ['CBM-IRT'],
    linkedComplementaryCodes: ['CMP-09', 'CMP-10'],
  },
  {
    code: 'INS-01',
    sistemaEquipo: 'Radares ATG, LAHH y MOV',
    disciplina: 'Instrumentación',
    actividad: 'Contraste aforo manual (±3 mm) y Proof Test API RP 2350',
    months: ['M', 'M', 'M', 'M', 'M', 'SM', 'M', 'M', 'M', 'M', 'M', 'SM/A'],
    sopId: 'sop-3-5',
    linkedOtCodes: ['RUT-INS01', 'P23'],
    linkedComplementaryCodes: ['CMP-12'],
  },
  {
    code: 'INS-02',
    sistemaEquipo: 'Analizadores STAA y PLC',
    disciplina: 'Instrumentación',
    actividad: 'Calibración Oil-in-Water/pH, lazos PID 4–20 mA y backup PLC',
    months: ['M', 'M', 'M/T', 'M', 'M', 'M/T', 'M', 'M', 'M/T', 'M', 'M', 'M/T/A'],
    sopId: 'sop-3-5',
    linkedOtCodes: ['RUT-STAA', 'P04'],
    linkedComplementaryCodes: ['CMP-13', 'CMP-14'],
  },
  {
    code: 'HID-01',
    sistemaEquipo: 'Aire Instrumentos y HPU',
    disciplina: 'Neumát./Hidr.',
    actividad: 'Purga aire (S), punto rocío ≤ -40 °C, análisis aceite HPU y actuadores',
    months: ['S/M', 'S/M', 'S/T', 'S/M', 'S/M', 'S/SM', 'S/M', 'S/M', 'S/T', 'S/M', 'S/M', 'S/SM'],
    sopId: 'sop-3-6',
    linkedOtCodes: ['RUT-HID01', 'P01', 'P23'],
    linkedComplementaryCodes: ['CMP-14'],
  },
  {
    code: 'SCI-01',
    sistemaEquipo: 'Bombas SCI y Cámaras Espuma',
    disciplina: 'Seguridad/Hidr.',
    actividad: 'Arranque motobomba (S), cámaras espuma, espumógeno y flujo Pitot',
    months: ['S/M', 'S/M', 'S/T', 'S/M', 'S/M', 'S/T', 'S/M', 'S/M', 'S/T', 'S/M', 'S/M', 'S/T/A'],
    sopId: 'sop-3-6',
    linkedOtCodes: ['RUT-SCI01', 'P17'],
    linkedComplementaryCodes: ['CMP-08', 'CMP-12'],
  },
  {
    code: 'MPD-01',
    sistemaEquipo: 'Equipos Rotativos y CCM',
    disciplina: 'Predictivo',
    actividad: 'Vibraciones FFT triaxial (M) y Termografía IR bajo carga (T)',
    months: ['M', 'M', 'M/T', 'M', 'M', 'M/T', 'M', 'M', 'M/T', 'M', 'M', 'M/T'],
    sopId: 'sop-3-3',
    linkedOtCodes: ['CBM-VIB', 'CBM-IRT'],
    linkedComplementaryCodes: ['CMP-07', 'CMP-10'],
  },
  {
    code: 'MPD-02',
    sistemaEquipo: 'Tanques y Tuberías (Envolvente/Fondo)',
    disciplina: 'Predictivo NDT',
    actividad: 'Ultrasonido espesores UT en servicio (A) y escaneo MFL 100% (PM)',
    months: ['—', '—', '—', '—', '—', 'A', '—', '—', '—', '—', '—', 'PM'],
    sopId: 'sop-3-2',
    linkedOtCodes: ['P07', 'P08', 'P09'],
    linkedComplementaryCodes: ['CMP-04'],
  },
];

export const OPERATING_PROCEDURES_MM001: OperatingProcedureMmSpec[] = [
  {
    id: 'sop-3-1',
    sectionNum: '3.1',
    programCodes: 'MEC-01 / MEC-02',
    title: 'Inspección de Tanques Atmosféricos y Techo Flotante en Servicio (API 653)',
    norma: 'API 653 · API 650 Anexo C/H · API Std 2000 · API RP 2003',
    systemScope: 'Sistema 100 · Tanques T-23-01 a T-23-08 (Planta Guatire)',
    toolsAndEquipment: [
      'Explosímetro multigas calibrado (LEL, O₂, H₂S, CO)',
      'Galga pasa/no pasa API de 1/8" (3 mm) y 1/2" (12.7 mm)',
      'Estación total topográfica y nivel óptico',
      'Medidor magnético de espesores DFT (SSPC-PA2)',
      'Herramientas antichispa Bronce-Berilio',
    ],
    steps: [
      {
        stepTitle: '1. Habilitación',
        detail:
          'Emitir Permiso de Trabajo en Altura/Área Clasificada. Verificar LEL = 0% y H₂S < 1 ppm en boca de visita del techo. Restringir acceso con vientos > 40 km/h o tormentas eléctricas (API RP 2003).',
      },
      {
        stepTitle: '2. Inspección de Sellos Perimetrales',
        detail:
          'Medir holgura (luz) entre el sello secundario/primario y la pared. Criterio de rechazo: brecha > 3 mm (1/8 pulgada) en más del 5% de la circunferencia.',
      },
      {
        stepTitle: '3. Flotabilidad y Pontones',
        detail:
          'Destapar bocas de inspección de los pontones (con herramienta antichispa) para detectar presencia de hidrocarburo o agua (indicio de fisura en mamparo).',
      },
      {
        stepTitle: '4. Drenaje de Techo y Escalera Rodante',
        detail:
          'Comprobar operación suave de la válvula de drenaje de emergencia, ausencia de bloqueos y lubricar los rieles y rodamientos de la escalera rodante.',
      },
      {
        stepTitle: '5. Válvulas de Presión y Vacío (PVV) y Arrestallamas',
        detail:
          'Desmontar el conjunto arrestallamas, limpiar celdas metálicas con solvente dieléctrico/desengrasante, inspeccionar empaquetaduras de Viton/PTFE y verificar el desplazamiento libre de los platos de calibración (API 2000).',
      },
      {
        stepTitle: '6. Topografía y Recubrimiento',
        detail:
          'Ejecutar nivelación óptica alrededor de la chapa anular (cada 9 metros) para evaluar asentamiento diferencial (API 653 Anexo B) y medir espesor de pintura exterior (DFT mínimo ≥ 250 µm).',
      },
    ],
    linkedOtCodes: ['RUT-M01', 'P06', 'P10', 'P15', 'P16', 'P18'],
    linkedSubsystemIds: ['comp-cimentacion', 'comp-techo', 'comp-accesorios'],
  },
  {
    id: 'sop-3-2',
    sectionNum: '3.2',
    programCodes: 'MEC-05 (Parada Mayor)',
    title: 'Rehabilitación Integral de Tanques Fuera de Servicio (T-23-01 a T-23-08)',
    norma: 'API 653 · API 2015 / 2016 · ASME Sec. V/IX · SSPC-SP10 · NACE SP0188',
    systemScope: 'Sistema 100 · Parada Mayor Programada (5–10 años)',
    toolsAndEquipment: [
      'Equipo de mapeo magnético MFL (Magnetic Flux Leakage)',
      'Equipo de Ultrasonido (UT) A-Scan y Phased Array (PAUT)',
      'Bomba de vacío y Caja de Vacío (Vacuum Box)',
      'Compresores, tolvas de granallado abrasivo y Holiday Detector',
      'Máquinas de soldar inversoras y hornos para electrodos E7018',
    ],
    steps: [
      {
        stepTitle: '1. Aislamiento, Drenaje y Desgasificación',
        detail:
          'Ejecutar trasiego total, aislar tuberías mediante cegado con bridas ciegas (blinding) y aplicar bloqueo LOTO. Abrir manholes, instalar extractores neumáticos Venturi, remover borras/lodos y certificar atmósfera respirable (LEL = 0%, O₂ = 20.9%) bajo API 2015.',
      },
      {
        stepTitle: '2. Limpieza y Preparación Superficial',
        detail:
          'Efectuar limpieza con chorro abrasivo (sandblasting/gritblasting) en fondo y primer anillo hasta grado metal casi blanco (SSPC-SP10) con perfil de anclaje 50–75 µm verificado con cinta Testex.',
      },
      {
        stepTitle: '3. Ensayos No Destructivos (END) Avanzados',
        detail:
          'Aplicar escaneo MFL al 100% del fondo para identificar corrosión bajo chapa (soil-side); confirmar anomalías con UT. Inspeccionar soldadura pared-fondo mediante partículas magnéticas (MT) y medir espesores de todas las virolas por UT.',
      },
      {
        stepTitle: '4. Reparación Estructural y Pruebas',
        detail:
          'Instalar placas de parche (con esquinas redondeadas R ≥ 50 mm / ≥ 6" en insertos) o reemplazo de chapa anular siguiendo WPS/PQR calificados ASME Sec. IX. Probar el 100% de las soldaduras del fondo con Caja de Vacío (presión diferencial 3–5 psi durante ≥ 10 s y solución jabonosa).',
      },
      {
        stepTitle: '5. Revestimiento Interno y Prueba de Continuidad',
        detail:
          'Aplicar sistema epóxico fenólico dentro de ventana ≤ 4 h post-granallado (HR < 85%, chapa ≥ +3 °C sobre punto de rocío). Tras curado, ejecutar prueba de detección de porosidad Holiday Test a 100 V/mil (Cero fallas).',
      },
    ],
    linkedOtCodes: ['P01', 'P04', 'P07', 'P08', 'P09', 'P11', 'P12', 'P18', 'P19', 'P20', 'P21', 'P22'],
    linkedSubsystemIds: ['comp-fondo', 'comp-envolvente'],
  },
  {
    id: 'sop-3-3',
    sectionNum: '3.3',
    programCodes: 'MEC-03 / MEC-04',
    title: 'Mantenimiento de Bombas de Trasiego y Separadores API / CPI / DAF',
    norma: 'API 610 · API 682 · ISO 10816-3 · API Publ. 421',
    systemScope: 'Sistema 200 · Bombas de Trasiego, Lodos/Natas y STAA',
    toolsAndEquipment: [
      'Alineador láser de ejes (precisión ±0.001 mm)',
      'Comparador de carátula y galgas de espesores',
      'Hidrolavadora de alta presión para placas CPI',
      'Analizador de vibraciones portátil y pistola engrasadora calibrada',
    ],
    steps: [
      {
        stepTitle: '1. Desenergización LOTO y Desbloqueo',
        detail:
          'Aislar válvulas de succión y descarga, drenar carcasa hacia drenaje cerrado aceitoso, aplicar candado y tarjeta LOTO en el interruptor del CCM (comprobación de energía cero).',
      },
      {
        stepTitle: '2. Intervención de Sello Mecánico y Rodamientos',
        detail:
          'Desmontar acople, medir juego axial/radial del eje (máx. 0.05 mm), inspeccionar caras de carburo de silicio/grafito del sello mecánico API 682, limpiar líneas de plan de lavado (Plan 11/52/53) y verificar nivel/calidad de aceite lubricante ISO VG.',
      },
      {
        stepTitle: '3. Alineación Láser',
        detail:
          'Acoplar eje motor-bomba corrigiendo pata coja (soft foot) y ajustar con lainas calibradas de acero inoxidable hasta lograr desvío paralelo ≤ 0.05 mm y angular ≤ 0.05 mm/100 mm.',
      },
      {
        stepTitle: '4. Mantenimiento de Separadores STAA (API / CPI / DAF)',
        detail:
          'Drenar lodos pesados de las tolvas inferiores, extraer paquetes de placas coalescentes CPI y lavar con hidrolavadora a baja presión. Revisar tensión de cadenas y rasquetas de skimmers rotativos, y despresurizar/limpiar boquillas de saturación de aire en celda DAF.',
      },
    ],
    linkedOtCodes: ['RUT-STAA', 'P02', 'P04', 'CBM-VIB'],
    linkedSubsystemIds: ['comp-rotativos', 'comp-staa-separadores'],
  },
  {
    id: 'sop-3-4',
    sectionNum: '3.4',
    programCodes: 'ELE-01 / ELE-02',
    title: 'Mantenimiento Eléctrico, Puesta a Tierra y Protección Catódica',
    norma: 'NACE SP0169 · NFPA 70B · NFPA 780 · NETA MTS · IEEE 43',
    systemScope: 'Sistemas 100 / 200 · Techo Flotante, Catódica, Motores, VFD y CCM',
    toolsAndEquipment: [
      'Telurómetro digital de 4 picas y pinza amperimétrica de tierra',
      'Voltímetro de alta impedancia (≥ 10 MΩ) y electrodo Cu/CuSO₄',
      'Megóhmetro digital (500 / 1000 / 5000 VDC)',
      'Cámara termográfica infrarroja y torquímetro aislado 1000V',
    ],
    steps: [
      {
        stepTitle: '1. Puesta a Tierra y Shunts de Techo Flotante',
        detail:
          'Limpiar terminales de acero inoxidable de los shunts de derivación del techo flotante y reemplazar los rotos o sulfatados. Medir resistencia de malla de tierra por método caída de potencial (criterio de aceptación < 5.0 Ω).',
      },
      {
        stepTitle: '2. Protección Catódica (NACE SP0169)',
        detail:
          'Medir potencial estructura-suelo alrededor del perímetro del tanque con electrodo de referencia Cu/CuSO₄ en condiciones ON e Instant OFF. Verificar que se mantenga entre -850 mV y -1200 mV. Ajustar tap del rectificador si hay desviación.',
      },
      {
        stepTitle: '3. Tableros CCM, VFD y Soft Starters',
        detail:
          'Con permiso LOTO y EPP Arc-Flash, aspirar polvo conductivo, reemplazar filtros de ventilación de gabinetes VFD, reapretar bornes de potencia con torquímetro calibrado según fabricante y verificar relés de falla a tierra.',
      },
      {
        stepTitle: '4. Prueba de Aislamiento (Megger)',
        detail:
          'Desconectar motor del VFD/contactor, aplicar tensión de prueba 1000 VDC durante 1 minuto y 10 minutos para calcular Índice de Polarización (IP). Criterio: Resistencia > 100 MΩ e IP ≥ 2.0.',
      },
    ],
    linkedOtCodes: ['CBM-IRT', 'CBM-PC'],
    linkedSubsystemIds: ['comp-techo', 'comp-rotativos', 'comp-electrico-cp'],
  },
  {
    id: 'sop-3-5',
    sectionNum: '3.5',
    programCodes: 'INS-01 / INS-02',
    title: 'Instrumentación Industrial, Telemetría API 2350 y Analizadores STAA',
    norma: 'API RP 2350 · IEC 61511 · ISA-5.1 · API MPMS',
    systemScope: 'Sistemas 100 / 200 · Radares ATG, LAHH, MOV, Analizadores y PLC',
    toolsAndEquipment: [
      'Comunicador de campo HART / Fieldbus',
      'Calibrador multifunción de procesos (mA, V, Ohm, RTD)',
      'Cinta de aforo manual certificada (API MPMS) y pasta detectora de agua/producto',
      'Soluciones buffer certificadas (pH 4, 7, 10) y estándares de turbidez / hidrocarburo',
    ],
    steps: [
      {
        stepTitle: '1. Contraste de Medición de Nivel (Radar ATG)',
        detail:
          'Realizar aforo manual por boca de sondeo respetando 30 minutos de reposo post-bombeo (control estático API RP 2003). Comparar contra lectura del radar en sala de control; tolerancia máxima ±3 mm. Ajustar offset vía HART si excede el límite.',
      },
      {
        stepTitle: '2. Prueba Funcional LAHH (API RP 2350)',
        detail:
          'Poner lazo en bypass controlado con autorización de Jefe de Turno, simular físicamente o mediante elevación de flotador/test electrónico la señal de Nivel Alto-Alto y verificar activación de alarma sonora/visual en SCADA y cierre automático de válvulas MOV.',
      },
      {
        stepTitle: '3. Analizadores Ambientales del STAA',
        detail:
          'Limpiar celda óptica de medición del analizador Oil-in-Water (ultrasónica o solvente no agresivo), reemplazar membranas/electrolito de sondas de pH/ORP y calibrar cero y span contra muestra certificada de laboratorio.',
      },
      {
        stepTitle: '4. Lazos PID y Respaldo de Control',
        detail:
          'Inyectar señales simuladas 4–20 mA hacia posicionadores de válvulas neumáticas verificando carrera 0–100% sin histéresis (> 1%). Generar respaldo completo encriptado de lógica PLC y pantallas HMI.',
      },
    ],
    linkedOtCodes: ['RUT-INS01', 'RUT-STAA', 'P23', 'P04'],
    linkedSubsystemIds: ['comp-sci-inst', 'comp-staa-separadores', 'comp-aire-hpu'],
  },
  {
    id: 'sop-3-6',
    sectionNum: '3.6',
    programCodes: 'HID-01 / SCI-01',
    title: 'Sistemas Neumáticos, Hidráulicos (HPU) y Red Contra Incendio (NFPA 25)',
    norma: 'NFPA 11 / 15 / 25 · ISO 8573-1 · ISO 4406 · ISO 3722',
    systemScope: 'Sistemas 200 / 300 · Aire Instrumentos, HPU, Motobombas y Espuma SCI',
    toolsAndEquipment: [
      'Higrómetro portátil de punto de rocío',
      'Kit de muestreo limpio de aceite hidráulico (botellas certificadas ISO 3722)',
      'Refractómetro para concentrado de espuma AFFF',
      'Tubo Pitot y manómetros patrón con certificado vigente',
    ],
    steps: [
      {
        stepTitle: '1. Sistema de Aire de Instrumentos y HPU',
        detail:
          'Purgar trampas de condensado y tanques pulmón; verificar presión estable de red (6.0–7.0 bar) y punto de rocío ≤ -40 °C en salida de secadores. En unidades HPU, tomar muestra de fluido hidráulico para conteo de partículas (criterio ISO 4406: 18/16/13 y agua < 200 ppm) y reemplazar filtros si dP > 2.5 bar.',
      },
      {
        stepTitle: '2. Prueba Semanal de Motobomba Diésel SCI (NFPA 25)',
        detail:
          'Verificar nivel de combustible (≥ 75%), carga de baterías (2 bancos), calentador de camisas y aceite. Arrancar en modo automático por caída de presión simulada y mantener operando 30 min sin flujo monitoreando RPM, presión de descarga y temperatura de refrigerante.',
      },
      {
        stepTitle: '3. Cámaras de Espuma y Anillos de Enfriamiento',
        detail:
          'Inspeccionar integridad de sellos frangibles de vidrio en cámaras de espuma (evitar ingreso de vapores del tanque), retirar nidos/obstrucciones y ejecutar lavado de anillos de aspersión con agua limpia verificando patrón uniforme de cono.',
      },
      {
        stepTitle: '4. Prueba Anual de Flujo y Espumógeno',
        detail:
          'Realizar prueba anual de capacidad de bombas SCI al 100% y 150% de caudal nominal con tubo Pitot (presión residual ≥ 65% de la nominal) y enviar muestra de tanque de concentrado AFFF al laboratorio para verificar gravedad específica y pH.',
      },
    ],
    linkedOtCodes: ['RUT-SCI01', 'RUT-HID01', 'P17', 'P01', 'P23'],
    linkedSubsystemIds: ['comp-sci-inst', 'comp-aire-hpu', 'comp-rotativos'],
  },
];

export const MPD_NDT_PROGRAM_MM001: PredictiveNdtSpec[] = [
  {
    id: 'mpd-vib',
    mmCode: 'MPD-01',
    technique: 'Análisis de Vibraciones (FFT)',
    equipment: 'Bombas Trasiego, Compresores, Ventiladores',
    instrumentation: 'Colector triaxial con acelerómetros piezoeléctricos',
    frequency: 'Mensual',
    alarmCriteria: 'ISO 10816-3: Alerta > 4.5 mm/s RMS | Parada > 7.1 mm/s RMS',
    linkedOtCodes: ['CBM-VIB', 'P02'],
    linkedComplementaryCodes: ['CMP-07'],
  },
  {
    id: 'mpd-irt',
    mmCode: 'MPD-01',
    technique: 'Termografía Infrarroja (IRT)',
    equipment: 'CCM, VFD, Transformadores, Motores, Rodamientos',
    instrumentation: 'Cámara IR calibrada (≥ 320×240 px)',
    frequency: 'Trimestral',
    alarmCriteria: 'ΔT vs referencia: 10–20 °C (Programar) | > 40 °C (Parada Inmediata)',
    linkedOtCodes: ['CBM-IRT'],
    linkedComplementaryCodes: ['CMP-10'],
  },
  {
    id: 'mpd-ut',
    mmCode: 'MPD-02',
    technique: 'Ultrasonido Industrial (UT Espesores)',
    equipment: 'Pared de Tanques (Virolas 1..N) y Tuberías',
    instrumentation: 'Medidor UT con A-Scan y transductor dual',
    frequency: 'Anual (CML) / PM',
    alarmCriteria: 't_medido ≤ t_min calculado (API 653 Sec. 4.3.3)',
    linkedOtCodes: ['P08', 'P09'],
    linkedComplementaryCodes: ['CMP-04'],
  },
  {
    id: 'mpd-mfl',
    mmCode: 'MPD-02',
    technique: 'Escaneo Magnético de Piso (MFL)',
    equipment: 'Planchas de Fondo de Tanques (T-23-01 a T-23-08)',
    instrumentation: 'Escáner MFL + confirmación UT',
    frequency: 'Parada Mayor (5–10 años)',
    alarmCriteria: 'Pérdida > 20% espesor nominal o mínimo remanente < 2.5 mm (0.100")',
    linkedOtCodes: ['P07', 'P11'],
    linkedComplementaryCodes: ['CMP-03'],
  },
  {
    id: 'mpd-mt-pt',
    mmCode: 'MPD-02',
    technique: 'Partículas Magnéticas (MT) / Tintes (PT)',
    equipment: 'Soldadura pared-fondo, boquillas y costuras críticas',
    instrumentation: 'Yugo electromagnético AC/DC y kit contrastante',
    frequency: 'Parada Mayor y Reparaciones',
    alarmCriteria: 'ASME Sec. VIII Div. 1: Cero indicaciones lineales o grietas abiertas',
    linkedOtCodes: ['P09', 'P12', 'P14'],
    linkedComplementaryCodes: [],
  },
  {
    id: 'mpd-us-air',
    mmCode: 'HID-01 / MPD',
    technique: 'Ultrasonido Aerotransportado',
    equipment: 'Red Aire Instrumentos, Válvulas Pasantes, Descargas Parciales',
    instrumentation: 'Detector ultrasónico heterodino',
    frequency: 'Trimestral',
    alarmCriteria: 'Variación acústica > +6 dB sobre línea base del equipo',
    linkedOtCodes: ['RUT-HID01', 'P01', 'P23'],
    linkedComplementaryCodes: ['CMP-14'],
  },
];

export const EFFICIENCY_PILLARS: EfficiencyPillarSpec[] = [
  {
    id: 'pil-1',
    number: 'Pilar 01',
    title: 'Ingeniería de Confiabilidad (RCM / RBI / FMEA)',
    isoClause: 'ISO 9001:2026 Cláusula 6.1 y 10.1',
    summary:
      'Sustituir el mantenimiento reactivo por decisiones basadas en probabilidad y consecuencia de falla de cada componente.',
    practices: [
      'Aplicar Inspección Basada en Riesgo (RBI — API 653 Sec. 6.4.3) para definir intervalos internos de 10 a 20 años según tasa real de corrosión y presencia de RPB.',
      'Integrar monitoreo de condición (CBM: MFL, UT, Termografía, Vibraciones FFT, Protección Catódica) para detectar defectos en etapa incipiente de la curva P-F.',
      'Mantener la matriz FMEA viva por componente (fondo, sellos, bombas, CCM, SCI) priorizando acciones preventivas sobre modos de falla críticos.',
    ],
    impactMetrics: 'Reducción > 65% de reparaciones de emergencia no programadas',
  },
  {
    id: 'pil-2',
    number: 'Pilar 02',
    title: 'Planificación Fast-Tracking, Ruta Crítica y Control Pareto',
    isoClause: 'ISO 9001:2026 Cláusula 6.2 y 8.1',
    summary:
      'Sincronizar cuadrillas multi-especialidad entre los 8 tanques de Planta Guatire (desfase de 14 días) protegiendo holguras y horas-hombre.',
    practices: [
      'Ejecutar nivelación de recursos entre T-23-01, T-23-02, T-23-03, T-23-04, T-23-05, T-23-06, T-23-07 y T-23-08 para evitar cuellos de botella en equipos críticos (MFL, Sand Blasting, Soldadores 6G).',
      'Monitorear diariamente el sistema de alertas < 48 horas y desviaciones de HH (avance real vs. HH ejecutadas).',
      'Aplicar el Principio de Pareto (80/20) para concentrar supervisión sobre las 2–3 fases/especialidades de Zona A que concentran el mayor volumen de HH y riesgo.',
    ],
    impactMetrics: 'Cumplimiento de campaña de 163 días (8 tanques) con SPI ≥ 0.95',
  },
  {
    id: 'pil-3',
    number: 'Pilar 03',
    title: 'Aseguramiento de Calidad, Metrología y Cultura Ética',
    isoClause: 'ISO 9001:2026 Cláusula 5.1.2, 7.1.5 y 8.6',
    summary:
      'Garantizar que cada medición, soldadura y recubrimiento sea verificable, auditable e inmune a presiones de cronograma.',
    practices: [
      'Respetar sin excepción los Puntos de Espera (Hold Points): certificación libre de gases, mapeo MFL, WPS/PQR, SSPC-SP10, Holiday Test y Vacuum Box.',
      'Exigir trazabilidad documental MTR 3.1 en aceros, estampado único de soldadores ASME IX y calibración vigente de todo instrumento.',
      'Promover la cultura ética de calidad ISO 9001:2026: reportar hallazgos reales en campo (con testigos fotográficos por OT) para reparar de raíz y no maquillar indicadores.',
    ],
    impactMetrics: 'Tasa de rechazo de soldaduras ≤ 2% y Cero fugas al arranque',
  },
  {
    id: 'pil-4',
    number: 'Pilar 04',
    title: 'Cadena de Suministro Resiliente y Preservación de Materiales',
    isoClause: 'ISO 9001:2026 Cláusula 8.4 y 8.5.4',
    summary:
      'Evitar detenciones en frente de obra por falta de consumibles certificados o degradación por almacenamiento inadecuado.',
    practices: [
      'Mantener stock mínimo de seguridad de ítems de largo plazo (discos de ruptura SCI, sellos Viton API 650 Anexo H, placas ASTM A516 Gr. 70, rodamientos).',
      'Preservar electrodos bajo hidrógeno AWS E7018 en hornos a 120–150 °C y controlar fecha de caducidad de kits epóxicos/poliuretano.',
      'Aplicar control estricto FME (Exclusión de Materiales Extraños) desde la apertura hasta el cierre final de manholes.',
    ],
    impactMetrics: 'Cero horas muertas por desabastecimiento o reproceso por humedad',
  },
  {
    id: 'pil-5',
    number: 'Pilar 05',
    title: 'Seguridad de Procesos (SIAHO), LOTO y Resiliencia Climática',
    isoClause: 'ISO 9001:2026 Cláusula 4.1, 7.1.4 y 8.5.1',
    summary:
      'Ningún mantenimiento es eficiente si compromete la integridad humana, la contención ambiental o la continuidad ante eventos climáticos.',
    practices: [
      'Cegado positivo con raquetas certificadas, candados LOTO personales y monitoreo continuo multi-gas (LEL = 0%, O₂ 19.5–23.5%, H₂S < 10 ppm).',
      'Gestión ambiental trazable de borras petrolizadas, aguas aceitosas y abrasivo usado hasta disposición final certificada.',
      'Protección climática activa: deshumidificadores internos en granallado/pintura, monitoreo de punto de rocío y revisión preventiva de drenajes antes de lluvias.',
    ],
    impactMetrics: 'Índice de accidentalidad = 0 · Cero derrames ambientales',
  },
  {
    id: 'pil-6',
    number: 'Pilar 06',
    title: 'Digitalización Offline en Campo y Memoria Técnica As-Built',
    isoClause: 'ISO 9001:2026 Cláusula 7.1.6 y 7.5',
    summary:
      'Convertir la ejecución diaria en datos estructurados auditables incluso sin cobertura de red en zonas industriales.',
    practices: [
      'Operar el sistema SGM API 653 como PWA Offline (Service Worker + respaldo local) para consultar planos, formatos y PDFs normativos sin conexión.',
      'Anexar testigos fotográficos y de video georreferenciados por OT directamente desde dispositivos móviles de inspectores y supervisores.',
      'Consolidar automáticamente el Dossier As-Built e históricos CSV/PDF para retroalimentar el siguiente ciclo de vida de cada tanque.',
    ],
    impactMetrics: '100% trazabilidad digital por OT y reducción de 70% en tiempo de cierre de Dossier',
  },
  {
    id: 'pil-7',
    number: 'Pilar 07',
    title: 'Ciclo PDCA y Optimización de Costo Total de Ciclo de Vida (LCC)',
    isoClause: 'ISO 9001:2026 Cláusula 9.3 y 10.3',
    summary:
      'Equilibrar la inversión en mantenimiento preventivo/predictivo frente al costo de falla catastrófica o lucro cesante por parada.',
    practices: [
      'Analizar mensualmente la relación HH Preventivas (Limpieza e Inspección) vs. HH Predictivas fortaleciendo la detección temprana y conservación continua.',
      'Cerrar toda No Conformidad (NCR) mediante análisis de causa raíz (5 Porqués) verificando que la solución implementada evitó recurrencia en los 8 tanques.',
      'Actualizar anualmente el presupuesto de mantenimiento con base en históricos reales de consumo de materiales y rendimiento de cuadrillas.',
    ],
    impactMetrics: 'Extensión de vida útil segura > 20 años y optimización de CAPEX/OPEX',
  },
];
