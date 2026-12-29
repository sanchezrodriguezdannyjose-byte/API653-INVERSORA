// Complete structured technical data extracted from the 3 official attached PDFs:
// 1. 597072976-API-651-Proteccion-Catodica-G05_1573d78c.pdf (36 pp.)
// 2. 429703255-API-653-Lista-chequeo-Insp-TK-FUERA-SERVICIO_07c4eaa0.pdf (14 pp.)
// 3. 374978528-RESUMEN-API-653_96fc51ef.pdf (15 pp., 4th Ed. Apr 2009 + Add. Nov 2013)

export const SUITE_PDF_ASSETS = [
  {
    id: 'api651_pc',
    code: 'API 651 · G05',
    title: 'Protección Catódica y Pararrayos / Puntas Franklin',
    subtitle: 'Secciones 1–11 API 651 + Sistemas de Protección Contra Rayos (4 métodos)',
    pages: 36,
    assetPath: '/assets/aistudio/597072976-API-651-Proteccion-Catodica-G05_1573d78c.pdf',
    fileName: 'API-651-Proteccion-Catodica-G05.pdf',
    sourceNote: 'Autores guía: Crystel Calvo Campos, Kamila Granados Ramos, Yoselín Murillo Solórzano, Iván David Vargas Bolaños.',
  },
  {
    id: 'api653_c2',
    code: 'API 653 · Anexo C.2',
    title: 'Lista de Chequeo — Inspección Tanque Fuera de Servicio',
    subtitle: 'Rev. 0 (02/01/2018) · Secciones C.2.1 a C.2.12 + Nota MFL Rosen',
    pages: 14,
    assetPath: '/assets/aistudio/429703255-API-653-Lista-chequeo-Insp-TK-FUERA-SERVICIO_07c4eaa0.pdf',
    fileName: 'API-653-Lista-Chequeo-Fuera-de-Servicio.pdf',
    sourceNote: 'Referencia interna pág. 14: MFL final report Project No. 057-08-31-1199 (Rosen Inspection Technologies B.V., 11 Oct 2003).',
  },
  {
    id: 'api653_resumen',
    code: 'API 653 · 4ª Ed.',
    title: 'Resumen Condensado — Inspección, Reparación, Alteración y Reconstrucción',
    subtitle: '4ª Ed. Abr 2009 + Addenda Nov 2013 · Secc. 1–13, Tablas 4.1–11.1 y Anexos A–X',
    pages: 15,
    assetPath: '/assets/aistudio/374978528-RESUMEN-API-653_96fc51ef.pdf',
    fileName: 'RESUMEN-API-653-4ta-Ed.pdf',
    sourceNote: 'Edición condensada Rev. 0 (23 Mar 2015). Nota expresa: "Tan solo leer esto no se considera entrenamiento adecuado."',
  },
] as const;

// =====================================================================
// 1. API 651 — PROTECCIÓN CATÓDICA (Secciones 1–11)
// =====================================================================

export interface Api651SectionInfo {
  num: string;
  titulo: string;
  resumen: string;
  puntosClave: string[];
  pdfPages: string;
}

export const API651_SECTIONS: Api651SectionInfo[] = [
  {
    num: '1–3',
    titulo: 'Alcance, Referencias y Definiciones',
    resumen:
      'Establece los requisitos para evaluación, diseño, instalación, operación y mantenimiento de sistemas de protección catódica (PC) en tanques de almacenamiento de acero sobre el suelo.',
    puntosClave: [
      'Alcance: tanques de almacenamiento de acero sobre el suelo (nuevos y existentes).',
      'Referencias normativas principales: API 650, API 653, NACE SP 0575.',
      'Definiciones clave: ánodo, cátodo, electrólito, corriente impresa, ánodo galvánico, electrodo de referencia Cu/CuSO₄ (CSE), polarización.',
    ],
    pdfPages: 'Pág. 2',
  },
  {
    num: '4',
    titulo: 'Corrosión de Tanques de Acero sobre el Suelo',
    resumen:
      'La corrosión es el deterioro de un metal como resultado de una reacción electroquímica con su entorno: el metal base se oxida en el ánodo liberando electrones e iones Fe²⁺, mientras el electrólito (suelo húmedo) conduce corriente iónica hacia el cátodo (donde no ocurre corrosión).',
    puntosClave: [
      'Corrientes parásitas: corriente externa ingresa al fondo sin protección y viaja hacia la zona más cercana a tuberías protegidas generando pérdida severa de metal.',
      'Corrosión interna: ocurre en la cara interior del fondo influenciada por conductividad, temperatura, pH y sólidos disueltos.',
      'Corrosión galvánica: dos metales distintos conectados en un mismo electrólito (ej. tanque de acero al carbono adyacente a tubería de acero inoxidable).',
    ],
    pdfPages: 'Págs. 3–4',
  },
  {
    num: '5',
    titulo: 'Necesidad de Protección Catódica y Plataformas',
    resumen:
      'Evalúa la obligatoriedad y viabilidad de PC considerando historial de diseño/construcción, tipo de servicio, historial de corrosión, suelo y tipo de almohadilla/plataforma bajo el fondo.',
    puntosClave: [
      'Tanques nuevos sobre el suelo: incluir PC en el diseño inicial.',
      'Tanques existentes aéreos: evaluar conforme a API 653.',
      'PC interna: necesaria cuando superficies internas están expuestas a agua, sedimentos u otros agentes corrosivos.',
      'Limitaciones externas: factores que bloquean el flujo de corriente (membranas aislantes, fondos dobles, cavidades de aire) reducen o impiden la eficacia de PC.',
      'Historial a investigar: cimientos/planos/fechas; producto, temperatura y frecuencia de llenado; inspecciones API 653, velocidades de corrosión y problemas en tanques vecinos.',
      'Resistividad del suelo: indica corrosividad; en zonas costeras la lluvia arrastra sales bajo el tanque; fugas del fondo contaminan la plataforma.',
    ],
    pdfPages: 'Págs. 5–8',
  },
  {
    num: '6',
    titulo: 'Métodos de Protección Catódica',
    resumen:
      'Presenta los dos métodos principales para control de corrosión electroquímica: sistemas galvánicos (ánodo de sacrificio) y sistemas de corriente impresa (ICCP).',
    puntosClave: [
      'Galvánicos: metal más activo (ánodo con relleno) conectado eléctricamente al tanque. Sin fuente externa, fácil instalación, mínimo mantenimiento e interferencia; potencial y corriente limitados, suelos de baja resistividad, vida útil corta.',
      'Corriente impresa (ICCP): rectificador CA→CC conectado a ánodos inertes enterrados en relleno de coque. Gran potencial, protege grandes estructuras, salida variable, apto para casi cualquier resistividad; riesgo de interferencia, mayor mantenimiento y costo de capital inicial.',
      'Rectificador típico: (a) transformador reductor de CA y (b) elementos rectificadores (selenio o silicio) para convertir CA en CC.',
      'Materiales de ánodos ICCP: grafito, chatarra de acero, hierro fundido con alto silicio (Fe-Si) y óxidos metálicos mixtos sobre titanio (MMO/Ti).',
    ],
    pdfPages: 'Págs. 9–12',
  },
  {
    num: '7',
    titulo: 'Diseño de Sistemas de Protección Catódica',
    resumen:
      'Establece 6 pilares de diseño (corriente suficiente, vida útil acorde al tanque, rango de ajuste temporal, evitar daño físico, minimizar interferencia, puntos de monitoreo suficientes) tanto para PC externa como interna.',
    puntosClave: [
      'Influencia de revestimientos externos impermeables (Fig. 4): un liner impermeable bloquea la corriente de un lecho remoto; requiere ánodos entre el liner y el fondo del tanque.',
      'Fondo de acero sobre fondo de acero (Fig. 5): el fondo viejo blinda la corriente hacia el fondo nuevo; si se usa PC, instalar ánodos entre ambos fondos.',
      'Selección externa: galvánicos para tanques de diámetro pequeño (< 20 m); corriente impresa para estructuras grandes, desnudas o mal recubiertas.',
      'Requerimiento típico de corriente: 1–2 mA/ft² a temperatura ambiente y 2–8 mA/ft² a temperaturas elevadas.',
      'Factores de diseño externo: tamaño y número de tanques, corriente requerida, resistividad/química/aireación/pH del suelo, interferencia, costo, sistema de contención, recubrimiento, separación ánodo–fondo.',
      'PC interna (NACE SP 0575 Secc. 4 y 5): condicionada por variaciones de nivel, lodos, compatibilidad líquido–ánodos/cables, intervalo de inspección interna y tipo de fondo.',
    ],
    pdfPages: 'Págs. 13–17',
  },
  {
    num: '8',
    titulo: 'Criterios para la Protección Catódica',
    resumen:
      'Criterios eléctricos verificados con voltímetro de alta impedancia y electrodo de referencia cobre/sulfato de cobre (Cu/CuSO₄ — CSE) colocado lo más cerca posible del tanque en múltiples puntos perimetrales (Fig. 6).',
    puntosClave: [
      'Criterio 1 (Aplica — ✓): Potencial negativo (catódico) de al menos −850 mV con corriente aplicada medido respecto a CSE en contacto con el electrólito.',
      'Criterio 2 (Referencia en guía — X / requiere consideración de caída IR): Potencial negativo polarizado de al menos −850 mV relativo a un CSE.',
      'Criterio 3 (Aplica — ✓): Polarización catódica mínima de 100 mV medida desde la superficie metálica del fondo del tanque respecto a un electrodo de referencia en contacto con el electrólito.',
    ],
    pdfPages: 'Pág. 18',
  },
  {
    num: '9',
    titulo: 'Instalación de Sistemas de Protección Catódica',
    resumen:
      'Detalla configuraciones típicas de campo para ánodos galvánicos (Fig. 7) y lechos de corriente impresa poco profundos o profundos en columna de coque (Fig. 8).',
    puntosClave: [
      'Instalación galvánica (Fig. 7): excavación vertical, ánodo encapsulado en relleno especial (backfill), relleno de suelo compactado y cable hacia el tanque.',
      'Lecho poco profundo ICCP (Fig. 8 izq.): múltiples ánodos distribuidos perimetralmente conectados mediante caja de conexiones al positivo (+) del rectificador; conexión negativa (−) al tanque.',
      'Lecho profundo ICCP (Fig. 8 der.): columna profunda rellena de coque (coke breeze) con sellos ambientales requeridos por la autoridad competente.',
    ],
    pdfPages: 'Págs. 19–20',
  },
  {
    num: '10',
    titulo: 'Corrientes de Interferencia',
    resumen:
      'Detección y mitigación de corrientes parásitas o interferencia generada por nuevos lechos anódicos o incremento de corriente en sistemas vecinos.',
    puntosClave: [
      'Detección: estudios de control de corrosión (observaciones eléctricas/físicas) y pruebas de interferencia al instalar un lecho nuevo o aumentar salida.',
      'Control: diseño para minimizar exposición, administrar salida de corriente, unión (bond) para retorno metálico y drenaje auxiliar con ánodos galvánicos.',
    ],
    pdfPages: 'Pág. 21',
  },
  {
    num: '11',
    titulo: 'Operación, Mantenimiento, Seguridad y Registros',
    resumen:
      'Programa continuo de verificación eléctrica, seguridad operativa, acciones correctivas y trazabilidad documental mínima de 5 años.',
    puntosClave: [
      'Secuencia O&M: (1) mediciones e inspecciones eléctricas, (2) pruebas de potencial, (3) verificación de electrodo de referencia, (4) re-energización de dispositivos de PC.',
      'Seguridad: proteger cables contra daño físico y arcos eléctricos; rectificadores y cajas de conexión acordes a reglamento; equipos fuera de áreas clasificadas durante pruebas; precaución en ruptura de tuberías (despolarización).',
      'Estudios obligatorios: antes de energizar sistema nuevo; estudios anuales para garantizar eficacia; evaluar dispositivos de aislamiento en pruebas periódicas; examinar el fondo siempre que sea accesible.',
      'Medidas correctivas: reparar/reemplazar/ajustar componentes, agregar PC suplementaria, eliminar contactos metálicos accidentales, reparar aislamientos defectuosos y resolver interferencias.',
      'Registros (mínimo 5 años): conservar datos de diseño, instalación, operación, mantenimiento, reconocimientos, inspecciones y pruebas salvo regulación local más corta.',
    ],
    pdfPages: 'Págs. 22–26',
  },
];

