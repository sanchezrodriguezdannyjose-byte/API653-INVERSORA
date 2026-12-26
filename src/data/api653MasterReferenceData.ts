export interface Api653SectionRecord {
  id: string;
  code: string;
  group: 'seccion' | 'anexo';
  shortLabel: string;
  title: string;
  scopeTag: string;
  summary: string;
  technicalDetails: string[];
  requiredResources: string[];
  keyCriteria: string;
  relatedFormulaIds: string[];
  linkedCodes: string[];
}

export interface Api653FormulaRecord {
  id: string;
  title: string;
  sectionRef: string;
  category: 'Envolvente' | 'Fondo' | 'Intervalos' | 'Tolerancias' | 'Asentamientos' | 'Soldaduras' | 'UT / Hidrostática';
  equationUs: string;
  equationSi: string;
  variables: Array<{ symbol: string; desc: string; unitUs: string; unitSi: string }>;
  notes: string;
  calculatorTab?: QuickCalcId;
}

export type QuickCalcId =
  | 'shell_tmin'
  | 'bottom_mrt'
  | 'intervals'
  | 'tolerances'
  | 'pitting_welds'
  | 'ut_hydro';

export interface Api653ProcedureStageRecord {
  id: string;
  stageNum: string;
  title: string;
  normaRefs: string;
  objective: string;
  steps: string[];
  requiredPersonnel: string;
  equipmentAndMaterials: string[];
  acceptanceCriteria: string;
  deliverables: string;
  linkedCodes: string[];
}

export interface Api653ReferenceCodeRecord {
  id: string;
  code: string;
  org: 'API' | 'ASME' | 'ASNT' | 'SSPC / NACE' | 'NFPA' | 'OSHA / ISO';
  title: string;
  usageInApi653: string;
  mandatorySections: string;
}

export interface Api653AllowableStressRow {
  material: string;
  standard: string;
  yieldPsi: string;
  tensilePsi: string;
  allowableSPsi: number;
  allowableSMpa: number;
  notes: string;
}

export interface Api653JointEfficiencyRow {
  standardPeriod: string;
  constructionType: string;
  jointEfficiencyE: number;
  notes: string;
}

export interface Api653NdtMatrixRow {
  component: string;
  weldOrArea: string;
  sectionRef: string;
  methods: string;
  extent: string;
  acceptanceBasis: string;
}

export interface Api653ChecklistItem {
  id: string;
  group: 'C1' | 'C2' | 'DOSSIER';
  category: string;
  codeRef: string;
  description: string;
  verifyAction: string;
}

export interface Api653GlossaryTerm {
  id: string;
  term: string;
  abbr?: string;
  category: 'Concepto' | 'Cálculo' | 'Inspección' | 'Reparación' | 'Seguridad';
  sectionRef: string;
  definition: string;
}

export interface Api653DocFormatRecord {
  id: string;
  code: string;
  title: string;
  discipline: 'Integridad / API 653' | 'NDT / Calidad' | 'Soldadura' | 'Revestimiento' | 'SIAHO / LOTO' | 'Cierre / Sec. 13';
  stageRef: string;
  normaRef: string;
  purpose: string;
  linkedCodes: string[];
}

export interface Api653BrittleStep {
  id: string;
  stepNum: number;
  question: string;
  criteria: string;
  yesOutcome: string;
  noOutcome: string;
  nextOnYes?: string;
  nextOnNo?: string;
}

export interface Api653TankZoneSpec {
  id: string;
  label: string;
  sectionIds: string[];
  formulaIds: string[];
  description: string;
  criticalRule: string;
}

export const API653_TANK_ZONES: Api653TankZoneSpec[] = [
  {
    id: 'techo',
    label: 'Techo y Accesorios (Cónico / Flotante)',
    sectionIds: ['sec-4', 'sec-8', 'sec-9'],
    formulaIds: ['f-hydrostatic'],
    description:
      'Láminas de techo, estructura de soporte, pontones de techo flotante, sellos primarios/secundarios (API 650 Anexo H), válvulas P-V y drenajes articulados.',
    criticalRule:
      'Espesor mínimo corroído en láminas de techo: ≥ 0.090 in (2.3 mm) promediado en 100 in² (Sec. 4.2.1.2).',
  },
  {
    id: 'envolvente',
    label: 'Envolvente / Virolas (Pared)',
    sectionIds: ['sec-4', 'sec-5', 'sec-9', 'sec-10'],
    formulaIds: ['f-tmin-course', 'f-tmin-local', 'f-l-avg', 'f-hmax', 'f-pitting', 'f-plumbness'],
    description:
      'Virolas cilíndricas soldadas o remachadas evaluadas anillo por anillo por esfuerzo hidrostático, picaduras, verticalidad, redondez y peaking/banding.',
    criticalRule:
      'Evaluar con t_min = 2.6·D·(H-1)·G / (S·E). Verticalidad ≤ H/100 (máx. 5 in). Insertos mín. 12 in con esquinas R ≥ 2 in.',
  },
  {
    id: 'boquillas',
    label: 'Boquillas, Manholes y Refuerzos',
    sectionIds: ['sec-8', 'sec-9', 'sec-12'],
    formulaIds: ['f-weld-spacing'],
    description:
      'Conexiones de entrada/salida, manholes de pared y techo, placas de refuerzo con agujero testigo (tell-tale hole 1/4" NPT) y hot tapping.',
    criticalRule:
      'Probar neumáticamente la placa de refuerzo a 15 PSI (solución jabonosa). Boquillas > NPS 12 requieren evaluación de alteración y posible prueba hidrostática.',
  },
  {
    id: 'zona_critica',
    label: 'Zona Crítica (3 in / 75 mm)',
    sectionIds: ['sec-3', 'sec-9', 'sec-12'],
    formulaIds: ['f-bottom-mrt', 'f-weld-spacing'],
    description:
      'Franja radial comprendida dentro de los 3 in (75 mm) medidos hacia adentro desde la cara interna de la pared del tanque.',
    criticalRule:
      'Prohibido instalar parches traslapados comunes dentro de la zona crítica salvo reparación certificada (Sec. 9.10.1.2). Inspección MT/PT obligatoria en unión pared-fondo.',
  },
  {
    id: 'fondo',
    label: 'Fondo y Placa Anular',
    sectionIds: ['sec-4', 'sec-6', 'sec-9', 'sec-12'],
    formulaIds: ['f-bottom-mrt', 'f-remaining-life', 'f-intervals'],
    description:
      'Láminas de piso sujetas a corrosión del lado suelo (soil-side) y lado producto, evaluadas mediante barrido MFL 100% y verificación puntual UT.',
    criticalRule:
      'MRT mínimo: ≥ 0.100 in (2.54 mm) sin revestimiento reforzado, o ≥ 0.050 in (1.27 mm) con revestimiento grueso API 652. Parches mín. 6"×6" (12" sobre costura).',
  },
  {
    id: 'cimentacion',
    label: 'Cimentación, Anillo y Asentamientos',
    sectionIds: ['sec-4', 'sec-10', 'anexo-b'],
    formulaIds: ['f-settlement'],
    description:
      'Anillo de concreto, base granular/arena asfaltada, drenaje perimetral, anclajes y medición topográfica de asentamiento fuera de plano (Anexo B).',
    criticalRule:
      'Mínimo 8 puntos perimetrales (espaciado ≤ 32 ft). Ajustar curva coseno óptima y verificar asentamiento planar, inclinación y depresión local.',
  },
];

