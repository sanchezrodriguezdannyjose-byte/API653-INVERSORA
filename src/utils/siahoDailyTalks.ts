import { jsPDF } from 'jspdf';
import { INSTITUTIONAL_META } from '../data/activitiesData';
import { emitLocalStoreChanged } from './cloudSyncBus';
import { drawOfficialLogoInPdf } from './officialLogoAsset';

export const SIAHO_DAILY_TALKS_STORAGE_KEY = 'sgm_api653_siaho_daily_talks_v1';

export type SiahoTalkCategory =
  | 'Espacios Confinados'
  | 'Remoción de Fibra y Polvos'
  | 'Trabajo en Caliente y Soldadura'
  | 'Aislamiento LOTO y Energía'
  | 'Altura y Andamios'
  | 'Izaje, Flota e Hidrolavado'
  | 'Lodos, Ambiente y RACDA'
  | 'Inspección API 653, END e Hidrostática';

export const SIAHO_TALK_CATEGORIES: SiahoTalkCategory[] = [
  'Espacios Confinados',
  'Remoción de Fibra y Polvos',
  'Trabajo en Caliente y Soldadura',
  'Aislamiento LOTO y Energía',
  'Altura y Andamios',
  'Izaje, Flota e Hidrolavado',
  'Lodos, Ambiente y RACDA',
  'Inspección API 653, END e Hidrostática',
];

export interface SiahoTalkScriptBlock {
  id: 'apertura' | 'riesgos' | 'controles' | 'verificacion';
  label: string;
  startSecond: number;
  endSecond: number;
  talkingPoint: string;
}

export interface SiahoDailyTopicTemplate {
  id: string;
  code: string;
  title: string;
  category: SiahoTalkCategory;
  pdvsaNormRef: string;
  api653Ref: string;
  applicableTanksOrFronts: string;
  objective: string;
  scriptBlocks: [
    SiahoTalkScriptBlock,
    SiahoTalkScriptBlock,
    SiahoTalkScriptBlock,
    SiahoTalkScriptBlock,
  ];
  eppRequired: string[];
  criticalChecklist: [string, string, string, string];
  verificationQuestions: [string, string, string];
}

export interface SiahoDailyTalkLogRecord {
  id: string;
  talkDateYmd: string;
  topicId: string;
  topicCode: string;
  title: string;
  category: string;
  pdvsaNormRef: string;
  api653Ref: string;
  tank: string;
  presenter: string;
  attendeeCount: number;
  attendeeNames: string;
  durationSeconds: number;
  observations: string;
  createdAt: string;
}

function buildScriptBlocks(
  apertura: string,
  riesgos: string,
  controles: string,
  verificacion: string
): [
  SiahoTalkScriptBlock,
  SiahoTalkScriptBlock,
  SiahoTalkScriptBlock,
  SiahoTalkScriptBlock,
] {
  return [
    {
      id: 'apertura',
      label: '0:00 – 1:00 · Apertura y Base Normativa',
      startSecond: 0,
      endSecond: 60,
      talkingPoint: apertura,
    },
    {
      id: 'riesgos',
      label: '1:00 – 2:45 · Riesgos Críticos en Campo',
      startSecond: 60,
      endSecond: 165,
      talkingPoint: riesgos,
    },
    {
      id: 'controles',
      label: '2:45 – 4:15 · Controles y EPP Obligatorio',
      startSecond: 165,
      endSecond: 255,
      talkingPoint: controles,
    },
    {
      id: 'verificacion',
      label: '4:15 – 5:00 · Cierre y Verificación con Cuadrilla',
      startSecond: 255,
      endSecond: 300,
      talkingPoint: verificacion,
    },
  ];
}