export const API651_PAD_TYPES = [
  {
    nombre: 'Almohadilla de arena',
    norma: 'ASTM C778 (20–30 o graduada) / ASTM C144',
    caracteristicas:
      'Material más común bajo fondos de tanques. Arena limpia, filtrada y libre de escombros. Instalación en capas sueltas máximas de 6 a 8 pulg. (15 a 20 cm) usando equipos limpios.',
  },
  {
    nombre: 'Plataforma de concreto continuo',
    norma: 'API 651 Secc. 5',
    caracteristicas:
      'Sobre subsuelo estable puede evitar intrusión de agua subterránea y necesidad de PC, aunque puede acumular humedad entre fondo y losa por condensación, lluvia, nieve o inundación.',
  },
  {
    nombre: 'Piedra caliza triturada',
    norma: 'API 651 Secc. 5',
    caracteristicas: 'Capa de piedra caliza triturada o conchas de almejas bajo el fondo del tanque.',
  },
  {
    nombre: 'Plataforma de arena aceitada',
    norma: 'API 651 Secc. 5',
    caracteristicas: 'Reduce penetración directa de agua; requiere evaluación de contaminantes y drenaje.',
  },
  {
    nombre: 'Plataforma de asfalto continua',
    norma: 'API 651 Secc. 5',
    caracteristicas: 'Actúa como barrera física de humedad, aunque puede aislar corriente de lechos remotos.',
  },
  {
    nombre: 'Almohadilla de suelo nativo',
    norma: 'API 651 Secc. 5',
    caracteristicas: 'Alta variabilidad de resistividad, pH y materia orgánica; exige estudio específico de corrosividad.',
  },
] as const;

export const API651_SYSTEM_COMPARISON = [
  { criterio: 'Fuente de energía', galvanico: 'No requiere fuente externa', impresa: 'Requiere rectificador CA → CC' },
  { criterio: 'Diámetro / tamaño recomendado', galvanico: 'Tanques pequeños (< 20 m)', impresa: 'Estructuras grandes (≥ 20 m) o mal recubiertas' },
  { criterio: 'Potencial / salida de corriente', galvanico: 'Limitado / baja salida', impresa: 'Gran potencial / salida variable' },
  { criterio: 'Resistividad del suelo', galvanico: 'Solo suelos de baja resistividad', impresa: 'Aplicable a casi cualquier resistividad' },
  { criterio: 'Instalación', galvanico: 'Relativamente fácil', impresa: 'Más compleja (rectificador, coque, sellos)' },
  { criterio: 'Interferencia con estructuras vecinas', galvanico: 'Problemas mínimos', impresa: 'Posibles problemas de interferencia' },
  { criterio: 'Mantenimiento / monitoreo', galvanico: 'Mínimo y menos frecuente', impresa: 'Mayores costos de mantenimiento' },
  { criterio: 'Costo de capital inicial', galvanico: 'Bajo en instalaciones pequeñas', impresa: 'Mayor en instalaciones pequeñas' },
  { criterio: 'Vida útil', galvanico: 'Esperanza de vida más corta', impresa: 'Larga (acorde al diseño de ánodos y coque)' },
  { criterio: 'Materiales de ánodos típicos', galvanico: 'Metal activo con backfill (ej. Mg / Zn)', impresa: 'Grafito, acero, Fe-Si, MMO en titanio' },
] as const;

// =====================================================================
// 2. PARARRAYOS / PUNTAS FRANKLIN (Págs. 27–35)
// =====================================================================

export type LightningLevel = 1 | 2 | 3 | 4;

export const LIGHTNING_PROTECTION_ANGLE_TABLE: Record<
  LightningLevel,
  Record<20 | 30 | 45 | 60, number | null>
> = {
  1: { 20: 25, 30: null, 45: null, 60: null },
  2: { 20: 35, 30: 25, 45: null, 60: null },
  3: { 20: 45, 30: 35, 45: 25, 60: null },
  4: { 20: 55, 30: 45, 45: 35, 60: 25 },
};

export const LIGHTNING_ROLLING_SPHERE_M: Record<LightningLevel, number> = {
  1: 20,
  2: 30,
  3: 45,
  4: 60,
};

export const LIGHTNING_MESH_SIZE_M: Record<LightningLevel, number> = {
  1: 5,
  2: 10,
  3: 15,
  4: 20,
};

export const LIGHTNING_ESE_DISTANCE_D_M: Record<LightningLevel, number> = {
  1: 20,
  2: 30,
  3: 45,
  4: 60,
};

export const LIGHTNING_ESE_DELTA_L_MAX_M = 60;

export const LIGHTNING_COMPONENTS = [
  {
    nombre: 'Receptores',
    detalle: 'Puntas Franklin o mallas conductoras ubicadas en el punto más alto para captar la descarga.',
  },
  {
    nombre: 'Dispositivos de cebado (ESE)',
    detalle: 'Generan ionización del volumen de protección anticipando el trazador ascendente (Δt en µs → ΔL en m, máx. 60 m).',
  },
  {
    nombre: 'Derivadores (Conductores de bajada)',
    detalle: 'Conducen la corriente de descarga a tierra con la mínima trayectoria y uniones equipotenciales cada 20 m.',
  },
] as const;

export const LIGHTNING_DOWN_CONDUCTOR_SPECS = [
  'Al menos un conductor de bajada por instrumento/receptor, o dos cuando la proyección horizontal es mayor a la vertical o cuando se excedan los 20 m de altura.',
  'Se debe reducir al máximo la longitud de trayectoria del conductor.',
  'Realizar conexiones equipotenciales cada 20 m.',
] as const;

// =====================================================================
// 3. CHECKLIST API 653 — TANQUE FUERA DE SERVICIO (Anexo C.2, 14 págs.)
// =====================================================================

export interface ChecklistC2Item {
  id: string;
  sectionCode: string;
  itemCode: string;
  text: string;
  defaultStatus?: 'OK' | 'N.A.' | 'DEF' | 'PEND';
  appliesTo: 'ambos' | 'fijo' | 'flotante';
}

export interface ChecklistC2Section {
  code: string;
  title: string;
  pdfPages: string;
  items: ChecklistC2Item[];
}

