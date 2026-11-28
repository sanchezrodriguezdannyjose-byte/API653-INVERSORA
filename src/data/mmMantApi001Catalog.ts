export type MmSystemCode = 'Sistema 100' | 'Sistema 200' | 'Sistema 300';

export type MmProgramCode =
  | 'MEC-01'
  | 'MEC-02'
  | 'MEC-03'
  | 'MEC-04'
  | 'MEC-05'
  | 'ELE-01'
  | 'ELE-02'
  | 'INS-01'
  | 'INS-02'
  | 'HID-01'
  | 'SCI-01'
  | 'MPD-01'
  | 'MPD-02';

export type MmFreqCode = 'S' | 'M' | 'T' | 'SM' | 'A' | 'PM';

export interface MmArchetypeBinding {
  mmProgramCodes: MmProgramCode[];
  mmSopSection: string;
  mmSopId: string;
  mmFrequencyCode: string;
  mmFrequencyLabel: string;
  mmSystemGroup: MmSystemCode;
  mmSystemLabel: string;
  mpdThresholds: string[];
  siahoMmRule: string;
}

export const MM001_SYSTEM_LABELS: Record<MmSystemCode, string> = {
  'Sistema 100': 'Sistema 100 · Almacenamiento Crudo (Tanques Atmosféricos)',
  'Sistema 200': 'Sistema 200 · Bombeo, STAA y Servicios Auxiliares',
  'Sistema 300': 'Sistema 300 · Red Contra Incendio (SCI), ATG/LAHH y Control',
};

export const MM001_PROGRAM_LABELS: Record<MmProgramCode, string> = {
  'MEC-01': 'MEC-01 · Techo Flotante, Sellos y Drenajes',
  'MEC-02': 'MEC-02 · Válvulas P-V, Arrestallamas y Boquillas',
  'MEC-03': 'MEC-03 · Bombas, Agitadores y Lubricación',
  'MEC-04': 'MEC-04 · Separadores API/CPI/DAF (STAA)',
  'MEC-05': 'MEC-05 · Parada Mayor API 653 (Fases I–VI)',
  'ELE-01': 'ELE-01 · Puesta a Tierra y Protección Catódica',
  'ELE-02': 'ELE-02 · Motores Ex, CCM y Termografía IR',
  'INS-01': 'INS-01 · Medición Nivel ATG, Radar y LAHH',
  'INS-02': 'INS-02 · Lazos PID, Oil-in-Water y PLC SCADA',
  'HID-01': 'HID-01 · Aire Instrumentos y Centrales HPU',
  'SCI-01': 'SCI-01 · Red SCI, Motobomba Diésel y Espuma AFFF',
  'MPD-01': 'MPD-01 · Monitoreo Predictivo Dinámico (Vib/IRT/US)',
  'MPD-02': 'MPD-02 · Integridad Estática NDT (MFL/UT/MT/PT)',
};

