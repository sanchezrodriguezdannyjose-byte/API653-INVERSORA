import {
  ChangeEvent,
  PointerEvent,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  Archive,
  Check,
  Eraser,
  FileDown,
  FileText,
  FolderPlus,
  ImagePlus,
  Loader2,
  Maximize2,
  PenLine,
  Printer,
  RotateCcw,
  RotateCw,
  Save,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  LIBRO_OBRAS_COLUMN_RATIOS,
  LIBRO_OBRAS_TOTAL_BODY_ROWS,
  LibroObrasCustomWatermarkSlot,
  LibroObrasRecord,
  LibroObrasWatermarksConfig,
  WatermarkRotationDeg,
  buildLibroObrasDocxFilename,
  buildLibroObrasPdfFilename,
  buildLibroObrasWatermarkDataUrl,
  createBlankLibroObrasRecord,
  formatLibroDateBox,
  loadLibroObrasRecords,
  loadLibroObrasWatermarksConfig,
  normalizeWatermarkImageFileToPng,
  readSignatureFileAsDataUrl,
  saveLibroObrasRecords,
  saveLibroObrasWatermarksConfig,
  splitTextIntoLines,
} from '../../utils/libroObrasData';
import {
  buildLibroObrasDocxBlob,
  buildLibroObrasPdfBlob,
} from '../../utils/libroObrasExports';
import {
  ArchiveFileRecord,
  generateUniqueArchiveId,
  loadLocalArchiveFiles,
  loadLocalArchiveFolders,
  saveLocalArchiveBlob,
  saveLocalArchiveFiles,
} from '../../utils/archiveStorage';

type SignatureSlot = 'contratista' | 'inspector' | 'residente';

const TANK_TAG_OPTIONS = [
  'General',
  'T-23-01',
  'T-23-02',
  'T-23-03',
  'T-23-04',
  'T-23-05',
  'T-23-06',
  'T-23-07',
  'T-23-08',
];

const WEATHER_SUGGESTIONS = [
  'Soleado',
  'Parcialmente nublado',
  'Nublado',
  'Llovizna',
  'Lluvia',
  'Despejado',
];

function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}

function nextSequentialFolio(records: LibroObrasRecord[]): string {
  const numericFolios = records
    .map((r) => parseInt((r.folioNumero || '').replace(/\D/g, ''), 10))
    .filter((n) => Number.isFinite(n) && n > 0);
  if (numericFolios.length === 0) return '32';
  return String(Math.max(...numericFolios) + 1);
}

interface SheetPreviewProps {
  record: LibroObrasRecord;
  watermarkUrl: string;
  watermarksConfig: LibroObrasWatermarksConfig;
  compactScale?: boolean;
}

/**
 * Pure 100%-identical HTML/CSS sheet preview matching IMG_20261202_215052_206_b379aee3.jpg
 * (US Letter Landscape: 11 × 8.5 aspect ratio, Times New Roman serif, rotated left folio,
 * dual institutional CIV + Fundación Juan José Aguerrevere watermarks blended cleanly over
 * light-gray header tints and white ruled cells).
 */