export const SIAHO_DAILY_TOPIC_CATALOG: SiahoDailyTopicTemplate[] = [
  // 1. Espacios Confinados
  {
    id: 'ch-siho-01',
    code: 'CH-SIHO-01',
    title: 'Pruebas de Atmósfera Peligrosa (%LEL, O2, H2S, CO) antes de Ingresar al Tanque',
    category: 'Espacios Confinados',
    pdvsaNormRef: 'PDVSA SI-S-04 · IR-S-04 (Permisos de Trabajo)',
    api653Ref: 'API 2015 Cap. 6 · API 653 Sec. 1.4',
    applicableTanksOrFronts: 'Tanques T-23-01 a T-23-08 · Interior de Casco y Fondo',
    objective:
      'Garantizar cero ingresos sin medición multigas calibrada y vigencia escrita en el certificado de espacio confinado.',
    scriptBlocks: buildScriptBlocks(
      'Buenos días equipo. Antes de abrir paso al interior del tanque hoy aplicamos PDVSA SI-S-04 y API 2015: ningún trabajador cruza la boca de visita sin prueba de gases vigente del supervisor SIHO.',
      'El peligro invisible es la bolsa de vapor residual en zonas bajas o bajo láminas removidas. Con menos de 19.5% de oxígeno o sobre 0% LEL existe riesgo inmediato de asfixia o deflagración.',
      'Verificamos detector 4 gases con prueba de respuesta al día, calibración visible, ventilación mecánica encendida y límites seguros: O2 entre 19.5% y 23.5%, LEL 0%, H2S < 1 ppm, CO < 25 ppm.',
      'Recuerden: si el monitor suena, nadie duda y todo el personal evacua de inmediato por el manhole asignado. Revisemos las tres preguntas rápidas antes de firmar el ART.'
    ),
    eppRequired: [
      'Casco con barboquejo',
      'Detector multigas portátil (vigía/líder)',
      'Respirador según lectura atmosférica',
      'Botas dieléctricas punta de acero',
    ],
    criticalChecklist: [
      'Certificado de Espacio Confinado firmado y visible en boca de visita.',
      'Prueba de gases documentada en nivel superior, medio e inferior del tanque.',
      'Calibración y bump-test del equipo multigas vigente en la fecha.',
      'Límites: O2 19.5–23.5%, 0% LEL, H2S 0–1 ppm verificados en sitio.',
    ],
    verificationQuestions: [
      '¿Qué valor máximo de %LEL permite PDVSA SI-S-04 para ingreso sin equipo autónomo? — Respuesta clave: 0% LEL.',
      '¿Qué ocurre si un compañero detecta alarma sonora del multigas dentro del tanque? — Respuesta clave: Se suspende la tarea y evacúan todos de inmediato.',
      '¿Cada cuánto tiempo debe repetirse la prueba de gases durante la jornada? — Respuesta clave: De forma continua o según frecuencia estricta del permiso (máx. cada 2 horas / tras pausas).',
    ],
  },
  {
    id: 'ch-siho-02',
    code: 'CH-SIHO-02',
    title: 'Rol Crítico del Vigía Externo y Registro Nominal de Entrada y Salida',
    category: 'Espacios Confinados',
    pdvsaNormRef: 'PDVSA SI-S-04 · IR-S-17 (Análisis de Riesgos)',
    api653Ref: 'API 2015 Sec. 7.3 · API 653 Sec. 1',
    applicableTanksOrFronts: 'Bocas de Visita T-23-01 a T-23-08',
    objective:
      'Asegurar presencia ininterrumpida del vigía certificado en boca de visita con control nominal del personal adentro.',
    scriptBlocks: buildScriptBlocks(
      'Hoy reforzamos la regla de oro de PDVSA SI-S-04 y API 2015 sobre el vigía de espacio confinado: quien permanece afuera en el manhole sostiene la vida de toda la cuadrilla interna.',
      'El mayor fallo operativo ocurre cuando el vigía se distrae ayudando a cargar herramientas, atiende el teléfono o abandona su puesto para buscar agua, dejando al grupo incomunicado ante una emergencia.',
      'El vigía porta chaleco distintivo, radio en canal operativo, planilla de registro con hora exacta de entrada y salida de cada trabajador, y línea de vida o contacto visual constante.',
      'Si el vigía necesita ir al baño o relevo, ordena salir al personal o espera relevo autorizado y certificado. Confirmemos los 3 puntos clave de guardia.'
    ),
    eppRequired: [
      'Chaleco de alta visibilidad (Vigía)',
      'Radio intrínsecamente seguro',
      'Casco y lentes de seguridad',
      'Planilla de control de acceso',
    ],
    criticalChecklist: [
      'Vigía dedicado 100% sin tareas paralelas de acarreo o esmerilado.',
      'Registro nominal actualizado (nombre, cédula, hora entrada/salida).',
      'Prueba de radio entre vigía, cuadrilla interna y control SIHO.',
      'Acceso alrededor del manhole libre de mangueras y obstáculos.',
    ],
    verificationQuestions: [
      '¿Puede el vigía entrar a auxiliar a un compañero desmayado dentro del tanque? — Respuesta clave: No; debe activar alarma/rescate sin ingresar sin respaldo.',
      '¿Qué debe hacer la cuadrilla si el vigía debe retirarse y no hay relevo? — Respuesta clave: Salir del espacio confinado hasta asignar nuevo vigía.',
      '¿Dónde debe reposar la hoja de control de entradas y salidas? — Respuesta clave: En el puesto externo del vigía junto al Permiso de Trabajo.',
    ],
  },
  {
    id: 'ch-siho-03',
    code: 'CH-SIHO-03',
    title: 'Ventilación Mecánica Forzada y Barrido de Vapores en Tanques Atmosféricos',
    category: 'Espacios Confinados',
    pdvsaNormRef: 'PDVSA HO-H-16 · SI-S-04 (Atmósferas Peligrosas)',
    api653Ref: 'API 2016 Cap. 5 · API 2015 Sec. 6',
    applicableTanksOrFronts: 'Tanques en Saneamiento, Fibra y Soldadura',
    objective:
      'Mantener renovación continua de aire limpio evitando recirculación de gases de escape o vapores de hidrocarburos.',
    scriptBlocks: buildScriptBlocks(
      'Según PDVSA HO-H-16 y API 2016, un tanque limpio en apariencia puede liberar vapores atrapados al raspar piso o mover lodo. La ventilación mecánica continua es nuestra barrera principal.',
      'Colocar el extractor cerca de motores de combustión o sin manga hacia zona limpia provoca que reingrese monóxido de carbono (CO) o polvo al interior del tanque.',
      'Verificamos hoy: soplador eléctrico puesto a tierra, toma de aire fresco a barlovento (viento arriba) lejos de plantas eléctricas, y extracción continua orientada al área opuesta de trabajo.',
      'Si por falla eléctrica se detiene el extractor, todo el equipo abandona el tanque hasta restablecer ventilación y repetir medición. Validemos con tres preguntas.'
    ),
    eppRequired: [
      'Respirador de media cara con cartuchos apropiados',
      'Gafas de seguridad selladas',
      'Braga ignífuga / Tyvek según actividad',
      'Protección auditiva por ruido del soplador',
    ],
    criticalChecklist: [
      'Equipo de ventilación forzada conectado a tierra y con guarda intacta.',
      'Toma de aire ubicada a barlovento lejos de escapes de motores.',
      'Caudal continuo de renovación cubriendo zona baja del fondo.',
      'Protocolo de evacuación inmediata ante parada de ventiladores.',
    ],
    verificationQuestions: [
      '¿Qué riesgo mortal genera ubicar un compresor diésel junto a la toma del ventilador? — Respuesta clave: Inyección de monóxido de carbono (CO) al interior.',
      '¿Qué hacemos si se apaga el extractor durante remoción de fibra o soldadura? — Respuesta clave: Evacuar el tanque inmediatamente.',
      '¿Por qué debe extraerse desde las zonas más bajas cuando hay hidrocarburos pesados? — Respuesta clave: Sus vapores son más densos que el aire y se acumulan en el fondo.',
    ],
  },
  {
    id: 'ch-siho-04',
    code: 'CH-SIHO-04',
    title: 'Plan de Rescate Inmediato sin Ingreso Improvisado en Tanques Verticales',
    category: 'Espacios Confinados',
    pdvsaNormRef: 'PDVSA IR-S-04 · SI-S-13 (Planes de Emergencia)',
    api653Ref: 'API 2015 Cap. 9 · API 653 Sec. 1',
    applicableTanksOrFronts: 'Tanques T-23-01 a T-23-08 · Bocas de Visita y Techo',
    objective:
      'Prevenir múltiples víctimas por rescate emocional garantizando equipos de recuperación mecánica listos en el sitio.',
    scriptBlocks: buildScriptBlocks(
      'Las estadísticas mundiales en tanques según API 2015 y PDVSA SI-S-13 muestran que más de la mitad de las fatalidades en espacios confinados son rescatistas bien intencionados que entraron sin equipo.',
      'El impulso de correr a sacar a un compañero caído sin aire autónomo ni medición expone a dos o tres trabajadores al mismo gas letal en menos de 60 segundos.',
      'Antes de iniciar la jornada confirmamos en el frente: camilla rígida, punto de recuperación o trípode si aplica acceso vertical, radio con canal de emergencia SIHO Guatire y ruta libre para ambulancia.',
      'Regla firme: el vigía da la voz de alarma y espera al equipo de rescate equipado, jamás abandona ni entra por impulso. Verifiquemos el protocolo.'
    ),
    eppRequired: [
      'Arnés de rescate cuando aplique acceso vertical',
      'Radio de comunicación directa',
      'Botiquín y camilla en área limpia externa',
      'EPP completo del frente activo',
    ],
    criticalChecklist: [
      'Ruta de evacuación desde boca de visita hasta punto de encuentro despejada.',
      'Teléfonos y canal de emergencia SIHO / Ambulancia verificados en sitio.',
      'Camilla rígida y equipo básico de rescate accesibles junto al tanque.',
      'Personal instruido en prohibición absoluta de rescate no asistido.',
    ],
    verificationQuestions: [
      '¿Cuál es la primera acción del vigía al ver un trabajador colapsado adentro? — Respuesta clave: Dar alarma por radio/voz y activar plan de rescate sin ingresar sin SCBA.',
      '¿Por qué debe mantenerse libre de materiales el pasillo frente al manhole? — Respuesta clave: Para permitir salida rápida de camilla y equipo de rescate.',
      '¿Dónde está ubicado nuestro punto de encuentro de emergencia hoy? — Respuesta clave: Zona segura barlovento asignada en el ART del frente.',
    ],
  },
  {
    id: 'ch-siho-05',
    code: 'CH-SIHO-05',
    title: 'Iluminación Intrínsicamente Segura (24V / Anti-explosión) dentro del Tanque',
    category: 'Espacios Confinados',
    pdvsaNormRef: 'PDVSA SI-S-04 · CI-2510 (Electricidad en Áreas Clasificadas)',
    api653Ref: 'API 2015 Sec. 6.4 · API 653 Sec. 6',
    applicableTanksOrFronts: 'Interior de Tanques en Limpieza, Fibra e Inspección',
    objective:
      'Eliminar chispas o electrocución usando exclusivamente luminarias de bajo voltaje y transformadores externos.',
    scriptBlocks: buildScriptBlocks(
      'Para iluminar la oscuridad del fondo bajo API 2015 y la normativa eléctrica PDVSA, está prohibido introducir reflectores domésticos de 110V o extensiones con cinta aislante dañada.',
      'Un cable pelado sobre láminas metálicas húmedas o con presencia residual de hidrocarburos crea doble riesgo fatal: arco eléctrico capaz de encender vapores y electrocución directa al contacto con el acero.',
      'Solo ingresan lámparas certificadas Clase I Div. 1 o equipos de 24V cuyo transformador queda afuera en área segura, con cables vulcanizados elevados sobre ganchos aislantes y tablero con GFCI.',
      'Si notan parpadeo, calentamiento del foco o humedad en el cableado, desconectan afuera y reportan al supervisor eléctrico. Comprobemos tres reglas clave.'
    ),
    eppRequired: [
      'Linterna frontal intrínsecamente segura en casco',
      'Botas dieléctricas',
      'Guantes aislantes/mecánicos según tarea',
      'Gafas claras antiempañantes',
    ],
    criticalChecklist: [
      'Transformadores reductores 110V/24V ubicados fuera del tanque.',
      'Protección diferencial GFCI probada en tablero de alimentación.',
      'Cables continuos sin empates en el piso metálico del tanque.',
      'Vidrio protector y jaula anti-impacto completos en toda luminaria.',
    ],
    verificationQuestions: [
      '¿Dónde debe permanecer el transformador de las luminarias de 24V? — Respuesta clave: Fuera del tanque, en zona no clasificada.',
      '¿Se permite reparar un cable de lámpara dentro del tanque con teipe? — Respuesta clave: No; el cable dañado se retira de servicio inmediatamente.',
      '¿Qué dispositivo corta la corriente en milisegundos ante una fuga a tierra? — Respuesta clave: El interruptor diferencial GFCI.',
    ],
  },
  {
    id: 'ch-siho-06',
    code: 'CH-SIHO-06',
    title: 'Apertura Segura de Bocas de Visita (Manholes) y Control de Presión Residual',
    category: 'Espacios Confinados',
    pdvsaNormRef: 'PDVSA IR-S-04 · SI-S-04 (Apertura de Equipos)',
    api653Ref: 'API 653 Sec. 4 · API 2015 Sec. 5',
    applicableTanksOrFronts: 'Tanques Fuera de Servicio · Bridas y Tapas de Casco/Techo',
    objective:
      'Controlar proyección de tapas, liberación súbita de vapores o líquidos atrapados al retirar espárragos de manholes.',
    scriptBlocks: buildScriptBlocks(
      'Aunque un tanque haya sido drenado, variaciones térmicas o venteos obstruidos pueden dejar presión positiva o vacío. Hoy aplicamos apertura controlada conforme a PDVSA IR-S-04 y API 2015.',
      'Aflojar primero los espárragos del lado del trabajador o retirar todos los tornillos sin sostener la tapa provoca golpes por caída de tapa pesada o chorro directo de lodo y gas al rostro.',
      'Aflojamos primero las tuercas del lado opuesto manteniendo las cercanas sujetas, nos ubicamos de perfil al viento (barlovento), usamos brazo pescante o bisagra verificada y medimos gases al abrir rendija.',
      'Ninguna cara ni herramienta se coloca frente a la junta mientras se despega la empacadura. Hagamos el chequeo rápido de apertura.'
    ),
    eppRequired: [
      'Careta facial sobre lentes de seguridad',
      'Respirador según nivel de vapor',
      'Guantes de vaqueta / impacto',
      'Casco y botas punta de acero',
    ],
    criticalChecklist: [
      'Venteo superior del tanque verificado abierto antes de destapar abajo.',
      'Secuencia de aflojado iniciando por lado opuesto al operador.',
      'Pescante / bisagra de tapa de manhole lubricado y asegurado.',
      'Medición de gases lista en el instante de romper sello de junta.',
    ],
    verificationQuestions: [
      '¿Qué lado de los espárragos del manhole se afloja primero? — Respuesta clave: El lado opuesto al trabajador para dirigir cualquier fuga lejos del cuerpo.',
      '¿Por qué debe comprobarse el venteo superior antes de abrir? — Respuesta clave: Para garantizar presión atmosférica y evitar presión/vacío residual.',
      '¿Qué EPP adicional es obligatorio al romper el sello de una brida o tapa? — Respuesta clave: Careta facial y protección respiratoria acorde al producto.',
    ],
  },

  // 2. Remoción de Fibra y Polvos
  {
    id: 'ch-siho-07',
    code: 'CH-SIHO-07',
    title: 'Remoción Segura de Fibra de Vidrio en Piso y Fondo de Tanque',
    category: 'Remoción de Fibra y Polvos',
    pdvsaNormRef: 'PDVSA HO-H-16 · SI-S-17 (Riesgos Físicos y Particulado)',
    api653Ref: 'API 653 Sec. 4.4 / 9.10 · API RP 652',
    applicableTanksOrFronts: 'Frente de Saneamiento y Remoción de Fibra (T-23-02 y similares)',
    objective:
      'Ejecutar el desprendimiento de revestimiento FRP minimizando proyección de esquirlas, polvo respirable y cortaduras.',
    scriptBlocks: buildScriptBlocks(
      'En las actividades de remoción de fibra en fondo de tanque aplicamos PDVSA HO-H-16 y las prácticas de API RP 652 / API 653: romper fibra epóxica genera filos cortantes y polvo fino en suspensión.',
      'Los riesgos críticos son micro-laceraciones en manos y antebrazos, astillas en córneas al despegar capas con cincel/barra y acumulación de polvo fino que irrita vías respiratorias.',
      'Cada integrante de la cuadrilla usa braga Tyvek cerrada en puños y tobillos, lentes herméticos tipo monogafa, respirador P100 y guantes anticorte recubiertos; además recogemos las láminas rotas en tiempo real sin pisar bordes filosos.',
      'Mantengamos el área ordenada, separando el frente de arranque del área ya despejada para inspección de fondo. Verifiquemos las 3 preguntas.'
    ),
    eppRequired: [
      'Respirador media cara con filtros P100',
      'Monogafas cerradas antivaho',
      'Braga desechable Tyvek sellada en puños',
      'Guantes anticorte nivel 4/5',
    ],
    criticalChecklist: [
      'Ventilación forzada operando para barrer polvo lejos de la cuadrilla.',
      'Herramientas de palanca y cinceles sin rebabas ni mangos flojos.',
      'Recolección continua de fragmentos filosos hacia sacos resistentes.',
      'Sellado de puños y cuello de traje para evitar picazón dérmica.',
    ],
    verificationQuestions: [
      '¿Qué tipo de filtro respiratorio exige la remoción de polvo de fibra de vidrio? — Respuesta clave: Filtro de alta eficiencia P100 (99.97%).',
      '¿Por qué deben usarse monogafas selladas en vez de lentes abiertos? — Respuesta clave: Las astillas y polvo fino de fibra rodean los lentes convencionales.',
      '¿Qué hacemos con las láminas de fibra desprendidas en el piso? — Respuesta clave: Se retiran y embolsan continuamente para evitar tropiezos y cortes.',
    ],
  },
  {
    id: 'ch-siho-08',
    code: 'CH-SIHO-08',
    title: 'Protección Respiratoria P100 y Prueba de Ajuste Facial ante Polvos Finos',
    category: 'Remoción de Fibra y Polvos',
    pdvsaNormRef: 'PDVSA HO-H-16 · COVENIN 1056 (Protección Respiratoria)',
    api653Ref: 'API 2015 Cap. 8 · API 653 Sec. 4',
    applicableTanksOrFronts: 'Cuadrillas de Remoción de Fibra, Lijado y Sandblasting',
    objective:
      'Garantizar sello hermético del respirador en cada trabajador mediante prueba de presión positiva y negativa.',
    scriptBlocks: buildScriptBlocks(
      'De nada sirve llevar un respirador colgado al cuello o mal ajustado sobre barba poblada. Hoy repasamos COVENIN 1056 y PDVSA HO-H-16 para asegurar protección respiratoria real al 100%.',
      'Si el aire con polvo de fibra, óxido de hierro o solventes pasa por rendijas alrededor de la nariz o barbilla, penetra directo al alvéolo pulmonar causando daño acumulativo irreversible.',
      'Antes de entrar al frente realizamos dos pruebas rápidas: tapar válvulas de inhalación e inspirar (el sello se contrae sin fuga) y tapar exhalación soplando suave (sin escape lateral). Filtros saturados o húmedos se reemplazan de inmediato.',
      'Limpien el silicón de la mascarilla al finalizar el turno y guárdenla en bolsa cerrada, nunca tirada sobre polvo. Confirmemos estos tres puntos.'
    ),
    eppRequired: [
      'Respirador elastomérico media cara / cara completa',
      'Cartuchos P100 / Vapores Orgánicos según tarea',
      'Toallitas higiénicas sin alcohol para sello',
      'Bolsa hermética de resguardo personal',
    ],
    criticalChecklist: [
      'Afeitado limpio en zona de contacto del sello facial.',
      'Prueba de presión positiva y negativa aprobada antes de ingresar.',
      'Válvulas de inhalación/exhalación limpias y sin deformaciones.',
      'Stock de filtros P100 de repuesto disponible en almacén del frente.',
    ],
    verificationQuestions: [
      '¿Cómo se comprueba si el respirador sella correctamente antes de entrar? — Respuesta clave: Con pruebas rápidas de presión positiva y negativa.',
      '¿Cuándo debe cambiarse un filtro de partículas P100? — Respuesta clave: Al notar dificultad para respirar, humedad, rotura o contaminación visible.',
      '¿Dónde debe guardarse el respirador al salir a almorzar? — Respuesta clave: En bolsa limpia sellada fuera del área contaminada.',
    ],
  },
  {
    id: 'ch-siho-09',
    code: 'CH-SIHO-09',
    title: 'Prevención de Dermatitis y Lesiones Oculares en Escarificado de Resina Epóxica',
    category: 'Remoción de Fibra y Polvos',
    pdvsaNormRef: 'PDVSA SI-S-17 · HO-H-16 (Higiene Industrial)',
    api653Ref: 'API RP 652 · API 653 Sec. 9.10',
    applicableTanksOrFronts: 'Desbaste Mecánico, Escarificado y Limpieza de Fondo',
    objective:
      'Evitar contacto dérmico con microfibras y proyecciones de resina fracturada durante remoción mecánica o manual.',
    scriptBlocks: buildScriptBlocks(
      'Quienes han trabajado raspando fibra saben la picazón intensa que produce si toca cuello o muñecas. Con PDVSA SI-S-17 y API RP 652 hoy protegemos piel y vista en el frente de remoción.',
      'El error común es frotarse la cara con el guante empolvado o rascarse en piel sudada, lo que clava micro-aguja de vidrio en poros y puede causar conjuntivitis abrasiva en los ojos.',
      'Usamos manga larga sellada con cinta sobre el guante, careta o monogafa ajustada y nunca nos limpiamos el sudor con guantes puestos; al lavar brazos, usamos agua fría primero para que el poro no se abra ni fije la fibra.',
      'Tengamos la estación lavaojos portátil verificada a la salida del manhole antes de arrancar. Tres preguntas para validar.'
    ),
    eppRequired: [
      'Monogafas cerradas + Careta en corte/escarificado',
      'Braga impermeable/Tyvek con ajuste en muñecas',
      'Guantes anticorte / nitrilo interno',
      'Estación lavaojos de emergencia en acceso',
    ],
    criticalChecklist: [
      'Lavaojos portátil lleno y con agua limpia verificada junto al frente.',
      'Cinta de sellado en unión guante-manga cuando hay trabajo sobre nivel.',
      'Prohibición de frotar ojos o rostro con guantes de trabajo.',
      'Ducha o lavado con agua fresca antes de agua tibia al terminar.',
    ],
    verificationQuestions: [
      '¿Por qué debe lavarse la piel con agua fría antes que tibia tras trabajar con fibra? — Respuesta clave: El agua tibia dilata los poros y facilita que se claven microfibras.',
      '¿Qué se hace si cae polvo de fibra dentro del ojo? — Respuesta clave: Usar lavaojos inmediatamente sin frotar y avisar a SIHO.',
      '¿Qué combinación protege mejor rostro y ojos al golpear resina rígida? — Respuesta clave: Monogafa cerrada más careta facial transparente.',
    ],
  },
  {
    id: 'ch-siho-10',
    code: 'CH-SIHO-10',
    title: 'Humectación Controlada, Aspiración y Embolsado Sellado de Residuos de Fibra',
    category: 'Remoción de Fibra y Polvos',
    pdvsaNormRef: 'PDVSA RACDA · HO-H-16 (Control de Polvo)',
    api653Ref: 'API 2016 Cap. 6 · API 653 Sec. 4',
    applicableTanksOrFronts: 'Piso de Tanques en Remoción y Zona de Acopio Temporal',
    objective:
      'Suprimir nube de polvo en origen y confinar todo residuo de fibra en sacos rotulados sin dispersión ambiental.',
    scriptBlocks: buildScriptBlocks(
      'Barrer en seco polvo de fibra de vidrio dentro de un tanque multiplica diez veces la exposición respiratoria. Con PDVSA HO-H-16 y RACDA aplicamos captación limpia y embolsado sellado.',
      'Usar escobas secas o soplar con aire comprimido levanta fibras finas que quedan suspendidas horas y terminan dispersándose fuera del dique hacia otras cuadrillas.',
      'Prohibido soplar con manguera de aire sobre cuerpo o piso. Aplicamos neblina ligera donde no interfiera con END, aspiración con filtro HEPA o recolección directa en sacos gruesos cerrados al 70% de su capacidad para no romperlos al cargar.',
      'Todo saco lleno sale amarrado al punto de acopio RACDA el mismo día. Revisemos nuestras tres preguntas.'
    ),
    eppRequired: [
      'Respirador P100',
      'Monogafas cerradas',
      'Guantes resistentes a punción',
      'Sacos industriales rotulados y precintos',
    ],
    criticalChecklist: [
      'Prohibición estricta de usar aire comprimido para barrer polvo o ropa.',
      'Sacos llenados máx. al 70% (< 20 kg) y sellados con amarre doble.',
      'Señalización del área de acopio temporal dentro de bandeja o lona.',
      'Limpieza final de lámina base libre de escamas antes de inspección.',
    ],
    verificationQuestions: [
      '¿Está permitido limpiar el piso o el braga usando la manguera de aire comprimido? — Respuesta clave: No, está estrictamente prohibido.',
      '¿Hasta qué capacidad se deben llenar los sacos de fibra removida? — Respuesta clave: Hasta 70% para poder cerrarlos seguro y no exceder peso.',
      '¿Cómo debemos retirar el polvo fino asentado sin levantarlo al aire? — Respuesta clave: Con aspiración industrial o humectación/recogida controlada.',
    ],
  },
  {
    id: 'ch-siho-11',
    code: 'CH-SIHO-11',
    title: 'Descontaminación Personal y Manejo de Trajes Desechables al Salir del Frente',
    category: 'Remoción de Fibra y Polvos',
    pdvsaNormRef: 'PDVSA HO-H-16 · SI-S-17 (Higiene y Vestuarios)',
    api653Ref: 'API 2015 Sec. 8 · API 2016',
    applicableTanksOrFronts: 'Salida de Tanques · Área Limpia / Comedor',
    objective:
      'Evitar contaminación cruzada hacia comedores, vehículos o hogares mediante retiro correcto de trajes contaminados.',
    scriptBlocks: buildScriptBlocks(
      'El trabajo seguro termina cuando regresamos limpios a descansar. Bajo PDVSA HO-H-16, la contaminación cruzada ocurre en el momento de quitarse el traje y llevar polvo en ropa o cabello al comedor.',
      'Sacudir la braga frente a compañeros o sentarse con el uniforme cubierto de fibra o hidrocarburos en vehículos y comedores expone a todo el equipo e incluso a la familia.',
      'Al salir del tanque seguimos la secuencia: aspirar o retirar polvo superficial en zona sucia, quitar traje enrollándolo de adentro hacia afuera antes de retirar guantes, disponerlo en bolsa roja/rotulada y lavar manos y cara antes de beber o comer.',
      'Respetemos la frontera entre zona operativa y zona de hidratación. Confirmemos los 3 puntos rápidos.'
    ),
    eppRequired: [
      'Traje Tyvek / Braga descartable',
      'Guantes de nitrilo internos',
      'Bolsas de desecho contaminado',
      'Punto de lavado de manos y agua potable',
    ],
    criticalChecklist: [
      'Área de retiro de EPP delimitada fuera de la boca de visita.',
      'Recipiente dedicado con bolsa para trajes y filtros usados.',
      'Prohibido ingresar con ropa de frente al comedor o cabinas.',
      'Lavado obligatorio de manos y antebrazos antes de hidratarse.',
    ],
    verificationQuestions: [
      '¿Hacia qué lado se enrolla el traje desechable al quitárselo? — Respuesta clave: De adentro hacia afuera para atrapar el polvo en el interior.',
      '¿Se puede sacudir la braga con las manos al salir del tanque? — Respuesta clave: No, dispersa fibras y vapores hacia el rostro y compañeros.',
      '¿Qué se retira de último al descontaminarse: el respirador o el traje? — Respuesta clave: El respirador, tras quitar traje y guantes externos contaminados.',
    ],
  },

  // 3. Trabajo en Caliente y Soldadura
  {
    id: 'ch-siho-12',
    code: 'CH-SIHO-12',
    title: 'Permisología en Caliente, Vigía de Fuego y Extintor PQS al Pie del Corte',
    category: 'Trabajo en Caliente y Soldadura',
    pdvsaNormRef: 'PDVSA IR-S-04 · SI-S-19 (Trabajos en Caliente)',
    api653Ref: 'API 2015 Cap. 7 · API 653 Sec. 9',
    applicableTanksOrFronts: 'Corte, Esmerilado y Soldadura en Tanques T-23-01 a T-23-08',
    objective:
      'Controlar toda fuente de ignición mediante prueba LEL 0%, manta ignífuga, extintor operativo y guardia post-trabajo.',
    scriptBlocks: buildScriptBlocks(
      'Cada chispa de esmeril o arco de soldadura es una fuente de ignición que puede viajar más de 10 metros. Hoy aplicamos PDVSA SI-S-19 e IR-S-04 con tolerancia cero al trabajo en caliente sin permiso aprobado.',
      'El incendio más frecuente en reparación de tanques ocurre cuando caen escorias calientes por rendijas de piso, juntas de láminas o sobre borras ocultas tras un corte.',
      'Requisitos obligatorios en sitio: certificado en caliente firmado, prueba 0% LEL continua, mantas ignífugas cubriendo drenajes y boquillas, extintor PQS de 20 lb con manómetro en verde al alcance y vigía de fuego atento hasta 30 minutos después de apagar el arco.',
      'Si perciben olor a hidrocarburo o humo inusual, se corta el trabajo de inmediato. Repasemos las tres preguntas.'
    ),
    eppRequired: [
      'Careta de soldar / Careta esmerilar + lentes',
      'Delantal, mangas y polainas de carnaza',
      'Guantes largos de soldador',
      'Respirador para humos metálicos P100/F95',
    ],
    criticalChecklist: [
      'Permiso de Trabajo en Caliente vigente y exhibido en frente.',
      'Extintor PQS 20 lb inspeccionado (aguja en verde, pasador y sello) a < 5 m.',
      'Mantas ignífugas cubriendo drenajes, bridas y material combustible.',
      'Vigía de fuego asignado durante trabajo y 30 min posteriores.',
    ],
    verificationQuestions: [
      '¿Cuánto tiempo debe vigilar el vigía de fuego tras terminar la soldadura o corte? — Respuesta clave: Mínimo 30 minutos para detectar brasas ocultas.',
      '¿Qué lectura de %LEL se requiere para autorizar corte o soldadura? — Respuesta clave: Estrictamente 0% LEL.',
      '¿A qué distancia máxima debe estar el extintor PQS operativo del punto de chispas? — Respuesta clave: Al alcance inmediato en el mismo frente (< 5 metros).',
    ],
  },
  {
    id: 'ch-siho-13',
    code: 'CH-SIHO-13',
    title: 'Corte y Reemplazo de Láminas de Fondo y Anillo Anular sin Deflagración',
    category: 'Trabajo en Caliente y Soldadura',
    pdvsaNormRef: 'PDVSA SI-S-19 · SI-S-04 (Sub-fondo y Bolsas de Gas)',
    api653Ref: 'API 653 Sec. 9.10 · API 650 Sec. 5',
    applicableTanksOrFronts: 'Reparación de Planchas de Fondo y Parches API 653',
    objective:
      'Prevenir ignición de hidrocarburos atrapados bajo las láminas del piso al cortar o soldar parches.',
    scriptBlocks: buildScriptBlocks(
      'Cortar láminas del fondo según API 653 Sección 9.10 es una de las maniobras más delicadas porque debajo de la chapa puede existir arena contaminada con producto antiguo.',
      'Al calentar el acero con oxicorte o arco eléctrico, ese hidrocarburo atrapado se vaporiza y busca salir por la ranura de corte, generando llamaradas súbitas hacia los pies del soldador.',
      'Antes de cortar verificamos sondeo atmosférico en perforaciones testigo si aplica, limpieza del perímetro de junta, retiro de todo residuo aceitoso, arena seca o manta húmeda/ignífuga lista y extintor dedicado junto al corte.',
      'Al primer hilo de humo negro o llama aceitosa bajo la plancha, se detiene el corte y se ventila el sub-fondo. Verifiquemos el equipo.'
    ),
    eppRequired: [
      'Equipo completo de cuero (peto, polainas, guantes)',
      'Respirador vapores orgánicos + P100',
      'Careta de corte/soldadura',
      'Botas soldador sin cordones expuestos',
    ],
    criticalChecklist: [
      'Medición de LEL en bordes y aberturas previas de la lámina a cortar.',
      'Perímetro de 3 m limpio de solventes, trapos o restos de fibra.',
      'Extintor PQS listo en manos del vigía durante todo el corte de fondo.',
      'Verificación dimensional API 653 de solape y esquinas redondeadas lista.',
    ],
    verificationQuestions: [
      '¿Por qué es riesgoso cortar una lámina de fondo aunque el interior esté limpio? — Respuesta clave: Puede haber hidrocarburo atrapado en la base de arena debajo del acero.',
      '¿Qué hacemos si brota llama amarilla o humo denso aceitoso desde debajo del corte? — Respuesta clave: Suspender corte inmediatamente, enfriar/extinguir y medir gases.',
      '¿Qué parte del cuerpo corre más riesgo sin polainas de carnaza al cortar piso? — Respuesta clave: Tobillos, empeine y parte baja de piernas por caída de escoria.',
    ],
  },
  {
    id: 'ch-siho-14',
    code: 'CH-SIHO-14',
    title: 'Control de Humos Metálicos en Soldadura SMAW/GTAW dentro de Tanques',
    category: 'Trabajo en Caliente y Soldadura',
    pdvsaNormRef: 'PDVSA HO-H-16 · SI-S-19 (Exposición a Humos)',
    api653Ref: 'API 2015 Cap. 6 · API 653 Sec. 9',
    applicableTanksOrFronts: 'Soldadura de Casco, Fondo, Refuerzos y Boquillas',
    objective:
      'Reducir inhalación de óxidos metálicos y ozono mediante extracción localizada y respiradores específicos bajo careta.',
    scriptBlocks: buildScriptBlocks(
      'El humo azulado del electrodo E7018 o E6010 no es vapor inocuo; contiene partículas submicrónicas de óxidos de hierro y manganeso reguladas por PDVSA HO-H-16.',
      'Soldar agachado sobre la junta dentro de un tanque con poca extracción hace que la columna ascendente de humo pase directo por debajo de la careta hacia los pulmones.',
      'Ubicamos la campana de extracción localizada a 20–30 cm del arco apuntando lejos del rostro, usamos respirador media cara bajo careta con filtro para humos P100 y mantenemos postura lateral respecto al penacho térmico.',
      'Además, protegemos al ayudante y cuadrillas vecinas con biombos ignífugos anti-arco. Vamos a responder tres preguntas.'
    ),
    eppRequired: [
      'Careta fotosensible + Respirador bajo careta P100',
      'Traje completo de carnaza / tela ignífuga',
      'Biombos de soldadura para proteger terceros',
      'Protección auditiva tipo tapón ignífugo',
    ],
    criticalChecklist: [
      'Extractor de humos posicionado cerca del punto de soldadura.',
      'Respirador compatible con ajuste de la careta sin levantarla.',
      'Biombos colocados si hay otras cuadrillas en la misma área.',
      'Electrodos secos en horno portátil para evitar salpicaduras excesivas.',
    ],
    verificationQuestions: [
      '¿A qué distancia máxima del arco es efectiva la campana de extracción de humos? — Respuesta clave: Entre 20 y 30 centímetros del punto de soldadura.',
      '¿Qué protege a los compañeros que pasan cerca del flash de radiación UV? — Respuesta clave: Los biombos opacos ignífugos alrededor del área.',
      '¿Debe usarse respirador debajo de la careta dentro de espacios confinados? — Respuesta clave: Sí, es obligatorio por concentración de humos metálicos.',
    ],
  },
  {
    id: 'ch-siho-15',
    code: 'CH-SIHO-15',
    title: 'Seguridad con Esmeriles Angulares, Guardas y Discos Certificados por RPM',
    category: 'Trabajo en Caliente y Soldadura',
    pdvsaNormRef: 'PDVSA SI-S-17 · SI-S-20 (Herramientas Eléctricas)',
    api653Ref: 'API 653 Sec. 9 · ANSI B7.1',
    applicableTanksOrFronts: 'Biselado de Láminas, Limpieza de Cordones y Corte Menor',
    objective:
      'Eliminar estallidos de discos abrasivos y amputaciones exigiendo guarda protectora, empuñadura lateral y verificación RPM.',
    scriptBlocks: buildScriptBlocks(
      'El esmeril angular es una de las herramientas con más lesiones graves en mantenimiento de tanques. Hoy bajo PDVSA SI-S-20 revisamos las reglas innegociables antes de conectar cualquier esmeril.',
      'Usar un esmeril de 7" sin guarda, colocar un disco con menos RPM que la máquina o presionar lateralmente un disco de corte hace que estalle a más de 250 km/h directo al rostro o abdomen.',
      'Reglas estrictas: 1) Guarda cubriendo 180° y mango auxiliar instalados; 2) RPM del disco igual o mayor a las RPM del esmeril; 3) Doble protección facial (lentes + careta); 4) Desconectar de la corriente antes de cambiar el disco.',
      'Si el esmeril vibra, suena raro o tiene interruptor trabado en encendido, queda fuera de servicio de inmediato. Validemos tres controles.'
    ),
    eppRequired: [
      'Careta facial transparente + Lentes de impacto',
      'Delantal de cuero / carnaza',
      'Guantes de cuero ajustados (sin hilos sueltos)',
      'Protección auditiva',
    ],
    criticalChecklist: [
      'Guarda protectora y empuñadura lateral firmemente instaladas.',
      'RPM máximas del disco >= RPM nominales del esmeril verificadas.',
      'Disco sin humedad, grietas ni fecha de vencimiento expirada.',
      'Cable eléctrico sin cortes y desconectado al cambiar disco.',
    ],
    verificationQuestions: [
      '¿Qué pasa si colocamos un disco de 8.500 RPM en un esmeril de 11.000 RPM? — Respuesta clave: Puede estallar por fuerza centrífuga; el disco debe superar las RPM de la máquina.',
      '¿Se puede quitar la guarda para alcanzar una esquina estrecha? — Respuesta clave: Jamás; se usa herramienta adecuada para esa geometría.',
      '¿Qué paso es obligatorio antes de usar la llave para cambiar un disco? — Respuesta clave: Desenchufar físicamente el esmeril del tomacorriente.',
    ],
  },
  {
    id: 'ch-siho-16',
    code: 'CH-SIHO-16',
    title: 'Seguridad con Equipos de Oxicorte, Arrestallamas y Mangueras en Tanques',
    category: 'Trabajo en Caliente y Soldadura',
    pdvsaNormRef: 'PDVSA SI-S-19 · COVENIN 2248 (Oxicorte)',
    api653Ref: 'API 2015 Cap. 7 · API 653 Sec. 9',
    applicableTanksOrFronts: 'Demolición de Planchas y Corte Térmico de Casco/Fondo',
    objective:
      'Evitar retrocesos de llama y fugas de acetileno/propano dentro de tanques con cilindros afuera y válvulas arrestallamas.',
    scriptBlocks: buildScriptBlocks(
      'En oxicorte bajo PDVSA SI-S-19 y COVENIN 2248, un pequeño descuido con mangueras o válvulas puede provocar un retroceso de llama hasta el cilindro.',
      'Meter cilindros de oxígeno o acetileno dentro del tanque está terminantemente prohibido, así como dejar las mangueras presurizadas adentro durante el almuerzo donde una fuga silenciosa llena el recinto.',
      'Verificamos: cilindros afuera en carro porta-bombonas amarrados verticalmente con capuchón de transporte, doble juego de válvulas arrestallamas (en regulador y en soplete), manómetros íntegros y prueba jabonosa sin burbujas.',
      'Al pausar o terminar, cerramos primero el combustible en soplete y cerramos cilindros afuera retirando el soplete del tanque. Repasemos las tres preguntas.'
    ),
    eppRequired: [
      'Gafas oscuras de oxicorte tono 5 + Careta',
      'Guantes de cuero largos limpios de grasa',
      'Delantal y polainas de carnaza',
      'Chispero mecánico (prohibido yesquero)',
    ],
    criticalChecklist: [
      'Cilindros de O2 y combustible ubicados fuera del tanque y amarrados.',
      'Válvulas arrestallamas instaladas en ambos extremos (regulador y caña).',
      'Cero grasa o aceite en válvulas y manómetros de oxígeno.',
      'Mangueras retiradas del espacio confinado en pausas y cierre de turno.',
    ],
    verificationQuestions: [
      '¿Por qué jamás debe caer aceite o grasa en la válvula del cilindro de oxígeno? — Respuesta clave: El oxígeno puro a presión reacciona violentamente con hidrocarburos generando explosión.',
      '¿Se pueden dejar las mangueras de oxicorte dentro del tanque al salir a almorzar? — Respuesta clave: No; deben cerrarse cilindros, purgarse y retirarse afuera.',
      '¿Con qué herramienta se enciende el soplete? — Respuesta clave: Con chispero de fricción, nunca con encendedor de bolsillo.',
    ],
  },
  {
    id: 'ch-siho-17',
    code: 'CH-SIHO-17',
    title: 'Puesta a Tierra de Máquinas de Soldar y Cables en Superficies Metálicas',
    category: 'Trabajo en Caliente y Soldadura',
    pdvsaNormRef: 'PDVSA SI-S-19 · CI-2510 (Seguridad Eléctrica)',
    api653Ref: 'API 653 Sec. 9 · AWS Z49.1',
    applicableTanksOrFronts: 'Patio de Máquinas y Frentes de Soldadura en Tanques',
    objective:
      'Garantizar retorno eléctrico directo sin corrientes parásitas y prevenir descargas al soldador en pisos húmedos.',
    scriptBlocks: buildScriptBlocks(
      'Cuando soldamos sobre acero de tanque, todo el casco es conductor. Por eso PDVSA SI-S-19 exige control estricto de pinza de masa, porta-electrodos y puesta a tierra de la máquina.',
      'Colocar la pinza de tierra lejos del punto de soldadura hace que la corriente busque camino por barandas, andamios o tuberías vecinas, generando arcos imprevistos y calentamientos peligrosos.',
      'Hoy verificamos: máquina de soldar afuera puesta a tierra, pinza de masa conectada directamente a la pieza lo más cerca posible del cordón, porta-electrodo aislado sin cobre expuesto y tarima aislante o tapete seco si el piso está húmedo.',
      'Si siente cosquilleo eléctrico al cambiar electrodo, detenga la tarea inmediatamente. Comprobemos los tres puntos.'
    ),
    eppRequired: [
      'Guantes secos de soldador en buen estado',
      'Botas dieléctricas secas',
      'Careta y traje ignífugo seco',
      'Alfombra o base aislante si hay humedad',
    ],
    criticalChecklist: [
      'Carcasa de máquina de soldar conectada a tierra física.',
      'Pinza de masa firme sobre metal limpio cerca del cordón.',
      'Cables de soldar con aislamiento íntegro y conectores rápidos aislados.',
      'Prohibición de enrollar cables alrededor del cuerpo.',
    ],
    verificationQuestions: [
      '¿Dónde debe conectarse la pinza de masa durante la soldadura en el tanque? — Respuesta clave: Lo más cerca posible del punto de soldadura sobre la misma pieza.',
      '¿Qué ocurre si soldamos con guantes húmedos apoyados sobre la lámina metálica? — Respuesta clave: Aumenta drásticamente el riesgo de descarga eléctrica.',
      '¿Se debe pasar la línea de soldadura por tuberías de proceso como retorno? — Respuesta clave: No, jamás se usan tuberías como conductor de retorno.',
    ],
  },

  // 4. Aislamiento LOTO y Energía
  {
    id: 'ch-siho-18',
    code: 'CH-SIHO-18',
    title: 'Ciego Positivo (Bridas Ciegas / Discos en 8) en Succión y Descarga',
    category: 'Aislamiento LOTO y Energía',
    pdvsaNormRef: 'PDVSA SI-S-04 · IR-S-04 (Aislamiento Mecánico)',
    api653Ref: 'API 2015 Cap. 4 · API 653 Sec. 1',
    applicableTanksOrFronts: 'Múltiples de Boquillas T-23-01 a T-23-08',
    objective:
      'Asegurar aislamiento físico total del tanque antes de permitir ingreso humano o trabajo en caliente.',
    scriptBlocks: buildScriptBlocks(
      'Una válvula cerrada puede fugar por desgaste de asiento. Por eso PDVSA SI-S-04 y API 2015 exigen ciego positivo mediante brida ciega o disco en 8 antes de considerar un tanque aislado.',
      'Confiar solo en una válvula cerrada expone al personal interno a entrada repentina de combustible o gases desde líneas presurizadas vecinas.',
      'Antes de iniciar en el tanque verificamos visualmente la lista de aislamiento mecánico (SAS): cada boquilla de entrada, salida, drenaje o retorno de vapores debe tener ciego instalado con junta nueva, espárragos apretados y tarjeta numerada.',
      'Nadie retira ni afloja un ciego sin autorización escrita de Operaciones y SIHO. Verifiquemos el estado del SAS.'
    ),
    eppRequired: [
      'Casco y lentes de seguridad',
      'Guantes mecánicos / vaqueta',
      'Careta y respirador durante instalación',
      'Candados y tarjetas de bloqueo SAS',
    ],
    criticalChecklist: [
      'Lista maestra de ciegos (SAS) verificada al 100% en campo.',
      'Bridas ciegas dimensionadas para la presión clase ANSI de la línea.',
      'Etiquetas numeradas visibles en cada punto cegado.',
      'Líneas eléctricas asociadas a bombas también bloqueadas.',
    ],
    verificationQuestions: [
      '¿Basta cerrar dos válvulas en serie (doble bloqueo) para ingresar a un tanque? — Respuesta clave: Para espacio confinado API 2015/PDVSA exige ciego positivo o desconexión física.',
      '¿Qué documento registra la ubicación de cada brida ciega instalada? — Respuesta clave: El certificado/lista de Aislamiento Seguro (SAS).',
      '¿Quién autoriza el retiro de los ciegos al final del mantenimiento? — Respuesta clave: Operaciones PDVSA y SIHO tras cerrar todos los permisos.',
    ],
  },
  {
    id: 'ch-siho-19',
    code: 'CH-SIHO-19',
    title: 'Bloqueo y Etiquetado (LOTO) de Válvulas, Bombas y Tableros',
    category: 'Aislamiento LOTO y Energía',
    pdvsaNormRef: 'PDVSA IR-S-04 · SI-S-20 (Bloqueo de Energías)',
    api653Ref: 'OSHA 1910.147 · API 2015 Cap. 4',
    applicableTanksOrFronts: 'Estaciones de Bombeo, Agitadores y Tableros Eléctricos',
    objective:
      'Aplicar el principio "Un Trabajador, Un Candado, Una Llave" verificando energía cero antes de intervenir.',
    scriptBlocks: buildScriptBlocks(
      'Hoy recordamos la regla vital de bloqueo y etiquetado LOTO bajo PDVSA IR-S-04 y OSHA 1910.147: ninguna etiqueta de cartón detiene un arranque accidental si falta el candado físico.',
      'Muchos accidentes ocurren cuando un operador ve una bomba detenida, supone mantenimiento terminado y presiona arranque desde sala de control o tablero.',
      'Seguimos los 6 pasos: 1) Identificar fuentes de energía; 2) Apagar; 3) Aislar; 4) Colocar candado personal y tarjeta con nombre/OT; 5) Liberar energía residual; 6) Probar arranque (Try-out) confirmando que no enciende.',
      'La llave del candado permanece siempre en el bolsillo de quien trabaja en el equipo. Validemos los 3 puntos.'
    ),
    eppRequired: [
      'Candado personal codificado + Tarjeta LOTO',
      'Pinza porta-candados múltiple',
      'Guantes dieléctricos / mecánicos según equipo',
      'Detector de ausencia de tensión (electricista)',
    ],
    criticalChecklist: [
      'Cada trabajador expuesto coloca su propio candado en la caja/pinza.',
      'Tarjeta completada con nombre, cuadrilla, fecha y N° de OT.',
      'Prueba física de intento de arranque realizada tras bloquear.',
      'Prohibido prestar llaves o cortar candados sin protocolo de gerencia.',
    ],
    verificationQuestions: [
      '¿Cuántas personas pueden compartir un mismo candado LOTO? — Respuesta clave: Ninguna; es un candado personal con llave única por trabajador.',
      '¿Cuál es el paso obligatorio inmediatamente después de colocar el candado? — Respuesta clave: Probar el arranque (verificar energía cero).',
      '¿Puede un supervisor retirar el candado de un trabajador que ya se fue sin contactarlo? — Respuesta clave: Solo bajo procedimiento formal autorizado de verificación extrema.',
    ],
  },
  {
    id: 'ch-siho-20',
    code: 'CH-SIHO-20',
    title: 'Energía Cero en Mangueras de Aire Comprimido, Hidrolavadoras y 440V',
    category: 'Aislamiento LOTO y Energía',
    pdvsaNormRef: 'PDVSA SI-S-20 · IR-S-17 (Energías Peligrosas)',
    api653Ref: 'API 2015 Cap. 6 · API 653 Sec. 9',
    applicableTanksOrFronts: 'Compresores, Líneas Neumáticas y Equipos de Hidrolavado',
    objective:
      'Prevenir latigazos de mangueras presurizadas y choques eléctricos con acoples seguros y despresurización.',
    scriptBlocks: buildScriptBlocks(
      'La energía almacenada no solo está en los tableros de 440V; una manguera neumática de 100 PSI o de hidrolavado a 3.000 PSI suelta de golpe actúa como un proyectil.',
      'Desconectar un acople tipo Chicago sin cerrar la válvula y purgar la presión atrapada provoca latigazo directo al rostro o piernas.',
      'En cada acople neumático exigimos pasador de seguridad más guaya anti-latigazo (whipcheck). Antes de desconectar cualquier línea de aire o agua a presión, cerramos alimentación y abrimos el gatillo/válvula para confirmar 0 PSI.',
      'Revisen pasadores y guayas en todas las uniones antes de encender el compresor. Tres preguntas de verificación.'
    ),
    eppRequired: [
      'Careta facial + Lentes de seguridad',
      'Guantes mecánicos',
      'Protección auditiva',
      'Botas impermeables / dieléctricas',
    ],
    criticalChecklist: [
      'Guayas anti-latigazo (whipcheck) instaladas en todas las uniones de aire.',
      'Pasadores de bloqueo colocados en acoples rápidos.',
      'Mangueras sin abultamientos, grietas ni reparaciones improvisadas.',
      'Despresurización total verificada antes de acoplar o desacoplar.',
    ],
    verificationQuestions: [
      '¿Qué accesorio impide que una manguera de aire salte si falla el acople? — Respuesta clave: La guaya anti-latigazo (whipcheck) y el pasador de seguridad.',
      '¿Qué debe hacerse antes de soltar una pistola de hidrolavado o manguera neumática? — Respuesta clave: Cerrar suministro y purgar la presión residual hasta 0 PSI.',
      '¿Por qué nunca se usa alambre dulce en reemplazo del pasador del acople? — Respuesta clave: Puede cortarse por vibración y no garantiza retención certificada.',
    ],
  },
  {
    id: 'ch-siho-21',
    code: 'CH-SIHO-21',
    title: 'Descarga de Electricidad Estática y Puesta a Tierra en Tanques',
    category: 'Aislamiento LOTO y Energía',
    pdvsaNormRef: 'PDVSA IR-S-17 · API RP 2003 (Electricidad Estática)',
    api653Ref: 'API 2015 Sec. 5 · API 653 Sec. 4.10',
    applicableTanksOrFronts: 'Bombeo, Succión con Vacío (Vacuum) y Lavado de Tanques',
    objective:
      'Disipar cargas electrostáticas durante bombeo, aspirado de lodos y lavado con agua a presión evitando chispas.',
    scriptBlocks: buildScriptBlocks(
      'Cuando movemos lodos, hidrocarburos o chorros de agua a alta presión por mangueras, la fricción genera miles de voltios de electricidad estática, regulada por API RP 2003 y PDVSA IR-S-17.',
      'Si el camión vacuum, la bomba o la boquilla de lavado no están equipotencialmente conectados a la malla de tierra del tanque, una descarga estática entre boquilla y acero puede encender vapores.',
      'Verificamos hoy: pinza de tierra firmemente mordida en metal limpio (nunca sobre pintura) entre el tanque, la bomba/cisterna y jabalina o malla de tierra del dique, además de usar mangueras antiestáticas continuas.',
      'Confirmemos continuidad de cables de aterramiento antes de arrancar bombas o succión. Hagamos las tres preguntas.'
    ),
    eppRequired: [
      'Ropa algodón o ignífuga antiestática',
      'Botas conductivas / dieléctricas según zona',
      'Guantes mecánicos',
      'Casco y lentes',
    ],
    criticalChecklist: [
      'Cable de puesta a tierra conectado sobre metal desnudo del tanque.',
      'Camión vacuum / cisterna aterrado a misma referencia equipotencial.',
      'Mangueras de succión/trasiego con hélice conductiva verificada.',
      'Prohibición de caída libre (splash filling) en trasiego de productos.',
    ],
    verificationQuestions: [
      '¿Se debe morder la pinza de puesta a tierra sobre superficie pintada? — Respuesta clave: No, la pintura aísla; debe ir sobre acero limpio o borne de tierra.',
      '¿Qué genera electricidad estática durante limpieza o succión? — Respuesta clave: El roce de líquidos, chorros a presión y lodos contra mangueras y boquillas.',
      '¿Por qué se enlaza el camión vacuum con el tanque mediante cable equipotencial? — Respuesta clave: Para igualar potencial eléctrico y evitar chispas entre ambos.',
    ],
  },

  // 5. Altura y Andamios
  {
    id: 'ch-siho-22',
    code: 'CH-SIHO-22',
    title: 'Inspección de Tarjeta Verde en Andamios dentro y fuera del Tanque',
    category: 'Altura y Andamios',
    pdvsaNormRef: 'PDVSA SI-S-20 · COVENIN 2116 (Andamios)',
    api653Ref: 'API 653 Sec. 6.3 · OSHA 1926 Subpart L',
    applicableTanksOrFronts: 'Casco Exterior, Interior y Escalera Helicoidal de Tanques',
    objective:
      'Garantizar que todo trabajador suba únicamente a estructuras certificadas con tarjeta verde vigente del día.',
    scriptBlocks: buildScriptBlocks(
      'Un andamio sin inspeccionar o armado de prisa es una trampa mortal. Con PDVSA SI-S-20 y COVENIN 2116 aplicamos el sistema estricto de tarjetas antes de subir al primer nivel.',
      'Subir por crucetas, trabajar sin barandas completas o pisar plataformas con tablones sueltos o huecos abiertos genera caídas que a más de 1.80 metros son potencialmente fatales.',
      'Solo subimos si el andamio tiene Tarjeta Verde firmada por persona competente: bases niveladas sobre placas base, diagonales colocadas, baranda superior a 1.0–1.1 m, baranda media, rodapiés y acceso por escalera interna.',
      'Si el andamio tiene Tarjeta Roja o no tiene tarjeta, está estrictamente prohibido subir. Revisemos tres preguntas.'
    ),
    eppRequired: [
      'Arnés de cuerpo completo + doble eslinga',
      'Casco con barboquejo ajustado',
      'Botas con suela antirresbalante',
      'Guantes de agarre',
    ],
    criticalChecklist: [
      'Tarjeta Verde visible en acceso y fechada dentro de vigencia.',
      'Plataformas cubriendo 100% del ancho sin espacios ni vuelcos.',
      'Barandas superior, intermedia y rodapiés completos en todos los lados.',
      'Bases apoyadas en terreno firme o piso plano con placas de reparto.',
    ],
    verificationQuestions: [
      '¿Qué significa una Tarjeta Amarilla en un andamio? — Respuesta clave: En modificación o restricción especial que exige anclaje obligatorio en punto externo.',
      '¿Está permitido escalar por los tubos horizontales o crucetas externas? — Respuesta clave: No; siempre se usa la escalera de acceso reglamentaria.',
      '¿Qué debe hacer cualquier trabajador si ve un andamio sin tarjeta? — Respuesta clave: No subir y reportarlo al supervisor SIHO para inspección.',
    ],
  },
  {
    id: 'ch-siho-23',
    code: 'CH-SIHO-23',
    title: 'Arnés de Cuerpo Completo, Doble Eslinga y Puntos de Anclaje Certificados',
    category: 'Altura y Andamios',
    pdvsaNormRef: 'PDVSA SI-S-17 · SI-S-20 (Trabajos en Altura)',
    api653Ref: 'API 2015 · ANSI Z359 (5.000 lb / 22.2 kN)',
    applicableTanksOrFronts: 'Trabajos a >= 1.80 m en Casco, Boquillas Altas y Techo',
    objective:
      'Asegurar inspección previa del arnés, 100% de conexión continua con doble cabo y anclaje sobre el nivel del hombro.',
    scriptBlocks: buildScriptBlocks(
      'Desde 1.80 metros de altura —y en techos de tanques sin barandas— el uso del arnés con doble eslinga y 100% de anclaje bajo PDVSA SI-S-20 es obligatorio en todo desplazamiento.',
      'Los fallos mortales ocurren por desconectarse "solo un segundo" al cambiar de tramo, o por enganchar el mosquetón a la cintura en un punto más bajo donde la caída excede el espacio libre.',
      'Revisamos hoy cintas sin cortes ni quemaduras de soldadura, costuras intactas, anilla dorsal entre los omóplatos y paquete absorbedor de energía sin activación; además nos anclamos por encima del hombro en punto certificado de 5.000 lb.',
      'Usando doble eslinga en "Y", siempre queda un gancho asegurado antes de soltar el otro. Respondamos tres preguntas.'
    ),
    eppRequired: [
      'Arnés cuerpo completo ANSI Z359 (ignífugo si suelda)',
      'Doble eslinga con absorbedor de impacto',
      'Conector de anclaje certificado (faja/viga)',
      'Casco con barboquejo de 4 puntos',
    ],
    criticalChecklist: [
      'Inspección pre-uso de cintas, hebillas y anilla dorsal completada.',
      'Ajuste firme de correas en muslos (espacio máx. dos dedos) y pecho.',
      'Cálculo de distancia libre de caída verificado para evitar golpe al piso.',
      'Prohibido anclarse en tuberías instrumentales, barandas débiles o bandejas.',
    ],
    verificationQuestions: [
      '¿A partir de qué altura exige PDVSA SI-S-20 sistema contra caídas? — Respuesta clave: A partir de 1.80 metros (6 pies) de altura o borde desprotegido.',
      '¿Dónde debe quedar ubicada la anilla "D" principal del arnés? — Respuesta clave: En la espalda, centrada entre los omóplatos.',
      '¿Qué resistencia mínima debe soportar un punto de anclaje personal certificado? — Respuesta clave: 5.000 libras (22.2 kN) por trabajador conectado.',
    ],
  },
  {
    id: 'ch-siho-24',
    code: 'CH-SIHO-24',
    title: 'Control de Caída de Objetos, Rodapiés y Porta-Herramientas en Altura',
    category: 'Altura y Andamios',
    pdvsaNormRef: 'PDVSA SI-S-20 · IR-S-17 (Líneas de Fuego)',
    api653Ref: 'API 653 Sec. 6.3 · ANSI/ISEA 121',
    applicableTanksOrFronts: 'Trabajos Simultáneos en Casco/Techo y Base del Tanque',
    objective:
      'Eliminar golpes en cabeza o cuerpo por caída de llaves, electrodos o tornillos asegurando herramientas y acordonando abajo.',
    scriptBlocks: buildScriptBlocks(
      'Una llave de 1/2 pulgada cayendo desde el techo de un tanque de 12 metros impacta abajo con energía suficiente para fracturar un casco. Hoy aplicamos control total de objetos caídos según PDVSA SI-S-20.',
      'Dejar pernos en el borde de la plataforma, trabajar con herramientas sueltas sin amarre o caminar por debajo de cuadrillas aéreas rompe la barrera de la línea de fuego.',
      'Obligamos hoy: uso de porta-herramientas con cordón retráctil/cinta para llaves y taladros, cubetas amarradas para tornillería y electrodos, rodapiés completos en andamios y acordonamiento con cinta roja abajo.',
      'Está prohibido lanzar herramientas de arriba hacia abajo o viceversa; siempre suben y bajan con cuerda y balde. Verifiquemos el frente.'
    ),
    eppRequired: [
      'Casco clase E/G con barboquejo',
      'Lanyard porta-herramientas (wrist/belt tether)',
      'Bolso porta-herramientas cerrado',
      'Cinta de demarcación roja y conos en base',
    ],
    criticalChecklist: [
      'Área inferior directamente bajo trabajo en altura acordonada con cinta roja.',
      'Herramientas manuales y esmeriles asegurados con lanyard cuando haya borde.',
      'Tornillería, tuercas y retazos guardados en cubo o bolso, nunca sueltos.',
      'Prohibición de trabajos superpuestos en la misma vertical sin protección.',
    ],
    verificationQuestions: [
      '¿Cómo se suben y bajan herramientas hacia plataformas de andamio o techo? — Respuesta clave: Con mecate y balde/bolso amarrado, nunca lanzándolas ni en las manos al trepar.',
      '¿Qué elemento del andamio evita que un tornillo ruede fuera de la plataforma? — Respuesta clave: El rodapié (mínimo 10–15 cm de altura).',
      '¿Qué color de cinta delimita zona de peligro por caída de objetos donde no se puede pasar? — Respuesta clave: Cinta roja de peligro con autorización obligatoria para cruzar.',
    ],
  },
  {
    id: 'ch-siho-25',
    code: 'CH-SIHO-25',
    title: 'Tránsito Seguro sobre Techos de Tanques con Sospecha de Corrosión (API 653)',
    category: 'Altura y Andamios',
    pdvsaNormRef: 'PDVSA SI-S-20 · IR-S-17 (Superficies Frágiles)',
    api653Ref: 'API 653 Sec. 4.2 / 6.3.2 · API 2015',
    applicableTanksOrFronts: 'Techo Fijo y Techo Flotante en Inspección Preliminar',
    objective:
      'Prevenir hundimientos de lámina de techo mediante evaluación previa de espesores, tabloncillos de reparto y línea de vida.',
    scriptBlocks: buildScriptBlocks(
      'Las láminas de techo de tanques antiguos tienen apenas 3/16" de espesor original y sufren corrosión severa por vapores internos. API 653 Sección 4.2 advierte evaluar antes de pisar.',
      'Caminar por el centro de una plancha corroída sin saber su espesor remanente puede colapsar la lámina y precipitar al inspector al vacío dentro del tanque.',
      'Norma del frente: verificamos primero inspección visual/UT desde el borde o sobre las vigas radiales portantes, instalamos tablones de reparto y línea de vida certificada en el perímetro y caminamos únicamente sobre cordones de soldadura o sobre la estructura de vigas.',
      'Máximo dos personas juntas en el mismo paño mientras se verifica integridad. Comprobemos estas tres preguntas.'
    ),
    eppRequired: [
      'Arnés conectado a línea de vida aérea',
      'Casco con barboquejo',
      'Medidor de espesores UT (inspector)',
      'Botas antirresbalantes',
    ],
    criticalChecklist: [
      'Evaluación previa de integridad del techo por Inspector API 653/UT.',
      'Línea de vida instalada o barandas perimetrales certificadas.',
      'Recorrido marcado sobre líneas de vigas estructurales y costuras.',
      'Límite de carga/personas respetado en cada sección del techo.',
    ],
    verificationQuestions: [
      '¿Por qué zonas del techo fijo es más seguro caminar durante inspección inicial? — Respuesta clave: Sobre la línea de vigas estructurales y juntas solapadas, evitando el centro de planchas delgadas.',
      '¿Qué medida física distribuye el peso del trabajador sobre láminas sospechosas? — Respuesta clave: Tablones de madera de reparto apoyados sobre vigas.',
      '¿Qué norma técnica exige evaluar corrosión del techo antes de permitir tránsito libre? — Respuesta clave: API 653 (Secciones 4.2 y 6.3).',
    ],
  },
  {
    id: 'ch-siho-26',
    code: 'CH-SIHO-26',
    title: 'Rescate en Altura y Prevención del Trauma por Suspensión (Síndrome del Arnés)',
    category: 'Altura y Andamios',
    pdvsaNormRef: 'PDVSA SI-S-20 · SI-S-13 (Atención Prehospitalaria)',
    api653Ref: 'API 2015 · ANSI Z359.4',
    applicableTanksOrFronts: 'Cuadrillas en Altura > 1.80 m y Escalera de Tanques',
    objective:
      'Garantizar rescate en menos de 10 minutos tras detención de caída y uso de cintas antitrauma para mantener flujo sanguíneo.',
    scriptBlocks: buildScriptBlocks(
      'Sobrevivir a la caída gracias al arnés es solo la mitad de la batalla. Si un trabajador queda colgado inmóvil más de 10 a 15 minutos sufre el Trauma por Suspensión.',
      'Las correas de los muslos comprimen las venas femorales y atrapan sangre en las piernas, lo que puede provocar choque hipovolémico e incluso paro al bajarlo bruscamente.',
      'Por eso bajo PDVSA SI-S-20 nunca trabajamos solos en altura: contamos con escalera/grúa o kit de rescate disponible en el sitio, cintas antitrauma en el arnés para pararse si queda suspendido y atención médica que lo mantiene semisentado tras rescatarlo.',
      'Confirmemos hoy quién lidera la respuesta rápida en este frente antes de subir. Tres preguntas rápidas.'
    ),
    eppRequired: [
      'Arnés con cintas antitrauma instaladas',
      'Doble eslinga con absorbedor',
      'Equipo/plan de rescate rápido en el frente',
      'Radio de emergencia activo',
    ],
    criticalChecklist: [
      'Cero trabajo en solitario en altura (mínimo pareja + visual).',
      'Plan y medio de rescate verificados para bajar en < 10 minutos.',
      'Cintas de alivio antitrauma verificadas en el arnés del personal.',
      'Personal instruido en posición semisentada al recibir rescatado consciente.',
    ],
    verificationQuestions: [
      '¿En cuántos minutos máximos debe rescatarse a una persona suspendida en su arnés? — Respuesta clave: Idealmente antes de 10–15 minutos.',
      '¿Para qué sirven las cintas antitrauma (trauma straps) del arnés? — Respuesta clave: Para apoyar los pies, bombear sangre en piernas y aliviar presión femoral.',
      '¿Se debe acostar completamente plano de golpe a quien acaba de ser rescatado? — Respuesta clave: No; se mantiene semisentado/rodillas flexionadas gradualmente hasta atención médica.',
    ],
  },

  // 6. Izaje, Flota e Hidrolavado
  {
    id: 'ch-siho-27',
    code: 'CH-SIHO-27',
    title: 'Hidrolavado a Alta Presión y Mantenimiento Seguro sobre Cisternas y Unidades',
    category: 'Izaje, Flota e Hidrolavado',
    pdvsaNormRef: 'PDVSA SI-S-20 · IR-S-17 (Equipos a Presión y Altura)',
    api653Ref: 'API 2016 · WJTA (WaterJet Safety)',
    applicableTanksOrFronts: 'Patio de Flota, Cisternas, Vacuum y Lavado Interno de Tanques',
    objective:
      'Prevenir caídas desde el lomo de cisternas y lesiones por inyección de chorro a alta presión durante lavado de unidades.',
    scriptBlocks: buildScriptBlocks(
      'En las jornadas de mantenimiento preventivo de nuestras unidades cisternas y lavado a presión aplicamos PDVSA SI-S-20 y las reglas de chorro a alta presión: superficie mojada con jabón arriba del cisterna equivale a pista de hielo.',
      'Los dos peligros mortales aquí son resbalar desde los 3 metros del lomo del tanque cisterna y recibir un corte o inyección subcutánea por la boquilla de la lanza al cruzar por delante del chorro.',
      'Para trabajar sobre el lomo de cisternas usamos calzado antideslizante en óptimo estado, pasarela o arnés con punto de anclaje cuando aplique, lanza larga con gatillo de hombre muerto, careta completa + traje impermeable y ningún compañero en la trayectoria del chorro ni bajo el borde.',
      'Cualquier fuga en acople o manguera obliga a apagar la bomba de inmediato. Revisemos estas tres preguntas.'
    ),
    eppRequired: [
      'Careta facial completa + Monogafas',
      'Traje impermeable y botas PVC antideslizantes con puntera',
      'Guantes impermeables reforzados',
      'Sistema anticaídas al trabajar sobre lomo de cisterna',
    ],
    criticalChecklist: [
      'Cisterna apagada, freno de parqueo aplicado y cuñas en ruedas.',
      'Gatillo de lanza funcional (corta presión al soltar, jamás trabado).',
      'Área perimetral delimitada para evitar paso de personal ante el chorro.',
      'Revisión previa de mangueras y conexiones contra fugas.',
    ],
    verificationQuestions: [
      '¿Está permitido amarrar o trabar el gatillo de la pistola de hidrolavado para descansar la mano? — Respuesta clave: No; anula la válvula de hombre muerto.',
      '¿Qué medida evita el movimiento accidental del camión cisterna mientras el personal está arriba? — Respuesta clave: Motor apagado, llave retirada, freno aplicado y cuñas en cauchos.',
      '¿Por qué una herida pequeña con hidrolavadora debe tratarse como emergencia quirúrgica? — Respuesta clave: El chorro inyecta agua y bacterias profundamente bajo la piel.',
    ],
  },
  {
    id: 'ch-siho-28',
    code: 'CH-SIHO-28',
    title: 'Izaje Mecánico de Láminas, Eslingas Certificadas y Cero Personal Bajo Carga',
    category: 'Izaje, Flota e Hidrolavado',
    pdvsaNormRef: 'PDVSA SI-S-20 · PI-02-02-01 (Izamiento de Cargas)',
    api653Ref: 'API 653 Sec. 9 · ASME B30.9 / B30.5',
    applicableTanksOrFronts: 'Grúa / Camión Brazo en Montaje de Planchas y Equipos',
    objective:
      'Ejecutar maniobras de izaje libres de aplastamiento exigiendo rigger certificado, vientos guía y zona exclusa.',
    scriptBlocks: buildScriptBlocks(
      'Al levantar planchas de acero, válvulas o equipos con grúa o brazo articulado aplicamos PDVSA PI-02-02-01 y ASME B30: una lámina de piso oscila como péndulo al primer golpe de brisa.',
      'Los accidentes más graves ocurren por guiar la carga directamente con las manos, usar eslingas de nailon deshilachadas sobre bordes filosos de chapa sin cantoneras, o ubicarse debajo de la trayectoria.',
      'Reglas obligatorias: 1) Operador y aparejador (rigger) certificados y únicos en dar señales; 2) Eslingas con etiqueta de capacidad legible y protectores de borde; 3) Dos cuerdas guía (vientos) para controlar giro sin tocar la carga; 4) Cero personas bajo carga suspendida.',
      'Ante vientos fuertes (> 35 km/h) o duda sobre estabilidad de estabilizadores, la grúa detiene la maniobra. Verifiquemos tres preguntas.'
    ),
    eppRequired: [
      'Chaleco reflectivo distintivo para Rigger',
      'Casco con barboquejo y lentes',
      'Guantes de vaqueta para cuerdas guía',
      'Botas punta de acero',
    ],
    criticalChecklist: [
      'Estabilizadores de grúa 100% extendidos sobre polines de reparto.',
      'Eslingas, grilletes y gancho con pestillo inspeccionados pre-izamiento.',
      'Cantoneras o protectores colocados en bordes filosos de láminas.',
      'Radio de giro de carga completamente acordonado sin personal.',
    ],
    verificationQuestions: [
      '¿Quién tiene autoridad para dar señales al operador de grúa durante el izaje? — Respuesta clave: Solo el aparejador (rigger) asignado; cualquiera puede dar señal de PARADA DE EMERGENCIA.',
      '¿Cómo se controla el giro de una lámina suspendida? — Respuesta clave: Con cuerdas guía (vientos), nunca empujándola directamente con las manos.',
      '¿Qué protege a las eslingas sintéticas cuando abrazan láminas de acero cortadas? — Respuesta clave: Protectores o cantoneras anti-corte en las aristas.',
    ],
  },
  {
    id: 'ch-siho-29',
    code: 'CH-SIHO-29',
    title: 'Seguridad Vial, Cuñas de Rueda y Maniobras en Patio de Tanques',
    category: 'Izaje, Flota e Hidrolavado',
    pdvsaNormRef: 'PDVSA SI-S-11 · SI-S-20 (Vehículos en Plantas)',
    api653Ref: 'API 2015 Sec. 5 · API 653',
    applicableTanksOrFronts: 'Accesos de Planta de Distribución Guatire, Vacuum y Camiones',
    objective:
      'Eliminar atropellos y choques con tuberías aéreas exigiendo guía de retroceso, velocidad máxima 15 km/h y cuñas.',
    scriptBlocks: buildScriptBlocks(
      'Dentro de Planta de Distribución Guatire convivimos camiones vacuum, cisternas, grúas y personal a pie entre tuberías. Con PDVSA SI-S-11 aplicamos disciplina vial estricta desde el portón.',
      'Los puntos ciegos detrás de un camión vacuum o cisterna tapan por completo a un trabajador agachado o a una válvula de drenaje en piso.',
      'Normas de oro: velocidad máxima 15 km/h, estricto estacionamiento en posición de salida (en retroceso con guía señalero visible por retrovisor), luces intermitentes encendidas, prohibido celular al volante y cuñas colocadas en cuanto detiene el motor.',
      'Si el conductor pierde de vista al señalero en retroceso, frena inmediatamente al instante. Revisemos tres preguntas clave.'
    ),
    eppRequired: [
      'Chaleco reflectivo obligatorio para señalero y peatón',
      'Casco y botas de seguridad',
      'Lentes de seguridad',
      'Cuñas reglamentarias y conos de seguridad',
    ],
    criticalChecklist: [
      'Alarma sonora de retroceso y luces operativas en todo camión.',
      'Señalero visible por espejo retrovisor en cada maniobra de retroceso.',
      'Cuñas colocadas adelante y atrás de llanta trasera al estacionar.',
      'Gálibo verificado bajo puentes de tuberías antes de cruzar.',
    ],
    verificationQuestions: [
      '¿Qué debe hacer el chofer si pierde contacto visual con su guía durante el retroceso? — Respuesta clave: Detener el vehículo de inmediato hasta restablecer contacto.',
      '¿Cuál es la velocidad máxima permitida dentro del patio de tanques? — Respuesta clave: 15 km/h (o paso de hombre en zonas estrechas).',
      '¿En qué sentido deben estacionarse siempre los vehículos operativos en planta? — Respuesta clave: En posición de salida rápida (de frente a la vía).',
    ],
  },
  {
    id: 'ch-siho-30',
    code: 'CH-SIHO-30',
    title: 'Operación Segura de Compresores, Plantas Eléctricas y Control de Ruido >85 dBA',
    category: 'Izaje, Flota e Hidrolavado',
    pdvsaNormRef: 'PDVSA HO-H-16 · SI-S-20 (Ruido Ocupacional y Motores)',
    api653Ref: 'API 2015 Cap. 8 · COVENIN 1565',
    applicableTanksOrFronts: 'Estaciones de Compresores, Sandblasting y Generadores',
    objective:
      'Prevenir sordera ocupacional, quemaduras e incendios en recarga de combustible usando doble protección auditiva cuando aplique.',
    scriptBlocks: buildScriptBlocks(
      'El zumbido de compresores, sopladores, hidrolavadoras y esmeriles dentro de un tanque metálico supera fácilmente los 95–105 decibeles por reverberación, muy por encima del límite PDVSA HO-H-16 de 85 dBA.',
      'La pérdida auditiva no duele ni avisa: destruye células del oído de forma permanente; además, recargar diésel o gasolina con el motor caliente en marcha genera riesgo grave de incendio.',
      'Exigimos protección auditiva obligatoria (tapones bien insertados y doble protección orejera + tapón al esmerilar adentro), bandejas antiderrame bajo todo generador, extintor cercano y recarga de combustible exclusivamente con motor apagado y frío.',
      'Cuiden sus oídos hoy para seguir escuchando bien mañana. Respondamos tres preguntas.'
    ),
    eppRequired: [
      'Tapones auditivos + Orejeras (doble protección >95 dBA)',
      'Casco y lentes de seguridad',
      'Guantes mecánicos al inspeccionar equipos',
      'Bandeja de contención bajo motor',
    ],
    criticalChecklist: [
      'Motor posicionado a sotavento (viento abajo) lejos de bocas de visita.',
      'Bandeja antiderrame y extintor PQS junto al compresor/generador.',
      'Guardas de correas, ventilador y escape caliente intactas.',
      'Prohibición de surtir combustible con el motor encendido.',
    ],
    verificationQuestions: [
      '¿A partir de qué nivel de ruido es obligatorio el uso de protección auditiva según COVENIN 1565 / PDVSA? — Respuesta clave: 85 decibeles (dBA) para jornada de 8 horas.',
      '¿Por qué el ruido dentro de un tanque metálico es más peligroso que al aire libre? — Respuesta clave: Por la reverberación en paredes de acero que amplifica la presión sonora.',
      '¿Qué pasos son obligatorios antes de recargar combustible a una planta eléctrica? — Respuesta clave: Apagar el equipo, esperar enfriamiento, tener extintor cerca y poner bandeja.',
    ],
  },
  {
    id: 'ch-siho-31',
    code: 'CH-SIHO-31',
    title: 'Ergonomía y Levantamiento Manual de Cargas en Cuadrillas de Acarreo',
    category: 'Izaje, Flota e Hidrolavado',
    pdvsaNormRef: 'PDVSA HO-H-16 · LOPCYMAT (Ergonomía)',
    api653Ref: 'API 653 · NIOSH Lifting Guideline',
    applicableTanksOrFronts: 'Manejo de Sacos de Lodo, Big-Bags, Tubos y Compuertas',
    objective:
      'Evitar hernias discales y lumbalgias respetando límite de carga manual, técnica de flexión de rodillas y trabajo en equipo.',
    scriptBlocks: buildScriptBlocks(
      'Una de las primeras causas de reposos médicos prolongados en mantenimiento es el sobreesfuerzo lumbar. Bajo PDVSA HO-H-16 y LOPCYMAT cuidamos la espalda en cada levantamiento.',
      'Levantar un saco o bomba de 35 kg doblando la cintura en frío, o girar el torso con el peso en las manos para lanzarlo al camión, multiplica la presión sobre los discos lumbares.',
      'Aplicamos técnica correcta: espalda recta, carga pegada al cuerpo, fuerza con las piernas flexionadas, sin giros bruscos de cintura (mover los pies) y máximo 25 kg por persona. Toda carga mayor se levanta entre dos o con ayuda mecánica.',
      'Antes de cargar, hagamos 30 segundos de estiramiento suave de espalda y hombros. Verifiquemos las tres preguntas.'
    ),
    eppRequired: [
      'Guantes de agarre mecánico',
      'Botas punta de acero',
      'Casco y lentes',
      'Carretilla / Eslinga cuando exceda 25 kg',
    ],
    criticalChecklist: [
      'Peso individual verificado <= 25 kg por trabajador.',
      'Ruta de traslado libre de charcos, mangueras y obstáculos.',
      'Coordinación verbal ("1, 2, 3 arriba") cuando cargan dos personas.',
      'Ayuda mecánica dispuesta para planchas, válvulas o Big-Bags.',
    ],
    verificationQuestions: [
      '¿Qué músculos deben hacer el esfuerzo al levantar un saco del suelo? — Respuesta clave: Los músculos de las piernas (cuádriceps y glúteos), manteniendo la espalda recta.',
      '¿Qué debemos hacer en lugar de girar la cintura cuando llevamos peso? — Respuesta clave: Girar todo el cuerpo dando pasos cortos con los pies.',
      '¿Qué límite práctico se recomienda evitar superar en levantamiento individual? — Respuesta clave: 25 kg por trabajador (o menos en posturas incómodas).',
    ],
  },

  // 7. Lodos, Ambiente y RACDA
  {
    id: 'ch-siho-32',
    code: 'CH-SIHO-32',
    title: 'Extracción, Envasado en Big-Bags y Trazabilidad de Lodos Petroleros (RACDA)',
    category: 'Lodos, Ambiente y RACDA',
    pdvsaNormRef: 'PDVSA RACDA · Decreto 2635 (Desechos Peligrosos)',
    api653Ref: 'API 2016 Cap. 6 · API 653 Sec. 4',
    applicableTanksOrFronts: 'Saneamiento de Fondos, Envasado en Big-Bags y Acopio',
    objective:
      'Confinar los lodos hidrocarburados sin fugas ni sobrecarga estructural asegurando pesaje, rotulado y trazabilidad ambiental.',
    scriptBlocks: buildScriptBlocks(
      'El lodo extraído del fondo de los tanques es un desecho peligroso regulado por el Decreto 2635 y PDVSA RACDA. Cada Big-Bag debe quedar íntegro desde su llenado hasta su despacho certificado.',
      'Sobrellenar un Big-Bag de 1 tonelada o arrastrarlo por el piso áspero rompe las costuras y asas de izaje, causando derrame de lodo y caída violenta durante la carga con montacargas.',
      'Normas operativas: colocar Big-Bag sobre paleta sana o bandeja impermeable, llenar hasta el margen seguro sin mojar asas de izaje, cerrar boca superior con lazo completo, etiquetar código RACDA/tanque/peso y registrar en bitácora.',
      'Cero goteo desde el tanque hasta la zona de acopio impermeable. Repasemos las tres preguntas de control.'
    ),
    eppRequired: [
      'Traje impermeable resistente a hidrocarburos',
      'Botas PVC caña alta con puntera',
      'Guantes de nitrilo/PVC largos',
      'Respirador vapores orgánicos + lentes',
    ],
    criticalChecklist: [
      'Big-Bags sin desgarros, humedad previa ni asas quemadas por sol.',
      'Paleta de madera sana debajo de cada saco y dique de lona intacto.',
      'Etiqueta de identificación RACDA y peso estimado adherida.',
      'Muestra de pasillo sin derrames entre boca de visita y patio.',
    ],
    verificationQuestions: [
      '¿Qué norma venezolana regula el manejo y almacenamiento de lodos hidrocarburados? — Respuesta clave: El Decreto 2635 y los lineamientos ambientales PDVSA RACDA.',
      '¿Por qué nunca se debe arrastrar un Big-Bag lleno sobre el concreto o grava? — Respuesta clave: Se desgasta el fondo y puede abrirse al ser izado.',
      '¿Dónde deben descansar los Big-Bags llenos mientras esperan transporte? — Respuesta clave: Sobre paletas y superficie impermeable contenida bajo techo o lona.',
    ],
  },
  {
    id: 'ch-siho-33',
    code: 'CH-SIHO-33',
    title: 'Prevención de Derrames en Diques y Uso del Kit Antiderrames',
    category: 'Lodos, Ambiente y RACDA',
    pdvsaNormRef: 'PDVSA SI-S-11 · RACDA (Control de Contingencias)',
    api653Ref: 'API 653 Sec. 4 · EPA SPCC / API 2016',
    applicableTanksOrFronts: 'Diques de Contención, Área de Bombas y Válvulas de Drenaje',
    objective:
      'Mantener válvulas de drenaje de dique cerradas y garantizar respuesta inmediata en menos de 3 minutos con kit antiderrames.',
    scriptBlocks: buildScriptBlocks(
      'La meta ambiental en Guatire es cero gotas de hidrocarburo al suelo natural o drenajes pluviales. Hoy revisamos bajo PDVSA RACDA cómo proteger el dique y usar el kit antiderrames.',
      'Dejar abierta la válvula de drenaje del dique tras lluvia, o no tener bandeja bajo una bomba de trasiego, convierte una fuga menor en contaminación grave del sistema pluvial.',
      'Antes de iniciar hoy confirmamos: válvula de drenaje pluvial del dique cerrada y candadeada, bandejas metálicas secas bajo bombas y acoples, y kit antiderrames completo al pie del frente con salchichas absorbentes, paños oleofílicos y pala antichispa.',
      'Si ocurre un goteo o derrame menor: primero detener la fuente cerrando válvula, luego rodear con salchichas y finalmente recoger con paños. Verifiquemos el kit.'
    ),
    eppRequired: [
      'Guantes resistentes a químicos (nitrilo/neopreno)',
      'Botas PVC impermeables',
      'Monogafas antisalpicadura',
      'Kit antiderrames completo con pala antichispa',
    ],
    criticalChecklist: [
      'Válvula de drenaje pluvial del dique cerrada y verificada.',
      'Bandejas de contención colocadas bajo equipos con aceite o combustible.',
      'Kit antiderrames con inventario completo visible en el área.',
      'Material absorbente usado dispuesto como desecho peligroso.',
    ],
    verificationQuestions: [
      '¿Cuál es el paso #1 frente a un derrame activo en patio o dique? — Respuesta clave: Cortar/detener la fuente del derrame de forma segura antes de limpiar.',
      '¿Qué tipo de herramienta manual se usa para recoger derrames de combustible? — Respuesta clave: Pala antichispa (bronce/polímero) para evitar ignición.',
      '¿Cómo debe mantenerse la válvula de drenaje del dique de contención? — Respuesta clave: Siempre cerrada, abriéndose solo bajo permiso tras verificar agua libre de hidrocarburos.',
    ],
  },
  {
    id: 'ch-siho-34',
    code: 'CH-SIHO-34',
    title: 'Exposición a Vapores Orgánicos (BTEX) y Sulfuro de Hidrógeno (H2S) en Lodos',
    category: 'Lodos, Ambiente y RACDA',
    pdvsaNormRef: 'PDVSA HO-H-16 · SI-S-04 (Toxicología Industrial)',
    api653Ref: 'API 2015 Cap. 6 · API 2016 Cap. 4',
    applicableTanksOrFronts: 'Remoción de Sedimentos, Fondos y Frac Tank T-23-03',
    objective:
      'Reconocer la fatiga olfativa ante H2S y exigir cartuchos para vapores orgánicos al remover sedimentos antiguos.',
    scriptBlocks: buildScriptBlocks(
      'Cuando removemos costras o lodos atrapados en fondos viejos de tanques, se liberan bolsas ocultas de vapores orgánicos (como benceno) y trazas de H2S reguladas estrictamente por PDVSA HO-H-16.',
      'El error fatal con el H2S es fiarse del olfato: a concentraciones bajas huele a huevo podrido, pero a niveles altos paraliza el nervio olfativo en segundos y deja de olerse justo cuando mata.',
      'Nunca confíen en la nariz; confíen únicamente en el monitor calibrado. Al remover sedimentos usamos cartuchos para vapores orgánicos / gases ácidos verificando fecha de vida útil y rotamos los turnos en períodos cortos.',
      'Ante mareo, dolor de cabeza o irritación nasal, se sale de inmediato al aire fresco y se reporta al paramédico SIHO. Validemos tres preguntas.'
    ),
    eppRequired: [
      'Respirador con cartuchos Vapores Orgánicos / Gases Ácidos',
      'Monitor portátil multigas (O2/LEL/H2S/CO)',
      'Monogafas herméticas',
      'Traje impermeable y guantes químicos',
    ],
    criticalChecklist: [
      'Monitoreo continuo al remover bolsillos de lodo o escamas.',
      'Cartuchos de carbón activado sellados y dentro de su vida útil.',
      'Vigilancia médica preventiva de síntomas (mareo, ardor ocular).',
      'Rotación de personal cada 45–60 min en frentes de alta vaporización.',
    ],
    verificationQuestions: [
      '¿Por qué no debemos confiarnos si dejamos de sentir olor a huevo podrido (H2S)? — Respuesta clave: El H2S en alta concentración adormece el olfato; puede seguir subiendo a nivel letal.',
      '¿Qué filtro se necesita para vapores de gasolina/solventes en lodos? — Respuesta clave: Cartucho de carbón activado para Vapores Orgánicos (nunca solo mascarilla contra polvo).',
      '¿Qué hace el trabajador al sentir mínimo mareo dentro del tanque? — Respuesta clave: Avisa al vigía, sale inmediatamente al aire limpio y reporta a SIHO.',
    ],
  },
  {
    id: 'ch-siho-35',
    code: 'CH-SIHO-35',
    title: 'Segregación de Desechos, Chatarra Metálica y Orden y Limpieza (5S)',
    category: 'Lodos, Ambiente y RACDA',
    pdvsaNormRef: 'PDVSA RACDA · SI-S-20 (Orden y Limpieza)',
    api653Ref: 'API 653 · ISO 14001 / ISO 9001',
    applicableTanksOrFronts: 'Todos los Tanques, Almacén y Patio de Chatarra',
    objective:
      'Reducir tropiezos, cortes y mezcla de residuos segregando chatarra limpia, fibra contaminada y chatarra doméstica.',
    scriptBlocks: buildScriptBlocks(
      'Un frente desordenado produce el triple de tropezones, torceduras de tobillo y pérdidas de tiempo buscando herramientas. Hoy aplicamos Orden y Limpieza 5S junto a segregación ambiental PDVSA RACDA.',
      'Mezclar trapos impregnados de solvente o grasa con residuos comunes convierte toda la bolsa en desecho peligroso y genera riesgo de combustión espontánea bajo el sol.',
      'Separamos en tres flujos claros: 1) Chatarra metálica limpia y retazos de plancha en área demarcada sin puntas hacia pasillos; 2) Residuos impregnados de fibra o hidrocarburo en tambor/bolsa roja cerrada; 3) Domésticos limpios aparte.',
      'Dedicamos los últimos 10 minutos de cada turno a recoger mangueras, cables y retazos en cada tanque. Confirmemos tres puntos.'
    ),
    eppRequired: [
      'Guantes de vaqueta / anticorte',
      'Botas con puntera y entresuela antiperforación',
      'Casco y lentes',
      'Contenedores y bolsas identificadas por color',
    ],
    criticalChecklist: [
      'Pasillos y accesos a manholes 100% libres de cables y retazos.',
      'Chatarra cortante apilada en zona segura sin bordes salientes.',
      'Trapos con solvente/pintura en recipiente metálico cerrado con tapa.',
      'Jornada de 10 minutos de orden y limpieza cumplida al cierre.',
    ],
    verificationQuestions: [
      '¿Dónde deben depositarse trapos o guantes impregnados con pintura epóxica o solvente? — Respuesta clave: En contenedor metálico con tapa para desechos peligrosos.',
      '¿Por qué los cables y mangueras no deben quedar cruzados en el umbral del manhole? — Respuesta clave: Obstruyen evacuaciones de emergencia y causan caídas.',
      '¿En qué momento se ordena el frente de trabajo? — Respuesta clave: De manera continua durante el avance y 10 minutos obligatorios al cierre.',
    ],
  },
  {
    id: 'ch-siho-36',
    code: 'CH-SIHO-36',
    title: 'Estrés Térmico, Hidratación en Tanques Cerrados y Pausas Activas',
    category: 'Lodos, Ambiente y RACDA',
    pdvsaNormRef: 'PDVSA HO-H-16 · LOPCYMAT (Ambiente Térmico)',
    api653Ref: 'API 2015 Cap. 8 · ACGIH TLV Heat Stress',
    applicableTanksOrFronts: 'Trabajo con Tyvek / Carnaza dentro de Tanques en Horario Solar',
    objective:
      'Prevenir golpe de calor y deshidratación ejecutando ciclos de trabajo-descanso y disponibilidad de agua fresca con sales.',
    scriptBlocks: buildScriptBlocks(
      'Trabajar con braga Tyvek o equipo de cuero dentro de un tanque de acero bajo el sol de Guatire eleva la temperatura interna por encima de los 40°C. Con PDVSA HO-H-16 hoy prevenimos el golpe de calor.',
      'Cuando el cuerpo deja de sudar o aparece calambre, confusión o pulso acelerado, el trabajador está entrando en agotamiento térmico grave que puede derivar en desmayo dentro del tanque.',
      'Reglas del turno: termo de agua potable fría y suero oral en sombra fuera del manhole, pausas programadas cada 45–60 minutos en área ventilada, hidratarse cada 20 minutos sin esperar tener sed y vigilancia mutua entre compañeros.',
      'Si alguien se siente sofocado o mareado, sale del tanque a sombra de inmediato sin pena ni demora. Respondamos tres preguntas.'
    ),
    eppRequired: [
      'Termo con agua fría y sales hidratantes en punto limpio',
      'Toldo / Zona de sombra exterior para pausas',
      'Ropa interior de algodón transpirable bajo Tyvek',
      'Monitor de temperatura ambiente en frente crítico',
    ],
    criticalChecklist: [
      'Agua potable fresca suficiente para toda la cuadrilla en el frente.',
      'Zona de descanso en sombra habilitada fuera del tanque.',
      'Ciclo trabajo/pausa respetado entre 11:00 AM y 3:00 PM.',
      'Vigilancia activa de síntomas tempranos (calambres, piel seca, mareo).',
    ],
    verificationQuestions: [
      '¿Se debe esperar a sentir sed para tomar agua durante la jornada en tanque? — Respuesta clave: No; la sed es síntoma tardío; hay que hidratarse cada 15–20 minutos.',
      '¿Cuál es una señal de alerta roja de golpe de calor? — Respuesta clave: Piel roja y seca (deja de sudar), confusión mental, mareo o náuseas.',
      '¿Qué hacemos si un compañero muestra agotamiento térmico dentro del tanque? — Respuesta clave: Sacarlo a sombra, aflojar traje/arnés, hidratar si consciente, enfriar y llamar a SIHO.',
    ],
  },

  // 8. Inspección API 653, END e Hidrostática
  {
    id: 'ch-siho-37',
    code: 'CH-SIHO-37',
    title: 'Prueba Hidrostática: Zonas Exclusas, Llenado Gradual y Control de Asentamiento',
    category: 'Inspección API 653, END e Hidrostática',
    pdvsaNormRef: 'PDVSA PI-02-03-01 · SI-S-20 (Pruebas de Presión)',
    api653Ref: 'API 653 Sec. 12.3 · API 650 Sec. 7.3.6',
    applicableTanksOrFronts: 'Tanques en Llenado Hidrostático y Monitoreo Topográfico',
    objective:
      'Asegurar perímetro despejado durante la prueba de 24 horas y detectar asentamientos anormales sin exponer personal.',
    scriptBlocks: buildScriptBlocks(
      'Durante la prueba hidrostática de 24 horas bajo API 653 Sección 12.3 y PDVSA PI-02-03-01 sometemos el tanque rehabilitado a su carga máxima de diseño con agua limpia.',
      'El peligro crítico ocurre si cede una reparación en casco o falla la fundación provocando fuga violenta de agua o pandeo en el anillo inferior mientras hay curiosos cerca del dique.',
      'Establecemos zona exclusa con cinta amarilla/roja alrededor del tanque en llenado y presurización, monitoreamos puntos topográficos en cada escalón (25%, 50%, 75%, 100%) a distancia segura con estación total y revisamos soldaduras solo al estabilizar nivel autorizado.',
      'Nadie aprieta espárragos ni golpea soldaduras con el tanque lleno en prueba. Validemos el protocolo.'
    ),
    eppRequired: [
      'Casco, lentes y chaleco de alta visibilidad',
      'Botas impermeables / seguridad',
      'Radio de comunicación entre bombeo y topografía',
      'Cinta de acordonamiento de perímetro',
    ],
    criticalChecklist: [
      'Todos los permisos calientes cerrados y personal evacuado antes de llenar.',
      'Puntos topográficos periféricos marcados (N >= 8 según diámetro API 653).',
      'Válvula de venteo superior abierta durante llenado y vaciado.',
      'Prohibición de acceso no esencial dentro del dique durante prueba.',
    ],
    verificationQuestions: [
      '¿Qué debe permanecer abierto en el techo durante todo el llenado y vaciado de prueba? — Respuesta clave: El venteo/escotilla superior para evitar sobrepresión o colapso por vacío.',
      '¿Se puede re-apretar o soldar un poro que lagrimea con el tanque lleno de agua? — Respuesta clave: No; se marca la zona, se baja el nivel según API 653 y luego se repara.',
      '¿Por qué se realiza el llenado por escalones con mediciones topográficas? — Respuesta clave: Para controlar velocidad de carga sobre el suelo y detectar asentamiento diferencial temprano.',
    ],
  },
  {
    id: 'ch-siho-38',
    code: 'CH-SIHO-38',
    title: 'Caja de Vacío (Vacuum Box) y Líquidos Penetrantes: Riesgos Químicos y Oculares',
    category: 'Inspección API 653, END e Hidrostática',
    pdvsaNormRef: 'PDVSA HO-H-16 · IR-S-04 (Inspección END)',
    api653Ref: 'API 653 Sec. 12.1 · ASME Sección V Art. 6 & 10',
    applicableTanksOrFronts: 'Control QA/QC de Soldaduras de Fondo, Casco y Parches',
    objective:
      'Controlar inhalación de aerosoles limpiadores/reveladores y evitar implosión de visores en ensayos de caja de vacío.',
    scriptBlocks: buildScriptBlocks(
      'En el control QA/QC de las soldaduras del fondo usamos líquidos penetrantes y caja de vacío conforme a API 653 Sección 12.1 y ASME V. Aunque parecen tareas limpias, esconden riesgos químicos y de presión.',
      'Los aerosoles limpiadores y reveladores liberan vapores inflamables en espacios cerrados y manchan/irritan córneas; además una caja de vacío con acrílico rayado o fisurado puede implosionar al succionar a 8–10 PSI.',
      'Exigimos: inspección previa del acrílico de la caja de vacío sin grietas, ventilación mecánica activa al aplicar tintas penetrantes en zona reducida, lentes cerrados, guantes de nitrilo y nada de chispas cerca mientras evapora el limpiador.',
      'Recojan latas vacías de aerosol para disposición controlada; nunca se perforan ni tiran al sol. Tres preguntas.'
    ),
    eppRequired: [
      'Respirador para vapores orgánicos',
      'Monogafas cerradas / Lentes con sello',
      'Guantes de nitrilo desechables',
      'Careta de impacto al operar vacío',
    ],
    criticalChecklist: [
      'Acrílico y sello de goma de la caja de vacío sin fisuras ni desgaste.',
      'Ventilación forzada operando durante limpieza con solvente END.',
      'Prohibición de soldar o esmerilar en radio de 10 m durante uso de aerosol.',
      'Manómetro de vacío calibrado en rango 2 a 5 psi / 8 a 10 psi ASME.',
    ],
    verificationQuestions: [
      '¿Qué riesgo tiene aplicar spray limpiador de líquidos penetrantes junto a un esmerilador? — Respuesta clave: Los propelentes y solventes del spray son altamente inflamables.',
      '¿Qué inspección visual necesita la caja de vacío antes de encender la bomba? — Respuesta clave: Verificar acrílico sin grietas, manómetro legible y empaque íntegro.',
      '¿Qué EPP protege los ojos de un posible burbujeo o fuga de solución jabonosa/solvente? — Respuesta clave: Monogafas de seguridad cerradas y guantes de nitrilo.',
    ],
  },
  {
    id: 'ch-siho-39',
    code: 'CH-SIHO-39',
    title: 'Radiografía Industrial (END): Perímetro Radiológico, Dosimetría y Evacuación',
    category: 'Inspección API 653, END e Hidrostática',
    pdvsaNormRef: 'PDVSA SI-S-20 · HO-H-16 (Radiaciones Ionizantes)',
    api653Ref: 'API 653 Sec. 12.2 · ASME V Art. 2',
    applicableTanksOrFronts: 'Inspección Radiográfica de Juntas Verticales/Horizontales de Casco',
    objective:
      'Garantizar cero exposición accidental a radiación gamma/X mediante evacuación total del perímetro controlado.',
    scriptBlocks: buildScriptBlocks(
      'La radiación ionizante de una fuente de Iridio-192 o tubo de rayos X no se ve, no huele ni se siente en el momento, pero daña tejidos severamente. Hoy repasamos la disciplina absoluta durante radiografía industrial.',
      'El incidente grave ocurre cuando un trabajador ignora la cinta amarilla/magenta de radiación, vuelve adentro del tanque por su termo o cruza el perímetro durante una exposición.',
      'Reglas sin excepción: solo técnicos radiólogos acreditados con dosímetro personal, dosímetro de lectura directa y medidor Geiger calibrado ejecutan la toma; toda otra cuadrilla evacua fuera del radio calculado (< 2 mR/h), con luces estroboscópicas y señaleros vigilando cada acceso.',
      'Nadie regresa al frente hasta que el oficial radiólogo retire señales y confirme fuente guardada en cámara blindada. Tres preguntas.'
    ),
    eppRequired: [
      'Dosímetro Fílmico/TLD + Alarma sonora (técnicos)',
      'Medidor de tasa de dosis calibrado',
      'Barricadas, cinta magenta/amarilla y balizas',
      'Radios entre vigías de perímetro',
    ],
    criticalChecklist: [
      'Permiso especial de Radiografía Industrial aprobado por SIHO y Operaciones.',
      'Barrido físico completo del interior y techo del tanque antes de exponer.',
      'Cálculo de distancia segura verificado con medidor Geiger en primer disparo.',
      'Vigías de perímetro apostados en todos los puntos de acceso posibles.',
    ],
    verificationQuestions: [
      '¿Puede alguien que no pertenece al equipo radiológico cruzar la cinta de radiación? — Respuesta clave: Nunca; el perímetro se evacua al 100% hasta finalizar exposición.',
      '¿Qué confirma que la fuente radiactiva regresó segura a su contenedor? — Respuesta clave: La medición en cero con el detector Geiger alrededor de la cámara y manguera.',
      '¿Quién autoriza el reingreso de las cuadrillas de mantenimiento? — Respuesta clave: El técnico responsable de radiografía junto con el supervisor SIHO.',
    ],
  },
  {
    id: 'ch-siho-40',
    code: 'CH-SIHO-40',
    title: 'Medición de Espesores por Ultrasonido (UT) y Escaneo MFL en Fondo y Casco',
    category: 'Inspección API 653, END e Hidrostática',
    pdvsaNormRef: 'PDVSA PI-02-02-01 · SI-S-20 (Inspección Técnica)',
    api653Ref: 'API 653 Sec. 4.3 / 4.4 / 6 · ASME V',
    applicableTanksOrFronts: 'Mapeo de Espesores Anillo 1–N y Escaneo Magnético de Fondo',
    objective:
      'Ejecutar inspecciones UT y MFL manteniendo posturas ergonómicas, superficie libre de grasa resbalosa y andamio seguro.',
    scriptBlocks: buildScriptBlocks(
      'Después de limpiar el acero, el equipo técnico realiza medición ultrasónica (UT) de espesores y escaneo de flujo magnético (MFL) según API 653 Secciones 4.3 y 4.4 para determinar vida remanente.',
      'Dos riesgos comunes aquí: 1) Resbalones en el fondo por exceso de gel acoplante derramado sobre la lámina lisa; 2) Fatiga de muñeca o caída desde escaleras al intentar medir puntos altos en el casco sin andamio.',
      'Norma de campo: aplicar gel acoplante puntual y limpiar exceso de inmediato con paño absorbente, usar rodilleras acolchadas para mapeo de fondo y exigir andamio o elevador certificado para anillos superiores del casco.',
      'Coordinemos el barrido para no pisar la zona recién marcada con tiza técnica. Validemos tres preguntas.'
    ),
    eppRequired: [
      'Rodilleras industriales en mapeo de fondo',
      'Botas suela antirresbalante limpia de gel',
      'Casco, lentes y arnés en alturas > 1.80 m',
      'Paños para retiro inmediato de acoplante',
    ],
    criticalChecklist: [
      'Batería del equipo UT/MFL en buen estado y calibrada en bloque patrón.',
      'Fondo barrido libre de arenilla y restos filosos antes de rodar carro MFL.',
      'Exceso de gel acoplante retirado tras cada cuadrícula medida.',
      'Acceso seguro certificado para puntos en anillos altos del casco.',
    ],
    verificationQuestions: [
      '¿Qué riesgo genera dejar charcos de gel acoplante sobre el fondo metálico del tanque? — Respuesta clave: Crea superficie extremadamente resbaladiza con riesgo de caída.',
      '¿Se permite medir espesores en el 2° o 3° anillo parándose en el último peldaño de una escalera portátil? — Respuesta clave: No; requiere andamio o plataforma segura con sistema anticaídas.',
      '¿Para qué sirve el escaneo MFL en API 653 antes de liberar el fondo? — Respuesta clave: Para detectar pérdida de espesor por corrosión en el lado inferior (suelo) de la lámina.',
    ],
  },
  {
    id: 'ch-siho-41',
    code: 'CH-SIHO-41',
    title: 'Sandblasting y Aplicación de Recubrimientos Epóxicos en Tanques',
    category: 'Inspección API 653, END e Hidrostática',
    pdvsaNormRef: 'PDVSA HO-H-16 · SI-S-17 (Limpieza con Abrasivo y Pintura)',
    api653Ref: 'API RP 652 · API 653 · SSPC-SP10',
    applicableTanksOrFronts: 'Preparación Superficial SSPC-SP10 y Pintura Epóxica Interior/Exterior',
    objective:
      'Proteger contra silicosis, alta presión de tolva y atmósferas inflamables de solventes durante sandblasting y pintura.',
    scriptBlocks: buildScriptBlocks(
      'En preparación superficial (SSPC-SP10) y recubrimiento epóxico según API RP 652 y PDVSA HO-H-16 enfrentamos dos riesgos muy distintos: proyectiles abrasivos a presión y vapores altamente inflamables de pintura.',
      'Usar sílice cristalina sin aire suministrado Grado D destruye el pulmón (silicosis), y aplicar epóxico dentro de un tanque sin ventilación anti-explosión puede alcanzar rápidamente el Límite Inferior de Explosividad.',
      'Exigimos: escafandra de sandblasting con aire respirable Grado D filtrado + monitor de CO, válvula de hombre muerto funcional en la boquilla, abrasivo libre de sílice (escoria/granalla) y ventilación a prueba de explosión continua al pintar, con cero chispas en 15 metros.',
      'Revisen fichas MSDS de pintura y diluyente disponibles en el frente antes de mezclar. Tres preguntas.'
    ),
    eppRequired: [
      'Escafandra de sandblasting con suministro de aire Grado D',
      'Peto, guantes de cuero largos y botas seguridad',
      'Respirador Vapores Orgánicos + P100 (pintura)',
      'Overol desechable antiestático durante aplicación',
    ],
    criticalChecklist: [
      'Filtro de aire respirable con trampa de aceite/agua y alarma de CO.',
      'Válvula de hombre muerto (deadman) probada antes de presurizar tolva.',
      'Ficha de Seguridad (MSDS) del recubrimiento epóxico en el frente.',
      'Equipos eléctricos anti-explosión y 0% LEL monitoreado al pintar.',
    ],
    verificationQuestions: [
      '¿Qué calidad de aire debe llegar a la escafandra del operador de sandblasting? — Respuesta clave: Aire respirable Grado D filtrado, libre de aceite y con monitoreo de CO.',
      '¿Qué pasa si se bloquea con alambre el gatillo de hombre muerto del sandblasting? — Respuesta clave: Si el operador cae o suelta la manguera, el chorro sigue golpeando sin control.',
      '¿Qué documento indica el tiempo de evaporación y toxicidad de la pintura epóxica? — Respuesta clave: La Hoja de Datos de Seguridad del Material (MSDS / FDS).',
    ],
  },
  {
    id: 'ch-siho-42',
    code: 'CH-SIHO-42',
    title: 'ART (Análisis de Riesgos en el Trabajo) y Permiso PDVSA: Cero Atajos',
    category: 'Inspección API 653, END e Hidrostática',
    pdvsaNormRef: 'PDVSA IR-S-04 · IR-S-17 (Sistema de Permisos de Trabajo)',
    api653Ref: 'API 653 · API 2015 Cap. 3',
    applicableTanksOrFronts: 'Todos los Frentes de Obra · Inicio de Jornada Diaria',
    objective:
      'Convertir el ART en una revisión viva del frente real antes de tomar la primera herramienta, nunca un papel repetido.',
    scriptBlocks: buildScriptBlocks(
      'Esta charla concluye recordando el corazón preventivo de PDVSA IR-S-17 e IR-S-04: el Análisis de Riesgos en el Trabajo (ART) y el Permiso de Trabajo no son trámites burocráticos de escritorio.',
      'El error fatal es firmar un ART copiado de ayer sin mirar qué cambió hoy: llovió de noche, llegó un camión grúa al lado, entró otra cuadrilla arriba o cambió la dirección del viento.',
      'Hoy cada cuadrilla recorre visualmente su área en dos minutos, nombra los peligros reales de la jornada, verifica que las medidas de control estén instaladas físicamente, socializa el ART con firmas conscientes y respeta el límite de validez horaria.',
      'Cualquier trabajador tiene el derecho y deber de detener una tarea insegura sin represalias hasta corregir el control. Respondamos nuestras tres preguntas.'
    ),
    eppRequired: [
      'EPP básico completo (Casco, lentes, botas, braga, guantes)',
      'EPP específico según ART del día',
      'Carpeta impermeable porta-permiso visible en el frente',
      'Identificación vigente del custodio y receptor',
    ],
    criticalChecklist: [
      'Permiso de Trabajo aprobado y validado en sitio para la fecha y hora.',
      'ART elaborado en el sitio real identificando trabajos simultáneos vecinos.',
      'Socialización y firma de los 100% integrantes de la cuadrilla.',
      'Cierre formal del permiso al concluir la jornada o cambiar condiciones.',
    ],
    verificationQuestions: [
      '¿Qué debe hacerse si durante el día cambian las condiciones climáticas o entra un equipo distinto cerca? — Respuesta clave: Detener, reevaluar el ART, actualizar controles y revalidar el permiso.',
      '¿Quién puede ejercer la Autoridad para Detener el Trabajo (Stop Work Authority)? — Respuesta clave: Cualquier trabajador del frente sin excepción ante un riesgo no controlado.',
      '¿Dónde debe estar ubicado el Permiso de Trabajo mientras se ejecuta la actividad? — Respuesta clave: En un lugar visible y accesible en el mismo frente de trabajo.',
    ],
  },
];

