import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  BarChart2,
  CheckCircle2,
  ExternalLink,
  Lightbulb,
  ShieldCheck,
  Sparkles,
  Target,
  TrendingUp,
  X,
} from 'lucide-react';
import {
  Bar,
  CartesianGrid,
  Cell,
  ComposedChart,
  Legend,
  Line,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  ActivityArchetype,
  CONSOLIDATED_HH_ROWS,
  INSTITUTIONAL_META,
  PHASE_GROUPS,
  TankId,
  WorkOrder,
} from '../data/activitiesData';
import {
  FieldStateMap,
  evaluateOrderExpiry48h,
  evaluateOrderHhDeviation,
  getOrderProgress,
  getOrderStatus,
} from '../types/fieldState';
import { buildSpecialtyHhComparison } from '../types/personnel';
import { DesignerCredit } from './DesignerCredit';

export type ParetoLens = 'hh_fases' | 'riesgo_desviacion' | 'especialidades';

interface ParetoAnalysisContentProps {
  workOrders: WorkOrder[];
  archetypes: ActivityArchetype[];
  fieldStateMap: FieldStateMap;
  programStartDate: string;
  isProgramStarted?: boolean;
  onPopupOpenChange?: (isOpen: boolean) => void;
  suppressPopupEscape?: boolean;
}

interface ParetoRawItem {
  id: string;
  label: string;
  shortLabel: string;
  value: number;
  unit: string;
  otCount: number;
  detailNote: string;
  rootCause: string;
  solutionTitle: string;
  solutionActions: string[];
  ownerRole: string;
  expectedImpact: string;
}

interface ParetoChartRow extends ParetoRawItem {
  rank: number;
  individualPct: number;
  cumulativeValue: number;
  cumulativePct: number;
  zone: 'A' | 'B' | 'C';
}

function buildParetoSeries(items: ParetoRawItem[]): ParetoChartRow[] {
  const nonZero = items
    .filter((item) => item.value > 0)
    .sort((a, b) => b.value - a.value || a.label.localeCompare(b.label));

  const total = nonZero.reduce((sum, i) => sum + i.value, 0);
  if (total <= 0) return [];

  let running = 0;
  return nonZero.map((item, idx) => {
    const prevCumPct = (running / total) * 100;
    running += item.value;
    const cumulativePct = Math.min(100, Number(((running / total) * 100).toFixed(1)));
    const individualPct = Number(((item.value / total) * 100).toFixed(1));
    // Standard ABC classification: first items crossing up to 80% belong to Zone A (Vital Few)
    const zone: 'A' | 'B' | 'C' =
      idx === 0 || prevCumPct < 80 ? 'A' : prevCumPct < 95 ? 'B' : 'C';

    return {
      ...item,
      rank: idx + 1,
      individualPct,
      cumulativeValue: Math.round(running * 10) / 10,
      cumulativePct,
      zone,
    };
  });
}

