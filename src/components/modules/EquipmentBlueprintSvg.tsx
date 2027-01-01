import { CatalogEquipmentItem } from '../../data/valvesFlangesCatalogData';

interface EquipmentBlueprintSvgProps {
  item: CatalogEquipmentItem;
}

const DIM_COLOR = '#0F3D56';
const STEEL_FILL = '#E2E8F0';
const STEEL_STROKE = '#334155';
const ACCENT_ORANGE = '#D97706';
const PTFE_FILL = '#F8FAFC';

function ArrowDefs() {
  return (
    <defs>
      <marker id="dimArrowStart" markerWidth="6" markerHeight="6" refX="1" refY="3" orient="auto">
        <path d="M6,0 L0,3 L6,6" fill="none" stroke={DIM_COLOR} strokeWidth="1" />
      </marker>
      <marker id="dimArrowEnd" markerWidth="6" markerHeight="6" refX="5" refY="3" orient="auto">
        <path d="M0,0 L6,3 L0,6" fill="none" stroke={DIM_COLOR} strokeWidth="1" />
      </marker>
      <marker id="flowArrow" markerWidth="7" markerHeight="7" refX="6" refY="3.5" orient="auto">
        <path d="M0,0 L7,3.5 L0,7 z" fill="#DC2626" />
      </marker>
    </defs>
  );
}