function parseYmdDayIndex(dateYmd: string): number {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateYmd.trim());
  if (!m) {
    const now = new Date();
    return Math.floor(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) / 86_400_000);
  }
  const year = Number(m[1]);
  const month = Number(m[2]) - 1;
  const day = Number(m[3]);
  return Math.floor(Date.UTC(year, month, day) / 86_400_000);
}

/**
 * Selects a deterministic daily topic for the requested calendar date so every day
 * generates a different SIHO briefing topic aligned with PDVSA + API 653.
 * Supports optional category filtering, manual variation offset, and avoiding recent repeats.
 */
export function selectDailySihoTopic(params: {
  dateYmd: string;
  variantOffset?: number;
  categoryFilter?: SiahoTalkCategory | 'Todas';
  recentTopicIds?: string[];
}): SiahoDailyTopicTemplate {
  const {
    dateYmd,
    variantOffset = 0,
    categoryFilter = 'Todas',
    recentTopicIds = [],
  } = params;

  const pool =
    categoryFilter === 'Todas'
      ? SIAHO_DAILY_TOPIC_CATALOG
      : SIAHO_DAILY_TOPIC_CATALOG.filter((t) => t.category === categoryFilter);

  const safePool = pool.length > 0 ? pool : SIAHO_DAILY_TOPIC_CATALOG;
  const dayNumber = Math.abs(parseYmdDayIndex(dateYmd));

  // Prime multiplier guarantees consecutive calendar days traverse distinct categories/topics
  const baseIdx = (dayNumber * 7 + Math.max(0, variantOffset)) % safePool.length;
  const candidate = safePool[baseIdx];

  // When no manual offset was requested, gently skip topics delivered in the last 7 days if pool allows
  if (variantOffset === 0 && recentTopicIds.length > 0 && safePool.length > 1) {
    const recentSet = new Set(recentTopicIds.slice(0, Math.min(7, safePool.length - 1)));
    if (recentSet.has(candidate.id)) {
      for (let step = 1; step < safePool.length; step++) {
        const alt = safePool[(baseIdx + step) % safePool.length];
        if (!recentSet.has(alt.id)) {
          return alt;
        }
      }
    }
  }

  return candidate;
}

