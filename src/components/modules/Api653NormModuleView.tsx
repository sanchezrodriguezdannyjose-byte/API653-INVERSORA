import { useMemo, useState } from 'react';
import {
  ArrowUpRight,
  BookMarked,
  CheckSquare,
  ClipboardList,
  HardHat,
  Search,
  Wrench,
} from 'lucide-react';
import { ActivityArchetype, TankId } from '../../data/activitiesData';

interface Api653Section {
  id: string;
  sectionCode: string;
  title: string;
  summary: string;
  technicalDetails: string[];
  requiredResources: string[];
  keyCriteria: string;
  linkedCodes: string[];
}

interface Api653ProcedureStage {
  id: string;
  stageNum: string;
  title: string;
  normaRefs: string;
  objective: string;
  steps: string[];
  requiredPersonnel: string;
  requiredEquipmentAndMaterials: string[];
  acceptanceCriteria: string;
  deliverables: string;
  linkedCodes: string[];
}

const API653_PROCEDURE_STAGES: Api653ProcedureStage[] = [
  {
    id: 'etapa-1',
    stageNum: 'Etapa 01',
    title: 'Planificación, Historial Técnico y Liberación SIAHO / LOTO',
    normaRefs: 'API 653 Sec. 1, 6, 13 · API 2015 · OSHA 1910.147',
    objective:
      'Recopilar el historial de diseño/inspección del tanque, definir el plan de inspección y aislar positivamente toda fuente de energía y producto antes de intervenir.',
    steps: [
      'Revisar placa original API 650, planos As-Built, reportes previos (UT/MFL/Asentamiento), producto almacenado, gravedad específica (G) y altura de diseño.',
      'Elaborar la Matriz de Inspección y Plan de Reparación Preliminar con asignación de Puntos de Espera (Hold/Witness Points) de QA/QC e Inspector Autorizado API 653.',
      'Ejecutar Análisis de Riesgos en el Trabajo (ART) y emitir Permisos de Trabajo en Frío/Confinado con Supervisor SIAHO.',
      'Aplicar Bloqueo y Etiquetado (LOTO) eléctrico en bombas/agitadores/calentadores e instalar bridas ciegas certificadas (raquetas) en todas las boquillas de entrada/salida y drenajes.',
      'Verificar puesta a tierra estática del casco del tanque (NFPA 780) y delimitar el área del dique con señalización y estación contraincendios.',
    ],
    requiredPersonnel:
      'Ingeniero Residente (Nivel I), Supervisor SIAHO (Nivel II), Inspector Autorizado API 653 (Anexo D), Tuberos y Vigía.',
    requiredEquipmentAndMaterials: [
      'Bridas ciegas certificadas (raquetas) con mango identificador, empacaduras espirometálicas nuevas y espárragos ASTM A193 B7.',
      'Candados, tarjetas LOTO, llaves de golpe antichispa y torquímetro calibrado.',
      'Explosímetro multigas calibrado (LEL, O₂, H₂S, CO) y radios intrínsecamente seguros (IS).',
    ],
    acceptanceCriteria:
      '100% de líneas cegadas con etiqueta y verificación física; resistencia de puesta a tierra < 5 Ω; cero energía remanente.',
    deliverables:
      'Registro LOTO/Aislamiento (FMT-SGM-ISO-2015), Permiso de Trabajo y Plan de Inspección API 653.',
    linkedCodes: ['P01', 'CBM-PC'],
  },
  {
    id: 'etapa-2',
    stageNum: 'Etapa 02',
    title: 'Vaciado, Desgasificación, Extracción de Lodos y Limpieza Interior',
    normaRefs: 'API Std 2015 · API RP 2016 · NFPA 326 · API 653 Sec. 2',
    objective:
      'Eliminar hidrocarburos líquidos, vapores inflamables y borras petrolizadas para entregar un interior limpio, seco y seguro para inspección MFL/UT y trabajos en caliente.',
    steps: [
      'Bombear el remanente de producto hacia línea de trasiego segura mediante bombas neumáticas certificadas Ex.',
      'Abrir secuencialmente manholes de pared y techo e instalar extractores neumáticos Venturi con continuidad eléctrica a tierra para ventilación forzada.',
      'Monitorear continuamente la atmósfera interior hasta alcanzar O₂ = 20.9%, LEL = 0%, H₂S < 10 ppm y CO < 25 ppm antes de autorizar ingreso.',
      'Ejecutar remoción de lodos (borra) con hidrojetting a presión controlada, bombas de diafragma y palas antichispa hacia tambores/contenedores estancos.',
      'Aplicar desengrasante biodegradable, lavar y secar completamente el fondo y zona inferior de pared para permitir lectura MFL y limpieza SSPC.',
    ],
    requiredPersonnel:
      'Supervisor SIAHO, Operadores de Saneamiento, Vigía Exterior permanente en manhole, Inspector QA/QC.',
    requiredEquipmentAndMaterials: [
      'Extractores neumáticos Venturi, bombas de doble diafragma Ex, hidrolavadoras 3,000–5,000 PSI.',
      'Equipos de respiración autónoma SCBA de rescate en entrada, trajes químicos Tychem/FRC, detectores multigas.',
      'Desengrasantes biodegradables, absorbentes oleofílicos y tambores certificados para disposición ambiental.',
    ],
    acceptanceCriteria:
      'Certificado Libre de Gases (LEL = 0%, O₂ 19.5–23.5%, H₂S = 0–<10 ppm) y superficie del fondo libre de hidrocarburos/lodos.',
    deliverables:
      'Certificado Diario de Entrada a Espacio Confinado (FMT-SGM-CONF-2016) y Manifiesto de Disposición de Lodos.',
    linkedCodes: ['P02', 'P03', 'P04', 'P05'],
  },
  {
    id: 'etapa-3',
    stageNum: 'Etapa 03',
    title: 'Inspección Visual Formal, MFL del Fondo, UT de Pared y Topografía',
    normaRefs: 'API 653 Sec. 6.3, 6.4 · Anexos B, C y F · ASME Sec. V',
    objective:
      'Caracterizar el estado real de espesores, picaduras, soldaduras, sellos, techo y asentamientos geométricos del tanque completo.',
    steps: [
      'Aplicar la Lista de Chequeo Anexo C.2 (Fuera de Servicio) inspeccionando escaleras, barandas, techo fijo/flotante, pontones, drenajes, válvulas P-V, boquillas y cimentación.',
      'Realizar levantamiento topográfico con Estación Total en mínimo 8 puntos perimetrales del anillo (espaciado ≤ 32 ft), verticalidad de pared (plomada), redondez y perfil de asentamiento del fondo (Anexo B).',
      'Ejecutar barrido magnético MFL al 100% de las láminas de fondo y chapa anular; calibrar con patrón de referencia y validar toda indicación relevante mediante Ultrasonido (UT A-Scan) y calibrador de picaduras.',
      'Realizar medición ultrasónica de espesores (UT) en todas las virolas de pared (mínimo 4 puntos/lámina + zonas de interfaz líquido-vapor), techo y cuellos de boquillas.',
      'Ejecutar Partículas Magnéticas (MT) o Líquidos Penetrantes (PT) en la unión interna/externa pared-fondo, soldaduras de boquillas y prueba neumática de pontones (2–3 PSI).',
    ],
    requiredPersonnel:
      'Inspector Autorizado API 653 (Anexo D), Inspectores NDT Nivel II/III (ASNT SNT-TC-1A en MFL/UT/MT/PT), Topógrafo.',
    requiredEquipmentAndMaterials: [
      'Escáner MFL calibrado con bloque patrón de defectos, medidores UT digitales A-Scan/Phased Array con acoplante.',
      'Estación Total topográfica calibrada, plantilla curva de 36" (peaking) y regla recta vertical de 36" (banding).',
      'Yugo electromagnético + partículas magnéticas fluorescentes/contrastantes, kits PT, galga de picaduras y puente/bridge cam.',
    ],
    acceptanceCriteria:
      'Mapa completo de 100% láminas de fondo con espesores remanentes, perfil Anexo B evaluado y registros NDT firmados por Nivel II/III.',
    deliverables:
      'Mapeo MFL/UT de Fondo y Virolas (FMT-SGM-MFL-653 / FMT-SGM-UT-653), Reporte Topográfico Anexo B y Lista Anexo C.2.',
    linkedCodes: ['P06', 'P07', 'P08', 'P09', 'P10'],
  },
  {
    id: 'etapa-4',
    stageNum: 'Etapa 04',
    title: 'Evaluación de Idoneidad para el Servicio (t_min, MRT y Fractura Frágil)',
    normaRefs: 'API 653 Sec. 4 y Sec. 5 · Anexo B',
    objective:
      'Calcular matemáticamente si cada componente es apto para operar otro intervalo de inspección o si requiere reparación, alteración o reducción de nivel de llenado.',
    steps: [
      'Calcular el espesor mínimo requerido para cada virola (Sec. 4.3.3): t_min = [2.6 · D · (H - 1) · G] / (S · E) para todo el anillo y t_min = [2.6 · D · H · G] / (S · E) para zonas locales.',
      'Evaluar áreas corroídas en pared promediando espesores en la longitud vertical crítica L = 3.7 · √(D · t₂) (máx. 40") y comprobar criterio de picaduras aisladas (profundidad ≤ t_min/2).',
      'Calcular el Espesor Remanente Mínimo del Fondo (MRT, Sec. 4.4): MRT = min(t_actual - Ca·Or, t_actual - Cp·Ir) asegurando MRT ≥ 0.100" (2.54 mm) sin revestimiento grueso o ≥ 0.050" con revestimiento API 652.',
      'Calcular la tasa de corrosión (Ca / Cp) e intervalo máximo hasta la próxima inspección interna (máx. 20 años con RPB o 10 años sin RPB, o según RBI Sec. 6.4.3).',
      'Evaluar susceptibilidad a Fractura Frágil mediante la Figura 5.1 (espesor, temperatura mínima del metal, fecha de construcción o prueba hidrostática previa) y emitir Ingeniería de Reparaciones.',
    ],
    requiredPersonnel:
      'Inspector Autorizado API 653 e Ingeniero Especialista en Tanques / Integridad Mecánica.',
    requiredEquipmentAndMaterials: [
      'Hojas de cálculo normativas API 653 Sec. 4/5, curvas de esfuerzos admisibles (Tabla 4.1) y datos de corrosión MFL/UT.',
      'Reporte topográfico Anexo B para verificar asentamiento planar, inclinación rígida (tilting) y deflexión local del fondo.',
    ],
    acceptanceCriteria:
      'Todo espesor t_actual < t_min o MRT proyectado < mínimo normativo pasa obligatoriamente a orden de reparación en Etapa 5.',
    deliverables:
      'Memoria de Cálculo de Idoneidad API 653 Sec. 4/5 y Alcance Definitivo de Reparaciones aprobado por Ing. Residente.',
    linkedCodes: ['P06', 'P07', 'P08', 'P09'],
  },
  {
    id: 'etapa-5',
    stageNum: 'Etapa 05',
    title: 'Reparaciones Mecánicas, Soldadura Calificada y Sistemas Críticos',
    normaRefs: 'API 653 Sec. 7, 8, 9, 10, 11 · ASME Sec. IX · API 650 Anexo H',
    objective:
      'Restaurar la integridad estructural de fondo, zona crítica, virolas, boquillas, pontones, sellos de techo flotante y sistema contraincendios conforme a diseño.',
    steps: [
      'Verificar trazabilidad del 100% de planchas nuevas (MTR ASTM A36 / A283 Gr. C / A516 Gr. 60/70) y calificar/validar WPS, PQR y estampas de soldadores ASME Sec. IX.',
      'Preparar parches traslapados de fondo (mín. 6"×6" o 12" sobre costura, esquinas redondeadas radio ≥ 2", traslape ≥ 1") respetando prohibición de invadir Zona Crítica de 3" salvo reparación certificada Sec. 9.10.',
      'Ejecutar insertos a tope en pared o fondo (mín. 12", esquinas radio ≥ 2", separación mínima entre soldaduras Fig. 9.1), manteniendo electrodos AWS E7018 en hornos portátiles a 120–150 °C.',
      'Rehabilitar pontones de techo flotante, sustituir sellos primarios/secundarios (API 650 Anexo H), escaleras rodantes, drenajes articulados de techo y anillos de enfriamiento/espuma SCI (NFPA 11/15).',
      'Estampar la identificación única de cada soldador junto al cordón y actualizar el mapa As-Built de costuras.',
    ],
    requiredPersonnel:
      'Supervisor Mecánico, Soldadores Calificados 6G (ASME IX), Fabricadores/Tuberos, Vigilante de Fuego (Fire Watch SIAHO) e Inspector QA/QC.',
    requiredEquipmentAndMaterials: [
      'Máquinas de soldar SMAW/FCAW calibradas, hornos mantenedores de electrodos, equipo oxicorte/plasma y esmeriles Ex.',
      'Planchas ASTM con MTR, electrodos AWS E6010/E7018 por lote certificado, sellos viton/elastómero, tubería ASTM A53/A106 y mangueras drenaje.',
      'Lonas ignífugas, extintores PQS/CO₂, explosímetro en frente para Permiso en Caliente (LEL = 0%).',
    ],
    acceptanceCriteria:
      'Cero soldaduras fuera de tolerancia geométrica (verticalidad ≤ 1/100 H máx. 5", peaking/banding ≤ 1/2"); 100% trazabilidad MTR y estampa de soldador.',
    deliverables:
      'Mapa de Soldaduras y Trazabilidad MTR (FMT-SGM-WLD-653), Registros WPS/PQR y Certificados de Sellos/SCI.',
    linkedCodes: ['P11', 'P12', 'P13', 'P14', 'P15', 'P16', 'P17', 'P18'],
  },
  {
    id: 'etapa-6',
    stageNum: 'Etapa 06',
    title: 'Preparación de Superficie (Sand Blasting) y Protección Anticorrosiva',
    normaRefs: 'SSPC-SP10 / NACE No. 2 · API RP 652 · SSPC-PA 2 · NACE SP0188',
    objective:
      'Proteger fondo, virolas y techo contra corrosión interna y externa cumpliendo perfil de anclaje, espesor de película seca (DFT) y continuidad dieléctrica.',
    steps: [
      'Acondicionar humedad relativa (< 85%) y temperatura de sustrato (mín. +3 °C sobre el punto de rocío) antes de iniciar chorro abrasivo.',
      'Ejecutar granallado/sand blasting hasta grado metal casi blanco SSPC-SP10 (o SSPC-SP5 en revestimiento grueso interno de fondo API 652), verificando perfil de anclaje de 2.0 a 3.0 mils con cinta Réplica Testex.',
      'Aplicar sistema de imprimación epóxica, capa intermedia/reforzada con fibra (API 652 en fondo) y acabado poliuretano externo mediante equipos airless respetando tiempos de repintado.',
      'Medir espesor de película seca (DFT) conforme a SSPC-PA 2 en cada sección del fondo, pared y techo.',
      'Ejecutar prueba de continuidad eléctrica (Holiday Test) de bajo/alto voltaje al 100% del revestimiento interno del fondo y reparaciones de zona húmeda según NACE SP0188.',
    ],
    requiredPersonnel:
      'Supervisor de Pintura, Arenadores y Pintores Industriales, Inspector QA/QC NACE CIP / SSPC.',
    requiredEquipmentAndMaterials: [
      'Compresores de aire seco con trampa de humedad/aceite, tolvas de granallado, equipos airless, granalla/abrasivo certificado libre de sales.',
      'Sistemas epóxicos fenólicos / amina y poliuretano alifático con hoja técnica (TDS) y lote trazable.',
      'Termohigrómetro digital, medidor de perfil Testex, medidor magnético de DFT calibrado y Detector Holiday calibrado.',
    ],
    acceptanceCriteria:
      'Grado SSPC-SP10 limpio de polvo/sales; DFT dentro de rango especificado (sin zonas < 80% del nominal); 0 porosidades (holidays) en Holiday Test.',
    deliverables:
      'Registro Diario Ambiental, Perfil de Anclaje, DFT y Holiday Test (FMT-SGM-COAT-652).',
    linkedCodes: ['P19', 'P20', 'P21'],
  },
  {
    id: 'etapa-7',
    stageNum: 'Etapa 07',
    title: 'Examinación No Destructiva Final (NDT), Vacuum Box y Prueba Hidrostática',
    normaRefs: 'API 653 Sec. 12 · Anexo F · ASME Sec. V · API 650 Sec. 7.3',
    objective:
      'Comprobar la estanqueidad al 100% de todas las uniones reparadas y validar la resistencia estructural previa a la entrega.',
    steps: [
      'Ejecutar Inspección Visual (VT) al 100% de todos los cordones nuevos, parches, insertos y sellos.',
      'Realizar Prueba de Caja de Vacío (Vacuum Box) a 5–8 PSI con solución jabonosa al 100% de las soldaduras de fondo nuevas, parches traslapados y unión pared-fondo.',
      'Ejecutar Radiografía Industrial (RT) o UT Phased Array en costuras a tope de pared según matriz de API 653 Sec. 12.2, y ensayo neumático a 15 PSI en agujeros testigo de refuerzos de boquillas.',
      'Evaluar requisito de Prueba Hidrostática completa por 24 horas (Sec. 12.3.1) o emitir Expediente Formal de Exención de Prueba Hidrostática (Sec. 12.3.2) cumpliendo evaluación de ingeniería, NDT 100% y fractura frágil.',
      'Durante llenado hidrostático (si aplica): monitorear asentamientos en el anillo en intervalos de 25%, 50%, 75% y 100% de carga.',
    ],
    requiredPersonnel:
      'Inspectores NDT Nivel II/III (ASNT SNT-TC-1A), Inspector Autorizado API 653, Ingeniero Residente y QA/QC.',
    requiredEquipmentAndMaterials: [
      'Cajas de vacío plana y angular certificadas con vacuómetro calibrado (0–15 PSI), bomba de vacío y solución espumante.',
      'Equipos RT/UT Phased Array, manómetros calibrados para tell-tale holes (15 PSI), bombas de llenado/vaciado de agua limpia (cloruros controlados para inox).',
    ],
    acceptanceCriteria:
      'Cero formación de burbujas en 100% de Vacuum Box; 0 indicaciones rechazables bajo ASME Sec. V/VIII en RT/UT; cero fugas o asentamiento excesivo tras 24h.',
    deliverables:
      'Certificados Vacuum Box y NDT Final (FMT-SGM-NDT-653) y Acta de Prueba Hidrostática o Exención Sec. 12.3.2.',
    linkedCodes: ['P10', 'P22', 'P23'],
  },
  {
    id: 'etapa-8',
    stageNum: 'Etapa 08',
    title: 'Marcado de Placa API 653, Normalización, Dossier Permanente y Rutinas CBM',
    normaRefs: 'API 653 Sec. 13 y Sec. 6.3.1 · ISO 18434-1 · ISO 10816-3 · NACE SP0169',
    objective:
      'Cerrar trazablemente el ciclo de mantenimiento, normalizar el tanque para operación segura y establecer el programa de monitoreo en servicio.',
    steps: [
      'Ejecutar limpieza final de objetos extraños (FME), retiro de andamios y cierre de manholes con empacaduras nuevas y torque calibrado.',
      'Retirar sistemáticamente todas las bridas ciegas (raquetas) y candados LOTO conforme a lista de verificación cruzada con Operaciones.',
      'Instalar o actualizar la Placa de Identificación API 653 (Sec. 13.1) adyacente a la placa API 650 con edición de norma, fecha, alcance, G y contratista.',
      'Compilar y firmar el Archivo Permanente de Registros / Dossier As-Built (Sec. 13.2): cálculos t_min/MRT, mapas MFL/UT, topografía Anexo B, MTR, WPS/PQR, NDT, DFT/Holiday y Acta de Entrega.',
      'Iniciar el plan de vigilancia en servicio: Rutina Mensual Anexo C.1 (6.3.1), Termografía CCM/tanque, Vibraciones en bombas y Protección Catódica.',
    ],
    requiredPersonnel:
      'Ingeniero Residente, Inspector Autorizado API 653, QA/QC, Supervisor SIAHO y Custodio de Operaciones.',
    requiredEquipmentAndMaterials: [
      'Placa de acero inoxidable troquelada/grabada API 653 Sec. 13.1, torquímetro calibrado, empacaduras nuevas de manholes.',
      'Dossier físico/digital indexado y firmado por niveles I–IV; cámara termográfica, colector de vibraciones y electrodo Cu/CuSO₄ para arranque CBM.',
    ],
    acceptanceCriteria:
      '100% bridas ciegas retiradas, torque verificado, Placa API 653 fijada, Dossier Sec. 13 firmado y Acta de Retorno a Servicio liberada.',
    deliverables:
      'Dossier Maestro As-Built API 653 Sec. 13 (FMT-SGM-DOSS-653) y Acta de Entrega Operativa.',
    linkedCodes: ['P23', 'P24', 'RUT-M01', 'CBM-IRT', 'CBM-VIB', 'CBM-PC'],
  },
];