export const API653_C2_CHECKLIST_SECTIONS: ChecklistC2Section[] = [
  {
    code: 'C.2.1',
    title: 'General (Seguridad y Preparación)',
    pdfPages: 'Pág. 1',
    items: [
      { id: 'c21-a', sectionCode: 'C.2.1', itemCode: 'a', text: 'Verificar si el tanque ha sido limpiado, está libre de gases y es seguro para entrar.', appliesTo: 'ambos' },
      { id: 'c21-b', sectionCode: 'C.2.1', itemCode: 'b', text: 'Verificar si el tanque está completamente aislado de las líneas de entrada de producto, de la alimentación de energía eléctrica y de las líneas de vapor.', appliesTo: 'ambos' },
      { id: 'c21-c', sectionCode: 'C.2.1', itemCode: 'c', text: 'Verificar si el techo está debidamente soportado, incluyendo la estructura de soporte del techo y las patas de soporte de los techos flotantes.', appliesTo: 'ambos' },
      { id: 'c21-d', sectionCode: 'C.2.1', itemCode: 'd', text: 'Verificar que no exista riesgo de caída de elementos tales como partes corroídas del techo o su estructura de soporte, estalactitas de asfalto e hidrocarburos atrapados en accesorios bloqueados o no abiertos.', appliesTo: 'ambos' },
      { id: 'c21-e', sectionCode: 'C.2.1', itemCode: 'e', text: 'Verificar que no existe el riesgo de superficies deslizantes en el fondo o el piso del tanque.', appliesTo: 'ambos' },
      { id: 'c21-f', sectionCode: 'C.2.1', itemCode: 'f', text: 'Verificar que las soldaduras en las escaleras y ganchos de izamiento son adecuadas y están en buenas condiciones.', appliesTo: 'ambos' },
      { id: 'c21-g', sectionCode: 'C.2.1', itemCode: 'g', text: 'Verificar si hay superficies con corrosión severa, cordones de soldadura o superficies engrasadas donde se vayan a efectuar soldaduras y que necesiten mejor limpieza, incluido chorro de arena.', appliesTo: 'ambos' },
    ],
  },
  {
    code: 'C.2.2',
    title: 'Exterior del Tanque',
    pdfPages: 'Pág. 1',
    items: [
      { id: 'c22-a', sectionCode: 'C.2.2', itemCode: 'a', text: 'Inspeccionar accesorios que se hayan abierto durante la limpieza, tales como el interior de conexiones a las que se les han removido válvulas, ensambles (lower floating swing sheave assemblies), etc.', appliesTo: 'ambos' },
      { id: 'c22-b', sectionCode: 'C.2.2', itemCode: 'b', text: 'Inspección del techo con ultrasonido o por martilleo.', appliesTo: 'ambos' },
      { id: 'c22-c', sectionCode: 'C.2.2', itemCode: 'c', text: 'Entrar e inspeccionar los compartimientos de los pontones del techo flotante.', appliesTo: 'flotante' },
    ],
  },
  {
    code: 'C.2.3',
    title: 'Fondo — Superficie Interior',
    pdfPages: 'Págs. 1–2',
    items: [
      { id: 'c23-a', sectionCode: 'C.2.3', itemCode: 'a', text: 'Inspección visual y por martilleo del fondo completo usando una linterna sostenida cerca de la superficie y paralela a ella y de acuerdo con el plano de distribución de la lámina.', appliesTo: 'ambos' },
      { id: 'c23-b', sectionCode: 'C.2.3', itemCode: 'b', text: 'Medir la profundidad de las áreas de corrosión local (pitting) y describir su apariencia (bordes con filo, tipo lago, densas, aisladas, etc.).', appliesTo: 'ambos' },
      { id: 'c23-c', sectionCode: 'C.2.3', itemCode: 'c', text: 'Marcar las áreas que requieren parches de reparación o inspección adicional.', appliesTo: 'ambos' },
      { id: 'c23-d', sectionCode: 'C.2.3', itemCode: 'd', text: 'Marcar la localización de probetas de inspección (turning coupons).', appliesTo: 'ambos' },
      { id: 'c23-e', sectionCode: 'C.2.3', itemCode: 'e', text: 'Inspección de todas las soldaduras para verificar si hay corrosión o fugas, especialmente la soldadura cuerpo–fondo.', appliesTo: 'ambos' },
      { id: 'c23-f', sectionCode: 'C.2.3', itemCode: 'f', text: 'Inspeccionar las láminas del borde del fondo (sketches) para verificar si hay corrosión o fugas.', appliesTo: 'ambos' },
      { id: 'c23-g', sectionCode: 'C.2.3', itemCode: 'g', text: 'Verificar la condición de los sumideros internos (sump). Remover líquido remanente para inspección completa y prueba de vacío de las soldaduras; evaluar corrosión lado producto y lado suelo.', appliesTo: 'ambos' },
      { id: 'c23-h', sectionCode: 'C.2.3', itemCode: 'h', text: 'Localizar y marcar cavidades (voids) debajo del fondo.', appliesTo: 'ambos' },
      { id: 'c23-i', sectionCode: 'C.2.3', itemCode: 'i', text: 'Registrar la información del fondo en un esquema utilizando las láminas del fondo como una rejilla; listar identificación, localización y tamaño de parches requeridos.', appliesTo: 'ambos' },
      { id: 'c23-j', sectionCode: 'C.2.3', itemCode: 'j', text: 'Hacer prueba de vacío de las soldaduras de traslape del fondo.', appliesTo: 'ambos' },
      { id: 'c23-k', sectionCode: 'C.2.3', itemCode: 'k', text: 'Inspección por martilleo/ultrasonido de cualquier área localizada que se vea ligeramente descolorida o húmeda (damp).', appliesTo: 'ambos' },
      { id: 'c23-l', sectionCode: 'C.2.3', itemCode: 'l', text: 'Inspección de todos los refuerzos debajo de soportes, orejas (brackets) y ganchos en el fondo.', appliesTo: 'ambos' },
      { id: 'c23-m', sectionCode: 'C.2.3', itemCode: 'm', text: 'Inspección de las láminas de apoyo de las patas de soporte del techo flotante por corrosión, cortaduras o combamiento (dimpling) por carga excesiva.', appliesTo: 'flotante' },
      { id: 'c23-n', sectionCode: 'C.2.3', itemCode: 'n', text: 'Inspeccionar las platinas de base de las columnas de soporte del techo fijo y los elementos de restricción de movimiento en el fondo.', appliesTo: 'fijo' },
      { id: 'c23-o', sectionCode: 'C.2.3', itemCode: 'o', text: 'En zonas sísmicas 3 y 4, verificar que los soportes del techo no estén soldados al fondo y tengan restricción de movimiento horizontal solamente.', appliesTo: 'ambos' },
      { id: 'c23-p', sectionCode: 'C.2.3', itemCode: 'p', text: 'Inspeccionar el área debajo del cable (swing line cable) para verificar cortaduras o defectos por arrastre (dragging).', appliesTo: 'ambos' },
      { id: 'c23-q', sectionCode: 'C.2.3', itemCode: 'q', text: 'Marcar las conexiones antiguas de prueba de aceite y aire para remoción y parcheo.', appliesTo: 'ambos' },
      { id: 'c23-r', sectionCode: 'C.2.3', itemCode: 'r', text: 'Identificar y reportar áreas de depresión en el fondo en las que no hay un adecuado drenaje.', appliesTo: 'ambos' },
      { id: 'c23-s', sectionCode: 'C.2.3', itemCode: 's', text: 'Inspeccionar el recubrimiento del fondo para verificar si hay huecos, levantamiento (disbonding), deterioro y decoloramiento.', appliesTo: 'ambos' },
    ],
  },
  {
    code: 'C.2.4',
    title: 'Cuerpo — Láminas y Soldaduras',
    pdfPages: 'Págs. 2–3',
    items: [
      { id: 'c24-a', sectionCode: 'C.2.4', itemCode: 'a', text: 'En fondos cónicos con inclinación hacia arriba, inspeccionar y medir profundidad de metal perdido por corrosión en 2" a 4" inferiores del cuerpo (área de empozamiento).', appliesTo: 'ambos' },
      { id: 'c24-b', sectionCode: 'C.2.4', itemCode: 'b', text: 'Medir la profundidad de la corrosión localizada (pitting) en cada anillo del cuerpo.', appliesTo: 'ambos' },
      { id: 'c24-c', sectionCode: 'C.2.4', itemCode: 'c', text: 'Inspeccionar y estimar metal perdido por corrosión en las cabezas de los remaches o de los tornillos (N.A. si es soldado).', defaultStatus: 'N.A.', appliesTo: 'ambos' },
      { id: 'c24-d', sectionCode: 'C.2.4', itemCode: 'd', text: 'Inspeccionar detalladamente la junta cuerpo–fondo.', appliesTo: 'ambos' },
      { id: 'c24-e', sectionCode: 'C.2.4', itemCode: 'e', text: 'Verificar daños por ranuras verticales (grooving) ocasionados por protuberancias en el montaje de los sellos.', appliesTo: 'flotante' },
      { id: 'c24-f', sectionCode: 'C.2.4', itemCode: 'f', text: 'Inspeccionar el recubrimiento para verificar huecos, levantamiento (disbonding), deterioro y decoloramiento.', appliesTo: 'ambos' },
      { id: 'c24-g', sectionCode: 'C.2.4', itemCode: 'g', text: 'Verificar áreas desgastadas (rubbing) causadas por excesiva presión de zapatas del sello o luz inadecuada entre cuerpo y techo flotante.', appliesTo: 'flotante' },
      { id: 'c24-h', sectionCode: 'C.2.4', itemCode: 'h', text: 'Verificar indicaciones de fugas de producto por las láminas o las soldaduras.', appliesTo: 'ambos' },
      { id: 'c24-i', sectionCode: 'C.2.4', itemCode: 'i', text: 'En juntas remachadas/apernadas, registrar fugas con fotografías o mapa previo a preparación para pintura (N.A. si es soldado).', defaultStatus: 'N.A.', appliesTo: 'ambos' },
      { id: 'c24-j', sectionCode: 'C.2.4', itemCode: 'j', text: 'Medir el espacio anular (annular space) en intervalos de 40 ft (12 m).', appliesTo: 'flotante' },
      { id: 'c24-k', sectionCode: 'C.2.4', itemCode: 'k', text: 'Verificar la redondez y verticalidad del cuerpo.', appliesTo: 'ambos' },
    ],
  },
  {
    code: 'C.2.5',
    title: 'Cuerpo — Conexiones de Sobre-llenado (Mounted Overflow)',
    pdfPages: 'Pág. 3',
    items: [
      { id: 'c25-a', sectionCode: 'C.2.5', itemCode: 'a', text: 'Inspeccionar si hay corrosión o si el filtrado (screening) es inadecuado.', appliesTo: 'ambos' },
      { id: 'c25-b', sectionCode: 'C.2.5', itemCode: 'b', text: 'Verificar que la conexión de sobre-llenado no está por encima de las válvulas o equipos del tanque.', appliesTo: 'ambos' },
    ],
  },
  {
    code: 'C.2.6',
    title: 'Techo — Superficie Interior y Estructura de Soporte',
    pdfPages: 'Págs. 3–4',
    items: [
      { id: 'c261-a', sectionCode: 'C.2.6', itemCode: '1.a', text: 'Inspeccionar visualmente las láminas del techo por corrosión localizada (pitting), huecos y formación de costras (scale buildup).', appliesTo: 'ambos' },
      { id: 'c261-b', sectionCode: 'C.2.6', itemCode: '1.b', text: 'Inspección por martilleo/ultrasonido de áreas con disminución de espesor (cámara de gas y borde de techos cónicos).', appliesTo: 'ambos' },
      { id: 'c261-c', sectionCode: 'C.2.6', itemCode: '1.c', text: 'Inspeccionar ganchos (clips), soportes (brackets) y brazos soldados a láminas verificando que las ruanas de refuerzo (pads) no estén sueltas.', appliesTo: 'ambos' },
      { id: 'c261-d', sectionCode: 'C.2.6', itemCode: '1.d', text: 'Si no hay ruanas de refuerzo, hacer inspección por líquidos penetrantes (PT) para verificar agrietamiento en soldaduras.', appliesTo: 'ambos' },
      { id: 'c261-e', sectionCode: 'C.2.6', itemCode: '1.e', text: 'Inspeccionar recubrimiento por huecos, levantamiento (disbonding), deterioro y decoloramiento.', appliesTo: 'ambos' },
      { id: 'c261-f', sectionCode: 'C.2.6', itemCode: '1.f', text: 'Hacer prueba de chispa (spark test) al recubrimiento interior si no se tiene previsto aplicar nuevas capas.', appliesTo: 'ambos' },
      { id: 'c262-a', sectionCode: 'C.2.6', itemCode: '2.a', text: 'Inspeccionar columnas de soporte del techo fijo por disminución de espesor en los 2 ft (0.6 m) superiores.', appliesTo: 'fijo' },
      { id: 'c262-b', sectionCode: 'C.2.6', itemCode: '2.b', text: 'En columnas tipo API (dos canales soldadas), verificar que los puntos de soldadura no estén rotos por corrosión.', appliesTo: 'fijo' },
      { id: 'c262-c', sectionCode: 'C.2.6', itemCode: '2.c', text: 'Verificar soldadura de platinas base a columnas y elementos (clips) de restricción de movimiento horizontal.', appliesTo: 'fijo' },
      { id: 'c262-d', sectionCode: 'C.2.6', itemCode: '2.d', text: 'Determinar si columnas en tubo están rellenas de concreto o vacías; si están vacías, verificar agujeros de drenaje abiertos abajo.', appliesTo: 'fijo' },
      { id: 'c262-e', sectionCode: 'C.2.6', itemCode: '2.e', text: 'Inspeccionar y medir espesores de vigas y elementos estructurales (especialmente cerca del centro); reportar pérdidas.', appliesTo: 'fijo' },
      { id: 'c262-f', sectionCode: 'C.2.6', itemCode: '2.f', text: 'Verificar si hay vigas y elementos estructurales sueltos o pandeados.', appliesTo: 'fijo' },
      { id: 'c262-g', sectionCode: 'C.2.6', itemCode: '2.g', text: 'Inspeccionar y medir cartelas por disminución de espesor y firmeza de unión al extremo superior de las columnas.', appliesTo: 'fijo' },
      { id: 'c262-h', sectionCode: 'C.2.6', itemCode: '2.h', text: 'Reportar presencia de brazos en cruz (cross bracing) entre bomba baja de salida y parte superior (futura instalación de techo flotante interno).', appliesTo: 'fijo' },
      { id: 'c262-i', sectionCode: 'C.2.6', itemCode: '2.i', text: 'Inspeccionar y reportar presencia de líneas de choque montadas en el techo (roof-mounted swing line bumpers).', appliesTo: 'fijo' },
      { id: 'c262-j', sectionCode: 'C.2.6', itemCode: '2.j', text: 'Tomar fotografías o hacer esquemas de la estructura de techo si no hay planos disponibles.', appliesTo: 'fijo' },
    ],
  },
  {
    code: 'C.2.7',
    title: 'Techo Fijo — Accesorios',
    pdfPages: 'Pág. 5',
    items: [
      { id: 'c271-a', sectionCode: 'C.2.7', itemCode: '1.a', text: 'Desfogues de inspección e iluminación: verificar corrosión/huecos, estado de pintura y tapa de sello (cover sealing).', appliesTo: 'fijo' },
      { id: 'c271-b', sectionCode: 'C.2.7', itemCode: '1.b', text: 'En tapas sueltas (loose covers), verificar cadena de seguridad en buenas condiciones.', appliesTo: 'fijo' },
      { id: 'c271-c', sectionCode: 'C.2.7', itemCode: '1.c', text: 'En desfogues de iluminación > 30", verificar barras de seguridad.', appliesTo: 'fijo' },
      { id: 'c271-d', sectionCode: 'C.2.7', itemCode: '1.d', text: 'Inspeccionar condición de empaques en tapas apernadas o aseguradas.', appliesTo: 'fijo' },
      { id: 'c272-a', sectionCode: 'C.2.7', itemCode: '2.a', text: 'Conexión de soporte de "staging": inspeccionar condición por corrosión.', appliesTo: 'fijo' },
      { id: 'c273-a', sectionCode: 'C.2.7', itemCode: '3.a', text: 'Respiradores y venteo: inspeccionar y dar mantenimiento a respiradores (breather).', appliesTo: 'fijo' },
      { id: 'c273-b', sectionCode: 'C.2.7', itemCode: '3.b', text: 'Inspeccionar las mallas (screens) de los respiradores y venteo.', appliesTo: 'fijo' },
      { id: 'c274-a', sectionCode: 'C.2.7', itemCode: '4.a', text: 'Desfogues de emergencia P/V: verificar ajuste suficiente para prevenir cascabeleo (chattering) en operación normal.', appliesTo: 'fijo' },
      { id: 'c274-b', sectionCode: 'C.2.7', itemCode: '4.b', text: 'Inspeccionar sellos líquidos de desfogues por corrosión y nivel apropiado de líquido.', appliesTo: 'fijo' },
      { id: 'c275-a', sectionCode: 'C.2.7', itemCode: '5.a', text: 'Desfogue de muestreo (sample hatch): verificar si hay corrosión.', appliesTo: 'fijo' },
      { id: 'c275-b', sectionCode: 'C.2.7', itemCode: '5.b', text: 'Chequear que la tapa de muestreo opera apropiadamente.', appliesTo: 'fijo' },
      { id: 'c275-c', sectionCode: 'C.2.7', itemCode: '5.c', text: 'Si no tiene pozo de medición (gauge well), verificar marcador de distancia "hold-off" y chequear la medida.', appliesTo: 'fijo' },
    ],
  },
  {
    code: 'C.2.8',
    title: 'Techo Flotante (Cubierta, Pontones, Aberturas, Soportes)',
    pdfPages: 'Págs. 5–7',
    items: [
      { id: 'c281-a', sectionCode: 'C.2.8', itemCode: '1.a', text: 'Cubierta (roof deck): inspección por martilleo entre el anillo perimetral (roof rim) y el cuerpo.', appliesTo: 'flotante' },
      { id: 'c281-b', sectionCode: 'C.2.8', itemCode: '1.b', text: 'En servicio de agua ácida (sour water), limpiar y probar juntas soldadas por grietas (N.A. si no aplica).', defaultStatus: 'N.A.', appliesTo: 'flotante' },
      { id: 'c281-c', sectionCode: 'C.2.8', itemCode: '1.c', text: 'Verificar que los drenajes del techo están abiertos o el tapón abierto en caso de lluvia inesperada.', appliesTo: 'flotante' },
      { id: 'c281-d', sectionCode: 'C.2.8', itemCode: '1.d', text: 'En cubiertas planas o cónicas hacia abajo, verificar barrera continua para vapor (vapor dam).', appliesTo: 'flotante' },
      { id: 'c282-a', sectionCode: 'C.2.8', itemCode: '2.a', text: 'Pontones: inspección visual de cada pontón por fugas de producto.', appliesTo: 'flotante' },
      { id: 'c282-b', sectionCode: 'C.2.8', itemCode: '2.b', text: 'Pasar alambre delgado por venteos "cuello de ganso" (gooseneck vents) verificando que estén abiertos.', appliesTo: 'flotante' },
      { id: 'c282-c', sectionCode: 'C.2.8', itemCode: '2.c', text: 'Inspeccionar mecanismos de cierre de cada tapa de huecos de inspección.', appliesTo: 'flotante' },
      { id: 'c282-d', sectionCode: 'C.2.8', itemCode: '2.d', text: 'Clasificar hermeticidad de cada pontón: hermético a vapores, hermético a líquidos (mínimo) o inaceptable.', appliesTo: 'flotante' },
      { id: 'c283-a', sectionCode: 'C.2.8', itemCode: '3.a', text: 'Aberturas (cutouts): inspección visual inferior por daños mecánicos.', appliesTo: 'flotante' },
      { id: 'c283-b', sectionCode: 'C.2.8', itemCode: '3.b', text: 'Inspección visual de soldaduras de aberturas por grietas.', appliesTo: 'flotante' },
      { id: 'c283-c', sectionCode: 'C.2.8', itemCode: '3.c', text: 'Inspección visual de láminas en aberturas por disminución de espesor, pitting o erosión.', appliesTo: 'flotante' },
      { id: 'c283-d', sectionCode: 'C.2.8', itemCode: '3.d', text: 'Medir aberturas de mezclador y registrar espesor de lámina para instalación/reemplazo futuro.', appliesTo: 'flotante' },
      { id: 'c284-a', sectionCode: 'C.2.8', itemCode: '4.a', text: 'Soportes/patas: inspección visual por disminución de espesor.', appliesTo: 'flotante' },
      { id: 'c284-b', sectionCode: 'C.2.8', itemCode: '4.b', text: 'Verificar muesca de drenaje en la parte inferior de cada pata.', appliesTo: 'flotante' },
      { id: 'c284-c', sectionCode: 'C.2.8', itemCode: '4.c', text: 'Verificar que las patas no están pandeadas o golpeadas en la parte inferior.', appliesTo: 'flotante' },
      { id: 'c284-d', sectionCode: 'C.2.8', itemCode: '4.d', text: 'Inspeccionar huecos de pasadores en camisas libres de rebabas.', appliesTo: 'flotante' },
      { id: 'c284-e', sectionCode: 'C.2.8', itemCode: '4.e', text: 'Verificar la verticalidad de todas las patas.', appliesTo: 'flotante' },
      { id: 'c284-f', sectionCode: 'C.2.8', itemCode: '4.f', text: 'Verificar adecuado arrastramiento a través de porción sencilla del techo.', appliesTo: 'flotante' },
      { id: 'c284-g', sectionCode: 'C.2.8', itemCode: '4.g', text: 'Inspeccionar grietas, ruanas de refuerzo internas o soldadura de ruanas superiores alrededor de las patas.', appliesTo: 'flotante' },
      { id: 'c284-h', sectionCode: 'C.2.8', itemCode: '4.h', text: 'Inspeccionar sellos de patas de dos posiciones y tapones de vapor en patas inferiores fijas.', appliesTo: 'flotante' },
      { id: 'c284-i', sectionCode: 'C.2.8', itemCode: '4.i', text: 'En soportes montados en el cuerpo, verificar luz adecuada según movimiento máximo del techo.', appliesTo: 'flotante' },
    ],
  },
  {
    code: 'C.2.9',
    title: 'Conjunto de Sello del Techo Flotante',
    pdfPages: 'Págs. 7–8',
    items: [
      { id: 'c291-a', sectionCode: 'C.2.9', itemCode: '1.a', text: 'Sello primario con zapatas: remover 4 secciones de espuma a 90° para inspección.', appliesTo: 'flotante' },
      { id: 'c291-b', sectionCode: 'C.2.9', itemCode: '1.b', text: 'Inspeccionar accesorios de fijación al anillo perimetral (corrosión, soldaduras rotas, desgaste en pasadores).', appliesTo: 'flotante' },
      { id: 'c291-c', sectionCode: 'C.2.9', itemCode: '1.c', text: 'Inspeccionar ganchos soldados al roof rim (espesor, pandeos, soldaduras rotas).', appliesTo: 'flotante' },
      { id: 'c291-d', sectionCode: 'C.2.9', itemCode: '1.d', text: 'Inspeccionar zapatas por disminución de espesor o perforaciones.', appliesTo: 'flotante' },
      { id: 'c291-e', sectionCode: 'C.2.9', itemCode: '1.e', text: 'Inspeccionar tornillos, ganchos y accesorios sin daños.', appliesTo: 'flotante' },
      { id: 'c291-f', sectionCode: 'C.2.9', itemCode: '1.f', text: 'Inspeccionar membrana del sello por deterioro, endurecimiento, perforaciones o rasgaduras.', appliesTo: 'flotante' },
      { id: 'c291-g', sectionCode: 'C.2.9', itemCode: '1.g', text: 'Medir longitud de membrana desde parte superior de zapata hasta roof rim y contrastar con espacio anular máximo.', appliesTo: 'flotante' },
      { id: 'c291-h', sectionCode: 'C.2.9', itemCode: '1.h', text: 'Verificar luz de zapatas sobre cuellos de conexiones, mezcladores, etc.', appliesTo: 'flotante' },
      { id: 'c291-i', sectionCode: 'C.2.9', itemCode: '1.i', text: 'Verificar que zapatas no presenten daños por choque contra cuellos de conexiones o mezcladores.', appliesTo: 'flotante' },
      { id: 'c292-a', sectionCode: 'C.2.9', itemCode: '2.a', text: 'Sello primario toroidal: inspeccionar membrana por desgaste, deterioro, endurecimiento, perforaciones o rasgaduras.', defaultStatus: 'N.A.', appliesTo: 'flotante' },
      { id: 'c292-b', sectionCode: 'C.2.9', itemCode: '2.b', text: 'Inspeccionar sistema de empuje del sello hacia abajo (no alabeado ni torcido).', defaultStatus: 'N.A.', appliesTo: 'flotante' },
      { id: 'c292-c', sectionCode: 'C.2.9', itemCode: '2.c', text: 'Inspeccionar espuma por absorción de líquido o deterioro.', defaultStatus: 'N.A.', appliesTo: 'flotante' },
      { id: 'c293-a', sectionCode: 'C.2.9', itemCode: '3.a', text: 'Sello secundario en roof rim: inspeccionar barra de tornillos por corrosión y soldaduras rotas.', appliesTo: 'flotante' },
      { id: 'c293-b', sectionCode: 'C.2.9', itemCode: '3.b', text: 'Medir y hacer plano de reporte de luz de separación entre cuerpo y sello.', appliesTo: 'flotante' },
      { id: 'c293-c', sectionCode: 'C.2.9', itemCode: '3.c', text: 'Inspección visual desde abajo verificando perforaciones mediante paso de luz.', appliesTo: 'flotante' },
      { id: 'c293-d', sectionCode: 'C.2.9', itemCode: '3.d', text: 'Inspeccionar membrana/elemento de sello por deterioro o endurecimiento por tostadura.', appliesTo: 'flotante' },
      { id: 'c293-e', sectionCode: 'C.2.9', itemCode: '3.e', text: 'Inspeccionar pestaña de contacto con el cuerpo y verificar ausencia de obstrucciones encima del techo.', appliesTo: 'flotante' },
    ],
  },
  {
    code: 'C.2.10',
    title: 'Accesorios del Techo Flotante (Subsecciones C.2.10.1 – C.2.10.10)',
    pdfPages: 'Págs. 8–10',
    items: [
      { id: 'c2101', sectionCode: 'C.2.10', itemCode: '1', text: 'C.2.10.1 Entradas de inspección de hombre en techo (cuellos por pitting/espesor y ítems b–c del formato PDF).', appliesTo: 'flotante' },
      { id: 'c2102', sectionCode: 'C.2.10', itemCode: '2', text: 'C.2.10.2 Venteo del anillo perimetral del techo (ítems a–c del formato PDF).', appliesTo: 'flotante' },
      { id: 'c2103', sectionCode: 'C.2.10', itemCode: '3', text: 'C.2.10.3 Rompe-vacío tipo respirador (ítems a–b del formato PDF).', appliesTo: 'flotante' },
      { id: 'c2104', sectionCode: 'C.2.10', itemCode: '4', text: 'C.2.10.4 Rompe-vacío tipo mecánico (ítems a–b del formato PDF).', appliesTo: 'flotante' },
      { id: 'c2105', sectionCode: 'C.2.10', itemCode: '5', text: 'C.2.10.5 Drenajes del techo — sistema abierto, incluyendo drenajes de emergencia (ítems a–c).', appliesTo: 'flotante' },
      { id: 'c2106', sectionCode: 'C.2.10', itemCode: '6', text: 'C.2.10.6 Drenajes del techo — sistema cerrado, drenajes planos / drain basins (ítems a–g).', appliesTo: 'flotante' },
      { id: 'c2107', sectionCode: 'C.2.10', itemCode: '7', text: 'C.2.10.7 Drenajes del techo — sistema cerrado, línea fija en fondo del tanque (ítems a–c).', appliesTo: 'flotante' },
      { id: 'c2108', sectionCode: 'C.2.10', itemCode: '8', text: 'C.2.10.8 Drenajes del techo — sistema cerrado, tubería flexible (ítems a–d).', appliesTo: 'flotante' },
      { id: 'c2109', sectionCode: 'C.2.10', itemCode: '9', text: 'C.2.10.9 Drenajes del techo — sistema cerrado, junta articulada (ítems a–d).', appliesTo: 'flotante' },
      { id: 'c21010', sectionCode: 'C.2.10', itemCode: '10', text: 'C.2.10.10 Sistema de automedición y alarma (ítems a–p del formato PDF).', appliesTo: 'flotante' },
    ],
  },
  {
    code: 'C.2.11',
    title: 'Accesorios Comunes del Tanque (Subsecciones C.2.11.1 – C.2.11.8)',
    pdfPages: 'Págs. 10–12',
    items: [
      { id: 'c2111', sectionCode: 'C.2.11', itemCode: '1', text: 'C.2.11.1 Pozo de medición (ítems a–q del formato PDF: corrosión, verticalidad, guía, tapones y sellos).', appliesTo: 'ambos' },
      { id: 'c2112', sectionCode: 'C.2.11', itemCode: '2', text: 'C.2.11.2 Sistema de muestreo / abertura de muestreo en techo — roof sample hatches (ítems a–f).', appliesTo: 'ambos' },
      { id: 'c2113', sectionCode: 'C.2.11', itemCode: '3', text: 'C.2.11.3 Conexiones del cuerpo (boquillas, bridas, refuerzos, ítems a–d).', appliesTo: 'ambos' },
      { id: 'c2114', sectionCode: 'C.2.11', itemCode: '4', text: 'C.2.11.4 Conexiones del cuerpo que se proyectan interiormente (ítems a–g).', appliesTo: 'ambos' },
      { id: 'c2115', sectionCode: 'C.2.11', itemCode: '5', text: 'C.2.11.5 Difusores y sistema de aire de "enrollamiento" / air rolling (ítems a–e).', appliesTo: 'ambos' },
      { id: 'c2116', sectionCode: 'C.2.11', itemCode: '6', text: 'C.2.11.6 Líneas de "balanceo" / swing lines (ítems a–s del formato PDF).', appliesTo: 'ambos' },
      { id: 'c2117', sectionCode: 'C.2.11', itemCode: '7', text: 'C.2.11.7 Estructura de los calentadores de las entradas de inspección de hombre (ítems a–b).', appliesTo: 'ambos' },
      { id: 'c2118', sectionCode: 'C.2.11', itemCode: '8', text: 'C.2.11.8 Platinas de desgaste de los mezcladores y soportes de los deflectores (ítems a–c).', appliesTo: 'ambos' },
    ],
  },
  {
    code: 'C.2.12',
    title: 'Estructura de Acceso del Tanque (Subsecciones C.2.12.1 – C.2.12.5)',
    pdfPages: 'Págs. 12–13',
    items: [
      { id: 'c2121', sectionCode: 'C.2.12', itemCode: '1', text: 'C.2.12.1 Barandas de seguridad (ítems a–f del formato PDF).', appliesTo: 'ambos' },
      { id: 'c2122', sectionCode: 'C.2.12', itemCode: '2', text: 'C.2.12.2 Estructura de la plataforma (ítems a–e del formato PDF).', appliesTo: 'ambos' },
      { id: 'c2123', sectionCode: 'C.2.12', itemCode: '3', text: 'C.2.12.3 Cubierta y rejilla de la plataforma (ítems a–d del formato PDF).', appliesTo: 'ambos' },
      { id: 'c2124', sectionCode: 'C.2.12', itemCode: '4', text: 'C.2.12.4 Escalera fija / en espiral (ítems a–c del formato PDF).', appliesTo: 'ambos' },
      { id: 'c2125', sectionCode: 'C.2.12', itemCode: '5', text: 'C.2.12.5 Escalera rodante de acceso al techo flotante (ítems a–m del formato PDF).', appliesTo: 'flotante' },
    ],
  },
];