export const API653_SECTIONS_DATA: Api653SectionRecord[] = [
  {
    id: 'sec-1',
    code: 'Sección 1',
    group: 'seccion',
    shortLabel: 'Alcance',
    title: 'Alcance, Aplicabilidad y Responsabilidad del Propietario/Operador',
    scopeTag: 'Gobernanza · API 650 / 12C',
    summary:
      'Establece requisitos mínimos para mantener la integridad de tanques de almacenamiento atmosférico de acero soldados y remachados (API 650 / 12C) puestos en servicio.',
    technicalDetails: [
      'Cubre actividades de inspección, evaluación de idoneidad, reparación, alteración, reubicación y reconstrucción.',
      'No sustituye el diseño original para construcción nueva (API 650), aunque adopta sus criterios para componentes alterados o reconstruidos.',
      'El Propietario/Operador conserva la responsabilidad legal y técnica total del cumplimiento del estándar y de designar Inspectores Autorizados API 653.',
      'Cuando una condición exceda las reglas explícitas de API 653, prevalecen principios de ingeniería reconocidos avalados por un ingeniero especialista en tanques.',
    ],
    requiredResources: [
      'Designación escrita de Propietario/Operador e Inspector Autorizado API 653 (Anexo D).',
      'Expediente original de fabricación (API 650 / 12C) y alcance formal de parada.',
    ],
    keyCriteria:
      'Aplica a todo tanque atmosférico en servicio; reparaciones mayores y alteraciones requieren aprobación de Ingeniería e Inspector Autorizado.',
    relatedFormulaIds: ['f-hydrostatic'],
    linkedCodes: ['P01', 'P06', 'P24'],
  },
  {
    id: 'sec-2',
    code: 'Sección 2',
    group: 'seccion',
    shortLabel: 'Referencias',
    title: 'Publicaciones y Normas de Referencia Complementarias',
    scopeTag: 'API · ASME · ASNT · NFPA · SSPC',
    summary:
      'Integra normas obligatorias y prácticas recomendadas de diseño, ingreso seguro, ensayos no destructivos, soldadura, corrosión y protección contra incendios.',
    technicalDetails: [
      'Diseño y construcción: API Std 650 (incl. Anexo H techos flotantes y Anexo M alta temperatura).',
      'Seguridad y limpieza: API Std 2015, API RP 2016, API RP 2201 (Hot Tapping), NFPA 326.',
      'Examinación y soldadura: ASME Sec. V (NDT), ASME Sec. VIII Div. 1, ASME Sec. IX (WPS/PQR/WPQ), ASNT SNT-TC-1A.',
      'Protección anticorrosiva: API RP 651 (catódica), API RP 652 (revestimientos internos de fondo), SSPC-SP5/SP10, SSPC-PA 2, NACE SP0188.',
      'Evaluación avanzada: API RP 575 (inspección de tanques), API 579-1/ASME FFS-1 (aptitud para el servicio), API RP 580/581 (RBI).',
    ],
    requiredResources: [
      'Biblioteca técnica vigente API 653, API 650, ASME V/IX, API 2015/2016 y NFPA aplicables.',
      'Formatos controlados FMT-SGM homologados a cada norma auxiliar.',
    ],
    keyCriteria:
      'Toda orden de trabajo y protocolo QA/QC debe referenciar la edición normativa aplicable vigente.',
    relatedFormulaIds: [],
    linkedCodes: ['P01', 'P03', 'P04', 'P19', 'CBM-PC'],
  },
  {
    id: 'sec-3',
    code: 'Sección 3',
    group: 'seccion',
    shortLabel: 'Definiciones',
    title: 'Definiciones Técnicas Fundamentales del Estándar',
    scopeTag: 'Reparación · Alteración · Zona Crítica',
    summary:
      'Delimita legal y técnicamente términos clave como Reparación, Alteración, Reconstrucción, Zona Crítica, RPB, MRT y Agencia de Inspección.',
    technicalDetails: [
      'Reparación: Trabajo para mantener o restaurar el tanque a condición apta para servicio seguro (parches, reemplazo de sellos, boquillas equivalentes).',
      'Alteración: Cambio físico que modifica las dimensiones o configuración estructural (agregar boquillas > NPS 12, cambiar tipo de techo, cortar/agregar altura).',
      'Zona Crítica del Fondo: Franja radial de 3 in (75 mm) desde el borde interior de la pared hacia adentro sobre el fondo o placa anular.',
      'Barrera de Prevención de Fugas (RPB): Doble fondo, membrana impermeable o sistema diseñado para contener fugas y canalizarlas hacia detección visual.',
      'Inspector Autorizado: Inspector certificado conforme al Anexo D de API 653.',
    ],
    requiredResources: [
      'Clasificación técnica formal de cada actividad (Reparación vs Alteración vs Reconstrucción).',
      'Marcación física en campo de la franja radial de 3 in (75 mm) de Zona Crítica.',
    ],
    keyCriteria:
      'Ningún parche traslapado estándar puede invadir la Zona Crítica de 3 in sin diseño especial certificado bajo Sec. 9.10.1.2.',
    relatedFormulaIds: ['f-bottom-mrt'],
    linkedCodes: ['P11', 'P12', 'P13'],
  },
  {
    id: 'sec-4',
    code: 'Sección 4',
    group: 'seccion',
    shortLabel: 'Idoneidad',
    title: 'Evaluación de Idoneidad para el Servicio (Techo, Pared, Fondo y Cimentación)',
    scopeTag: 't_min · H_max · MRT · Tablas 4.1 y 4.2',
    summary:
      'Define las ecuaciones oficiales de espesor mínimo requerido, promediado vertical de corrosión, criterio de picaduras aisladas y espesor mínimo remanente del fondo.',
    technicalDetails: [
      'Techo (Sec. 4.2): Espesor mínimo corroído promedio ≥ 0.090 in (2.3 mm) en cualquier área de 100 in². Control de corrosión en estructura interna, vigas y pontones.',
      'Envolvente / Pared (Sec. 4.3.3): t_min = [2.6 · D · (H - 1) · G] / (S · E) para anillo completo o [2.6 · D · H · G] / (S · E) para zonas locales (en pulgadas).',
      'Promediado vertical (Sec. 4.3.2): Longitud crítica L = 3.7 · √(D · t₂), máximo 40 in. El promedio t_avg ≥ t_min y el mínimo puntual t₂ ≥ 60% de t_min (sin corrosión por picadura excesiva).',
      'Picaduras aisladas (Sec. 4.3.2.2): Se pueden ignorar si el espesor remanente ≥ t_min/2 y la suma vertical de picaduras en cualquier línea de 8 in no supera 2 in.',
      'Fondo (Sec. 4.4): MRT = min(t_actual - Ca·Or, t_actual - Cp·Ir), exigiendo MRT ≥ 0.100 in (2.54 mm) sin revestimiento grueso o ≥ 0.050 in (1.27 mm) con revestimiento reforzado API 652.',
      'Cimentación (Sec. 4.5): Revisión de grietas, erosión, socavación, asentamiento en pernos de anclaje y drenaje superficial del dique.',
    ],
    requiredResources: [
      'Geometría verificada (D, H), gravedad específica (G), material (S, E) y espesores UT/MFL.',
      'Memoria de cálculo firmada por Inspector Autorizado API 653.',
    ],
    keyCriteria:
      'Todo espesor menor a t_min o MRT mínimo obliga a reparar, reclasificar/reducir altura máxima de llenado (H_max) o retirar el tanque de servicio.',
    relatedFormulaIds: ['f-tmin-course', 'f-tmin-local', 'f-l-avg', 'f-hmax', 'f-pitting', 'f-bottom-mrt'],
    linkedCodes: ['P06', 'P07', 'P08', 'P09'],
  },
  {
    id: 'sec-5',
    code: 'Sección 5',
    group: 'seccion',
    shortLabel: 'Fractura Frágil',
    title: 'Consideraciones y Árbol de Evaluación de Fractura Frágil',
    scopeTag: 'Figura 5.1 · MDMT · Curvas de Exención',
    summary:
      'Provee el diagrama de decisión obligatorio para evaluar el riesgo de falla súbita por fractura frágil en tanques existentes, reparados o sujetos a cambio de servicio.',
    technicalDetails: [
      'Evalúa la combinación de espesor de virola inferior, material/tenacidad, temperatura mínima de diseño del metal (MDMT) y antecedentes de prueba hidrostática.',
      'Reglas frecuentes de exención: pared ≤ 0.5 in (12.7 mm); operación siempre a temperatura de metal ≥ 60 °F sobre la curva de transición; esfuerzo en servicio ≤ 7 ksi; o prueba hidrostática previa documentada conforme a API 653.',
      'Toda reparación mayor o alteración en la virola inferior (especialmente para exención hidrostática Sec. 12.3.2) exige completar formalmente el árbol de la Figura 5.1.',
    ],
    requiredResources: [
      'Datos de temperatura mínima ambiente / MDMT del sitio (ej. Planta Guatire).',
      'Espesores de pared, norma original, certificados de impacto (si existen) y actas de prueba hidrostática previa.',
    ],
    keyCriteria:
      'Un tanque no evaluado o no conforme con Figura 5.1 requiere prueba hidrostática previa al retorno a servicio o reducción de nivel/esfuerzo.',
    relatedFormulaIds: ['f-hmax'],
    linkedCodes: ['P09', 'P13', 'P14'],
  },
  {
    id: 'sec-6',
    code: 'Sección 6',
    group: 'seccion',
    shortLabel: 'Inspección',
    title: 'Frecuencias y Métodos de Inspección en Servicio y Fuera de Servicio',
    scopeTag: '6.3.1 · 6.3.2 · 6.3.3 · 6.4 · RBI',
    summary:
      'Define intervalos máximos normativos para inspecciones rutinarias mensuales, externas formales, medición ultrasónica de espesores (UT) e inspección interna completa.',
    technicalDetails: [
      'Rutinaria Externa (Sec. 6.3.1): Intervalo máximo 1 mes por personal entrenado (fugas, distorsiones, dique, drenajes, escaleras, puesta a tierra, pintura).',
      'Externa Formal por Inspector API 653 (Sec. 6.3.2): Menor entre 5 años o RCA / 4N (donde RCA = t_actual − t_min y N = tasa de corrosión anual).',
      'Medición Ultrasónica UT de Pared (Sec. 6.3.3): Máx. 5 años si tasa de corrosión es desconocida; menor entre RCA / 2N o 15 años si es conocida.',
      'Inspección Interna Formal (Sec. 6.4): Determinada por corrosión del fondo (máx. 20 años con RPB o protección catódica efectiva / revestimiento grueso, o 10 años si no se puede determinar la tasa). Intervalo extensible mediante RBI (Sec. 6.4.3).',
    ],
    requiredResources: [
      'Programa de frecuencias API 653 (RUT-M01 + paradas), listas Anexo C.1 y C.2.',
      'Escáner MFL calibrado, medidores UT A-Scan, estación total topográfica y acceso seguro.',
    ],
    keyCriteria:
      'Ningún intervalo calculado puede exceder los topes máximos de la Sección 6 salvo estudio formal RBI aprobado por ingeniería.',
    relatedFormulaIds: ['f-intervals', 'f-remaining-life'],
    linkedCodes: ['P06', 'P07', 'P08', 'P09', 'P10', 'RUT-M01'],
  },
  {
    id: 'sec-7',
    code: 'Sección 7',
    group: 'seccion',
    shortLabel: 'Materiales',
    title: 'Materiales para Reparación, Alteración y Reconstrucción',
    scopeTag: 'ASTM · MTR · Trazabilidad · Soldadura',
    summary:
      'Controla la identificación, certificados de molino (MTR), reutilización de aceros existentes y almacenamiento de consumibles de soldadura.',
    technicalDetails: [
      'Láminas nuevas de pared y fondo deben cumplir API 650 Sec. 4 con MTR vigente (ASTM A36, A283 Gr. C, A516 Gr. 60/65/70, etc.).',
      'Planchas recuperadas o de especificación desconocida requieren identificación positiva: composición química (C, Mn, P, S, Si) y ensayos de tracción/doblez (Sec. 7.3).',
      'Consumibles de bajo hidrógeno (AWS E7018) se almacenan en hornos de mantenimiento a 120–150 °C con control de lote y exposición.',
    ],
    requiredResources: [
      'Certificados MTR 3.1 / de molino verificados por QA/QC antes de corte.',
      'Hornos portátiles de electrodos y estantería trazable en almacén.',
    ],
    keyCriteria:
      '100% de las planchas y consumibles instalados deben tener trazabilidad documental en el Dossier Sec. 13.',
    relatedFormulaIds: [],
    linkedCodes: ['P11', 'P12', 'P13', 'P14'],
  },
  {
    id: 'sec-8',
    code: 'Sección 8',
    group: 'seccion',
    shortLabel: 'Diseño',
    title: 'Consideraciones de Diseño para Tanques Reconstruidos o Alterados',
    scopeTag: 'API 650 · Sellos Anexo H · Boquillas',
    summary:
      'Alinea los detalles de juntas, refuerzos, cargas de viento/sismo y sistemas de techos flotantes con los criterios de API Std 650.',
    technicalDetails: [
      'Nuevas juntas en envolvente deben ser a tope de penetración completa y fusión completa en ambos lados.',
      'Sellos primarios/secundarios, pontones, patas de apoyo y drenajes articulados de techo flotante cumplen API 650 Anexo C / H.',
      'Toda nueva boquilla requiere placa de refuerzo con agujero testigo 1/4" NPT probado neumáticamente a 15 PSI.',
      'Verificación de estabilidad contra viento (vigas contraviento / anillo superior) y anclajes sísmicos cuando se altera la altura o el espesor.',
    ],
    requiredResources: [
      'Planos de detalle aprobados por ingeniería bajo API 650.',
      'Equipo de prueba neumática a 15 PSI con manómetro calibrado.',
    ],
    keyCriteria:
      'Las modificaciones de techo flotante o boquillas deben preservar estanqueidad y requisitos sísmicos/eólicos del sitio.',
    relatedFormulaIds: ['f-tmin-course', 'f-weld-spacing'],
    linkedCodes: ['P14', 'P15', 'P16', 'P17'],
  },
  {
    id: 'sec-9',
    code: 'Sección 9',
    group: 'seccion',
    shortLabel: 'Reparaciones',
    title: 'Reparación y Alteración de Pared, Fondo, Boquillas y Techos',
    scopeTag: 'Parches · Insertos · Fig. 9.1 · Hot Tap',
    summary:
      'Reglas dimensionales obligatorias para insertos a tope, parches traslapados (lap patches), reparación de zona crítica, reemplazo de boquillas y hot tapping.',
    technicalDetails: [
      'Parches traslapados de fondo (Sec. 9.10): Mínimo 6"×6" (o 12" si cruza soldadura), esquinas redondeadas R ≥ 2", traslape ≥ 1" sobre chapa sana, filete continuo mín. 2 pases.',
      'Prohibido colocar parche sobre parche existente o invadir la Zona Crítica de 3" salvo reparación certificada (Sec. 9.10.1.2).',
      'Insertos a tope en pared (Sec. 9.2): Mínimo 12" de diámetro/dimensión, esquinas redondeadas R ≥ 2", separación mínima entre cordones según Figura 9.1.',
      'Parches traslapados en pared (Sec. 9.3): Permitidos solo en virolas con espesor ≤ 1/2", autorizados por propietario, entre 4"×4" mín. y 48"×72" máx., R ≥ 2".',
      'Hot Tapping (Sec. 9.14 / API RP 2201): Permitido solo bajo plan de ingeniería, espesor mínimo en zona de soldadura ≥ 3/16", nivel de líquido ≥ 3 ft sobre la boquilla y electrodos de bajo hidrógeno.',
    ],
    requiredResources: [
      'Plantillas de corte con radio R ≥ 2", galgas de espaciamiento Fig. 9.1 y permisos de trabajo en caliente.',
      'Soldadores calificados ASME IX y vigilancia contra incendios (Fire Watch).',
    ],
    keyCriteria:
      'Cumplimiento estricto de radios mínimos, espaciamiento de costuras Fig. 9.1 y prohibición de parches en Zona Crítica.',
    relatedFormulaIds: ['f-weld-spacing', 'f-pitting'],
    linkedCodes: ['P11', 'P12', 'P13', 'P14', 'P15'],
  },
  {
    id: 'sec-10',
    code: 'Sección 10',
    group: 'seccion',
    shortLabel: 'Tolerancias',
    title: 'Desmantelamiento, Reconstrucción y Tolerancias Geométricas',
    scopeTag: 'Verticalidad · Redondez · Peaking · Banding',
    summary:
      'Define los límites dimensionales de armado y control topográfico para tanques reconstruidos o reparados en su envolvente.',
    technicalDetails: [
      'Verticalidad / Plomada (Sec. 10.5.2): Desviación máxima desde fondo a tope ≤ 1/100 de la altura H, sin exceder 5 in (127 mm).',
      'Redondez (Sec. 10.5.3): Medida a 1 ft sobre el fondo: ±1/2" (D ≤ 40 ft), ±3/4" (40 < D ≤ 150 ft), ±1" (150 < D ≤ 250 ft), ±1-1/4" (D > 250 ft).',
      'Peaking horizontal (Sec. 10.5.4): Máx. 1/2" (13 mm) con plantilla curva de 36" sobre soldaduras verticales.',
      'Banding vertical (Sec. 10.5.5): Máx. 1/2" (13 mm) con regla recta vertical de 36" sobre soldaduras horizontales.',
      'Cimentación (Sec. 10.5.6): Nivelación perimetral dentro de ±1/8" en 30 ft y ±1/4" en toda la circunferencia (sin pendiente excesiva).',
    ],
    requiredResources: [
      'Estación total topográfica calibrada, plantilla curva de 36", regla recta vertical de 36".',
      'Equipos de alineación y tensores mecánicos durante punteado y soldadura.',
    ],
    keyCriteria:
      'Toda tolerancia fuera de norma debe corregirse mecánicamente o evaluarse formalmente por ingeniería especialista.',
    relatedFormulaIds: ['f-plumbness', 'f-settlement'],
    linkedCodes: ['P08', 'P13'],
  },
  {
    id: 'sec-11',
    code: 'Sección 11',
    group: 'seccion',
    shortLabel: 'Soldadura',
    title: 'Calificación de Procedimientos (WPS/PQR) y Soldadores (WPQ)',
    scopeTag: 'ASME Sec. IX · Estampas · Precalentamiento',
    summary:
      'Exige calificación total de procedimientos y mano de obra conforme a ASME Sección IX con trazabilidad por estampa en cada cordón.',
    technicalDetails: [
      'Cada procedimiento WPS debe estar respaldado por su Registro de Calificación PQR conforme a ASME Sec. IX.',
      'Los soldadores (WPQ) deben mantener vigencia (al menos una soldadura cada 6 meses en el proceso) y estampar su código junto a la soldadura o registrarlo en el mapa As-Built.',
      'Control de precalentamiento mínimo (especialmente en espesores > 1" o ambiente frío/húmedo) y electrodos E7018 en hornos secos.',
    ],
    requiredResources: [
      'Dossier de WPS/PQR/WPQ vigente, punzones de estampa metálica y termómetro infrarrojo/Tempilstik.',
      'Pinza amperimétrica para auditoría de parámetros de soldadura.',
    ],
    keyCriteria:
      'Cero cordones ejecutados sin WPS vigente y 100% de trazabilidad por estampa de soldador.',
    relatedFormulaIds: [],
    linkedCodes: ['P11', 'P12', 'P13', 'P14'],
  },
  {
    id: 'sec-12',
    code: 'Sección 12',
    group: 'seccion',
    shortLabel: 'NDT y Pruebas',
    title: 'Examinación No Destructiva (NDT), Vacuum Box y Prueba Hidrostática',
    scopeTag: 'VT · MT · PT · RT · UT · 12.3.1 / 12.3.2',
    summary:
      'Establece la extensión obligatoria de ensayos no destructivos y las reglas para prueba hidrostática de 24 h o su exención formal de ingeniería.',
    technicalDetails: [
      'Soldaduras de fondo nuevas / parches (Sec. 12.1.7): Inspección Visual 100% + Prueba de Caja de Vacío (5–8 PSI) o traza de gas.',
      'Unión pared-fondo (Sec. 12.1.5): Partículas Magnéticas (MT) o Líquidos Penetrantes (PT) en raíz y acabado + Vacuum Box.',
      'Soldaduras a tope en pared (Sec. 12.2): Radiografía (RT) o UT Phased Array en intersecciones T y según longitud reparada.',
      'Prueba Hidrostática (Sec. 12.3.1): Llenado al máximo nivel de diseño por mínimo 24 horas tras reconstrucción o reparación mayor, monitoreando asentamientos en 25/50/75/100%.',
      'Exención Hidrostática (Sec. 12.3.2): Solo permitida si la reparación es evaluada por ingeniería, cumple criterios de fractura frágil Sec. 5 y obtiene NDT 100% aceptable en zonas intervenidas.',
    ],
    requiredResources: [
      'Cajas de vacío plana y angular con vacuómetro calibrado, kits MT/PT, equipos RT/PAUT e inspectores ASNT Nivel II/III.',
      'Protocolo de llenado/monitoreo de agua o expediente firmado de exención Sec. 12.3.2.',
    ],
    keyCriteria:
      'Cero burbujas en 100% Vacuum Box, cero indicaciones rechazables RT/UT/MT/PT y acta hidrostática o exención firmada.',
    relatedFormulaIds: ['f-hydrostatic'],
    linkedCodes: ['P10', 'P21', 'P22', 'P23'],
  },
  {
    id: 'sec-13',
    code: 'Sección 13',
    group: 'seccion',
    shortLabel: 'Registros / Placa',
    title: 'Marcado de Placa de Identificación y Registros Permanentes',
    scopeTag: 'Placa Sec. 13.1 · Dossier As-Built 13.2',
    summary:
      'Exige grabar una placa permanente adyacente a la API 650 y mantener durante toda la vida útil del tanque el archivo técnico de inspecciones y reparaciones.',
    technicalDetails: [
      'Placa de Identificación API 653 (Sec. 13.1): Debe indicar edición API 653, fecha de terminación, tipo de trabajo (reconstruido / reparado), diámetro, altura, gravedad específica G, esfuerzo máximo admisible, temperatura de diseño y contratista.',
      'Archivo Permanente (Sec. 13.2): Datos de construcción original, memorias de cálculo t_min/MRT/vida remanente, mapas MFL/UT, topografía Anexo B, certificados MTR, WPS/PQR/WPQ, reportes NDT/Vacuum Box, DFT/Holiday y actas de entrega.',
    ],
    requiredResources: [
      'Placa de acero inoxidable troquelada/grabada bajo formato API 653 Sec. 13.1.',
      'Dossier Maestro As-Built foliado (físico + digital) con firmas Niveles I–IV.',
    ],
    keyCriteria:
      'No se libera retorno a servicio sin placa instalada, retiro 100% de bridas ciegas/LOTO y Dossier Sec. 13.2 completo.',
    relatedFormulaIds: [],
    linkedCodes: ['P23', 'P24'],
  },
  {
    id: 'anexo-b',
    code: 'Anexo B',
    group: 'anexo',
    shortLabel: 'Asentamientos',
    title: 'Anexo B — Evaluación de Asentamiento de Tanques',
    scopeTag: 'Topografía · Curva Coseno · S_max',
    summary:
      'Metodología matemática para medir y evaluar asentamientos uniformes, inclinación de cuerpo rígido (tilt), asentamiento fuera de plano (out-of-plane) y depresiones locales del fondo.',
    technicalDetails: [
      'Tomar mínimo 8 estaciones igualmente espaciadas en la periferia (separación máxima entre puntos adyacentes ≤ 32 ft / 9.75 m).',
      'Ajustar los datos medidos U_i a la curva óptima plana U_opt(θ) = a + b·cos(θ) + c·sin(θ).',
      'El asentamiento fuera de plano en cada punto es S_i = U_i − U_opt(θ); evaluar deflexión S_max contra límite admisible (B.3.2) en función de longitud de arco, altura H, diámetro D y esfuerzo admisible.',
      'Evaluar depresiones interiores del fondo respecto al borde y protuberancias locales (B.3.3).',
    ],
    requiredResources: [
      'Estación total topográfica calibrada y libreta de elevaciones de alta precisión.',
      'Hoja de ajuste coseno R² y verificación de pendiente residual.',
    ],
    keyCriteria:
      'El coeficiente R² y el asentamiento residual S_i deben permanecer dentro de límites B.3.2; valores excedidos requieren realineación/inyección o evaluación por elementos finitos.',
    relatedFormulaIds: ['f-settlement'],
    linkedCodes: ['P08'],
  },
  {
    id: 'anexo-c',
    code: 'Anexo C',
    group: 'anexo',
    shortLabel: 'Checklists C.1/C.2',
    title: 'Anexo C — Listas de Chequeo para Inspección',
    scopeTag: 'C.1 En Servicio · C.2 Fuera de Servicio',
    summary:
      'Formularios normativos de inspección visual estructurada para rutinas en servicio (C.1) y paradas mayores con ingreso interno (C.2).',
    technicalDetails: [
      'Anexo C.1 (Inspección en Servicio): Cimentación, envolvente exterior, accesorios/boquillas, techos fijos/flotantes, sellos, escaleras, barandas, dique y drenajes.',
      'Anexo C.2 (Inspección Fuera de Servicio): Todo el alcance de C.1 más interior del fondo, chapa anular, columnas internas, pontones, patas de techo flotante, recubrimiento interno y soldaduras.',
    ],
    requiredResources: [
      'Listas C.1 y C.2 impresas o en versión digital (incluidas en la pestaña Documentación de este módulo).',
    ],
    keyCriteria:
      'Aplicar C.1 mensualmente (RUT-M01) y C.2 en toda apertura de mantenimiento mayor.',
    relatedFormulaIds: [],
    linkedCodes: ['P06', 'RUT-M01'],
  },
  {
    id: 'anexo-d',
    code: 'Anexo D',
    group: 'anexo',
    shortLabel: 'Inspectores',
    title: 'Anexo D — Certificación de Inspectores Autorizados API 653',
    scopeTag: 'ICP · Vigencia 3 años',
    summary:
      'Define requisitos mínimos de educación, experiencia en tanques atmosféricos, aprobación de examen y recertificación periódica para emitir dictámenes API 653.',
    technicalDetails: [
      'Requiere experiencia documentada en diseño, fabricación, inspección o reparación de tanques bajo API 650/653.',
      'Certificación vigente por 3 años emitida por el American Petroleum Institute (API ICP) con recertificación periódica.',
    ],
    requiredResources: [
      'Copia de credencial vigente del Inspector Autorizado API 653 adjunta al Dossier.',
    ],
    keyCriteria:
      'Solo un Inspector Autorizado con credencial vigente puede firmar evaluaciones de idoneidad e inspecciones formales Sec. 6.3.2 / 6.4.',
    relatedFormulaIds: [],
    linkedCodes: ['P06', 'P24'],
  },
  {
    id: 'anexo-f',
    code: 'Anexo F',
    group: 'anexo',
    shortLabel: 'Resumen NDE',
    title: 'Anexo F — Resumen de Requerimientos NDE',
    scopeTag: 'RT · UT · MT · PT · VT · Vacuum Box',
    summary:
      'Matriz rápida de consulta para seleccionar el método NDT obligatorio en cada tipo de junta, componente, parche, boquilla y refuerzo reparado.',
    technicalDetails: [
      'Consolida referencias cruzadas de Sección 12 y API 650 Sección 8.',
      'Abarca soldaduras nuevas de pared, parches traslapados, boquillas insertadas, reparación de defectos por soldadura y unión pared-fondo.',
    ],
    requiredResources: [
      'Inspectores ASNT SNT-TC-1A Nivel II/III en el método exigido y procedimientos escritos aprobados.',
    ],
    keyCriteria:
      'Verificar la matriz Anexo F antes de liberar cualquier junta hacia etapa de revestimiento o prueba hidrostática.',
    relatedFormulaIds: [],
    linkedCodes: ['P10', 'P22'],
  },
  {
    id: 'anexo-g',
    code: 'Anexo G',
    group: 'anexo',
    shortLabel: 'Calificación MFL',
    title: 'Anexo G — Calificación de Personal y Equipos de Inspección de Fondos',
    scopeTag: 'MFL · Detección · Bloque Patrón',
    summary:
      'Regula la calificación técnica de operadores y sistemas de escaneo magnético (MFL) y ultrasonido para garantizar confiabilidad en la detección de corrosión del fondo.',
    technicalDetails: [
      'Exige verificación contra bloques patrón con defectos artificiales calibrados antes y después de cada jornada.',
      'Establece requisitos de probabilidad de detección (POD), calibración de velocidad y verificación puntual UT.',
    ],
    requiredResources: [
      'Certificación Anexo G del proveedor MFL, bloque patrón calibrado y registro diario de calibración.',
    ],
    keyCriteria:
      'Toda indicación MFL relevante debe validarse con lectura UT A-Scan antes de definir parches.',
    relatedFormulaIds: ['f-bottom-mrt'],
    linkedCodes: ['P07', 'P09'],
  },
];