const API653_REQUIREMENTS_CATEGORIES = [
  {
    id: 'req-personal',
    title: 'A. Personal Calificado y Certificaciones Mandatorias',
    items: [
      {
        label: 'Inspector Autorizado API 653 (Anexo D)',
        detail:
          'Responsable de evaluar idoneidad (Sec. 4/5), aprobar reparaciones (Sec. 9), inspecciones formales 6.3.2 / 6.4 y firmar liberación final.',
      },
      {
        label: 'Inspectores NDT Calificados ASNT SNT-TC-1A (Nivel II y III)',
        detail:
          'Certificación vigente por método: Escaneo Magnético MFL, Ultrasonido (UT A-Scan / Phased Array), Partículas Magnéticas (MT), Líquidos Penetrantes (PT) y Radiografía (RT).',
      },
      {
        label: 'Soldadores Calificados ASME Sección IX (6G / Estructural)',
        detail:
          'Calificados bajo WPS/PQR vigentes con estampa única asignada; experiencia en fondo, zona crítica, virolas y tuberías de drenaje/SCI.',
      },
      {
        label: 'Ingeniero Residente y Especialista Mecánico / Integridad',
        detail:
          'Dirección de obra, control de ruta crítica Fast-Tracking, memorias de cálculo de espesores, asentamientos y exenciones hidrostáticas.',
      },
      {
        label: 'Supervisor SIAHO y Vigías de Espacios Confinados',
        detail:
          'Control de permisología API 2015/2016, monitoreo atmosférico multigas, rescate SCBA, Fire Watch y control LOTO OSHA 1910.147.',
      },
      {
        label: 'Especialistas de Pintura (SSPC/NACE) y Topografía',
        detail:
          'Arenadores SSPC-SP10, pintores airless, verificadores DFT/Holiday NACE SP0188 y topógrafo con estación total para Anexo B.',
      },
    ],
  },
  {
    id: 'req-instrumentos',
    title: 'B. Instrumentación Calibrada y Equipos de Ensayos (NDT / Metrología)',
    items: [
      {
        label: 'Escáner Magnético de Fuga de Flujo (MFL) + Bloque Patrón',
        detail:
          'Barrido rápido al 100% de láminas de piso para detección de corrosión inferior (soil-side) y superior (product-side).',
      },
      {
        label: 'Medidor Ultrasónico de Espesores (UT) con A-Scan y Transductores',
        detail:
          'Validación puntual de indicaciones MFL, mapeo de virolas de pared, techo y cuellos de boquillas.',
      },
      {
        label: 'Caja de Vacío (Vacuum Box) Plana/Angular + Bomba de Vacío',
        detail:
          'Con vacuómetro calibrado (5–8 PSI) y solución jabonosa para verificación al 100% de cordones de fondo y unión pared-fondo.',
      },
      {
        label: 'Estación Total Topográfica y Galgas Geométricas (36")',
        detail:
          'Levantamiento de asentamientos Anexo B (≥ 8 puntos), verticalidad (plomada), redondez, peaking y banding.',
      },
      {
        label: 'Detector Multigas Calibrado (LEL, O₂, H₂S, CO) + Bump Test',
        detail:
          'Verificación atmosférica obligatoria previa al ingreso y continua durante saneamiento y soldadura en caliente.',
      },
      {
        label: 'Instrumentos QA/QC de Revestimiento y Torque',
        detail:
          'Termohigrómetro, cinta Testex, medidor magnético DFT (SSPC-PA 2), Holiday Detector (NACE SP0188), torquímetros y manómetros (15 PSI tell-tale).',
      },
    ],
  },
  {
    id: 'req-equipos-mat',
    title: 'C. Equipos de Campo, Materiales y Consumibles Trazables',
    items: [
      {
        label: 'Aislamiento y Saneamiento (API 2015/2016)',
        detail:
          'Bridas ciegas (raquetas), candados LOTO, extractores Venturi neumáticos, bombas diafragma Ex, hidrolavadoras 3,000–5,000 PSI y tambores de borra.',
      },
      {
        label: 'Aceros Estructurales con Certificado MTR (Sec. 7)',
        detail:
          'Planchas ASTM A36, A283 Gr. C o A516 Gr. 60/70 con reporte de análisis químico y propiedades mecánicas del molino.',
      },
      {
        label: 'Consumibles de Soldadura y Hornos Portátiles (Sec. 11)',
        detail:
          'Electrodos AWS E6010 y E7018 de bajo hidrógeno trazables por lote y mantenidos en termos eléctricos portátiles a 120–150 °C.',
      },
      {
        label: 'Sistemas Críticos y Protección Anticorrosiva',
        detail:
          'Sellos primarios/secundarios de techo flotante (API 650 Anexo H), abrasivo granalla SSPC-SP10, epóxicos fenólicos API 652 y poliuretano.',
      },
    ],
  },
  {
    id: 'req-documentos',
    title: 'D. Documentación Previa y Entregables del Archivo Permanente (Sec. 13)',
    items: [
      {
        label: 'Expediente Técnico Inicial (Pre-Ejecución)',
        detail:
          'Planos As-Built, hoja de datos del tanque (D, H, G, código original), historial de inspecciones previas, WPS/PQR aprobados y matriz ART/SIAHO.',
      },
      {
        label: 'Paquete de Cálculos de Integridad (Sec. 4, 5 y Anexo B)',
        detail:
          'Cálculos de t_min por virola, longitud de promediado L, MRT del fondo, tasas de corrosión, vida remanente, árbol de fractura frágil y curva coseno Anexo B.',
      },
      {
        label: 'Dossier Final As-Built API 653 Sec. 13.2',
        detail:
          'Mapeo MFL/UT, planos actualizados de parches/insertos, certificados MTR, mapa de estampas de soldadores, reportes NDT/Vacuum Box, DFT/Holiday, Placa Sec. 13.1 y Acta de Entrega.',
      },
    ],
  },
];