function LibroObrasExactSheet({
  record,
  watermarkUrl,
  watermarksConfig,
  compactScale,
}: SheetPreviewProps) {
  const persLines = splitTextIntoLines(record.movimientoPersonal);
  const inspLines = splitTextIntoLines(record.personalInspeccion);
  const maqLines = splitTextIntoLines(record.maquinariaEquipo);
  const laborLines = splitTextIntoLines(record.descripcionLabor);
  const obsLines = splitTextIntoLines(record.observaciones);
  const ccLines = splitTextIntoLines(record.controlCalidad);
  const revLines = splitTextIntoLines(record.revisadoPor);
  const summaryLines = splitTextIntoLines(record.resumenPartida);

  const topDateStr = formatLibroDateBox(record.fechaObra);
  const bottomDateStr = formatLibroDateBox(record.fechaFirma);

  const col1Pct = `${(LIBRO_OBRAS_COLUMN_RATIOS.col1 * 100).toFixed(2)}%`;
  const col2Pct = `${(LIBRO_OBRAS_COLUMN_RATIOS.col2 * 100).toFixed(2)}%`;
  const col3Pct = `${(LIBRO_OBRAS_COLUMN_RATIOS.col3 * 100).toFixed(2)}%`;
  const col3HalfPct = `${((LIBRO_OBRAS_COLUMN_RATIOS.col3 * 100) / 2).toFixed(2)}%`;

  const contratistaMeta = [
    record.contratistaNombre.trim(),
    record.contratistaCi.trim() ? `C.I. ${record.contratistaCi.trim()}` : '',
  ]
    .filter(Boolean)
    .join(' — ');

  const inspectorMeta = [
    record.inspectorNombre.trim(),
    record.inspectorCiv.trim() ? `C.I.V. ${record.inspectorCiv.trim()}` : '',
  ]
    .filter(Boolean)
    .join(' | ');

  const residenteMeta = [
    record.residenteNombre.trim(),
    record.residenteCiv.trim() ? `C.I.V. ${record.residenteCiv.trim()}` : '',
  ]
    .filter(Boolean)
    .join(' | ');

  return (
    <article
      style={{
        fontFamily: '"Times New Roman", Times, Georgia, serif',
        aspectRatio: '11 / 8.5',
      }}
      className={`relative mx-auto flex w-full flex-col justify-between bg-white text-[#111827] shadow-md print:m-0 print:max-w-none print:shadow-none ${
        compactScale
          ? 'min-w-[780px] max-w-[1040px] pl-10 pr-5 pt-4 pb-3'
          : 'min-w-[820px] max-w-[1120px] pl-12 pr-6 pt-5 pb-3.5'
      }`}
    >
      {/* Left Vertical Rotated Folio Number (e.g. "32") */}
      {(record.folioNumero || '').trim() && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute left-2 top-[53%] -translate-y-1/2 select-none text-[15px] font-bold tracking-wider text-[#111827]"
          style={{ writingMode: 'vertical-rl' }}
        >
          {record.folioNumero}
        </div>
      )}

      {/* TOP HEADER: XVI. CONTROL DIARIO DE OBRA   +   Fecha: [       ] */}
      <div className="mb-1.5 flex items-end justify-between gap-4">
        <h2 className="text-[17px] font-bold leading-none tracking-[0.02em] text-[#111827]">
          XVI. CONTROL DIARIO DE OBRA
        </h2>
        <div className="flex items-center gap-2">
          <span className="text-[13px] font-bold leading-none">Fecha:</span>
          <div className="flex h-[26px] w-[158px] items-center justify-center border-[2px] border-[#111827] bg-white px-2 text-[13px] tabular-nums tracking-wide">
            {topDateStr || '\u00A0'}
          </div>
        </div>
      </div>

      {/* MAIN TABLE CONTAINER (holds layered watermark cleanly underneath text & rules) */}
      <div className="relative flex-1 border-[2px] border-[#111827] bg-white">
        {/* Background Table Layer (Vector Base + Optional Custom CIV & Fundación J.J.A. Images) */}
        {record.mostrarMarcasDeAgua && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-[2%] z-10 h-[81%] w-full overflow-hidden select-none"
          >
            {(!watermarksConfig.civ.dataUrl ||
              !watermarksConfig.fjja.dataUrl ||
              watermarksConfig.showCenterStrip) && (
              <img
                src={watermarkUrl}
                alt=""
                className="absolute inset-0 h-full w-full object-fill mix-blend-multiply"
              />
            )}

            {watermarksConfig.civ.dataUrl && (
              <img
                src={watermarksConfig.civ.dataUrl}
                alt=""
                className="absolute object-contain mix-blend-multiply"
                style={{
                  left: `${((232 + (watermarksConfig.civ.offsetX || 0)) / 1000) * 100}%`,
                  top: `${((340 + (watermarksConfig.civ.offsetY || 0)) / 680) * 100}%`,
                  width: `${((440 * (watermarksConfig.civ.scale || 1)) / 1000) * 100}%`,
                  opacity: record.opacidadMarcaAgua,
                  transform: `translate(-50%, -50%) rotate(${watermarksConfig.civ.rotationDeg || 0}deg)`,
                }}
              />
            )}

            {watermarksConfig.fjja.dataUrl && (
              <img
                src={watermarksConfig.fjja.dataUrl}
                alt=""
                className="absolute object-contain mix-blend-multiply"
                style={{
                  left: `${((805 + (watermarksConfig.fjja.offsetX || 0)) / 1000) * 100}%`,
                  top: `${((360 + (watermarksConfig.fjja.offsetY || 0)) / 680) * 100}%`,
                  width: `${((390 * (watermarksConfig.fjja.scale || 1)) / 1000) * 100}%`,
                  opacity: record.opacidadMarcaAgua,
                  transform: `translate(-50%, -50%) rotate(${watermarksConfig.fjja.rotationDeg || 0}deg)`,
                }}
              />
            )}
          </div>
        )}

        <table className="relative z-0 h-full w-full table-fixed border-collapse">
          <colgroup>
            <col style={{ width: col1Pct }} />
            <col style={{ width: col2Pct }} />
            <col style={{ width: col3HalfPct }} />
            <col style={{ width: col3HalfPct }} />
          </colgroup>
          <thead>
            <tr className="h-[7.2%] bg-[#EAECEF]">
              <th className="border-b-[1.5px] border-r-[1.5px] border-[#111827] px-1 text-center text-[12px] font-bold leading-tight">
                Movimiento de Personal
              </th>
              <th className="border-b-[1.5px] border-r-[1.5px] border-[#111827] px-1 text-center text-[12px] font-bold leading-tight">
                Descripción de la Labor Diaria
              </th>
              <th
                colSpan={2}
                className="border-b-[1.5px] border-[#111827] px-1 text-center text-[12px] font-bold leading-tight"
              >
                Observaciones
              </th>
            </tr>
          </thead>

          <tbody className="text-[11px] leading-tight">
            {Array.from({ length: LIBRO_OBRAS_TOTAL_BODY_ROWS }).map((_, i) => {
              const rowClass = 'h-[4.08%]';

              // COL 1 cell
              let col1Cell = null;
              if (i < 4) {
                col1Cell = (
                  <td
                    className={`border-r-[1.5px] border-[#111827] px-1.5 align-middle text-[10.8px] ${
                      i === 3 ? 'border-b-[1.2px] border-b-[#111827]' : 'border-b border-b-[#6B7280]'
                    }`}
                  >
                    <div className="truncate whitespace-pre">{persLines[i] || '\u00A0'}</div>
                  </td>
                );
              } else if (i === 4) {
                col1Cell = (
                  <td className="border-b-[1.2px] border-r-[1.5px] border-[#111827] bg-[#EAECEF] px-1 text-center text-[11px] font-bold">
                    Personal de Inspección
                  </td>
                );
              } else if (i >= 5 && i <= 8) {
                col1Cell = (
                  <td
                    className={`border-r-[1.5px] border-[#111827] px-1.5 align-middle text-[10.8px] ${
                      i === 8 ? 'border-b-[1.2px] border-b-[#111827]' : 'border-b border-b-[#6B7280]'
                    }`}
                  >
                    <div className="truncate whitespace-pre">{inspLines[i - 5] || '\u00A0'}</div>
                  </td>
                );
              } else if (i === 9) {
                col1Cell = (
                  <td
                    rowSpan={2}
                    className="border-b-[1.2px] border-r-[1.5px] border-[#111827] bg-[#EAECEF] px-1 text-center text-[11px] font-bold leading-snug"
                  >
                    <div>Movimiento de</div>
                    <div>Maquinaria y Equipo</div>
                  </td>
                );
              } else if (i >= 11) {
                col1Cell = (
                  <td
                    className={`border-r-[1.5px] border-[#111827] px-1.5 align-middle text-[10.6px] ${
                      i === 15 ? 'border-b-[1.6px] border-b-[#111827]' : 'border-b border-b-[#6B7280]'
                    }`}
                  >
                    <div className="truncate whitespace-pre">{maqLines[i - 11] || '\u00A0'}</div>
                  </td>
                );
              }

              // COL 2 cell
              const col2Cell = (
                <td
                  className={`border-r-[1.5px] border-[#111827] px-1.5 align-middle text-[10.9px] ${
                    i === 15 ? 'border-b-[1.6px] border-b-[#111827]' : 'border-b border-b-[#6B7280]'
                  }`}
                >
                  <div className="truncate whitespace-pre">{laborLines[i] || '\u00A0'}</div>
                </td>
              );

              // COL 3 cell(s)
              let col3Cells = null;
              if (i <= 8) {
                col3Cells = (
                  <td
                    colSpan={2}
                    className={`px-1.5 align-middle text-[10.9px] ${
                      i === 8 ? 'border-b-[1.2px] border-b-[#111827]' : 'border-b border-b-[#6B7280]'
                    }`}
                  >
                    <div className="truncate whitespace-pre">{obsLines[i] || '\u00A0'}</div>
                  </td>
                );
              } else if (i === 9) {
                col3Cells = (
                  <>
                    <td className="border-b border-r border-[#111827] bg-[#EAECEF] pl-2 pr-1 text-left text-[10.8px] font-bold">
                      Estado del Tiempo:
                    </td>
                    <td className="border-b border-[#111827] px-1.5 text-center text-[11px]">
                      <div className="truncate">{record.estadoTiempo.trim() || '\u00A0'}</div>
                    </td>
                  </>
                );
              } else if (i === 10) {
                col3Cells = (
                  <>
                    <td className="border-b border-r border-[#111827] bg-[#EAECEF] pl-2 pr-1 text-left text-[10.8px] font-bold">
                      Horas Trabajadas:
                    </td>
                    <td className="border-b border-[#111827] px-1.5 text-center text-[11px] tabular-nums">
                      <div className="truncate">{record.horasTrabajadas.trim() || '\u00A0'}</div>
                    </td>
                  </>
                );
              } else if (i === 11) {
                col3Cells = (
                  <>
                    <td className="border-b border-r border-[#111827] bg-[#EAECEF] px-1 text-center text-[10.8px] font-bold">
                      Control de Calidad
                    </td>
                    <td className="border-b border-[#111827] bg-[#EAECEF] px-1 text-center text-[10.8px] font-bold">
                      Revisado Por:
                    </td>
                  </>
                );
              } else {
                const idx = i - 12;
                col3Cells = (
                  <>
                    <td className="border-b border-r border-b-[#6B7280] border-r-[#111827] px-1.5 align-middle text-[10.3px]">
                      <div className="truncate whitespace-pre">{ccLines[idx] || '\u00A0'}</div>
                    </td>
                    <td className="border-b border-b-[#6B7280] px-1.5 align-middle text-[10.3px]">
                      <div className="truncate whitespace-pre">{revLines[idx] || '\u00A0'}</div>
                    </td>
                  </>
                );
              }

              return (
                <tr key={i} className={rowClass}>
                  {col1Cell}
                  {col2Cell}
                  {col3Cells}
                </tr>
              );
            })}

            {/* Row 17: Resumen de Actividades por Partida header + right-hand extra split blank row */}
            <tr className="h-[3.5%]">
              <td
                colSpan={2}
                className="border-b border-r-[1.5px] border-[#111827] bg-[#EAECEF] px-2 text-center text-[11px] font-bold"
              >
                Resumen de Actividades por Partida
              </td>
              <td className="border-b border-r border-b-[#6B7280] border-r-[#111827]">&nbsp;</td>
              <td className="border-b border-b-[#6B7280]">&nbsp;</td>
            </tr>

            {/* Row 18: Resumen blank body box + final right-hand extra split blank row */}
            <tr className="h-[8.8%]">
              <td
                colSpan={2}
                className="border-b-[1.6px] border-r-[1.5px] border-[#111827] px-2 py-1 align-top text-[10.7px] leading-[1.32]"
              >
                {summaryLines.slice(0, 4).map((line, idx) => (
                  <div key={idx} className="truncate whitespace-pre">
                    {line || '\u00A0'}
                  </div>
                ))}
              </td>
              <td className="border-b-[1.6px] border-r border-[#111827]">&nbsp;</td>
              <td className="border-b-[1.6px] border-[#111827]">&nbsp;</td>
            </tr>

            {/* Row 19: Signatures top (Contratista spans both rows on left; Inspector on right) */}
            <tr className="h-[7.6%]">
              <td
                colSpan={2}
                rowSpan={2}
                className="border-r-[1.5px] border-[#111827] px-2.5 py-1.5 align-top"
              >
                <div className="flex h-full flex-col justify-between">
                  <div className="text-[10px] font-bold leading-none">
                    Firma del Contratista C.I. Nº
                  </div>
                  <div className="my-1 flex flex-1 items-center pl-6">
                    {record.contratistaFirmaDataUrl && (
                      <img
                        src={record.contratistaFirmaDataUrl}
                        alt="Firma del Contratista"
                        className="h-11 w-auto max-w-[200px] object-contain mix-blend-multiply"
                      />
                    )}
                  </div>
                  {contratistaMeta && (
                    <div className="text-[10.2px] leading-none text-[#111827]">
                      {contratistaMeta}
                    </div>
                  )}
                </div>
              </td>
              <td colSpan={2} className="border-b border-[#111827] px-2 py-1 align-top">
                <div className="flex h-full flex-col justify-between">
                  <div className="text-center text-[9.5px] font-bold leading-none">
                    Firma del Profesional Inspector C.I.V. N°
                  </div>
                  <div className="flex flex-1 items-center justify-center">
                    {record.inspectorFirmaDataUrl && (
                      <img
                        src={record.inspectorFirmaDataUrl}
                        alt="Firma del Profesional Inspector"
                        className="h-7 w-auto max-w-[160px] object-contain mix-blend-multiply"
                      />
                    )}
                  </div>
                  {inspectorMeta && (
                    <div className="truncate text-center text-[9.4px] leading-none">
                      {inspectorMeta}
                    </div>
                  )}
                </div>
              </td>
            </tr>

            {/* Row 20: Signatures bottom (Residente on right) */}
            <tr className="h-[7.6%]">
              <td colSpan={2} className="px-2 py-1 align-top">
                <div className="flex h-full flex-col justify-between">
                  <div className="text-center text-[9.5px] font-bold leading-none">
                    Firma del Profesional Residente C.I.V. N°
                  </div>
                  <div className="flex flex-1 items-center justify-center">
                    {record.residenteFirmaDataUrl && (
                      <img
                        src={record.residenteFirmaDataUrl}
                        alt="Firma del Profesional Residente"
                        className="h-7 w-auto max-w-[160px] object-contain mix-blend-multiply"
                      />
                    )}
                  </div>
                  {residenteMeta && (
                    <div className="truncate text-center text-[9.4px] leading-none">
                      {residenteMeta}
                    </div>
                  )}
                </div>
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      {/* FOOTER ROW: Bottom-right Fecha: [       ] */}
      <div className="mt-2 flex items-center justify-end gap-2">
        <span className="text-[13px] font-bold leading-none">Fecha:</span>
        <div className="flex h-[25px] w-[158px] items-center justify-center border-[2px] border-[#111827] bg-white px-2 text-[13px] tabular-nums tracking-wide">
          {bottomDateStr || '\u00A0'}
        </div>
      </div>
    </article>
  );
}

