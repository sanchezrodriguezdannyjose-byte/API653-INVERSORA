import { INSTITUTIONAL_META, TANK_INFO, TankId, withBaseUrl } from './activitiesData';
import type { DigitalSignatureRecord } from './cierreT2307Data';

export type CalibrationIncrementOption = '1m' | '0.5m' | '0.1m' | '0.05m' | '0.01m';
export type CalibrationVolumeUnit = 'Litros' | 'Metros Cúbicos' | 'Barriles' | 'Galones US';
export type CalibrationRoofType =
  | 'Cónico'
  | 'Domo'
  | 'Plano'
  | 'Otros'
  | 'Flotante interno'
  | 'Flotante externo';

export interface CalibrationRingRow {
  ring: number;
  circ20M: number | null;
  circ80M: number | null;
  thicknessMm: number | null;
  heightM: number | null;
  weldCount: number | null;
  weldWidthCm: number | null;
  weldDepthCm: number | null;
}

export interface CalibrationAccessoryRow {
  id: string;
  qty: number;
  description: string;
  diameterCm: number | null;
  lengthCm: number | null;
  heightFromBottom: string;
  openClosed: string;
  thicknessOrNote: string;
  includeInDeduction: boolean;
}

export interface OpticalReadingPair {
  alphaDeg: string;
  alphaHalfDeg: string;
  radiusM: number | null;
  diameterM: number | null;
  perimeterM: number | null;
}

export interface OpticalRingReading {
  ring: number;
  at20: OpticalReadingPair;
  at80: OpticalReadingPair;
}

export interface OpticalStationData {
  stationNumber: number;
  tempLabel: string;
  readings: OpticalRingReading[];
}

export interface StationRingHeightRow {
  ring: number;
  stationHeightsM: (number | null)[];
  officialAvgM: number | null;
}

export interface CalibrationSignatureSlot {
  id: string;
  label: string;
  name: string;
  role: string;
  organization: string;
  signature?: DigitalSignatureRecord;
}

export interface CalibrationSourcePhoto {
  id: string;
  title: string;
  pageLabel: string;
  src: string;
}

export interface TankCalibrationRecord {
  tankId: TankId;
  docCode: string;
  sourceFormCode: string;
  sourceEdition: string;
  sourceRevision: string;
  sourceIssueDate: string;
  revision: string;
  calibrationDate: string; // YYYY-MM-DD
  // Página 1 - Carátula
  clientName: string;
  clientAddress: string;
  contactName: string;
  contactPhone: string;
  contactFax: string;
  terminalName: string;
  tankLocation: string;
  calibratedBy: string;
  calibratorRif: string;
  calibratorAddress: string;
  calibratorPhones: string;
  archiveNo: string;
  issuingOffice: string;
  tableIncrementLabel: string;
  tableVolumeUnit: CalibrationVolumeUnit;
  tableLanguage: string;
  plasticsCount: string;
  copiesCount: string;
  // Página 2 - Información del tanque
  yearBuilt: string;
  measuredExtDiameterM: number | null;
  nominalExtDiameterM: number | null;
  measuredIntDiameterM: number | null;
  measuredHeightM: number | null;
  nominalHeightM: number | null;
  safeFillHeightM: number | null;
  safeFillNoteM: string;
  isInsulated: boolean;
  operationalTempLabel: string;
  storedProducts: string;
  productInCalibration: string;
  airTempCalibrationC: number | null;
  liquidHeightCm: number | null;
  liquidTempC: string;
  roofType: CalibrationRoofType;
  floatingRoofWeightKg: number | null;
  roofDeckHeightAM: number | null;
  // Página 3 - Medidas y anillos
  rings: CalibrationRingRow[];
  totalHeightAM: number | null;
  gaugePointHeightBM: number | null;
  referenceHeightGHM: number | null;
  gaugeHorizDistCM: number | null;
  ventDistanceDM: string;
  tapeCertificateNo: string;
  tapeTension: string;
  tapeLengthM: string;
  tankTilted: boolean;
  shellConstruction: string;
  // Página 4 - Accesorios
  internalAccessories: CalibrationAccessoryRow[];
  externalAccessories: CalibrationAccessoryRow[];
  // Página 5 - Lecturas ópticas
  opticalStations: OpticalStationData[];
  // Página 6 - Alturas por estación
  stationHeights: StationRingHeightRow[];
  // Parámetros de cálculo de tabla de aforo
  thermalRefTempC: number;
  productDensityKgL: number;
  deductFloatingRoof: boolean;
  deductAccessories: boolean;
  steelExpansionCoeffPerC: number;
  // Firmas y observaciones
  observations: string;
  signatures: CalibrationSignatureSlot[];
  sourcePhotos: CalibrationSourcePhoto[];
}

export type TankCalibrationStore = Record<TankId, TankCalibrationRecord>;

const STORAGE_KEY = 'sgm_api653_calibracion_tanques_v1';