const API653_SECTIONS: Api653Section[] = [
  {
    id: 'sec-1',
    sectionCode: 'Sección 1 · Alcance',
    title: 'Alcance, Aplicabilidad y Responsabilidad del Propietario/Operador',
    summary:
      'Cubre tanques de acero soldados y remachados construidos bajo API 650 (o su predecesor API 12C) una vez puestos en servicio.',
    technicalDetails: [
      'Establece requisitos mínimos para mantener la integridad de tanques de almacenamiento atmosférico mediante inspección, reparación, alteración, reubicación y reconstrucción.',
      'El Propietario/Operador mantiene la responsabilidad legal y técnica del cumplimiento del estándar, mientras la ejecución de campo requiere Inspectores Autorizados API 653 y personal calificado.',
      'Cuando una condición excede el alcance directo de API 653, prevalecen principios de ingeniería reconocidos (API 650 / ASME) avalados por ingeniero especialista en tanques.',
    ],
    requiredResources: [
      'Designación formal del Propietario/Operador e Inspector Autorizado API 653 certificado.',
      'Expediente de construcción original (API 650 / 12C) y alcance aprobado de parada.',
    ],
    keyCriteria:
      'Aplica a todo tanque atmosférico en servicio; las reparaciones mayores requieren aprobación formal de Ingeniería e Inspector Autorizado API 653.',
    linkedCodes: ['P01', 'P06', 'P24'],
  },
  {
    id: 'sec-2',
    sectionCode: 'Sección 2 · Referencias',
    title: 'Publicaciones y Normas de Referencia Complementarias',
    summary:
      'Integra códigos de diseño, seguridad en espacios confinados, ensayos no destructivos y protección anticorrosiva.',
    technicalDetails: [
      'API Std 650: Diseño y construcción de tanques soldados de acero para almacenamiento de petróleo (incluyendo Anexo H para techos flotantes internos/externos).',
      'API Std 2015 y API RP 2016: Requisitos para ingreso seguro, desgasificación, inertización y limpieza de tanques de almacenamiento.',
      'ASME Boiler & Pressure Vessel Code: Sección V (Examinación No Destructiva NDT: RT, UT, MT, PT, VT) y Sección IX (Calificación de Procedimientos WPS/PQR y Soldadores).',
      'API RP 651 (Protección Catódica), API RP 652 (Revestimientos de Fondos), ASNT SNT-TC-1A (Calificación de personal NDT), NFPA 11/15/25/30/70B/326/780.',
    ],
    requiredResources: [
      'Ediciones vigentes de API 653, API 650, ASME V/IX, API 2015/2016 y códigos NFPA/SSPC aplicables.',
      'Formatos normativos FMT-SGM homologados para cada disciplina.',
    ],
    keyCriteria:
      'Toda actividad en campo debe vincular su formato FMT-SGM a la norma rectora y normativa auxiliar vigente.',
    linkedCodes: ['P01', 'P03', 'P04', 'P19', 'CBM-PC'],
  },
  {
    id: 'sec-3',
    sectionCode: 'Sección 3 · Definiciones',
    title: 'Definiciones Técnicas Fundamentales del Estándar',
    summary:
      'Delimita legal y técnicamente los conceptos de Reparación, Alteración, Reconstrucción, Zona Crítica y Tasas de Corrosión.',
    technicalDetails: [
      'Reparación: Trabajo necesario para mantener o restaurar el tanque a una condición apta para operación segura (ej. parches en fondo/pared, reemplazo de sellos o boquillas equivalentes).',
      'Alteración: Cambio físico en un tanque que altera sus dimensiones o configuración física (ej. agregar boquillas > NPS 12, cambio de techo o altura de virolas).',
      'Zona Crítica del Fondo: Porción del fondo o chapa anular comprendida dentro de los 3 pulgadas (75 mm) desde el borde interior de la pared, medida radialmente hacia adentro.',
      'Inspector Autorizado API 653: Empleado o representante certificado bajo el Anexo D de API 653 encargado de evaluar integridad y aprobar reparaciones.',
    ],
    requiredResources: [
      'Clasificación técnica previa de cada alcance (Reparación vs. Alteración) en el Plan de Trabajo.',
      'Demarcación física de la franja radial de 3" (75 mm) de Zona Crítica en campo.',
    ],
    keyCriteria:
      'Ningún parche traslapado (lap patch) puede invadir la Zona Crítica de 3" de la unión pared-fondo salvo reparación específica certificada.',
    linkedCodes: ['P11', 'P12', 'P13'],
  },
  {
    id: 'sec-4',
    sectionCode: 'Sección 4 · Idoneidad',
    title: 'Evaluación de Idoneidad para el Servicio (Techo, Pared, Fondo y Cimentación)',
    summary:
      'Define los cálculos de espesor mínimo requerido (t_min), evaluación de corrosión uniforme/localizada y vida remanente del fondo.',
    technicalDetails: [
      'Cuerpo / Pared (Sec. 4.3.3): t_min = [2.6 · D · (H - 1) · G] / (S · E) para todo el anillo o t_min = [2.6 · D · H · G] / (S · E) para zonas locales, donde S es esfuerzo admisible y E eficiencia de junta (1.0 o 0.85 según año/código).',
      'Evaluación de Áreas Corroídas (Sec. 4.3.2): Promediado de espesores en longitud vertical L = 3.7·√(D·t₂) (máximo 40 pulgadas); picaduras aisladas pueden ignorarse si profundidad ≤ t_min/2 y suma en línea ≤ 2" en 8".',
      'Fondo del Tanque (Sec. 4.4): Espesor mínimo en próxima inspección MRT = min(t_actual - Ca·Or, t_actual - Cp·Ir), exigiendo mínimo ≥ 0.100" (2.54 mm) sin revestimiento reforzado o ≥ 0.050" con revestimiento grueso API 652.',
      'Cimentación y Anillo Anular (Sec. 4.5): Control de socavación, agrietamiento del anillo de concreto, drenaje perimetral y asentamientos diferenciales.',
    ],
    requiredResources: [
      'Datos geométricos (D, H), gravedad específica del producto (G), material de virolas (S, E) y espesores medidos por MFL/UT.',
      'Software o memoria de cálculo verificada por Inspector Autorizado API 653 e Ingeniero Especialista.',
    ],
    keyCriteria:
      'Si t_actual < t_min calculado en cualquier virola o fondo, es obligatorio reparar (inserto o parche), reducir nivel máximo de llenado o retirar de servicio.',
    linkedCodes: ['P06', 'P07', 'P08', 'P09'],
  },
  {
    id: 'sec-5',
    sectionCode: 'Sección 5 · Fractura Frágil',
    title: 'Consideraciones y Evaluación de Fractura Frágil',
    summary:
      'Árbol de decisión para prevenir falla catastrófica por fractura frágil en tanques existentes o tras reparaciones/cambios de servicio.',
    technicalDetails: [
      'Todo tanque construido antes de ediciones modernas o sujeto a descenso de temperatura ambiente de diseño debe evaluarse mediante el diagrama de flujo de la Figura 5.1.',
      'Tanques con espesor de pared ≤ 0.5" (12.7 mm), temperatura de metal ≥ 60 °F sobre la curva de transición o prueba hidrostática previa documentada quedan generalmente exentos.',
      'Cuando se realiza una alteración o reparación mayor (Sec. 12.3.2), debe re-verificarse si la energía de impacto del metal base cumple para evitar prueba hidrostática completa.',
    ],
    requiredResources: [
      'Registro histórico de temperatura mínima de diseño del metal (MDMT), espesores de virolas y certificados de prueba hidrostática previa.',
      'Evaluación paso a paso del árbol de decisión Figura 5.1 y curvas de exención Figura 5.2.',
    ],
    keyCriteria:
      'Toda reparación mayor en virola inferior debe verificar metalografía/curva de temperatura de diseño antes de autorizar exención hidrostática.',
    linkedCodes: ['P09', 'P13', 'P14'],
  },
  {
    id: 'sec-6',
    sectionCode: 'Sección 6 · Inspección',
    title: 'Inspección de Tanques en Servicio y Fuera de Servicio (Frecuencias)',
    summary:
      'Establece intervalos máximos obligatorios para inspecciones rutinarias, externas, medición ultrasónica (UT) e inspección interna.',
    technicalDetails: [
      'Inspección Rutinaria Externa (Sec. 6.3.1): Mensual (máximo 1 mes), ejecutada por personal de operaciones/mantenimiento entrenado (escaleras, dique, válvulas P-V, fugas, pintura).',
      'Inspección Externa Formal por Inspector API 653 (Sec. 6.3.2): Cada 5 años o RCA/4N (el menor), verificando espesores externos, boquillas, aislamiento y sellos.',
      'Medición Ultrasónica de Espesores en Pared (Sec. 6.3.3): Máximo 5 años si tasa de corrosión desconocida; si es conocida, menor de RCA/2N o 15 años.',
      'Inspección Interna Completa (Sec. 6.4): Intervalo determinado por tasas de corrosión del fondo (máximo 20 años con detección de fugas/RPB, o 10 años sin ella; extensible bajo RBI Sec. 6.4.3).',
    ],
    requiredResources: [
      'Programa maestro de frecuencias (RUT-M01 mensual + paradas mayores), escáner MFL, medidores UT, estación total y listas Anexo C.1/C.2.',
      'Acceso seguro (andamios, apertura de manholes y desgasificación API 2015) para inspección interna.',
    ],
    keyCriteria:
      'En campaña actual se ejecutan Inspección Visual 6.4 (P06), Barrido MFL 100% (P07), Topografía (P08), UT Virolas (P09), MT/PT (P10) y Rutina Mensual 6.3.1 (RUT-M01).',
    linkedCodes: ['P06', 'P07', 'P08', 'P09', 'P10', 'RUT-M01'],
  },
  {
    id: 'sec-7',
    sectionCode: 'Sección 7 · Materiales',
    title: 'Materiales para Reparación, Alteración y Reconstrucción',
    summary:
      'Regula la identificación, composición química y propiedades mecánicas de planchas, tuberías y bridas de reemplazo.',
    technicalDetails: [
      'Todo acero nuevo instalado en cuerpo o fondo debe contar con Certificado de Calidad de Molino (MTR) conforme a ASTM A36, A283 Gr. C, A516 Gr. 60/70 o especificaciones listadas en API 650 Sec. 4.',
      'Materiales existentes de especificación desconocida solo pueden reutilizarse tras ensayos de tracción y composición química verificados según Sec. 7.3.',
      'Consumibles de soldadura (AWS E6010 / E7018 de bajo hidrógeno) deben almacenarse en hornos portátiles mantenedores y trazarse por lote.',
    ],
    requiredResources: [
      'Certificados MTR originales validados por QA/QC antes del corte de láminas.',
      'Hornos secadores y termos portátiles (120–150 °C) para electrodos AWS E7018.',
    ],
    keyCriteria:
      'Trazabilidad obligatoria al 100% con Certificados MTR archivados en el Dossier Final As-Built.',
    linkedCodes: ['P11', 'P12', 'P13', 'P14'],
  },
  {
    id: 'sec-8',
    sectionCode: 'Sección 8 · Diseño',
    title: 'Consideraciones de Diseño para Tanques Reconstruidos o Alterados',
    summary:
      'Alinea espesores de diseño, eficiencia de juntas soldadas, cargas de viento/sismo y sistemas de techo flotante con API 650.',
    technicalDetails: [
      'Las juntas nuevas en pared deben ser soldaduras a tope de penetración completa y fusión completa.',
      'Los sistemas de techo flotante, pontones, patas de soporte y sellos primarios/secundarios deben cumplir API 650 Anexo C o Anexo H.',
      'Las boquillas nuevas o modificadas requieren placas de refuerzo con agujero testigo (tell-tale hole 1/4" NPT) probado neumáticamente a 15 PSI.',
    ],
    requiredResources: [
      'Planos de ingeniería de detalle aprobados bajo API 650 y cálculos de placas de refuerzo.',
      'Kit de prueba neumática (15 PSI con manómetro calibrado y solución jabonosa) para placas de refuerzo.',
    ],
    keyCriteria:
      'Sellos de techo flotante y drenajes articulados (P15, P16, P17) deben verificar hermeticidad y cumplimiento API 650 Anexo H.',
    linkedCodes: ['P14', 'P15', 'P16', 'P17'],
  },
  {
    id: 'sec-9',
    sectionCode: 'Sección 9 · Reparaciones',
    title: 'Reparación y Alteración de Fondo, Pared, Boquillas y Techos',
    summary:
      'Especifica reglas dimensionales estrictas para parches traslapados, láminas insertadas, eliminación de defectos y distancia entre soldaduras.',
    technicalDetails: [
      'Reparación de Fondo (Sec. 9.10): Parches traslapados (lap patches) mínimos de 6" × 6" (o 12" si cruzan soldaduras) con esquinas redondeadas (radio mín. 2"), soldadura de filete perimetral continuo de mínimo 2 pases y traslape mín. 1" sobre chapa sana.',
      'Prohibido colocar parche sobre parche existente o dentro de la Zona Crítica (salvo diseño específico que cumpla Sec. 9.10.1.2).',
      'Insertos en Pared (Sec. 9.2): Mínimo 12" de diámetro o longitud; esquinas redondeadas radio mín. 2"; espaciamiento mínimo respecto a costuras existentes (ver Fig. 9.1).',
      'Parches Traslapados en Pared (Sec. 9.3): Permitidos solo en virolas ≤ 1/2" con aprobación del propietario y límites geométricos estrictos (máx. 48"×72", mín. 4"×4").',
    ],
    requiredResources: [
      'Plantillas de corte con radio mínimo de esquina 2", galgas de espaciamiento de soldaduras (Fig. 9.1) y equipos de corte/soldadura.',
      'Permiso de Trabajo en Caliente, Fire Watch y monitoreo LEL = 0% continuo.',
    ],
    keyCriteria:
      'Cumplimiento estricto de radios de esquina ≥ 2", espesor de parche ≥ chapa existente (máx. 1/2" en pared) y separación mínima de soldaduras.',
    linkedCodes: ['P11', 'P12', 'P13', 'P14', 'P15'],
  },
  {
    id: 'sec-10',
    sectionCode: 'Sección 10 · Tolerancias',
    title: 'Desmantelamiento, Reconstrucción y Tolerancias Geométricas',
    summary:
      'Fija límites admisibles de verticalidad, redondez (out-of-roundness), peaking, banding y asentamiento en anillo.',
    technicalDetails: [
      'Verticalidad (Sec. 10.5.2): Desviación máxima desde el fondo hasta el tope ≤ 1/100 de la altura total del tanque (H), sin exceder 5 pulgadas (127 mm).',
      'Redondez (Sec. 10.5.3): Tolerancia radial medida a 1 pie arriba de la unión pared-fondo: ±1/2" (D ≤ 40 ft), ±3/4" (40 < D ≤ 150 ft), ±1" (150 < D ≤ 250 ft).',
      'Peaking y Banding (Sec. 10.5.4 / 10.5.5): Máximo 1/2" medido con plantilla curva de 36" horizontal (peaking) o regla recta vertical de 36" (banding).',
    ],
    requiredResources: [
      'Estación Total calibrada, plomada óptica/láser, plantilla curva de 36" y regla recta vertical de 36".',
      'Tensores mecánicos y perros de alineación antes y durante soldadura de virolas.',
    ],
    keyCriteria:
      'Levantamiento topográfico (P08) debe validar verticalidad, redondez y asentamientos diferenciales dentro de límites API 653 Sec. 10.5 y Anexo B.',
    linkedCodes: ['P08', 'P13'],
  },
  {
    id: 'sec-11',
    sectionCode: 'Sección 11 · Soldadura',
    title: 'Calificación de Procedimientos de Soldadura (WPS/PQR) y Soldadores',
    summary:
      'Todo cordón estructural o de contención debe ejecutarse bajo procedimientos calificados ASME Sec. IX con identificación trazable del soldador.',
    technicalDetails: [
      'Especificación de Procedimiento de Soldadura (WPS) y Registro de Calificación (PQR) elaborados y calificados conforme a ASME Sección IX y requerimientos suplementarios de API 650/653.',
      'Soldadores calificados (6G / estructural) estampan su estampa única al lado de cada costura completada (a 3" del cordón o en mapa de soldaduras As-Built).',
      'Control estricto de precalentamiento, temperatura entre pases y almacenamiento seco de electrodos AWS E7018 (120–150 °C en termo).',
    ],
    requiredResources: [
      'Libro de WPS/PQR calificados, lista vigente de soldadores calificados (WPQ) y punzones de estampa metálica.',
      'Pirómetro láser / lápices térmicos Tempilstik y pinza amperimétrica para verificar parámetros de corriente.',
    ],
    keyCriteria:
      'Cero soldaduras sin WPS/PQR vigente; 100% mapeadas con estampa de soldador calificado en Dossier.',
    linkedCodes: ['P11', 'P12', 'P13', 'P14'],
  },
  {
    id: 'sec-12',
    sectionCode: 'Sección 12 · Examinación y Pruebas',
    title: 'Ensayos No Destructivos (NDT), Caja de Vacío y Prueba Hidrostática',
    summary:
      'Regula la inspección visual, líquidos penetrantes, partículas magnéticas, radiografía, ultrasonido, Vacuum Box y exenciones de prueba hidrostática.',
    technicalDetails: [
      'Soldaduras de Fondo Nuevas / Parches (Sec. 12.1.7): Inspección visual (VT) + Prueba de Caja de Vacío (Vacuum Box a 5–8 PSI, API 650 Sec. 7.3.3) al 100% o ensayo de traza de gas.',
      'Unión Pared-Fondo (Sec. 12.1.5): Inspección por Partículas Magnéticas (MT) o Líquidos Penetrantes (PT) en primer pase y pase final + Vacuum Box.',
      'Soldaduras a Tope en Pared (Sec. 12.2): Radiografía (RT) o Ultrasonido (UT Phased Array) según matriz de intersecciones y longitud reparada.',
      'Prueba Hidrostática (Sec. 12.3): Requerida tras reparaciones mayores o reconstrucción por 24 horas mínimo, salvo exención documentada por evaluación de ingeniería (Sec. 12.3.2) cumpliendo NDT 100% y fractura frágil.',
    ],
    requiredResources: [
      'Cajas de vacío con vacuómetro calibrado (5–8 PSI), kits MT/PT, equipo RT/UT Phased Array e inspectores ASNT Nivel II/III.',
      'Suministro de agua y monitoreo de asentamiento por 24h (o expediente técnico formal de exención Sec. 12.3.2).',
    ],
    keyCriteria:
      'Vacuum Box sin burbujas en 100% de cordones nuevos (P22) + Holiday Test 100% en revestimiento (P21) antes de normalización.',
    linkedCodes: ['P10', 'P21', 'P22'],
  },
  {
    id: 'sec-13',
    sectionCode: 'Sección 13 · Registros y Placa',
    title: 'Marcado de Placa de Identificación y Mantenimiento de Registros Permanentes',
    summary:
      'Exige la instalación de placa de identificación API 653 y la compilación de un Archivo Permanente de Datos (Dossier Técnico As-Built).',
    technicalDetails: [
      'Placa de Identificación (Sec. 13.1): Fijada adyacente a la placa original API 650 indicando fecha de reconstrucción/reparación mayor, edición API 653, diámetro, altura, gravedad específica y nombre del contratista.',
      'Registros Permanentes (Sec. 13.2): Datos de construcción original, historial de inspecciones (MFL, UT, topografía), cálculos de t_min y tasa de corrosión, planos As-Built, MTR, WPS/PQR, reportes NDT, DFT/Holiday y Acta de Entrega.',
    ],
    requiredResources: [
      'Placa inoxidable grabada bajo formato Sec. 13.1 y remaches/soldadura de fijación aprobada.',
      'Dossier Maestro Técnico foliado (físico y digital) con todas las firmas de Niveles I–IV.',
    ],
    keyCriteria:
      'Compilación obligatoria del Dossier As-Built / NDT firmado por Ing. Residente y QA/QC (EDT 6.3 · P24) antes del retorno a servicio.',
    linkedCodes: ['P23', 'P24'],
  },
  {
    id: 'anexos',
    sectionCode: 'Anexos Normativos B · C · D · F · H',
    title: 'Anexos Técnicos Esenciales de API 653',
    summary:
      'Incluye evaluación de asentamientos (Anexo B), listas de chequeo (Anexo C), certificación de inspectores (Anexo D) y resumen NDE (Anexo F).',
    technicalDetails: [
      'Anexo B (Evaluación de Asentamiento de Tanques): Medición de elevaciones en mínimo 8 puntos perimetrales (espaciado ≤ 32 ft); ajuste por curva coseno óptima para determinar asentamiento fuera de plano S_i.',
      'Anexo C (Listas de Chequeo para Inspección): Formularios normativos C.1 (Inspección en Servicio — aplicada mensualmente en RUT-M01) y C.2 (Inspección Fuera de Servicio).',
      'Anexo D (Certificación de Inspectores Autorizados): Requisitos de experiencia, examen API 653 y recertificación trienal.',
      'Anexo F (Resumen de Requerimientos NDE): Matriz rápida de métodos (RT, UT, MT, PT, VT, Vacuum Box) por tipo de componente y unión.',
    ],
    requiredResources: [
      'Estación total para Anexo B, listas impresas Anexo C.1 y C.2 y credencial vigente API 653 Anexo D.',
    ],
    keyCriteria:
      'Todas las rutinas mensuales (RUT-M01) y levantamientos topográficos (P08) emplean directamente las listas y ecuaciones de los Anexos B y C.',
    linkedCodes: ['P08', 'RUT-M01', 'P22', 'P24'],
  },
];

