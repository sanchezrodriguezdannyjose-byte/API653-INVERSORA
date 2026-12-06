import { ReactNode, useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { CheckCircle2, QrCode, Radio } from 'lucide-react';
import { OfficialLogo } from '../OfficialLogo';
import {
  BrochureActivitySection,
  BrochureProfileConfig,
  getBrochureFontConfig,
  getBrochurePalette,
} from '../../utils/brochureDataAndStorage';
import { buildContactQrPayload } from '../../utils/brochureEditorialExport';

interface EditorialPreviewProps {
  profile: BrochureProfileConfig;
  activities: BrochureActivitySection[];
  resolvedImages: Record<string, string>;
  resolvedSecondaryImages?: Record<string, string>;
  renderPhotoButton: (slotId: string, lightOnDark?: boolean) => ReactNode;
  renderImageSlot?: (params: {
    slotId: string;
    primaryUrl: string;
    secondaryUrl?: string;
    alt: string;
    caption?: string;
    heightClass?: string;
  }) => ReactNode;
}

function EditorialPhotoSlot({
  primaryUrl,
  secondaryUrl,
  alt,
  heightClass = 'h-44',
}: {
  primaryUrl: string;
  secondaryUrl?: string;
  alt: string;
  heightClass?: string;
}) {
  if (secondaryUrl) {
    return (
      <div className="grid grid-cols-2 gap-2">
        <img
          src={primaryUrl}
          alt={`${alt} (Foto 1)`}
          className={`${heightClass} w-full rounded object-cover`}
        />
        <img
          src={secondaryUrl}
          alt={`${alt} (Foto 2)`}
          className={`${heightClass} w-full rounded object-cover`}
        />
      </div>
    );
  }
  return (
    <img
      src={primaryUrl}
      alt={alt}
      className={`${heightClass} w-full rounded object-cover`}
    />
  );
}

function useLiveQrDataUrl(
  profile: BrochureProfileConfig,
  activities: BrochureActivitySection[],
  resolvedImages: Record<string, string>
): string | null {
  const [qrUrl, setQrUrl] = useState<string | null>(null);
  const pal = getBrochurePalette(profile.stylePaletteId);

  useEffect(() => {
    let active = true;
    const text = buildContactQrPayload({
      profile,
      activities,
      resolvedImages,
    });
    void QRCode.toDataURL(text, {
      errorCorrectionLevel: 'M',
      margin: 1,
      width: 240,
      color: { dark: `#${pal.primaryDarkHex}`, light: '#FFFFFF' },
    })
      .then((url) => {
        if (active) setQrUrl(url);
      })
      .catch(() => {
        if (active) setQrUrl(null);
      });
    return () => {
      active = false;
    };
  }, [profile, activities, resolvedImages, pal.primaryDarkHex]);

  return qrUrl;
}

// ============================================================================
// VISTA EDITORIAL: DOSSIER CARTA VERTICAL 6 PÁGINAS (MODELO WA0055 CLARO)
// ============================================================================
export function Letter5PageBrochurePreview({
  profile,
  activities,
  resolvedImages,
  resolvedSecondaryImages = {},
  renderPhotoButton,
  renderImageSlot,
}: EditorialPreviewProps) {
  const qrUrl = useLiveQrDataUrl(profile, activities, resolvedImages);
  const pal = getBrochurePalette(profile.stylePaletteId);
  const fontCfg = getBrochureFontConfig(profile.fontFamilyId);
  const isSimple = profile.layoutDensity === 'simple';
  const saneamientoAct =
    activities.find((a) => a.id === 'saneamiento_fosas') ?? activities[0];
  const vacuumAct =
    activities.find((a) => a.id === 'vacuum_crudo') ?? activities[1];
  const equipAct =
    activities.find((a) => a.id === 'alquiler_equipos') ?? activities[2];
  const sandAct =
    activities.find((a) => a.id === 'sandblasting') ?? activities[3];
  const soldaduraAct =
    activities.find((a) => a.id === 'soldadura_piso') ?? activities[4];
  const techAct =
    activities.find((a) => a.isTechAlliance) ?? activities[activities.length - 1];

  const galleryActivities = [saneamientoAct, vacuumAct, sandAct, soldaduraAct];

  return (
    <div className={`space-y-6 ${fontCfg.twClass}`}>
      <div className={`rounded-xl border ${pal.tw.softBorder} ${pal.tw.softSurface} px-4 py-3 text-xs text-slate-700`}>
        <span className={`font-bold ${pal.tw.headingText}`}>
          Maquetación Dossier Corporativo Tamaño Carta (6 Páginas · {isSimple ? 'Vista Simple' : 'Vista Detallada'}):
        </span>{' '}
        Distribución editorial con fondos blancos, acentos corporativos claros, evidencia operativa con arrastre de hasta 2 fotos por bloque, alianza de telemetría y ficha comercial con QR.
      </div>

      {/* PÁGINA 1: PORTADA & QUIÉNES SOMOS */}
      <article className="mx-auto max-w-4xl overflow-hidden rounded-xl border border-slate-300 bg-white shadow-xs">
        <div className="px-6 pt-5 sm:px-10">
          <div className={`h-1.5 w-full ${pal.tw.topBarPrimary}`} />
          <div className={`mt-0.5 h-0.5 w-full ${pal.tw.topBarAccent}`} />
        </div>
        <div className="space-y-6 p-6 sm:p-10">
          <div className={`flex flex-wrap items-center gap-4 border-b ${pal.tw.dividerAccent} pb-4`}>
            <OfficialLogo heightPx={54} framed={false} />
            <div className="min-w-0 flex-1">
              <div className={`text-[11px] font-bold uppercase tracking-wider ${pal.tw.accentText}`}>
                Dossier Corporativo · Saneamiento, Sandblasting, API 653 &amp; Telemetría
              </div>
              <h1 className={`text-xl font-extrabold tracking-tight ${pal.tw.headingText} sm:text-2xl`}>
                {profile.companyName.toUpperCase()}
              </h1>
              <p className="text-xs italic text-slate-600">{profile.tagline}</p>
              <div className="mt-1 text-[11px] font-semibold text-slate-700">
                {profile.rif} · República Bolivariana de Venezuela · Sector Petrolero e Industrial
              </div>
            </div>
          </div>

          <div className="space-y-3">
            <h2 className={`text-base font-extrabold tracking-tight ${pal.tw.headingText} sm:text-lg`}>
              QUIÉNES SOMOS &amp; PROPUESTA DE VALOR
            </h2>
            <p className="text-sm font-semibold leading-snug text-slate-800">
              {profile.heroTitle}
            </p>
            <p className="text-xs leading-relaxed text-slate-600 sm:text-sm">
              {profile.heroSummary}
            </p>
          </div>

          {renderImageSlot ? (
            renderImageSlot({
              slotId: 'cover_hero',
              primaryUrl: resolvedImages.cover_hero,
              secondaryUrl: resolvedSecondaryImages.cover_hero,
              alt: 'Portada Dossier Tamaño Carta',
              caption: profile.coverCaption,
              heightClass: 'h-60 sm:h-72',
            })
          ) : (
            <figure className="rounded-lg border border-slate-300 bg-slate-50 p-2.5">
              <EditorialPhotoSlot
                primaryUrl={resolvedImages.cover_hero}
                secondaryUrl={resolvedSecondaryImages.cover_hero}
                alt="Portada Dossier Tamaño Carta"
                heightClass="h-60 sm:h-72"
              />
              <figcaption className="mt-2.5 flex flex-wrap items-center justify-between gap-2 px-1">
                <span className="text-xs italic text-slate-600">
                  {profile.coverCaption}
                </span>
                {renderPhotoButton('cover_hero')}
              </figcaption>
            </figure>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 pt-3 text-[11px] text-slate-500">
            <span>
              {profile.companyName} · {profile.rif} · Saneamiento, Equipos, API 653 &amp; Telemetría
            </span>
            <span className="font-semibold text-slate-700">Página 1 de 6</span>
          </div>
        </div>
      </article>

      {/* PÁGINA 2: DIRECCIONAMIENTO ESTRATÉGICO, SIAHO Y SERVICIOS 01–02 */}
      <article className="mx-auto max-w-4xl overflow-hidden rounded-xl border border-slate-300 bg-white shadow-xs">
        <div className="px-6 pt-5 sm:px-10">
          <div className={`h-1.5 w-full ${pal.tw.topBarPrimary}`} />
          <div className={`mt-0.5 h-0.5 w-full ${pal.tw.topBarAccent}`} />
        </div>
        <div className="space-y-6 p-6 sm:p-10">
          <div>
            <h2 className={`text-base font-extrabold ${pal.tw.headingText} sm:text-lg`}>
              DIRECCIONAMIENTO ESTRATÉGICO
            </h2>
            <div className="mt-3 overflow-hidden rounded-lg border border-slate-300">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className={`${pal.tw.tableHeaderBg} text-white`}>
                    <th className="w-40 px-3.5 py-2.5 font-bold">PILAR</th>
                    <th className="px-3.5 py-2.5 font-bold">DECLARACIÓN CORPORATIVA</th>
                  </tr>
                </thead>
                <tbody>
                  {[
                    ['Misión', profile.missionText],
                    ['Visión', profile.visionText],
                    ['Valores Corporativos', profile.valuesText],
                  ].map(([pilar, decl]) => (
                    <tr key={pilar} className="border-t border-slate-300">
                      <th
                        scope="row"
                        className="border-r border-slate-300 bg-slate-50 px-3.5 py-2.5 font-bold text-slate-800"
                      >
                        {pilar}
                      </th>
                      <td className="bg-white px-3.5 py-2.5 leading-relaxed text-slate-700">
                        {decl}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className={`rounded-lg border ${pal.tw.accentBorder} ${pal.tw.accentSurface} p-4`}>
            <div className={`text-xs font-extrabold uppercase tracking-wide ${pal.tw.accentBadgeText}`}>
              Política Integrada de la Calidad, Seguridad y Ambiente (SIAHO)
            </div>
            <p className="mt-1 text-xs leading-relaxed text-slate-700">
              {profile.siahoPolicyText}
            </p>
          </div>

          <div className="space-y-4">
            <h3 className={`text-base font-extrabold ${pal.tw.headingText}`}>
              PORTAFOLIO DE SERVICIOS ESPECIALIZADOS
            </h3>
            {activities.slice(0, 2).map((act) => (
              <div key={act.id} className="space-y-1.5 border-b border-slate-200 pb-3.5 last:border-b-0">
                <div className={`text-sm font-bold ${pal.tw.headingText}`}>
                  {act.orderNumber}. {act.title}
                </div>
                <div className={`text-[11px] font-bold uppercase tracking-wide ${pal.tw.accentText}`}>
                  {act.categoryLabel} · {act.normativeTags}
                </div>
                <p className="text-xs leading-relaxed text-slate-600">{act.description}</p>
                {!isSimple && (
                  <ul className="space-y-1 pl-3 text-xs text-slate-700">
                    {act.highlights.map((hl, i) => (
                      <li key={i} className={`list-disc ${pal.tw.bulletMarker}`}>
                        {hl}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            ))}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 pt-3 text-[11px] text-slate-500">
            <span>{profile.companyName} · {profile.rif}</span>
            <span className="font-semibold text-slate-700">Página 2 de 6</span>
          </div>
        </div>
      </article>

      {/* PÁGINA 3: SERVICIOS 03–05 & MARCO NORMATIVO */}
      <article className="mx-auto max-w-4xl overflow-hidden rounded-xl border border-slate-300 bg-white shadow-xs">
        <div className="px-6 pt-5 sm:px-10">
          <div className={`h-1.5 w-full ${pal.tw.topBarPrimary}`} />
          <div className={`mt-0.5 h-0.5 w-full ${pal.tw.topBarAccent}`} />
        </div>
        <div className="space-y-5 p-6 sm:p-10">
          <div className="space-y-4">
            {activities.slice(2, 5).map((act) => (
              <div key={act.id} className="space-y-1.5 border-b border-slate-200 pb-3.5 last:border-b-0">
                <div className={`text-sm font-bold ${pal.tw.headingText}`}>
                  {act.orderNumber}. {act.title}
                </div>
                <div className={`text-[11px] font-bold uppercase tracking-wide ${pal.tw.accentText}`}>
                  {act.categoryLabel} · {act.normativeTags}
                </div>
                <p className="text-xs leading-relaxed text-slate-600">{act.description}</p>
                {!isSimple && (
                  <ul className="space-y-1 pl-3 text-xs text-slate-700">
                    {act.highlights.map((hl, i) => (
                      <li key={i} className={`list-disc ${pal.tw.bulletMarker}`}>
                        {hl}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            ))}
          </div>

          {!isSimple && (
            <div>
              <h3 className={`text-base font-extrabold ${pal.tw.headingText}`}>
                MARCO NORMATIVO Y ESTÁNDARES APLICADOS
              </h3>
              <div className="mt-2.5 overflow-hidden rounded-lg border border-slate-300">
                <table className="w-full border-collapse text-left text-xs">
                  <thead>
                    <tr className={`${pal.tw.tableHeaderBg} text-white`}>
                      <th className="w-44 px-3.5 py-2 font-bold">CÓDIGO / NORMA</th>
                      <th className="px-3.5 py-2 font-bold">ALCANCE DE APLICACIÓN</th>
                    </tr>
                  </thead>
                  <tbody>
                    {[
                      ['API 653 / API 650', 'Inspección, reemplazo de pisos, envolventes y pruebas hidrostáticas de tanques.'],
                      ['ASME Sec. IX / B31.3', 'Calificación de procedimientos y soldadores (WPS/PQR/WPQ) en piso y tuberías.'],
                      ['SSPC-SP10 / NACE', 'Limpieza abrasiva con sandblasting a metal casi blanco y control DFT / Holiday.'],
                      ['SIHO-A / RACDA', 'Saneamiento ambiental de fosas y acarreo seguro de crudo en camiones Vacuum.'],
                      ['ISA-5.1 / HART / SCADA', 'Instrumentación de campo, lazos 4-20 mA y telemetría remota con empresa aliada.'],
                    ].map(([code, desc]) => (
                      <tr key={code} className="border-t border-slate-300">
                        <th
                          scope="row"
                          className={`border-r border-slate-300 bg-slate-50 px-3.5 py-2 font-bold ${pal.tw.headingText}`}
                        >
                          {code}
                        </th>
                        <td className="bg-white px-3.5 py-2 text-slate-700">{desc}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 pt-3 text-[11px] text-slate-500">
            <span>{profile.companyName} · {profile.rif}</span>
            <span className="font-semibold text-slate-700">Página 3 de 6</span>
          </div>
        </div>
      </article>

      {/* PÁGINA 4: EVIDENCIA OPERATIVA EN CAMPO (2x2 FOTOS LADO A LADO) */}
      <article className="mx-auto max-w-4xl overflow-hidden rounded-xl border border-slate-300 bg-white shadow-xs">
        <div className="px-6 pt-5 sm:px-10">
          <div className={`h-1.5 w-full ${pal.tw.topBarPrimary}`} />
          <div className={`mt-0.5 h-0.5 w-full ${pal.tw.topBarAccent}`} />
        </div>
        <div className="space-y-5 p-6 sm:p-10">
          <div>
            <h2 className={`text-base font-extrabold ${pal.tw.headingText} sm:text-lg`}>
              EVIDENCIA OPERATIVA EN CAMPO
            </h2>
            <p className="mt-1 text-xs text-slate-600">
              Registro visual estratégico de saneamiento ambiental, acarreo Vacuum, sandblasting y soldadura API 653 (editable desde dispositivo):
            </p>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {galleryActivities.map((act) => (
              <div
                key={act.id}
                className="flex flex-col justify-between rounded-lg border border-slate-300 bg-white p-2.5"
              >
                {renderImageSlot ? (
                  renderImageSlot({
                    slotId: act.id,
                    primaryUrl: resolvedImages[act.id] || act.defaultImageUrl,
                    secondaryUrl: resolvedSecondaryImages[act.id],
                    alt: act.title,
                    caption: `${act.orderNumber}. ${act.title}${isSimple ? '' : ` — ${act.subtitle}`}`,
                    heightClass: 'h-44',
                  })
                ) : (
                  <figure>
                    <EditorialPhotoSlot
                      primaryUrl={resolvedImages[act.id] || act.defaultImageUrl}
                      secondaryUrl={resolvedSecondaryImages[act.id]}
                      alt={act.title}
                      heightClass="h-44"
                    />
                    <figcaption className="mt-2.5 space-y-1 px-1">
                      <div className={`text-xs font-bold ${pal.tw.headingText}`}>
                        {act.orderNumber}. {act.title}
                      </div>
                      {!isSimple && (
                        <p className="text-[11px] leading-relaxed text-slate-600">
                          {act.description}
                        </p>
                      )}
                    </figcaption>
                    <div className="mt-2.5 flex justify-end border-t border-slate-100 pt-2">
                      {renderPhotoButton(act.id)}
                    </div>
                  </figure>
                )}
              </div>
            ))}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 pt-3 text-[11px] text-slate-500">
            <span>{profile.companyName} · {profile.rif}</span>
            <span className="font-semibold text-slate-700">Página 4 de 6</span>
          </div>
        </div>
      </article>

      {/* PÁGINA 5: EQUIPAMIENTO + ALIANZA TECNOLÓGICA (TELEMETRÍA) + VENTAJAS */}
      <article className="mx-auto max-w-4xl overflow-hidden rounded-xl border border-slate-300 bg-white shadow-xs">
        <div className="px-6 pt-5 sm:px-10">
          <div className={`h-1.5 w-full ${pal.tw.topBarPrimary}`} />
          <div className={`mt-0.5 h-0.5 w-full ${pal.tw.topBarAccent}`} />
        </div>
        <div className="space-y-5 p-6 sm:p-10">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {[equipAct, techAct].map((act) => (
              <div
                key={act.id}
                className={`flex flex-col justify-between rounded-lg border p-2.5 ${
                  act.isTechAlliance
                    ? `${pal.tw.softBorder} ${pal.tw.softSurface}`
                    : 'border-slate-300 bg-white'
                }`}
              >
                {renderImageSlot ? (
                  renderImageSlot({
                    slotId: act.id,
                    primaryUrl: resolvedImages[act.id] || act.defaultImageUrl,
                    secondaryUrl: resolvedSecondaryImages[act.id],
                    alt: act.title,
                    caption: `${act.orderNumber}. ${act.title}${isSimple ? '' : ` — ${act.subtitle}`}`,
                    heightClass: 'h-44',
                  })
                ) : (
                  <figure>
                    <EditorialPhotoSlot
                      primaryUrl={resolvedImages[act.id] || act.defaultImageUrl}
                      secondaryUrl={resolvedSecondaryImages[act.id]}
                      alt={act.title}
                      heightClass="h-44"
                    />
                    <figcaption className="mt-2.5 space-y-1 px-1">
                      <div className={`text-xs font-bold ${pal.tw.headingText}`}>
                        {act.orderNumber}. {act.title}
                      </div>
                      <p className="text-[11px] italic text-slate-600">{act.subtitle}</p>
                    </figcaption>
                    <div className="mt-2.5 flex justify-end border-t border-slate-200/70 pt-2">
                      {renderPhotoButton(act.id)}
                    </div>
                  </figure>
                )}
              </div>
            ))}
          </div>

          <div className={`rounded-lg border ${pal.tw.softBorder} ${pal.tw.softSurface} p-4`}>
            <div className={`flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider ${pal.tw.iconText}`}>
              <Radio className="h-3.5 w-3.5" />
              <span>Alianza Tecnológica · {profile.allyCompanyName}</span>
            </div>
            <div className={`mt-1 text-sm font-bold ${pal.tw.headingStrongText}`}>
              {profile.allyFocusHeadline}
            </div>
            <p className="mt-1 text-xs leading-relaxed text-slate-700">
              {techAct.description || profile.allySummary}
            </p>
            {!isSimple && (
              <ul className="mt-2 grid grid-cols-1 gap-1.5 text-xs text-slate-700 sm:grid-cols-2">
                {techAct.highlights.map((hl, i) => (
                  <li key={i} className="flex items-start gap-1.5">
                    <CheckCircle2 className={`mt-0.5 h-3.5 w-3.5 shrink-0 ${pal.tw.iconText}`} />
                    <span>{hl}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {!isSimple && (
            <div>
              <h3 className={`text-base font-extrabold ${pal.tw.headingText}`}>
                VENTAJAS COMPETITIVAS Y CAPACIDAD OPERATIVA
              </h3>
              <div className="mt-2.5 overflow-hidden rounded-lg border border-slate-300">
                <table className="w-full border-collapse text-left text-xs">
                  <thead>
                    <tr className={`${pal.tw.tableHeaderBg} text-white`}>
                      <th className="w-48 px-3.5 py-2 font-bold">FACTOR DIFERENCIADOR</th>
                      <th className="px-3.5 py-2 font-bold">BENEFICIO DIRECTO Y TECNOLOGÍA</th>
                    </tr>
                  </thead>
                  <tbody>
                    {[
                      ['Saneamiento & Vacuum Propio', 'Limpieza de fosas, extracción de lodos y acarreo certificado en unidades Vacuum.'],
                      ['Alquiler de Maquinaria', 'Compresores, tolvas de sandblasting, máquinas de soldar, generadores y grúas.'],
                      ['Sandblasting & API 653', 'Preparación abrasiva SSPC-SP10, esquemas epóxicos y soldadura de piso ASME IX.'],
                      ['Instrumentación & Telemetría', 'Medición radar de nivel, lazos 4-20 mA / HART, transmisión LoRaWAN/LTE y SCADA.'],
                      ['Trazabilidad Documental', 'Entrega de dossier completo: registros NDT, espesores DFT y pruebas hidrostáticas.'],
                    ].map(([f, b]) => (
                      <tr key={f} className="border-t border-slate-300">
                        <th
                          scope="row"
                          className="border-r border-slate-300 bg-slate-50 px-3.5 py-2 font-bold text-slate-800"
                        >
                          {f}
                        </th>
                        <td className="bg-white px-3.5 py-2 text-slate-700">{b}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 pt-3 text-[11px] text-slate-500">
            <span>{profile.companyName} · {profile.rif}</span>
            <span className="font-semibold text-slate-700">Página 5 de 6</span>
          </div>
        </div>
      </article>

      {/* PÁGINA 6: INFORMACIÓN CORPORATIVA Y CONTACTO COMERCIAL + QR */}
      <article className="mx-auto max-w-4xl overflow-hidden rounded-xl border border-slate-300 bg-white shadow-xs">
        <div className="px-6 pt-5 sm:px-10">
          <div className={`h-1.5 w-full ${pal.tw.topBarPrimary}`} />
          <div className={`mt-0.5 h-0.5 w-full ${pal.tw.topBarAccent}`} />
        </div>
        <div className="space-y-6 p-6 sm:p-10">
          <div className={`flex flex-wrap items-start justify-between gap-4 border-b ${pal.tw.dividerAccent} pb-4`}>
            <div>
              <div className={`text-[11px] font-bold uppercase tracking-widest ${pal.tw.accentText}`}>
                Dossier Corporativo · Ficha Institucional y Procura
              </div>
              <h2 className={`mt-1 text-lg font-extrabold ${pal.tw.headingText} sm:text-xl`}>
                INFORMACIÓN CORPORATIVA Y CONTACTO COMERCIAL
              </h2>
            </div>
            <OfficialLogo heightPx={46} framed={false} />
          </div>

          <p className="text-xs leading-relaxed text-slate-600 sm:text-sm">
            {profile.commercialContactIntro}
          </p>

          <div className="overflow-hidden rounded-lg border border-slate-300">
            <table className="w-full table-fixed border-collapse text-left text-xs sm:text-sm">
              <tbody>
                {profile.commercialContactRows.map((row) => (
                  <tr
                    key={row.id}
                    className="border-b border-slate-300 last:border-b-0"
                  >
                    <th
                      scope="row"
                      className="w-[38%] break-words border-r border-slate-300 bg-slate-100 px-3 py-2.5 text-[11px] font-bold text-slate-800 sm:w-[34%] sm:px-4 sm:text-xs"
                    >
                      {row.label}
                    </th>
                    <td className="break-words px-3 py-2.5 font-semibold text-slate-900 sm:px-4">
                      {row.value}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className={`flex flex-col items-start justify-between gap-4 rounded-lg border ${pal.tw.softBorder} ${pal.tw.softSurface} p-5 sm:flex-row sm:items-center`}>
            <div className="space-y-1 text-xs text-slate-700">
              <div className={`font-bold ${pal.tw.headingStrongText}`}>
                Cierre Institucional &amp; Atención Comercial
              </div>
              <div>
                Correo:{' '}
                <span className={`font-semibold ${pal.tw.headingText}`}>
                  {profile.contactEmail}
                </span>
              </div>
              <div>Teléfono: {profile.contactPhone}</div>
              <div className="text-[11px] text-slate-600">{profile.contactAddress}</div>
            </div>

            <div className="flex flex-col items-center rounded-lg border border-slate-300 bg-white p-2.5">
              {qrUrl ? (
                <img
                  src={qrUrl}
                  alt="Código QR Ficha Comercial"
                  className="h-24 w-24"
                />
              ) : (
                <QrCode className={`h-20 w-20 ${pal.tw.headingText}`} />
              )}
              <span className={`mt-1 text-[9px] font-bold tracking-wide ${pal.tw.headingText}`}>
                FICHA QR DIRECTA
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 pt-3 text-[11px] text-slate-500">
            <span>{profile.companyName} · {profile.rif}</span>
            <span className="font-semibold text-slate-700">Página 6 de 6</span>
          </div>
        </div>
      </article>
    </div>
  );
}

// ============================================================================
// VISTA EDITORIAL: TRÍPTICO PLEGABLE 6 CARAS CLARAS (MODELO WA0056)
// ============================================================================
export function TrifoldBrochurePreview({
  profile,
  activities,
  resolvedImages,
  resolvedSecondaryImages = {},
  renderPhotoButton,
  renderImageSlot,
}: EditorialPreviewProps) {
  const qrUrl = useLiveQrDataUrl(profile, activities, resolvedImages);
  const pal = getBrochurePalette(profile.stylePaletteId);
  const fontCfg = getBrochureFontConfig(profile.fontFamilyId);
  const isSimple = profile.layoutDensity === 'simple';
  const saneamientoAct =
    activities.find((a) => a.id === 'saneamiento_fosas') ?? activities[0];
  const vacuumAct =
    activities.find((a) => a.id === 'vacuum_crudo') ?? activities[1];
  const equipAct =
    activities.find((a) => a.id === 'alquiler_equipos') ?? activities[2];
  const sandAct =
    activities.find((a) => a.id === 'sandblasting') ?? activities[3];
  const soldaduraAct =
    activities.find((a) => a.id === 'soldadura_piso') ?? activities[4];
  const techAct =
    activities.find((a) => a.isTechAlliance) ?? activities[activities.length - 1];

  return (
    <div className={`space-y-6 ${fontCfg.twClass}`}>
      <div className={`rounded-xl border ${pal.tw.softBorder} ${pal.tw.softSurface} px-4 py-3 text-xs text-slate-700`}>
        <span className={`font-bold ${pal.tw.headingText}`}>
          Diagramación Tríptico Corporativo (2 Hojas Carta Horizontal · {isSimple ? 'Vista Simple' : 'Vista Detallada'}):
        </span>{' '}
        Frente y reverso siguiendo la distribución exacta del modelo de referencia, con arrastre de hasta 2 fotos por panel, recorte y ajuste automático a márgenes.
      </div>

      {/* HOJA 1 — FRENTE (Portada Clara | Quiénes Somos + Foto | Servicios Medulares) */}
      <section className="space-y-2">
        <div className="flex items-center justify-between px-1 text-xs font-bold uppercase tracking-wider text-slate-700">
          <span>Hoja 1 — Tríptico Frente (Portada | Quiénes Somos | Servicios Medulares)</span>
          <span className={`text-[11px] font-semibold ${pal.tw.headingText}`}>Página 1 de 2</span>
        </div>

        <div className="grid grid-cols-1 overflow-hidden rounded-xl border border-slate-300 bg-white shadow-xs lg:grid-cols-3 lg:divide-x lg:divide-dashed lg:divide-slate-300">
          {/* Panel 1 (Izq): Portada Suave */}
          <div className={`flex flex-col justify-between ${pal.tw.trifoldCoverBg} p-6`}>
            <div>
              <div className={`mb-4 h-1.5 w-full rounded-full ${pal.tw.topBarPrimary}`} />
              <div className={`rounded-lg border ${pal.tw.softBorder} bg-white p-2.5 text-center`}>
                <OfficialLogo framed={false} heightPx={46} />
              </div>
              <div className={`mt-4 text-[10px] font-bold uppercase tracking-wider ${pal.tw.accentText}`}>
                Dossier Corporativo
              </div>
              <h2 className={`mt-1 text-lg font-extrabold leading-snug ${pal.tw.headingText}`}>
                {profile.companyName.toUpperCase()}
              </h2>
              <p className={`mt-1 text-xs italic ${pal.tw.iconText}`}>{profile.tagline}</p>

              <div className={`my-3 h-0.5 w-full border-t-2 ${pal.tw.dividerAccent}`} />
              <p className="text-xs leading-relaxed text-slate-700">
                Saneamiento ambiental, limpieza de fosas, acarreo en camiones vacuum, alquiler de maquinaria, sandblasting, soldadura API 653 y telemetría SCADA.
              </p>

              <div className="mt-4">
                {renderImageSlot ? (
                  renderImageSlot({
                    slotId: 'cover_hero',
                    primaryUrl: resolvedImages.cover_hero,
                    secondaryUrl: resolvedSecondaryImages.cover_hero,
                    alt: 'Portada Tríptico',
                    caption: profile.coverCaption,
                    heightClass: 'h-36',
                  })
                ) : (
                  <figure className={`rounded-lg border ${pal.tw.softBorder} bg-white p-2`}>
                    <EditorialPhotoSlot
                      primaryUrl={resolvedImages.cover_hero}
                      secondaryUrl={resolvedSecondaryImages.cover_hero}
                      alt="Portada Tríptico"
                      heightClass="h-36"
                    />
                    <figcaption className="mt-1.5 text-center text-[11px] italic text-slate-600">
                      {profile.coverCaption}
                    </figcaption>
                    <div className="mt-2 flex justify-center">
                      {renderPhotoButton('cover_hero')}
                    </div>
                  </figure>
                )}
              </div>
            </div>

            <div className={`mt-4 border-t ${pal.tw.softBorder} pt-2.5 text-[11px] font-bold ${pal.tw.headingText}`}>
              {profile.rif} · República Bolivariana de Venezuela
            </div>
          </div>

          {/* Panel 2 (Centro): Quiénes Somos + Foto + Misión y Visión */}
          <div className="flex flex-col justify-between bg-white p-6">
            <div>
              <div className={`mb-4 h-1.5 w-full rounded-full ${pal.tw.topBarAccent}`} />
              <h3 className={`text-base font-extrabold ${pal.tw.headingText}`}>QUIÉNES SOMOS</h3>
              <p className="mt-2 text-xs leading-relaxed text-slate-600">
                {profile.heroSummary}
              </p>

              <div className="mt-4">
                {renderImageSlot ? (
                  renderImageSlot({
                    slotId: saneamientoAct.id,
                    primaryUrl: resolvedImages[saneamientoAct.id] || saneamientoAct.defaultImageUrl,
                    secondaryUrl: resolvedSecondaryImages[saneamientoAct.id],
                    alt: saneamientoAct.title,
                    caption: saneamientoAct.title,
                    heightClass: 'h-36',
                  })
                ) : (
                  <figure className="rounded-lg border border-slate-300 bg-slate-50 p-2">
                    <EditorialPhotoSlot
                      primaryUrl={resolvedImages[saneamientoAct.id] || saneamientoAct.defaultImageUrl}
                      secondaryUrl={resolvedSecondaryImages[saneamientoAct.id]}
                      alt={saneamientoAct.title}
                      heightClass="h-36"
                    />
                    <figcaption className="mt-1.5 text-center text-[11px] italic text-slate-600">
                      {saneamientoAct.title}
                    </figcaption>
                    <div className="mt-2 flex justify-center">
                      {renderPhotoButton(saneamientoAct.id)}
                    </div>
                  </figure>
                )}
              </div>

              <div className="mt-4 space-y-2">
                <h4 className={`text-sm font-extrabold ${pal.tw.headingText}`}>
                  MISIÓN &amp; VISIÓN
                </h4>
                <p className="text-xs leading-relaxed text-slate-700">
                  <strong className="text-slate-900">Misión:</strong> {profile.missionText}
                </p>
                <p className="text-xs leading-relaxed text-slate-700">
                  <strong className="text-slate-900">Visión:</strong> {profile.visionText}
                </p>
              </div>
            </div>

            <div className="mt-4 border-t border-slate-200 pt-2.5 text-right text-[10px] font-medium text-slate-500">
              Página 1 de 2 (Panel Central)
            </div>
          </div>

          {/* Panel 3 (Der): Servicios Medulares */}
          <div className="flex flex-col justify-between bg-white p-6">
            <div>
              <div className={`mb-4 h-1.5 w-full rounded-full ${pal.tw.topBarPrimary}`} />
              <h3 className={`text-base font-extrabold ${pal.tw.headingText}`}>
                SERVICIOS MEDULARES
              </h3>
              <div className="mt-3 space-y-3.5">
                {[saneamientoAct, vacuumAct, equipAct, sandAct].map((act, idx) => (
                  <div key={act.id} className="space-y-1">
                    <div className={`text-xs font-extrabold ${pal.tw.headingText}`}>
                      {idx + 1}. {act.title}
                    </div>
                    {!isSimple ? (
                      <ul className="space-y-1 pl-4 text-[11px] text-slate-700">
                        {act.highlights.slice(0, 3).map((hl, i) => (
                          <li key={i} className={`list-disc ${pal.tw.bulletMarker}`}>
                            {hl}
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <p className="text-[11px] text-slate-600">{act.subtitle}</p>
                    )}
                  </div>
                ))}
              </div>
            </div>

            <div className="mt-4 border-t border-slate-200 pt-2.5 text-right text-[10px] font-medium text-slate-500">
              Página 1 de 2 (Panel Derecho)
            </div>
          </div>
        </div>
      </section>

      {/* HOJA 2 — REVERSO (Soldadura & Sandblasting | Telemetría & Tabla | Contáctenos) */}
      <section className="space-y-2">
        <div className="flex items-center justify-between px-1 text-xs font-bold uppercase tracking-wider text-slate-700">
          <span>Hoja 2 — Tríptico Reverso (Soldadura API 653 | Telemetría | Contáctenos)</span>
          <span className={`text-[11px] font-semibold ${pal.tw.headingText}`}>Página 2 de 2</span>
        </div>

        <div className="grid grid-cols-1 overflow-hidden rounded-xl border border-slate-300 bg-white shadow-xs lg:grid-cols-3 lg:divide-x lg:divide-dashed lg:divide-slate-300">
          {/* Panel 1 (Izq): Soldadura API 653 & Sandblasting + Foto + Calidad */}
          <div className="flex flex-col justify-between bg-white p-6">
            <div>
              <div className={`mb-4 h-1.5 w-full rounded-full ${pal.tw.topBarPrimary}`} />
              <h3 className={`text-base font-extrabold ${pal.tw.headingText}`}>
                SOLDADURA API 653 &amp; SANDBLASTING
              </h3>
              <p className="mt-2 text-xs leading-relaxed text-slate-600">
                {soldaduraAct.description}
              </p>

              <div className="mt-3.5">
                {renderImageSlot ? (
                  renderImageSlot({
                    slotId: soldaduraAct.id,
                    primaryUrl: resolvedImages[soldaduraAct.id] || soldaduraAct.defaultImageUrl,
                    secondaryUrl: resolvedSecondaryImages[soldaduraAct.id],
                    alt: soldaduraAct.title,
                    caption: 'Soldadura de piso API 653 y preparación abrasiva SSPC-SP10.',
                    heightClass: 'h-36',
                  })
                ) : (
                  <figure className="rounded-lg border border-slate-300 bg-slate-50 p-2">
                    <EditorialPhotoSlot
                      primaryUrl={resolvedImages[soldaduraAct.id] || soldaduraAct.defaultImageUrl}
                      secondaryUrl={resolvedSecondaryImages[soldaduraAct.id]}
                      alt={soldaduraAct.title}
                      heightClass="h-36"
                    />
                    <figcaption className="mt-1.5 text-center text-[11px] italic text-slate-600">
                      Soldadura de piso API 653 y preparación abrasiva SSPC-SP10.
                    </figcaption>
                    <div className="mt-2 flex flex-wrap justify-center gap-1.5">
                      {renderPhotoButton(soldaduraAct.id)}
                    </div>
                  </figure>
                )}
              </div>

              <div className={`mt-4 rounded-lg border ${pal.tw.accentBorder} ${pal.tw.accentSurface} p-3.5`}>
                <div className={`text-[11px] font-extrabold uppercase ${pal.tw.accentBadgeText}`}>
                  Calidad Garantizada &amp; SIAHO
                </div>
                <p className="mt-1 text-[11px] leading-relaxed text-slate-700">
                  {profile.siahoPolicyText}
                </p>
              </div>
            </div>

            <div className="mt-4 border-t border-slate-200 pt-2.5 text-right text-[10px] font-medium text-slate-500">
              Página 2 de 2 (Panel Izquierdo)
            </div>
          </div>

          {/* Panel 2 (Centro): Instrumentación & Telemetría + Foto + Tabla */}
          <div className="flex flex-col justify-between bg-white p-6">
            <div>
              <div className={`mb-4 h-1.5 w-full rounded-full ${pal.tw.topBarPrimary}`} />
              <h3 className={`text-base font-extrabold ${pal.tw.headingText}`}>
                INSTRUMENTACIÓN Y TELEMETRÍA
              </h3>
              <p className="mt-2 text-xs leading-relaxed text-slate-600">
                {techAct.description || profile.allySummary}
              </p>

              <div className="mt-3.5">
                {renderImageSlot ? (
                  renderImageSlot({
                    slotId: techAct.id,
                    primaryUrl: resolvedImages[techAct.id] || techAct.defaultImageUrl,
                    secondaryUrl: resolvedSecondaryImages[techAct.id],
                    alt: techAct.title,
                    caption: 'Sensórica 4-20 mA / HART y supervisión SCADA con empresa aliada.',
                    heightClass: 'h-36',
                  })
                ) : (
                  <figure className={`rounded-lg border ${pal.tw.softBorder} ${pal.tw.softSurface} p-2`}>
                    <EditorialPhotoSlot
                      primaryUrl={resolvedImages[techAct.id] || techAct.defaultImageUrl}
                      secondaryUrl={resolvedSecondaryImages[techAct.id]}
                      alt={techAct.title}
                      heightClass="h-36"
                    />
                    <figcaption className="mt-1.5 text-center text-[11px] italic text-slate-600">
                      Sensórica 4-20 mA / HART y supervisión SCADA con empresa aliada.
                    </figcaption>
                    <div className="mt-2 flex justify-center">
                      {renderPhotoButton(techAct.id)}
                    </div>
                  </figure>
                )}
              </div>

              {!isSimple && (
                <div className="mt-4 overflow-hidden rounded-lg border border-slate-300">
                  <table className="w-full border-collapse text-left text-[11px]">
                    <thead>
                      <tr className={`${pal.tw.tableHeaderBg} text-white`}>
                        <th className="px-2.5 py-1.5 font-bold">SISTEMA / NORMA</th>
                        <th className="px-2.5 py-1.5 font-bold">ALCANCE</th>
                      </tr>
                    </thead>
                    <tbody>
                      {[
                        ['Nivel / Radar', 'Medición continua en tanques y fosas'],
                        ['LoRaWAN / SCADA', 'Telemetría inalámbrica remota 24/7'],
                        ['API 653 / SSPC', 'Soldadura de piso y sandblasting'],
                        ['Vacuum / Equipos', 'Acarreo de crudo y alquiler de flota'],
                      ].map(([k, v]) => (
                        <tr key={k} className="border-t border-slate-200">
                          <th
                            scope="row"
                            className={`border-r border-slate-200 bg-slate-50 px-2.5 py-1.5 font-bold ${pal.tw.headingText}`}
                          >
                            {k}
                          </th>
                          <td className="bg-white px-2.5 py-1.5 text-slate-700">{v}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            <div className="mt-4 border-t border-slate-200 pt-2.5 text-right text-[10px] font-medium text-slate-500">
              Página 2 de 2 (Panel Central)
            </div>
          </div>

          {/* Panel 3 (Der): CONTÁCTENOS (Soft Slate + Mint Disponibilidad + QR) */}
          <div className={`flex flex-col justify-between ${pal.tw.trifoldContactBg} p-6`}>
            <div className="space-y-3">
              <div className={`mb-1 h-1.5 w-full rounded-full ${pal.tw.topBarPrimary}`} />
              <div className="text-[10px] font-bold uppercase tracking-widest text-slate-500">
                Contáctenos
              </div>
              <h3 className={`text-base font-extrabold ${pal.tw.headingText}`}>
                Alianzas Comerciales &amp; Procura
              </h3>
              <p className="text-[11px] italic leading-relaxed text-slate-600">
                {profile.commercialContactIntro}
              </p>

              <div className="overflow-hidden rounded-lg border border-slate-300 bg-white">
                <table className="w-full table-fixed border-collapse text-left text-[11px]">
                  <tbody>
                    {[
                      ...profile.commercialContactRows.slice(0, 5),
                      { id: 'email_row', label: 'CORREO', value: profile.contactEmail },
                    ].map((row) => (
                      <tr
                        key={row.id}
                        className="border-b border-slate-200 last:border-b-0"
                      >
                        <th
                          scope="row"
                          className={`w-[36%] break-words border-r border-slate-200 bg-slate-50 px-2 py-1.5 text-[10px] font-bold ${pal.tw.headingText}`}
                        >
                          {row.label}
                        </th>
                        <td className="break-words px-2 py-1.5 font-semibold text-slate-900">
                          {row.value}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="rounded-lg border border-emerald-300 bg-emerald-50 p-3">
                <div className="text-[10px] font-extrabold uppercase text-emerald-800">
                  Disponibilidad en Campo
                </div>
                <p className="mt-0.5 text-[11px] leading-snug text-emerald-900">
                  Cuadrillas técnicas, camiones Vacuum y flota de equipos propios listos para movilización inmediata.
                </p>
              </div>
            </div>

            <div className="mt-4 flex items-center gap-3 rounded-lg border border-slate-300 bg-white p-2.5">
              <div className="shrink-0">
                {qrUrl ? (
                  <img src={qrUrl} alt="QR Contacto" className="h-14 w-14" />
                ) : (
                  <QrCode className={`h-12 w-12 ${pal.tw.headingText}`} />
                )}
              </div>
              <div className="min-w-0 text-[10px]">
                <div className={`font-bold ${pal.tw.headingText}`}>{profile.companyName}</div>
                <div className="text-slate-600">Solidez y Confianza Industrial</div>
                <div className={`font-medium ${pal.tw.iconText}`}>Escanee QR para contacto directo</div>
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