export const T2307_SOURCE_PHOTOS: CalibrationSourcePhoto[] = [
  {
    id: 'p1',
    title: 'Carátula — Datos del Cliente y Tabla',
    pageLabel: 'Pág. 1 de 7',
    src: withBaseUrl('assets/aistudio/IMG_20261221_161124_305_59dc1c7b.jpg'),
  },
  {
    id: 'p2',
    title: '1. Información del Tanque',
    pageLabel: 'Pág. 2 de 7',
    src: withBaseUrl('assets/aistudio/IMG_20261221_161201_227_860b6678.jpg'),
  },
  {
    id: 'p3',
    title: '2. Medidas del Tanque (Anillos y Alturas)',
    pageLabel: 'Pág. 3 de 7',
    src: withBaseUrl('assets/aistudio/IMG_20261221_161139_371_5cd92886.jpg'),
  },
  {
    id: 'p4',
    title: '3. Accesorios Internos y Externos (cm)',
    pageLabel: 'Pág. 4 de 7',
    src: withBaseUrl('assets/aistudio/IMG_20261221_161131_495_8b2ab47b.jpg'),
  },
  {
    id: 'p5-e1',
    title: '4. Lecturas Ópticas — Estación 1',
    pageLabel: 'Pág. 5 de 7 (Est. 1)',
    src: withBaseUrl('assets/aistudio/IMG_20261221_161210_740_6c845c49.jpg'),
  },
  {
    id: 'p5-e2',
    title: '4. Lecturas Ópticas — Estación 2',
    pageLabel: 'Pág. 5 de 7 (Est. 2)',
    src: withBaseUrl('assets/aistudio/IMG_20261221_161153_027_2099285c.jpg'),
  },
  {
    id: 'p5-e3',
    title: '4. Lecturas Ópticas — Estación 3',
    pageLabel: 'Pág. 5 de 7 (Est. 3)',
    src: withBaseUrl('assets/aistudio/IMG_20261221_161225_228_3dcea305.jpg'),
  },
  {
    id: 'p5-e4',
    title: '4. Lecturas Ópticas — Estación 4',
    pageLabel: 'Pág. 5 de 7 (Est. 4)',
    src: withBaseUrl('assets/aistudio/IMG_20261221_161248_320_fd570489.jpg'),
  },
  {
    id: 'p6',
    title: '4. Alturas por Estación y Promedio Total',
    pageLabel: 'Pág. 6 de 7',
    src: withBaseUrl('assets/aistudio/IMG_20261221_161239_492_62f0a5b1.jpg'),
  },
];

export const API_MIN_STATIONS_INTERNAL = [
  { circumference: '≤ 50 m', stations: 8 },
  { circumference: '> 50 ≤ 100 m', stations: 12 },
  { circumference: '> 100 ≤ 150 m', stations: 16 },
  { circumference: '> 150 ≤ 200 m', stations: 20 },
  { circumference: '> 200 ≤ 250 m', stations: 24 },
  { circumference: '> 250 ≤ 300 m', stations: 32 },
  { circumference: '> 300 m', stations: 36 },
];

export const API_MIN_STATIONS_EXTERNAL = [
  { circumference: '≤ 50 m', stations: 5 },
  { circumference: '> 50 ≤ 100 m', stations: 6 },
  { circumference: '> 100 ≤ 150 m', stations: 8 },
  { circumference: '> 150 ≤ 200 m', stations: 10 },
  { circumference: '> 200 ≤ 250 m', stations: 12 },
  { circumference: '> 250 ≤ 300 m', stations: 15 },
  { circumference: '> 300 m', stations: 18 },
];

function mkPair(
  alphaDeg: string,
  alphaHalfDeg: string,
  radiusM: number,
  diameterM: number,
  perimeterM: number
): OpticalReadingPair {
  return { alphaDeg, alphaHalfDeg, radiusM, diameterM, perimeterM };
}