export function EquipmentBlueprintSvg({ item }: EquipmentBlueprintSvgProps) {
  const dim1 = item.dimensiones[0];
  const dim2 = item.dimensiones[1];
  const dim3 = item.dimensiones[2];
  const dim4 = item.dimensiones[3];

  return (
    <div className="w-full rounded-lg border border-slate-200 bg-[#F8FAFC] p-3">
      <div className="mb-1.5 flex items-center justify-between text-[11px] font-medium text-slate-600">
        <span>Plano Técnico Acotado — Partida {item.codigo}</span>
        <span className="font-mono tabular-nums text-slate-500">{item.nps} · {item.clase}</span>
      </div>
      <svg
        viewBox="0 0 560 300"
        className="h-auto w-full"
        role="img"
        aria-label={`Plano dimensional de ${item.nombre}`}
      >
        <ArrowDefs />
        {/* Light engineering drafting grid */}
        <g stroke="#E2E8F0" strokeWidth="0.6">
          {Array.from({ length: 14 }, (_, i) => (
            <line key={`v-${i}`} x1={40 * (i + 1)} y1={0} x2={40 * (i + 1)} y2={300} />
          ))}
          {Array.from({ length: 7 }, (_, i) => (
            <line key={`h-${i}`} x1={0} y1={40 * (i + 1)} x2={560} y2={40 * (i + 1)} />
          ))}
        </g>

        {item.blueprintKind === 'gate_valve' && (
          <g>
            {/* Centerlines */}
            <line x1={80} y1={175} x2={480} y2={175} stroke="#94A3B8" strokeWidth="1" strokeDasharray="8 4 2 4" />
            <line x1={280} y1={28} x2={280} y2={252} stroke="#94A3B8" strokeWidth="1" strokeDasharray="8 4 2 4" />
            {/* Left & Right flanges */}
            <rect x={120} y={108} width={28} height={134} rx={2} fill={STEEL_FILL} stroke={STEEL_STROKE} strokeWidth="2" />
            <rect x={412} y={108} width={28} height={134} rx={2} fill={STEEL_FILL} stroke={STEEL_STROKE} strokeWidth="2" />
            {/* Raised faces */}
            <rect x={115} y={128} width={5} height={94} fill="#CBD5E1" stroke={STEEL_STROKE} strokeWidth="1.2" />
            <rect x={440} y={128} width={5} height={94} fill="#CBD5E1" stroke={STEEL_STROKE} strokeWidth="1.2" />
            {/* Body */}
            <path d="M148 136 L220 136 L236 105 L324 105 L340 136 L412 136 L412 214 L340 214 L322 232 L238 232 L220 214 L148 214 Z" fill="#CBD5E1" stroke={STEEL_STROKE} strokeWidth="2" />
            {/* Bolted bonnet */}
            <rect x={228} y={91} width={104} height={14} rx={2} fill={STEEL_FILL} stroke={STEEL_STROKE} strokeWidth="1.8" />
            <rect x={238} y={76} width={84} height={15} fill="#CBD5E1" stroke={STEEL_STROKE} strokeWidth="1.8" />
            {/* Yoke & stem */}
            <path d="M254 76 L262 42 L298 42 L306 76" fill="none" stroke={STEEL_STROKE} strokeWidth="4" />
            <rect x={274} y={24} width={12} height={66} fill="#94A3B8" stroke={STEEL_STROKE} strokeWidth="1.2" />
            {/* Handwheel */}
            <rect x={216} y={36} width={128} height={9} rx={4} fill="#1E293B" />
            {/* Bolt holes indicator */}
            <circle cx={134} cy={120} r={4} fill="#F8FAFC" stroke={STEEL_STROKE} strokeWidth="1" />
            <circle cx={134} cy={230} r={4} fill="#F8FAFC" stroke={STEEL_STROKE} strokeWidth="1" />
            <circle cx={426} cy={120} r={4} fill="#F8FAFC" stroke={STEEL_STROKE} strokeWidth="1" />
            <circle cx={426} cy={230} r={4} fill="#F8FAFC" stroke={STEEL_STROKE} strokeWidth="1" />
            {/* Face-to-face dimension A */}
            <line x1={115} y1={270} x2={445} y2={270} stroke={DIM_COLOR} strokeWidth="1.5" markerStart="url(#dimArrowStart)" markerEnd="url(#dimArrowEnd)" />
            <line x1={115} y1={226} x2={115} y2={280} stroke={DIM_COLOR} strokeWidth="0.9" />
            <line x1={445} y1={226} x2={445} y2={280} stroke={DIM_COLOR} strokeWidth="0.9" />
            <text x={280} y={264} textAnchor="middle" fontSize="12" fontWeight="700" fill={DIM_COLOR} fontFamily="monospace">
              Cara a cara: {dim2?.valorIn ?? ''} ({dim2?.valorMm ?? ''})
            </text>
            {/* Flange OD dimension */}
            <line x1={82} y1={108} x2={82} y2={242} stroke={DIM_COLOR} strokeWidth="1.5" markerStart="url(#dimArrowStart)" markerEnd="url(#dimArrowEnd)" />
            <line x1={74} y1={108} x2={116} y2={108} stroke={DIM_COLOR} strokeWidth="0.9" />
            <line x1={74} y1={242} x2={116} y2={242} stroke={DIM_COLOR} strokeWidth="0.9" />
            <text x={74} y={176} textAnchor="end" fontSize="11" fontWeight="700" fill={DIM_COLOR} fontFamily="monospace">
              OD {dim3?.valorIn ?? ''}
            </text>
            {/* Height callout */}
            <line x1={488} y1={36} x2={488} y2={232} stroke={DIM_COLOR} strokeWidth="1.5" markerStart="url(#dimArrowStart)" markerEnd="url(#dimArrowEnd)" />
            <line x1={346} y1={36} x2={498} y2={36} stroke={DIM_COLOR} strokeWidth="0.9" />
            <line x1={328} y1={232} x2={498} y2={232} stroke={DIM_COLOR} strokeWidth="0.9" />
            <text x={494} y={136} fontSize="10.5" fontWeight="700" fill={DIM_COLOR} fontFamily="monospace">
              H {item.dimensiones[4]?.valorIn ?? ''}
            </text>
            <text x={280} y={180} textAnchor="middle" fontSize="11" fontWeight="700" fill="#1E293B" fontFamily="monospace">
              OS&amp;Y · {item.nps}
            </text>
          </g>
        )}

        {item.blueprintKind === 'ball_valve' && (
          <g>
            <line x1={65} y1={170} x2={495} y2={170} stroke="#94A3B8" strokeWidth="1" strokeDasharray="8 4 2 4" />
            <line x1={260} y1={52} x2={260} y2={248} stroke="#94A3B8" strokeWidth="1" strokeDasharray="8 4 2 4" />
            {/* Flanges */}
            <rect x={115} y={108} width={26} height={124} rx={2} fill={STEEL_FILL} stroke={STEEL_STROKE} strokeWidth="2" />
            <rect x={399} y={108} width={26} height={124} rx={2} fill={STEEL_FILL} stroke={STEEL_STROKE} strokeWidth="2" />
            {/* Body */}
            <rect x={141} y={132} width={258} height={76} fill="#CBD5E1" stroke={STEEL_STROKE} strokeWidth="2" />
            <ellipse cx={260} cy={170} rx={58} ry={58} fill={STEEL_FILL} stroke={STEEL_STROKE} strokeWidth="2" />
            {/* Ball inside cutaway */}
            <circle cx={260} cy={170} r={34} fill="#F1F5F9" stroke={DIM_COLOR} strokeWidth="1.8" />
            <rect x={228} y={148} width={64} height={44} fill="#FFFFFF" stroke="#64748B" strokeDasharray="3 3" strokeWidth="1" />
            {/* Stem & Lever */}
            <rect x={251} y={84} width={18} height={28} fill="#94A3B8" stroke={STEEL_STROKE} strokeWidth="1.6" />
            <rect x={242} y={76} width={175} height={12} rx={3} fill="#DC2626" stroke="#7F1D1D" strokeWidth="1.4" />
            <text x={335} y={66} textAnchor="middle" fontSize="10" fontWeight="600" fill="#7F1D1D" fontFamily="monospace">
              Palanca ¼ vuelta (API 607)
            </text>
            {/* Dimension A */}
            <line x1={115} y1={266} x2={425} y2={266} stroke={DIM_COLOR} strokeWidth="1.5" markerStart="url(#dimArrowStart)" markerEnd="url(#dimArrowEnd)" />
            <line x1={115} y1={234} x2={115} y2={276} stroke={DIM_COLOR} strokeWidth="0.9" />
            <line x1={425} y1={234} x2={425} y2={276} stroke={DIM_COLOR} strokeWidth="0.9" />
            <text x={270} y={260} textAnchor="middle" fontSize="11.5" fontWeight="700" fill={DIM_COLOR} fontFamily="monospace">
              Cara a cara: {dim2?.valorIn ?? ''} ({dim2?.valorMm ?? ''} mm)
            </text>
            <line x1={82} y1={108} x2={82} y2={232} stroke={DIM_COLOR} strokeWidth="1.5" markerStart="url(#dimArrowStart)" markerEnd="url(#dimArrowEnd)" />
            <text x={74} y={173} textAnchor="end" fontSize="11" fontWeight="700" fill={DIM_COLOR} fontFamily="monospace">
              OD {dim3?.valorIn ?? ''}
            </text>
            <text x={260} y={174} textAnchor="middle" fontSize="10.5" fontWeight="700" fill={DIM_COLOR} fontFamily="monospace">
              Paso total
            </text>
          </g>
        )}

        {item.blueprintKind === 'check_valve' && (
          <g>
            <line x1={65} y1={172} x2={495} y2={172} stroke="#94A3B8" strokeWidth="1" strokeDasharray="8 4 2 4" />
            {/* Flanges */}
            <rect x={108} y={110} width={26} height={124} rx={2} fill={STEEL_FILL} stroke={STEEL_STROKE} strokeWidth="2" />
            <rect x={426} y={110} width={26} height={124} rx={2} fill={STEEL_FILL} stroke={STEEL_STROKE} strokeWidth="2" />
            {/* Body */}
            <path d="M134 136 L195 136 L216 96 L344 96 L365 136 L426 136 L426 208 L360 208 L325 234 L235 234 L200 208 L134 208 Z" fill="#CBD5E1" stroke={STEEL_STROKE} strokeWidth="2" />
            {/* Bolted cover */}
            <rect x={208} y={82} width={144} height={14} rx={2} fill={STEEL_FILL} stroke={STEEL_STROKE} strokeWidth="1.8" />
            <rect x={218} y={70} width={124} height={12} rx={2} fill="#CBD5E1" stroke={STEEL_STROKE} strokeWidth="1.6" />
            {/* Swing disc inside */}
            <circle cx={265} cy={122} r={5} fill={DIM_COLOR} />
            <line x1={265} y1={122} x2={315} y2={178} stroke={ACCENT_ORANGE} strokeWidth="5" strokeLinecap="round" />
            <line x1={206} y1={172} x2={266} y2={172} stroke="#DC2626" strokeWidth="2.5" markerEnd="url(#flowArrow)" />
            <text x={280} y={208} textAnchor="middle" fontSize="10.5" fontWeight="700" fill="#1E293B" fontFamily="monospace">
              FLUJO →
            </text>
            {/* Dimension A */}
            <line x1={108} y1={268} x2={452} y2={268} stroke={DIM_COLOR} strokeWidth="1.5" markerStart="url(#dimArrowStart)" markerEnd="url(#dimArrowEnd)" />
            <text x={280} y={261} textAnchor="middle" fontSize="12" fontWeight="700" fill={DIM_COLOR} fontFamily="monospace">
              Cara a cara: {dim2?.valorIn ?? ''} ({dim2?.valorMm ?? ''})
            </text>
            <text x={78} y={175} textAnchor="end" fontSize="11" fontWeight="700" fill={DIM_COLOR} fontFamily="monospace">
              OD {dim3?.valorIn ?? ''}
            </text>
          </g>
        )}

        {item.blueprintKind === 'relief_valve' && (
          <g>
            <line x1={270} y1={24} x2={270} y2={262} stroke="#94A3B8" strokeWidth="1" strokeDasharray="8 4 2 4" />
            {/* Inlet socket bottom */}
            <rect x={238} y={206} width={64} height={44} fill={STEEL_FILL} stroke={STEEL_STROKE} strokeWidth="2" />
            {/* Body */}
            <path d="M222 146 L318 146 L318 206 L222 206 Z" fill="#CBD5E1" stroke={STEEL_STROKE} strokeWidth="2" />
            {/* Side outlet */}
            <rect x={318} y={156} width={52} height={40} fill={STEEL_FILL} stroke={STEEL_STROKE} strokeWidth="2" />
            {/* Bonnet + spring */}
            <rect x={232} y={76} width={76} height={70} rx={3} fill={STEEL_FILL} stroke={STEEL_STROKE} strokeWidth="2" />
            <path d="M248 92 L292 100 L248 110 L292 120 L248 130 L292 138" fill="none" stroke={ACCENT_ORANGE} strokeWidth="2.8" />
            {/* Cap + Lifting lever */}
            <rect x={246} y={42} width={48} height={34} rx={4} fill="#CBD5E1" stroke={STEEL_STROKE} strokeWidth="1.8" />
            <path d="M294 52 L344 58 L352 106" fill="none" stroke="#1E293B" strokeWidth="4" strokeLinecap="round" />
            {/* Arrows */}
            <line x1={270} y1={282} x2={270} y2={252} stroke="#DC2626" strokeWidth="2.5" markerEnd="url(#flowArrow)" />
            <line x1={374} y1={176} x2={414} y2={176} stroke="#DC2626" strokeWidth="2.5" markerEnd="url(#flowArrow)" />
            <text x={422} y={180} fontSize="11" fontWeight="700" fill="#DC2626" fontFamily="monospace">Descarga Ø 1"</text>
            <text x={270} y={295} textAnchor="middle" fontSize="11" fontWeight="700" fill="#DC2626" fontFamily="monospace">Entrada Ø 1" SW</text>
            <text x={115} y={115} fontSize="11.5" fontWeight="700" fill={DIM_COLOR} fontFamily="monospace">Set: 225 psig</text>
            <text x={115} y={134} fontSize="10.5" fill="#475569" fontFamily="monospace">Rango: 50–300 psi</text>
            <text x={115} y={152} fontSize="10.5" fill="#475569" fontFamily="monospace">{item.clase}</text>
            {/* Height H */}
            <line x1={460} y1={42} x2={460} y2={250} stroke={DIM_COLOR} strokeWidth="1.5" markerStart="url(#dimArrowStart)" markerEnd="url(#dimArrowEnd)" />
            <text x={468} y={145} fontSize="11" fontWeight="700" fill={DIM_COLOR} fontFamily="monospace">H ≈ {item.dimensiones[4]?.valorIn ?? '11.5"'}</text>
          </g>
        )}

        {item.blueprintKind === 'rupture_disc' && (
          <g>
            {/* Left flange, Holder, Disc, Right flange */}
            <line x1={60} y1={148} x2={500} y2={148} stroke="#94A3B8" strokeWidth="1" strokeDasharray="8 4 2 4" />
            <rect x={100} y={66} width={34} height={164} rx={2} fill={STEEL_FILL} stroke={STEEL_STROKE} strokeWidth="2" />
            <rect x={426} y={66} width={34} height={164} rx={2} fill={STEEL_FILL} stroke={STEEL_STROKE} strokeWidth="2" />
            {/* Gaskets */}
            <rect x={136} y={96} width={8} height={104} fill="#334155" />
            <rect x={416} y={96} width={8} height={104} fill="#334155" />
            {/* Holder Inlet & Outlet rings */}
            <rect x={150} y={76} width={114} height={144} rx={3} fill="#CBD5E1" stroke={STEEL_STROKE} strokeWidth="2" />
            <rect x={296} y={76} width={114} height={144} rx={3} fill="#CBD5E1" stroke={STEEL_STROKE} strokeWidth="2" />
            {/* Bore cutouts */}
            <rect x={150} y={108} width={114} height={80} fill="#FFFFFF" stroke="#94A3B8" strokeWidth="1" />
            <rect x={296} y={108} width={114} height={80} fill="#FFFFFF" stroke="#94A3B8" strokeWidth="1" />
            {/* Rupture disc dome */}
            <path d="M278 100 Q306 148 278 196" fill="none" stroke="#DC2626" strokeWidth="4" />
            <line x1={278} y1={100} x2={278} y2={50} stroke="#DC2626" strokeWidth="2" />
            <rect x={266} y={32} width={68} height={20} rx={2} fill="#FEF3C7" stroke={ACCENT_ORANGE} strokeWidth="1.2" />
            <text x={300} y={46} textAnchor="middle" fontSize="9.5" fontWeight="700" fill="#92400E" fontFamily="monospace">TAG →</text>
            {/* Long stud bolts */}
            <rect x={92} y={78} width={376} height={8} fill="#475569" />
            <rect x={92} y={210} width={376} height={8} fill="#475569" />
            <line x1={180} y1={148} x2={252} y2={148} stroke="#DC2626" strokeWidth="2.5" markerEnd="url(#flowArrow)" />
            {/* Dimensions */}
            <line x1={150} y1={258} x2={410} y2={258} stroke={DIM_COLOR} strokeWidth="1.5" markerStart="url(#dimArrowStart)" markerEnd="url(#dimArrowEnd)" />
            <text x={280} y={251} textAnchor="middle" fontSize="11.5" fontWeight="700" fill={DIM_COLOR} fontFamily="monospace">
              Altura H: 2.0"–4-1/16" (51–103 mm) · Espárragos extra largos
            </text>
            <text x={280} y={282} textAnchor="middle" fontSize="11" fontWeight="700" fill="#DC2626" fontFamily="monospace">
              Ruptura calibrada: 19–23 psig @ 72 °F · Ø 8" Clase 150 RF
            </text>
          </g>
        )}

        {item.blueprintKind === 'cathodic_kit' && (
          <g>
            {/* Exploded stack: steel washer, G10 washer, flange L, G10 sleeve, Type E gasket + PTFE seal, flange R, G10 washer, steel washer */}
            <line x1={55} y1={140} x2={505} y2={140} stroke="#94A3B8" strokeWidth="1" strokeDasharray="6 4" />
            <rect x={145} y={62} width={32} height={156} rx={2} fill={STEEL_FILL} stroke={STEEL_STROKE} strokeWidth="1.8" />
            <rect x={383} y={62} width={32} height={156} rx={2} fill={STEEL_FILL} stroke={STEEL_STROKE} strokeWidth="1.8" />
            {/* Type E Full Face G10 gasket */}
            <rect x={264} y={62} width={32} height={156} rx={2} fill="#84A98C" stroke="#2F3E46" strokeWidth="1.8" />
            {/* PTFE inner seal */}
            <rect x={269} y={102} width={22} height={76} fill={PTFE_FILL} stroke={DIM_COLOR} strokeWidth="1.5" />
            {/* G10 sleeves */}
            <rect x={178} y={76} width={204} height={14} rx={2} fill="#D97706" fillOpacity="0.85" stroke="#92400E" strokeWidth="1.2" />
            {/* Stud bolt through sleeve */}
            <rect x={92} y={79} width={376} height={8} fill="#334155" />
            {/* Insulating + metal washers */}
            <rect x={132} y={68} width={10} height={30} fill="#D97706" stroke="#92400E" strokeWidth="1" />
            <rect x={118} y={68} width={10} height={30} fill="#94A3B8" stroke={STEEL_STROKE} strokeWidth="1" />
            <rect x={418} y={68} width={10} height={30} fill="#D97706" stroke="#92400E" strokeWidth="1" />
            <rect x={432} y={68} width={10} height={30} fill="#94A3B8" stroke={STEEL_STROKE} strokeWidth="1" />
            {/* Callout labels */}
            <text x={280} y={42} textAnchor="middle" fontSize="11" fontWeight="700" fill={DIM_COLOR} fontFamily="monospace">
              Empacadura Tipo E G10 (1/8") + Sello PTFE
            </text>
            <line x1={280} y1={46} x2={280} y2={62} stroke={DIM_COLOR} strokeWidth="1" />
            <text x={280} y={248} textAnchor="middle" fontSize="11" fontWeight="700" fill="#92400E" fontFamily="monospace">
              Camisa aislante 1/32" + 2 arandelas G10 (1/8") + 2 metálicas (1/8") por perno
            </text>
            <text x={280} y={274} textAnchor="middle" fontSize="11" fill={DIM_COLOR} fontFamily="monospace">
              {item.nps} · OD {dim1?.valorIn ?? ''} ({dim1?.valorMm ?? ''} mm) · BCD {dim2?.valorIn ?? ''} · {dim3?.valorIn ?? ''}
            </text>
          </g>
        )}

        {item.blueprintKind === 'spiral_gasket' && (
          <g>
            {/* Concentric rings view */}
            <circle cx={200} cy={150} r={108} fill="#CBD5E1" stroke={STEEL_STROKE} strokeWidth="2" />
            <circle cx={200} cy={150} r={82} fill="#334155" stroke="#0F172A" strokeWidth="1.5" />
            <circle cx={200} cy={150} r={76} fill="none" stroke="#94A3B8" strokeWidth="1" strokeDasharray="3 2" />
            <circle cx={200} cy={150} r={62} fill={STEEL_FILL} stroke={STEEL_STROKE} strokeWidth="1.6" />
            <circle cx={200} cy={150} r={48} fill="#FFFFFF" stroke={STEEL_STROKE} strokeWidth="1.5" />
            {/* Dimension legend on right */}
            <text x={346} y={76} fontSize="12" fontWeight="700" fill={DIM_COLOR} fontFamily="monospace">ASME B16.20 · {item.nps}</text>
            <text x={346} y={108} fontSize="11" fill="#1E293B" fontFamily="monospace">d1 (ID interno): {dim1?.valorMm ?? ''}</text>
            <text x={346} y={132} fontSize="11" fill="#1E293B" fontFamily="monospace">d2 (ID devanado): {dim2?.valorMm ?? ''}</text>
            <text x={346} y={156} fontSize="11" fill="#1E293B" fontFamily="monospace">d3 (OD devanado): {dim3?.valorMm ?? ''}</text>
            <text x={346} y={180} fontSize="11" fill="#1E293B" fontFamily="monospace">d4 (OD centrador): {dim4?.valorMm ?? ''}</text>
            <text x={346} y={208} fontSize="10.5" fill="#475569" fontFamily="monospace">Anillo: 3.0–3.3 mm (1/8")</text>
            <text x={346} y={228} fontSize="10.5" fill="#475569" fontFamily="monospace">Devanado libre: 4.45 mm</text>
            <text x={200} y={282} textAnchor="middle" fontSize="11" fontWeight="700" fill={DIM_COLOR} fontFamily="monospace">
              AISI 304L + Grafito flexible
            </text>
          </g>
        )}

        {item.blueprintKind === 'fiber_gasket' && (
          <g>
            {/* Manhole ring gasket */}
            <circle cx={200} cy={150} r={112} fill="#475569" stroke="#1E293B" strokeWidth="2" />
            <circle cx={200} cy={150} r={78} fill="#FFFFFF" stroke="#1E293B" strokeWidth="2" />
            <circle cx={200} cy={150} r={120} fill="none" stroke={DIM_COLOR} strokeWidth="1" strokeDasharray="6 4" />
            {/* Dimension text */}
            <text x={346} y={84} fontSize="12" fontWeight="700" fill={DIM_COLOR} fontFamily="monospace">API 650 · {item.nps}</text>
            <text x={346} y={114} fontSize="11" fill="#1E293B" fontFamily="monospace">ID: {dim1?.valorIn ?? ''} ({dim1?.valorMm ?? ''})</text>
            <text x={346} y={140} fontSize="11" fill="#1E293B" fontFamily="monospace">OD: {dim2?.valorIn ?? ''} ({dim2?.valorMm ?? ''})</text>
            <text x={346} y={166} fontSize="11" fill="#1E293B" fontFamily="monospace">Espesor: 1/8" (3.2 mm)</text>
            <text x={346} y={192} fontSize="11" fill="#1E293B" fontFamily="monospace">BCD ref.: {dim4?.valorIn ?? ''}</text>
            <text x={346} y={218} fontSize="10.5" fill="#475569" fontFamily="monospace">{dim4?.nota ?? ''}</text>
            <text x={200} y={284} textAnchor="middle" fontSize="11" fontWeight="700" fill={DIM_COLOR} fontFamily="monospace">
              Fibra aramida / NBR sin asbesto
            </text>
          </g>
        )}

        {(item.blueprintKind === 'stud_bolt' || item.blueprintKind === 'hex_bolt') && (
          <g>
            {/* Bolt shaft */}
            {item.blueprintKind === 'hex_bolt' && (
              <rect x={92} y={108} width={38} height={84} rx={3} fill="#334155" stroke="#0F172A" strokeWidth="2" />
            )}
            <rect x={130} y={128} width={300} height={44} rx={2} fill="#475569" stroke="#1E293B" strokeWidth="2" />
            {/* Thread hatching */}
            <g stroke="#94A3B8" strokeWidth="1.2">
              {Array.from({ length: 26 }, (_, i) => (
                <line key={i} x1={138 + i * 11} y1={129} x2={132 + i * 11} y2={171} />
              ))}
            </g>
            {/* Nuts */}
            {item.blueprintKind === 'stud_bolt' && (
              <rect x={136} y={108} width={36} height={84} rx={3} fill={STEEL_FILL} stroke={STEEL_STROKE} strokeWidth="2" />
            )}
            <rect x={388} y={108} width={36} height={84} rx={3} fill={STEEL_FILL} stroke={STEEL_STROKE} strokeWidth="2" />
            <text x={154} y={154} textAnchor="middle" fontSize="10" fontWeight="700" fill="#1E293B" fontFamily="monospace">
              {item.blueprintKind === 'stud_bolt' ? '2H' : 'B7'}
            </text>
            <text x={406} y={154} textAnchor="middle" fontSize="10" fontWeight="700" fill="#1E293B" fontFamily="monospace">2H</text>
            {/* Length L dimension */}
            <line x1={130} y1={232} x2={430} y2={232} stroke={DIM_COLOR} strokeWidth="1.5" markerStart="url(#dimArrowStart)" markerEnd="url(#dimArrowEnd)" />
            <line x1={130} y1={178} x2={130} y2={242} stroke={DIM_COLOR} strokeWidth="0.9" />
            <line x1={430} y1={178} x2={430} y2={242} stroke={DIM_COLOR} strokeWidth="0.9" />
            <text x={280} y={224} textAnchor="middle" fontSize="12" fontWeight="700" fill={DIM_COLOR} fontFamily="monospace">
              L = {dim2?.valorIn ?? ''} ({dim2?.valorMm ?? ''})
            </text>
            {/* Diameter callout */}
            <text x={280} y={84} textAnchor="middle" fontSize="12" fontWeight="700" fill={DIM_COLOR} fontFamily="monospace">
              {dim1?.valorIn ?? ''} · {dim1?.valorMm ?? ''}
            </text>
            <text x={280} y={268} textAnchor="middle" fontSize="11" fill="#475569" fontFamily="monospace">
              ASTM A193 Gr. B7 / Tuerca pesada ASTM A194 Gr. 2H · Torque: {item.torqueRef ?? 'PCC-1'}
            </text>
          </g>
        )}
      </svg>
    </div>
  );
}
