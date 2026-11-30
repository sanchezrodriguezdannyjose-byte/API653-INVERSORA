interface DesignerCreditProps {
  dark?: boolean;
  className?: string;
}

export function DesignerCredit({ dark = false, className = '' }: DesignerCreditProps) {
  return (
    <div
      className={`no-print flex shrink-0 items-center justify-end border-t px-4 py-1.5 text-[10px] font-semibold tracking-wide select-none ${
        dark
          ? 'border-slate-800 bg-slate-950 text-[#D4AF37]'
          : 'border-amber-200/70 bg-slate-50/90 text-[#B8860B]'
      } ${className}`}
    >
      Sistema diseñado por: Ing. Danny José Sánchez Rodríguez
    </div>
  );
}