export function createT2307CalibrationRecord(): TankCalibrationRecord {
  return {
    tankId: 'T-23-07',
    docCode: 'FOR-CAL-T2307-001',
    sourceFormCode: 'FO-CT-03(S)',
    sourceEdition: '02',
    sourceRevision: '2',
    sourceIssueDate: '13/10/2026',
    revision: '02',
    calibrationDate: '2026-11-17',
    clientName: 'Inversora La Experta',
    clientAddress: 'Urb. Los Dos Caminos, Caracas, Edif. Quadra Centro Empresarial, Piso 4, Local 4-2',
    contactName: 'Samuel Gill',
    contactPhone: '0424 90887 93',
    contactFax: '',
    terminalName: 'Planta de Distribución Guatire',
    tankLocation: 'Planta de Distribución Guatire',
    calibratedBy: 'OMICT SERVICES C.A.',
    calibratorRif: 'J-40617723-7',
    calibratorAddress:
      'Av. Sur 15, Calle Guillermo José Schael, Esquina de Peligro a Alcabala, Edif. Centro Profesional Torre Alcabala, Piso 6, Ofic. 64, Urb. La Candelaria, Caracas 1010',
    calibratorPhones: '212-5781772 / 7142701 / 7142702',
    archiveNo: '',
    issuingOffice: 'Caracas',
    tableIncrementLabel: 'metros',
    tableVolumeUnit: 'Litros',
    tableLanguage: 'Español',
    plasticsCount: '',
    copiesCount: '1',
    yearBuilt: '1985',
    measuredExtDiameterM: 27.393,
    nominalExtDiameterM: 27.407,
    measuredIntDiameterM: null,
    measuredHeightM: 14.614,
    nominalHeightM: 14.836,
    safeFillHeightM: 13.0,
    safeFillNoteM: 'H Segura = 12,86 m',
    isInsulated: false,
    operationalTempLabel: '60° F / 15° C',
    storedProducts:
      'Diesel / Gasolina (API 36 / 54,9 · Top 80°F / 81,2°F) · Gasolina Súper Premium (API 52,3 · Temp. 81,5°F)',
    productInCalibration: 'Vacío',
    airTempCalibrationC: 35,
    liquidHeightCm: 9,
    liquidTempC: '',
    roofType: 'Flotante interno',
    floatingRoofWeightKg: 38000,
    roofDeckHeightAM: 1.14,
    rings: [
      { ring: 1, circ20M: 86.1436, circ80M: 86.15, thicknessMm: 16.7625, heightM: 2.445, weldCount: 10, weldWidthCm: 1.5, weldDepthCm: null },
      { ring: 2, circ20M: 86.1236, circ80M: 86.1216, thicknessMm: 13.9533, heightM: 2.437, weldCount: 10, weldWidthCm: 1.5, weldDepthCm: null },
      { ring: 3, circ20M: 86.0917, circ80M: 86.0723, thicknessMm: 13.98, heightM: 2.442, weldCount: 10, weldWidthCm: 1.5, weldDepthCm: null },
      { ring: 4, circ20M: 86.0506, circ80M: 86.0269, thicknessMm: 9.1633, heightM: 2.431, weldCount: 10, weldWidthCm: 1.5, weldDepthCm: null },
      { ring: 5, circ20M: 86.0108, circ80M: 85.9805, thicknessMm: 8.35, heightM: 2.432, weldCount: 10, weldWidthCm: 1.5, weldDepthCm: null },
      { ring: 6, circ20M: 85.9527, circ80M: 85.9527, thicknessMm: 8.075, heightM: 2.427, weldCount: 10, weldWidthCm: 1.5, weldDepthCm: null },
    ],
    totalHeightAM: 14.614,
    gaugePointHeightBM: 2.714,
    referenceHeightGHM: 17.328,
    gaugeHorizDistCM: 0.94,
    ventDistanceDM: '',
    tapeCertificateNo: '',
    tapeTension: '',
    tapeLengthM: '',
    tankTilted: false,
    shellConstruction: '1. Soldadura lisa',
    internalAccessories: [
      { id: 'int-1', qty: 1, description: 'Sumidero', diameterCm: 149, lengthCm: 92, heightFromBottom: '0', openClosed: 'Abierto', thicknessOrNote: '', includeInDeduction: true },
      { id: 'int-2', qty: 1, description: 'Tubería Sumidero', diameterCm: 15.24, lengthCm: 362, heightFromBottom: '20', openClosed: 'Cerrado', thicknessOrNote: 'Espesor 0,8 cm', includeInDeduction: true },
      { id: 'int-3', qty: 1, description: 'Tubería Drenaje lluvia', diameterCm: 10.16, lengthCm: 2947.1, heightFromBottom: '17', openClosed: 'Cerrado', thicknessOrNote: '', includeInDeduction: true },
      { id: 'int-4', qty: 31, description: 'Soporte techo', diameterCm: 5.08, lengthCm: 200, heightFromBottom: '0-Techo', openClosed: 'Cerrado', thicknessOrNote: '', includeInDeduction: true },
      { id: 'int-5', qty: 1, description: 'Tubo de Aforo', diameterCm: 20, lengthCm: 1718.3, heightFromBottom: '14,5', openClosed: 'Abierto', thicknessOrNote: 'Espesor 0,8 cm', includeInDeduction: true },
    ],
    externalAccessories: [
      { id: 'ext-1', qty: 1, description: 'Manhole', diameterCm: 78, lengthCm: 25, heightFromBottom: '23', openClosed: 'Cerrado', thicknessOrNote: '', includeInDeduction: false },
      { id: 'ext-2', qty: 1, description: 'Manhole', diameterCm: 62, lengthCm: 24, heightFromBottom: '46', openClosed: 'Cerrado', thicknessOrNote: '', includeInDeduction: false },
      { id: 'ext-3', qty: 1, description: 'Línea de Entrada', diameterCm: 33, lengthCm: 45, heightFromBottom: '29', openClosed: 'Abierto', thicknessOrNote: '', includeInDeduction: false },
      { id: 'ext-4', qty: 1, description: 'Línea de Salida', diameterCm: 47, lengthCm: 56, heightFromBottom: '37', openClosed: 'Abierto', thicknessOrNote: '', includeInDeduction: false },
      { id: 'ext-5', qty: 1, description: 'Drenaje Sumidero', diameterCm: 15.24, lengthCm: 156, heightFromBottom: '20', openClosed: 'Abierto', thicknessOrNote: '', includeInDeduction: false },
    ],
    opticalStations: [
      {
        stationNumber: 1,
        tempLabel: '35 °C',
        readings: [
          { ring: 1, at20: mkPair('29 26 08', '14 43 04', 13.7054, 27.4108, 86.1136), at80: mkPair('29 26 08', '14 43 04', 13.7054, 27.4108, 86.1136) },
          { ring: 2, at20: mkPair('29 25 49', '14 42 54', 13.7012, 27.4024, 86.0872), at80: mkPair('29 25 43', '14 42 52', 13.7005, 27.4010, 86.0828) },
          { ring: 3, at20: mkPair('29 25 12', '14 42 36', 13.6981, 27.3962, 86.0677), at80: mkPair('29 24 20', '14 42 10', 13.6937, 27.3874, 86.0400) },
          { ring: 4, at20: mkPair('29 24 07', '14 42 04', 13.6893, 27.3786, 86.0124), at80: mkPair('29 23 07', '14 41 34', 13.6849, 27.3698, 85.9848) },
          { ring: 5, at20: mkPair('29 23 22', '14 41 41', 13.6889, 27.3778, 86.0098), at80: mkPair('29 24 16', '14 42 08', 13.6940, 27.3880, 86.0419) },
          { ring: 6, at20: mkPair('29 24 18', '14 42 09', 13.6957, 27.3914, 86.0526), at80: mkPair('29 24 18', '14 42 09', 13.6957, 27.3914, 86.0526) },
        ],
      },
      {
        stationNumber: 2,
        tempLabel: '35,23 °C / 35,07 °C',
        readings: [
          { ring: 1, at20: mkPair('29 49 40', '14 54 50', 13.7122, 27.4244, 86.1563), at80: mkPair('29 49 42', '14 54 51', 13.7135, 27.4270, 86.1645) },
          { ring: 2, at20: mkPair('29 49 06', '14 54 33', 13.7094, 27.4188, 86.1387), at80: mkPair('29 48 45', '14 54 22', 13.7075, 27.4150, 86.1268) },
          { ring: 3, at20: mkPair('29 47 19', '14 53 40', 13.6972, 27.3944, 86.0620), at80: mkPair('29 45 57', '14 52 58', 13.6865, 27.3730, 85.9948) },
          { ring: 4, at20: mkPair('29 45 32', '14 52 46', 13.6841, 27.3682, 85.9797), at80: mkPair('29 46 22', '14 53 11', 13.6880, 27.3760, 86.0042) },
          { ring: 5, at20: mkPair('29 45 55', '14 52 57', 13.6879, 27.3758, 86.0036), at80: mkPair('29 45 58', '14 52 59', 13.6837, 27.3674, 85.9772) },
          { ring: 6, at20: mkPair('29 45 45', '14 52 52', 13.6796, 27.3592, 85.9515), at80: mkPair('29 45 45', '14 52 52', 13.6796, 27.3592, 85.9515) },
        ],
      },
      {
        stationNumber: 3,
        tempLabel: '33,01 °C',
        readings: [
          { ring: 1, at20: mkPair('33 25 24', '16 42 42', 13.7102, 27.4204, 86.1437), at80: mkPair('33 25 24', '16 42 42', 13.7102, 27.4204, 86.1437) },
          { ring: 2, at20: mkPair('33 24 15', '16 42 08', 13.7037, 27.4074, 86.1028), at80: mkPair('33 24 46', '16 42 23', 13.7108, 27.4216, 86.1475) },
          { ring: 3, at20: mkPair('33 24 34', '16 42 17', 13.7083, 27.4166, 86.1318), at80: mkPair('33 24 46', '16 42 23', 13.7124, 27.4248, 86.1576) },
          { ring: 4, at20: mkPair('33 24 24', '16 42 12', 13.7136, 27.4272, 86.1651), at80: mkPair('33 24 08', '16 42 04', 13.7130, 27.4260, 86.1613) },
          { ring: 5, at20: mkPair('33 22 54', '16 41 27', 13.7086, 27.4172, 86.1337), at80: mkPair('33 21 08', '16 40 34', 13.6977, 27.3954, 86.0652) },
          { ring: 6, at20: mkPair('33 19 16', '16 39 38', 13.6848, 27.3696, 85.9841), at80: mkPair('33 19 16', '16 39 38', 13.6848, 27.3696, 85.9841) },
        ],
      },
      {
        stationNumber: 4,
        tempLabel: '35 °C (ref.)',
        readings: [
          { ring: 1, at20: mkPair('31 20 55', '15 40 28', 13.7129, 27.4258, 86.1607), at80: mkPair('31 21 20', '15 40 40', 13.7155, 27.4310, 86.1770) },
          { ring: 2, at20: mkPair('31 21 14', '15 40 37', 13.7137, 27.4274, 86.1657), at80: mkPair('31 20 48', '15 40 24', 13.7079, 27.4158, 86.1292) },
          { ring: 3, at20: mkPair('31 20 13', '15 40 07', 13.7041, 27.4082, 86.1054), at80: mkPair('31 19 53', '15 39 57', 13.7017, 27.4034, 86.0903) },
          { ring: 4, at20: mkPair('31 18 48', '15 39 24', 13.6945, 27.3890, 86.0451), at80: mkPair('31 17 18', '15 38 39', 13.6805, 27.3610, 85.9571) },
          { ring: 5, at20: mkPair('31 15 58', '15 37 59', 13.6708, 27.3416, 85.8962), at80: mkPair('31 14 23', '15 37 12', 13.6615, 27.3230, 85.8377) },
          { ring: 6, at20: mkPair('31 13 59', '15 36 59', 13.6591, 27.3182, 85.8226), at80: mkPair('31 13 59', '15 36 59', 13.6591, 27.3182, 85.8226) },
        ],
      },
    ],
    stationHeights: [
      { ring: 1, stationHeightsM: [2.4469, 2.4431, 2.4443, 2.4437], officialAvgM: 2.445 },
      { ring: 2, stationHeightsM: [2.4365, 2.4366, 2.4408, 2.4347], officialAvgM: 2.437 },
      { ring: 3, stationHeightsM: [2.4372, 2.442, 2.4423, 2.4456], officialAvgM: 2.442 },
      { ring: 4, stationHeightsM: [2.4302, 2.4318, 2.4301, 2.4313], officialAvgM: 2.431 },
      { ring: 5, stationHeightsM: [2.4309, 2.4354, 2.427, 2.4337], officialAvgM: 2.432 },
      { ring: 6, stationHeightsM: [2.4268, 2.4261, 2.4267, 2.4291], officialAvgM: 2.427 },
    ],
    thermalRefTempC: 15.56, // 60°F
    productDensityKgL: 0.84, // Diesel ref. API 36
    deductFloatingRoof: true,
    deductAccessories: true,
    steelExpansionCoeffPerC: 0.0000112,
    observations:
      'Datos levantados en campo mediante triangulación óptica (4 estaciones × 6 anillos × 20%/80%) conforme al formato FO-CT-03(S) Ed. 02 Rev. 2 de OMICT SERVICES C.A. bajo normas ISO 7507-1 / ISO 7507-2 / ISO 7507-3 / API 2A-2B / API 2C. Altura total verificada por suma de anillos: 14,614 m; altura de referencia GH: 17,328 m (A + B = 14,614 + 2,714 m). Pendiente anexar certificado vigente de cinta patrón.',
    signatures: [
      {
        id: 'cal-omict',
        label: 'Calibrado por',
        name: 'OMICT SERVICES C.A.',
        role: 'Especialista en Calibración (RIF J-40617723-7)',
        organization: 'OMICT Services',
      },
      {
        id: 'cal-contratista',
        label: 'Revisado por (Contratista)',
        name: INSTITUTIONAL_META.residente,
        role: 'Ingeniero Residente / Coordinador',
        organization: INSTITUTIONAL_META.empresa,
      },
      {
        id: 'cal-cliente',
        label: 'Contacto Cliente',
        name: 'Samuel Gill',
        role: 'Representante Cliente',
        organization: 'Inversora La Experta',
      },
      {
        id: 'cal-pdvsa',
        label: 'Conformidad PDVSA',
        name: 'Ing. Gustavo Fajardo',
        role: 'Supervisor de Mantenimiento',
        organization: 'PDVSA · Planta Guatire',
      },
    ],
    sourcePhotos: T2307_SOURCE_PHOTOS,
  };
}