type NormTab = 'procedimiento' | 'recursos' | 'secciones';

interface Api653NormModuleViewProps {
  archetypes: ActivityArchetype[];
  onSelectArchetype: (arch: ActivityArchetype, tank?: TankId) => void;
}

export function Api653NormModuleView({
  archetypes,
  onSelectArchetype,
}: Api653NormModuleViewProps) {
  const [activeTab, setActiveTab] = useState<NormTab>('procedimiento');
  const [selectedSectionId, setSelectedSectionId] = useState<string>(API653_SECTIONS[0].id);
  const [selectedStageId, setSelectedStageId] = useState<string>(API653_PROCEDURE_STAGES[0].id);
  const [query, setQuery] = useState<string>('');

  const archetypeByCode = useMemo(() => {
    const map = new Map<string, ActivityArchetype>();
    archetypes.forEach((a) => map.set(a.code, a));
    return map;
  }, [archetypes]);

  const filteredSections = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return API653_SECTIONS;
    return API653_SECTIONS.filter(
      (s) =>
        s.sectionCode.toLowerCase().includes(q) ||
        s.title.toLowerCase().includes(q) ||
        s.summary.toLowerCase().includes(q) ||
        s.keyCriteria.toLowerCase().includes(q) ||
        s.technicalDetails.some((d) => d.toLowerCase().includes(q)) ||
        s.requiredResources.some((r) => r.toLowerCase().includes(q))
    );
  }, [query]);

  const filteredStages = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return API653_PROCEDURE_STAGES;
    return API653_PROCEDURE_STAGES.filter(
      (st) =>
        st.stageNum.toLowerCase().includes(q) ||
        st.title.toLowerCase().includes(q) ||
        st.normaRefs.toLowerCase().includes(q) ||
        st.objective.toLowerCase().includes(q) ||
        st.steps.some((s) => s.toLowerCase().includes(q)) ||
        st.requiredEquipmentAndMaterials.some((r) => r.toLowerCase().includes(q))
    );
  }, [query]);

  const activeSection =
    filteredSections.find((s) => s.id === selectedSectionId) ?? filteredSections[0] ?? null;
  const activeStage =
    filteredStages.find((s) => s.id === selectedStageId) ?? filteredStages[0] ?? null;

  return (
    <div className="min-w-0 space-y-4">
      {/* Header & Navigation Tabs */}
      <section className="min-w-0 rounded-lg border border-slate-200 bg-white p-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <BookMarked className="h-4 w-4 shrink-0 text-sky-700" />
              <h3 className="text-sm font-bold text-slate-900">
                Norma API Standard 653 — Procedimiento Completo, Requisitos y Secciones 1–13
              </h3>
            </div>
            <p className="mt-0.5 text-xs text-slate-600">
              Guía operativa completa para ejecutar inspección, reparación, pruebas NDT y entrega
              bajo API 653, vinculada directamente a las OTs del proyecto.
            </p>
          </div>

          <div className="relative w-full shrink-0 sm:w-64">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Buscar etapa, t_min, MFL, equipo, MTR..."
              className="w-full rounded-md border border-slate-300 bg-white py-1.5 pl-8 pr-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-sky-600 focus:outline-none"
            />
          </div>
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-1 border-t border-slate-200 pt-3">
          <button
            type="button"
            onClick={() => setActiveTab('procedimiento')}
            className={`inline-flex items-center gap-1.5 rounded-md px-3.5 py-1.5 text-xs font-semibold transition-colors ${
              activeTab === 'procedimiento'
                ? 'bg-sky-700 text-white'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            <ClipboardList className="h-3.5 w-3.5" />
            Procedimiento Completo (8 Etapas)
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('recursos')}
            className={`inline-flex items-center gap-1.5 rounded-md px-3.5 py-1.5 text-xs font-semibold transition-colors ${
              activeTab === 'recursos'
                ? 'bg-sky-700 text-white'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            <Wrench className="h-3.5 w-3.5" />
            Todo lo Necesario (Personal, Equipos, Materiales y Dossier)
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('secciones')}
            className={`inline-flex items-center gap-1.5 rounded-md px-3.5 py-1.5 text-xs font-semibold transition-colors ${
              activeTab === 'secciones'
                ? 'bg-sky-700 text-white'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            <BookMarked className="h-3.5 w-3.5" />
            Secciones 1–13 y Anexos Normativos
          </button>
        </div>
      </section>

      {/* TAB 1: FULL 8-STAGE EXECUTION PROCEDURE */}
      {activeTab === 'procedimiento' && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-[330px_1fr]">
          <aside className="min-w-0 overflow-hidden rounded-lg border border-slate-200 bg-white">
            <div className="border-b border-slate-200 bg-slate-50 px-4 py-2.5 text-[11px] font-bold uppercase tracking-wider text-slate-600">
              Flujo Integral de Ejecución ({filteredStages.length} Etapas)
            </div>
            <div className="max-h-[62vh] divide-y divide-slate-200 overflow-y-auto">
              {filteredStages.map((st) => {
                const isSelected = activeStage?.id === st.id;
                return (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() => setSelectedStageId(st.id)}
                    className={`w-full px-4 py-3 text-left transition-colors ${
                      isSelected
                        ? 'bg-sky-50 text-sky-950'
                        : 'bg-white text-slate-800 hover:bg-slate-50'
                    }`}
                  >
                    <div
                      className={`font-mono text-[11px] font-bold ${
                        isSelected ? 'text-sky-700' : 'text-slate-500'
                      }`}
                    >
                      {st.stageNum} · {st.normaRefs.split('·')[0].trim()}
                    </div>
                    <div className="mt-0.5 text-xs font-bold leading-snug">{st.title}</div>
                  </button>
                );
              })}
              {filteredStages.length === 0 && (
                <div className="p-4 text-center text-xs text-slate-500">
                  No se encontraron etapas del procedimiento para ese criterio.
                </div>
              )}
            </div>
          </aside>

          {activeStage && (
            <section className="min-w-0 overflow-hidden rounded-lg border border-slate-200 bg-white">
              <div className="border-b border-slate-200 px-6 py-4">
                <div className="font-mono text-xs font-bold text-sky-700">
                  {activeStage.stageNum} · {activeStage.normaRefs}
                </div>
                <h4 className="mt-1 text-base font-bold text-slate-900">{activeStage.title}</h4>
                <p className="mt-1 text-xs leading-relaxed text-slate-600">
                  <strong className="text-slate-800">Objetivo:</strong> {activeStage.objective}
                </p>
              </div>

              <div className="divide-y divide-slate-200">
                {/* Step-by-step sequence */}
                <div className="px-6 py-4">
                  <h5 className="text-[11px] font-bold uppercase tracking-wider text-slate-600">
                    Secuencia Operativa Paso a Paso
                  </h5>
                  <ol className="mt-3 space-y-2.5 text-xs leading-relaxed text-slate-800">
                    {activeStage.steps.map((step, i) => (
                      <li key={i} className="flex gap-2.5">
                        <span className="font-mono font-bold text-sky-700 tabular-nums">
                          {i + 1}.
                        </span>
                        <span>{step}</span>
                      </li>
                    ))}
                  </ol>
                </div>

                {/* Required Personnel & Equipment */}
                <div className="grid grid-cols-1 divide-y divide-slate-200 md:grid-cols-2 md:divide-x md:divide-y-0">
                  <div className="px-6 py-4">
                    <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-600">
                      <HardHat className="h-3.5 w-3.5 text-sky-700" />
                      Personal y Certificación Necesaria
                    </div>
                    <p className="mt-2 text-xs leading-relaxed text-slate-800">
                      {activeStage.requiredPersonnel}
                    </p>
                    <div className="mt-3 text-[11px] font-bold uppercase tracking-wider text-slate-600">
                      Entregables / Registros
                    </div>
                    <p className="mt-1 font-mono text-[11px] font-semibold text-sky-800">
                      {activeStage.deliverables}
                    </p>
                  </div>

                  <div className="px-6 py-4">
                    <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-600">
                      <Wrench className="h-3.5 w-3.5 text-sky-700" />
                      Equipos, Instrumentos y Materiales Requeridos
                    </div>
                    <ul className="mt-2 space-y-1.5 text-xs leading-relaxed text-slate-800">
                      {activeStage.requiredEquipmentAndMaterials.map((item, idx) => (
                        <li key={idx} className="flex gap-2">
                          <span className="font-mono font-bold text-sky-700">·</span>
                          <span>{item}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>

                {/* Acceptance Criteria */}
                <div className="bg-sky-50/70 px-6 py-4">
                  <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-sky-900">
                    <CheckSquare className="h-3.5 w-3.5" />
                    Criterio de Aceptación y Punto de Espera (Hold Point)
                  </div>
                  <p className="mt-1 text-xs font-semibold leading-relaxed text-slate-900">
                    {activeStage.acceptanceCriteria}
                  </p>
                </div>

                {/* Linked OTs */}
                <div className="px-6 py-4">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-slate-600">
                    Órdenes Maestras del Proyecto en esta Etapa (Clic para gestionar)
                  </div>
                  <div className="mt-2.5 flex flex-wrap gap-2">
                    {activeStage.linkedCodes.map((code) => {
                      const arch = archetypeByCode.get(code);
                      if (!arch) return null;
                      return (
                        <button
                          key={code}
                          type="button"
                          onClick={() => onSelectArchetype(arch)}
                          className="inline-flex max-w-full min-w-0 items-center gap-1.5 rounded-md border border-slate-300 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-800 transition-colors hover:border-sky-600 hover:bg-sky-50 hover:text-sky-800"
                        >
                          <span className="shrink-0 font-mono font-bold text-sky-700">
                            {arch.code} ({arch.edt})
                          </span>
                          <span className="min-w-0 truncate">{arch.shortName}</span>
                          <ArrowUpRight className="h-3.5 w-3.5 shrink-0 text-sky-700" />
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            </section>
          )}
        </div>
      )}

      {/* TAB 2: EVERYTHING NEEDED TO CARRY IT OUT */}
      {activeTab === 'recursos' && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {API653_REQUIREMENTS_CATEGORIES.map((cat) => (
            <section key={cat.id} className="min-w-0 overflow-hidden rounded-lg border border-slate-200 bg-white">
              <div className="border-b border-slate-200 bg-slate-50 px-5 py-3.5">
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-900">
                  {cat.title}
                </h4>
              </div>
              <div className="divide-y divide-slate-200">
                {cat.items.map((item) => (
                  <div key={item.label} className="px-5 py-3.5">
                    <div className="text-xs font-bold text-sky-800">{item.label}</div>
                    <p className="mt-1 text-xs leading-relaxed text-slate-700">{item.detail}</p>
                  </div>
                ))}
              </div>
            </section>
          ))}
        </div>
      )}

      {/* TAB 3: COMPLETE SECTIONS 1-13 & ANNEXES */}
      {activeTab === 'secciones' && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-[340px_1fr]">
          <aside className="min-w-0 overflow-hidden rounded-lg border border-slate-200 bg-white">
            <div className="border-b border-slate-200 bg-slate-50 px-4 py-2.5 text-[11px] font-bold uppercase tracking-wider text-slate-600">
              Índice Completo ({filteredSections.length} Secciones)
            </div>
            <div className="max-h-[62vh] divide-y divide-slate-200 overflow-y-auto">
              {filteredSections.map((sec) => {
                const isSelected = activeSection?.id === sec.id;
                return (
                  <button
                    key={sec.id}
                    type="button"
                    onClick={() => setSelectedSectionId(sec.id)}
                    className={`w-full px-4 py-3 text-left transition-colors ${
                      isSelected
                        ? 'bg-sky-50 text-sky-950'
                        : 'bg-white text-slate-800 hover:bg-slate-50'
                    }`}
                  >
                    <div
                      className={`font-mono text-[11px] font-bold ${
                        isSelected ? 'text-sky-700' : 'text-slate-500'
                      }`}
                    >
                      {sec.sectionCode}
                    </div>
                    <div className="mt-0.5 text-xs font-bold leading-snug">{sec.title}</div>
                  </button>
                );
              })}
              {filteredSections.length === 0 && (
                <div className="p-4 text-center text-xs text-slate-500">
                  No se encontraron secciones de API 653 para ese término.
                </div>
              )}
            </div>
          </aside>

          {activeSection && (
            <section className="min-w-0 overflow-hidden rounded-lg border border-slate-200 bg-white">
              <div className="border-b border-slate-200 px-6 py-4">
                <div className="font-mono text-xs font-bold text-sky-700">
                  {activeSection.sectionCode}
                </div>
                <h4 className="mt-1 text-base font-bold text-slate-900">
                  {activeSection.title}
                </h4>
                <p className="mt-1 text-xs leading-relaxed text-slate-600">
                  {activeSection.summary}
                </p>
              </div>

              <div className="divide-y divide-slate-200">
                <div className="px-6 py-4">
                  <h5 className="text-[11px] font-bold uppercase tracking-wider text-slate-600">
                    Disposiciones Técnicas y Parámetros de Ingeniería
                  </h5>
                  <ul className="mt-3 space-y-2.5 text-xs leading-relaxed text-slate-800">
                    {activeSection.technicalDetails.map((detail, i) => (
                      <li key={i} className="flex gap-2.5">
                        <span className="font-mono font-bold text-sky-700 tabular-nums">
                          {i + 1}.
                        </span>
                        <span>{detail}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="px-6 py-4">
                  <h5 className="text-[11px] font-bold uppercase tracking-wider text-slate-600">
                    Recursos, Equipos y Documentos Necesarios para Cumplir esta Sección
                  </h5>
                  <ul className="mt-2.5 space-y-1.5 text-xs leading-relaxed text-slate-800">
                    {activeSection.requiredResources.map((req, idx) => (
                      <li key={idx} className="flex gap-2">
                        <span className="font-mono font-bold text-emerald-700">·</span>
                        <span>{req}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="bg-sky-50/70 px-6 py-4">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-sky-900">
                    Criterio Mandatorio en Campo
                  </div>
                  <p className="mt-1 text-xs font-semibold leading-relaxed text-slate-900">
                    {activeSection.keyCriteria}
                  </p>
                </div>

                <div className="px-6 py-4">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-slate-600">
                    Actividades del Proyecto Vinculadas a esta Sección (Clic para abrir OT)
                  </div>
                  <div className="mt-2.5 flex flex-wrap gap-2">
                    {activeSection.linkedCodes.map((code) => {
                      const arch = archetypeByCode.get(code);
                      if (!arch) return null;
                      return (
                        <button
                          key={code}
                          type="button"
                          onClick={() => onSelectArchetype(arch)}
                          className="inline-flex max-w-full min-w-0 items-center gap-1.5 rounded-md border border-slate-300 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-800 transition-colors hover:border-sky-600 hover:bg-sky-50 hover:text-sky-800"
                        >
                          <span className="shrink-0 font-mono font-bold text-sky-700">
                            {arch.code} ({arch.edt})
                          </span>
                          <span className="min-w-0 truncate">{arch.shortName}</span>
                          <ArrowUpRight className="h-3.5 w-3.5 shrink-0 text-sky-700" />
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            </section>
          )}
        </div>
      )}
    </div>
  );
}