export const API653_FORMULAS_DATA: Api653FormulaRecord[] = [
  {
    id: 'f-tmin-course',
    title: 'Espesor Mínimo de Pared — Anillo Completo',
    sectionRef: 'API 653 Sec. 4.3.3.1',
    category: 'Envolvente',
    equationUs: 't_min = [2.6 · D · (H − 1) · G] / (S · E)',
    equationSi: 't_min = [4.9 · D · (H − 0.3) · G] / (S · E)',
    variables: [
      { symbol: 'D', desc: 'Diámetro nominal del tanque', unitUs: 'ft', unitSi: 'm' },
      { symbol: 'H', desc: 'Altura desde base del anillo al máximo nivel de líquido', unitUs: 'ft', unitSi: 'm' },
      { symbol: 'G', desc: 'Gravedad específica del producto almacenado (mín. 1.0 si agua)', unitUs: 'adim.', unitSi: 'adim.' },
      { symbol: 'S', desc: 'Esfuerzo máximo admisible del acero (Tabla 4.1)', unitUs: 'psi', unitSi: 'MPa' },
      { symbol: 'E', desc: 'Eficiencia de junta soldada/remachada (Tabla 4.2)', unitUs: '0.35–1.0', unitSi: '0.35–1.0' },
    ],
    notes: 'Aplica para la evaluación global de cada virola (método 1 pie). En ningún caso t_min puede ser menor a 0.100 in (2.54 mm).',
    calculatorTab: 'shell_tmin',
  },
  {
    id: 'f-tmin-local',
    title: 'Espesor Mínimo de Pared — Zona Local Corroída',
    sectionRef: 'API 653 Sec. 4.3.3.1',
    category: 'Envolvente',
    equationUs: 't_min,local = [2.6 · D · H · G] / (S · E)',
    equationSi: 't_min,local = [4.9 · D · H · G] / (S · E)',
    variables: [
      { symbol: 'H', desc: 'Altura total exacta sobre el punto evaluado (sin restar 1 ft)', unitUs: 'ft', unitSi: 'm' },
      { symbol: 'D, G, S, E', desc: 'Mismos parámetros del anillo', unitUs: 'ft / psi', unitSi: 'm / MPa' },
    ],
    notes: 'Usado para evaluar espesores locales o picaduras aisladas en la parte inferior de la virola.',
    calculatorTab: 'shell_tmin',
  },
  {
    id: 'f-l-avg',
    title: 'Longitud Crítica Vertical de Promediado (L)',
    sectionRef: 'API 653 Sec. 4.3.2.1',
    category: 'Envolvente',
    equationUs: 'L = mín( 3.7 · √(D · t₂) , 40 in )',
    equationSi: 'L = mín( 3.7 · √(D · t₂) , 1000 mm )',
    variables: [
      { symbol: 'D', desc: 'Diámetro nominal del tanque', unitUs: 'ft', unitSi: 'm' },
      { symbol: 't₂', desc: 'Espesor mínimo medido (excluyendo picaduras aisladas)', unitUs: 'in', unitSi: 'mm' },
    ],
    notes: 'Se promedian mínimo 5 lecturas equiespaciadas a lo largo de L. El promedio t_avg ≥ t_min y el mínimo t₂ ≥ 0.60 · t_min.',
    calculatorTab: 'shell_tmin',
  },
  {
    id: 'f-hmax',
    title: 'Altura Máxima de Llenado Admisible (H_max)',
    sectionRef: 'API 653 Sec. 4.3.3.1 (Despeje)',
    category: 'Envolvente',
    equationUs: 'H_max = (t_actual · S · E) / (2.6 · D · G) + 1',
    equationSi: 'H_max = (t_actual · S · E) / (4.9 · D · G) + 0.3',
    variables: [
      { symbol: 't_actual', desc: 'Espesor promedio real medido (o t₁)', unitUs: 'in', unitSi: 'mm' },
    ],
    notes: 'Si un anillo no cumple t_min, esta fórmula define el nivel operativo reducido seguro (re-rating) mientras se programa la reparación.',
    calculatorTab: 'shell_tmin',
  },
  {
    id: 'f-pitting',
    title: 'Criterio de Picaduras Aisladas en Pared',
    sectionRef: 'API 653 Sec. 4.3.2.2',
    category: 'Envolvente',
    equationUs: 't_pit ≥ 0.5 · t_min   y   Σ p_vertical ≤ 2 in en 8 in',
    equationSi: 't_pit ≥ 0.5 · t_min   y   Σ p_vertical ≤ 50 mm en 200 mm',
    variables: [
      { symbol: 't_pit', desc: 'Espesor remanente en el fondo de la picadura', unitUs: 'in', unitSi: 'mm' },
      { symbol: 'Σ p', desc: 'Suma de longitudes verticales de picaduras en línea', unitUs: 'in', unitSi: 'mm' },
    ],
    notes: 'Si las picaduras incumplen cualquiera de los dos límites, deben repararse con soldadura calificada, parche o inserto.',
    calculatorTab: 'pitting_welds',
  },
  {
    id: 'f-bottom-mrt',
    title: 'Espesor Mínimo Remanente del Fondo (MRT)',
    sectionRef: 'API 653 Sec. 4.4.7.1',
    category: 'Fondo',
    equationUs: 'MRT = mín( R_Tp − U_Pr · O_r , R_Tp − S_Pr · I_r )',
    equationSi: 'MRT = mín( R_Tp − U_Pr · O_r , R_Tp − S_Pr · I_r )',
    variables: [
      { symbol: 'R_Tp', desc: 'Espesor mínimo remanente medido en la zona/lámina', unitUs: 'in', unitSi: 'mm' },
      { symbol: 'U_Pr / Ca', desc: 'Tasa máxima de corrosión lado producto', unitUs: 'in/año (mpy)', unitSi: 'mm/año' },
      { symbol: 'S_Pr / Cp', desc: 'Tasa máxima de corrosión lado suelo (soil-side)', unitUs: 'in/año (mpy)', unitSi: 'mm/año' },
      { symbol: 'O_r / I_r', desc: 'Tiempo de operación proyectado hasta próxima inspección', unitUs: 'años', unitSi: 'años' },
    ],
    notes: 'Límite normativo MRT ≥ 0.100 in (2.54 mm) sin revestimiento grueso, o ≥ 0.050 in (1.27 mm) con revestimiento reforzado API 652.',
    calculatorTab: 'bottom_mrt',
  },
  {
    id: 'f-remaining-life',
    title: 'Vida Remanente Estimada (RL)',
    sectionRef: 'API 653 Sec. 6.3 / 6.4',
    category: 'Intervalos',
    equationUs: 'RL = (t_actual − t_min) / CR',
    equationSi: 'RL = (t_actual − t_min) / CR',
    variables: [
      { symbol: 't_actual', desc: 'Espesor medido actual', unitUs: 'in', unitSi: 'mm' },
      { symbol: 't_min', desc: 'Espesor mínimo requerido', unitUs: 'in', unitSi: 'mm' },
      { symbol: 'CR', desc: 'Tasa anual de corrosión', unitUs: 'in/año', unitSi: 'mm/año' },
    ],
    notes: 'Base para fijar la próxima inspección externa, medición UT y programación de parada mayor.',
    calculatorTab: 'intervals',
  },
  {
    id: 'f-intervals',
    title: 'Intervalos Máximos de Inspección (Externa / UT / Interna)',
    sectionRef: 'API 653 Sec. 6.3.2, 6.3.3 y 6.4.2',
    category: 'Intervalos',
    equationUs: 'Externa = mín(RCA / 4N, 5 a)  |  UT = mín(RCA / 2N, 15 a)  |  Interna ≤ 20 a',
    equationSi: 'Externa = mín(RCA / 4N, 5 a)  |  UT = mín(RCA / 2N, 15 a)  |  Interna ≤ 20 a',
    variables: [
      { symbol: 'RCA', desc: 'Margen de corrosión remanente (t_actual − t_min)', unitUs: 'in', unitSi: 'mm' },
      { symbol: 'N', desc: 'Tasa de corrosión conocida (o desconocida → 5 años UT)', unitUs: 'in/año', unitSi: 'mm/año' },
    ],
    notes: 'Inspección interna sin RPB / tasa no determinable: máx. 10 años. Con RPB / PC / revestimiento API 652: hasta 20 años (o según RBI Sec. 6.4.3).',
    calculatorTab: 'intervals',
  },
  {
    id: 'f-plumbness',
    title: 'Tolerancias de Verticalidad y Redondez',
    sectionRef: 'API 653 Sec. 10.5.2 y 10.5.3',
    category: 'Tolerancias',
    equationUs: 'Δ_vert ≤ mín( H / 100 , 5 in )  |  Peaking / Banding ≤ 0.5 in (regla 36 in)',
    equationSi: 'Δ_vert ≤ mín( H / 100 , 127 mm )  |  Peaking / Banding ≤ 13 mm (regla 915 mm)',
    variables: [
      { symbol: 'H', desc: 'Altura total de la envolvente', unitUs: 'in (o ft·12)', unitSi: 'mm (o m·1000)' },
      { symbol: 'D', desc: 'Diámetro para tolerancia radial: ±1/2", ±3/4", ±1", ±1-1/4"', unitUs: 'ft', unitSi: 'm' },
    ],
    notes: 'Redondez medida a 1 ft (0.3 m) por encima de la unión pared-fondo.',
    calculatorTab: 'tolerances',
  },
  {
    id: 'f-settlement',
    title: 'Asentamiento Fuera de Plano (Ajuste Coseno)',
    sectionRef: 'API 653 Anexo B.2 y B.3',
    category: 'Asentamientos',
    equationUs: 'U_opt(θ) = a + b·cos(θ) + c·sin(θ)   →   S_i = U_i − U_opt(θ)',
    equationSi: 'U_opt(θ) = a + b·cos(θ) + c·sin(θ)   →   S_i = U_i − U_opt(θ)',
    variables: [
      { symbol: 'U_i', desc: 'Elevación medida en estación perimetral i (N ≥ 8)', unitUs: 'in / ft', unitSi: 'mm' },
      { symbol: 'S_i', desc: 'Desviación fuera de plano respecto al plano inclinado óptimo', unitUs: 'in', unitSi: 'mm' },
    ],
    notes: 'La separación máxima entre estaciones contiguas alrededor del tanque no debe superar 32 ft (9.75 m). Para el cálculo completo con malla N y R², abrir la Calculadora API 653 (Paso 4).',
  },
  {
    id: 'f-weld-spacing',
    title: 'Espaciamiento Mínimo Entre Soldaduras de Reparación',
    sectionRef: 'API 653 Fig. 9.1',
    category: 'Soldaduras',
    equationUs: 's_min = máx( 6 in , 6·t )  para espesor t > 0.5 in   |   3 in si t ≤ 0.5 in',
    equationSi: 's_min = máx( 150 mm , 6·t )  para t > 12.7 mm   |   75 mm si t ≤ 12.7 mm',
    variables: [
      { symbol: 't', desc: 'Espesor de la lámina de envolvente', unitUs: 'in', unitSi: 'mm' },
      { symbol: 'R', desc: 'Radio mínimo de esquinas de insertos/parches ≥ 2 in (50 mm)', unitUs: 'in', unitSi: 'mm' },
    ],
    notes: 'Aplicable a la distancia entre bordes de insertos a tope, parches traslapados y costuras verticales/horizontales existentes.',
    calculatorTab: 'pitting_welds',
  },
  {
    id: 'f-hydrostatic',
    title: 'Presión Hidrostática, Capacidad Geométrica y Corrección UT',
    sectionRef: 'API 653 Sec. 12.3 / Práctica UT ASME V',
    category: 'UT / Hidrostática',
    equationUs: 'P = 0.433 · H · G (psi)  |  V = 0.1399 · D² · H (bbl)  |  t_corr = t_m · [1 − 0.0001·(T − T_cal)]',
    equationSi: 'P = 9.81 · H · G (kPa)  |  V = (π/4) · D² · H (m³)  |  t_corr = t_m · [1 − 0.00018·(T − T_cal)]',
    variables: [
      { symbol: 'T − T_cal', desc: 'Diferencia entre temperatura del metal y de calibración UT', unitUs: '°F', unitSi: '°C' },
      { symbol: 'P', desc: 'Presión manométrica en la base del tanque', unitUs: 'psi', unitSi: 'kPa' },
      { symbol: 'V', desc: 'Capacidad geométrica nominal bruta', unitUs: 'bbl', unitSi: 'm³' },
    ],
    notes: 'La corrección térmica UT evita sobrestimar espesores reales en tanques que operan calientes (crudo pesado, residual, asfalto).',
    calculatorTab: 'ut_hydro',
  },
];