export const ARCHETYPE_MM001_BINDINGS: Record<string, MmArchetypeBinding> = {
  P01: {
    mmProgramCodes: ['MEC-05', 'HID-01'],
    mmSopSection: 'SOP 3.2 / SOP 3.6',
    mmSopId: 'sop-3-2',
    mmFrequencyCode: 'PM / S',
    mmFrequencyLabel: 'Parada Mayor API 653 + Verificación LOTO',
    mmSystemGroup: 'Sistema 100',
    mmSystemLabel: MM001_SYSTEM_LABELS['Sistema 100'],
    mpdThresholds: [
      'Aislamiento positivo 0 PSI con bridas ciegas certificadas ASME 150#/300#',
      'Bloqueo LOTO OSHA 1910.147 en CCM, válvulas motorizadas (MOV) y actuadores',
    ],
    siahoMmRule:
      'MM-MANT-API-001 Sec. 5: LEL = 0%, H₂S < 1 ppm, O₂ 19.5–23.5% y prueba de arranque cero verificada.',
  },
  P02: {
    mmProgramCodes: ['MEC-05', 'MEC-03'],
    mmSopSection: 'SOP 3.2 / SOP 3.3',
    mmSopId: 'sop-3-2',
    mmFrequencyCode: 'PM',
    mmFrequencyLabel: 'Parada Mayor API 653 (Aislamiento y Trasiego)',
    mmSystemGroup: 'Sistema 200',
    mmSystemLabel: MM001_SYSTEM_LABELS['Sistema 200'],
    mpdThresholds: [
      'Continuidad de puesta a tierra en bombas y mangueras antiestáticas < 10 Ohm',
      'Control de vibración/cavitación durante succión baja hasta sumidero',
    ],
    siahoMmRule:
      'API RP 2003 / MM-MANT-API-001 Sec. 5: Control estricto de estática en acoples camlock, LEL = 0% y H₂S < 1 ppm.',
  },
  P03: {
    mmProgramCodes: ['MEC-05'],
    mmSopSection: 'SOP 3.2',
    mmSopId: 'sop-3-2',
    mmFrequencyCode: 'PM',
    mmFrequencyLabel: 'Parada Mayor API 653 (Desgasificación)',
    mmSystemGroup: 'Sistema 100',
    mmSystemLabel: MM001_SYSTEM_LABELS['Sistema 100'],
    mpdThresholds: [
      'Ventilación forzada Venturi ≥ 10 renovaciones/hora (ACH) en todo el volumen interno',
      'Benceno TLV < 0.5 ppm por sensor PID previo a ingreso',
    ],
    siahoMmRule:
      'API 2015 / MM-MANT-API-001 Sec. 5: O₂ 19.5–23.5%, LEL = 0%, H₂S < 1 ppm, CO < 25 ppm y SCBA en espera.',
  },
  P04: {
    mmProgramCodes: ['MEC-05', 'MEC-04', 'INS-02'],
    mmSopSection: 'SOP 3.2 / SOP 3.3',
    mmSopId: 'sop-3-2',
    mmFrequencyCode: 'PM',
    mmFrequencyLabel: 'Parada Mayor API 653 + Gestión STAA',
    mmSystemGroup: 'Sistema 200',
    mmSystemLabel: MM001_SYSTEM_LABELS['Sistema 200'],
    mpdThresholds: [
      'Descarga de aguas aceitosas hacia STAA verificando Oil-in-Water < 15 ppm a la salida',
      'Evacuación automática ante cualquier lectura LEL ≥ 1% en frente interno',
    ],
    siahoMmRule:
      'API 2016 / MM-MANT-API-001 Sec. 5: H₂S < 1 ppm estricto durante remoción de borra; vigía exterior continuo.',
  },
  P05: {
    mmProgramCodes: ['MEC-05'],
    mmSopSection: 'SOP 3.2',
    mmSopId: 'sop-3-2',
    mmFrequencyCode: 'PM',
    mmFrequencyLabel: 'Parada Mayor API 653 (Certificación Atmosférica)',
    mmSystemGroup: 'Sistema 100',
    mmSystemLabel: MM001_SYSTEM_LABELS['Sistema 100'],
    mpdThresholds: [
      'Prueba estática 15 min sin ventilación forzada para validar ausencia de emanación residual',
      'Registro horario de O₂, LEL, H₂S (< 1 ppm) y CO en 3 niveles y sumidero',
    ],
    siahoMmRule:
      'MM-MANT-API-001 Sec. 5 / Metrología 7.1.5: Explosímetro con bump-test y certificado vigente.',
  },
  P06: {
    mmProgramCodes: ['MEC-02', 'MPD-02'],
    mmSopSection: 'SOP 3.1 / SOP 3.2',
    mmSopId: 'sop-3-1',
    mmFrequencyCode: 'T / PM',
    mmFrequencyLabel: 'Trimestral En Servicio + Parada Mayor API 653',
    mmSystemGroup: 'Sistema 100',
    mmSystemLabel: MM001_SYSTEM_LABELS['Sistema 100'],
    mpdThresholds: [
      'Criterio API 653 Sec. 4 & 6: inspección de asentamientos, coronamiento, válvulas P-V y arrestallamas',
      'Verticalidad de pared y brechas preliminares de sellos primarios/secundarios',
    ],
    siahoMmRule:
      'API RP 2003: Prohibido trabajo en techo con tormenta eléctrica o vientos > 40 km/h; detector personal de gases activo.',
  },
  P07: {
    mmProgramCodes: ['MPD-02', 'MEC-05'],
    mmSopSection: 'SOP 3.2',
    mmSopId: 'sop-3-2',
    mmFrequencyCode: 'PM',
    mmFrequencyLabel: 'Parada Mayor API 653 (MFL 100% Piso)',
    mmSystemGroup: 'Sistema 100',
    mmSystemLabel: MM001_SYSTEM_LABELS['Sistema 100'],
    mpdThresholds: [
      'Barrido MFL 100% láminas de piso; corroboración A/B-Scan en indicaciones ≥ 30% pérdida',
      'Cálculo MRT (Minimum Remaining Thickness) API 653 Sec. 4.4 con placa patrón certificada',
    ],
    siahoMmRule:
      'MM-MANT-API-001 Sec. 5: Espacio Confinado LEL = 0%, H₂S < 1 ppm, iluminación Ex ≤ 24V.',
  },
  P08: {
    mmProgramCodes: ['MPD-02', 'MEC-05'],
    mmSopSection: 'SOP 3.2',
    mmSopId: 'sop-3-2',
    mmFrequencyCode: 'A / PM',
    mmFrequencyLabel: 'Anual (CML Envolvente) + Parada Mayor',
    mmSystemGroup: 'Sistema 100',
    mmSystemLabel: MM001_SYSTEM_LABELS['Sistema 100'],
    mpdThresholds: [
      'Mínimo 5 lecturas eco-eco por estación CML en los 4 cuadrantes desde virola #1 a techo',
      'Calibración en 2 puntos con bloque escalonado ASTM A36 certificado (ISO 9001 7.1.5)',
    ],
    siahoMmRule:
      'Trabajo en Altura + Área Clasificada: Arnés 4 argollas con doble eslinga y LEL = 0% junto a venteos.',
  },
  P09: {
    mmProgramCodes: ['MPD-02', 'MEC-05'],
    mmSopSection: 'SOP 3.2',
    mmSopId: 'sop-3-2',
    mmFrequencyCode: 'PM',
    mmFrequencyLabel: 'Parada Mayor API 653 (MT/PT Soldaduras)',
    mmSystemGroup: 'Sistema 100',
    mmSystemLabel: MM001_SYSTEM_LABELS['Sistema 100'],
    mpdThresholds: [
      'Yugo electromagnético AC verificado con pesa patrón ≥ 4.5 kg e iluminación ≥ 1,000 lux',
      'Rango térmico válido PT: 10–52 °C (ASME Sec. V Art. 6 y 7)',
    ],
    siahoMmRule:
      'Control VOC de aerosoles en espacio confinado: extracción forzada activa, LEL = 0% y H₂S < 1 ppm.',
  },
  P10: {
    mmProgramCodes: ['MEC-01', 'MEC-05'],
    mmSopSection: 'SOP 3.1 / SOP 3.2',
    mmSopId: 'sop-3-1',
    mmFrequencyCode: 'M / PM',
    mmFrequencyLabel: 'Mensual Visual Pontones + Parada Mayor',
    mmSystemGroup: 'Sistema 100',
    mmSystemLabel: MM001_SYSTEM_LABELS['Sistema 100'],
    mpdThresholds: [
      'Presurización de pontones a 2.0–3.0 PSI con válvula de alivio calibrada a 3.5 PSI',
      'Estanqueidad 15 min sin caída de presión ni burbujas en 100% soldaduras',
    ],
    siahoMmRule:
      'Medición multigas interna en cada compartimiento de pontón (LEL = 0%, H₂S < 1 ppm) previo a inyección de aire.',
  },
  P11: {
    mmProgramCodes: ['MEC-05'],
    mmSopSection: 'SOP 3.2',
    mmSopId: 'sop-3-2',
    mmFrequencyCode: 'PM',
    mmFrequencyLabel: 'Parada Mayor API 653 (Rehabilitación Piso)',
    mmSystemGroup: 'Sistema 100',
    mmSystemLabel: MM001_SYSTEM_LABELS['Sistema 100'],
    mpdThresholds: [
      'Soldadura paso peregrino AWS E6010/E7018 bajo WPS/PQR vigente y hornos 120–150 °C',
      'Verificación dimensional Bridge Cam / Hi-Lo + PT/MT raíz y Vacuum Box final',
    ],
    siahoMmRule:
      'Trabajo en Caliente: LEL = 0%, H₂S < 1 ppm, extracción de humos metálicos y puesta a tierra < 5 Ohm.',
  },
  P12: {
    mmProgramCodes: ['MEC-05'],
    mmSopSection: 'SOP 3.2',
    mmSopId: 'sop-3-2',
    mmFrequencyCode: 'PM',
    mmFrequencyLabel: 'Parada Mayor API 653 (Parches Lap Patch)',
    mmSystemGroup: 'Sistema 100',
    mmSystemLabel: MM001_SYSTEM_LABELS['Sistema 100'],
    mpdThresholds: [
      'Esquinas redondeadas R ≥ 2" (50 mm) y verificación UT de espesor sano en borde de apoyo',
      'Doble pase continuo perimetral con control de pierna de filete y Vacuum Box',
    ],
    siahoMmRule:
      'Trabajo en Caliente en Espacio Confinado: vigía contra incendio + extintores PQS 20 lb y LEL = 0%.',
  },
  P13: {
    mmProgramCodes: ['MEC-05'],
    mmSopSection: 'SOP 3.2',
    mmSopId: 'sop-3-2',
    mmFrequencyCode: 'PM',
    mmFrequencyLabel: 'Parada Mayor API 653 (Pared y Pontones)',
    mmSystemGroup: 'Sistema 100',
    mmSystemLabel: MM001_SYSTEM_LABELS['Sistema 100'],
    mpdThresholds: [
      'Insertos en pared con radios R ≥ 6", bisel 30–35° y evaluación PAUT/RT al 100%',
      'Horizontalidad de techo flotante por nivel láser rotativo y re-prueba pontón 2–3 PSI',
    ],
    siahoMmRule:
      'Trabajo en Caliente y Altura: arnés ignífugo Kevlar/Nomex sobre andamios con tarjeta verde.',
  },
  P14: {
    mmProgramCodes: ['MEC-02', 'MEC-05'],
    mmSopSection: 'SOP 3.1 / SOP 3.2',
    mmSopId: 'sop-3-2',
    mmFrequencyCode: 'T / PM',
    mmFrequencyLabel: 'Trimestral Boquillas + Parada Mayor',
    mmSystemGroup: 'Sistema 100',
    mmSystemLabel: MM001_SYSTEM_LABELS['Sistema 100'],
    mpdThresholds: [
      'Prueba neumática de placa repad a 15 PSI por orificio testigo 1/4" NPT con jabonadura',
      'Baranda reglamentaria a 1.07 m y ensayo MT/PT en soldadura cuello-pared',
    ],
    siahoMmRule:
      'Trabajo en Altura + Caliente: LEL = 0% interior/exterior de boquilla y contención de chispas.',
  },
  P15: {
    mmProgramCodes: ['MEC-01'],
    mmSopSection: 'SOP 3.1',
    mmSopId: 'sop-3-1',
    mmFrequencyCode: 'M / PM',
    mmFrequencyLabel: 'Mensual Inspección Brecha + Sustitución PM',
    mmSystemGroup: 'Sistema 100',
    mmSystemLabel: MM001_SYSTEM_LABELS['Sistema 100'],
    mpdThresholds: [
      'Criterio SOP 3.1: galga API 1/8" sin luz acumulada > 5% de circunferencia; máx. 1/2" puntual',
      'Presión uniforme de zapata mecánica y cortina de Viton/Poliuretano contra pared',
    ],
    siahoMmRule:
      'API RP 2003: Prohibido trabajar en borde de techo con tormenta o vientos > 40 km/h; LEL = 0% en espacio anular.',
  },
  P16: {
    mmProgramCodes: ['MEC-01'],
    mmSopSection: 'SOP 3.1',
    mmSopId: 'sop-3-1',
    mmFrequencyCode: 'M / PM',
    mmFrequencyLabel: 'Mensual Revisión Válvula Check + Prueba PM',
    mmSystemGroup: 'Sistema 100',
    mmSystemLabel: MM001_SYSTEM_LABELS['Sistema 100'],
    mpdThresholds: [
      'Prueba hidrostática a 50 PSI durante 60 min con caída de presión = 0 PSI',
      'Recorrido libre de swivel joints en todo el rango vertical del techo flotante',
    ],
    siahoMmRule:
      'Espacio Confinado LEL = 0%, H₂S < 1 ppm; careta facial durante presurización hidrostática.',
  },
  P17: {
    mmProgramCodes: ['SCI-01'],
    mmSopSection: 'SOP 3.6',
    mmSopId: 'sop-3-6',
    mmFrequencyCode: 'S / M / A / PM',
    mmFrequencyLabel: 'Semanal/Mensual/Anual SCI + Parada Mayor',
    mmSystemGroup: 'Sistema 300',
    mmSystemLabel: MM001_SYSTEM_LABELS['Sistema 300'],
    mpdThresholds: [
      'NFPA 11 / 15 / 25: Discos de ruptura calibrados 15–25 PSI y 100% boquillas de enfriamiento despejadas',
      'Concentración espuma AFFF 3% (refractómetro) y flujo Pitot conforme a diseño',
    ],
    siahoMmRule:
      'Coordinación obligatoria con Centro Control SCI antes de aislar ramal; arnés doble eslinga en coronamiento.',
  },
  P18: {
    mmProgramCodes: ['MEC-05', 'MEC-02'],
    mmSopSection: 'SOP 3.2 / SOP 3.1',
    mmSopId: 'sop-3-2',
    mmFrequencyCode: 'PM',
    mmFrequencyLabel: 'Parada Mayor API 653 (Granallado SSPC-SP10)',
    mmSystemGroup: 'Sistema 100',
    mmSystemLabel: MM001_SYSTEM_LABELS['Sistema 100'],
    mpdThresholds: [
      'SSPC-SP10 metal casi blanco, presión boquilla 95–100 PSI y perfil Testex 2.5–3.5 mils',
      'Punto de rocío ≥ +3 °C sobre temperatura de chapa y HR < 85% (ASTM D4285 aire seco)',
    ],
    siahoMmRule:
      'Aire respirable Grado D en escafandra (CO < 10 ppm, O₂ 20.5–21.5%); LEL = 0% y puesta a tierra de tolva/boquilla.',
  },
  P19: {
    mmProgramCodes: ['MEC-05'],
    mmSopSection: 'SOP 3.2',
    mmSopId: 'sop-3-2',
    mmFrequencyCode: 'PM',
    mmFrequencyLabel: 'Parada Mayor API 653 (Perfil Anclaje Testex)',
    mmSystemGroup: 'Sistema 100',
    mmSystemLabel: MM001_SYSTEM_LABELS['Sistema 100'],
    mpdThresholds: [
      'Verificación ASTM D4417 con cinta Testex Extra Coarse: rango estricto 2.5–3.5 mils',
      'Ventana máxima 4 h sin flash rust previo a imprimación epóxica',
    ],
    siahoMmRule:
      'Espacio Confinado LEL = 0%, H₂S < 1 ppm; aspiración HEPA continua de polvo residual.',
  },
  P20: {
    mmProgramCodes: ['MEC-05', 'MEC-02'],
    mmSopSection: 'SOP 3.2',
    mmSopId: 'sop-3-2',
    mmFrequencyCode: 'PM',
    mmFrequencyLabel: 'Parada Mayor API 653 (Revestimiento 3 Capas)',
    mmSystemGroup: 'Sistema 100',
    mmSystemLabel: MM001_SYSTEM_LABELS['Sistema 100'],
    mpdThresholds: [
      'Esquema API RP 652: Interno epóxico fenólico 12–16 mils DFT / Externo poliuretano 6–8 mils',
      'Stripe coat manual obligatorio en cordones, aristas, boquillas y patas',
    ],
    siahoMmRule:
      'Control estricto de vapores VOC en espacio confinado: LEL = 0% (evacuar si > 1%), respirador Full-Face / línea D.',
  },
  P21: {
    mmProgramCodes: ['MEC-05'],
    mmSopSection: 'SOP 3.2',
    mmSopId: 'sop-3-2',
    mmFrequencyCode: 'PM',
    mmFrequencyLabel: 'Parada Mayor API 653 (DFT y Holiday Test)',
    mmSystemGroup: 'Sistema 100',
    mmSystemLabel: MM001_SYSTEM_LABELS['Sistema 100'],
    mpdThresholds: [
      'PosiTector 6000 calibrado con láminas patrón (SSPC-PA2) y Holiday 67.5V / alto voltaje NACE SP0188',
      'Cero porosidades (pinholes) aceptadas en láminas de piso y primer anillo',
    ],
    siahoMmRule:
      'LEL = 0% obligatorio previo a energizar detector Holiday de alto voltaje.',
  },
  P22: {
    mmProgramCodes: ['MEC-05'],
    mmSopSection: 'SOP 3.2',
    mmSopId: 'sop-3-2',
    mmFrequencyCode: 'PM',
    mmFrequencyLabel: 'Parada Mayor API 653 (Vacuum Box)',
    mmSystemGroup: 'Sistema 100',
    mmSystemLabel: MM001_SYSTEM_LABELS['Sistema 100'],
    mpdThresholds: [
      'Depresión 5–8 PSI (10–16 inHg) mantenida 5–10 s con iluminación ≥ 1,000 lux',
      '100% soldaduras nuevas de piso y unión pared-fondo libres de burbujas',
    ],
    siahoMmRule:
      'Espacio Confinado O₂ 19.5–23.5%, LEL = 0%, H₂S < 1 ppm; lentes herméticos contra solución jabonosa.',
  },
  P23: {
    mmProgramCodes: ['MEC-05', 'INS-01', 'HID-01'],
    mmSopSection: 'SOP 3.2 / SOP 3.5',
    mmSopId: 'sop-3-2',
    mmFrequencyCode: 'PM / M / SM',
    mmFrequencyLabel: 'Parada Mayor + Comisionado Lazo ATG/LAHH',
    mmSystemGroup: 'Sistema 300',
    mmSystemLabel: MM001_SYSTEM_LABELS['Sistema 300'],
    mpdThresholds: [
      'Matriz de Cegado Positivo: 0 bridas ciegas remanentes y torque cruzado ASME PCC-1',
      'Verificación de lazos de nivel ATG, alarma LAHH (API RP 2350) y válvulas MOV previo a arranque',
    ],
    siahoMmRule:
      'Retiro formal LOTO en coordinación con Operaciones; LEL = 0% y conteo FME cero antes de sellar manholes.',
  },
  P24: {
    mmProgramCodes: ['MEC-05'],
    mmSopSection: 'SOP 3.2',
    mmSopId: 'sop-3-2',
    mmFrequencyCode: 'PM',
    mmFrequencyLabel: 'Parada Mayor API 653 (Dossier As-Built)',
    mmSystemGroup: 'Sistema 100',
    mmSystemLabel: MM001_SYSTEM_LABELS['Sistema 100'],
    mpdThresholds: [
      'Compilación completa API 653 Sec. 13: As-Built, trazabilidad 3.1, WPS/PQR, MFL/UT/MT/PT/DFT/Holiday/Vacuum Box',
      'Definición formal del próximo intervalo de inspección interna y externa (RCA)',
    ],
    siahoMmRule:
      'Cierre documental de permisos de trabajo, trazabilidad de disposición de borras y Acta de Entrega firmada.',
  },
  'RUT-M01': {
    mmProgramCodes: ['MEC-01', 'MEC-02'],
    mmSopSection: 'SOP 3.1',
    mmSopId: 'sop-3-1',
    mmFrequencyCode: 'M / T',
    mmFrequencyLabel: 'Mensual (Anexo C) / Trimestral (P-V y Sellos)',
    mmSystemGroup: 'Sistema 100',
    mmSystemLabel: MM001_SYSTEM_LABELS['Sistema 100'],
    mpdThresholds: [
      'Galga sellos primario/secundario ≤ 1/8" (máx. 1/2" en máx. 5% del perímetro)',
      'Válvulas P-V y arrestallamas libres de trabamiento o corrosión por H₂S',
    ],
    siahoMmRule:
      'API RP 2003 / MM-MANT-API-001 Sec. 5: Prohibido acceso a techo con tormenta o vientos > 40 km/h; LEL = 0%, H₂S < 1 ppm.',
  },
  'CBM-IRT': {
    mmProgramCodes: ['MPD-01', 'ELE-02'],
    mmSopSection: 'SOP 3.4',
    mmSopId: 'sop-3-4',
    mmFrequencyCode: 'T / A',
    mmFrequencyLabel: 'Trimestral (CCM/Tableros) / Anual (Perfil Borra)',
    mmSystemGroup: 'Sistema 200',
    mmSystemLabel: MM001_SYSTEM_LABELS['Sistema 200'],
    mpdThresholds: [
      'NETA MTS / ISO 18434-1: ΔT < 3 °C normal · 4–15 °C atender · > 15 °C parada inmediata',
      'Carga mínima ≥ 40% al inspeccionar tableros CCM; perfil térmico crudo/borra en 1er anillo al amanecer',
    ],
    siahoMmRule:
      'NFPA 70E / MM-MANT-API-001 Sec. 5: Traje Arc-Flash Cat. 2 (≥ 8 cal/cm²) frente a tableros abiertos y LEL = 0% en dique.',
  },
  'CBM-VIB': {
    mmProgramCodes: ['MPD-01', 'MEC-03'],
    mmSopSection: 'SOP 3.3',
    mmSopId: 'sop-3-3',
    mmFrequencyCode: 'M / SM',
    mmFrequencyLabel: 'Mensual (FFT/Ultrasonido) / Semestral (Alineación)',
    mmSystemGroup: 'Sistema 200',
    mmSystemLabel: MM001_SYSTEM_LABELS['Sistema 200'],
    mpdThresholds: [
      'ISO 10816-3: Zona A/B < 4.5 mm/s RMS · Zona C (Alerta) > 4.5 mm/s · Zona D (Paro) > 7.1 mm/s',
      'Temperatura rodamientos ≤ 75 °C y ultrasonido de contacto para micro-picado',
    ],
    siahoMmRule:
      'Doble protección auditiva junto a bombas rotativas; ropa ajustada sin partes sueltas y LEL = 0% en sellos mecánicos.',
  },
  'CBM-PC': {
    mmProgramCodes: ['ELE-01'],
    mmSopSection: 'SOP 3.4',
    mmSopId: 'sop-3-4',
    mmFrequencyCode: 'T / SM',
    mmFrequencyLabel: 'Trimestral (Rectificador) / Semestral (Potenciales ON/OFF)',
    mmSystemGroup: 'Sistema 100',
    mmSystemLabel: MM001_SYSTEM_LABELS['Sistema 100'],
    mpdThresholds: [
      'NACE SP0169 / API RP 651: Potencial estructura-suelo entre -850 mV y -1,200 mV vs Cu/CuSO₄',
      'NFPA 780: Resistencia de puesta a tierra < 5 Ohmios en 8 puntos cardinales del anillo',
    ],
    siahoMmRule:
      'Guantes dieléctricos Clase 00 en rectificadores; herramientas antichispa y LEL = 0% en entorno del dique.',
  },
  'RUT-SCI01': {
    mmProgramCodes: ['SCI-01'],
    mmSopSection: 'SOP 3.6',
    mmSopId: 'sop-3-6',
    mmFrequencyCode: 'S / M / T / A',
    mmFrequencyLabel: 'Semanal (Motobomba) / Mensual (Válvulas) / Trimestral (Cámaras) / Anual (AFFF)',
    mmSystemGroup: 'Sistema 300',
    mmSystemLabel: MM001_SYSTEM_LABELS['Sistema 300'],
    mpdThresholds: [
      'Arranque semanal motobomba diésel ≥ 30 min sin carga (baterías, refrigerante, presión aceite)',
      'NFPA 11 / 25: Refractometría AFFF 3%, discos frangibles intactos y prueba Pitot anual',
    ],
    siahoMmRule:
      'MM-MANT-API-001 Sec. 5: Prohibido bloquear simultáneamente bomba eléctrica y diésel SCI; notificación previa a Control.',
  },
  'RUT-INS01': {
    mmProgramCodes: ['INS-01'],
    mmSopSection: 'SOP 3.5',
    mmSopId: 'sop-3-5',
    mmFrequencyCode: 'M / SM / A',
    mmFrequencyLabel: 'Mensual (Contraste Radar ATG) / Semestral (Proof Test LAHH) / Anual (SIL)',
    mmSystemGroup: 'Sistema 300',
    mmSystemLabel: MM001_SYSTEM_LABELS['Sistema 300'],
    mpdThresholds: [
      'Diferencia máxima Radar ATG vs Aforo Manual ≤ ±3 mm (tras 30 min reposo estático API RP 2003)',
      'API RP 2350 / IEC 61511: Proof Test independiente LAHH verificando disparo SCADA y cierre MOV',
    ],
    siahoMmRule:
      'API RP 2003 estricto: Esperar ≥ 30 min post-bombeo antes de abrir boca de aforo; prohibido con tormenta o LEL > 0%.',
  },
  'RUT-STAA': {
    mmProgramCodes: ['MEC-04', 'INS-02'],
    mmSopSection: 'SOP 3.3 / SOP 3.5',
    mmSopId: 'sop-3-3',
    mmFrequencyCode: 'M / T / A',
    mmFrequencyLabel: 'Mensual (Analizadores STAA) / Trimestral (Placas CPI) / Anual (PLC & PID)',
    mmSystemGroup: 'Sistema 200',
    mmSystemLabel: MM001_SYSTEM_LABELS['Sistema 200'],
    mpdThresholds: [
      'Efluente STAA tratado: Oil-in-Water < 15 ppm, pH 6.0–9.0 y boquillas DAF/skimmers sin taponamiento',
      'Calibración HART con comunicador patrón y respaldo semestral/anual de lógica PLC/SCADA',
    ],
    siahoMmRule:
      'MM-MANT-API-001 Sec. 5: H₂S < 1 ppm obligatorio en fosas API/CPI; guantes nitrilo largo y careta química.',
  },
  'RUT-HID01': {
    mmProgramCodes: ['HID-01', 'MPD-01'],
    mmSopSection: 'SOP 3.6 / SOP 3.4',
    mmSopId: 'sop-3-6',
    mmFrequencyCode: 'S / M / T / SM',
    mmFrequencyLabel: 'Semanal (Purgas) / Mensual (Filtros) / Trimestral (Ultrasonido) / Semestral (Aceite HPU)',
    mmSystemGroup: 'Sistema 200',
    mmSystemLabel: MM001_SYSTEM_LABELS['Sistema 200'],
    mpdThresholds: [
      'Aire de instrumentos: 6.0–7.0 bar · punto de rocío ≤ -40 °C · filtros ΔP normal',
      'HPU aceite ISO VG 46: limpieza ISO 4406 (18/16/13) · ΔP filtro < 2.5 bar · Ultrasonido fugas ≤ +6 dB',
    ],
    siahoMmRule:
      'Despresurización verificada a 0 bar antes de cambiar cartuchos o desecante; contención secundaria bajo HPU.',
  },
};