/**
 * Interactive handwritten signature pad modal (mouse/touch) so supervisors can
 * sign directly on phone/tablet and embed cleanly into PDF & Word exports.
 */
function SignaturePadModal({
  title,
  onSave,
  onClose,
}: {
  title: string;
  onSave: (dataUrl: string) => void;
  onClose: () => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const drawingRef = useRef(false);
  const [hasStroke, setHasStroke] = useState(false);

  const getCoords = (e: PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    return {
      x: (e.clientX - rect.left) * scaleX,
      y: (e.clientY - rect.top) * scaleY,
    };
  };

  const handlePointerDown = (e: PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.setPointerCapture(e.pointerId);
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const { x, y } = getCoords(e);
    ctx.strokeStyle = '#111827';
    ctx.lineWidth = 2.6;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(x, y);
    drawingRef.current = true;
    setHasStroke(true);
  };

  const handlePointerMove = (e: PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current) return;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    const { x, y } = getCoords(e);
    ctx.lineTo(x, y);
    ctx.stroke();
  };

  const handlePointerUp = () => {
    drawingRef.current = false;
  };

  const handleClear = () => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    setHasStroke(false);
  };

  const handleConfirm = () => {
    const canvas = canvasRef.current;
    if (!canvas || !hasStroke) return;
    onSave(canvas.toDataURL('image/png'));
  };

  return (
    <div className="fixed inset-0 z-[120] flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-sm">
      <div className="w-full max-w-lg rounded-xl border border-slate-200 bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
          <div>
            <h3 className="text-sm font-bold text-slate-900">Firmar Digitalmente</h3>
            <p className="text-[11px] text-slate-500">{title}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
            aria-label="Cerrar"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-4">
          <canvas
            ref={canvasRef}
            width={600}
            height={210}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            className="h-[180px] w-full touch-none rounded-lg border-2 border-dashed border-slate-300 bg-slate-50 cursor-crosshair"
          />
          <p className="mt-2 text-center text-[11px] text-slate-500">
            Dibuje su firma con el dedo o el cursor dentro del recuadro
          </p>
        </div>

        <div className="flex items-center justify-between border-t border-slate-200 px-4 py-3">
          <button
            type="button"
            onClick={handleClear}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
          >
            <Eraser className="h-3.5 w-3.5" />
            <span>Limpiar</span>
          </button>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
            >
              Cancelar
            </button>
            <button
              type="button"
              disabled={!hasStroke}
              onClick={handleConfirm}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F3D56] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#0c3146] disabled:opacity-50"
            >
              <Check className="h-3.5 w-3.5" />
              <span>Aplicar Firma</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export function LibroObrasModuleView() {
  const [savedRecords, setSavedRecords] = useState<LibroObrasRecord[]>(() =>
    loadLibroObrasRecords()
  );
  const [record, setRecord] = useState<LibroObrasRecord>(() => {
    const existing = loadLibroObrasRecords();
    if (existing.length > 0) return existing[0];
    return createBlankLibroObrasRecord('32');
  });

  const [watermarksConfig, setWatermarksConfig] = useState<LibroObrasWatermarksConfig>(() =>
    loadLibroObrasWatermarksConfig()
  );
  const [wmUploadingSlot, setWmUploadingSlot] = useState<'civ' | 'fjja' | null>(null);
  const [isExportingPdf, setIsExportingPdf] = useState(false);
  const [isExportingDocx, setIsExportingDocx] = useState(false);
  const [isArchiving, setIsArchiving] = useState(false);
  const [fullScreenOpen, setFullScreenOpen] = useState(false);
  const [signatureModalSlot, setSignatureModalSlot] = useState<SignatureSlot | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null
  );

  const watermarkUrl = useMemo(
    () =>
      buildLibroObrasWatermarkDataUrl(record.opacidadMarcaAgua, {
        includeDefaultCiv: !watermarksConfig.civ.dataUrl,
        includeDefaultFjja: !watermarksConfig.fjja.dataUrl,
        includeCenterStrip: watermarksConfig.showCenterStrip,
      }),
    [
      record.opacidadMarcaAgua,
      watermarksConfig.civ.dataUrl,
      watermarksConfig.fjja.dataUrl,
      watermarksConfig.showCenterStrip,
    ]
  );

  const updateWatermarksConfig = useCallback(
    (updater: (prev: LibroObrasWatermarksConfig) => LibroObrasWatermarksConfig) => {
      setWatermarksConfig((prev) => {
        const next = updater(prev);
        saveLibroObrasWatermarksConfig(next);
        return next;
      });
    },
    []
  );

  const updateWatermarkSlot = useCallback(
    (
      slotKey: 'civ' | 'fjja',
      patch: Partial<LibroObrasCustomWatermarkSlot>
    ) => {
      updateWatermarksConfig((prev) => ({
        ...prev,
        [slotKey]: {
          ...prev[slotKey],
          ...patch,
        },
      }));
    },
    [updateWatermarksConfig]
  );

  const handleWatermarkImageUpload = async (
    slotKey: 'civ' | 'fjja',
    e: ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setWmUploadingSlot(slotKey);
    try {
      const slotCfg = watermarksConfig[slotKey];
      const pngDataUrl = await normalizeWatermarkImageFileToPng(file, {
        grayscale: slotCfg.grayscale,
        removeWhiteBg: slotCfg.removeWhiteBg,
        maxDim: 760,
      });
      updateWatermarkSlot(slotKey, { dataUrl: pngDataUrl });
      updateField('mostrarMarcasDeAgua', true);
      setFeedback({
        type: 'success',
        text:
          slotKey === 'civ'
            ? 'Imagen de marca de agua CIV cargada y aplicada a la hoja.'
            : 'Imagen de marca de agua Fundación J.J.A. cargada y aplicada a la hoja.',
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'No se pudo cargar la marca de agua.',
      });
    } finally {
      setWmUploadingSlot(null);
    }
  };

  const rotateWatermarkSlot = (slotKey: 'civ' | 'fjja') => {
    const order: WatermarkRotationDeg[] = [0, 90, 180, 270];
    const current = watermarksConfig[slotKey].rotationDeg || 0;
    const next = order[(order.indexOf(current) + 1) % order.length];
    updateWatermarkSlot(slotKey, { rotationDeg: next });
  };

  useEffect(() => {
    if (!feedback) return;
    const t = window.setTimeout(() => setFeedback(null), 4200);
    return () => window.clearTimeout(t);
  }, [feedback]);

  const updateField = useCallback(
    <K extends keyof LibroObrasRecord>(key: K, value: LibroObrasRecord[K]) => {
      setRecord((prev) => ({
        ...prev,
        [key]: value,
        updatedAt: new Date().toISOString(),
      }));
    },
    []
  );

  const handleSaveRecord = () => {
    const stamped: LibroObrasRecord = {
      ...record,
      updatedAt: new Date().toISOString(),
    };
    const nextList = [
      stamped,
      ...savedRecords.filter((item) => item.id !== stamped.id),
    ];
    saveLibroObrasRecords(nextList);
    setSavedRecords(nextList);
    setRecord(stamped);
    setFeedback({
      type: 'success',
      text: `Folio ${stamped.folioNumero || 'S/N'} guardado en el Libro de Obras.`,
    });
  };

  const handleNewFolio = () => {
    const folio = nextSequentialFolio(savedRecords);
    const fresh = createBlankLibroObrasRecord(folio);
    setRecord(fresh);
    setFeedback({
      type: 'success',
      text: `Nuevo folio en blanco creado (Folio ${folio}).`,
    });
  };

  const handleClearSheet = () => {
    setRecord((prev) => ({
      ...createBlankLibroObrasRecord(prev.folioNumero),
      id: prev.id,
      mostrarMarcasDeAgua: prev.mostrarMarcasDeAgua,
      opacidadMarcaAgua: prev.opacidadMarcaAgua,
    }));
    setFeedback({
      type: 'success',
      text: 'Hoja limpiada (formato en blanco conservando marcas de agua).',
    });
  };

  const handleDeleteSaved = (id: string) => {
    const nextList = savedRecords.filter((item) => item.id !== id);
    saveLibroObrasRecords(nextList);
    setSavedRecords(nextList);
    if (record.id === id) {
      setRecord(nextList[0] ?? createBlankLibroObrasRecord('32'));
    }
    setFeedback({ type: 'success', text: 'Folio eliminado del historial local.' });
  };

  const handleDownloadPdf = async () => {
    setIsExportingPdf(true);
    try {
      const blob = await buildLibroObrasPdfBlob(record, watermarksConfig);
      const filename = buildLibroObrasPdfFilename(record);
      triggerBlobDownload(blob, filename);
      setFeedback({ type: 'success', text: `PDF descargado: ${filename}` });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'No se pudo generar el PDF.',
      });
    } finally {
      setIsExportingPdf(false);
    }
  };

  const handleDownloadDocx = async () => {
    setIsExportingDocx(true);
    try {
      const blob = await buildLibroObrasDocxBlob(record, watermarksConfig);
      const filename = buildLibroObrasDocxFilename(record);
      triggerBlobDownload(blob, filename);
      setFeedback({ type: 'success', text: `Word descargado: ${filename}` });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'No se pudo generar el archivo Word.',
      });
    } finally {
      setIsExportingDocx(false);
    }
  };

  const handleArchivePdf = async () => {
    setIsArchiving(true);
    try {
      const blob = await buildLibroObrasPdfBlob(record, watermarksConfig);
      const filename = buildLibroObrasPdfFilename(record);
      const folders = loadLocalArchiveFolders();
      const targetFolderId = folders[0]?.id || 'folder_reportes';
      const fileId = generateUniqueArchiveId('libro');
      const nowIso = new Date().toISOString();
      const newRecord: ArchiveFileRecord = {
        id: fileId,
        ownerId: 'local_libro_obras',
        folderId: targetFolderId,
        name: filename,
        extension: 'pdf',
        mimeType: 'application/pdf',
        fileCategory: 'document',
        sizeBytes: blob.size,
        chunkCount: 1,
        tankTag: record.tanqueRef || 'General',
        otCode: `FOLIO-${record.folioNumero || 'SN'}`,
        notes: `Libro de Obras — XVI. Control Diario de Obra (Folio ${record.folioNumero || 'S/N'})${record.fechaObra ? ` · Fecha ${record.fechaObra}` : ''}`,
        sourceType: 'system_sync',
        uploadedByEmail: '',
        createdAtIso: nowIso,
        updatedAtIso: nowIso,
        syncedToCloud: false,
      };
      await saveLocalArchiveBlob(fileId, blob);
      const existingFiles = loadLocalArchiveFiles();
      saveLocalArchiveFiles([newRecord, ...existingFiles]);
      // Persist folio automatically too
      handleSaveRecord();
      setFeedback({
        type: 'success',
        text: `PDF archivado en Centro Documental: ${filename}`,
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'No se pudo archivar el documento.',
      });
    } finally {
      setIsArchiving(false);
    }
  };

  const handleSignatureUpload = async (
    slot: SignatureSlot,
    e: ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const dataUrl = await readSignatureFileAsDataUrl(file);
      if (slot === 'contratista') updateField('contratistaFirmaDataUrl', dataUrl);
      if (slot === 'inspector') updateField('inspectorFirmaDataUrl', dataUrl);
      if (slot === 'residente') updateField('residenteFirmaDataUrl', dataUrl);
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'No se pudo cargar la firma.',
      });
    }
  };

  const laborLineCount = splitTextIntoLines(record.descripcionLabor).length;
  const obsLineCount = splitTextIntoLines(record.observaciones).length;

  return (
    <div className="mx-auto flex w-full max-w-[1600px] flex-col gap-4 px-2 py-3 sm:px-4 print:p-0">
      {/* TOP ACTION BAR */}
      <header className="no-print flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-sm">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-[#0F3D56] text-white">
              <FileText className="h-4 w-4" />
            </span>
            <div>
              <h1 className="text-sm font-bold text-slate-900 sm:text-base">
                Libro de Obras — XVI. Control Diario de Obra
              </h1>
              <p className="text-[11px] text-slate-500">
                Formato oficial Carta Horizontal con marcas de agua CIV y Fundación Juan José Aguerrevere
              </p>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleNewFolio}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <FolderPlus className="h-3.5 w-3.5" />
            <span>Nuevo Folio</span>
          </button>

          <button
            type="button"
            onClick={handleSaveRecord}
            className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-300 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-900 hover:bg-emerald-100"
          >
            <Save className="h-3.5 w-3.5" />
            <span>Guardar</span>
          </button>

          <button
            type="button"
            disabled={isExportingPdf}
            onClick={handleDownloadPdf}
            className="inline-flex items-center gap-1.5 rounded-lg bg-rose-700 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-rose-800 disabled:opacity-60"
          >
            {isExportingPdf ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <FileDown className="h-3.5 w-3.5" />
            )}
            <span>PDF Exacto</span>
          </button>

          <button
            type="button"
            disabled={isExportingDocx}
            onClick={handleDownloadDocx}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#1d4ed8] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#1e40af] disabled:opacity-60"
          >
            {isExportingDocx ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <FileDown className="h-3.5 w-3.5" />
            )}
            <span>Word (.docx)</span>
          </button>

          <button
            type="button"
            disabled={isArchiving}
            onClick={handleArchivePdf}
            className="inline-flex items-center gap-1.5 rounded-lg border border-sky-300 bg-sky-50 px-3 py-1.5 text-xs font-semibold text-sky-900 hover:bg-sky-100 disabled:opacity-60"
          >
            {isArchiving ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Archive className="h-3.5 w-3.5" />
            )}
            <span>Archivar</span>
          </button>

          <button
            type="button"
            onClick={() => setFullScreenOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <Maximize2 className="h-3.5 w-3.5" />
            <span>Pantalla Completa</span>
          </button>

          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <Printer className="h-3.5 w-3.5" />
            <span>Imprimir</span>
          </button>
        </div>
      </header>

      {/* FEEDBACK TOAST */}
      {feedback && (
        <div
          className={`no-print flex items-center justify-between rounded-lg border px-3.5 py-2 text-xs font-medium ${
            feedback.type === 'success'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
              : 'border-rose-200 bg-rose-50 text-rose-900'
          }`}
        >
          <span>{feedback.text}</span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="ml-3 rounded p-0.5 hover:bg-black/5"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* MAIN TWO-COLUMN WORKSPACE */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12 print:block">
        {/* LEFT COLUMN: FORM EDITOR */}
        <div className="no-print flex flex-col gap-3.5 xl:col-span-5">
          {/* Saved Folios Strip */}
          {savedRecords.length > 0 && (
            <section className="rounded-lg border border-slate-200 bg-white p-3">
              <div className="mb-2 flex items-center justify-between">
                <h2 className="text-[11px] font-bold uppercase tracking-wide text-slate-600">
                  Folios Guardados ({savedRecords.length})
                </h2>
              </div>
              <div className="flex max-h-[120px] flex-col gap-1.5 overflow-y-auto pr-1">
                {savedRecords.map((item) => {
                  const active = item.id === record.id;
                  return (
                    <div
                      key={item.id}
                      className={`flex items-center justify-between rounded-md border px-2.5 py-1.5 text-xs ${
                        active
                          ? 'border-[#0F3D56] bg-sky-50/70 font-semibold text-[#0F3D56]'
                          : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => setRecord(item)}
                        className="min-w-0 flex-1 truncate text-left"
                      >
                        Folio {item.folioNumero || 'S/N'} ·{' '}
                        {item.fechaObra ? formatLibroDateBox(item.fechaObra).replace(/\s+/g, '') : 'Sin fecha'}{' '}
                        {item.tanqueRef && item.tanqueRef !== 'General' ? `· ${item.tanqueRef}` : ''}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteSaved(item.id)}
                        className="ml-2 rounded p-1 text-slate-400 hover:bg-rose-100 hover:text-rose-700"
                        title="Eliminar folio"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {/* 1. Encabezado y Marcas de Agua */}
          <section className="rounded-lg border border-slate-200 bg-white p-3.5">
            <div className="mb-2.5 flex items-center justify-between">
              <h2 className="text-xs font-bold uppercase tracking-wide text-slate-800">
                1. Folio, Fechas y Marcas de Agua
              </h2>
              <button
                type="button"
                onClick={handleClearSheet}
                className="inline-flex items-center gap-1 rounded border border-slate-200 px-2 py-0.5 text-[11px] font-medium text-slate-600 hover:bg-slate-100"
              >
                <RotateCcw className="h-3 w-3" />
                <span>Dejar en blanco</span>
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-slate-700">
                  Folio N°
                </label>
                <input
                  type="text"
                  value={record.folioNumero}
                  onChange={(e) => updateField('folioNumero', e.target.value)}
                  placeholder="32"
                  className="w-full rounded-md border border-slate-300 px-2.5 py-1.5 text-xs font-bold tabular-nums text-slate-900 focus:border-[#0F3D56] focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-slate-700">
                  Fecha (Superior)
                </label>
                <input
                  type="date"
                  value={record.fechaObra}
                  onChange={(e) => updateField('fechaObra', e.target.value)}
                  className="w-full rounded-md border border-slate-300 px-2 py-1.5 text-xs text-slate-900 focus:border-[#0F3D56] focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-slate-700">
                  Fecha Firma (Inf.)
                </label>
                <input
                  type="date"
                  value={record.fechaFirma}
                  onChange={(e) => updateField('fechaFirma', e.target.value)}
                  className="w-full rounded-md border border-slate-300 px-2 py-1.5 text-xs text-slate-900 focus:border-[#0F3D56] focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-slate-700">
                  Tanque (Archivo)
                </label>
                <select
                  value={record.tanqueRef}
                  onChange={(e) => updateField('tanqueRef', e.target.value)}
                  className="w-full rounded-md border border-slate-300 bg-white px-2 py-1.5 text-xs text-slate-900 focus:border-[#0F3D56] focus:outline-none"
                >
                  {TANK_TAG_OPTIONS.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="mt-3 rounded-md border border-slate-200 bg-slate-50 px-3 py-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-semibold text-slate-800">
                  <input
                    type="checkbox"
                    checked={record.mostrarMarcasDeAgua}
                    onChange={(e) => updateField('mostrarMarcasDeAgua', e.target.checked)}
                    className="rounded border-slate-300 text-[#0F3D56]"
                  />
                  <span>Incluir marcas de agua CIV y Fundación J.J.A.</span>
                </label>
                {record.mostrarMarcasDeAgua && (
                  <div className="flex items-center gap-2">
                    <span className="text-[11px] text-slate-600">Intensidad</span>
                    <input
                      type="range"
                      min={0.1}
                      max={0.55}
                      step={0.01}
                      value={record.opacidadMarcaAgua}
                      onChange={(e) => updateField('opacidadMarcaAgua', Number(e.target.value))}
                      className="w-24 accent-[#0F3D56]"
                    />
                    <span className="w-8 text-right font-mono text-[11px] tabular-nums text-slate-700">
                      {Math.round(record.opacidadMarcaAgua * 100)}%
                    </span>
                  </div>
                )}
              </div>

              {record.mostrarMarcasDeAgua && (
                <div className="mt-2.5 flex flex-col gap-2.5 border-t border-slate-200 pt-2.5">
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {(
                      [
                        {
                          key: 'civ' as const,
                          label: 'Marca Izquierda: CIV',
                          hint: 'Colegio de Ingenieros de Venezuela',
                        },
                        {
                          key: 'fjja' as const,
                          label: 'Marca Derecha: Fundación J.J.A.',
                          hint: 'Fundación Juan José Aguerrevere',
                        },
                      ] as const
                    ).map(({ key, label, hint }) => {
                      const slot = watermarksConfig[key];
                      const uploading = wmUploadingSlot === key;
                      return (
                        <div
                          key={key}
                          className="rounded-md border border-slate-200 bg-white p-2"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <div className="truncate text-[11px] font-bold text-slate-800">
                                {label}
                              </div>
                              <div className="truncate text-[10px] text-slate-500">
                                {slot.dataUrl ? 'Imagen original cargada' : hint}
                              </div>
                            </div>
                            <div className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded border border-slate-200 bg-slate-50">
                              {slot.dataUrl ? (
                                <img
                                  src={slot.dataUrl}
                                  alt={label}
                                  className="h-full w-full object-contain"
                                  style={{ transform: `rotate(${slot.rotationDeg}deg)` }}
                                />
                              ) : (
                                <ImagePlus className="h-4 w-4 text-slate-400" />
                              )}
                            </div>
                          </div>

                          <div className="mt-2 flex flex-wrap items-center gap-1.5">
                            <label className="inline-flex cursor-pointer items-center gap-1 rounded border border-[#0F3D56]/30 bg-sky-50 px-2 py-1 text-[10px] font-semibold text-[#0F3D56] hover:bg-sky-100">
                              {uploading ? (
                                <Loader2 className="h-3 w-3 animate-spin" />
                              ) : (
                                <Upload className="h-3 w-3" />
                              )}
                              <span>{slot.dataUrl ? 'Cambiar imagen' : 'Insertar imagen'}</span>
                              <input
                                type="file"
                                accept="image/*"
                                className="hidden"
                                onChange={(e) => handleWatermarkImageUpload(key, e)}
                              />
                            </label>
                            {slot.dataUrl && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => rotateWatermarkSlot(key)}
                                  className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2 py-1 text-[10px] font-semibold text-slate-700 hover:bg-slate-100"
                                  title="Rotar 90°"
                                >
                                  <RotateCw className="h-3 w-3" />
                                  <span>{slot.rotationDeg}°</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    updateWatermarkSlot(key, {
                                      dataUrl: null,
                                      scale: 1,
                                      offsetX: 0,
                                      offsetY: 0,
                                      rotationDeg: 90,
                                    })
                                  }
                                  className="inline-flex items-center gap-1 rounded border border-rose-200 bg-rose-50 px-2 py-1 text-[10px] font-semibold text-rose-700 hover:bg-rose-100"
                                  title="Restaurar marca de agua predeterminada"
                                >
                                  <X className="h-3 w-3" />
                                  <span>Quitar</span>
                                </button>
                              </>
                            )}
                          </div>

                          {slot.dataUrl && (
                            <div className="mt-2 grid grid-cols-1 gap-1.5 border-t border-slate-100 pt-1.5 text-[10px] text-slate-600">
                              <div className="flex items-center gap-2">
                                <span className="w-12 shrink-0">Tamaño</span>
                                <input
                                  type="range"
                                  min={0.5}
                                  max={1.6}
                                  step={0.02}
                                  value={slot.scale}
                                  onChange={(e) =>
                                    updateWatermarkSlot(key, { scale: Number(e.target.value) })
                                  }
                                  className="flex-1 accent-[#0F3D56]"
                                />
                                <span className="w-8 text-right font-mono tabular-nums">
                                  {Math.round(slot.scale * 100)}%
                                </span>
                              </div>
                              <div className="flex items-center gap-2">
                                <span className="w-12 shrink-0">Pos. X</span>
                                <input
                                  type="range"
                                  min={-160}
                                  max={160}
                                  step={2}
                                  value={slot.offsetX}
                                  onChange={(e) =>
                                    updateWatermarkSlot(key, { offsetX: Number(e.target.value) })
                                  }
                                  className="flex-1 accent-[#0F3D56]"
                                />
                                <span className="w-8 text-right font-mono tabular-nums">
                                  {slot.offsetX}
                                </span>
                              </div>
                              <div className="flex items-center gap-2">
                                <span className="w-12 shrink-0">Pos. Y</span>
                                <input
                                  type="range"
                                  min={-160}
                                  max={160}
                                  step={2}
                                  value={slot.offsetY}
                                  onChange={(e) =>
                                    updateWatermarkSlot(key, { offsetY: Number(e.target.value) })
                                  }
                                  className="flex-1 accent-[#0F3D56]"
                                />
                                <span className="w-8 text-right font-mono tabular-nums">
                                  {slot.offsetY}
                                </span>
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] text-slate-600">
                    <label className="inline-flex cursor-pointer items-center gap-1.5">
                      <input
                        type="checkbox"
                        checked={watermarksConfig.showCenterStrip}
                        onChange={(e) =>
                          updateWatermarksConfig((prev) => ({
                            ...prev,
                            showCenterStrip: e.target.checked,
                          }))
                        }
                        className="rounded border-slate-300 text-[#0F3D56]"
                      />
                      <span>Mostrar franja central "Fundación Juan José Aguerrevere"</span>
                    </label>
                    <div className="flex flex-wrap items-center gap-3">
                      <label className="inline-flex cursor-pointer items-center gap-1">
                        <input
                          type="checkbox"
                          checked={watermarksConfig.civ.grayscale}
                          onChange={(e) =>
                            updateWatermarksConfig((prev) => ({
                              ...prev,
                              civ: { ...prev.civ, grayscale: e.target.checked },
                              fjja: { ...prev.fjja, grayscale: e.target.checked },
                            }))
                          }
                          className="rounded border-slate-300 text-[#0F3D56]"
                        />
                        <span>Escala de grises al subir</span>
                      </label>
                      <label className="inline-flex cursor-pointer items-center gap-1">
                        <input
                          type="checkbox"
                          checked={watermarksConfig.civ.removeWhiteBg}
                          onChange={(e) =>
                            updateWatermarksConfig((prev) => ({
                              ...prev,
                              civ: { ...prev.civ, removeWhiteBg: e.target.checked },
                              fjja: { ...prev.fjja, removeWhiteBg: e.target.checked },
                            }))
                          }
                          className="rounded border-slate-300 text-[#0F3D56]"
                        />
                        <span>Quitar fondo blanco al subir</span>
                      </label>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </section>

          {/* 2. Columna Izquierda */}
          <section className="rounded-lg border border-slate-200 bg-white p-3.5">
            <h2 className="mb-2.5 text-xs font-bold uppercase tracking-wide text-slate-800">
              2. Personal, Inspección y Maquinaria (Columna 1)
            </h2>
            <div className="flex flex-col gap-2.5">
              <div>
                <label className="mb-1 flex items-center justify-between text-[11px] font-semibold text-slate-700">
                  <span>Movimiento de Personal</span>
                  <span className="font-mono text-[10px] text-slate-400">4 líneas</span>
                </label>
                <textarea
                  rows={3}
                  value={record.movimientoPersonal}
                  onChange={(e) => updateField('movimientoPersonal', e.target.value)}
                  placeholder="Una línea por renglón (ej. Ing. Residente, Coord. SIHO...)"
                  className="w-full rounded-md border border-slate-300 px-2.5 py-1.5 text-xs text-slate-900 focus:border-[#0F3D56] focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 flex items-center justify-between text-[11px] font-semibold text-slate-700">
                  <span>Personal de Inspección</span>
                  <span className="font-mono text-[10px] text-slate-400">4 líneas</span>
                </label>
                <textarea
                  rows={2}
                  value={record.personalInspeccion}
                  onChange={(e) => updateField('personalInspeccion', e.target.value)}
                  placeholder="Inspector asignado..."
                  className="w-full rounded-md border border-slate-300 px-2.5 py-1.5 text-xs text-slate-900 focus:border-[#0F3D56] focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 flex items-center justify-between text-[11px] font-semibold text-slate-700">
                  <span>Movimiento de Maquinaria y Equipo</span>
                  <span className="font-mono text-[10px] text-slate-400">5 líneas</span>
                </label>
                <textarea
                  rows={3}
                  value={record.maquinariaEquipo}
                  onChange={(e) => updateField('maquinariaEquipo', e.target.value)}
                  placeholder="Equipos y unidades en sitio..."
                  className="w-full rounded-md border border-slate-300 px-2.5 py-1.5 text-xs text-slate-900 focus:border-[#0F3D56] focus:outline-none"
                />
              </div>
            </div>
          </section>

          {/* 3. Columna Centro */}
          <section className="rounded-lg border border-slate-200 bg-white p-3.5">
            <label className="mb-1.5 flex items-center justify-between text-xs font-bold uppercase tracking-wide text-slate-800">
              <span>3. Descripción de la Labor Diaria (Columna 2)</span>
              <span
                className={`font-mono text-[10px] ${
                  laborLineCount > 16 ? 'text-rose-600' : 'text-slate-400'
                }`}
              >
                {laborLineCount}/16 líneas
              </span>
            </label>
            <textarea
              rows={7}
              value={record.descripcionLabor}
              onChange={(e) => updateField('descripcionLabor', e.target.value)}
              placeholder="Describa las actividades ejecutadas en la jornada (use Enter para pasar al siguiente renglón)..."
              className="w-full rounded-md border border-slate-300 px-2.5 py-2 text-xs leading-relaxed text-slate-900 focus:border-[#0F3D56] focus:outline-none"
            />
          </section>

          {/* 4. Columna Derecha */}
          <section className="rounded-lg border border-slate-200 bg-white p-3.5">
            <h2 className="mb-2.5 text-xs font-bold uppercase tracking-wide text-slate-800">
              4. Observaciones y Control (Columna 3)
            </h2>
            <div className="flex flex-col gap-2.5">
              <div>
                <label className="mb-1 flex items-center justify-between text-[11px] font-semibold text-slate-700">
                  <span>Observaciones</span>
                  <span
                    className={`font-mono text-[10px] ${
                      obsLineCount > 9 ? 'text-rose-600' : 'text-slate-400'
                    }`}
                  >
                    {obsLineCount}/9 líneas
                  </span>
                </label>
                <textarea
                  rows={3}
                  value={record.observaciones}
                  onChange={(e) => updateField('observaciones', e.target.value)}
                  placeholder="Mediciones, hallazgos o novedades del día..."
                  className="w-full rounded-md border border-slate-300 px-2.5 py-1.5 text-xs text-slate-900 focus:border-[#0F3D56] focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-slate-700">
                    Estado del Tiempo
                  </label>
                  <input
                    type="text"
                    list="libro-obras-weather-list"
                    value={record.estadoTiempo}
                    onChange={(e) => updateField('estadoTiempo', e.target.value)}
                    placeholder="Ej. Soleado"
                    className="w-full rounded-md border border-slate-300 px-2.5 py-1.5 text-xs text-slate-900 focus:border-[#0F3D56] focus:outline-none"
                  />
                  <datalist id="libro-obras-weather-list">
                    {WEATHER_SUGGESTIONS.map((w) => (
                      <option key={w} value={w} />
                    ))}
                  </datalist>
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-slate-700">
                    Horas Trabajadas
                  </label>
                  <input
                    type="text"
                    value={record.horasTrabajadas}
                    onChange={(e) => updateField('horasTrabajadas', e.target.value)}
                    placeholder="Ej. 08 Hrs"
                    className="w-full rounded-md border border-slate-300 px-2.5 py-1.5 text-xs tabular-nums text-slate-900 focus:border-[#0F3D56] focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-slate-700">
                    Control de Calidad
                  </label>
                  <textarea
                    rows={2}
                    value={record.controlCalidad}
                    onChange={(e) => updateField('controlCalidad', e.target.value)}
                    placeholder="Notas de calidad..."
                    className="w-full rounded-md border border-slate-300 px-2.5 py-1.5 text-xs text-slate-900 focus:border-[#0F3D56] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-slate-700">
                    Revisado Por
                  </label>
                  <textarea
                    rows={2}
                    value={record.revisadoPor}
                    onChange={(e) => updateField('revisadoPor', e.target.value)}
                    placeholder="Nombre / cargo..."
                    className="w-full rounded-md border border-slate-300 px-2.5 py-1.5 text-xs text-slate-900 focus:border-[#0F3D56] focus:outline-none"
                  />
                </div>
              </div>
            </div>
          </section>

          {/* 5. Resumen de Actividades por Partida */}
          <section className="rounded-lg border border-slate-200 bg-white p-3.5">
            <label className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-slate-800">
              5. Resumen de Actividades por Partida
            </label>
            <textarea
              rows={3}
              value={record.resumenPartida}
              onChange={(e) => updateField('resumenPartida', e.target.value)}
              placeholder="Códigos de partida, cantidades ejecutadas o avance..."
              className="w-full rounded-md border border-slate-300 px-2.5 py-1.5 text-xs text-slate-900 focus:border-[#0F3D56] focus:outline-none"
            />
          </section>

          {/* 6. Firmas */}
          <section className="rounded-lg border border-slate-200 bg-white p-3.5">
            <h2 className="mb-2.5 text-xs font-bold uppercase tracking-wide text-slate-800">
              6. Firmas y Cédula / C.I.V.
            </h2>
            <div className="flex flex-col gap-3">
              {/* Contratista */}
              <div className="rounded-md border border-slate-200 bg-slate-50/70 p-2.5">
                <div className="mb-1.5 flex items-center justify-between">
                  <span className="text-[11px] font-bold text-slate-800">
                    Firma del Contratista C.I. Nº
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setSignatureModalSlot('contratista')}
                      className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2 py-0.5 text-[10px] font-semibold text-slate-700 hover:bg-slate-100"
                    >
                      <PenLine className="h-3 w-3" />
                      <span>Firmar</span>
                    </button>
                    <label className="inline-flex cursor-pointer items-center gap-1 rounded border border-slate-300 bg-white px-2 py-0.5 text-[10px] font-semibold text-slate-700 hover:bg-slate-100">
                      <Upload className="h-3 w-3" />
                      <span>Subir</span>
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => handleSignatureUpload('contratista', e)}
                      />
                    </label>
                    {record.contratistaFirmaDataUrl && (
                      <button
                        type="button"
                        onClick={() => updateField('contratistaFirmaDataUrl', null)}
                        className="rounded p-0.5 text-rose-600 hover:bg-rose-100"
                        title="Quitar firma"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    )}
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="text"
                    value={record.contratistaNombre}
                    onChange={(e) => updateField('contratistaNombre', e.target.value)}
                    placeholder="Nombre del contratista"
                    className="rounded border border-slate-300 bg-white px-2 py-1 text-xs"
                  />
                  <input
                    type="text"
                    value={record.contratistaCi}
                    onChange={(e) => updateField('contratistaCi', e.target.value)}
                    placeholder="C.I. Nº"
                    className="rounded border border-slate-300 bg-white px-2 py-1 text-xs tabular-nums"
                  />
                </div>
              </div>

              {/* Inspector */}
              <div className="rounded-md border border-slate-200 bg-slate-50/70 p-2.5">
                <div className="mb-1.5 flex items-center justify-between">
                  <span className="text-[11px] font-bold text-slate-800">
                    Firma del Profesional Inspector C.I.V. N°
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setSignatureModalSlot('inspector')}
                      className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2 py-0.5 text-[10px] font-semibold text-slate-700 hover:bg-slate-100"
                    >
                      <PenLine className="h-3 w-3" />
                      <span>Firmar</span>
                    </button>
                    <label className="inline-flex cursor-pointer items-center gap-1 rounded border border-slate-300 bg-white px-2 py-0.5 text-[10px] font-semibold text-slate-700 hover:bg-slate-100">
                      <Upload className="h-3 w-3" />
                      <span>Subir</span>
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => handleSignatureUpload('inspector', e)}
                      />
                    </label>
                    {record.inspectorFirmaDataUrl && (
                      <button
                        type="button"
                        onClick={() => updateField('inspectorFirmaDataUrl', null)}
                        className="rounded p-0.5 text-rose-600 hover:bg-rose-100"
                        title="Quitar firma"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    )}
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="text"
                    value={record.inspectorNombre}
                    onChange={(e) => updateField('inspectorNombre', e.target.value)}
                    placeholder="Nombre del inspector"
                    className="rounded border border-slate-300 bg-white px-2 py-1 text-xs"
                  />
                  <input
                    type="text"
                    value={record.inspectorCiv}
                    onChange={(e) => updateField('inspectorCiv', e.target.value)}
                    placeholder="C.I.V. N°"
                    className="rounded border border-slate-300 bg-white px-2 py-1 text-xs tabular-nums"
                  />
                </div>
              </div>

              {/* Residente */}
              <div className="rounded-md border border-slate-200 bg-slate-50/70 p-2.5">
                <div className="mb-1.5 flex items-center justify-between">
                  <span className="text-[11px] font-bold text-slate-800">
                    Firma del Profesional Residente C.I.V. N°
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setSignatureModalSlot('residente')}
                      className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2 py-0.5 text-[10px] font-semibold text-slate-700 hover:bg-slate-100"
                    >
                      <PenLine className="h-3 w-3" />
                      <span>Firmar</span>
                    </button>
                    <label className="inline-flex cursor-pointer items-center gap-1 rounded border border-slate-300 bg-white px-2 py-0.5 text-[10px] font-semibold text-slate-700 hover:bg-slate-100">
                      <Upload className="h-3 w-3" />
                      <span>Subir</span>
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => handleSignatureUpload('residente', e)}
                      />
                    </label>
                    {record.residenteFirmaDataUrl && (
                      <button
                        type="button"
                        onClick={() => updateField('residenteFirmaDataUrl', null)}
                        className="rounded p-0.5 text-rose-600 hover:bg-rose-100"
                        title="Quitar firma"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    )}
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="text"
                    value={record.residenteNombre}
                    onChange={(e) => updateField('residenteNombre', e.target.value)}
                    placeholder="Nombre del residente"
                    className="rounded border border-slate-300 bg-white px-2 py-1 text-xs"
                  />
                  <input
                    type="text"
                    value={record.residenteCiv}
                    onChange={(e) => updateField('residenteCiv', e.target.value)}
                    placeholder="C.I.V. N°"
                    className="rounded border border-slate-300 bg-white px-2 py-1 text-xs tabular-nums"
                  />
                </div>
              </div>
            </div>
          </section>
        </div>

        {/* RIGHT COLUMN: LIVE EXACT PREVIEW */}
        <div className="xl:sticky xl:top-3 xl:col-span-7 xl:self-start print:static print:w-full">
          <div className="no-print mb-2 flex items-center justify-between text-xs text-slate-600">
            <span className="font-bold text-slate-800">
              Vista Previa Exacta (1 Página · Carta Horizontal)
            </span>
            <button
              type="button"
              onClick={() => setFullScreenOpen(true)}
              className="inline-flex items-center gap-1 font-semibold text-[#0F3D56] hover:underline"
            >
              <Maximize2 className="h-3.5 w-3.5" />
              <span>Ver en pantalla completa</span>
            </button>
          </div>

          <div className="overflow-x-auto rounded-lg border border-slate-300 bg-slate-200/80 p-3 sm:p-4 print:overflow-visible print:border-0 print:bg-white print:p-0">
            <LibroObrasExactSheet
              record={record}
              watermarkUrl={watermarkUrl}
              watermarksConfig={watermarksConfig}
              compactScale
            />
          </div>
        </div>
      </div>

      {/* FULL-SCREEN VIEWER (100dvh x 100vw rounded-none border-0) */}
      {fullScreenOpen && (
        <div className="fixed inset-0 z-[110] flex h-[100dvh] w-[100vw] flex-col rounded-none border-0 bg-slate-900 text-white">
          <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-slate-700 bg-slate-950 px-4 py-2.5">
            <div className="min-w-0">
              <div className="truncate text-sm font-bold">
                XVI. CONTROL DIARIO DE OBRA — Folio {record.folioNumero || 'S/N'}
              </div>
              <div className="text-[11px] text-slate-400">
                Vista completa Carta Horizontal · Marcas de agua{' '}
                {record.mostrarMarcasDeAgua ? 'activas' : 'ocultas'}
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={isExportingPdf}
                onClick={handleDownloadPdf}
                className="inline-flex items-center gap-1.5 rounded-lg bg-rose-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-800 disabled:opacity-60"
              >
                <FileDown className="h-3.5 w-3.5" />
                <span>Descargar PDF</span>
              </button>
              <button
                type="button"
                disabled={isExportingDocx}
                onClick={handleDownloadDocx}
                className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-800 disabled:opacity-60"
              >
                <FileDown className="h-3.5 w-3.5" />
                <span>Descargar Word</span>
              </button>
              <button
                type="button"
                onClick={() => setFullScreenOpen(false)}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-600 bg-slate-800 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-700"
              >
                <X className="h-4 w-4" />
                <span>Cerrar</span>
              </button>
            </div>
          </div>

          <div className="flex-1 overflow-auto bg-slate-800 p-4 sm:p-6">
            <LibroObrasExactSheet
              record={record}
              watermarkUrl={watermarkUrl}
              watermarksConfig={watermarksConfig}
            />
          </div>
        </div>
      )}

      {/* SIGNATURE PAD MODAL */}
      {signatureModalSlot && (
        <SignaturePadModal
          title={
            signatureModalSlot === 'contratista'
              ? 'Firma del Contratista C.I. Nº'
              : signatureModalSlot === 'inspector'
                ? 'Firma del Profesional Inspector C.I.V. N°'
                : 'Firma del Profesional Residente C.I.V. N°'
          }
          onClose={() => setSignatureModalSlot(null)}
          onSave={(dataUrl) => {
            if (signatureModalSlot === 'contratista') {
              updateField('contratistaFirmaDataUrl', dataUrl);
            } else if (signatureModalSlot === 'inspector') {
              updateField('inspectorFirmaDataUrl', dataUrl);
            } else {
              updateField('residenteFirmaDataUrl', dataUrl);
            }
            setSignatureModalSlot(null);
          }}
        />
      )}
    </div>
  );
}