export const API653_PROCEDURES_DATA: Api653ProcedureStageRecord[] = [
  {
    id: 'etapa-1',
    stageNum: 'Etapa 01',
    title: 'Planificación, Historial Técnico y Aislamiento SIAHO / LOTO',
    normaRefs: 'API 653 Sec. 1, 6, 13 · API 2015 · OSHA 1910.147',
    objective:
      'Consolidar el historial de diseño/inspección del tanque y aislar positivamente toda fuente de energía y producto antes de abrir.',
    steps: [
      'Recopilar placa API 650, planos As-Built, reportes previos (MFL/UT/Anexo B), producto almacenado, gravedad específica (G) y altura de diseño.',
      'Emitir Matriz de Inspección y Plan de Reparación Preliminar con Puntos de Espera (Hold/Witness Points) QA/QC y API 653.',
      'Elaborar ART y emitir Permisos de Trabajo en Frío/Confinado con Supervisor SIAHO.',
      'Aplicar Bloqueo y Etiquetado (LOTO) e instalar bridas ciegas certificadas (raquetas) en todas las líneas de entrada, salida y drenaje.',
      'Verificar puesta a tierra estática (NFPA 780) y delimitar el dique con estación contraincendios.',
    ],
    requiredPersonnel: 'Ingeniero Residente, Supervisor SIAHO, Inspector Autorizado API 653 (Anexo D), Tuberos y Vigía.',
    equipmentAndMaterials: [
      'Bridas ciegas certificadas con mango identificador, empacaduras espirometálicas nuevas y espárragos ASTM A193 B7.',
      'Candados/tarjetas LOTO, llaves antichispa, torquímetro calibrado y radios intrínsecamente seguros.',
    ],
    acceptanceCriteria: '100% líneas cegadas y etiquetadas; continuidad a tierra < 5 Ω; cero energía remanente.',
    deliverables: 'Registro LOTO/Aislamiento (FMT-SGM-ISO-2015), Permiso SIAHO y Plan de Inspección.',
    linkedCodes: ['P01', 'CBM-PC'],
  },
  {
    id: 'etapa-2',
    stageNum: 'Etapa 02',
    title: 'Vaciado, Desgasificación, Extracción de Lodos y Limpieza Interior',
    normaRefs: 'API Std 2015 · API RP 2016 · NFPA 326',
    objective:
      'Eliminar hidrocarburos, vapores inflamables y borras para entregar un interior limpio, seco y seguro para MFL/UT y trabajo en caliente.',
    steps: [
      'Trasegar el producto remanente con bombas neumáticas Ex certificadas.',
      'Abrir secuencialmente manholes de pared y techo e instalar extractores neumáticos Venturi aterrizados.',
      'Monitorear atmósfera continuamente: O₂ 19.5–23.5%, LEL = 0%, H₂S < 10 ppm y CO < 25 ppm.',
      'Extraer borra y sedimentos mediante hidrojetting controlado, bombas de diafragma y palas antichispa hacia tambores estancos.',
      'Aplicar desengrasante biodegradable, lavar y secar completamente el fondo y virola inferior.',
    ],
    requiredPersonnel: 'Supervisor SIAHO, Operadores de Saneamiento, Vigía de Espacio Confinado, Inspector QA/QC.',
    equipmentAndMaterials: [
      'Extractores Venturi, bombas doble diafragma Ex, hidrolavadoras 3,000–5,000 PSI, SCBA de rescate y detectores multigas.',
      'Trajes Tychem/FRC, absorbentes oleofílicos y tambores certificados.',
    ],
    acceptanceCriteria: 'Certificado Libre de Gases vigente (LEL = 0%) y piso seco libre de borras/hidrocarburos.',
    deliverables: 'Certificado Espacio Confinado (FMT-SGM-CONF-2016) y Manifiesto de Lodos.',
    linkedCodes: ['P02', 'P03', 'P04', 'P05'],
  },
  {
    id: 'etapa-3',
    stageNum: 'Etapa 03',
    title: 'Inspección Visual Formal, MFL 100%, UT y Topografía Anexo B',
    normaRefs: 'API 653 Sec. 6.3, 6.4 · Anexos B, C, F, G · ASME V',
    objective:
      'Obtener el diagnóstico integral de espesores, picaduras, soldaduras, sellos, techo y asentamientos geométricos.',
    steps: [
      'Aplicar Lista Anexo C.2 (Fuera de Servicio) en escaleras, barandas, techo, pontones, válvulas P-V, boquillas y cimentación.',
      'Levantar topografía con Estación Total (mín. 8 puntos perimetrales ≤ 32 ft), verticalidad, redondez y perfil de fondo.',
      'Ejecutar barrido magnético MFL al 100% del fondo y chapa anular (calibrado Anexo G) y verificar indicaciones con UT A-Scan.',
      'Medir espesores UT en todas las virolas (mín. 4 puntos/lámina + interfaz líquido-vapor), techo y boquillas.',
      'Aplicar MT/PT en unión pared-fondo, soldaduras de boquillas y prueba neumática de pontones (2–3 PSI).',
    ],
    requiredPersonnel: 'Inspector Autorizado API 653, Inspectores NDT Nivel II/III (ASNT SNT-TC-1A), Topógrafo.',
    equipmentAndMaterials: [
      'Escáner MFL + bloque patrón, medidor UT A-Scan/PAUT, estación total, galgas de 36" (peaking/banding).',
      'Yugo electromagnético MT, kits PT y galga de picaduras.',
    ],
    acceptanceCriteria: 'Mapa 100% del fondo, perfil Anexo B procesado y reportes NDT firmados por Nivel II/III.',
    deliverables: 'Mapeo MFL/UT (FMT-SGM-MFL-653 / FMT-SGM-UT-653), Anexo B y Lista Anexo C.2.',
    linkedCodes: ['P06', 'P07', 'P08', 'P09', 'P10'],
  },
  {
    id: 'etapa-4',
    stageNum: 'Etapa 04',
    title: 'Evaluación de Idoneidad para el Servicio (t_min, MRT y Fractura Frágil)',
    normaRefs: 'API 653 Sec. 4, 5 · Anexo B',
    objective:
      'Determinar matemáticamente aptitud para el servicio, vida remanente, intervalo hasta próxima inspección y alcance exacto de reparaciones.',
    steps: [
      'Calcular t_min por virola y zona local (Sec. 4.3.3), junto con altura máxima H_max si aplica.',
      'Promediar áreas corroídas en longitud crítica L = 3.7·√(D·t₂) (máx. 40") y validar picaduras aisladas.',
      'Calcular MRT del fondo y verificar límite ≥ 0.100" (o ≥ 0.050" con API 652).',
      'Evaluar intervalo máximo de inspección externa (RCA/4N), UT (RCA/2N) e interna (10/20 años).',
      'Completar árbol de decisión de Fractura Frágil (Figura 5.1) y emitir ingeniería de reparaciones.',
    ],
    requiredPersonnel: 'Inspector Autorizado API 653 e Ingeniero Especialista en Integridad.',
    equipmentAndMaterials: [
      'Calculadora API 653 integrada, Tabla 4.1/4.2, datos MFL/UT y reporte topográfico Anexo B.',
    ],
    acceptanceCriteria: 'Toda zona bajo t_min o MRT mínimo queda asignada a orden de reparación en Etapa 05.',
    deliverables: 'Memoria de Cálculo de Integridad API 653 Sec. 4/5 y Alcance Definitivo.',
    linkedCodes: ['P06', 'P07', 'P08', 'P09'],
  },
  {
    id: 'etapa-5',
    stageNum: 'Etapa 05',
    title: 'Reparaciones Mecánicas, Soldadura Calificada y Sistemas Críticos',
    normaRefs: 'API 653 Sec. 7, 8, 9, 10, 11 · ASME IX · API 650 Anexo H',
    objective:
      'Restaurar integridad estructural en fondo, zona crítica, virolas, boquillas, sellos de techo flotante y red contraincendios.',
    steps: [
      'Verificar trazabilidad 100% de planchas con MTR y vigencia de WPS/PQR/WPQ.',
      'Instalar parches traslapados de fondo (mín. 6"×6" / 12" sobre costura, R ≥ 2", traslape ≥ 1") respetando Zona Crítica de 3".',
      'Ejecutar insertos a tope en pared (mín. 12", R ≥ 2", espaciamiento Fig. 9.1) con electrodos E7018 en hornos a 120–150 °C.',
      'Rehabilitar pontones, sellos primarios/secundarios (API 650 Anexo H), drenajes articulados y sistema SCI (NFPA 11/15).',
      'Estampar código de soldador junto al cordón y actualizar plano As-Built de costuras.',
    ],
    requiredPersonnel: 'Supervisor Mecánico, Soldadores ASME IX, Fabricadores/Tuberos, Fire Watch, QA/QC.',
    equipmentAndMaterials: [
      'Máquinas de soldar calibradas, hornos de electrodos, oxicorte/plasma, planchas ASTM con MTR y sellos Anexo H.',
    ],
    acceptanceCriteria: 'Tolerancias Sec. 10.5 cumplidas, cero parches en Zona Crítica sin diseño especial y 100% MTR.',
    deliverables: 'Mapa de Soldaduras y Trazabilidad MTR (FMT-SGM-WLD-653) y Registros WPS/PQR.',
    linkedCodes: ['P11', 'P12', 'P13', 'P14', 'P15', 'P16', 'P17', 'P18'],
  },
  {
    id: 'etapa-6',
    stageNum: 'Etapa 06',
    title: 'Preparación de Superficie (Sand Blasting) y Protección Anticorrosiva',
    normaRefs: 'SSPC-SP10 · API RP 652 · SSPC-PA 2 · NACE SP0188',
    objective:
      'Proteger fondo, envolvente y techo cumpliendo grado de limpieza, perfil de anclaje, DFT y continuidad dieléctrica.',
    steps: [
      'Validar humedad relativa < 85% y temperatura de acero ≥ +3 °C sobre punto de rocío.',
      'Granallar hasta SSPC-SP10 (o SSPC-SP5 en revestimiento grueso API 652), perfil 2.0–3.0 mils (Testex).',
      'Aplicar imprimación epóxica, capa reforzada con fibra (si aplica API 652) y acabado poliuretano externo.',
      'Verificar espesor de película seca (DFT) conforme a SSPC-PA 2.',
      'Ejecutar Holiday Test (NACE SP0188) al 100% del revestimiento interno del fondo.',
    ],
    requiredPersonnel: 'Supervisor de Pintura, Arenadores/Pintores, Inspector QA/QC NACE/SSPC.',
    equipmentAndMaterials: [
      'Compresores de aire seco, equipos airless, granalla libre de sales, cinta Testex, medidor DFT y detector Holiday.',
    ],
    acceptanceCriteria: 'Cero zonas < 80% DFT nominal y 0 porosidades (holidays) en prueba dieléctrica.',
    deliverables: 'Registro Ambiental, Perfil, DFT y Holiday Test (FMT-SGM-COAT-652).',
    linkedCodes: ['P19', 'P20', 'P21'],
  },
  {
    id: 'etapa-7',
    stageNum: 'Etapa 07',
    title: 'Examinación NDT Final, Vacuum Box y Prueba Hidrostática / Exención',
    normaRefs: 'API 653 Sec. 12 · Anexo F · ASME V',
    objective:
      'Confirmar estanqueidad y resistencia estructural al 100% antes de cerrar el tanque.',
    steps: [
      'Ejecutar VT 100% en cordones nuevos, parches, insertos y sellos.',
      'Aplicar Vacuum Box (5–8 PSI) con solución jabonosa al 100% de cordones de fondo y unión pared-fondo.',
      'Realizar RT/PAUT en juntas a tope reparadas de pared y prueba neumática 15 PSI en refuerzos de boquillas.',
      'Ejecutar Prueba Hidrostática 24 h (monitoreo 25/50/75/100%) o documentar Exención formal Sec. 12.3.2.',
    ],
    requiredPersonnel: 'Inspectores NDT Nivel II/III, Inspector Autorizado API 653, Residente y QA/QC.',
    equipmentAndMaterials: [
      'Cajas de vacío plana/angular con vacuómetro calibrado, equipos RT/PAUT y manómetros 15 PSI.',
    ],
    acceptanceCriteria: 'Cero burbujas en Vacuum Box; 0 defectos rechazables NDT; 0 fugas en prueba hidrostática.',
    deliverables: 'Certificados NDT/Vacuum Box (FMT-SGM-NDT-653) y Acta Hidrostática o Exención Sec. 12.3.2.',
    linkedCodes: ['P10', 'P22', 'P23'],
  },
  {
    id: 'etapa-8',
    stageNum: 'Etapa 08',
    title: 'Placa API 653, Retorno a Servicio, Dossier Sec. 13 y Rutinas CBM',
    normaRefs: 'API 653 Sec. 13 y 6.3.1 · NACE SP0169 · ISO 10816-3',
    objective:
      'Cerrar trazablemente la parada, normalizar el tanque y activar el monitoreo continuo en servicio.',
    steps: [
      'Limpieza final FME, retiro de andamios y cierre de manholes con empacaduras nuevas y torque calibrado.',
      'Retiro cruzado de bridas ciegas (raquetas) y candados LOTO junto a Operaciones.',
      'Fijar Placa de Identificación API 653 (Sec. 13.1) adyacente a la placa API 650.',
      'Compilar y firmar el Dossier Permanente As-Built (Sec. 13.2).',
      'Activar Rutina Mensual Anexo C.1 (RUT-M01), termografía, vibraciones y protección catódica.',
    ],
    requiredPersonnel: 'Ingeniero Residente, Inspector Autorizado API 653, QA/QC, SIAHO y Custodio Operacional.',
    equipmentAndMaterials: [
      'Placa inoxidable API 653 Sec. 13.1, torquímetro calibrado y Dossier foliado físico/digital.',
    ],
    acceptanceCriteria: '100% raquetas retiradas, placa fijada, dossier firmado y acta de entrega liberada.',
    deliverables: 'Dossier As-Built Sec. 13 (FMT-SGM-DOSS-653) y Acta de Entrega.',
    linkedCodes: ['P23', 'P24', 'RUT-M01', 'CBM-IRT', 'CBM-VIB', 'CBM-PC'],
  },
];