export function createDefaultCalibrationForTank(tankId: TankId): TankCalibrationRecord {
  if (tankId === 'T-23-07') return createT2307CalibrationRecord();
  const meta = TANK_INFO[tankId];
  const extD = meta.diameterM;
  const circ = Number((Math.PI * extD).toFixed(4));
  const ringCount = 6;
  const ringH = Number((meta.heightM / ringCount).toFixed(3));
  const todayIso = new Date().toISOString().slice(0, 10);

  return {
    tankId,
    docCode: `FOR-CAL-${tankId.replace(/-/g, '')}-001`,
    sourceFormCode: 'FO-CT-03(S)',
    sourceEdition: '02',
    sourceRevision: '2',
    sourceIssueDate: '13/10/2026',
    revision: '00',
    calibrationDate: todayIso,
    clientName: 'Inversora La Experta',
    clientAddress: 'Urb. Los Dos Caminos, Caracas, Edif. Quadra Centro Empresarial, Piso 4, Local 4-2',
    contactName: 'Samuel Gill',
    contactPhone: '0424 90887 93',
    contactFax: '',
    terminalName: 'Planta de Distribución Guatire',
    tankLocation: 'Planta de Distribución Guatire',
    calibratedBy: 'OMICT SERVICES C.A.',
    calibratorRif: 'J-40617723-7',
    calibratorAddress:
      'Av. Sur 15, Calle Guillermo José Schael, Esquina de Peligro a Alcabala, Torre Alcabala, Piso 6, Ofic. 64, Caracas',
    calibratorPhones: '212-5781772 / 7142701 / 7142702',
    archiveNo: '',
    issuingOffice: 'Caracas',
    tableIncrementLabel: 'metros',
    tableVolumeUnit: 'Litros',
    tableLanguage: 'Español',
    plasticsCount: '',
    copiesCount: '1',
    yearBuilt: '',
    measuredExtDiameterM: extD,
    nominalExtDiameterM: extD,
    measuredIntDiameterM: null,
    measuredHeightM: meta.heightM,
    nominalHeightM: meta.heightM,
    safeFillHeightM: Number((meta.heightM * 0.88).toFixed(2)),
    safeFillNoteM: '',
    isInsulated: false,
    operationalTempLabel: '60° F / 15° C',
    storedProducts: meta.fuelType,
    productInCalibration: 'Vacío',
    airTempCalibrationC: null,
    liquidHeightCm: null,
    liquidTempC: '',
    roofType: meta.roofType.toLowerCase().includes('flotante')
      ? 'Flotante interno'
      : 'Cónico',
    floatingRoofWeightKg: null,
    roofDeckHeightAM: null,
    rings: Array.from({ length: ringCount }, (_, i) => ({
      ring: i + 1,
      circ20M: circ,
      circ80M: circ,
      thicknessMm: null,
      heightM: ringH,
      weldCount: null,
      weldWidthCm: null,
      weldDepthCm: null,
    })),
    totalHeightAM: meta.heightM,
    gaugePointHeightBM: null,
    referenceHeightGHM: null,
    gaugeHorizDistCM: null,
    ventDistanceDM: '',
    tapeCertificateNo: '',
    tapeTension: '',
    tapeLengthM: '',
    tankTilted: false,
    shellConstruction: '1. Soldadura lisa',
    internalAccessories: [],
    externalAccessories: [],
    opticalStations: [1, 2, 3, 4].map((st) => ({
      stationNumber: st,
      tempLabel: '',
      readings: Array.from({ length: ringCount }, (_, i) => ({
        ring: i + 1,
        at20: { alphaDeg: '', alphaHalfDeg: '', radiusM: null, diameterM: null, perimeterM: null },
        at80: { alphaDeg: '', alphaHalfDeg: '', radiusM: null, diameterM: null, perimeterM: null },
      })),
    })),
    stationHeights: Array.from({ length: ringCount }, (_, i) => ({
      ring: i + 1,
      stationHeightsM: [null, null, null, null],
      officialAvgM: ringH,
    })),
    thermalRefTempC: 15.56,
    productDensityKgL: meta.fuelType.toLowerCase().includes('diesel') ? 0.84 : 0.74,
    deductFloatingRoof: false,
    deductAccessories: false,
    steelExpansionCoeffPerC: 0.0000112,
    observations:
      `Registro base preparado para el levantamiento metrológico del tanque ${tankId} (${meta.fuelType}, Ø ${extD} m × H ${meta.heightM} m) conforme a FO-CT-03(S) / ISO 7507.`,
    signatures: [
      {
        id: 'cal-omict',
        label: 'Calibrado por',
        name: 'OMICT SERVICES C.A.',
        role: 'Especialista en Calibración',
        organization: 'OMICT Services',
      },
      {
        id: 'cal-contratista',
        label: 'Revisado por (Contratista)',
        name: INSTITUTIONAL_META.residente,
        role: 'Ingeniero Residente',
        organization: INSTITUTIONAL_META.empresa,
      },
      {
        id: 'cal-cliente',
        label: 'Contacto Cliente',
        name: 'Samuel Gill',
        role: 'Representante Cliente',
        organization: 'Inversora La Experta',
      },
      {
        id: 'cal-pdvsa',
        label: 'Conformidad PDVSA',
        name: 'Ing. Gustavo Fajardo',
        role: 'Supervisor de Mantenimiento',
        organization: 'PDVSA · Planta Guatire',
      },
    ],
    sourcePhotos: [],
  };
}