function ParetoTooltip({
  active,
  payload,
}: {
  active?: boolean;
  payload?: { payload?: ParetoChartRow }[];
}) {
  if (!active || !payload || payload.length === 0) return null;
  const row = payload[0]?.payload;
  if (!row) return null;

  const zoneLabel =
    row.zone === 'A'
      ? 'Zona A · Pocos Vitales (≤ 80%)'
      : row.zone === 'B'
        ? 'Zona B · Impacto Moderado (80–95%)'
        : 'Zona C · Muchos Triviales (> 95%)';

  return (
    <div className="max-w-xs rounded-lg border border-slate-200 bg-white p-3 text-xs shadow-xl">
      <div className="flex items-center justify-between gap-2">
        <span className="font-mono text-[10px] font-bold text-slate-500">#{row.rank}</span>
        <span
          className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
            row.zone === 'A'
              ? 'bg-sky-100 text-sky-900'
              : row.zone === 'B'
                ? 'bg-amber-100 text-amber-900'
                : 'bg-slate-100 text-slate-700'
          }`}
        >
          {zoneLabel}
        </span>
      </div>
      <div className="mt-1 font-bold text-slate-900">{row.label}</div>
      <div className="mt-0.5 text-[11px] text-slate-600">{row.detailNote}</div>
      <div className="mt-2 space-y-1 border-t border-slate-100 pt-2 tabular-nums">
        <div className="flex items-center justify-between gap-4">
          <span className="text-slate-600">Magnitud:</span>
          <span className="font-mono font-bold text-sky-800">
            {row.value.toLocaleString('es-VE')} {row.unit}
          </span>
        </div>
        <div className="flex items-center justify-between gap-4">
          <span className="text-slate-600">Participación:</span>
          <span className="font-mono font-semibold text-slate-900">{row.individualPct}%</span>
        </div>
        <div className="flex items-center justify-between gap-4">
          <span className="text-slate-600">% Acumulado:</span>
          <span className="font-mono font-bold text-amber-700">{row.cumulativePct}%</span>
        </div>
        <div className="flex items-center justify-between gap-4">
          <span className="text-slate-600">OT vinculadas:</span>
          <span className="font-mono font-semibold text-slate-800">{row.otCount} OT</span>
        </div>
      </div>
    </div>
  );
}

const PHASE_SOLUTIONS: Record<
  string,
  {
    rootCause: string;
    solutionTitle: string;
    solutionActions: string[];
    ownerRole: string;
    expectedImpact: string;
  }
> = {
  'fase-1': {
    rootCause:
      'Extracción de lodos hidrocarburos, desgasificación y obtención de atmósferas seguras (<10% LEL, O2 19.5–23.5%, H2S 0 ppm) generan esperas en cadena antes de liberar frentes mecánicos.',
    solutionTitle: 'Aceleración de Saneamiento y Desgasificación Continua',
    solutionActions: [
      'Implementar extracción de lodos por vacío en doble frente y ventilación forzada continua con extractores neumáticos certificados ATEX.',
      'Asignar verificador atmosférico SIAHO dedicado por tanque con calibración previa de equipos multigas antes de cada cambio de turno.',
      'Ejecutar pre-armado de bridas ciegas LOTO y juntas fuera de área para reducir tiempos muertos de aislamiento.',
    ],
    ownerRole: 'Nivel II (Supervisor SIAHO) + Nivel IV (Frente)',
    expectedImpact: 'Reducción de 18%–22% en horas de espera de permisos iniciales.',
  },
  'fase-2': {
    rootCause:
      'Levantamientos dimensionales de redondez, verticalidad, asentamiento de piso y barrido ultrasónico MFL/UT requieren limpieza superficial estricta y trazabilidad puntual en láminas.',
    solutionTitle: 'Inspección API 653 Digitalizada y Mapeo MFL en Paralelo',
    solutionActions: [
      'Aplicar mapeo MFL de piso en cuadrículas simultáneas con la medición de asentamientos periféricos (Anexo B) para comprimir la ruta de diagnóstico.',
      'Estandarizar plantillas digitales de espesores mínimos t_min (Sección 4 y 6 API 653) para emitir órdenes correctivas sin demoras de gabinete.',
      'Pre-calibrar bloques patrón IIW/AWS y transductores PAUT 24 horas antes del ingreso a fondo.',
    ],
    ownerRole: 'Nivel III (Inspector QA/QC API 653)',
    expectedImpact: 'Compresión de 2 a 3 días en la liberación de ingeniería de reparaciones.',
  },
  'fase-3': {
    rootCause:
      'La mayor concentración de HH proviene de reemplazo de láminas de fondo, parches anulares, boquillas (API 650) y sellos de techo flotante, agravada por solapamiento de soldadores en Fast-Tracking +14d.',
    solutionTitle: 'Secuenciación Fast-Tracking de Soldadura Calificada y Pre-fabricación',
    solutionActions: [
      'Pre-habilitar y biselar láminas ASTM A36 / A516 Gr.70 en taller externo antes del Día 1 de apertura del tanque.',
      'Balancear cuadrillas de soldadores homologados ASME IX (SMAW/FCAW) entre T-2303, T-2208 y T-2209 evitando picos simultáneos de soldadura de fondo.',
      'Aplicar control estricto de distorsión térmica (soldadura en paso peregrino) y relevo de tensiones para evitar retrabajos por rechazo NDT.',
    ],
    ownerRole: 'Nivel I (Ing. Residente) + Nivel IV (Supervisor Mecánico/Soldadura)',
    expectedImpact: 'Ahorro estimado del 15%–20% en HH de reparación estructural y cero retrabajos de junta.',
  },
  'fase-4': {
    rootCause:
      'El granallado SSPC-SP10 (metal casi blanco) y recubrimiento epóxico fenólico dependen de la ventana de humedad relativa (<85%) y punto de rocío (+3 °C), provocando paralizaciones y contaminación por polvo.',
    solutionTitle: 'Control Psicrométrico Continuo y Encapsulamiento por Secciones',
    solutionActions: [
      'Instalar deshumidificadores industriales durante el granallado y aplicación epóxica interna para independizar el avance de la humedad nocturna.',
      'Sectorizar la aplicación por anillos/cuadrantes para aplicar imprimante epóxico dentro de las 4 horas posteriores al perfil de anclaje SSPC-SP10.',
      'Separar físicamente trabajos en caliente adyacentes con mantas ignífugas para evitar contaminación por chispas o hollín.',
    ],
    ownerRole: 'Nivel IV (Supervisor Pintura) + Nivel III (QA/QC Recubrimientos)',
    expectedImpact: 'Eliminación de re-granallado (~140–220 HH evitadas por tanque).',
  },
  'fase-5': {
    rootCause:
      'La radiografía industrial (RT) exige evacuación total de cuadrillas por seguridad radiológica, mientras que la prueba hidrostática y prueba de caja de vacío acumulan múltiples puntos de espera (Hold Points).',
    solutionTitle: 'Sustitución Selectiva de RT por PAUT y Liberación Progresiva',
    solutionActions: [
      'Reemplazar radiografía convencional por Ultrasonido Arreglo de Fases (PAUT) en juntas seleccionadas según API 653 para eliminar tiempos muertos de evacuación del personal.',
      'Ejecutar pruebas de caja de vacío (vacuum box) y líquidos penetrantes por lotes diarios conforme avanza la soldadura del piso.',
      'Pre-verificar torque de pernos de manholes y disponibilidad de bombas/líneas de agua antes de concluir Fase IV.',
    ],
    ownerRole: 'Nivel III (QA/QC NDT) + Nivel II (SIAHO)',
    expectedImpact: 'Reducción de hasta 30% en tiempos improductivos por despeje de área NDT.',
  },
  'fase-6': {
    rootCause:
      'El cierre de dossier final, normalización de válvulas/instrumentación y conteo FME (Foreign Material Exclusion) suele sufrir demoras documentales de última hora.',
    solutionTitle: 'Dossier QA/QC Dinámico en Tiempo Real y Cierre FME Escalonado',
    solutionActions: [
      'Validar firmas Niveles I–IV y testigos fotográficos digitalmente al cierre de cada OT en lugar de acumular carpetas para el Día 55.',
      'Ejecutar pre-comisionado de lazos e instrumentación de nivel radar antes del retiro final de andamios.',
    ],
    ownerRole: 'Nivel I (Ing. Residente) + Planificación',
    expectedImpact: 'Entrega oportuna de tanque listo para servicio sin retrasos de cierre.',
  },
  rutinas: {
    rootCause:
      'Las rutinas CBM (termografía, ultrasonido, monitoreo catódico y drenajes) en la ventana final (Días 86–93) requieren disponibilidad coordinada de operación en servicio.',
    solutionTitle: 'Rutas Predictivas Estandarizadas Post-Arranque',
    solutionActions: [
      'Agrupar rutas termográficas y ultrasónicas de T-2303, T-2208 y T-2209 en una sola jornada continua con equipo calibrado.',
      'Integrar línea base de vibraciones y potencial catódico al expediente digital del tanque para tendencia anual API 653.',
    ],
    ownerRole: 'Nivel III (Predictivo CBM) + Operaciones',
    expectedImpact: 'Aseguramiento de confiabilidad temprana post-parada al 100%.',
  },
};

export function ParetoAnalysisContent({
  workOrders,
  archetypes,
  fieldStateMap,
  isProgramStarted = true,
  onPopupOpenChange,
  suppressPopupEscape = false,
}: ParetoAnalysisContentProps) {
  const [lens, setLens] = useState<ParetoLens>('hh_fases');
  const [tankScope, setTankScope] = useState<'Todos' | TankId>('Todos');
  const [selectedItemId, setSelectedItemId] = useState<string | null>(null);

  useEffect(() => {
    onPopupOpenChange?.(selectedItemId !== null);
  }, [selectedItemId, onPopupOpenChange]);

  useEffect(() => {
    return () => onPopupOpenChange?.(false);
  }, [onPopupOpenChange]);

  useEffect(() => {
    if (!selectedItemId || suppressPopupEscape) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setSelectedItemId(null);
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [selectedItemId, suppressPopupEscape]);

  const archetypeByCode = useMemo(() => {
    const map = new Map<string, ActivityArchetype>();
    archetypes.forEach((a) => map.set(a.code, a));
    return map;
  }, [archetypes]);

  const scopedOrders = useMemo(
    () => (tankScope === 'Todos' ? workOrders : workOrders.filter((w) => w.tank === tankScope)),
    [workOrders, tankScope]
  );

  const paretoData = useMemo<ParetoChartRow[]>(() => {
    if (lens === 'hh_fases') {
      const items: ParetoRawItem[] = PHASE_GROUPS.map((phase) => {
        const orders = scopedOrders.filter((w) => w.phaseId === phase.id);
        const totalHh = orders.reduce((s, w) => s + w.hh, 0);
        const sol = PHASE_SOLUTIONS[phase.id] ?? PHASE_SOLUTIONS['fase-3'];
        return {
          id: phase.id,
          label: `${phase.isRoutine ? 'CBM' : phase.roman}: ${phase.title}`,
          shortLabel: phase.isRoutine ? 'CBM' : `${phase.roman} · ${phase.shortTitle}`,
          value: totalHh,
          unit: 'HH',
          otCount: orders.length,
          detailNote: `${phase.norma} · ${orders.length} OT programadas`,
          ...sol,
        };
      });
      return buildParetoSeries(items);
    }

    if (lens === 'riesgo_desviacion') {
      const items: ParetoRawItem[] = PHASE_GROUPS.map((phase) => {
        const orders = scopedOrders.filter((w) => w.phaseId === phase.id);
        let riskScore = 0;
        let urgent48h = 0;
        let hhAlerts = 0;
        let pendingOrders = 0;

        orders.forEach((wo) => {
          const arch = archetypeByCode.get(wo.archetypeCode);
          const state = fieldStateMap[wo.otCode];
          const status = getOrderStatus(state);
          const prog = arch
            ? getOrderProgress(arch, state)
            : { checked: 0, total: 0, signatures: 0 };
          const dev = evaluateOrderHhDeviation(wo, arch, state, new Date(), isProgramStarted);
          const exp = evaluateOrderExpiry48h(wo, state, new Date(), isProgramStarted);

          if (status === 'Completada') {
            if (dev.severity !== 'none') {
              hhAlerts += 1;
              riskScore += dev.excessHh;
            }
            return;
          }

          pendingOrders += 1;
          const remainingRatio =
            prog.total > 0 ? Math.max(0.1, 1 - prog.checked / prog.total) : 1;
          const priorityWeight =
            wo.priority === 'Crítica' ? 1.5 : wo.priority === 'Alta' ? 1.2 : 1.0;
          const permitWeight =
            wo.permitType.includes('Caliente') || wo.permitType.includes('Confinado')
              ? 1.3
              : 1.0;

          let orderRisk = (wo.hh * remainingRatio * priorityWeight * permitWeight) / 10;
          if (exp.isExpiringUnder48h) {
            urgent48h += 1;
            orderRisk += 45;
          } else if (exp.isOverdue) {
            urgent48h += 1;
            orderRisk += 35;
          }
          if (dev.severity === 'critical') {
            hhAlerts += 1;
            orderRisk += 40 + dev.excessHh;
          } else if (dev.severity === 'warning') {
            hhAlerts += 1;
            orderRisk += 20 + dev.excessHh;
          }

          riskScore += orderRisk;
        });

        const sol = PHASE_SOLUTIONS[phase.id] ?? PHASE_SOLUTIONS['fase-3'];
        return {
          id: phase.id,
          label: `${phase.isRoutine ? 'CBM' : phase.roman}: ${phase.title}`,
          shortLabel: phase.isRoutine ? 'CBM' : `${phase.roman} · ${phase.shortTitle}`,
          value: Math.round(riskScore),
          unit: 'pts riesgo',
          otCount: pendingOrders,
          detailNote: `${pendingOrders} OT activas/pend. · ${urgent48h} alertas <48h/venc. · ${hhAlerts} desv. HH`,
          ...sol,
        };
      });
      return buildParetoSeries(items);
    }

    // lens === 'especialidades'
    const scopeKey = tankScope === 'Todos' ? 'Campana3Tanques' : tankScope;
    const specRows = buildSpecialtyHhComparison(
      workOrders,
      archetypeByCode,
      fieldStateMap,
      scopeKey,
      {}
    );

    const specItems: ParetoRawItem[] = specRows.map((sr) => {
      const meta = CONSOLIDATED_HH_ROWS.find((s) => s.especialidad === sr.especialidad);
      const isWeld = sr.especialidad.toLowerCase().includes('soldadura');
      const isPaint = sr.especialidad.toLowerCase().includes('pintura');
      const isClean = sr.especialidad.toLowerCase().includes('limpieza');
      const isNdt = sr.especialidad.toLowerCase().includes('calidad');
      const isSiaho = sr.especialidad.toLowerCase().includes('siaho');

      return {
        id: sr.especialidad,
        label: sr.especialidad,
        shortLabel: sr.shortLabel,
        value: sr.planificadas,
        unit: 'HH',
        otCount: scopedOrders.length,
        detailNote: `${meta?.notas ?? 'Ejecución técnica'} · ${sr.eficienciaPct}% avance`,
        rootCause: isWeld
          ? 'Alta demanda simultánea de soldadores calificados ASME IX en piso, boquillas y anillos durante el traslape Fast-Tracking de 3 tanques.'
          : isPaint
            ? 'Ciclos exigentes de granallado SSPC-SP10 y aplicación de epóxicos fenólicos restringidos por clima y polvo.'
            : isClean
              ? 'Manejo intensivo de lodos, ventilación forzada y saneamiento previo a cualquier trabajo mecánico.'
              : isNdt
                ? 'Concentración de liberaciones PAUT/RT/Vacío en hitos de cierre que detienen fases posteriores.'
                : isSiaho
                  ? 'Emisión de permisos críticos diarios en múltiples tanques y monitoreo de gases LEL/H2S.'
                  : 'Carga distribuida de soporte mecánico, andamiaje, instrumentación y dirección técnica.',
        solutionTitle: isWeld
          ? 'Nivelación de Cuadrillas de Soldadura y Prefabricación Externa'
          : isPaint
            ? 'Control Ambiental con Deshumidificadores y Turnos Escalonados'
            : isClean
              ? 'Equipos de Vacío Duales y Gestión Anticipada de Lodos'
              : isNdt
                ? 'Inspección NDT Continua por Lotes y PAUT en Lugar de RT'
                : 'Estandarización de Listas de Verificación y Logística Anticipada',
        solutionActions: [
          `Asignar dotación pico balanceada entre T-2303, T-2208 y T-2209 sin superar disponibilidad de certificación (${sr.shortLabel}).`,
          'Aplicar seguimiento diario de rendimiento HH reales vs. planificadas en el módulo de Indicadores para anticipar desvíos >8%.',
        ],
        ownerRole: isSiaho
          ? 'Nivel II (SIAHO)'
          : isNdt
            ? 'Nivel III (QA/QC)'
            : 'Nivel I / Nivel IV',
        expectedImpact: 'Reducción del 12%–18% en sobrecostos por tiempos de espera y horas extras.',
      };
    });

    return buildParetoSeries(specItems);
  }, [lens, tankScope, scopedOrders, workOrders, archetypeByCode, fieldStateMap, isProgramStarted]);

  const summary = useMemo(() => {
    const vitalFew = paretoData.filter((r) => r.zone === 'A');
    const moderate = paretoData.filter((r) => r.zone === 'B');
    const trivialMany = paretoData.filter((r) => r.zone === 'C');
    const totalValue = paretoData.reduce((s, r) => s + r.value, 0);
    const vitalValue = vitalFew.reduce((s, r) => s + r.value, 0);
    const vitalPct = totalValue > 0 ? Number(((vitalValue / totalValue) * 100).toFixed(1)) : 0;
    const categorySharePct =
      paretoData.length > 0 ? Math.round((vitalFew.length / paretoData.length) * 100) : 0;

    return {
      vitalFew,
      moderate,
      trivialMany,
      totalValue,
      vitalValue,
      vitalPct,
      categorySharePct,
    };
  }, [paretoData]);

  const selectedIndex = useMemo(
    () => (selectedItemId ? paretoData.findIndex((r) => r.id === selectedItemId) : -1),
    [paretoData, selectedItemId]
  );
  const selectedRow = selectedIndex >= 0 ? paretoData[selectedIndex] : null;

  const lensTitleMap: Record<ParetoLens, string> = {
    hh_fases: 'Distribución 80/20 de Horas-Hombre (HH) por Fase EDT',
    riesgo_desviacion: 'Pareto de Riesgo Operativo, Vencimientos (<48h) y Desviación HH',
    especialidades: 'Pareto de Carga Laboral por Especialidad Técnica (9 Cuadrillas)',
  };

  return (
    <div className="min-w-0 space-y-4">
      {/* Lens & Tank Scope Controls */}
      <div className="sgm-card flex flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-5">
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              { id: 'hh_fases', label: '1. Pareto HH por Fase EDT' },
              { id: 'riesgo_desviacion', label: '2. Pareto Riesgo, <48h y Desv. HH' },
              { id: 'especialidades', label: '3. Pareto por Especialidad' },
            ] as { id: ParetoLens; label: string }[]
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                setLens(tab.id);
                setSelectedItemId(null);
              }}
              className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                lens === tab.id
                  ? 'bg-sky-700 text-white shadow-sm'
                  : 'border border-slate-300 bg-slate-50 text-slate-700 hover:border-sky-600 hover:text-sky-800'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <label
            htmlFor="pareto-tank-scope"
            className="text-xs font-semibold text-slate-600"
          >
            Alcance:
          </label>
          <select
            id="pareto-tank-scope"
            value={tankScope}
            onChange={(e) => setTankScope(e.target.value as 'Todos' | TankId)}
            className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 focus:border-sky-600 focus:outline-none"
          >
            <option value="Todos">Campaña Consolidada (3 Tanques)</option>
            {INSTITUTIONAL_META.tanques.map((t) => (
              <option key={t} value={t}>
                Solo Tanque {t}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Main Content Body */}
      <div className="min-w-0 space-y-4">
          {/* Executive KPI Cards */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="sgm-kpi-card border-sky-200 shadow-sm">
              <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-sky-800">
                <Target className="h-3.5 w-3.5" />
                Pocos Vitales (Zona A)
              </div>
              <div className="mt-1 font-mono text-2xl font-bold text-slate-900 tabular-nums">
                {summary.vitalFew.length} / {paretoData.length}
              </div>
              <div className="mt-0.5 text-xs text-slate-600">
                {summary.categorySharePct}% de las categorías concentran el impacto crítico
              </div>
            </div>

            <div className="sgm-kpi-card border-amber-200 shadow-sm">
              <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-amber-800">
                <TrendingUp className="h-3.5 w-3.5" />
                Peso Acumulado Zona A
              </div>
              <div className="mt-1 font-mono text-2xl font-bold text-amber-700 tabular-nums">
                {summary.vitalPct}%
              </div>
              <div className="mt-0.5 text-xs text-slate-600 tabular-nums">
                {summary.vitalValue.toLocaleString('es-VE')} de{' '}
                {summary.totalValue.toLocaleString('es-VE')} {paretoData[0]?.unit ?? ''}
              </div>
            </div>

            <div className="sgm-kpi-card shadow-sm">
              <div className="sgm-kpi-label flex items-center gap-1.5 text-slate-600">
                <Sparkles className="h-3.5 w-3.5 text-sky-700" />
                Categoría #1 Dominante
              </div>
              <div className="mt-1 truncate text-sm font-bold text-slate-900">
                {paretoData[0]?.shortLabel ?? 'Sin datos'}
              </div>
              <div className="mt-0.5 font-mono text-xs font-semibold text-sky-700 tabular-nums">
                {paretoData[0]
                  ? `${paretoData[0].individualPct}% (${paretoData[0].value.toLocaleString('es-VE')} ${paretoData[0].unit})`
                  : '—'}
              </div>
            </div>

            <div className="sgm-kpi-card border-emerald-200 shadow-sm">
              <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-emerald-800">
                <ShieldCheck className="h-3.5 w-3.5" />
                Muchos Triviales (Zonas B/C)
              </div>
              <div className="mt-1 font-mono text-2xl font-bold text-emerald-700 tabular-nums">
                {summary.moderate.length + summary.trivialMany.length} cat.
              </div>
              <div className="mt-0.5 text-xs text-slate-600 tabular-nums">
                Solo aportan {(100 - summary.vitalPct).toFixed(1)}% del peso total
              </div>
            </div>
          </div>

          {/* Pareto Chart Section */}
          <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3">
              <div>
                <h3 className="text-sm font-bold text-slate-900">{lensTitleMap[lens]}</h3>
                <p className="mt-0.5 text-xs text-slate-600">
                  Barras ordenadas de mayor a menor impacto (eje izquierdo) y curva de porcentaje
                  acumulado (eje derecho) con línea de corte 80%.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-3 text-[11px] font-semibold">
                <span className="inline-flex items-center gap-1.5 text-sky-900">
                  <span className="h-2.5 w-2.5 rounded-sm bg-sky-700" /> Zona A (Vitales ≤80%)
                </span>
                <span className="inline-flex items-center gap-1.5 text-amber-800">
                  <span className="h-2.5 w-2.5 rounded-sm bg-amber-600" /> Zona B (80–95%)
                </span>
                <span className="inline-flex items-center gap-1.5 text-slate-600">
                  <span className="h-2.5 w-2.5 rounded-sm bg-slate-400" /> Zona C (&gt;95%)
                </span>
              </div>
            </div>

            {paretoData.length === 0 ? (
              <div className="py-12 text-center text-xs text-slate-500">
                No existen registros cuantificables bajo el filtro actual para graficar.
              </div>
            ) : (
              <div className="mt-4 h-[340px] w-full min-w-0 sm:h-[380px]">
                <ResponsiveContainer width="100%" height="100%">
                  <ComposedChart
                    data={paretoData}
                    margin={{ top: 18, right: 20, left: 6, bottom: 52 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                    <XAxis
                      dataKey="shortLabel"
                      interval={0}
                      angle={-20}
                      textAnchor="end"
                      height={68}
                      tick={{ fill: '#1E293B', fontSize: 11, fontWeight: 600 }}
                      axisLine={{ stroke: '#CBD5E1' }}
                      tickLine={false}
                    />
                    <YAxis
                      yAxisId="left"
                      tick={{ fill: '#334155', fontSize: 11 }}
                      axisLine={false}
                      tickLine={false}
                      width={52}
                    />
                    <YAxis
                      yAxisId="right"
                      orientation="right"
                      domain={[0, 100]}
                      tickFormatter={(v: number) => `${v}%`}
                      tick={{ fill: '#B45309', fontSize: 11, fontWeight: 600 }}
                      axisLine={false}
                      tickLine={false}
                      width={46}
                    />
                    <Tooltip content={<ParetoTooltip />} />
                    <Legend
                      verticalAlign="top"
                      align="right"
                      height={30}
                      wrapperStyle={{ fontSize: '12px', fontWeight: 600 }}
                    />
                    <ReferenceLine
                      yAxisId="right"
                      y={80}
                      stroke="#DC2626"
                      strokeDasharray="5 4"
                      strokeWidth={1.5}
                      label={{
                        value: 'Corte 80% (Vitales)',
                        position: 'insideTopLeft',
                        fill: '#B91C1C',
                        fontSize: 11,
                        fontWeight: 700,
                      }}
                    />
                    <Bar
                      yAxisId="left"
                      dataKey="value"
                      name={`Magnitud (${paretoData[0]?.unit ?? ''})`}
                      radius={[4, 4, 0, 0]}
                      maxBarSize={42}
                    >
                      {paretoData.map((entry) => (
                        <Cell
                          key={entry.id}
                          fill={
                            entry.zone === 'A'
                              ? '#0369A1'
                              : entry.zone === 'B'
                                ? '#D97706'
                                : '#94A3B8'
                          }
                        />
                      ))}
                    </Bar>
                    <Line
                      yAxisId="right"
                      type="monotone"
                      dataKey="cumulativePct"
                      name="% Acumulado"
                      stroke="#D97706"
                      strokeWidth={2.5}
                      dot={{ r: 4, fill: '#B45309', stroke: '#FFFFFF', strokeWidth: 1.5 }}
                      activeDot={{ r: 6 }}
                    />
                  </ComposedChart>
                </ResponsiveContainer>
              </div>
            )}
          </section>

          {/* Developed Interpretation Section */}
          <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
            <div className="flex items-center gap-2 border-b border-slate-200 pb-3">
              <AlertTriangle className="h-4 w-4 shrink-0 text-amber-700" />
              <h3 className="text-sm font-bold text-slate-900">
                Interpretación Desarrollada del Análisis de Pareto (Clasificación ABC)
              </h3>
            </div>

            <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-3">
              <div className="rounded-lg border border-sky-200 bg-sky-50/50 p-4 text-xs leading-relaxed text-slate-800">
                <div className="font-bold uppercase tracking-wider text-sky-900">
                  1. Diagnóstico Cuantitativo (Pocos Vitales)
                </div>
                <p className="mt-2">
                  Bajo el principio de Pareto, únicamente{' '}
                  <strong className="text-sky-900">
                    {summary.vitalFew.length} de {paretoData.length} categorías
                  </strong>{' '}
                  ({summary.categorySharePct}% del universo analizado) explican el{' '}
                  <strong className="font-mono text-sky-900">{summary.vitalPct}%</strong> del
                  impacto total (
                  <strong className="font-mono">
                    {summary.vitalValue.toLocaleString('es-VE')} {paretoData[0]?.unit ?? ''}
                  </strong>
                  ).
                </p>
                <p className="mt-2">
                  El foco prioritario recae sobre:{' '}
                  <strong className="text-slate-900">
                    {summary.vitalFew.map((v) => v.shortLabel).join(', ')}
                  </strong>
                  . Cualquier retraso o ineficiencia en este grupo impacta directamente la ruta
                  crítica de 55 días por tanque y el cierre total de la campaña de 93 días.
                </p>
              </div>

              <div className="rounded-lg border border-amber-200 bg-amber-50/50 p-4 text-xs leading-relaxed text-slate-800">
                <div className="font-bold uppercase tracking-wider text-amber-900">
                  2. Lectura de Causa Raíz (Fast-Tracking +14d)
                </div>
                <p className="mt-2">
                  El esquema escalonado (+14 días entre T-2303, T-2208 y T-2209) genera una ventana
                  de máximo solapamiento entre los días 28 y 55, donde convergen trabajos mecánicos
                  en caliente, saneamiento de fondos y granallado SSPC-SP10.
                </p>
                <p className="mt-2">
                  {paretoData[0]?.rootCause ??
                    'La concentración observada exige balancear cuadrillas certificadas y eliminar puntos de espera SIAHO/NDT en los frentes críticos.'}
                </p>
              </div>

              <div className="rounded-lg border border-emerald-200 bg-emerald-50/50 p-4 text-xs leading-relaxed text-slate-800">
                <div className="font-bold uppercase tracking-wider text-emerald-900">
                  3. Estrategia de Priorización Gerencial
                </div>
                <p className="mt-2">
                  Concentrar al menos el <strong>80% de la supervisión Nivel I–III</strong>, los
                  recursos de QA/QC y el control diario de horas-hombre en las{' '}
                  <strong>{summary.vitalFew.length} categorías Zona A</strong> maximiza el retorno
                  operativo sin dispersar esfuerzos en las{' '}
                  <strong>{summary.moderate.length + summary.trivialMany.length} categorías</strong>{' '}
                  de Zonas B/C (que solo representan el{' '}
                  <strong className="font-mono">{(100 - summary.vitalPct).toFixed(1)}%</strong>).
                </p>
              </div>
            </div>

            {/* Detailed ABC Table */}
            <div className="mt-4 overflow-x-auto rounded-lg border border-slate-200">
              <table className="w-full min-w-[720px] border-collapse text-left text-xs">
                <thead>
                  <tr className="sgm-table-head">
                    <th className="px-3.5 py-2">#</th>
                    <th className="px-3.5 py-2">Categoría / Elemento Analizado</th>
                    <th className="px-3.5 py-2 text-right">Magnitud</th>
                    <th className="px-3.5 py-2 text-right">% Individual</th>
                    <th className="px-3.5 py-2 text-right">% Acumulado</th>
                    <th className="px-3.5 py-2 text-center">Zona ABC</th>
                    <th className="px-3.5 py-2">Contexto Operativo</th>
                    <th className="px-3.5 py-2 text-right">Detalle</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {paretoData.map((row) => (
                    <tr
                      key={row.id}
                      onClick={() => setSelectedItemId(row.id)}
                      className={`cursor-pointer transition-colors hover:bg-sky-50/70 ${
                        row.zone === 'A' ? 'bg-sky-50/35' : 'bg-white'
                      }`}
                    >
                      <td className="px-3.5 py-2 font-mono font-bold text-slate-700">{row.rank}</td>
                      <td className="px-3.5 py-2 font-semibold text-slate-900">{row.label}</td>
                      <td className="whitespace-nowrap px-3.5 py-2 text-right font-mono font-bold text-sky-800 tabular-nums">
                        {row.value.toLocaleString('es-VE')} {row.unit}
                      </td>
                      <td className="whitespace-nowrap px-3.5 py-2 text-right font-mono tabular-nums">
                        {row.individualPct}%
                      </td>
                      <td className="whitespace-nowrap px-3.5 py-2 text-right font-mono font-bold text-amber-700 tabular-nums">
                        {row.cumulativePct}%
                      </td>
                      <td className="whitespace-nowrap px-3.5 py-2 text-center">
                        <span
                          className={`inline-block rounded px-2 py-0.5 font-mono text-[10px] font-bold ${
                            row.zone === 'A'
                              ? 'bg-sky-700 text-white'
                              : row.zone === 'B'
                                ? 'bg-amber-100 text-amber-900'
                                : 'bg-slate-100 text-slate-700'
                          }`}
                        >
                          Zona {row.zone}
                        </span>
                      </td>
                      <td className="px-3.5 py-2 text-slate-600">{row.detailNote}</td>
                      <td className="whitespace-nowrap px-3.5 py-2 text-right">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedItemId(row.id);
                          }}
                          className="inline-flex items-center gap-1 rounded border border-sky-600 bg-sky-50 px-2 py-1 text-[11px] font-semibold text-sky-800 hover:bg-sky-700 hover:text-white"
                        >
                          <ExternalLink className="h-3 w-3" />
                          Ver
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          {/* Engineering Improvement Solutions */}
          <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
            <div className="flex items-center gap-2 border-b border-slate-200 pb-3">
              <Lightbulb className="h-4 w-4 shrink-0 text-emerald-700" />
              <h3 className="text-sm font-bold text-slate-900">
                Soluciones de Ingeniería y Plan de Mejoras para los Pocos Vitales (Zona A)
              </h3>
            </div>

            <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-2">
              {summary.vitalFew.map((item) => (
                <article
                  key={item.id}
                  className="flex flex-col justify-between rounded-lg border border-slate-200 bg-slate-50/60 p-4"
                >
                  <div>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="rounded bg-sky-700 px-2 py-0.5 font-mono text-[10px] font-bold text-white">
                        Prioridad #{item.rank} · {item.individualPct}% del Impacto
                      </span>
                      <span className="font-mono text-[11px] font-semibold text-amber-800">
                        Acumulado: {item.cumulativePct}%
                      </span>
                    </div>

                    <h4 className="mt-2 text-sm font-bold text-slate-900">{item.solutionTitle}</h4>
                    <div className="mt-0.5 text-[11px] font-semibold text-sky-800">
                      Foco: {item.label}
                    </div>

                    <p className="mt-2 rounded border border-slate-200 bg-white p-2.5 text-xs leading-relaxed text-slate-700">
                      <strong className="text-slate-900">Causa Raíz:</strong> {item.rootCause}
                    </p>

                    <ul className="mt-2.5 space-y-1.5 text-xs text-slate-800">
                      {item.solutionActions.map((act, idx) => (
                        <li key={idx} className="flex items-start gap-2 leading-relaxed">
                          <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-700" />
                          <span>{act}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 pt-2.5 text-[11px]">
                    <span className="font-semibold text-slate-700">
                      Responsable: <strong className="text-slate-900">{item.ownerRole}</strong>
                    </span>
                    <div className="flex items-center gap-2">
                      <span className="rounded bg-emerald-100 px-2 py-0.5 font-semibold text-emerald-900">
                        {item.expectedImpact}
                      </span>
                      <button
                        type="button"
                        onClick={() => setSelectedItemId(item.id)}
                        className="inline-flex items-center gap-1 rounded border border-sky-600 bg-white px-2 py-0.5 font-semibold text-sky-800 hover:bg-sky-700 hover:text-white"
                      >
                        <ExternalLink className="h-3 w-3" />
                        Ventana Detalle
                      </button>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          </section>
      </div>

      {/* External Detail Popup for any Pareto Row */}
      {selectedRow && (
        <div
          className="sgm-modal-backdrop z-[52]"
          role="dialog"
          aria-modal="true"
          aria-label={`Detalle Pareto ${selectedRow.label}`}
          onClick={() => setSelectedItemId(null)}
        >
          <div
            className="sgm-modal-panel max-w-[820px]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="sgm-modal-header flex-wrap items-start">
              <div className="min-w-0 flex-1">
                <div className="font-mono text-[11px] font-bold text-amber-300">
                  ANÁLISIS PARETO 80/20 · PRIORIDAD #{selectedRow.rank} · ZONA {selectedRow.zone}
                </div>
                <h3 className="mt-0.5 text-sm font-bold text-white sm:text-base">
                  {selectedRow.label}
                </h3>
                <p className="mt-0.5 text-xs text-slate-300">{selectedRow.detailNote}</p>
              </div>
              <div className="flex shrink-0 items-center gap-1.5">
                <button
                  type="button"
                  disabled={selectedIndex <= 0}
                  onClick={() =>
                    selectedIndex > 0 && setSelectedItemId(paretoData[selectedIndex - 1].id)
                  }
                  className="inline-flex items-center gap-1 rounded-md border border-slate-700 bg-slate-800 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-slate-700 disabled:opacity-40"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  Anterior
                </button>
                <button
                  type="button"
                  disabled={selectedIndex >= paretoData.length - 1}
                  onClick={() =>
                    selectedIndex < paretoData.length - 1 &&
                    setSelectedItemId(paretoData[selectedIndex + 1].id)
                  }
                  className="inline-flex items-center gap-1 rounded-md border border-slate-700 bg-slate-800 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-slate-700 disabled:opacity-40"
                >
                  Siguiente
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedItemId(null)}
                  className="ml-1 inline-flex items-center gap-1 rounded-md bg-white px-3 py-1.5 text-xs font-bold text-slate-900 hover:bg-slate-100"
                >
                  <X className="h-3.5 w-3.5" />
                  Cerrar
                </button>
              </div>
            </div>

            <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4 text-xs sm:p-6">
              <div className="grid grid-cols-3 gap-3 rounded-lg border border-slate-200 bg-slate-50 p-3.5 tabular-nums">
                <div>
                  <div className="text-[11px] text-slate-500">Magnitud</div>
                  <div className="font-mono text-sm font-bold text-sky-800">
                    {selectedRow.value.toLocaleString('es-VE')} {selectedRow.unit}
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-slate-500">Participación Individual</div>
                  <div className="font-mono text-sm font-bold text-slate-900">
                    {selectedRow.individualPct}%
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-slate-500">% Acumulado Pareto</div>
                  <div className="font-mono text-sm font-bold text-amber-700">
                    {selectedRow.cumulativePct}%
                  </div>
                </div>
              </div>

              <div className="rounded-lg border border-amber-200 bg-amber-50/60 p-4">
                <div className="font-bold uppercase tracking-wider text-amber-900">
                  Diagnóstico de Causa Raíz
                </div>
                <p className="mt-1.5 leading-relaxed text-slate-800">{selectedRow.rootCause}</p>
              </div>

              <div className="rounded-lg border border-emerald-200 bg-emerald-50/50 p-4">
                <div className="font-bold uppercase tracking-wider text-emerald-900">
                  Plan de Mejora: {selectedRow.solutionTitle}
                </div>
                <ul className="mt-2 space-y-2 text-slate-800">
                  {selectedRow.solutionActions.map((act, idx) => (
                    <li key={idx} className="flex items-start gap-2 leading-relaxed">
                      <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-700" />
                      <span>{act}</span>
                    </li>
                  ))}
                </ul>
                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-emerald-200 pt-2.5 text-[11px]">
                  <span>
                    <strong>Responsable:</strong> {selectedRow.ownerRole}
                  </span>
                  <span className="font-bold text-emerald-900">{selectedRow.expectedImpact}</span>
                </div>
              </div>
            </div>

            <div className="flex items-center justify-between border-t border-slate-200 bg-slate-50 px-4 py-2.5 sm:px-6">
              <span className="text-[11px] text-slate-500">
                Principio de Pareto 80/20 · {INSTITUTIONAL_META.empresa}
              </span>
              <button
                type="button"
                onClick={() => setSelectedItemId(null)}
                className="inline-flex items-center gap-1 rounded-md bg-slate-900 px-3.5 py-1.5 text-xs font-bold text-white hover:bg-slate-800"
              >
                <X className="h-3.5 w-3.5" />
                Cerrar
              </button>
            </div>
            <DesignerCredit />
          </div>
        </div>
      )}
    </div>
  );
}