export const API653_REFERENCE_CODES: Api653ReferenceCodeRecord[] = [
  { id: 'ref-653', code: 'API Std 653', org: 'API', title: 'Tank Inspection, Repair, Alteration, and Reconstruction', usageInApi653: 'Norma rectora integral para tanques atmosféricos en servicio.', mandatorySections: 'Sec. 1–13 y Anexos A–S' },
  { id: 'ref-650', code: 'API Std 650', org: 'API', title: 'Welded Tanks for Oil Storage', usageInApi653: 'Diseño original, materiales, eficiencia de juntas, sellos Anexo H y pruebas 7.3.', mandatorySections: 'Sec. 4, 7, 8 y 10' },
  { id: 'ref-651', code: 'API RP 651', org: 'API', title: 'Cathodic Protection of Aboveground Petroleum Storage Tanks', usageInApi653: 'Criterios para prevenir corrosión inferior y extender intervalos de fondo.', mandatorySections: 'Sec. 4.4, 6.4' },
  { id: 'ref-652', code: 'API RP 652', org: 'API', title: 'Linings of Aboveground Petroleum Storage Tank Bottoms', usageInApi653: 'Permite MRT mínimo 0.050 in con revestimiento reforzado grueso.', mandatorySections: 'Sec. 4.4, 6.4' },
  { id: 'ref-575', code: 'API RP 575', org: 'API', title: 'Inspection Practices for Atmospheric & Low-Pressure Storage Tanks', usageInApi653: 'Guía práctica de mecanismos de daño y técnicas de inspección en campo.', mandatorySections: 'Sec. 6' },
  { id: 'ref-579', code: 'API 579-1 / FFS-1', org: 'API', title: 'Fitness-For-Service', usageInApi653: 'Evaluación avanzada de abolladuras, laminaciones, asentamientos y picaduras severas.', mandatorySections: 'Sec. 4 y Anexo B' },
  { id: 'ref-2015', code: 'API Std 2015', org: 'API', title: 'Requirements for Safe Entry and Cleaning of Petroleum Storage Tanks', usageInApi653: 'Requisitos obligatorios de aislamiento, desgasificación y espacio confinado.', mandatorySections: 'Sec. 2 y Etapa 02' },
  { id: 'ref-2016', code: 'API RP 2016', org: 'API', title: 'Guidelines for Entering and Cleaning Petroleum Storage Tanks', usageInApi653: 'Prácticas operativas de ventilación, limpieza y manejo de borras.', mandatorySections: 'Sec. 2 y Etapa 02' },
  { id: 'ref-2201', code: 'API RP 2201', org: 'API', title: 'Safe Hot Tapping Practices in the Petroleum Industry', usageInApi653: 'Criterios de seguridad y soldadura en vivo sobre tanques con producto.', mandatorySections: 'Sec. 9.14' },
  { id: 'ref-asme5', code: 'ASME Sec. V', org: 'ASME', title: 'Nondestructive Examination', usageInApi653: 'Procedimientos y criterios de ejecución para VT, MT, PT, RT y UT.', mandatorySections: 'Sec. 12 y Anexo F' },
  { id: 'ref-asme8', code: 'ASME Sec. VIII Div. 1', org: 'ASME', title: 'Rules for Construction of Pressure Vessels', usageInApi653: 'Estándares de aceptación radiográfica (UW-51 / UW-52) y MT/PT.', mandatorySections: 'Sec. 12.1 / 12.2' },
  { id: 'ref-asme9', code: 'ASME Sec. IX', org: 'ASME', title: 'Welding, Brazing, and Fusing Qualifications', usageInApi653: 'Calificación obligatoria de WPS, PQR y soldadores (WPQ).', mandatorySections: 'Sec. 11' },
  { id: 'ref-asnt', code: 'ASNT SNT-TC-1A', org: 'ASNT', title: 'Qualification and Certification of NDT Personnel', usageInApi653: 'Requisitos de certificación Niveles I, II y III para ensayos NDT.', mandatorySections: 'Sec. 12 y Anexo F' },
  { id: 'ref-sspc', code: 'SSPC-SP10 / PA 2', org: 'SSPC / NACE', title: 'Near-White Blast Cleaning & DFT Measurement', usageInApi653: 'Preparación de superficie y control estadístico de espesores de pintura.', mandatorySections: 'Etapa 06' },
  { id: 'ref-nace', code: 'NACE SP0188 / SP0169', org: 'SSPC / NACE', title: 'Discontinuity (Holiday) Testing & Cathodic Protection', usageInApi653: 'Continuidad dieléctrica en revestimientos y protección catódica.', mandatorySections: 'Etapa 06 y CBM' },
  { id: 'ref-nfpa', code: 'NFPA 11 / 15 / 30 / 326', org: 'NFPA', title: 'Espuma, Enfriamiento, Líquidos Inflamables y Limpieza Segura', usageInApi653: 'Sistemas contraincendios de tanques, diques y control de vapores.', mandatorySections: 'Etapas 01, 02, 05' },
  { id: 'ref-osha', code: 'OSHA 1910.147', org: 'OSHA / ISO', title: 'Control of Hazardous Energy (LOTO)', usageInApi653: 'Bloqueo y etiquetado previo a la apertura de tanques y bombas.', mandatorySections: 'Etapa 01' },
];

