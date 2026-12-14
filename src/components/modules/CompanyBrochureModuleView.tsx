import { useEffect, useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  BookOpen,
  Building2,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Cpu,
  Download,
  Edit3,
  FileText,
  Film,
  Layers,
  LayoutGrid,
  LayoutList,
  Loader2,
  Mail,
  MapPin,
  Palette,
  Phone,
  Plus,
  Presentation,
  Radio,
  RotateCcw,
  Trash2,
  Type,
} from 'lucide-react';
import { OfficialLogo } from '../OfficialLogo';
import {
  BROCHURE_DEFAULT_ACTIVITIES,
  BROCHURE_FONT_OPTIONS,
  BROCHURE_STYLE_PALETTES,
  BrochureActivityId,
  BrochureActivitySection,
  BrochureCorporateContactRow,
  BrochureCustomPhotoEntry,
  BrochureFontFamilyId,
  BrochureLayoutDensity,
  BrochureProfileConfig,
  BrochureStylePaletteId,
  BrochureTextOverrideMap,
  DEFAULT_BROCHURE_PROFILE,
  DEFAULT_COMMERCIAL_CONTACT_ROWS,
  compressUploadedPhotoFile,
  deleteBrochureCustomPhoto,
  getBrochureFontConfig,
  getBrochurePalette,
  loadAllBrochureCustomPhotos,
  loadBrochureProfile,
  loadBrochureTextOverrides,
  saveBrochureCustomPhoto,
  saveBrochureProfile,
  saveBrochureTextOverrides,
} from '../../utils/brochureDataAndStorage';
import { subscribeCloudStoreUpdated } from '../../utils/cloudSyncBus';
import {
  generateCompanyBrochureDocxBlob,
  generateCompanyBrochurePdfBlob,
  triggerFileDownload,
} from '../../utils/brochureExport';
import {
  generateLetter5PageBrochureDocxBlob,
  generateLetter5PageBrochurePdfBlob,
  generateTrifoldBrochureDocxBlob,
  generateTrifoldBrochurePdfBlob,
} from '../../utils/brochureEditorialExport';
import {
  Letter5PageBrochurePreview,
  TrifoldBrochurePreview,
} from './BrochureEditorialPreviews';
import { BrochureImageSlotManager } from './BrochureImageSlotManager';
import { BrochurePromoVideo3DStudio } from './BrochurePromoVideo3DStudio';

type BrochureViewMode = 'brochure' | 'carta_5p' | 'triptico_6c' | 'presentacion' | 'video_3d';
type TextEditorTab = 'identidad' | 'estrategia' | 'alianza_contacto' | 'servicios';

const PALETTE_SWATCH_CLASSES: Record<
  BrochureStylePaletteId,
  [string, string, string]
> = {
  azul_petrolero: ['bg-blue-800', 'bg-amber-600', 'bg-blue-100'],
  turquesa_industrial: ['bg-sky-700', 'bg-yellow-600', 'bg-sky-100'],
  esmeralda_ambiental: ['bg-emerald-700', 'bg-amber-600', 'bg-emerald-100'],
  pizarra_ejecutivo: ['bg-slate-700', 'bg-orange-600', 'bg-slate-200'],
  indigo_telemetria: ['bg-indigo-700', 'bg-sky-500', 'bg-indigo-100'],
};