export function loadCalibrationStore(): TankCalibrationStore {
  const base = {} as TankCalibrationStore;
  for (const id of INSTITUTIONAL_META.tanques) {
    base[id] = createDefaultCalibrationForTank(id);
  }
  if (typeof window === 'undefined') return base;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return base;
    const parsed = JSON.parse(raw) as Partial<TankCalibrationStore>;
    for (const id of INSTITUTIONAL_META.tanques) {
      const saved = parsed[id];
      if (saved && typeof saved === 'object' && saved.tankId === id) {
        base[id] = {
          ...base[id],
          ...saved,
          sourcePhotos:
            id === 'T-23-07'
              ? T2307_SOURCE_PHOTOS
              : Array.isArray(saved.sourcePhotos)
              ? saved.sourcePhotos
              : [],
        };
      }
    }
    return base;
  } catch {
    return base;
  }
}

export function saveCalibrationStore(store: TankCalibrationStore): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(store));
  } catch {
    // Ignore storage quota errors
  }
}

// ============================================================
// Engineering Calculations (ISO 7507-1 / 7507-3 / API 2A-2C)
// ============================================================

export interface OpticalRingSummaryRow {
  ring: number;
  avgRadiusM: number | null;
  avgDiameterM: number | null;
  avgPerimeterM: number | null;
  minRadiusM: number | null;
  maxRadiusM: number | null;
  ovalityMm: number | null;
  sampleCount: number;
}

