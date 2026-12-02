import { INSTITUTIONAL_META } from '../data/activitiesData';

interface OfficialLogoProps {
  className?: string;
  frameClassName?: string;
  framed?: boolean;
}

export function OfficialLogo({
  className = 'h-9 w-auto',
  frameClassName = '',
  framed = true,
}: OfficialLogoProps) {
  const img = (
    <img
      src={INSTITUTIONAL_META.officialLogoPath}
      alt={INSTITUTIONAL_META.empresa}
      className={`block shrink-0 object-contain select-none ${className}`}
      decoding="async"
    />
  );

  if (!framed) {
    return img;
  }

  return (
    <span
      className={`inline-flex shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-white px-2 py-1 ${frameClassName}`}
    >
      {img}
    </span>
  );
}