export const API653_TABLE_4_1_STRESS: Api653AllowableStressRow[] = [
  { material: 'ASTM A36', standard: 'API 650 (Ed. recientes)', yieldPsi: '36,000', tensilePsi: '58,000–80,000', allowableSPsi: 23600, allowableSMpa: 163, notes: 'Acero estructural más común en virolas y fondo.' },
  { material: 'ASTM A283 Gr. C', standard: 'API 650 / 12C', yieldPsi: '30,000', tensilePsi: '55,000–65,000', allowableSPsi: 21300, allowableSMpa: 147, notes: 'Frecuente en tanques construidos 1950–1985.' },
  { material: 'ASTM A516 Gr. 60', standard: 'API 650', yieldPsi: '32,000', tensilePsi: '60,000–80,000', allowableSPsi: 23600, allowableSMpa: 163, notes: 'Buena tenacidad a baja temperatura (fractura frágil).' },
  { material: 'ASTM A516 Gr. 70', standard: 'API 650', yieldPsi: '38,000', tensilePsi: '70,000–90,000', allowableSPsi: 28000, allowableSMpa: 193, notes: 'Usado en anillos inferiores de gran diámetro/altura.' },
  { material: 'ASTM A537 Cl. 1', standard: 'API 650', yieldPsi: '50,000', tensilePsi: '70,000–90,000', allowableSPsi: 28000, allowableSMpa: 193, notes: 'Normalizado de alta resistencia.' },
  { material: 'ASTM A7 (histórico)', standard: 'API 12C', yieldPsi: '33,000', tensilePsi: '60,000–72,000', allowableSPsi: 23600, allowableSMpa: 163, notes: 'Común en tanques remachados o soldados antiguos.' },
  { material: 'Desconocido (Sec. 4.3.3.1)', standard: 'API 653', yieldPsi: 'No disp.', tensilePsi: 'No disp.', allowableSPsi: 23600, allowableSMpa: 163, notes: 'Usar S = 23,600 psi solo en cálculo de inspección si no hay datos de ensayo (en prueba hidrostática usar 26,000 psi máx. o menor según estándar).' },
];