export function computeOpticalRingSummaries(record: TankCalibrationRecord): OpticalRingSummaryRow[] {
  const maxRing = Math.max(
    record.rings.length,
    ...record.opticalStations.map((st) => st.readings.length),
    0
  );

  const rows: OpticalRingSummaryRow[] = [];
  for (let r = 1; r <= maxRing; r++) {
    const radii: number[] = [];
    const diams: number[] = [];
    const perims: number[] = [];

    for (const st of record.opticalStations) {
      const rd = st.readings.find((x) => x.ring === r);
      if (!rd) continue;
      for (const pair of [rd.at20, rd.at80]) {
        if (typeof pair.radiusM === 'number' && Number.isFinite(pair.radiusM)) {
          radii.push(pair.radiusM);
        }
        if (typeof pair.diameterM === 'number' && Number.isFinite(pair.diameterM)) {
          diams.push(pair.diameterM);
        }
        if (typeof pair.perimeterM === 'number' && Number.isFinite(pair.perimeterM)) {
          perims.push(pair.perimeterM);
        }
      }
    }

    const avg = (arr: number[]) =>
      arr.length > 0 ? arr.reduce((a, b) => a + b, 0) / arr.length : null;
    const minR = radii.length > 0 ? Math.min(...radii) : null;
    const maxR = radii.length > 0 ? Math.max(...radii) : null;

    rows.push({
      ring: r,
      avgRadiusM: avg(radii),
      avgDiameterM: avg(diams),
      avgPerimeterM: avg(perims),
      minRadiusM: minR,
      maxRadiusM: maxR,
      ovalityMm: minR !== null && maxR !== null ? (maxR - minR) * 1000 : null,
      sampleCount: radii.length,
    });
  }
  return rows;
}

