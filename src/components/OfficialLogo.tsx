import { INSTITUTIONAL_META } from '../data/activitiesData';
import { OFFICIAL_LOGO_DATA_URL } from '../utils/officialLogoBase64';

interface OfficialLogoProps {
  className?: string;
  frameClassName?: string;
  framed?: boolean;
  /**
   * Explicit inline pixel height fallback so standalone print/offline HTML
   * without Tailwind always renders the logo at proper document-header scale.
   */
  heightPx?: number;
}

export function OfficialLogo({
  className = 'h-9 w-auto',
  frameClassName = '',
  framed = true,
  heightPx,
}: OfficialLogoProps) {
  const resolvedHeightPx =
    heightPx ??
    (className.includes('h-12')
      ? 40
      : className.includes('h-10')
        ? 38
        : className.includes('h-8')
          ? 30
          : className.includes('h-7')
            ? 28
            : 34);

  const img = (
    <img
      src={OFFICIAL_LOGO_DATA_URL}
      alt={INSTITUTIONAL_META.empresa}
      className={`sgm-official-logo-img block shrink-0 object-contain select-none ${className}`}
      style={{
        height: `${resolvedHeightPx}px`,
        maxHeight: `${resolvedHeightPx}px`,
        width: 'auto',
        display: 'block',
        objectFit: 'contain',
      }}
      decoding="sync"
    />
  );

  if (!framed) {
    return img;
  }

  return (
    <span
      className={`sgm-official-logo-frame inline-flex shrink-0 items-center justify-center rounded-md border border-slate-200 bg-white px-1.5 py-1 ${frameClassName}`}
      style={{
        display: 'inline-flex',
        flexShrink: 0,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: '#ffffff',
        border: '1px solid #cbd5e1',
        borderRadius: '6px',
        padding: '3px 5px',
      }}
    >
      {img}
    </span>
  );
}