export function inferMmSystemFromPhaseOrText(
  phaseId?: string,
  text?: string
): MmSystemCode {
  const hay = (text ?? '').toLowerCase();
  if (
    hay.includes('sci') ||
    hay.includes('espuma') ||
    hay.includes('incendio') ||
    hay.includes('lahh') ||
    hay.includes('atg') ||
    hay.includes('radar') ||
    hay.includes('mov') ||
    hay.includes('plc') ||
    hay.includes('scada')
  ) {
    return 'Sistema 300';
  }
  if (
    hay.includes('staa') ||
    hay.includes('bomba') ||
    hay.includes('agitador') ||
    hay.includes('hpu') ||
    hay.includes('aire') ||
    hay.includes('vibrac') ||
    hay.includes('termograf') ||
    hay.includes('ccm') ||
    hay.includes('separador')
  ) {
    return 'Sistema 200';
  }
  if (phaseId === 'FASE_IV') return 'Sistema 100';
  return 'Sistema 100';
}

export function inferMmProgramCodesFromContext(
  modality?: string,
  phaseId?: string,
  text?: string
): MmProgramCode[] {
  const hay = (text ?? '').toLowerCase();
  const list: MmProgramCode[] = [];
  if (hay.includes('sci') || hay.includes('espuma') || hay.includes('incendio')) list.push('SCI-01');
  if (hay.includes('radar') || hay.includes('atg') || hay.includes('lahh')) list.push('INS-01');
  if (hay.includes('pid') || hay.includes('plc') || hay.includes('scada') || hay.includes('oil-in-water')) {
    list.push('INS-02');
  }
  if (hay.includes('staa') || hay.includes('separador') || hay.includes('daf')) list.push('MEC-04');
  if (hay.includes('aire') || hay.includes('hpu') || hay.includes('hidr')) list.push('HID-01');
  if (hay.includes('catódic') || hay.includes('tierra') || hay.includes('cu/cuso')) list.push('ELE-01');
  if (hay.includes('termograf') || hay.includes('ccm') || hay.includes('motor')) list.push('ELE-02');
  if (hay.includes('vibrac') || hay.includes('ultrasonido') || hay.includes('predictiv')) {
    list.push('MPD-01');
  }
  if (hay.includes('mfl') || hay.includes('espesor') || hay.includes('ndt') || hay.includes('vacuum')) {
    list.push('MPD-02');
  }
  if (hay.includes('sello') || hay.includes('techo flotante') || hay.includes('drenaje')) {
    list.push('MEC-01');
  }
  if (list.length > 0) return Array.from(new Set(list)).slice(0, 3);
  if (modality === 'Predictivo') return ['MPD-01'];
  if (phaseId === 'RUTINAS') return ['MEC-01'];
  return ['MEC-05'];
}