export function computeAccessoryVolumeLiters(acc: CalibrationAccessoryRow): number {
  if (!acc.diameterCm || !acc.lengthCm || acc.diameterCm <= 0 || acc.lengthCm <= 0) {
    return 0;
  }
  const qty = Math.max(0, acc.qty || 0);
  // Check if thickness is noted (e.g. "Espesor 0,8 cm") for hollow pipes
  const thickMatch = /espesor\s+([\d.,]+)/i.exec(acc.thicknessOrNote || '');
  const wallCm = thickMatch ? parseFloat(thickMatch[1].replace(',', '.')) || 0 : 0;
  const rExt = acc.diameterCm / 2;

  let areaCm2 = Math.PI * rExt * rExt;
  if (wallCm > 0 && wallCm < rExt) {
    const rInt = rExt - wallCm;
    // Steel shell wall displacement for open pipe, full outer volume for closed pipe
    areaCm2 =
      acc.openClosed.toLowerCase().startsWith('abierto')
        ? Math.PI * (rExt * rExt - rInt * rInt)
        : Math.PI * rExt * rExt;
  }
  // 1 L = 1000 cm³
  return (areaCm2 * acc.lengthCm * qty) / 1000;
}

export interface CapacityTableRow {
  heightM: number;
  ring: number;
  internalDiameterM: number;
  grossLiters: number;
  grossM3: number;
  grossBbl: number;
  deductionLiters: number;
  netLiters: number;
  netM3: number;
  netBbl: number;
}

const LITERS_PER_BBL = 158.987294928;

export function computeRingTotalHeight(record: TankCalibrationRecord): number {
  return record.rings.reduce((sum, r) => sum + (r.heightM ?? 0), 0);
}

export function computeStationHeightTotals(record: TankCalibrationRecord): {
  stationTotals: (number | null)[];
  avgPerRing: (number | null)[];
  grandAvgM: number | null;
} {
  const stCount = 4;
  const stationTotals: (number | null)[] = Array.from({ length: stCount }, (_, sIdx) => {
    let sum = 0;
    let hasAny = false;
    for (const row of record.stationHeights) {
      const val = row.stationHeightsM[sIdx];
      if (typeof val === 'number' && Number.isFinite(val)) {
        sum += val;
        hasAny = true;
      }
    }
    return hasAny ? sum : null;
  });

  const avgPerRing = record.stationHeights.map((row) => {
    const vals = row.stationHeightsM.filter(
      (v): v is number => typeof v === 'number' && Number.isFinite(v)
    );
    if (vals.length === 0) return row.officialAvgM ?? null;
    return vals.reduce((a, b) => a + b, 0) / vals.length;
  });

  const validAvgs = avgPerRing.filter((v): v is number => v !== null);
  const grandAvgM = validAvgs.length > 0 ? validAvgs.reduce((a, b) => a + b, 0) : null;

  return { stationTotals, avgPerRing, grandAvgM };
}

