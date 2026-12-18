import type { ReactNode } from 'react';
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
}

export function ControlledSignatureStrip({
  signatures,
  compact = false,
}: {
  signatures: ControlledSignatureItem[];
  compact?: boolean;
}) {
  return (
    <div className="grid grid-cols-1 divide-y divide-slate-300 overflow-hidden rounded border border-slate-300 bg-slate-50/70 text-center text-xs sm:grid-cols-2 lg:grid-cols-4 lg:divide-x lg:divide-y-0 print:grid-cols-4 print:divide-x print:divide-y-0 print:rounded-none">
      {signatures.map((sig, idx) => (
        <div key={sig.id ?? `${sig.label}-${idx}`} className={compact ? 'px-3 py-3' : 'px-4 py-4'}>
          <div className="text-[11px] font-semibold text-slate-600">{sig.label}</div>
          <div
            className={`${compact ? 'mt-6' : 'mt-8'} border-t border-slate-400 pt-1.5 font-bold text-slate-900`}
          >
            {sig.name}
          </div>
          <div className="text-[11px] text-slate-600">{sig.role}</div>
          <div className="text-[10px] text-slate-500">{sig.organization}</div>
        </div>
      ))}
    </div>
  );
}