export function resolveMm001Binding(
  archetypeCode: string,
  options?: {
    phaseId?: string;
    modality?: string;
    name?: string;
    mmSystemGroup?: MmSystemCode;
    mmProgramCodes?: MmProgramCode[];
    mmFrequencyCode?: string;
  }
): MmArchetypeBinding {
  const known = ARCHETYPE_MM001_BINDINGS[archetypeCode];
  if (known) return known;

  const sys =
    options?.mmSystemGroup ??
    inferMmSystemFromPhaseOrText(options?.phaseId, options?.name);
  const progs =
    options?.mmProgramCodes && options.mmProgramCodes.length > 0
      ? options.mmProgramCodes
      : inferMmProgramCodesFromContext(options?.modality, options?.phaseId, options?.name);

  const primaryProg = progs[0] ?? 'MEC-05';
  let sopSection = 'SOP 3.2';
  let sopId = 'sop-3-2';
  if (primaryProg === 'MEC-01' || primaryProg === 'MEC-02') {
    sopSection = 'SOP 3.1';
    sopId = 'sop-3-1';
  } else if (primaryProg === 'MEC-03' || primaryProg === 'MEC-04') {
    sopSection = 'SOP 3.3';
    sopId = 'sop-3-3';
  } else if (primaryProg === 'ELE-01' || primaryProg === 'ELE-02' || primaryProg === 'MPD-01') {
    sopSection = 'SOP 3.4';
    sopId = 'sop-3-4';
  } else if (primaryProg === 'INS-01' || primaryProg === 'INS-02') {
    sopSection = 'SOP 3.5';
    sopId = 'sop-3-5';
  } else if (primaryProg === 'HID-01' || primaryProg === 'SCI-01') {
    sopSection = 'SOP 3.6';
    sopId = 'sop-3-6';
  }

  const freqCode = options?.mmFrequencyCode ?? (options?.phaseId === 'RUTINAS' ? 'M / T' : 'PM');

  return {
    mmProgramCodes: progs,
    mmSopSection: sopSection,
    mmSopId: sopId,
    mmFrequencyCode: freqCode,
    mmFrequencyLabel:
      options?.phaseId === 'RUTINAS'
        ? `Rutina Programada (${freqCode}) · MM-MANT-API-001`
        : 'Actividad Complementaria Integrada a Parada Mayor',
    mmSystemGroup: sys,
    mmSystemLabel: MM001_SYSTEM_LABELS[sys],
    mpdThresholds: [
      'Ejecución bajo criterios de aceptación API 653 / MM-MANT-API-001 y Metrología 7.1.5',
    ],
    siahoMmRule:
      'MM-MANT-API-001 Sec. 5: LEL = 0%, H₂S < 1 ppm, O₂ 19.5–23.5%, LOTO y control estático API RP 2003.',
  };
}