// =====================================================================
// 4. RESUMEN API 653 (4ª Ed. Abr 2009 + Add. Nov 2013 — 15 hojas)
// =====================================================================

export interface Api653Table41Row {
  material: string;
  specGroup: 'ASTM' | 'CSA' | 'Desconocido';
  yPsi: number | null;
  tPsi: number | null;
  sLowerPsi: number;
  sUpperPsi: number;
  stLowerPsi: number;
  stUpperPsi: number;
}

export const API653_TABLE_4_1: Api653Table41Row[] = [
  { material: 'A 283-C', specGroup: 'ASTM', yPsi: 30000, tPsi: 55000, sLowerPsi: 23600, sUpperPsi: 26000, stLowerPsi: 26000, stUpperPsi: 27000 },
  { material: 'A 285-C', specGroup: 'ASTM', yPsi: 30000, tPsi: 55000, sLowerPsi: 23600, sUpperPsi: 26000, stLowerPsi: 26000, stUpperPsi: 27000 },
  { material: 'A 36', specGroup: 'ASTM', yPsi: 36000, tPsi: 58000, sLowerPsi: 24900, sUpperPsi: 27400, stLowerPsi: 27400, stUpperPsi: 30100 },
  { material: 'A 131-A, B, CS', specGroup: 'ASTM', yPsi: 34000, tPsi: 58000, sLowerPsi: 24900, sUpperPsi: 27400, stLowerPsi: 27400, stUpperPsi: 30100 },
  { material: 'A 131-EH 36', specGroup: 'ASTM', yPsi: 51000, tPsi: 71000, sLowerPsi: 30500, sUpperPsi: 33500, stLowerPsi: 33500, stUpperPsi: 36800 },
  { material: 'A 573-58', specGroup: 'ASTM', yPsi: 32000, tPsi: 58000, sLowerPsi: 24900, sUpperPsi: 27400, stLowerPsi: 27400, stUpperPsi: 28800 },
  { material: 'A 573-65', specGroup: 'ASTM', yPsi: 35000, tPsi: 65000, sLowerPsi: 27900, sUpperPsi: 30700, stLowerPsi: 30700, stUpperPsi: 31500 },
  { material: 'A 573-70', specGroup: 'ASTM', yPsi: 42000, tPsi: 70000, sLowerPsi: 30000, sUpperPsi: 33000, stLowerPsi: 33000, stUpperPsi: 36300 },
  { material: 'A 516-55', specGroup: 'ASTM', yPsi: 30000, tPsi: 55000, sLowerPsi: 23600, sUpperPsi: 26000, stLowerPsi: 26000, stUpperPsi: 27000 },
  { material: 'A 516-60', specGroup: 'ASTM', yPsi: 32000, tPsi: 60000, sLowerPsi: 25600, sUpperPsi: 28200, stLowerPsi: 28200, stUpperPsi: 28800 },
  { material: 'A 516-65', specGroup: 'ASTM', yPsi: 35000, tPsi: 65000, sLowerPsi: 27900, sUpperPsi: 30700, stLowerPsi: 30700, stUpperPsi: 31500 },
  { material: 'A 516-70', specGroup: 'ASTM', yPsi: 38000, tPsi: 70000, sLowerPsi: 30000, sUpperPsi: 33000, stLowerPsi: 33000, stUpperPsi: 34200 },
  { material: 'A 662-B', specGroup: 'ASTM', yPsi: 40000, tPsi: 65000, sLowerPsi: 27900, sUpperPsi: 30700, stLowerPsi: 30700, stUpperPsi: 33700 },
  { material: 'A 662-C', specGroup: 'ASTM', yPsi: 43000, tPsi: 70000, sLowerPsi: 30000, sUpperPsi: 33000, stLowerPsi: 33000, stUpperPsi: 36300 },
  { material: 'A 537-Class 1', specGroup: 'ASTM', yPsi: 50000, tPsi: 70000, sLowerPsi: 30000, sUpperPsi: 33000, stLowerPsi: 33000, stUpperPsi: 36300 },
  { material: 'A 537-Class 2', specGroup: 'ASTM', yPsi: 60000, tPsi: 80000, sLowerPsi: 34300, sUpperPsi: 37800, stLowerPsi: 37800, stUpperPsi: 41500 },
  { material: 'A 633-C, D', specGroup: 'ASTM', yPsi: 50000, tPsi: 70000, sLowerPsi: 30000, sUpperPsi: 33000, stLowerPsi: 33000, stUpperPsi: 36300 },
  { material: 'A 678-A', specGroup: 'ASTM', yPsi: 50000, tPsi: 70000, sLowerPsi: 30000, sUpperPsi: 33000, stLowerPsi: 33000, stUpperPsi: 36300 },
  { material: 'A 678-B', specGroup: 'ASTM', yPsi: 60000, tPsi: 80000, sLowerPsi: 34300, sUpperPsi: 37800, stLowerPsi: 37800, stUpperPsi: 41500 },
  { material: 'A 737-B', specGroup: 'ASTM', yPsi: 50000, tPsi: 70000, sLowerPsi: 30000, sUpperPsi: 33000, stLowerPsi: 33000, stUpperPsi: 36300 },
  { material: 'A 841', specGroup: 'ASTM', yPsi: 50000, tPsi: 70000, sLowerPsi: 30000, sUpperPsi: 33000, stLowerPsi: 33000, stUpperPsi: 36300 },
  { material: 'A 10', specGroup: 'ASTM', yPsi: 30000, tPsi: 55000, sLowerPsi: 23600, sUpperPsi: 26000, stLowerPsi: 26000, stUpperPsi: 27000 },
  { material: 'A 7', specGroup: 'ASTM', yPsi: 33000, tPsi: 60000, sLowerPsi: 25700, sUpperPsi: 28300, stLowerPsi: 28300, stUpperPsi: 29700 },
  { material: 'A 442-55', specGroup: 'ASTM', yPsi: 30000, tPsi: 55000, sLowerPsi: 23600, sUpperPsi: 26000, stLowerPsi: 26000, stUpperPsi: 27000 },
  { material: 'A 442-60', specGroup: 'ASTM', yPsi: 32000, tPsi: 60000, sLowerPsi: 25600, sUpperPsi: 28200, stLowerPsi: 28200, stUpperPsi: 28800 },
  { material: 'G40.21, 38W', specGroup: 'CSA', yPsi: 38000, tPsi: 60000, sLowerPsi: 25700, sUpperPsi: 28300, stLowerPsi: 28300, stUpperPsi: 31100 },
  { material: 'G40.21, 44W', specGroup: 'CSA', yPsi: 44000, tPsi: 65000, sLowerPsi: 27900, sUpperPsi: 30700, stLowerPsi: 30700, stUpperPsi: 33700 },
  { material: 'G40.21, 50W', specGroup: 'CSA', yPsi: 50000, tPsi: 65000, sLowerPsi: 27900, sUpperPsi: 30700, stLowerPsi: 30700, stUpperPsi: 33700 },
  { material: 'G40.21, 50WT', specGroup: 'CSA', yPsi: 50000, tPsi: 70000, sLowerPsi: 30000, sUpperPsi: 33000, stLowerPsi: 33000, stUpperPsi: 36300 },
  { material: 'Unknown (Desconocido)', specGroup: 'Desconocido', yPsi: 30000, tPsi: 55000, sLowerPsi: 23600, sUpperPsi: 26000, stLowerPsi: 26000, stUpperPsi: 27000 },
];