export function loadSiahoDailyTalks(): SiahoDailyTalkLogRecord[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(SIAHO_DAILY_TALKS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return (parsed as SiahoDailyTalkLogRecord[])
      .filter((r) => r && typeof r.id === 'string' && typeof r.title === 'string')
      .sort((a, b) => b.talkDateYmd.localeCompare(a.talkDateYmd) || b.createdAt.localeCompare(a.createdAt));
  } catch {
    return [];
  }
}

export function saveSiahoDailyTalks(records: SiahoDailyTalkLogRecord[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(SIAHO_DAILY_TALKS_STORAGE_KEY, JSON.stringify(records));
    emitLocalStoreChanged('siaho_daily_talks');
  } catch {
    // Ignore storage quota overflow gracefully
  }
}

export function formatMmSs(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function generateSihoDailyTalkPdfBlob(params: {
  topic: SiahoDailyTopicTemplate;
  dateYmd: string;
  log?: SiahoDailyTalkLogRecord | null;
}): Blob {
  const { topic, dateYmd, log } = params;
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'letter',
  });

  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const marginX = 14;
  const contentW = pageW - marginX * 2;
  let y = 12;

  // Institutional Header
  doc.setFillColor(15, 41, 66);
  doc.rect(marginX, y, contentW, 20, 'F');
  drawOfficialLogoInPdf(doc, marginX + 2.5, y + 2.5, 26, 15, true);

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.text('CHARLA DIARIA DE SEGURIDAD SIHO (5 MINUTOS)', marginX + 32, y + 7.2);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.8);
  doc.text(
    `${INSTITUTIONAL_META.planta} · ${INSTITUTIONAL_META.sistema}`,
    marginX + 32,
    y + 12.2
  );
  doc.text(
    `Código Tema: ${topic.code} · Fecha: ${log?.talkDateYmd ?? dateYmd} · Duración Estándar: 05:00 min`,
    marginX + 32,
    y + 16.8
  );

  y += 24;

  // Metadata Strip
  doc.setFillColor(241, 245, 249);
  doc.setDrawColor(203, 213, 225);
  doc.rect(marginX, y, contentW, 19, 'FD');

  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  const titleLines = doc.splitTextToSize(topic.title, contentW - 6) as string[];
  doc.text(titleLines.slice(0, 2), marginX + 3, y + 5.5);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.8);
  doc.setTextColor(51, 65, 85);
  doc.text(
    `Categoría: ${topic.category}   |   Norma PDVSA: ${topic.pdvsaNormRef}`,
    marginX + 3,
    y + 13
  );
  doc.text(
    `Norma API: ${topic.api653Ref}   |   Frente/Tanque: ${log?.tank ?? topic.applicableTanksOrFronts}`,
    marginX + 3,
    y + 17.2
  );

  y += 23;

  // Objective
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.2);
  doc.setTextColor(15, 41, 66);
  doc.text('OBJETIVO OPERATIVO PRE-TAREA:', marginX, y);
  y += 4;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.3);
  doc.setTextColor(30, 41, 59);
  const objLines = doc.splitTextToSize(topic.objective, contentW) as string[];
  doc.text(objLines, marginX, y);
  y += objLines.length * 4 + 3;

  // 5-Minute Structured Talking Script
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(15, 41, 66);
  doc.text('GUION CRONOMETRADO DE EXPOSICIÓN (5:00 MINUTOS)', marginX, y);
  y += 4;

  topic.scriptBlocks.forEach((block) => {
    const lines = doc.splitTextToSize(block.talkingPoint, contentW - 6) as string[];
    const boxH = 6.5 + lines.length * 3.8 + 2.2;
    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(203, 213, 225);
    doc.rect(marginX, y, contentW, boxH, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.9);
    doc.setTextColor(3, 105, 161);
    doc.text(block.label, marginX + 3, y + 4.5);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(15, 23, 42);
    doc.text(lines, marginX + 3, y + 8.6);

    y += boxH + 2.2;
  });

  y += 1.5;

  // EPP + Checklist side-by-side
  const colW = (contentW - 4) / 2;
  const startColsY = y;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(15, 41, 66);
  doc.text('EPP OBLIGATORIO EN FRENTE', marginX, y);
  doc.text('LISTA DE VERIFICACIÓN RÁPIDA', marginX + colW + 4, y);
  y += 4;

  let leftY = y;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.6);
  doc.setTextColor(30, 41, 59);
  topic.eppRequired.forEach((epp) => {
    const l = doc.splitTextToSize(`• ${epp}`, colW - 2) as string[];
    doc.text(l, marginX + 1, leftY);
    leftY += l.length * 3.5 + 1;
  });

  let rightY = y;
  topic.criticalChecklist.forEach((item) => {
    const l = doc.splitTextToSize(`[ ] ${item}`, colW - 2) as string[];
    doc.text(l, marginX + colW + 5, rightY);
    rightY += l.length * 3.5 + 1;
  });

  y = Math.max(leftY, rightY) + 2;
  if (y < startColsY + 20) y = startColsY + 20;

  // 3 Rapid Crew Verification Questions
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(15, 41, 66);
  doc.text('PREGUNTAS DE COMPROBACIÓN A LA CUADRILLA (ÚLTIMOS 45 SEGUNDOS)', marginX, y);
  y += 4;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(30, 41, 59);
  topic.verificationQuestions.forEach((q, idx) => {
    const ql = doc.splitTextToSize(`${idx + 1}. ${q}`, contentW) as string[];
    doc.text(ql, marginX, y);
    y += ql.length * 3.4 + 1.2;
  });

  y += 2;

  // Attendance & Observations Box (if logged or blank template)
  if (y < pageH - 44) {
    doc.setDrawColor(148, 163, 184);
    doc.setFillColor(255, 255, 255);
    doc.rect(marginX, y, contentW, 20, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.8);
    doc.setTextColor(15, 41, 66);
    doc.text(
      `ACTA DE EJECUCIÓN EN SITIO  |  Expositor: ${log?.presenter || '_______________________'}  |  Asistentes: ${log ? `${log.attendeeCount} trabajadores` : '____ trab.'}`,
      marginX + 3,
      y + 5
    );

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.4);
    doc.setTextColor(51, 65, 85);
    const crewText = log?.attendeeNames
      ? `Personal asistente: ${log.attendeeNames}`
      : 'Personal asistente: __________________________________________________________________________';
    const crewLines = doc.splitTextToSize(crewText, contentW - 6) as string[];
    doc.text(crewLines.slice(0, 2), marginX + 3, y + 9.5);

    const obsText = log?.observations
      ? `Compromisos / Observaciones: ${log.observations}`
      : 'Compromisos / Observaciones: __________________________________________________________________';
    const obsLines = doc.splitTextToSize(obsText, contentW - 6) as string[];
    doc.text(obsLines.slice(0, 1), marginX + 3, y + 17.5);
  }

  // Signature Footer
  const sigY = pageH - 20;
  const sigW = (contentW - 10) / 3;
  const labels = [
    'Supervisor / Inspector SIHO',
    'Ingeniero Residente / Campo',
    'Representante de Cuadrilla',
  ];
  labels.forEach((label, i) => {
    const sx = marginX + i * (sigW + 5);
    doc.setDrawColor(100, 116, 139);
    doc.line(sx, sigY + 7, sx + sigW, sigY + 7);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.4);
    doc.setTextColor(30, 41, 59);
    doc.text(label, sx + sigW / 2, sigY + 10.5, { align: 'center' });
  });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.8);
  doc.setTextColor(100, 116, 139);
  doc.text(
    `SGM API 653 · Charla Diaria SIHO 5 Minutos (${topic.code}) · ${dateYmd}`,
    pageW / 2,
    pageH - 5.5,
    { align: 'center' }
  );

  return doc.output('blob');
}