export function CompanyBrochureModuleView() {
  const [viewMode, setViewMode] = useState<BrochureViewMode>('brochure');
  const [slideIndex, setSlideIndex] = useState<number>(0);

  const [profile, setProfile] = useState<BrochureProfileConfig>(() =>
    loadBrochureProfile()
  );
  const [textOverrides, setTextOverrides] = useState<BrochureTextOverrideMap>(() =>
    loadBrochureTextOverrides()
  );
  const [customPhotos, setCustomPhotos] = useState<
    Record<string, BrochureCustomPhotoEntry>
  >({});

  const [showStyleConfig, setShowStyleConfig] = useState<boolean>(true);
  const [showTextEditor, setShowTextEditor] = useState<boolean>(false);
  const [editorTab, setEditorTab] = useState<TextEditorTab>('identidad');
  const [editingActivityId, setEditingActivityId] =
    useState<BrochureActivityId>('saneamiento_fosas');
  const [editingCommercialTable, setEditingCommercialTable] = useState<boolean>(false);
  const [newContactLabel, setNewContactLabel] = useState<string>('');
  const [newContactValue, setNewContactValue] = useState<string>('');
  const [exportingType, setExportingType] = useState<'pdf' | 'docx' | null>(null);
  const [statusFeedback, setStatusFeedback] = useState<{
    kind: 'ok' | 'err';
    message: string;
  } | null>(null);

  useEffect(() => {
    let active = true;
    void loadAllBrochureCustomPhotos().then((loaded) => {
      if (active) setCustomPhotos(loaded);
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    return subscribeCloudStoreUpdated((keys) => {
      if (keys.includes('brochure_config') || keys.includes('workspace_config')) {
        setProfile(loadBrochureProfile());
        setTextOverrides(loadBrochureTextOverrides());
      }
    });
  }, []);

  const mergedActivities = useMemo<BrochureActivitySection[]>(() => {
    return BROCHURE_DEFAULT_ACTIVITIES.map((act) => {
      const ov = textOverrides[act.id];
      return {
        ...act,
        categoryLabel: ov?.categoryLabel?.trim() ? ov.categoryLabel : act.categoryLabel,
        title: ov?.title?.trim() ? ov.title : act.title,
        subtitle: ov?.subtitle?.trim() ? ov.subtitle : act.subtitle,
        description: ov?.description?.trim() ? ov.description : act.description,
        highlights:
          Array.isArray(ov?.highlights) && ov.highlights.some((h) => h.trim().length > 0)
            ? ov.highlights
            : act.highlights,
        normativeTags: ov?.normativeTags?.trim() ? ov.normativeTags : act.normativeTags,
      };
    });
  }, [textOverrides]);

  const resolvedImages = useMemo<Record<string, string>>(() => {
    const map: Record<string, string> = {};
    mergedActivities.forEach((act) => {
      map[act.id] = customPhotos[act.id]?.dataUrl || act.defaultImageUrl;
    });
    map.cover_hero =
      customPhotos.cover_hero?.dataUrl ||
      customPhotos[mergedActivities[0].id]?.dataUrl ||
      mergedActivities[0].defaultImageUrl;
    return map;
  }, [mergedActivities, customPhotos]);

  const resolvedSecondaryImages = useMemo<Record<string, string>>(() => {
    const map: Record<string, string> = {};
    if (customPhotos.cover_hero_2?.dataUrl) {
      map.cover_hero = customPhotos.cover_hero_2.dataUrl;
    }
    mergedActivities.forEach((act) => {
      const secKey = `${act.id}_2`;
      if (customPhotos[secKey]?.dataUrl) {
        map[act.id] = customPhotos[secKey].dataUrl;
      }
    });
    return map;
  }, [mergedActivities, customPhotos]);

  const customPhotosCount = Object.keys(customPhotos).length;

  const activePalette = useMemo(
    () => getBrochurePalette(profile.stylePaletteId),
    [profile.stylePaletteId]
  );

  const activeFont = useMemo(
    () => getBrochureFontConfig(profile.fontFamilyId),
    [profile.fontFamilyId]
  );

  const isSimpleLayout = profile.layoutDensity === 'simple';

  const handleProfileChange = <K extends keyof BrochureProfileConfig>(
    field: K,
    value: BrochureProfileConfig[K]
  ) => {
    setProfile((prev) => {
      const next = { ...prev, [field]: value };
      saveBrochureProfile(next);
      return next;
    });
  };

  const handleSelectStylePalette = (paletteId: BrochureStylePaletteId) => {
    const selected = getBrochurePalette(paletteId);
    handleProfileChange('stylePaletteId', paletteId);
    setStatusFeedback({
      kind: 'ok',
      message: `Paleta "${selected.name}" aplicada globalmente al Brochure, Carta, Tríptico, Presentación, Word y PDF.`,
    });
  };

  const handleSelectFontFamily = (fontId: BrochureFontFamilyId) => {
    const selected = getBrochureFontConfig(fontId);
    handleProfileChange('fontFamilyId', fontId);
    setStatusFeedback({
      kind: 'ok',
      message: `Tipografía global cambiada a "${selected.name}" para vista web y exportación.`,
    });
  };

  const handleSelectLayoutDensity = (density: BrochureLayoutDensity) => {
    handleProfileChange('layoutDensity', density);
    setStatusFeedback({
      kind: 'ok',
      message:
        density === 'simple'
          ? 'Vista de layout Simple (ejecutiva y ligera) activada.'
          : 'Vista de layout Detallada (ficha técnica completa) activada.',
    });
  };

  const handleActivityTextChange = (
    activityId: BrochureActivityId,
    field: 'categoryLabel' | 'title' | 'subtitle' | 'description' | 'normativeTags',
    value: string
  ) => {
    setTextOverrides((prev) => {
      const next: BrochureTextOverrideMap = {
        ...prev,
        [activityId]: {
          ...prev[activityId],
          [field]: value,
        },
      };
      saveBrochureTextOverrides(next);
      return next;
    });
  };

  const handleActivityHighlightsChange = (
    activityId: BrochureActivityId,
    highlights: string[]
  ) => {
    setTextOverrides((prev) => {
      const next: BrochureTextOverrideMap = {
        ...prev,
        [activityId]: {
          ...prev[activityId],
          highlights,
        },
      };
      saveBrochureTextOverrides(next);
      return next;
    });
  };

  const handleResetSingleActivity = (activityId: BrochureActivityId) => {
    setTextOverrides((prev) => {
      const next = { ...prev };
      delete next[activityId];
      saveBrochureTextOverrides(next);
      return next;
    });
    setStatusFeedback({
      kind: 'ok',
      message: 'Textos de la actividad restaurados a su versión base.',
    });
  };

  const handleResetTexts = () => {
    setProfile(DEFAULT_BROCHURE_PROFILE);
    saveBrochureProfile(DEFAULT_BROCHURE_PROFILE);
    setTextOverrides({});
    saveBrochureTextOverrides({});
    setStatusFeedback({
      kind: 'ok',
      message: 'Textos corporativos y descripción técnica restaurados a valores base.',
    });
  };

  const handleUpdateCommercialRow = (
    rowId: string,
    field: 'label' | 'value',
    nextVal: string
  ) => {
    setProfile((prev) => {
      const nextRows = prev.commercialContactRows.map((row) =>
        row.id === rowId ? { ...row, [field]: nextVal } : row
      );
      const next = { ...prev, commercialContactRows: nextRows };
      saveBrochureProfile(next);
      return next;
    });
  };

  const handleAddCommercialRow = () => {
    const cleanLabel = newContactLabel.trim();
    const cleanValue = newContactValue.trim();
    if (!cleanLabel || !cleanValue) {
      setStatusFeedback({
        kind: 'err',
        message: 'Completa el nombre del campo y su valor para insertar una nueva fila.',
      });
      return;
    }
    const newRow: BrochureCorporateContactRow = {
      id: `custom_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      label: cleanLabel.toUpperCase(),
      value: cleanValue,
    };
    setProfile((prev) => {
      const next = {
        ...prev,
        commercialContactRows: [...prev.commercialContactRows, newRow],
      };
      saveBrochureProfile(next);
      return next;
    });
    setNewContactLabel('');
    setNewContactValue('');
    setStatusFeedback({
      kind: 'ok',
      message: `Campo "${newRow.label}" insertado en Información Corporativa y Contacto Comercial.`,
    });
  };

  const handleDeleteCommercialRow = (rowId: string) => {
    setProfile((prev) => {
      const next = {
        ...prev,
        commercialContactRows: prev.commercialContactRows.filter((r) => r.id !== rowId),
      };
      saveBrochureProfile(next);
      return next;
    });
  };

  const handleMoveCommercialRow = (index: number, direction: -1 | 1) => {
    setProfile((prev) => {
      const target = index + direction;
      if (target < 0 || target >= prev.commercialContactRows.length) return prev;
      const copy = [...prev.commercialContactRows];
      const [moved] = copy.splice(index, 1);
      copy.splice(target, 0, moved);
      const next = { ...prev, commercialContactRows: copy };
      saveBrochureProfile(next);
      return next;
    });
  };

  const handleResetCommercialRows = () => {
    setProfile((prev) => {
      const next = {
        ...prev,
        commercialContactIntro: DEFAULT_BROCHURE_PROFILE.commercialContactIntro,
        commercialContactRows: DEFAULT_COMMERCIAL_CONTACT_ROWS,
      };
      saveBrochureProfile(next);
      return next;
    });
    setStatusFeedback({
      kind: 'ok',
      message: 'Tabla de Información Corporativa y Contacto Comercial restaurada al formato oficial.',
    });
  };

  const handleSaveCroppedPhoto = async (
    slotId: string,
    dataUrl: string,
    fileName: string
  ) => {
    const entry: BrochureCustomPhotoEntry = {
      slotId,
      dataUrl,
      fileName,
      updatedAt: new Date().toISOString(),
    };
    await saveBrochureCustomPhoto(entry);
    setCustomPhotos((prev) => ({ ...prev, [slotId]: entry }));
    setStatusFeedback({
      kind: 'ok',
      message: `Imagen "${fileName}" recortada y ajustada automáticamente a los márgenes del brochure.`,
    });
  };

  const handleBatchAutoFitTwoPhotos = async (
    primaryFile: File,
    secondaryFile: File,
    baseSlotId: string
  ) => {
    const [url1, url2] = await Promise.all([
      compressUploadedPhotoFile(primaryFile, true),
      compressUploadedPhotoFile(secondaryFile, true),
    ]);
    const now = new Date().toISOString();
    const secondSlotId = `${baseSlotId}_2`;
    const entry1: BrochureCustomPhotoEntry = {
      slotId: baseSlotId,
      dataUrl: url1,
      fileName: primaryFile.name,
      updatedAt: now,
    };
    const entry2: BrochureCustomPhotoEntry = {
      slotId: secondSlotId,
      dataUrl: url2,
      fileName: secondaryFile.name,
      updatedAt: now,
    };
    await Promise.all([
      saveBrochureCustomPhoto(entry1),
      saveBrochureCustomPhoto(entry2),
    ]);
    setCustomPhotos((prev) => ({
      ...prev,
      [baseSlotId]: entry1,
      [secondSlotId]: entry2,
    }));
    setStatusFeedback({
      kind: 'ok',
      message: `2 imágenes cargadas y ajustadas automáticamente en paralelo para "${baseSlotId}". Puedes recortar cada una desde el bloque.`,
    });
  };

  const handleRestorePhoto = async (slotId: string, customMessage?: string) => {
    await deleteBrochureCustomPhoto(slotId);
    setCustomPhotos((prev) => {
      const next = { ...prev };
      delete next[slotId];
      return next;
    });
    setStatusFeedback({
      kind: 'ok',
      message: customMessage ?? 'Fotografía estratégica original restaurada.',
    });
  };

  const handleDownloadPdf = async () => {
    setExportingType('pdf');
    setStatusFeedback(null);
    try {
      const payload = {
        profile,
        activities: mergedActivities,
        resolvedImages,
        resolvedSecondaryImages,
      };
      const dateStr = new Date().toISOString().slice(0, 10);
      let blob: Blob;
      let fileName: string;
      let label: string;

      if (viewMode === 'carta_5p') {
        blob = await generateLetter5PageBrochurePdfBlob(payload);
        fileName = `Brochure-Carta-6-Paginas-Inversora-La-Experta-${dateStr}.pdf`;
        label = 'Dossier Editorial Carta (6 páginas) descargado en PDF.';
      } else if (viewMode === 'triptico_6c') {
        blob = await generateTrifoldBrochurePdfBlob(payload);
        fileName = `Triptico-Corporativo-6-Caras-Inversora-La-Experta-${dateStr}.pdf`;
        label = 'Tríptico tamaño Carta (2 hojas · 6 caras) descargado en PDF.';
      } else {
        blob = await generateCompanyBrochurePdfBlob(payload);
        fileName = `Brochure-Corporativo-Inversora-La-Experta-${dateStr}.pdf`;
        label = 'Brochure corporativo descargado en formato PDF de alta resolución.';
      }

      triggerFileDownload(blob, fileName);
      setStatusFeedback({ kind: 'ok', message: label });
    } catch (err) {
      setStatusFeedback({
        kind: 'err',
        message:
          err instanceof Error
            ? `Error generando PDF: ${err.message}`
            : 'Error inesperado generando PDF.',
      });
    } finally {
      setExportingType(null);
    }
  };

  const handleDownloadWord = async () => {
    setExportingType('docx');
    setStatusFeedback(null);
    try {
      const payload = {
        profile,
        activities: mergedActivities,
        resolvedImages,
        resolvedSecondaryImages,
      };
      const dateStr = new Date().toISOString().slice(0, 10);
      let blob: Blob;
      let fileName: string;
      let label: string;

      if (viewMode === 'carta_5p') {
        blob = await generateLetter5PageBrochureDocxBlob(payload);
        fileName = `Brochure-Carta-6-Paginas-Inversora-La-Experta-${dateStr}.docx`;
        label = 'Dossier Editorial Carta (6 páginas) descargado en Word (.docx).';
      } else if (viewMode === 'triptico_6c') {
        blob = await generateTrifoldBrochureDocxBlob(payload);
        fileName = `Triptico-Corporativo-6-Caras-Inversora-La-Experta-${dateStr}.docx`;
        label = 'Tríptico tamaño Carta (2 hojas · 6 caras) descargado en Word (.docx).';
      } else {
        blob = await generateCompanyBrochureDocxBlob(payload);
        fileName = `Brochure-Corporativo-Inversora-La-Experta-${dateStr}.docx`;
        label = 'Brochure corporativo descargado en formato Word (.docx) editable.';
      }

      triggerFileDownload(blob, fileName);
      setStatusFeedback({ kind: 'ok', message: label });
    } catch (err) {
      setStatusFeedback({
        kind: 'err',
        message:
          err instanceof Error
            ? `Error generando Word: ${err.message}`
            : 'Error inesperado generando Word.',
      });
    } finally {
      setExportingType(null);
    }
  };

  // Presentation Slides: 0 = Cover, 1..6 = Activities, 7 = Tech Alliance & Contact Summary
  const totalSlides = mergedActivities.length + 2;

  return (
    <div className="min-w-0 space-y-5">
      {/* Sticky Studio Control Toolbar */}
      <section className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex min-w-0 items-center gap-3.5">
            <div className="hidden shrink-0 sm:block">
              <OfficialLogo heightPx={44} framed />
            </div>
            <div className="min-w-0">
              <h2 className="text-base font-bold tracking-tight text-slate-900 sm:text-lg">
                Brochure Corporativo y Presentación Ejecutiva
              </h2>
              <p className="mt-0.5 text-xs text-slate-600">
                Portafolio oficial de {profile.companyName} · Fotos personalizables desde dispositivo (guardado local persistente{customPhotosCount > 0 ? ` · ${customPhotosCount} personalizada(s)` : ''}) y exportación directa en Word y PDF.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* 4-Format Layout Switcher */}
            <div className="inline-flex flex-wrap rounded-md border border-slate-300 bg-slate-50 p-0.5">
              <button
                type="button"
                onClick={() => setViewMode('brochure')}
                className={`inline-flex min-h-[38px] items-center gap-1.5 whitespace-nowrap rounded px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                  viewMode === 'brochure'
                    ? `${activePalette.tw.buttonPrimaryBg} text-white`
                    : 'text-slate-700 hover:text-slate-900'
                }`}
              >
                <BookOpen className="h-3.5 w-3.5" />
                Vista Brochure
              </button>
              <button
                type="button"
                onClick={() => setViewMode('carta_5p')}
                className={`inline-flex min-h-[38px] items-center gap-1.5 whitespace-nowrap rounded px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                  viewMode === 'carta_5p'
                    ? `${activePalette.tw.topBarAccent} text-white`
                    : 'text-slate-700 hover:text-slate-900'
                }`}
              >
                <FileText className="h-3.5 w-3.5" />
                Carta (6 Págs.)
              </button>
              <button
                type="button"
                onClick={() => setViewMode('triptico_6c')}
                className={`inline-flex min-h-[38px] items-center gap-1.5 whitespace-nowrap rounded px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                  viewMode === 'triptico_6c'
                    ? `${activePalette.tw.buttonPrimaryBg} text-white`
                    : 'text-slate-700 hover:text-slate-900'
                }`}
              >
                <Layers className="h-3.5 w-3.5" />
                Tríptico (6 Caras)
              </button>
              <button
                type="button"
                onClick={() => {
                  setViewMode('presentacion');
                  setSlideIndex(0);
                }}
                className={`inline-flex min-h-[38px] items-center gap-1.5 whitespace-nowrap rounded px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                  viewMode === 'presentacion'
                    ? `${activePalette.tw.buttonPrimaryBg} text-white`
                    : 'text-slate-700 hover:text-slate-900'
                }`}
              >
                <Presentation className="h-3.5 w-3.5" />
                Presentación
              </button>
              <button
                type="button"
                onClick={() => setViewMode('video_3d')}
                className={`inline-flex min-h-[38px] items-center gap-1.5 whitespace-nowrap rounded px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                  viewMode === 'video_3d'
                    ? 'bg-slate-900 text-sky-300'
                    : 'text-slate-700 hover:text-slate-900'
                }`}
              >
                <Film className="h-3.5 w-3.5" />
                Video 3D (20s)
              </button>
            </div>

            <button
              type="button"
              onClick={() => setShowStyleConfig((prev) => !prev)}
              aria-pressed={showStyleConfig}
              className={`inline-flex min-h-[40px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md border px-3 py-1.5 text-xs font-semibold transition-colors ${
                showStyleConfig
                  ? `${activePalette.tw.softBorder} ${activePalette.tw.softSurface} ${activePalette.tw.headingStrongText}`
                  : 'border-slate-300 bg-white text-slate-700 hover:border-slate-400 hover:text-slate-900'
              }`}
            >
              <Palette className="h-3.5 w-3.5" />
              Configuración de Estilo
            </button>

            <button
              type="button"
              onClick={() => setShowTextEditor((prev) => !prev)}
              aria-pressed={showTextEditor}
              className={`inline-flex min-h-[40px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md border px-3 py-1.5 text-xs font-semibold transition-colors ${
                showTextEditor
                  ? `${activePalette.tw.softBorder} ${activePalette.tw.softSurface} ${activePalette.tw.headingStrongText}`
                  : 'border-slate-300 bg-white text-slate-700 hover:border-slate-400 hover:text-slate-900'
              }`}
            >
              <Edit3 className="h-3.5 w-3.5" />
              Personalizar Textos
            </button>

            <button
              type="button"
              onClick={() => void handleDownloadWord()}
              disabled={exportingType !== null}
              className={`inline-flex min-h-[40px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md px-3.5 py-2 text-xs font-bold text-white transition-colors disabled:opacity-60 ${activePalette.tw.buttonPrimaryBg} ${activePalette.tw.buttonPrimaryHover}`}
            >
              {exportingType === 'docx' ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <FileText className="h-3.5 w-3.5" />
              )}
              {viewMode === 'carta_5p'
                ? 'Word Carta (6 Págs.)'
                : viewMode === 'triptico_6c'
                  ? 'Word Tríptico (6 Caras)'
                  : 'Descargar Word (.docx)'}
            </button>

            <button
              type="button"
              onClick={() => void handleDownloadPdf()}
              disabled={exportingType !== null}
              className="inline-flex min-h-[40px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md bg-rose-700 px-3.5 py-2 text-xs font-bold text-white transition-colors hover:bg-rose-800 disabled:opacity-60"
            >
              {exportingType === 'pdf' ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Download className="h-3.5 w-3.5" />
              )}
              {viewMode === 'carta_5p'
                ? 'PDF Carta (6 Págs.)'
                : viewMode === 'triptico_6c'
                  ? 'PDF Tríptico (6 Caras)'
                  : 'Descargar PDF (.pdf)'}
            </button>
          </div>
        </div>

        {/* Configuración de Estilo (#brochure-config-section): Paleta, Tipografía y Layout */}
        {showStyleConfig && (
          <div
            id="brochure-config-section"
            className="mt-4 space-y-4 rounded-lg border border-slate-200 bg-slate-50/80 p-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-2.5">
              <div className="flex items-center gap-2">
                <Palette className={`h-4 w-4 ${activePalette.tw.iconText}`} />
                <div>
                  <h3 className={`text-xs font-bold uppercase tracking-wider ${activePalette.tw.headingText}`}>
                    Configuración de Estilo · Paleta, Tipografía y Layout
                  </h3>
                  <p className="text-[11px] text-slate-600">
                    Personaliza la paleta corporativa clara, la tipografía global y el nivel de detalle del brochure y sus exportaciones Word/PDF.
                  </p>
                </div>
              </div>
              <div className="text-[11px] font-semibold text-slate-700">
                <span className={activePalette.tw.accentBadgeText}>{activePalette.name}</span>
                <span className="mx-1.5 text-slate-400">·</span>
                <span>{activeFont.name}</span>
                <span className="mx-1.5 text-slate-400">·</span>
                <span>{isSimpleLayout ? 'Layout Simple' : 'Layout Detallado'}</span>
              </div>
            </div>

            {/* 1. Corporate Color Palettes */}
            <div>
              <div className="mb-2 text-[11px] font-bold uppercase tracking-wider text-slate-700">
                1. Paleta de Colores Corporativa (Tonos Luminosos)
              </div>
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-5">
                {BROCHURE_STYLE_PALETTES.map((palette) => {
                  const isSelected = activePalette.id === palette.id;
                  const [primarySwatch, accentSwatch, surfaceSwatch] =
                    PALETTE_SWATCH_CLASSES[palette.id];
                  return (
                    <button
                      key={palette.id}
                      type="button"
                      onClick={() => handleSelectStylePalette(palette.id)}
                      aria-pressed={isSelected}
                      className={`flex flex-col justify-between rounded-lg border p-2.5 text-left transition-colors ${
                        isSelected
                          ? `${palette.tw.softBorder} ${palette.tw.softSurface} ring-1 ring-slate-400/40`
                          : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50'
                      }`}
                    >
                      <div className="flex w-full items-center justify-between gap-2">
                        <div className="flex items-center gap-1" aria-hidden="true">
                          <span className={`h-4 w-4 rounded-sm border border-black/10 ${primarySwatch}`} />
                          <span className={`h-4 w-4 rounded-sm border border-black/10 ${accentSwatch}`} />
                          <span className={`h-4 w-4 rounded-sm border border-slate-300 ${surfaceSwatch}`} />
                        </div>
                        {isSelected && (
                          <CheckCircle2 className={`h-3.5 w-3.5 shrink-0 ${palette.tw.iconText}`} />
                        )}
                      </div>
                      <div className="mt-2">
                        <div className={`text-xs font-bold leading-tight ${isSelected ? palette.tw.headingStrongText : 'text-slate-900'}`}>
                          {palette.name}
                        </div>
                        <div className="mt-0.5 text-[10px] leading-snug text-slate-600">
                          {palette.subtitle}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 2. Global Typography + 3. Layout Simple vs Detallado */}
            <div className="grid grid-cols-1 gap-4 border-t border-slate-200 pt-3.5 lg:grid-cols-12">
              <div className="lg:col-span-7">
                <div className="mb-2 flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-700">
                  <Type className={`h-3.5 w-3.5 ${activePalette.tw.iconText}`} />
                  <span>2. Tipografía Global del Documento</span>
                </div>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                  {BROCHURE_FONT_OPTIONS.map((fontOpt) => {
                    const isSelected = activeFont.id === fontOpt.id;
                    return (
                      <button
                        key={fontOpt.id}
                        type="button"
                        onClick={() => handleSelectFontFamily(fontOpt.id)}
                        aria-pressed={isSelected}
                        className={`flex flex-col justify-between rounded-lg border px-3 py-2 text-left transition-colors ${fontOpt.twClass} ${
                          isSelected
                            ? `${activePalette.tw.softBorder} ${activePalette.tw.softSurface} ring-1 ring-slate-400/40`
                            : 'border-slate-200 bg-white hover:border-slate-300'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className={`text-xs font-bold ${isSelected ? activePalette.tw.headingStrongText : 'text-slate-900'}`}>
                            {fontOpt.name}
                          </span>
                          {isSelected && (
                            <CheckCircle2 className={`h-3.5 w-3.5 shrink-0 ${activePalette.tw.iconText}`} />
                          )}
                        </div>
                        <span className="mt-0.5 text-[10px] text-slate-600">
                          {fontOpt.subtitle}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="lg:col-span-5">
                <div className="mb-2 flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-700">
                  <LayoutGrid className={`h-3.5 w-3.5 ${activePalette.tw.iconText}`} />
                  <span>3. Densidad del Layout</span>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => handleSelectLayoutDensity('simple')}
                    aria-pressed={isSimpleLayout}
                    className={`flex items-start gap-2 rounded-lg border px-3 py-2 text-left transition-colors ${
                      isSimpleLayout
                        ? `${activePalette.tw.softBorder} ${activePalette.tw.softSurface} ring-1 ring-slate-400/40`
                        : 'border-slate-200 bg-white hover:border-slate-300'
                    }`}
                  >
                    <LayoutList className={`mt-0.5 h-4 w-4 shrink-0 ${isSimpleLayout ? activePalette.tw.iconText : 'text-slate-500'}`} />
                    <div>
                      <div className={`text-xs font-bold ${isSimpleLayout ? activePalette.tw.headingStrongText : 'text-slate-900'}`}>
                        Layout Simple
                      </div>
                      <div className="text-[10px] leading-snug text-slate-600">
                        Resumen ejecutivo limpio y aireado
                      </div>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleSelectLayoutDensity('detallado')}
                    aria-pressed={!isSimpleLayout}
                    className={`flex items-start gap-2 rounded-lg border px-3 py-2 text-left transition-colors ${
                      !isSimpleLayout
                        ? `${activePalette.tw.softBorder} ${activePalette.tw.softSurface} ring-1 ring-slate-400/40`
                        : 'border-slate-200 bg-white hover:border-slate-300'
                    }`}
                  >
                    <LayoutGrid className={`mt-0.5 h-4 w-4 shrink-0 ${!isSimpleLayout ? activePalette.tw.iconText : 'text-slate-500'}`} />
                    <div>
                      <div className={`text-xs font-bold ${!isSimpleLayout ? activePalette.tw.headingStrongText : 'text-slate-900'}`}>
                        Layout Detallado
                      </div>
                      <div className="text-[10px] leading-snug text-slate-600">
                        Especificaciones, viñetas y normas API
                      </div>
                    </div>
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {statusFeedback && (
          <div
            role="status"
            className={`mt-3 flex items-center justify-between gap-2 rounded-md border px-3.5 py-2 text-xs font-medium ${
              statusFeedback.kind === 'ok'
                ? 'border-emerald-300 bg-emerald-50 text-emerald-900'
                : 'border-rose-300 bg-rose-50 text-rose-900'
            }`}
          >
            <div className="flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>{statusFeedback.message}</span>
            </div>
            <button
              type="button"
              onClick={() => setStatusFeedback(null)}
              className="text-[11px] font-bold underline"
            >
              Cerrar
            </button>
          </div>
        )}

        {/* Collapsible Professional Full Editorial Studio Customizer */}
        {showTextEditor && (
          <div className="mt-4 space-y-4 rounded-lg border border-slate-300 bg-slate-50 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3">
              <div>
                <h3 className={`text-xs font-bold uppercase tracking-wider ${activePalette.tw.headingText}`}>
                  Editor Profesional de Contenido (Brochure, Carta, Tríptico y Presentación)
                </h3>
                <p className="text-[11px] text-slate-600">
                  Edite cualquier texto institucional, misión, visión, SIAHO, contacto comercial o ficha de servicio. Todo se guarda en el dispositivo y se exporta a Word y PDF.
                </p>
              </div>
              <button
                type="button"
                onClick={handleResetTexts}
                className="inline-flex min-h-[34px] items-center gap-1 rounded border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100"
              >
                <RotateCcw className="h-3 w-3" />
                Restaurar Textos Base
              </button>
            </div>

            {/* Editor Section Tabs */}
            <div className="flex flex-wrap gap-1.5 border-b border-slate-200 pb-2.5">
              {(
                [
                  ['identidad', '1. Identidad y Portada'],
                  ['estrategia', '2. Misión, Visión & SIAHO'],
                  ['alianza_contacto', '3. Alianza & Contacto'],
                  ['servicios', '4. Portafolio de Servicios (01–06)'],
                ] as [TextEditorTab, string][]
              ).map(([tabKey, tabLabel]) => (
                <button
                  key={tabKey}
                  type="button"
                  onClick={() => setEditorTab(tabKey)}
                  className={`inline-flex min-h-[34px] items-center rounded-md border px-3 py-1 text-xs font-semibold transition-colors ${
                    editorTab === tabKey
                      ? `border-transparent ${activePalette.tw.buttonPrimaryBg} text-white`
                      : 'border-slate-300 bg-white text-slate-700 hover:border-slate-400 hover:text-slate-900'
                  }`}
                >
                  {tabLabel}
                </button>
              ))}
            </div>

            {editorTab === 'identidad' && (
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                <label className="block text-xs font-semibold text-slate-800">
                  Razón Social / Empresa
                  <input
                    type="text"
                    value={profile.companyName}
                    onChange={(e) => handleProfileChange('companyName', e.target.value)}
                    className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-900"
                  />
                </label>

                <label className="block text-xs font-semibold text-slate-800">
                  Registro Fiscal (RIF)
                  <input
                    type="text"
                    value={profile.rif}
                    onChange={(e) => handleProfileChange('rif', e.target.value)}
                    className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-900"
                  />
                </label>

                <label className="block text-xs font-semibold text-slate-800 md:col-span-2">
                  Eslogan / Línea de Especialidades
                  <input
                    type="text"
                    value={profile.tagline}
                    onChange={(e) => handleProfileChange('tagline', e.target.value)}
                    className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-900"
                  />
                </label>

                <label className="block text-xs font-semibold text-slate-800 md:col-span-2">
                  Titular Principal de Portada
                  <input
                    type="text"
                    value={profile.heroTitle}
                    onChange={(e) => handleProfileChange('heroTitle', e.target.value)}
                    className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-900"
                  />
                </label>

                <label className="block text-xs font-semibold text-slate-800 md:col-span-2">
                  Resumen Ejecutivo (Quiénes Somos)
                  <textarea
                    rows={3}
                    value={profile.heroSummary}
                    onChange={(e) => handleProfileChange('heroSummary', e.target.value)}
                    className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-900"
                  />
                </label>

                <label className="block text-xs font-semibold text-slate-800 md:col-span-2">
                  Pie de Foto Estratégico de Portada
                  <input
                    type="text"
                    value={profile.coverCaption}
                    onChange={(e) => handleProfileChange('coverCaption', e.target.value)}
                    className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-900"
                  />
                </label>

                <label className="block text-xs font-semibold text-slate-800">
                  Responsable / Firma Institucional
                  <input
                    type="text"
                    value={profile.directorSignatureName}
                    onChange={(e) =>
                      handleProfileChange('directorSignatureName', e.target.value)
                    }
                    className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-900"
                  />
                </label>

                <label className="block text-xs font-semibold text-slate-800">
                  Cargo / Planificación en Pie Institucional
                  <input
                    type="text"
                    value={profile.directorSignatureRole}
                    onChange={(e) =>
                      handleProfileChange('directorSignatureRole', e.target.value)
                    }
                    className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-900"
                  />
                </label>
              </div>
            )}

            {editorTab === 'estrategia' && (
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                <label className="block text-xs font-semibold text-slate-800">
                  Misión Corporativa
                  <textarea
                    rows={3}
                    value={profile.missionText}
                    onChange={(e) => handleProfileChange('missionText', e.target.value)}
                    className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-900"
                  />
                </label>

                <label className="block text-xs font-semibold text-slate-800">
                  Visión Corporativa
                  <textarea
                    rows={3}
                    value={profile.visionText}
                    onChange={(e) => handleProfileChange('visionText', e.target.value)}
                    className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-900"
                  />
                </label>

                <label className="block text-xs font-semibold text-slate-800 md:col-span-2">
                  Valores Corporativos
                  <input
                    type="text"
                    value={profile.valuesText}
                    onChange={(e) => handleProfileChange('valuesText', e.target.value)}
                    className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-900"
                  />
                </label>

                <label className="block text-xs font-semibold text-slate-800 md:col-span-2">
                  Política Integrada de Calidad, Seguridad y Ambiente (SIAHO)
                  <textarea
                    rows={3}
                    value={profile.siahoPolicyText}
                    onChange={(e) =>
                      handleProfileChange('siahoPolicyText', e.target.value)
                    }
                    className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-900"
                  />
                </label>
              </div>
            )}

            {editorTab === 'alianza_contacto' && (
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                <label className="block text-xs font-semibold text-slate-800">
                  Nombre / Etiqueta de Empresa Aliada
                  <input
                    type="text"
                    value={profile.allyCompanyName}
                    onChange={(e) =>
                      handleProfileChange('allyCompanyName', e.target.value)
                    }
                    className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-900"
                  />
                </label>

                <label className="block text-xs font-semibold text-slate-800">
                  Titular Tecnológico (Instrumentación &amp; Telemetría)
                  <input
                    type="text"
                    value={profile.allyFocusHeadline}
                    onChange={(e) =>
                      handleProfileChange('allyFocusHeadline', e.target.value)
                    }
                    className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-900"
                  />
                </label>

                <label className="block text-xs font-semibold text-slate-800 md:col-span-2">
                  Descripción de Alianza Tecnológica
                  <textarea
                    rows={2}
                    value={profile.allySummary}
                    onChange={(e) => handleProfileChange('allySummary', e.target.value)}
                    className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-900"
                  />
                </label>

                <label className="block text-xs font-semibold text-slate-800 md:col-span-2">
                  Dirección / Cobertura Operativa
                  <input
                    type="text"
                    value={profile.contactAddress}
                    onChange={(e) =>
                      handleProfileChange('contactAddress', e.target.value)
                    }
                    className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-900"
                  />
                </label>

                <label className="block text-xs font-semibold text-slate-800">
                  Correo Comercial (y QR)
                  <input
                    type="text"
                    value={profile.contactEmail}
                    onChange={(e) => handleProfileChange('contactEmail', e.target.value)}
                    className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-900"
                  />
                </label>

                <label className="block text-xs font-semibold text-slate-800">
                  Teléfono / Guardia Técnica
                  <input
                    type="text"
                    value={profile.contactPhone}
                    onChange={(e) => handleProfileChange('contactPhone', e.target.value)}
                    className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-900"
                  />
                </label>
              </div>
            )}

            {editorTab === 'servicios' && (() => {
              const activeAct =
                mergedActivities.find((a) => a.id === editingActivityId) ??
                mergedActivities[0];
              return (
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap gap-1.5">
                      {mergedActivities.map((act) => (
                        <button
                          key={act.id}
                          type="button"
                          onClick={() => setEditingActivityId(act.id)}
                          className={`rounded-md border px-2.5 py-1 text-[11px] font-bold transition-colors ${
                            activeAct.id === act.id
                              ? 'border-amber-600 bg-amber-600 text-white'
                              : 'border-slate-300 bg-white text-slate-700 hover:border-amber-500'
                          }`}
                        >
                          {act.orderNumber} · {act.title.split(' ')[0]}
                        </button>
                      ))}
                    </div>
                    <button
                      type="button"
                      onClick={() => handleResetSingleActivity(activeAct.id)}
                      className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100"
                    >
                      <RotateCcw className="h-3 w-3" />
                      Restaurar {activeAct.orderNumber}
                    </button>
                  </div>

                  <div className="grid grid-cols-1 gap-3 rounded-lg border border-slate-200 bg-white p-3.5 md:grid-cols-2">
                    <label className="block text-xs font-semibold text-slate-800">
                      Categoría / Área ({activeAct.orderNumber})
                      <input
                        type="text"
                        value={activeAct.categoryLabel}
                        onChange={(e) =>
                          handleActivityTextChange(
                            activeAct.id,
                            'categoryLabel',
                            e.target.value
                          )
                        }
                        className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-900"
                      />
                    </label>

                    <label className="block text-xs font-semibold text-slate-800">
                      Estándares / Normativa Aplicable
                      <input
                        type="text"
                        value={activeAct.normativeTags}
                        onChange={(e) =>
                          handleActivityTextChange(
                            activeAct.id,
                            'normativeTags',
                            e.target.value
                          )
                        }
                        className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-900"
                      />
                    </label>

                    <label className="block text-xs font-semibold text-slate-800">
                      Título de la Actividad
                      <input
                        type="text"
                        value={activeAct.title}
                        onChange={(e) =>
                          handleActivityTextChange(activeAct.id, 'title', e.target.value)
                        }
                        className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-900"
                      />
                    </label>

                    <label className="block text-xs font-semibold text-slate-800">
                      Subtítulo Técnico
                      <input
                        type="text"
                        value={activeAct.subtitle}
                        onChange={(e) =>
                          handleActivityTextChange(
                            activeAct.id,
                            'subtitle',
                            e.target.value
                          )
                        }
                        className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-900"
                      />
                    </label>

                    <label className="block text-xs font-semibold text-slate-800 md:col-span-2">
                      Descripción Técnica
                      <textarea
                        rows={3}
                        value={activeAct.description}
                        onChange={(e) =>
                          handleActivityTextChange(
                            activeAct.id,
                            'description',
                            e.target.value
                          )
                        }
                        className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-900"
                      />
                    </label>

                    <div className="space-y-2 md:col-span-2">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold text-slate-800">
                          Puntos Destacados / Viñetas ({activeAct.highlights.length})
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            handleActivityHighlightsChange(activeAct.id, [
                              ...activeAct.highlights,
                              'Nuevo alcance técnico o capacidad certificada',
                            ])
                          }
                          className="inline-flex items-center gap-1 rounded border border-blue-300 bg-blue-50 px-2 py-0.5 text-[11px] font-bold text-blue-900 hover:bg-blue-100"
                        >
                          <Plus className="h-3 w-3" />
                          Agregar Punto
                        </button>
                      </div>
                      <div className="space-y-1.5">
                        {activeAct.highlights.map((hl, idx) => (
                          <div key={idx} className="flex items-center gap-2">
                            <input
                              type="text"
                              value={hl}
                              onChange={(e) => {
                                const nextList = [...activeAct.highlights];
                                nextList[idx] = e.target.value;
                                handleActivityHighlightsChange(activeAct.id, nextList);
                              }}
                              className="w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-900"
                              aria-label={`Viñeta ${idx + 1} de ${activeAct.title}`}
                            />
                            {activeAct.highlights.length > 1 && (
                              <button
                                type="button"
                                onClick={() => {
                                  const nextList = activeAct.highlights.filter(
                                    (_, i) => i !== idx
                                  );
                                  handleActivityHighlightsChange(activeAct.id, nextList);
                                }}
                                title="Eliminar viñeta"
                                className="rounded border border-rose-200 bg-rose-50 p-1.5 text-rose-700 hover:bg-rose-100"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>
              );
            })()}
          </div>
        )}
      </section>

      {/* =====================================================================
       * MODE 1: FULL CORPORATE BROCHURE VIEW
       * ===================================================================== */}
      {viewMode === 'brochure' ? (
        <div className={`space-y-6 ${activeFont.twClass}`}>
          {/* COVER SPREAD WITH OFFICIAL LOGO & FRAMED HERO PHOTO (LIGHT EDITORIAL PALETTE) */}
          <article className="overflow-hidden rounded-2xl border border-slate-300 bg-white text-slate-900 shadow-xs">
            <div className={`h-1.5 w-full ${activePalette.tw.topBarPrimary}`} aria-hidden="true" />
            <div className={`h-0.5 w-full ${activePalette.tw.topBarAccent}`} aria-hidden="true" />
            <div className="grid grid-cols-1 gap-6 p-6 sm:p-8 lg:grid-cols-12 lg:items-center lg:gap-8">
              <div className="space-y-5 lg:col-span-6">
                <div className="flex flex-wrap items-center gap-4">
                  <div className={`rounded-xl border p-2.5 ${activePalette.tw.softBorder} ${activePalette.tw.softSurface}`}>
                    <OfficialLogo framed={false} heightPx={54} />
                  </div>
                  <div className="min-w-0">
                    <div className={`text-xs font-bold uppercase tracking-wider ${activePalette.tw.accentText}`}>
                      Brochure Corporativo Oficial
                    </div>
                    <h1 className={`text-lg font-extrabold tracking-tight sm:text-xl ${activePalette.tw.headingText}`}>
                      {profile.companyName}
                    </h1>
                    <div className="text-xs font-medium text-slate-600">
                      {profile.rif} · República Bolivariana de Venezuela
                    </div>
                  </div>
                </div>

                <div className={`border-t pt-4 ${activePalette.tw.dividerAccent}`}>
                  <div className={`text-xs font-bold uppercase tracking-wider ${activePalette.tw.iconText}`}>
                    {profile.tagline}
                  </div>
                  <h2 className="mt-2 text-2xl font-bold leading-tight tracking-tight text-slate-900 sm:text-3xl">
                    {profile.heroTitle}
                  </h2>
                  <p className="mt-3 text-sm leading-relaxed text-slate-600">
                    {profile.heroSummary}
                  </p>
                </div>

                {!isSimpleLayout && (
                  <div className="grid grid-cols-2 gap-3 border-t border-slate-200 pt-4 text-xs sm:grid-cols-3">
                    <div>
                      <div className={`font-mono text-lg font-bold tabular-nums ${activePalette.tw.headingText}`}>
                        06
                      </div>
                      <div className="text-[11px] text-slate-600">
                        Líneas de Servicio y Tecnología
                      </div>
                    </div>
                    <div>
                      <div className={`font-mono text-lg font-bold ${activePalette.tw.iconText}`}>
                        API 653
                      </div>
                      <div className="text-[11px] text-slate-600">
                        Integridad y Pruebas PTS
                      </div>
                    </div>
                    <div>
                      <div className={`font-mono text-lg font-bold ${activePalette.tw.accentText}`}>
                        SCADA / IoT
                      </div>
                      <div className="text-[11px] text-slate-600">
                        Instrumentación y Telemetría
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* Cover Strategic Framed Photo (.brochure-image-slot: drag & drop up to 2 + crop + auto-resolution) */}
              <div className="lg:col-span-6">
                <BrochureImageSlotManager
                  slotId="cover_hero"
                  primaryUrl={resolvedImages.cover_hero}
                  secondaryUrl={resolvedSecondaryImages.cover_hero}
                  alt="Portada de operaciones industriales Inversora La Experta B.G., C.A."
                  caption={profile.coverCaption}
                  singleHeightClass="h-[260px] sm:h-[320px]"
                  dualHeightClass="h-[220px] sm:h-[270px]"
                  customPhotos={customPhotos}
                  onSaveCroppedPhoto={handleSaveCroppedPhoto}
                  onBatchAutoFitTwoPhotos={handleBatchAutoFitTwoPhotos}
                  onRestorePhoto={handleRestorePhoto}
                  onError={(msg) => setStatusFeedback({ kind: 'err', message: msg })}
                />
              </div>
            </div>
          </article>

          {/* DIRECCIONAMIENTO & POLÍTICA SIAHO (SOLO EN LAYOUT DETALLADO) */}
          {!isSimpleLayout && (
            <section className="grid grid-cols-1 gap-4 lg:grid-cols-12">
              <div className="rounded-xl border border-slate-300 bg-white p-5 lg:col-span-7">
                <h3 className={`text-sm font-extrabold uppercase tracking-wide ${activePalette.tw.headingText}`}>
                  Direccionamiento Estratégico
                </h3>
                <div className="mt-3 grid grid-cols-1 gap-3 text-xs sm:grid-cols-2">
                  <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                    <div className={`font-bold ${activePalette.tw.headingText}`}>Misión</div>
                    <p className="mt-1 leading-relaxed text-slate-600">
                      {profile.missionText}
                    </p>
                  </div>
                  <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                    <div className={`font-bold ${activePalette.tw.headingText}`}>Visión</div>
                    <p className="mt-1 leading-relaxed text-slate-600">
                      {profile.visionText}
                    </p>
                  </div>
                </div>
              </div>

              <div className={`rounded-xl border p-5 lg:col-span-5 ${activePalette.tw.accentBorder} ${activePalette.tw.accentSurface}`}>
                <div className={`text-xs font-extrabold uppercase tracking-wide ${activePalette.tw.accentBadgeText}`}>
                  Política Integrada de Calidad, Seguridad y Ambiente (SIAHO)
                </div>
                <p className="mt-2 text-xs leading-relaxed text-slate-700">
                  {profile.siahoPolicyText}
                </p>
              </div>
            </section>
          )}

          {/* STRATEGIC SERVICES PORTFOLIO & EVIDENCIA EN CAMPO (01 .. 05) */}
          <section aria-label="Portafolio de servicios operativos" className="space-y-4">
            <div className="flex flex-wrap items-end justify-between gap-2 px-1">
              <div>
                <div className={`text-xs font-bold uppercase tracking-wider ${activePalette.tw.accentText}`}>
                  Portafolio de Especialidades &amp; Evidencia Operativa en Campo
                </div>
                <h3 className={`text-lg font-extrabold sm:text-xl ${activePalette.tw.headingText}`}>
                  Servicios Especializados para la Industria Petrolera y Almacenamiento
                </h3>
              </div>
              <span className="text-xs text-slate-500">
                Arrastra hasta 2 fotos por sección, recorta el encuadre y ajusta resolución automáticamente.
              </span>
            </div>

            <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
              {mergedActivities
                .filter((a) => !a.isTechAlliance)
                .map((act) => {
                  const imgSrc = resolvedImages[act.id] || act.defaultImageUrl;
                  const secondarySrc = resolvedSecondaryImages[act.id];
                  return (
                    <article
                      key={act.id}
                      className="flex min-w-0 flex-col overflow-hidden rounded-xl border border-slate-300 bg-white p-3.5 shadow-xs"
                    >
                      <BrochureImageSlotManager
                        slotId={act.id}
                        primaryUrl={imgSrc}
                        secondaryUrl={secondarySrc}
                        alt={act.title}
                        singleHeightClass="h-52 sm:h-56"
                        dualHeightClass="h-48 sm:h-52"
                        customPhotos={customPhotos}
                        onSaveCroppedPhoto={handleSaveCroppedPhoto}
                        onBatchAutoFitTwoPhotos={handleBatchAutoFitTwoPhotos}
                        onRestorePhoto={handleRestorePhoto}
                        onError={(msg) => setStatusFeedback({ kind: 'err', message: msg })}
                      />

                      <div className="flex flex-1 flex-col justify-between px-1.5 pt-3.5 pb-1">
                        <div>
                          <div className={`text-[11px] font-bold uppercase tracking-wider ${activePalette.tw.headingText}`}>
                            {act.orderNumber} · {act.categoryLabel}
                          </div>
                          <h4 className={`mt-1 text-base font-bold sm:text-lg ${activePalette.tw.headingStrongText}`}>
                            {act.title}
                          </h4>
                          <p className={`mt-0.5 text-xs italic font-medium ${activePalette.tw.accentText}`}>
                            {act.subtitle}
                          </p>

                          {showTextEditor ? (
                            <textarea
                              rows={3}
                              value={act.description}
                              onChange={(e) =>
                                handleActivityTextChange(
                                  act.id,
                                  'description',
                                  e.target.value
                                )
                              }
                              className="mt-2.5 w-full rounded-md border border-slate-300 bg-slate-50 px-3 py-2 text-xs text-slate-900"
                            />
                          ) : (
                            <p className="mt-2.5 text-xs leading-relaxed text-slate-600 sm:text-sm">
                              {act.description}
                            </p>
                          )}

                          {!isSimpleLayout && (
                            <ul className="mt-3.5 space-y-1.5 border-t border-slate-100 pt-3 text-xs text-slate-700">
                              {act.highlights.map((hl, i) => (
                                <li key={i} className="flex items-start gap-2">
                                  <CheckCircle2 className={`mt-0.5 h-3.5 w-3.5 shrink-0 ${activePalette.tw.iconText}`} />
                                  <span>{hl}</span>
                                </li>
                              ))}
                            </ul>
                          )}
                        </div>

                        {!isSimpleLayout && (
                          <div className="mt-4 border-t border-slate-200 pt-2.5 text-[11px] font-semibold text-slate-500">
                            {act.normativeTags}
                          </div>
                        )}
                      </div>
                    </article>
                  );
                })}
            </div>
          </section>

          {/* ALLIED TECHNOLOGY SECTION: INSTRUMENTATION & TELEMETRY (LIGHT PALETTE) */}
          {mergedActivities
            .filter((a) => a.isTechAlliance)
            .map((techAct) => {
              const imgSrc = resolvedImages[techAct.id] || techAct.defaultImageUrl;
              return (
                <section
                  key={techAct.id}
                  aria-label="Alianza Tecnológica en Instrumentación y Telemetría"
                  className={`overflow-hidden rounded-2xl border text-slate-900 ${activePalette.tw.softBorder} ${activePalette.tw.softSurface}`}
                >
                  <div className="grid grid-cols-1 lg:grid-cols-12">
                    <div className="flex flex-col justify-between p-6 sm:p-8 lg:col-span-6">
                      <div>
                        <div className={`flex items-center gap-2 text-xs font-bold uppercase tracking-wider ${activePalette.tw.iconText}`}>
                          <Radio className="h-4 w-4" />
                          <span>06 · Innovación y Alianza Tecnológica</span>
                        </div>
                        <h3 className={`mt-2 text-xl font-bold tracking-tight sm:text-2xl ${activePalette.tw.headingStrongText}`}>
                          {techAct.title}
                        </h3>
                        <p className={`mt-1 text-xs font-semibold ${activePalette.tw.accentBadgeText}`}>
                          {profile.allyCompanyName} — {profile.allyFocusHeadline}
                        </p>

                        {showTextEditor ? (
                          <textarea
                            rows={4}
                            value={techAct.description}
                            onChange={(e) =>
                              handleActivityTextChange(
                                techAct.id,
                                'description',
                                e.target.value
                              )
                            }
                            className={`mt-3 w-full rounded-md border bg-white px-3 py-2 text-xs text-slate-900 ${activePalette.tw.softBorder}`}
                          />
                        ) : (
                          <p className="mt-3 text-sm leading-relaxed text-slate-700">
                            {techAct.description}
                          </p>
                        )}

                        {!isSimpleLayout && (
                          <>
                            <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2">
                              <div className={`rounded-lg border bg-white p-3.5 ${activePalette.tw.softBorder}`}>
                                <div className={`flex items-center gap-2 text-xs font-bold ${activePalette.tw.headingText}`}>
                                  <Cpu className={`h-4 w-4 ${activePalette.tw.iconText}`} />
                                  <span>Instrumentación de Campo</span>
                                </div>
                                <p className="mt-1 text-xs leading-relaxed text-slate-600">
                                  Radar de nivel, transmisores de presión diferencial, RTD de temperatura y detección multigas LEL/H₂S calibrada.
                                </p>
                              </div>
                              <div className={`rounded-lg border bg-white p-3.5 ${activePalette.tw.softBorder}`}>
                                <div className={`flex items-center gap-2 text-xs font-bold ${activePalette.tw.headingText}`}>
                                  <Layers className={`h-4 w-4 ${activePalette.tw.accentText}`} />
                                  <span>Telemetría &amp; SCADA Remoto</span>
                                </div>
                                <p className="mt-1 text-xs leading-relaxed text-slate-600">
                                  Lazos 4-20 mA / HART, Modbus RTU y enlaces inalámbricos LoRaWAN / LTE para supervisión en tiempo real.
                                </p>
                              </div>
                            </div>

                            <ul className="mt-4 space-y-1.5 text-xs text-slate-700">
                              {techAct.highlights.map((hl, i) => (
                                <li key={i} className="flex items-start gap-2">
                                  <CheckCircle2 className={`mt-0.5 h-3.5 w-3.5 shrink-0 ${activePalette.tw.iconText}`} />
                                  <span>{hl}</span>
                                </li>
                              ))}
                            </ul>
                          </>
                        )}
                      </div>

                      {!isSimpleLayout && (
                        <div className={`mt-5 border-t pt-3 text-[11px] font-semibold ${activePalette.tw.softBorder} ${activePalette.tw.iconText}`}>
                          {techAct.normativeTags}
                        </div>
                      )}
                    </div>

                    <div className={`flex flex-col justify-center bg-white p-4 lg:col-span-6 lg:border-l ${activePalette.tw.softBorder}`}>
                      <BrochureImageSlotManager
                        slotId={techAct.id}
                        primaryUrl={imgSrc}
                        secondaryUrl={resolvedSecondaryImages[techAct.id]}
                        alt={techAct.title}
                        caption="Sensórica inteligente, lazos 4-20 mA / HART y supervisión SCADA remota con empresa aliada."
                        singleHeightClass="h-64 sm:h-72"
                        dualHeightClass="h-56 sm:h-64"
                        customPhotos={customPhotos}
                        onSaveCroppedPhoto={handleSaveCroppedPhoto}
                        onBatchAutoFitTwoPhotos={handleBatchAutoFitTwoPhotos}
                        onRestorePhoto={handleRestorePhoto}
                        onError={(msg) => setStatusFeedback({ kind: 'err', message: msg })}
                      />
                    </div>
                  </div>
                </section>
              );
            })}

          {/* INFORMACIÓN CORPORATIVA Y CONTACTO COMERCIAL (ESTRUCTURA OFICIAL EDITABLE / INSERTABLE) */}
          <section
            aria-label="Información Corporativa y Contacto Comercial"
            className="overflow-hidden rounded-xl border border-slate-300 bg-white shadow-xs"
          >
            {/* Top Corporate Palette Dossier Framing Strip */}
            <div className={`h-1.5 w-full ${activePalette.tw.topBarPrimary}`} aria-hidden="true" />
            <div className={`h-0.5 w-full ${activePalette.tw.topBarAccent}`} aria-hidden="true" />

            <div className="p-5 sm:p-7">
              <div className="flex flex-col gap-3 border-b border-slate-200 pb-4 sm:flex-row sm:items-start sm:justify-between">
                <div className="space-y-1.5">
                  <div className={`font-mono text-[11px] font-bold uppercase tracking-widest ${activePalette.tw.accentText}`}>
                    Dossier Corporativo · Ficha Institucional y Procura
                  </div>
                  <h3 className={`text-lg font-extrabold tracking-tight sm:text-xl ${activePalette.tw.headingStrongText}`}>
                    INFORMACIÓN CORPORATIVA Y CONTACTO COMERCIAL
                  </h3>
                  {editingCommercialTable ? (
                    <textarea
                      rows={2}
                      value={profile.commercialContactIntro}
                      onChange={(e) =>
                        handleProfileChange('commercialContactIntro', e.target.value)
                      }
                      className="mt-1.5 w-full max-w-3xl rounded-md border border-slate-300 bg-slate-50 px-3 py-1.5 text-xs text-slate-900"
                    />
                  ) : (
                    <p className="max-w-3xl text-xs leading-relaxed text-slate-600 sm:text-sm">
                      {profile.commercialContactIntro}
                    </p>
                  )}
                </div>

                <div className="flex shrink-0 flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setEditingCommercialTable((prev) => !prev)}
                    aria-pressed={editingCommercialTable}
                    className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-md border px-3 py-1.5 text-xs font-bold transition-colors ${
                      editingCommercialTable
                        ? 'border-sky-700 bg-sky-700 text-white'
                        : 'border-slate-300 bg-white text-slate-800 hover:border-sky-600 hover:text-sky-800'
                    }`}
                  >
                    <Edit3 className="h-3.5 w-3.5" />
                    {editingCommercialTable
                      ? 'Listo / Guardar Tabla'
                      : 'Editar o Insertar Datos'}
                  </button>
                  {editingCommercialTable && (
                    <button
                      type="button"
                      onClick={handleResetCommercialRows}
                      className="inline-flex min-h-[38px] items-center gap-1 rounded-md border border-slate-300 bg-slate-50 px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-100"
                    >
                      <RotateCcw className="h-3 w-3" />
                      Restaurar Base
                    </button>
                  )}
                </div>
              </div>

              {/* Structured 2-Column Table Matching Reference Dossier */}
              <div className="mt-4 overflow-hidden rounded-lg border border-slate-300">
                <table className="w-full table-fixed border-collapse text-left text-xs sm:text-sm">
                  <tbody>
                    {profile.commercialContactRows.map((row, idx) => {
                      const highlightVal =
                        row.label.toUpperCase().includes('CONTACTO') ||
                        row.label.toUpperCase().includes('TELÉFONO') ||
                        row.label.toUpperCase().includes('WHATSAPP');
                      return (
                        <tr
                          key={row.id}
                          className="border-b border-slate-300 last:border-b-0"
                        >
                          <th
                            scope="row"
                            className="w-[38%] break-words border-r border-slate-300 bg-slate-100/90 px-3 py-2.5 align-middle text-[11px] font-bold tracking-wide text-slate-800 sm:w-[34%] sm:px-4 sm:py-3 sm:text-xs"
                          >
                            {editingCommercialTable ? (
                              <input
                                type="text"
                                value={row.label}
                                onChange={(e) =>
                                  handleUpdateCommercialRow(row.id, 'label', e.target.value)
                                }
                                className="w-full rounded border border-slate-300 bg-white px-2 py-1 text-xs font-bold uppercase text-slate-900"
                                aria-label={`Etiqueta fila ${idx + 1}`}
                              />
                            ) : (
                              row.label
                            )}
                          </th>
                          <td
                            className={`break-words px-3 py-2.5 align-middle text-slate-900 sm:px-4 sm:py-3 ${
                              highlightVal ? 'font-bold' : 'font-normal'
                            }`}
                          >
                            {editingCommercialTable ? (
                              <div className="flex items-center gap-2">
                                <input
                                  type="text"
                                  value={row.value}
                                  onChange={(e) =>
                                    handleUpdateCommercialRow(
                                      row.id,
                                      'value',
                                      e.target.value
                                    )
                                  }
                                  className="w-full rounded border border-slate-300 bg-white px-2.5 py-1 text-xs text-slate-900"
                                  aria-label={`Valor para ${row.label}`}
                                />
                                <div className="flex shrink-0 items-center gap-1">
                                  <button
                                    type="button"
                                    onClick={() => handleMoveCommercialRow(idx, -1)}
                                    disabled={idx === 0}
                                    title="Subir fila"
                                    className="rounded border border-slate-300 bg-white p-1 text-slate-600 hover:bg-slate-100 disabled:opacity-35"
                                  >
                                    <ArrowUp className="h-3.5 w-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleMoveCommercialRow(idx, 1)}
                                    disabled={
                                      idx === profile.commercialContactRows.length - 1
                                    }
                                    title="Bajar fila"
                                    className="rounded border border-slate-300 bg-white p-1 text-slate-600 hover:bg-slate-100 disabled:opacity-35"
                                  >
                                    <ArrowDown className="h-3.5 w-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleDeleteCommercialRow(row.id)}
                                    title="Eliminar fila"
                                    className="rounded border border-rose-200 bg-rose-50 p-1 text-rose-700 hover:bg-rose-100"
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                  </button>
                                </div>
                              </div>
                            ) : (
                              row.value
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Insert New Row Controls */}
              {editingCommercialTable && (
                <div className="mt-3 rounded-lg border border-dashed border-sky-300 bg-sky-50/70 p-3.5">
                  <div className="mb-2 text-[11px] font-bold uppercase tracking-wider text-sky-900">
                    Insertar Nuevo Dato Corporativo o Comercial
                  </div>
                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-12">
                    <input
                      type="text"
                      value={newContactLabel}
                      onChange={(e) => setNewContactLabel(e.target.value)}
                      placeholder="Ej: CORREO ELECTRÓNICO / SEDE OPERATIVA"
                      className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-900 sm:col-span-4"
                    />
                    <input
                      type="text"
                      value={newContactValue}
                      onChange={(e) => setNewContactValue(e.target.value)}
                      placeholder="Ej: s.gill@saempresarialca.com · Guatire, Edo. Miranda"
                      className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-900 sm:col-span-6"
                    />
                    <button
                      type="button"
                      onClick={handleAddCommercialRow}
                      className="inline-flex min-h-[36px] items-center justify-center gap-1.5 rounded-md bg-sky-700 px-3 py-1.5 text-xs font-bold text-white hover:bg-sky-800 sm:col-span-2"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      Insertar
                    </button>
                  </div>
                </div>
              )}

              {/* Institutional Dossier Footer Line */}
              <div className="mt-5 flex flex-col gap-3 border-t border-slate-200 pt-4 text-xs text-slate-600 md:flex-row md:items-center md:justify-between">
                <div className="flex items-center gap-3">
                  <OfficialLogo heightPx={38} framed />
                  <div>
                    <div className="font-bold text-slate-900">
                      {profile.companyName} · {profile.rif}
                    </div>
                    <div className="text-[11px] text-slate-500">
                      {profile.directorSignatureName} — {profile.directorSignatureRole}
                    </div>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[11px] text-slate-600">
                  <span className="inline-flex items-center gap-1">
                    <MapPin className={`h-3.5 w-3.5 ${activePalette.tw.iconText}`} />
                    {profile.contactAddress}
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <Mail className={`h-3.5 w-3.5 ${activePalette.tw.iconText}`} />
                    {profile.contactEmail}
                  </span>
                  <span className="inline-flex items-center gap-1 font-mono font-semibold text-slate-800">
                    <Phone className={`h-3.5 w-3.5 ${activePalette.tw.iconText}`} />
                    {profile.contactPhone}
                  </span>
                </div>
              </div>
            </div>
          </section>
        </div>
      ) : viewMode === 'carta_5p' ? (
        <Letter5PageBrochurePreview
          profile={profile}
          activities={mergedActivities}
          resolvedImages={resolvedImages}
          resolvedSecondaryImages={resolvedSecondaryImages}
          renderPhotoButton={() => null}
          renderImageSlot={(params) => (
            <BrochureImageSlotManager
              slotId={params.slotId}
              primaryUrl={params.primaryUrl}
              secondaryUrl={params.secondaryUrl}
              alt={params.alt}
              caption={params.caption}
              singleHeightClass={params.heightClass ?? 'h-48 sm:h-56'}
              dualHeightClass={params.heightClass ?? 'h-44'}
              compact
              customPhotos={customPhotos}
              onSaveCroppedPhoto={handleSaveCroppedPhoto}
              onBatchAutoFitTwoPhotos={handleBatchAutoFitTwoPhotos}
              onRestorePhoto={handleRestorePhoto}
              onError={(msg) => setStatusFeedback({ kind: 'err', message: msg })}
            />
          )}
        />
      ) : viewMode === 'triptico_6c' ? (
        <TrifoldBrochurePreview
          profile={profile}
          activities={mergedActivities}
          resolvedImages={resolvedImages}
          resolvedSecondaryImages={resolvedSecondaryImages}
          renderPhotoButton={() => null}
          renderImageSlot={(params) => (
            <BrochureImageSlotManager
              slotId={params.slotId}
              primaryUrl={params.primaryUrl}
              secondaryUrl={params.secondaryUrl}
              alt={params.alt}
              caption={params.caption}
              singleHeightClass={params.heightClass ?? 'h-36'}
              dualHeightClass={params.heightClass ?? 'h-32'}
              compact
              customPhotos={customPhotos}
              onSaveCroppedPhoto={handleSaveCroppedPhoto}
              onBatchAutoFitTwoPhotos={handleBatchAutoFitTwoPhotos}
              onRestorePhoto={handleRestorePhoto}
              onError={(msg) => setStatusFeedback({ kind: 'err', message: msg })}
            />
          )}
        />
      ) : viewMode === 'video_3d' ? (
        <BrochurePromoVideo3DStudio
          profile={profile}
          activities={mergedActivities}
          resolvedImages={resolvedImages}
        />
      ) : (
        /* =====================================================================
         * MODE 4: EXECUTIVE PRESENTATION SLIDE DECK (PALETA CLARA CORPORATIVA)
         * ===================================================================== */
        <section
          aria-label="Modo Presentación Corporativa"
          className={`overflow-hidden rounded-2xl border border-slate-300 bg-white text-slate-900 shadow-xs ${activeFont.twClass}`}
        >
          {/* Slide Top Navigation */}
          <div className={`flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-5 py-3 ${activePalette.tw.softSurface}`}>
            <div className="flex items-center gap-2 text-xs">
              <Building2 className={`h-4 w-4 ${activePalette.tw.iconText}`} />
              <span className={`font-bold ${activePalette.tw.headingStrongText}`}>{profile.companyName}</span>
              <span className="text-slate-400">·</span>
              <span className={`font-mono font-bold tabular-nums ${activePalette.tw.iconText}`}>
                Diapositiva {slideIndex + 1} / {totalSlides}
              </span>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setSlideIndex((i) => Math.max(0, i - 1))}
                disabled={slideIndex === 0}
                className="inline-flex min-h-[36px] items-center gap-1 rounded-md border border-slate-300 bg-white px-3 py-1 text-xs font-semibold text-slate-800 hover:bg-slate-100 disabled:opacity-40"
              >
                <ChevronLeft className="h-4 w-4" />
                Anterior
              </button>
              <button
                type="button"
                onClick={() =>
                  setSlideIndex((i) => Math.min(totalSlides - 1, i + 1))
                }
                disabled={slideIndex === totalSlides - 1}
                className={`inline-flex min-h-[36px] items-center gap-1 rounded-md px-3 py-1 text-xs font-semibold text-white disabled:opacity-40 ${activePalette.tw.buttonPrimaryBg} ${activePalette.tw.buttonPrimaryHover}`}
              >
                Siguiente
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* Slide Canvas */}
          <div className="min-h-[460px] p-6 sm:p-10">
            {slideIndex === 0 && (
              <div className="grid grid-cols-1 items-center gap-8 lg:grid-cols-12">
                <div className="space-y-5 lg:col-span-6">
                  <div className={`inline-block rounded-xl border p-3 ${activePalette.tw.softBorder} ${activePalette.tw.softSurface}`}>
                    <OfficialLogo framed={false} heightPx={60} />
                  </div>
                  <div className={`text-xs font-bold uppercase tracking-widest ${activePalette.tw.accentText}`}>
                    {profile.companyName} · {profile.rif}
                  </div>
                  <h2 className={`text-2xl font-extrabold leading-tight sm:text-3xl ${activePalette.tw.headingStrongText}`}>
                    {profile.heroTitle}
                  </h2>
                  <p className="text-sm leading-relaxed text-slate-600">
                    {profile.heroSummary}
                  </p>
                </div>
                <div className="lg:col-span-6">
                  <BrochureImageSlotManager
                    slotId="cover_hero"
                    primaryUrl={resolvedImages.cover_hero}
                    secondaryUrl={resolvedSecondaryImages.cover_hero}
                    alt="Portada presentación"
                    caption={profile.coverCaption}
                    singleHeightClass="h-[280px] sm:h-[330px]"
                    dualHeightClass="h-[240px] sm:h-[280px]"
                    customPhotos={customPhotos}
                    onSaveCroppedPhoto={handleSaveCroppedPhoto}
                    onBatchAutoFitTwoPhotos={handleBatchAutoFitTwoPhotos}
                    onRestorePhoto={handleRestorePhoto}
                    onError={(msg) => setStatusFeedback({ kind: 'err', message: msg })}
                  />
                </div>
              </div>
            )}

            {slideIndex >= 1 && slideIndex <= mergedActivities.length && (() => {
              const act = mergedActivities[slideIndex - 1];
              const imgSrc = resolvedImages[act.id] || act.defaultImageUrl;
              return (
                <div className="grid grid-cols-1 items-center gap-8 lg:grid-cols-12">
                  <div className="space-y-4 lg:col-span-6">
                    <div className={`text-xs font-bold uppercase tracking-widest ${activePalette.tw.accentText}`}>
                      {act.orderNumber} · {act.categoryLabel}
                    </div>
                    <h2 className={`text-2xl font-extrabold sm:text-3xl ${activePalette.tw.headingStrongText}`}>
                      {act.title}
                    </h2>
                    <p className={`text-sm italic font-semibold ${activePalette.tw.iconText}`}>
                      {act.subtitle}
                    </p>
                    <p className="text-sm leading-relaxed text-slate-600">
                      {act.description}
                    </p>
                    {!isSimpleLayout && (
                      <>
                        <ul className="space-y-2 border-t border-slate-200 pt-4 text-sm text-slate-700">
                          {act.highlights.map((hl, idx) => (
                            <li key={idx} className="flex items-start gap-2">
                              <CheckCircle2 className={`mt-0.5 h-4 w-4 shrink-0 ${activePalette.tw.iconText}`} />
                              <span>{hl}</span>
                            </li>
                          ))}
                        </ul>
                        <div className="pt-2 text-xs font-semibold text-slate-500">
                          Estándares: {act.normativeTags}
                        </div>
                      </>
                    )}
                  </div>
                  <div className="lg:col-span-6">
                    <BrochureImageSlotManager
                      slotId={act.id}
                      primaryUrl={imgSrc}
                      secondaryUrl={resolvedSecondaryImages[act.id]}
                      alt={act.title}
                      caption={`Fotografía Operativa · ${act.orderNumber}`}
                      singleHeightClass="h-[280px] sm:h-[330px]"
                      dualHeightClass="h-[240px] sm:h-[280px]"
                      customPhotos={customPhotos}
                      onSaveCroppedPhoto={handleSaveCroppedPhoto}
                      onBatchAutoFitTwoPhotos={handleBatchAutoFitTwoPhotos}
                      onRestorePhoto={handleRestorePhoto}
                      onError={(msg) => setStatusFeedback({ kind: 'err', message: msg })}
                    />
                  </div>
                </div>
              );
            })()}

            {slideIndex === totalSlides - 1 && (
              <div className="mx-auto max-w-4xl space-y-5 py-3">
                <div className={`flex flex-wrap items-center justify-between gap-4 border-b pb-4 ${activePalette.tw.dividerAccent}`}>
                  <div className="flex items-center gap-3.5">
                    <div className={`rounded-xl border p-2.5 ${activePalette.tw.softBorder} ${activePalette.tw.softSurface}`}>
                      <OfficialLogo framed={false} heightPx={50} />
                    </div>
                    <div>
                      <div className={`text-[11px] font-bold uppercase tracking-widest ${activePalette.tw.accentText}`}>
                        Cierre Comercial &amp; Licitaciones
                      </div>
                      <h2 className={`text-xl font-extrabold sm:text-2xl ${activePalette.tw.headingStrongText}`}>
                        INFORMACIÓN CORPORATIVA Y CONTACTO COMERCIAL
                      </h2>
                    </div>
                  </div>
                </div>

                <p className="text-xs leading-relaxed text-slate-600 sm:text-sm">
                  {profile.commercialContactIntro}
                </p>

                <div className="overflow-hidden rounded-xl border border-slate-300 bg-white text-slate-900">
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

                <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                  <span className="text-[11px] text-slate-500">
                    Para editar o insertar nuevas filas, cambia a Vista Brochure y pulsa &ldquo;Editar o Insertar Datos&rdquo;.
                  </span>
                  <div className="flex flex-wrap gap-2.5">
                    <button
                      type="button"
                      onClick={() => void handleDownloadWord()}
                      disabled={exportingType !== null}
                      className={`inline-flex min-h-[40px] items-center gap-2 rounded-md px-4 py-2 text-xs font-bold text-white ${activePalette.tw.buttonPrimaryBg} ${activePalette.tw.buttonPrimaryHover}`}
                    >
                      <FileText className="h-4 w-4" />
                      Exportar Presentación a Word (.docx)
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDownloadPdf()}
                      disabled={exportingType !== null}
                      className="inline-flex min-h-[40px] items-center gap-2 rounded-md bg-rose-700 px-4 py-2 text-xs font-bold text-white hover:bg-rose-600"
                    >
                      <Download className="h-4 w-4" />
                      Exportar Presentación a PDF (.pdf)
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Slide Dots Strip */}
          <div className="flex flex-wrap items-center justify-center gap-1.5 border-t border-slate-200 bg-slate-50 px-4 py-3">
            {Array.from({ length: totalSlides }).map((_, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => setSlideIndex(idx)}
                aria-label={`Ir a diapositiva ${idx + 1}`}
                className={`h-2.5 rounded-full transition-all ${
                  slideIndex === idx
                    ? `w-7 ${activePalette.tw.dotActive}`
                    : 'w-2.5 bg-slate-300 hover:bg-slate-400'
                }`}
              />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