export const API653_TABLE_4_2_WELDED_E = [
  { standard: 'API 650', edition: '7ª y posterior (1980–Pres.)', type: 'Butt (tope)', e: 1.00, notes: 'Estándar básico' },
  { standard: 'API 650', edition: '7ª y posterior (1980–Pres.)', type: 'Butt (tope)', e: 0.85, notes: 'Anexo A Spot RT' },
  { standard: 'API 650', edition: '7ª y posterior (1980–Pres.)', type: 'Butt (tope)', e: 0.70, notes: 'Anexo A No RT' },
  { standard: 'API 650', edition: '1ª a 6ª (1961–1978)', type: 'Butt (tope)', e: 0.85, notes: 'Estándar básico' },
  { standard: 'API 650', edition: '1ª a 6ª (1961–1978)', type: 'Butt (tope)', e: 1.00, notes: 'Anexos D y G' },
  { standard: 'API 12C', edition: '14ª y 15ª (1957–1958)', type: 'Butt (tope)', e: 0.85, notes: '—' },
  { standard: 'API 12C', edition: '3ª a 13ª (1940–1956)', type: 'Lap (traslape)', e: 0.75, notes: 'Máx. 3/8" t' },
  { standard: 'API 12C', edition: '3ª a 13ª (1940–1956)', type: 'Butt (tope)', e: 0.85, notes: '—' },
  { standard: 'API 12C', edition: '1ª y 2ª (1936–1939)', type: 'Lap (traslape)', e: 0.70, notes: 'Máx. 7/16" t' },
  { standard: 'API 12C', edition: '1ª y 2ª (1936–1939)', type: 'Lap intermitente', e: 0.50, notes: '0.50 + k/5 (máx. 1/4" t)' },
  { standard: 'API 12C', edition: '1ª y 2ª (1936–1939)', type: 'Butt (tope)', e: 0.85, notes: '—' },
  { standard: 'Desconocido', edition: 'Sin registro', type: 'Lap doble / simple', e: 0.70, notes: 'Simple: 0.35 (máx. 3/8" t)' },
  { standard: 'Desconocido', edition: 'Sin registro', type: 'Butt (tope)', e: 0.70, notes: '—' },
] as const;