export function computeCapacityTable(
  record: TankCalibrationRecord,
  stepM: number = 0.5
): CapacityTableRow[] {
  const optSummaries = computeOpticalRingSummaries(record);
  const rings = record.rings.filter((r) => (r.heightM ?? 0) > 0);
  if (rings.length === 0) return [];

  // Precompute thermal correction factor (CTSh) per ISO 7507-1 / API 2.2A
  const tCal = record.airTempCalibrationC ?? record.thermalRefTempC;
  const ctsh =
    1 + 2 * record.steelExpansionCoeffPerC * (record.thermalRefTempC - tCal);

  // Floating roof displaced volume (when floating above deck height A)
  const roofDisplacementLiters =
    record.deductFloatingRoof &&
    record.floatingRoofWeightKg &&
    record.floatingRoofWeightKg > 0 &&
    record.productDensityKgL > 0
      ? record.floatingRoofWeightKg / record.productDensityKgL
      : 0;
  const roofFloatThresholdM = record.roofDeckHeightAM ?? 1.2;

  // Total internal accessory displacement distributed smoothly over height
  const totalAccLiters = record.deductAccessories
    ? record.internalAccessories
        .filter((a) => a.includeInDeduction)
        .reduce((sum, a) => sum + computeAccessoryVolumeLiters(a), 0)
    : 0;

  // Build ring geometry bands
  let cursor = 0;
  const bands = rings.map((r) => {
    const h = r.heightM ?? 0;
    const zStart = cursor;
    const zEnd = cursor + h;
    cursor = zEnd;

    // Prefer average tape circumference; fallback to optical average perimeter
    const tapeCircVals = [r.circ20M, r.circ80M].filter(
      (v): v is number => typeof v === 'number' && v > 0
    );
    const opt = optSummaries.find((s) => s.ring === r.ring);
    const extCirc =
      tapeCircVals.length > 0
        ? tapeCircVals.reduce((a, b) => a + b, 0) / tapeCircVals.length
        : opt?.avgPerimeterM ?? Math.PI * (record.measuredExtDiameterM ?? 27);

    const extDiam = extCirc / Math.PI;
    const wallM = (r.thicknessMm ?? 0) / 1000;
    const intDiam = Math.max(0.1, extDiam - 2 * wallM);
    const areaM2 = (Math.PI * intDiam * intDiam) / 4 * ctsh;

    return { ring: r.ring, zStart, zEnd, heightM: h, intDiam, areaM2 };
  });

  const totalH = cursor;
  const safeStep = Math.max(0.01, stepM);

  const integrateVolumeM3 = (hTarget: number): { volM3: number; activeBand: typeof bands[0] } => {
    let volM3 = 0;
    let activeBand = bands[0];
    for (const b of bands) {
      if (hTarget <= b.zStart) break;
      activeBand = b;
      const dh = Math.min(hTarget, b.zEnd) - b.zStart;
      if (dh > 0) volM3 += b.areaM2 * dh;
    }
    return { volM3, activeBand };
  };

  const rows: CapacityTableRow[] = [];
  const stepsCount = Math.floor(totalH / safeStep + 1e-6);

  for (let i = 0; i <= stepsCount; i++) {
    const h = Number((i * safeStep).toFixed(4));
    if (h > totalH + 1e-6) break;
    const { volM3, activeBand } = integrateVolumeM3(h);
    const grossLiters = volM3 * 1000;
    const accDed = totalH > 0 ? totalAccLiters * (h / totalH) : 0;
    const roofDed = h >= roofFloatThresholdM ? roofDisplacementLiters : 0;
    const deductionLiters = accDed + roofDed;
    const netLiters = Math.max(0, grossLiters - deductionLiters);

    rows.push({
      heightM: h,
      ring: activeBand.ring,
      internalDiameterM: activeBand.intDiam,
      grossLiters,
      grossM3: grossLiters / 1000,
      grossBbl: grossLiters / LITERS_PER_BBL,
      deductionLiters,
      netLiters,
      netM3: netLiters / 1000,
      netBbl: netLiters / LITERS_PER_BBL,
    });
  }

  // Always include exact top total height row
  const last = rows[rows.length - 1];
  if (!last || Math.abs(last.heightM - totalH) > 1e-4) {
    const { volM3, activeBand } = integrateVolumeM3(totalH);
    const grossLiters = volM3 * 1000;
    const deductionLiters = totalAccLiters + (totalH >= roofFloatThresholdM ? roofDisplacementLiters : 0);
    const netLiters = Math.max(0, grossLiters - deductionLiters);
    rows.push({
      heightM: Number(totalH.toFixed(3)),
      ring: activeBand.ring,
      internalDiameterM: activeBand.intDiam,
      grossLiters,
      grossM3: grossLiters / 1000,
      grossBbl: grossLiters / LITERS_PER_BBL,
      deductionLiters,
      netLiters,
      netM3: netLiters / 1000,
      netBbl: netLiters / LITERS_PER_BBL,
    });
  }

  return rows;
}
