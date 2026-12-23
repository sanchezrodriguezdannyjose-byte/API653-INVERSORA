import type { ReactNode } from 'react';
import { Cloud, PenTool, Share2, Trash2 } from 'lucide-react';
import { INSTITUTIONAL_META } from '../data/activitiesData';
import { OfficialLogo } from './OfficialLogo';

export interface ControlledDocHeaderProps {
  title: string;
  subtitle?: ReactNode;
  documentCode: string;
  onCodeChange?: (value: string) => void;
  revision?: string;
  onRevisionChange?: (value: string) => void;
  issueDateLabel: string;
  pageLabel?: string;
  companyName?: string;
  companyRif?: string;
  forceHorizontal?: boolean;
}

export function ControlledDocHeader({
  title,
  subtitle,
  documentCode,
  onCodeChange,
  revision = '00',
  onRevisionChange,
  issueDateLabel,
  pageLabel = '1 de N (automática en PDF)',
  companyName,
  companyRif,
  forceHorizontal = false,
}: ControlledDocHeaderProps) {
  const companyFull = (companyName || INSTITUTIONAL_META.empresa).toUpperCase();
  const rif = companyRif || INSTITUTIONAL_META.rif;
  const gridCols = forceHorizontal
    ? 'grid-cols-1 divide-y divide-slate-300 sm:grid-cols-12 sm:divide-x sm:divide-y-0'
    : 'grid-cols-1 divide-y divide-slate-300 lg:grid-cols-12 lg:divide-x lg:divide-y-0 print:grid-cols-12 print:divide-x print:divide-y-0';
  const logoSpan = forceHorizontal ? 'sm:col-span-2' : 'lg:col-span-2 print:col-span-2';
  const centerSpan = forceHorizontal ? 'sm:col-span-6' : 'lg:col-span-6 print:col-span-6';
  const ctrlSpan = forceHorizontal ? 'sm:col-span-4' : 'lg:col-span-4 print:col-span-4';

  return (
    <div className="overflow-hidden rounded border border-slate-300 bg-white print:rounded-none">
      <div className={`grid ${gridCols}`}>
        <div className={`flex items-center justify-center bg-white p-3 ${logoSpan}`}>
          <OfficialLogo className="h-14 w-auto" frameClassName="border-0 p-0" />
        </div>
        <div className={`flex flex-col justify-center px-4 py-3 ${centerSpan}`}>
          <div className="text-[11px] font-extrabold uppercase tracking-wide text-red-700">
            {companyFull} | {rif}
          </div>
          <div className="mt-0.5 text-sm font-extrabold uppercase leading-snug text-slate-950 sm:text-base">
            {title}
          </div>
          {subtitle ? <div className="mt-1 text-xs text-slate-600">{subtitle}</div> : null}
        </div>
        <div className={`bg-white text-[11px] ${ctrlSpan}`}>
          <div className="grid h-full grid-rows-4 divide-y divide-slate-300">
            <div className="grid grid-cols-12 items-center divide-x divide-slate-300">
              <span className="col-span-4 bg-slate-100 px-2.5 py-1.5 font-bold text-slate-800">
                Código:
              </span>
              {onCodeChange ? (
                <input
                  type="text"
                  aria-label="Código de documento"
                  value={documentCode}
                  onChange={(e) => onCodeChange(e.target.value)}
                  className="col-span-8 w-full bg-white px-2.5 py-1 font-mono text-[11px] font-bold text-slate-900 focus:bg-sky-50/40 focus:outline-none"
                />
              ) : (
                <span className="col-span-8 truncate px-2.5 py-1 font-mono text-[11px] font-bold text-slate-900">
                  {documentCode}
                </span>
              )}
            </div>
            <div className="grid grid-cols-12 items-center divide-x divide-slate-300">
              <span className="col-span-4 bg-slate-100 px-2.5 py-1.5 font-bold text-slate-800">
                Revisión:
              </span>
              {onRevisionChange ? (
                <input
                  type="text"
                  aria-label="Revisión del documento"
                  value={revision}
                  onChange={(e) => onRevisionChange(e.target.value)}
                  className="col-span-8 w-full bg-white px-2.5 py-1 font-mono text-[11px] font-semibold text-slate-900 focus:bg-sky-50/40 focus:outline-none"
                />
              ) : (
                <span className="col-span-8 px-2.5 py-1 font-mono text-[11px] font-semibold text-slate-900">
                  {revision}
                </span>
              )}
            </div>
            <div className="grid grid-cols-12 items-center divide-x divide-slate-300">
              <span className="col-span-4 bg-slate-100 px-2.5 py-1.5 font-bold text-slate-800">
                Emisión:
              </span>
              <span className="col-span-8 px-2.5 py-1 font-mono text-[11px] text-slate-900 tabular-nums">
                {issueDateLabel}
              </span>
            </div>
            <div className="grid grid-cols-12 items-center divide-x divide-slate-300">
              <span className="col-span-4 bg-slate-100 px-2.5 py-1.5 font-bold text-slate-800">
                Página:
              </span>
              <span className="col-span-8 px-2.5 py-1 text-[11px] text-slate-700">{pageLabel}</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export interface ControlledSignatureItem {
  id?: string;
  label: string;
  name: string;
  role: string;
  organization: string;
  signature?: {
    dataUrl: string;
    signedAt: string;
  };
}

function formatShortSigDate(iso?: string): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const yyyy = d.getFullYear();
  const hh = String(d.getHours()).padStart(2, '0');
  const min = String(d.getMinutes()).padStart(2, '0');
  return `${dd}/${mm}/${yyyy} ${hh}:${min}`;
}

export function ControlledSignatureStrip({
  signatures,
  compact = false,
  onSignClick,
  onClearClick,
  onShareClick,
  remoteSyncedIds,
}: {
  signatures: ControlledSignatureItem[];
  compact?: boolean;
  onSignClick?: (slot: ControlledSignatureItem, index: number) => void;
  onClearClick?: (slot: ControlledSignatureItem, index: number) => void;
  onShareClick?: (slot: ControlledSignatureItem, index: number) => void;
  remoteSyncedIds?: Record<string, boolean>;
}) {
  const colClass =
    signatures.length === 1
      ? 'grid-cols-1'
      : signatures.length === 2
        ? 'grid-cols-1 divide-y sm:grid-cols-2 sm:divide-x sm:divide-y-0 print:grid-cols-2 print:divide-x print:divide-y-0'
        : signatures.length === 3
          ? 'grid-cols-1 divide-y sm:grid-cols-3 sm:divide-x sm:divide-y-0 print:grid-cols-3 print:divide-x print:divide-y-0'
          : 'grid-cols-1 divide-y sm:grid-cols-2 lg:grid-cols-4 lg:divide-x lg:divide-y-0 print:grid-cols-4 print:divide-x print:divide-y-0';

  return (
    <div className={`grid divide-slate-300 overflow-hidden rounded border border-slate-300 bg-slate-50/70 text-center text-xs print:rounded-none ${colClass}`}>
      {signatures.map((sig, idx) => {
        const hasSig = Boolean(sig.signature?.dataUrl);
        const isCloudSynced = Boolean(sig.id && remoteSyncedIds?.[sig.id]);
        const slotHeight = compact ? 'h-12' : 'h-16';
        return (
          <div
            key={sig.id ?? `${sig.label}-${idx}`}
            className={`group relative flex flex-col justify-between ${compact ? 'px-3 py-2.5' : 'px-4 py-3.5'}`}
          >
            <div className="flex items-center justify-center gap-1">
              <span className="text-[11px] font-semibold text-slate-600">{sig.label}</span>
              {isCloudSynced && (
                <span
                  title="Firma sincronizada en la nube (visible para todos)"
                  className="inline-flex text-emerald-600 print:hidden"
                >
                  <Cloud className="h-3 w-3" />
                </span>
              )}
              {onShareClick && (
                <button
                  type="button"
                  title="Mostrar código QR para firma remota"
                  aria-label={`Mostrar QR de firma para ${sig.name || sig.label}`}
                  onClick={() => onShareClick(sig, idx)}
                  className="cursor-pointer rounded p-0.5 text-slate-400 opacity-75 transition-colors hover:bg-sky-50 hover:text-[#0F375F] hover:opacity-100 print:hidden"
                >
                  <Share2 className="h-3 w-3" />
                </button>
              )}
              {hasSig && onClearClick && (
                <button
                  type="button"
                  title="Borrar firma"
                  aria-label={`Borrar firma de ${sig.name || sig.label}`}
                  onClick={() => onClearClick(sig, idx)}
                  className="cursor-pointer rounded p-0.5 text-slate-400 opacity-70 transition-colors hover:bg-red-50 hover:text-red-600 hover:opacity-100 print:hidden"
                >
                  <Trash2 className="h-3 w-3" />
                </button>
              )}
            </div>

            <div className={`relative my-1 flex w-full items-center justify-center ${slotHeight}`}>
              {hasSig && sig.signature ? (
                onSignClick ? (
                  <button
                    type="button"
                    title="Ver o actualizar firma"
                    onClick={() => onSignClick(sig, idx)}
                    className="flex h-full w-full cursor-pointer items-center justify-center rounded transition-colors hover:bg-sky-50/70 print:pointer-events-none"
                  >
                    <img
                      src={sig.signature.dataUrl}
                      alt={`Firma de ${sig.name || sig.label}`}
                      className="max-h-full max-w-[92%] object-contain mix-blend-multiply"
                    />
                  </button>
                ) : (
                  <img
                    src={sig.signature.dataUrl}
                    alt={`Firma de ${sig.name || sig.label}`}
                    className="max-h-full max-w-[92%] object-contain mix-blend-multiply"
                  />
                )
              ) : onSignClick ? (
                <button
                  type="button"
                  onClick={() => onSignClick(sig, idx)}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-dashed border-slate-300 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-slate-600 transition-colors hover:border-[#0F375F] hover:bg-sky-50 hover:text-[#0F375F] print:hidden"
                >
                  <PenTool className="h-3 w-3" />
                  Firmar
                </button>
              ) : null}
            </div>

            <div className="border-t border-slate-400 pt-1.5">
              <div className="font-bold text-slate-900">{sig.name}</div>
              <div className="text-[11px] text-slate-600">{sig.role}</div>
              <div className="text-[10px] text-slate-500">{sig.organization}</div>
              {hasSig && sig.signature?.signedAt && (
                <div className="mt-0.5 font-mono text-[9px] text-emerald-700 print:text-slate-500">
                  Firmado: {formatShortSigDate(sig.signature.signedAt)}
                </div>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}