export const API653_TABLE_4_3_RIVETED_E = [
  { type: 'Lap (traslape)', rows: 1, e: 0.45 },
  { type: 'Lap (traslape)', rows: 2, e: 0.60 },
  { type: 'Lap (traslape)', rows: 3, e: 0.70 },
  { type: 'Lap (traslape)', rows: 4, e: 0.75 },
  { type: 'Butt (tope)', rows: 2, e: 0.75 },
  { type: 'Butt (tope)', rows: 3, e: 0.85 },
  { type: 'Butt (tope)', rows: 4, e: 0.90 },
  { type: 'Butt (tope)', rows: 5, e: 0.91 },
  { type: 'Butt (tope)', rows: 6, e: 0.92 },
] as const;

export const API653_TABLE_4_4_BOTTOM_MRT = [
  { minIn: 0.10, design: 'Fondo/cimentación sin medios de detección ni contención de fuga.' },
  { minIn: 0.05, design: 'Fondo/cimentación con medios de detección y contención de fuga.' },
  { minIn: 0.05, design: 'Recubrimiento reforzado aplicado al fondo (> 0.05" espesor) conforme a API 652.' },
] as const;

export const API653_TABLE_4_5_ANNULAR = [
  { tRange: 't ≤ 0.75"', lt24300: 0.17, lt27000: 0.20, lt29700: 0.23, lt32400: 0.30 },
  { tRange: '0.75" < t ≤ 1.00"', lt24300: 0.17, lt27000: 0.22, lt29700: 0.31, lt32400: 0.38 },
  { tRange: '1.00" < t ≤ 1.25"', lt24300: 0.17, lt27000: 0.26, lt29700: 0.38, lt32400: 0.48 },
  { tRange: '1.25" < t ≤ 1.50"', lt24300: 0.22, lt27000: 0.34, lt29700: 0.47, lt32400: 0.59 },
  { tRange: 't > 1.50"', lt24300: 0.27, lt27000: 0.40, lt29700: 0.53, lt32400: 0.68 },
] as const;