export const API653_TABLE_4_2_EFFICIENCY: Api653JointEfficiencyRow[] = [
  { standardPeriod: 'API 650 (1961–presente)', constructionType: 'Soldado a tope (RT completa según API 650 Sec. 8)', jointEfficiencyE: 1.0, notes: 'Estándar moderno para evaluación de anillos sin pérdida por junta.' },
  { standardPeriod: 'API 650 (1961–presente)', constructionType: 'Soldado a tope con RT parcial / spot (sin cumplimiento completo)', jointEfficiencyE: 0.85, notes: 'Conservador cuando no se cuenta con expediente RT completo.' },
  { standardPeriod: 'API 12C (1958–1961)', constructionType: 'Soldado a tope con RT según norma de época', jointEfficiencyE: 0.85, notes: 'Verificar en planos originales si aplica 0.85 o 1.0.' },
  { standardPeriod: 'API 12C (pre-1958)', constructionType: 'Soldado a tope / desconocida', jointEfficiencyE: 0.85, notes: 'Verificar tipo de soldadura en costuras verticales.' },
  { standardPeriod: 'Tanque Remachado', constructionType: 'Junta traslapada o a tope con cubrejunta (doble/triple fila)', jointEfficiencyE: 0.70, notes: 'API 653 Tabla 4.2 especifica 0.45 a 0.90 según número de filas de remaches.' },
];

export const API653_NDT_MATRIX: Api653NdtMatrixRow[] = [
  { component: 'Envolvente (Pared)', weldOrArea: 'Juntas verticales/horizontales nuevas o insertos a tope', sectionRef: 'Sec. 12.1.1 / 12.2', methods: 'VT + RT o UT (PAUT)', extent: '100% intersecciones y por tramos (o 100% para exención 12.3.2)', acceptanceBasis: 'API 650 Sec. 8.1.5 / ASME VIII UW-51' },
  { component: 'Envolvente (Pared)', weldOrArea: 'Parches traslapados y filetes de reparación', sectionRef: 'Sec. 12.1.4', methods: 'VT + MT o PT', extent: '100% del cordón completo', acceptanceBasis: 'Sin grietas, poros ni socavaciones > 1/64"' },
  { component: 'Unión Pared-Fondo', weldOrArea: 'Soldadura de filete interior y exterior', sectionRef: 'Sec. 12.1.5', methods: 'VT + MT o PT + Vacuum Box', extent: '100% raíz y pase final', acceptanceBasis: 'Cero indicaciones lineales; cero burbujas' },
  { component: 'Fondo / Anular', weldOrArea: 'Soldaduras nuevas, traslapes y parches de fondo', sectionRef: 'Sec. 12.1.7', methods: 'VT + Vacuum Box (5–8 PSI) o traza gas', extent: '100% de cordones reparados o nuevos', acceptanceBasis: 'Cero burbujas / fuga detectable' },
  { component: 'Boquillas / Manholes', weldOrArea: 'Placas de refuerzo (agujero testigo 1/4" NPT)', sectionRef: 'Sec. 12.1.2 / API 650 7.3.4', methods: 'Prueba neumática 15 PSI + espuma', extent: '100% de placas nuevas o modificadas', acceptanceBasis: 'Cero burbujas durante verificación' },
  { component: 'Boquillas / Manholes', weldOrArea: 'Cuello a pared y soldaduras de inserción', sectionRef: 'Sec. 12.1.2', methods: 'VT + MT o PT', extent: '100% interior y exterior', acceptanceBasis: 'ASME VIII Apéndice 6 / 8' },
  { component: 'Techo y Pontones', weldOrArea: 'Costuras de lámina de techo y pontones', sectionRef: 'Sec. 12.1.8', methods: 'VT + Vacuum Box / Neumática 2–3 PSI', extent: '100% áreas reparadas', acceptanceBasis: 'Cero fugas' },
  { component: 'Revestimiento Fondo', weldOrArea: 'Recubrimiento epóxico grueso API 652', sectionRef: 'NACE SP0188', methods: 'DFT (SSPC-PA 2) + Holiday Test', extent: '100% de la superficie recubierta', acceptanceBasis: '0 holidays; DFT dentro de TDS' },
];

export const API653_BRITTLE_FRACTURE_STEPS: Api653BrittleStep[] = [
  {
    id: 'bf-1',
    stepNum: 1,
    question: '¿El espesor nominal de la virola más gruesa del tanque es ≤ 0.50 in (12.7 mm)?',
    criteria: 'API 653 Sec. 5.3.2 — Exención por bajo espesor',
    yesOutcome: 'EXENTO de falla por fractura frágil (tanque seguro para servicio estándar).',
    noOutcome: 'Continúe al Paso 2 para evaluar la temperatura y el esfuerzo de operación.',
    nextOnNo: 'bf-2',
  },
  {
    id: 'bf-2',
    stepNum: 2,
    question: '¿El tanque fue construido o evaluado conforme a API 650 (7ma edición o posterior) con requisitos vigentes de tenacidad?',
    criteria: 'API 653 Sec. 5.3.1',
    yesOutcome: 'EXENTO (acero con tenacidad al impacto garantizada por API 650 moderno).',
    noOutcome: 'Continúe al Paso 3.',
    nextOnNo: 'bf-3',
  },
  {
    id: 'bf-3',
    stepNum: 3,
    question: '¿El esfuerzo de membrana en servicio es ≤ 7,000 psi (48.3 MPa) en todas las virolas?',
    criteria: 'API 653 Sec. 5.3.3 — Exención por bajo esfuerzo',
    yesOutcome: 'EXENTO por esfuerzo reducido (≤ 7 ksi).',
    noOutcome: 'Continúe al Paso 4.',
    nextOnNo: 'bf-4',
  },
  {
    id: 'bf-4',
    stepNum: 4,
    question: '¿El tanque ha sido sometido previamente a Prueba Hidrostática completa (≥ 100% de altura) con temperatura de agua adecuada?',
    criteria: 'API 653 Sec. 5.3.4 / Fig. 5.1',
    yesOutcome: 'Continúe al Paso 5 para verificar si hubo reparaciones mayores posteriores.',
    noOutcome: 'NO EXENTO — Requiere evaluación por curva Figura 5.2 o ejecutar Prueba Hidrostática.',
    nextOnYes: 'bf-5',
  },
  {
    id: 'bf-5',
    stepNum: 5,
    question: '¿La temperatura mínima del metal en servicio (MDMT) se mantiene ≥ 60 °F sobre la temperatura de transición de la Figura 5.2 (ej. clima tropical Guatire)?',
    criteria: 'API 653 Fig. 5.2 — Curvas de exención por material',
    yesOutcome: 'EXENTO siempre que no existan alteraciones críticas sin NDT 100% (verificar Sec. 12.3.2 si hubo soldadura mayor).',
    noOutcome: 'NO EXENTO — Ejecutar Prueba Hidrostática a temperatura segura o restringir nivel/temperatura operativa.',
  },
];

export const API653_CHECKLISTS_DATA: Api653ChecklistItem[] = [
  // C.1 En Servicio
  { id: 'c1-1', group: 'C1', category: 'Cimentación', codeRef: 'Anexo C.1.1', description: 'Anillo de concreto sin grietas estructurales, desconchamiento ni erosión perimetral.', verifyAction: 'Inspección visual 360° y drenaje del dique.' },
  { id: 'c1-2', group: 'C1', category: 'Cimentación', codeRef: 'Anexo C.1.1', description: 'Sellado íntegro entre fondo exterior y base de concreto sin entrada de agua.', verifyAction: 'Verificar sello asfáltico/elastómero.' },
  { id: 'c1-3', group: 'C1', category: 'Envolvente', codeRef: 'Anexo C.1.2', description: 'Sin signos de fugas, exudación en costuras, abombamientos o corrosión activa.', verifyAction: 'Recorrido visual en perímetro y escalera.' },
  { id: 'c1-4', group: 'C1', category: 'Envolvente', codeRef: 'Anexo C.1.2', description: 'Recubrimiento externo, franjas de seguridad y puesta a tierra estática íntegros.', verifyAction: 'Revisar continuidad de cables de tierra.' },
  { id: 'c1-5', group: 'C1', category: 'Accesorios', codeRef: 'Anexo C.1.3', description: 'Válvulas de presión-vacío (P-V), arrestallamas y drenajes libres de obstrucción.', verifyAction: 'Verificar limpieza y sellos.' },
  { id: 'c1-6', group: 'C1', category: 'Techo', codeRef: 'Anexo C.1.4', description: 'Escaleras, barandas, plataformas y drenaje de techo sin corrosión severa ni agua acumulada.', verifyAction: 'Revisar peldaños y pasamanos.' },
  { id: 'c1-7', group: 'C1', category: 'Techo Flotante', codeRef: 'Anexo C.1.5', description: 'Sellos primarios/secundarios continuos, sin rasgaduras ni emanación de vapores.', verifyAction: 'Observar desde plataforma superior.' },
  { id: 'c1-8', group: 'C1', category: 'SCI / Seguridad', codeRef: 'Anexo C.1.6', description: 'Cámaras de espuma, anillo de enfriamiento y dique despejados y accesibles.', verifyAction: 'Verificar válvulas de diluvio y dique.' },
  // C.2 Fuera de Servicio
  { id: 'c2-1', group: 'C2', category: 'Interior Fondo', codeRef: 'Anexo C.2.1', description: 'Fondo limpio, seco y libre de hidrocarburos/borras para escaneo MFL 100%.', verifyAction: 'Verificar certificado Libre de Gases LEL = 0%.' },
  { id: 'c2-2', group: 'C2', category: 'Interior Fondo', codeRef: 'Anexo C.2.1', description: 'Barrido MFL completo + validación puntual UT en todas las indicaciones relevantes.', verifyAction: 'Confirmar calibración contra bloque patrón.' },
  { id: 'c2-3', group: 'C2', category: 'Zona Crítica', codeRef: 'Anexo C.2.2', description: 'Inspección visual y MT/PT en unión interna pared-fondo (franja 3 in).', verifyAction: 'Revisar socavaciones y grietas.' },
  { id: 'c2-4', group: 'C2', category: 'Envolvente Int.', codeRef: 'Anexo C.2.3', description: 'Evaluación de corrosión en interfaz líquido-vapor y picaduras en anillos inferiores.', verifyAction: 'Medir profundidad con galga y UT.' },
  { id: 'c2-5', group: 'C2', category: 'Techo Interior', codeRef: 'Anexo C.2.4', description: 'Vigas, columnas, soportes y láminas de techo verificados por pérdida de espesor.', verifyAction: 'UT en puntos críticos y uniones.' },
  { id: 'c2-6', group: 'C2', category: 'Pontones', codeRef: 'Anexo C.2.5', description: 'Compartimientos de pontones secos, sin hidrocarburo y probados neumáticamente (2–3 PSI).', verifyAction: 'Registrar acta de hermeticidad.' },
  { id: 'c2-7', group: 'C2', category: 'Topografía', codeRef: 'Anexo B / C.2.6', description: 'Levantamiento ≥ 8 puntos perimetrales, verticalidad, redondez y perfil de fondo.', verifyAction: 'Validar ajuste coseno y límites Sec. 10.5.' },
  { id: 'c2-8', group: 'C2', category: 'Boquillas', codeRef: 'Anexo C.2.7', description: 'Cuellos, bridas, asientos de empacaduras y refuerzos sin corrosión ni grietas.', verifyAction: 'VT + MT/PT + prueba 15 PSI en placas.' },
  // Dossier Sec. 13.2
  { id: 'd-1', group: 'DOSSIER', category: 'Diseño Base', codeRef: 'Sec. 13.2.1', description: 'Planos As-Built originales, hoja de datos del tanque y copia de placa API 650.', verifyAction: 'Archivar digital e impreso.' },
  { id: 'd-2', group: 'DOSSIER', category: 'Cálculos', codeRef: 'Sec. 13.2.2', description: 'Memoria de cálculo t_min, H_max, L, picaduras, MRT, intervalos y fractura frágil.', verifyAction: 'Firma Inspector Autorizado API 653.' },
  { id: 'd-3', group: 'DOSSIER', category: 'Inspección NDT', codeRef: 'Sec. 13.2.3', description: 'Mapas MFL/UT, reporte topográfico Anexo B, MT/PT/RT y certificados de calibración.', verifyAction: 'Firma Nivel II/III ASNT.' },
  { id: 'd-4', group: 'DOSSIER', category: 'Materiales', codeRef: 'Sec. 13.2.4', description: 'Certificados MTR de láminas/tuberías, lotes de electrodos y pintura.', verifyAction: 'Conciliar contra plano de soldaduras.' },
  { id: 'd-5', group: 'DOSSIER', category: 'Soldadura', codeRef: 'Sec. 13.2.5', description: 'WPS/PQR, calificaciones WPQ de soldadores y mapa de estampas As-Built.', verifyAction: 'Verificar vigencia ASME Sec. IX.' },
  { id: 'd-6', group: 'DOSSIER', category: 'Pruebas y Cierre', codeRef: 'Sec. 13.2.6', description: 'Vacuum Box 100%, DFT/Holiday Test, Acta Hidrostática o Exención Sec. 12.3.2 y foto de Placa Sec. 13.1.', verifyAction: 'Firmas Niveles I–IV + Acta de Entrega.' },
];

