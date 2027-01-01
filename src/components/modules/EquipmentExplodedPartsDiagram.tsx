import { useEffect, useState } from 'react';
import {
  FAMILY_PARTS_BREAKDOWN,
  PART_STATUS_LABELS,
  PartInspectionStatus,
  PartsRegistryRecord,
  PartsRegistryStore,
} from '../../data/equipmentPartsBreakdownData';
import { CatalogEquipmentItem } from '../../data/valvesFlangesCatalogData';

interface EquipmentExplodedPartsDiagramProps {
  item: CatalogEquipmentItem;
  registry: PartsRegistryStore;
  onUpdatePart: (codigo: string, itemNum: number, patch: Partial<PartsRegistryRecord>) => void;
  compact?: boolean;
}

const STEEL = '#CBD5E1';
const STEEL_LIGHT = '#E2E8F0';
const STROKE = '#334155';
const PRIMARY = '#0F3D56';
const AMBER = '#D97706';
const RED = '#DC2626';

function renderExplodedBaseSvg(item: CatalogEquipmentItem) {
  switch (item.familia) {
    case 'valvula_compuerta':
      return (
        <g>
          <line x1={300} y1={24} x2={300} y2={336} stroke="#94A3B8" strokeWidth="1" strokeDasharray="6 4" />
          {/* Handwheel + nut */}
          <ellipse cx={300} cy={52} rx={72} ry={13} fill="none" stroke="#1E293B" strokeWidth="8" />
          <line x1={230} y1={52} x2={370} y2={52} stroke="#1E293B" strokeWidth="4" />
          <rect x={291} y={32} width={18} height={10} rx={2} fill="#475569" />
          {/* Yoke sleeve + rising stem */}
          <rect x={286} y={66} width={28} height={16} rx={2} fill="#F59E0B" fillOpacity="0.45" stroke="#92400E" strokeWidth="1.5" />
          <rect x={293} y={76} width={14} height={82} fill="#94A3B8" stroke={STROKE} strokeWidth="1.2" />
          {/* Gland flange & eye bolts */}
          <rect x={256} y={118} width={88} height={12} rx={2} fill={STEEL_LIGHT} stroke={STROKE} strokeWidth="1.4" />
          <line x1={266} y1={110} x2={266} y2={140} stroke={PRIMARY} strokeWidth="2.5" />
          <line x1={334} y1={110} x2={334} y2={140} stroke={PRIMARY} strokeWidth="2.5" />
          {/* Packing stack */}
          <rect x={284} y={134} width={32} height={20} rx={2} fill="#1E293B" />
          {/* Backseat bushing */}
          <rect x={282} y={158} width={36} height={8} rx={1} fill="#F59E0B" fillOpacity="0.55" stroke="#92400E" strokeWidth="1" />
          {/* Bonnet */}
          <path d="M242 198 L258 168 L342 168 L358 198 Z" fill={STEEL} stroke={STROKE} strokeWidth="1.8" />
          <rect x={232} y={198} width={136} height={12} rx={2} fill={STEEL_LIGHT} stroke={STROKE} strokeWidth="1.6" />
          {/* Bonnet studs */}
          <rect x={242} y={190} width={7} height={28} fill="#475569" />
          <rect x={351} y={190} width={7} height={28} fill="#475569" />
          {/* Bonnet gasket */}
          <ellipse cx={300} cy={218} rx={58} ry={5} fill="#0F172A" />
          {/* Wedge & Seat rings */}
          <path d="M280 232 L320 232 L314 278 L286 278 Z" fill="#FDE68A" stroke="#92400E" strokeWidth="1.6" />
          <rect x={244} y={244} width={10} height={46} rx={1} fill="#94A3B8" stroke={STROKE} strokeWidth="1.2" />
          <rect x={346} y={244} width={10} height={46} rx={1} fill="#94A3B8" stroke={STROKE} strokeWidth="1.2" />
          {/* Body */}
          <rect x={176} y={228} width={22} height={90} rx={2} fill={STEEL_LIGHT} stroke={STROKE} strokeWidth="1.8" />
          <rect x={402} y={228} width={22} height={90} rx={2} fill={STEEL_LIGHT} stroke={STROKE} strokeWidth="1.8" />
          <path d="M198 242 L252 242 L256 226 L344 226 L348 242 L402 242 L402 300 L344 300 L330 314 L270 314 L256 300 L198 300 Z" fill="none" stroke={STROKE} strokeWidth="2.2" />
        </g>
      );

    case 'valvula_bola':
      return (
        <g>
          <line x1={165} y1={196} x2={435} y2={196} stroke="#94A3B8" strokeWidth="1" strokeDasharray="6 4" />
          <line x1={296} y1={42} x2={296} y2={286} stroke="#94A3B8" strokeWidth="1" strokeDasharray="6 4" />
          {/* Lever */}
          <rect x={282} y={62} width={126} height={11} rx={3} fill={RED} stroke="#7F1D1D" strokeWidth="1.5" />
          {/* Stem + anti-static + packing + thrust */}
          <rect x={287} y={80} width={18} height={74} rx={2} fill="#94A3B8" stroke={STROKE} strokeWidth="1.4" />
          <rect x={280} y={108} width={32} height={10} fill="#1E293B" />
          <rect x={278} y={142} width={36} height={8} rx={1} fill="#FEF3C7" stroke={AMBER} strokeWidth="1.2" />
          {/* Body */}
          <rect x={182} y={148} width={22} height={96} rx={2} fill={STEEL_LIGHT} stroke={STROKE} strokeWidth="1.8" />
          <rect x={204} y={156} width={128} height={80} rx={4} fill={STEEL} stroke={STROKE} strokeWidth="1.8" />
          {/* Ball + seats */}
          <circle cx={296} cy={196} r={29} fill="#F8FAFC" stroke={PRIMARY} strokeWidth="2" />
          <rect x={252} y={170} width={8} height={52} rx={2} fill="#F8FAFC" stroke={PRIMARY} strokeWidth="1.5" />
          <rect x={328} y={170} width={8} height={52} rx={2} fill="#334155" />
          {/* Body gasket */}
          <rect x={346} y={154} width={6} height={84} fill="#0F172A" />
          {/* Split end cap */}
          <rect x={360} y={152} width={44} height={88} rx={3} fill={STEEL_LIGHT} stroke={STROKE} strokeWidth="1.8" />
          <rect x={404} y={148} width={22} height={96} rx={2} fill={STEEL} stroke={STROKE} strokeWidth="1.8" />
          {/* Studs */}
          <rect x={338} y={244} width={60} height={8} fill="#475569" />
          <rect x={338} y={140} width={60} height={8} fill="#475569" />
        </g>
      );

    case 'valvula_retencion':
      return (
        <g>
          <line x1={165} y1={222} x2={435} y2={222} stroke="#94A3B8" strokeWidth="1" strokeDasharray="6 4" />
          {/* Cover + studs */}
          <rect x={226} y={88} width={148} height={18} rx={3} fill={STEEL_LIGHT} stroke={STROKE} strokeWidth="1.8" />
          <rect x={238} y={76} width={8} height={38} fill="#475569" />
          <rect x={354} y={76} width={8} height={38} fill="#475569" />
          {/* Gasket */}
          <ellipse cx={300} cy={128} rx={68} ry={5} fill="#0F172A" />
          {/* Hinge pin + bracket */}
          <circle cx={286} cy={158} r={7} fill="#F59E0B" stroke="#92400E" strokeWidth="1.6" />
          <rect x={306} y={148} width={28} height={14} rx={2} fill={STEEL} stroke={STROKE} strokeWidth="1.4" />
          {/* Side pin plug */}
          <rect x={356} y={168} width={24} height={16} rx={2} fill="#64748B" stroke="#1E293B" strokeWidth="1.3" />
          {/* Hinge arm + swing disc */}
          <line x1={286} y1={158} x2={278} y2={222} stroke={STROKE} strokeWidth="5" />
          <rect x={260} y={196} width={14} height={54} rx={2} fill="#FDE68A" stroke="#92400E" strokeWidth="1.6" />
          {/* Seat ring */}
          <rect x={234} y={194} width={10} height={58} rx={1} fill="#94A3B8" stroke={STROKE} strokeWidth="1.4" />
          {/* Body */}
          <rect x={174} y={178} width={22} height={92} rx={2} fill={STEEL_LIGHT} stroke={STROKE} strokeWidth="1.8" />
          <rect x={404} y={178} width={22} height={92} rx={2} fill={STEEL_LIGHT} stroke={STROKE} strokeWidth="1.8" />
          <path d="M196 192 L226 192 L238 144 L362 144 L374 192 L404 192 L404 256 L354 256 L332 280 L268 280 L246 256 L196 256 Z" fill="none" stroke={STROKE} strokeWidth="2.2" />
        </g>
      );

    case 'valvula_alivio':
      return (
        <g>
          <line x1={294} y1={28} x2={294} y2={334} stroke="#94A3B8" strokeWidth="1" strokeDasharray="6 4" />
          {/* Cap & lifting lever */}
          <rect x={268} y={38} width={52} height={28} rx={4} fill={STEEL_LIGHT} stroke={STROKE} strokeWidth="1.8" />
          <path d="M320 48 L368 56 L376 112" fill="none" stroke="#1E293B" strokeWidth="4.5" strokeLinecap="round" />
          {/* Adjusting bolt */}
          <rect x={286} y={66} width={16} height={36} fill="#94A3B8" stroke={STROKE} strokeWidth="1.4" />
          {/* Spring washers + spring */}
          <rect x={268} y={106} width={52} height={7} fill="#475569" />
          <path d="M272 118 L316 128 L272 138 L316 148 L272 158 L316 168" fill="none" stroke={AMBER} strokeWidth="3.5" />
          <rect x={268} y={170} width={52} height={7} fill="#475569" />
          {/* Bonnet outline */}
          <rect x={252} y={98} width={84} height={84} rx={3} fill="none" stroke={STROKE} strokeWidth="2" />
          {/* Disc holder + disc */}
          <rect x={274} y={188} width={40} height={22} rx={2} fill={STEEL} stroke={STROKE} strokeWidth="1.5" />
          <rect x={278} y={214} width={32} height={14} rx={2} fill="#FDE68A" stroke="#92400E" strokeWidth="1.5" />
          {/* Blowdown ring + nozzle */}
          <rect x={268} y={232} width={52} height={10} fill="#94A3B8" stroke={STROKE} strokeWidth="1.3" />
          <rect x={276} y={244} width={36} height={32} fill="#E2E8F0" stroke={STROKE} strokeWidth="1.5" />
          {/* Body + outlet + SW inlet */}
          <rect x={236} y={194} width={116} height={88} rx={4} fill="none" stroke={STROKE} strokeWidth="2.2" />
          <rect x={352} y={218} width={50} height={42} rx={2} fill={STEEL_LIGHT} stroke={STROKE} strokeWidth="1.8" />
          <rect x={268} y={282} width={52} height={36} fill={STEEL} stroke={STROKE} strokeWidth="1.8" />
          {/* Seal tag */}
          <rect x={262} y={272} width={18} height={18} rx={2} fill="#FEF3C7" stroke={AMBER} strokeWidth="1.2" />
        </g>
      );

    case 'disco_ruptura':
      return (
        <g>
          <line x1={96} y1={186} x2={504} y2={186} stroke="#94A3B8" strokeWidth="1" strokeDasharray="6 4" />
          {/* Left flange */}
          <rect x={118} y={98} width={28} height={176} rx={2} fill={STEEL_LIGHT} stroke={STROKE} strokeWidth="1.8" />
          {/* Inlet gasket */}
          <rect x={170} y={120} width={10} height={132} fill="#0F172A" />
          {/* Holder inlet */}
          <rect x={200} y={108} width={54} height={156} rx={3} fill={STEEL} stroke={STROKE} strokeWidth="1.8" />
          <rect x={200} y={142} width={54} height={88} fill="#FFFFFF" stroke="#94A3B8" strokeWidth="1" />
          {/* Rupture disc dome + TAG */}
          <path d="M294 128 Q322 186 294 244" fill="none" stroke={RED} strokeWidth="4.5" />
          <line x1={294} y1={128} x2={294} y2={92} stroke={RED} strokeWidth="2.5" />
          <rect x={282} y={84} width={38} height={18} rx={2} fill="#FEF3C7" stroke={AMBER} strokeWidth="1.4" />
          {/* Holder outlet */}
          <rect x={334} y={108} width={54} height={156} rx={3} fill={STEEL} stroke={STROKE} strokeWidth="1.8" />
          <rect x={334} y={142} width={54} height={88} fill="#FFFFFF" stroke="#94A3B8" strokeWidth="1" />
          {/* Pre-torque screw */}
          <rect x={338} y={240} width={24} height={10} fill="#475569" />
          {/* Outlet gasket */}
          <rect x={410} y={120} width={10} height={132} fill="#0F172A" />
          {/* Right flange */}
          <rect x={442} y={98} width={28} height={176} rx={2} fill={STEEL_LIGHT} stroke={STROKE} strokeWidth="1.8" />
          {/* Extra-long stud */}
          <rect x={108} y={270} width={376} height={9} rx={2} fill="#475569" />
        </g>
      );

    case 'aislamiento_catodico':
      return (
        <g>
          <line x1={96} y1={188} x2={504} y2={188} stroke="#94A3B8" strokeWidth="1" strokeDasharray="6 4" />
          {/* Left & Right flanges */}
          <rect x={182} y={92} width={34} height={192} rx={2} fill={STEEL_LIGHT} stroke={STROKE} strokeWidth="1.8" />
          <rect x={384} y={92} width={34} height={192} rx={2} fill={STEEL_LIGHT} stroke={STROKE} strokeWidth="1.8" />
          {/* Type E G10 gasket + PTFE inner ring */}
          <rect x={282} y={92} width={36} height={192} rx={2} fill="#84A98C" stroke="#2F3E46" strokeWidth="2" />
          <rect x={288} y={140} width={24} height={96} fill="#FFFFFF" stroke={PRIMARY} strokeWidth="1.8" />
          {/* Top bolt stack with sleeve, G10 washers, steel backup washers */}
          <rect x={218} y={118} width={164} height={20} rx={2} fill={AMBER} fillOpacity="0.88" stroke="#92400E" strokeWidth="1.2" />
          <rect x={122} y={122} width={356} height={12} fill="#334155" />
          <rect x={162} y={110} width={14} height={36} fill={AMBER} stroke="#92400E" strokeWidth="1.2" />
          <rect x={144} y={110} width={14} height={36} fill="#94A3B8" stroke={STROKE} strokeWidth="1.2" />
          <rect x={424} y={110} width={14} height={36} fill={AMBER} stroke="#92400E" strokeWidth="1.2" />
          <rect x={442} y={110} width={14} height={36} fill="#94A3B8" stroke={STROKE} strokeWidth="1.2" />
          <rect x={118} y={108} width={20} height={40} rx={2} fill={STEEL_LIGHT} stroke={STROKE} strokeWidth="1.5" />
          <rect x={462} y={108} width={20} height={40} rx={2} fill={STEEL_LIGHT} stroke={STROKE} strokeWidth="1.5" />
        </g>
      );

    case 'empacadura_espirometalica':
      return (
        <g>
          <circle cx={300} cy={188} r={116} fill="#CBD5E1" stroke={STROKE} strokeWidth="2" />
          <circle cx={300} cy={188} r={88} fill="#1E293B" stroke="#0F172A" strokeWidth="2" />
          <circle cx={300} cy={188} r={78} fill="none" stroke="#94A3B8" strokeWidth="2" strokeDasharray="6 3" />
          <circle cx={300} cy={188} r={68} fill={STEEL_LIGHT} stroke={STROKE} strokeWidth="1.6" />
          <circle cx={300} cy={188} r={52} fill="#FFFFFF" stroke={STROKE} strokeWidth="1.5" />
        </g>
      );

    case 'empacadura_fibra':
      return (
        <g>
          <circle cx={300} cy={188} r={120} fill="none" stroke="#94A3B8" strokeWidth="1.5" strokeDasharray="6 4" />
          <circle cx={300} cy={188} r={104} fill="#475569" stroke="#1E293B" strokeWidth="2" />
          <circle cx={300} cy={188} r={72} fill="#FFFFFF" stroke="#1E293B" strokeWidth="2" />
          {Array.from({ length: 12 }, (_, i) => {
            const ang = (i / 12) * Math.PI * 2;
            return (
              <circle
                key={i}
                cx={300 + Math.cos(ang) * 120}
                cy={188 + Math.sin(ang) * 120}
                r={5.5}
                fill={STEEL_LIGHT}
                stroke={STROKE}
                strokeWidth="1.2"
              />
            );
          })}
        </g>
      );

    default:
      // esparragos / pernos
      return (
        <g>
          {item.familia === 'pernos' && (
            <rect x={144} y={146} width={36} height={76} rx={3} fill="#334155" stroke="#0F172A" strokeWidth="2" />
          )}
          <rect x={180} y={164} width={250} height={40} rx={2} fill="#475569" stroke="#1E293B" strokeWidth="2" />
          <g stroke="#94A3B8" strokeWidth="1.2">
            {Array.from({ length: 20 }, (_, i) => (
              <line key={i} x1={188 + i * 12} y1={165} x2={182 + i * 12} y2={203} />
            ))}
          </g>
          {item.familia === 'esparragos' && (
            <rect x={188} y={146} width={34} height={76} rx={3} fill={STEEL_LIGHT} stroke={STROKE} strokeWidth="2" />
          )}
          <rect x={412} y={146} width={34} height={76} rx={3} fill={STEEL_LIGHT} stroke={STROKE} strokeWidth="2" />
          <rect x={226} y={208} width={148} height={8} rx={4} fill="#F59E0B" fillOpacity="0.45" />
        </g>
      );
  }
}