export const API653_TABLE_6_1_SAFEGUARDS = [
  { id: 'frp', safeguard: 'Recubrimiento de fibra de vidrio reforzada lado producto (API 652)', bonusYears: 5 },
  { id: 'thin', safeguard: 'Capa delgada interna (API 652)', bonusYears: 2 },
  { id: 'cp', safeguard: 'Protección Catódica lado suelo del fondo (API 651, instalado/mantenido/inspeccionado)', bonusYears: 5 },
  { id: 'rpb', safeguard: 'Barrera de prevención de liberación (API 650 Anexo I)', bonusYears: 10 },
] as const;

export const API653_FIG_9_1_WELD_SPACING = [
  { dim: 'R', desc: 'Esquina redondeada / placa circular (mín. radio)', tLeHalf: '6 pulg.', tGtHalf: 'Mayor de 6" o 6t' },
  { dim: 'B', desc: 'Distancia a soldadura de fondo / anular', tLeHalf: '6 pulg.', tGtHalf: 'Mayor de 10" o 8t' },
  { dim: 'H', desc: 'Distancia a soldadura horizontal existente', tLeHalf: '3 pulg.', tGtHalf: 'Mayor de 10" o 8t' },
  { dim: 'V', desc: 'Distancia a soldadura vertical existente', tLeHalf: '6 pulg.', tGtHalf: 'Mayor de 10" o 8t' },
  { dim: 'A', desc: 'Separación entre dos placas de reemplazo', tLeHalf: '12 pulg.', tGtHalf: 'Mayor de 12" o 12t' },
  { dim: 'C', desc: 'Cruce soldadura fondo/anular con vertical', tLeHalf: 'Mayor de 3" o 5t', tGtHalf: 'Mayor de 3" o 5t' },
] as const;

export const API653_TABLE_10_1_REINFORCEMENT = [
  { thickness: '≤ 1/2"', vertical: '3/32"', horizontal: '1/8"' },
  { thickness: '> 1/2" a 1"', vertical: '1/8"', horizontal: '3/16"' },
  { thickness: '> 1"', vertical: '3/16"', horizontal: '1/4"' },
] as const;

export const API653_TABLE_10_2_RADII = [
  { diameterFt: '< 40', tolIn: '± 1/2"' },
  { diameterFt: '40 a < 150', tolIn: '± 3/4"' },
  { diameterFt: '150 a < 250', tolIn: '± 1"' },
  { diameterFt: '≥ 250', tolIn: '± 1 1/4"' },
] as const;

export const API653_HOT_TAP_LIMITS = [
  { nps: '≤ 6"', minT: '3/16"', maxTNote: 'Dureza conocida' },
  { nps: '8"', minT: '1/4"', maxTNote: 'Dureza conocida' },
  { nps: '14"', minT: '3/8"', maxTNote: 'Dureza conocida' },
  { nps: '18"', minT: '1/2"', maxTNote: 'Dureza conocida' },
  { nps: '≤ 4" (dureza desconocida)', minT: 'Según evaluación', maxTNote: 'Máxima penetración 4"' },
] as const;

export const API653_RESUMEN_SECTIONS = [
  { num: '1', title: 'Alcance', page: 'Hoja 1', summary: 'Requisitos mínimos de mantenimiento, inspección, reparación, alteración, relocalización y reconstrucción para tanques API 650 / 12C / construidos con o sin código. Reconoce API 579 (FFS) y API 580 (IBR/RBI). Excluye recipientes móviles y equipos fuera del alcance.' },
  { num: '2', title: 'Referencias Básicas', page: 'Hoja 1', summary: 'API 579, 580, 620, 650, 651, 652, 2000, 2003, 2009, 2015, 2016, 2201, 2207, 2217A; ASME; ASNT; ASTM; AWS; NACE.' },
  { num: '3', title: 'Definiciones Clave', page: 'Hoja 1', summary: 'Alteración, Inspector API 653 certificado, Punto de quiebre, Cambio de servicio, Zona crítica (3" radial del borde interior del fondo/anular), Examinador, Inspección externa/en servicio/interna, Reparación/Alteración mayor (penetración >12", reemplazo >12", nuevo fondo, soldadura cuerpo–fondo >12", elevar con gato), Reconstrucción.' },
  { num: '4', title: 'Idoneidad para el Servicio (Techo, Cuerpo, Fondo, Cimentación)', page: 'Hojas 1–3', summary: 'Techo corroído < 0.09" en 10×10". Cuerpo: tmin = 2.6(H−1)DG/(SE) y 2.6HDG/(SE) para áreas corroídas (mín. 0.1"); promediación L = 3.7√(D·t2) máx. 40"; tmin ≥ 60% promedio. Remachados S = 21,000 PSI. Fondo MRT = min(RTbc, RTip) − Or(StPr + UPr), Tabla 4.4 y Tabla 4.5 anular. Cimentación y deterioro de concreto (API 650 B.6 / tolerancia 10.5.6).' },
  { num: '5', title: 'Consideraciones de Fractura Frágil (Fig. 5.1 — 11 pasos)', page: 'Hoja 4', summary: 'Evalúa riesgo en reparación, alteración, reconstrucción o cambio de servicio. Espesor ≤ 1/2", temp. metal ≥ 60 °F (15.6 °C) o esfuerzo membrana < 7 ksi (492 kg/cm²) generalmente mitigan el riesgo. Ver árbol interactivo.' },
  { num: '6', title: 'Inspección y Frecuencias', page: 'Hojas 5–6', summary: 'Rutina mensual (≤ 1 mes). Externa por Inspector certificado: menor de 5 años o RCA/4N (máx. 15 años). UT externa: menor de 5 años o RCA/2N. PC anual API 651. Interna inicial: 10 años (+años Tabla 6.1) o IBR/RBI (20 años sin barrera / 30 años con barrera; revisar cada 10 años máx.). Reportes y registros (6.8–6.9).' },
  { num: '7', title: 'Materiales', page: 'Hoja 6', summary: 'Nuevos cumplen estándar vigente. Placas sin identificación: análisis químico + mecánico (ASTM A6; A370 si aplica impacto). Estructural ASTM A7 descontinuado → ASTM A36 / A992. Consumibles AWS.' },
  { num: '8', title: 'Diseño de Tanques Reconstruidos', page: 'Hoja 6', summary: 'Juntas soldadas nuevas a tope con penetración y fusión completa. Espesores medidos máx. 6 meses antes. Revisar viento/estabilidad, penetraciones y sismo.' },
  { num: '9', title: 'Reparaciones y Alteraciones (Placas, Parches, Boquillas, Fondo, Hot Taps)', page: 'Hojas 6–11', summary: 'Reemplazo mín. 12" o 12t (Fig. 9.1). Parches (9.3): máx. 1/2" t, mín. 3/16", r ≥ 2", máx. 48"×72", E = 0.70/0.35. Zona crítica (9.10.1.2): mín. 2 pasadas, MT/PT, sin inserto a tope adyacente. Techo mín. 3/16" + CA. Hot Taps (9.14): E7018 bajo hidrógeno, P = 1.5·H·G·γ.' },
  { num: '10', title: 'Desmantelamiento y Reconstrucción', page: 'Hojas 11–12', summary: 'Corte y marcado. No soldar bajo lluvia/nieve/hielo o < 0 °F; precalentar a mano (≈140 °F) entre 0–32 °F. Plomo ≤ 1/100 altura (máx. 5"). Redondez Tabla 10.2. Picos máx. 1/2" / bandas máx. 1". Cimentación: anillo concreto ≤ 1/8" en 360° y ≤ 1/4" prom.' },
  { num: '11', title: 'Soldadura y Depósito Controlado (alt. PWHT)', page: 'Hojas 12–13', summary: 'WPS según ASME IX / API 650 Secc. 9 (accesorios no unidos a cuerpo: AWS D1.1 / D1.6). Identificación soldador cada 36". Precalentamiento 150 °C (máx. interpase 315 °C), electrodos H8/H4, post-calentamiento 260 ± 30 °C × 2–4 h.' },
  { num: '12', title: 'Exámenes (END) y Prueba Hidrostática', page: 'Hojas 13–14', summary: 'VT, MT, PT, RT, MFL, UT, caja de vacío. Prueba hidrostática 24 h (12.3.1) para reconstruidos/reparación mayor/aumento severidad. Exención 12.3.2 (S < 7,000 psi, aprobación escrita ingeniero API 653 + dueño). Asentamiento: mín. D(ft)/10 (par, mín. 8, máx. 32 ft).' },
  { num: '13', title: 'Marcas, Placa de Datos y Registros', page: 'Hojas 14–15', summary: 'Placa inox. (Fig. 13.1), letras mín. 5/32", junto a la original. Certificación de diseño/reconstrucción (Fig. 13.2). Conservar cálculos, dibujos, END, radiografías, fractura frágil, asentamientos y prueba hidrostática.' },
] as const;