export const API653_GLOSSARY_DATA: Api653GlossaryTerm[] = [
  { id: 'g-alteration', term: 'Alteración', category: 'Reparación', sectionRef: 'Sec. 3.1', definition: 'Cualquier trabajo en un tanque que cambie sus dimensiones o configuración física (ej. añadir boquillas > NPS 12, cambiar techo o altura de virola).' },
  { id: 'g-repair', term: 'Reparación', category: 'Reparación', sectionRef: 'Sec. 3.24', definition: 'Trabajo necesario para mantener o restaurar un tanque a condición apta para operación segura sin alterar su geometría original.' },
  { id: 'g-critical-zone', term: 'Zona Crítica', abbr: 'CZ', category: 'Concepto', sectionRef: 'Sec. 3.10', definition: 'Porción del fondo o chapa anular comprendida dentro de los 3 in (75 mm) desde el borde interior de la pared, medida radialmente hacia adentro.' },
  { id: 'g-mrt', term: 'Espesor Mínimo Remanente del Fondo', abbr: 'MRT', category: 'Cálculo', sectionRef: 'Sec. 4.4.7', definition: 'Espesor mínimo calculado que tendrá el fondo al final del intervalo operativo. Mínimo 0.100 in sin revestimiento grueso o 0.050 in con API 652.' },
  { id: 'g-tmin', term: 'Espesor Mínimo de Pared', abbr: 't_min', category: 'Cálculo', sectionRef: 'Sec. 4.3.3', definition: 'Espesor estructural mínimo requerido para resistir la presión hidrostática del líquido según diámetro D, altura H, gravedad G, esfuerzo S y eficiencia E.' },
  { id: 'g-rca', term: 'Margen de Corrosión Remanente', abbr: 'RCA', category: 'Cálculo', sectionRef: 'Sec. 6.3.2', definition: 'Diferencia entre el espesor actual medido (t_actual) y el espesor mínimo requerido (t_min). Se divide entre 4N o 2N para fijar intervalos.' },
  { id: 'g-rpb', term: 'Barrera de Prevención de Fugas', abbr: 'RPB', category: 'Seguridad', sectionRef: 'Sec. 3.23', definition: 'Doble fondo, membrana o capa impermeable bajo el tanque que impide contaminación del suelo y permite detectar fugas.' },
  { id: 'g-rbi', term: 'Inspección Basada en Riesgo', abbr: 'RBI', category: 'Inspección', sectionRef: 'Sec. 6.4.3', definition: 'Metodología (API RP 580/581) que combina probabilidad y consecuencia de falla para optimizar/extender intervalos de inspección interna.' },
  { id: 'g-mfl', term: 'Fuga de Flujo Magnético', abbr: 'MFL', category: 'Inspección', sectionRef: 'Anexo G', definition: 'Técnica electromagnética de barrido rápido al 100% del fondo para detectar corrosión del lado suelo (soil-side) y lado producto.' },
  { id: 'g-peaking', term: 'Peaking (Arista Horizontal)', category: 'Cálculo', sectionRef: 'Sec. 10.5.4', definition: 'Desviación radial hacia adentro o afuera en una costura vertical de pared. Límite máximo: 1/2 in medido con plantilla curva de 36 in.' },
  { id: 'g-banding', term: 'Banding (Arista Vertical)', category: 'Cálculo', sectionRef: 'Sec. 10.5.5', definition: 'Desviación radial en una costura horizontal de pared. Límite máximo: 1/2 in medido con regla recta vertical de 36 in.' },
  { id: 'g-hot-tap', term: 'Hot Tapping (Perforación en Caliente)', category: 'Reparación', sectionRef: 'Sec. 9.14', definition: 'Conexión de una boquilla nueva soldando y perforando la envolvente mientras el tanque está en servicio con líquido.' },
  { id: 'g-mdmt', term: 'Temperatura Mínima de Diseño del Metal', abbr: 'MDMT', category: 'Seguridad', sectionRef: 'Sec. 5.3', definition: 'Temperatura más baja del metal prevista en operación/prueba usada en la evaluación de susceptibilidad a fractura frágil.' },
  { id: 'g-vacuum-box', term: 'Prueba de Caja de Vacío', abbr: 'VB', category: 'Inspección', sectionRef: 'Sec. 12.1.7', definition: 'Ensayo de estanqueidad a 5–8 PSI de vacío con solución jabonosa aplicado al 100% de cordones de fondo y parches nuevos.' },
  { id: 'g-holiday', term: 'Prueba de Continuidad Dieléctrica (Holiday Test)', category: 'Inspección', sectionRef: 'NACE SP0188', definition: 'Verificación eléctrica de ausencia de porosidades o pinholes en el revestimiento interno grueso del fondo (API 652).' },
  { id: 'g-loto', term: 'Bloqueo y Etiquetado', abbr: 'LOTO', category: 'Seguridad', sectionRef: 'OSHA 1910.147', definition: 'Control de energías peligrosas (eléctrica, hidráulica, mecánica) mediante candados, tarjetas y bridas ciegas antes de abrir el tanque.' },
];

export const API653_DOC_FORMATS: Api653DocFormatRecord[] = [
  { id: 'fmt-iso', code: 'FMT-SGM-ISO-2015', title: 'Protocolo LOTO y Aislamiento Positivo', discipline: 'SIAHO / LOTO', stageRef: 'Etapa 01', normaRef: 'API 2015 · OSHA 1910.147', purpose: 'Verificación cruzada de candados, etiquetas y bridas ciegas en líneas del tanque.', linkedCodes: ['P01'] },
  { id: 'fmt-conf', code: 'FMT-SGM-CONF-2016', title: 'Certificado Diario de Espacio Confinado y Gases', discipline: 'SIAHO / LOTO', stageRef: 'Etapa 02', normaRef: 'API RP 2016 · NFPA 326', purpose: 'Registro continuo de O₂, LEL, H₂S, CO y autorización de ingreso.', linkedCodes: ['P02', 'P03', 'P04'] },
  { id: 'fmt-mfl', code: 'FMT-SGM-MFL-653', title: 'Mapeo de Barrido Magnético MFL 100% Fondo', discipline: 'NDT / Calidad', stageRef: 'Etapa 03', normaRef: 'API 653 Sec. 6.4 · Anexo G', purpose: 'Consolidado gráfico de anomalías por lámina del piso y placa anular.', linkedCodes: ['P07'] },
  { id: 'fmt-ut', code: 'FMT-SGM-UT-653', title: 'Registro Ultrasónico de Espesores (Virolas/Techo)', discipline: 'NDT / Calidad', stageRef: 'Etapa 03', normaRef: 'API 653 Sec. 6.3.3 · ASME V', purpose: 'Lecturas UT calibradas para alimentar cálculo t_min y tasa de corrosión.', linkedCodes: ['P09'] },
  { id: 'fmt-topo', code: 'FMT-SGM-TOP-ANEXOB', title: 'Levantamiento Topográfico y Asentamiento Anexo B', discipline: 'Integridad / API 653', stageRef: 'Etapa 03', normaRef: 'API 653 Anexo B · Sec. 10.5', purpose: 'Elevaciones perimetrales, verticalidad, redondez y ajuste coseno R².', linkedCodes: ['P08'] },
  { id: 'fmt-calc', code: 'FMT-SGM-CALC-653', title: 'Memoria de Cálculo Idoneidad Sec. 4 y 5', discipline: 'Integridad / API 653', stageRef: 'Etapa 04', normaRef: 'API 653 Sec. 4 / 5 / 6', purpose: 'Sustento matemático de t_min, H_max, MRT, intervalos y fractura frágil.', linkedCodes: ['P06', 'P09'] },
  { id: 'fmt-wld', code: 'FMT-SGM-WLD-653', title: 'Mapa de Soldaduras, Estampas y Trazabilidad MTR', discipline: 'Soldadura', stageRef: 'Etapa 05', normaRef: 'API 653 Sec. 7, 9, 11 · ASME IX', purpose: 'Trazabilidad plancha-colada-electrodo-soldador en reparaciones.', linkedCodes: ['P11', 'P12', 'P13', 'P14'] },
  { id: 'fmt-coat', code: 'FMT-SGM-COAT-652', title: 'Control Ambiental, Perfil, DFT y Holiday Test', discipline: 'Revestimiento', stageRef: 'Etapa 06', normaRef: 'SSPC-SP10 · PA 2 · API 652 · NACE SP0188', purpose: 'Certificación de limpieza, espesores secos y continuidad dieléctrica.', linkedCodes: ['P19', 'P20', 'P21'] },
  { id: 'fmt-ndt', code: 'FMT-SGM-NDT-653', title: 'Certificados Vacuum Box, MT/PT y RT/PAUT', discipline: 'NDT / Calidad', stageRef: 'Etapa 07', normaRef: 'API 653 Sec. 12 · Anexo F', purpose: 'Evidencia formal de estanqueidad y calidad de soldaduras reparadas.', linkedCodes: ['P10', 'P22'] },
  { id: 'fmt-doss', code: 'FMT-SGM-DOSS-653', title: 'Dossier Maestro As-Built y Placa API 653 Sec. 13', discipline: 'Cierre / Sec. 13', stageRef: 'Etapa 08', normaRef: 'API 653 Sec. 13.1 / 13.2', purpose: 'Archivo permanente completo y Acta de Entrega Operativa.', linkedCodes: ['P23', 'P24'] },
];