export function EquipmentExplodedPartsDiagram({
  item,
  registry,
  onUpdatePart,
  compact = false,
}: EquipmentExplodedPartsDiagramProps) {
  const breakdown = FAMILY_PARTS_BREAKDOWN[item.familia];
  const [activePartNum, setActivePartNum] = useState<number>(breakdown.partes[0]?.itemNum ?? 1);
  const itemRecords = registry[item.codigo] ?? {};

  useEffect(() => {
    setActivePartNum(breakdown.partes[0]?.itemNum ?? 1);
  }, [item.codigo, breakdown.partes]);

  const statusCounts = breakdown.partes.reduce(
    (acc, p) => {
      const s = itemRecords[p.itemNum]?.status ?? 'pendiente';
      acc[s] += 1;
      return acc;
    },
    { pendiente: 0, ok: 0, reparar: 0, reemplazar: 0 }
  );

  const getBubbleColors = (status: PartInspectionStatus, isActive: boolean) => {
    if (isActive) return { fill: PRIMARY, stroke: PRIMARY, text: '#FFFFFF' };
    if (status === 'reemplazar') return { fill: '#DC2626', stroke: '#991B1B', text: '#FFFFFF' };
    if (status === 'reparar') return { fill: '#D97706', stroke: '#92400E', text: '#FFFFFF' };
    if (status === 'ok') return { fill: '#15803D', stroke: '#166534', text: '#FFFFFF' };
    return { fill: '#FFFFFF', stroke: PRIMARY, text: PRIMARY };
  };

  return (
    <div className="space-y-4">
      {/* Exploded SVG Schematic with Interactive Numbered Callouts */}
      <div className="rounded-lg border border-slate-200 bg-[#F8FAFC] p-3">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div>
            <div className="font-semibold text-slate-900">{breakdown.tituloDiagrama}</div>
            <div className="text-[11px] text-slate-500">
              {breakdown.normaRef} · Haz clic en un número para resaltar y registrar su estado
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] font-medium tabular-nums text-slate-600">
            <span><strong className="text-emerald-700">{statusCounts.ok}</strong> OK</span>
            <span><strong className="text-amber-700">{statusCounts.reparar}</strong> reparar</span>
            <span><strong className="text-rose-700">{statusCounts.reemplazar}</strong> reemplazar</span>
            <span><strong className="text-slate-700">{statusCounts.pendiente}</strong> pend.</span>
          </div>
        </div>

        <svg
          viewBox="0 0 600 375"
          className="h-auto w-full select-none"
          role="img"
          aria-label={breakdown.tituloDiagrama}
        >
          {/* Subtle grid */}
          <g stroke="#E2E8F0" strokeWidth="0.6">
            {Array.from({ length: 14 }, (_, i) => (
              <line key={`v-${i}`} x1={40 * (i + 1)} y1={0} x2={40 * (i + 1)} y2={375} />
            ))}
            {Array.from({ length: 8 }, (_, i) => (
              <line key={`h-${i}`} x1={0} y1={40 * (i + 1)} x2={600} y2={40 * (i + 1)} />
            ))}
          </g>

          {renderExplodedBaseSvg(item)}

          {/* Leader lines + clickable numbered bubbles */}
          {breakdown.partes.map((part) => {
            const rec = itemRecords[part.itemNum];
            const status = rec?.status ?? 'pendiente';
            const isActive = part.itemNum === activePartNum;
            const c = getBubbleColors(status, isActive);
            return (
              <g
                key={part.itemNum}
                onClick={() => setActivePartNum(part.itemNum)}
                className="cursor-pointer"
              >
                <line
                  x1={part.ax}
                  y1={part.ay}
                  x2={part.lx}
                  y2={part.ly}
                  stroke={isActive ? PRIMARY : '#64748B'}
                  strokeWidth={isActive ? 2 : 1.1}
                />
                <circle cx={part.ax} cy={part.ay} r={isActive ? 4 : 2.8} fill={isActive ? PRIMARY : '#475569'} />
                <circle
                  cx={part.lx}
                  cy={part.ly}
                  r={isActive ? 13 : 11}
                  fill={c.fill}
                  stroke={c.stroke}
                  strokeWidth={isActive ? 2.2 : 1.6}
                />
                <text
                  x={part.lx}
                  y={part.ly + 4}
                  textAnchor="middle"
                  fontSize="10.5"
                  fontWeight="700"
                  fill={c.text}
                  fontFamily="monospace"
                >
                  {part.itemNum}
                </text>
              </g>
            );
          })}
        </svg>
      </div>

      {/* Interactive Registered Parts Table */}
      <div className="overflow-hidden rounded-lg border border-slate-200 bg-white">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-3.5 py-2.5">
          <h3 className="text-xs font-bold text-slate-900">
            Registro detallado de partes — Partida {item.codigo} ({breakdown.partes.length} componentes)
          </h3>
          <span className="text-[11px] text-slate-500">Guardado automático en este equipo</span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-600">
              <tr>
                <th className="px-2.5 py-2 text-center">Nº</th>
                <th className="px-2.5 py-2">Parte / Componente</th>
                {!compact && <th className="px-2.5 py-2">Función</th>}
                <th className="px-2.5 py-2">Material</th>
                <th className="px-2.5 py-2 text-center">Cant.</th>
                <th className="px-2.5 py-2">Estado</th>
                {!compact && <th className="px-2.5 py-2">Observación de campo</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {breakdown.partes.map((part) => {
                const rec = itemRecords[part.itemNum] ?? { status: 'pendiente' as const, nota: '' };
                const isActive = part.itemNum === activePartNum;
                return (
                  <tr
                    key={part.itemNum}
                    onClick={() => setActivePartNum(part.itemNum)}
                    className={`cursor-pointer transition-colors ${
                      isActive ? 'bg-sky-50/70' : 'hover:bg-slate-50/70'
                    }`}
                  >
                    <td className="px-2.5 py-2 text-center font-mono font-bold text-[#0F3D56] tabular-nums">
                      {part.itemNum}
                    </td>
                    <td className="px-2.5 py-2">
                      <div className="font-semibold text-slate-900">{part.nombre}</div>
                      {compact && (
                        <div className="text-[10.5px] text-slate-500">{part.funcion}</div>
                      )}
                    </td>
                    {!compact && (
                      <td className="px-2.5 py-2 text-slate-600">{part.funcion}</td>
                    )}
                    <td className="px-2.5 py-2 text-slate-700">{part.material}</td>
                    <td className="px-2.5 py-2 text-center font-mono text-slate-700 tabular-nums whitespace-nowrap">
                      {part.cantidadEquipo}
                    </td>
                    <td className="px-2.5 py-2">
                      <select
                        value={rec.status}
                        onClick={(e) => e.stopPropagation()}
                        onChange={(e) =>
                          onUpdatePart(item.codigo, part.itemNum, {
                            status: e.target.value as PartInspectionStatus,
                          })
                        }
                        className="rounded border border-slate-300 bg-white px-2 py-1 text-[11px] font-medium text-slate-800 focus:border-[#0F3D56] focus:outline-none"
                        aria-label={`Estado parte ${part.itemNum} ${part.nombre}`}
                      >
                        {(Object.keys(PART_STATUS_LABELS) as PartInspectionStatus[]).map((st) => (
                          <option key={st} value={st}>
                            {PART_STATUS_LABELS[st]}
                          </option>
                        ))}
                      </select>
                    </td>
                    {!compact && (
                      <td className="px-2.5 py-2">
                        <input
                          type="text"
                          value={rec.nota}
                          onClick={(e) => e.stopPropagation()}
                          onChange={(e) =>
                            onUpdatePart(item.codigo, part.itemNum, { nota: e.target.value })
                          }
                          placeholder={part.accionTipica}
                          className="w-44 rounded border border-slate-200 px-2 py-1 text-[11px] text-slate-800 focus:border-[#0F3D56] focus:outline-none"
                        />
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