export const API653_ANNEXES_LIST = [
  { code: 'Anexo A', desc: 'Ediciones anteriores de API 12C (1936+) y API 650 (1961+) para tanques soldados.' },
  { code: 'Anexo B', desc: 'Evaluación de asentamientos: tipos, monitoreo, asentamiento aceptable y reparaciones (15 págs.).' },
  { code: 'Anexo C', desc: 'Listas de verificación para inspección en servicio (C.1) y fuera de servicio (C.2) (17 págs.).' },
  { code: 'Anexo D', desc: 'Certificación de Inspector Autorizado API 653: exámenes, retroactividad y recertificación.' },
  { code: 'Anexo E', desc: 'Reservado (en blanco).' },
  { code: 'Anexo F', desc: 'Resumen de requisitos END (VT, MT, PT, UT, caja de vacío, traza de gas, diésel, fuga aire, RT).' },
  { code: 'Anexo G', desc: 'Calificación de procedimientos y personal para examinación de fondos (MFL / UT).' },
  { code: 'Anexo H', desc: 'Evaluación de servicio similar para extender/definir intervalos de inspección.' },
  { code: 'Anexo I', desc: 'Preguntas y sugerencias de cambios a la norma.' },
  { code: 'Anexo S', desc: 'Tanques de almacenamiento de acero inoxidable austenítico.' },
  { code: 'Anexo SC', desc: 'Tanques mixtos de acero inoxidable y acero al carbono.' },
  { code: 'Anexo X', desc: 'Tanques dúplex de acero inoxidable.' },
] as const;

export interface BrittleStepNode {
  id: string;
  stepNum: number;
  question: string;
  detail: string;
  yesTarget: string | { status: 'safe' | 'assess' | 'hydro'; message: string };
  noTarget: string | { status: 'safe' | 'assess' | 'hydro'; message: string };
}

export const BRITTLE_FRACTURE_TREE_FIG51: Record<string, BrittleStepNode> = {
  'bf-1': {
    id: 'bf-1',
    stepNum: 1,
    question: '¿El tanque cumple con API 650 (7ª edición o posterior) o Apéndice G (5ª/6ª edición)?',
    detail: 'Si no se conoce el material, pueden tomarse muestras de placas representativas o aplicar Paso 2.',
    yesTarget: 'bf-10',
    noTarget: 'bf-2',
  },
  'bf-10': {
    id: 'bf-10',
    stepNum: 10,
    question: '¿Las reparaciones, alteraciones o reconstrucciones cumplen con API 653?',
    detail: 'Todas las reparaciones, alteraciones, reconstrucciones y cambios de servicio deben ajustarse al estándar.',
    yesTarget: { status: 'safe', message: 'Apto para uso — cumple API 650 (7ª+) y API 653 respecto a fractura frágil (Paso 10).' },
    noTarget: 'bf-3',
  },
  'bf-2': {
    id: 'bf-2',
    stepNum: 2,
    question: '¿El tanque continúa operando en el mismo servicio (sin cambio más severo)?',
    detail: 'Muchos tanques históricos no se fabricaron bajo API 650 7ª edición.',
    yesTarget: 'bf-3',
    noTarget: 'bf-11',
  },
  'bf-3': {
    id: 'bf-3',
    stepNum: 3,
    question: '¿Una prueba hidrostática previa demuestra aptitud para el servicio continuo?',
    detail: 'Esto no exime al tanque de otros requisitos de prueba hidrostática de la Sección 12.',
    yesTarget: { status: 'safe', message: 'Apto para uso — respaldado por prueba hidrostática previa satisfactoria (Paso 3).' },
    noTarget: 'bf-4',
  },
  'bf-4': {
    id: 'bf-4',
    stepNum: 4,
    question: '¿El espesor nominal de la pared es ≤ 1/2 pulg. (12.7 mm)?',
    detail: 'Con espesores de 1/2" o menores el riesgo de fractura frágil es mínimo.',
    yesTarget: { status: 'safe', message: 'Apto para uso — espesor nominal ≤ 1/2" (riesgo mínimo de fractura frágil, Paso 4).' },
    noTarget: 'bf-5',
  },
  'bf-5': {
    id: 'bf-5',
    stepNum: 5,
    question: '¿La temperatura del metal del tanque en operación es ≥ 60 °F (15.6 °C)?',
    detail: 'No se conocen fallas por fractura frágil en tanques con temperatura del metal superior a 60 °F.',
    yesTarget: { status: 'safe', message: 'Apto para uso — temperatura de metal ≥ 60 °F / 15.6 °C (Paso 5).' },
    noTarget: 'bf-6',
  },
  'bf-6': {
    id: 'bf-6',
    stepNum: 6,
    question: '¿El esfuerzo de membrana en la pared es < 7,000 PSI (492 kg/cm²)?',
    detail: 'La experiencia indica que el riesgo se eleva significativamente por encima de 7 ksi.',
    yesTarget: { status: 'safe', message: 'Apto para uso — esfuerzo de membrana inferior a 7,000 PSI (Paso 6).' },
    noTarget: 'bf-7',
  },
  'bf-7': {
    id: 'bf-7',
    stepNum: 7,
    question: '¿El acero está exento de prueba de impacto según API 650 Tabla 4-1a/b o API 653 Fig. 5.2?',
    detail: 'Para acero desconocido > 1/2" y > 60 °F, verificar curva en Fig. 5.2 con espesor nominal.',
    yesTarget: { status: 'safe', message: 'Apto para uso — material exento de ensayo de impacto según curva Fig. 5.2 (Paso 7).' },
    noTarget: 'bf-8',
  },
  'bf-8': {
    id: 'bf-8',
    stepNum: 8,
    question: '¿El tanque operó lleno a la temperatura mínima de un día (API 650 Fig. 4-2)?',
    detail: 'Contrastado contra registros meteorológicos históricos del sitio.',
    yesTarget: { status: 'safe', message: 'Apto para uso — condición envolvente validada históricamente (Paso 8).' },
    noTarget: { status: 'assess', message: 'Paso 9: Re-evaluar/re-clasificar (restringir nivel de llenado, elevar temp. mínima de metal o combinación) O ejecutar prueba hidrostática (Paso 3).' },
  },
  'bf-11': {
    id: 'bf-11',
    stepNum: 11,
    question: '¿El nuevo servicio es más severo (mayor gravedad específica o menor temperatura)?',
    detail: 'Todo cambio de servicio debe evaluarse antes de entrar en operación.',
    yesTarget: { status: 'hydro', message: 'Evaluación requerida: verificar cumplimiento API 650 o ejecutar prueba hidrostática / evaluación de ingeniería (Secc. 5.2.3 y 12.3).' },
    noTarget: { status: 'safe', message: 'Continuar en uso — el cambio de servicio no incrementa la severidad respecto al historial (Paso 11).' },
  },
};

export const COMPLEMENTARY_SUMMARIES_LIST = [
  'API 579-2007 (Aptitud para el Servicio — FFS)',
  'API 510-2006 (Inspección de Recipientes)',
  'API 570-2009 (Inspección de Ductos/Tuberías)',
  'API 580-2009 (Inspección Basada en Riesgo — IBR)',
  'API 578-2010 (Identificación Positiva de Materiales — PMI)',
  'API 2201-2003 (Hot Tapping)',
  'API 521 (Despresurización)',
  'API RP 516 / API 576 (Válvulas PSV)',
  'ASME Bridas Ciegas / ASTM A193 Birlos',
] as const;

export const API651_653_STORAGE_KEYS = {
  pcState: 'sgm_api651_pc_state_v1',
  lightningState: 'sgm_lightning_franklin_state_v1',
  checklistC2State: 'sgm_api653_checklist_c2_v1',
} as const;
