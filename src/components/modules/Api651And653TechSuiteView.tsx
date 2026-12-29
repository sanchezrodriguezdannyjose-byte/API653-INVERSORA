import { useState } from 'react';
import {
  ArrowUpRight,
  BookOpen,
  ClipboardCheck,
  CloudLightning,
  Download,
  FileSpreadsheet,
  FileText,
  FolderOpen,
  Zap,
} from 'lucide-react';
import { INSTITUTIONAL_META } from '../../data/activitiesData';
import { API653_C2_CHECKLIST_SECTIONS, SUITE_PDF_ASSETS } from '../../data/api651And653SuiteData';
import { exportCombinedSuiteExcel } from '../../utils/api651And653SuiteExports';
import { downloadPdfWithSession, openPdfWithSession } from '../../utils/offlineCache';
import { Api651CathodicTab, loadPcState, PcStoredState } from './Api651CathodicTab';
import { Api653ChecklistC2Tab, ChecklistC2StoredState, loadChecklistC2State } from './Api653ChecklistC2Tab';
import { Api653ResumenTab } from './Api653ResumenTab';
import { LightningDesignState, LightningFranklinTab, loadLightningState } from './LightningFranklinTab';

export type SuiteTabId = 'api651' | 'pararrayos' | 'checklist_c2' | 'resumen_653' | 'biblioteca';

interface Api651And653TechSuiteViewProps {
  onOpenApi653MasterHub?: () => void;
  onOpenApi653Calculator?: (initialStep?: 1 | 2 | 3 | 4 | 5) => void;
  onOpenDocumentLibrary?: () => void;
  onOpenValuaciones?: () => void;
  initialTab?: SuiteTabId;
}

const SUITE_TABS: Array<{ id: SuiteTabId; label: string; short: string; icon: typeof Zap }> = [
  { id: 'api651', label: 'Protección Catódica API 651', short: 'API 651 PC', icon: Zap },
  { id: 'pararrayos', label: 'Pararrayos / Franklin', short: 'Pararrayos', icon: CloudLightning },
  { id: 'checklist_c2', label: 'Checklist C.2 Fuera Servicio', short: 'Anexo C.2', icon: ClipboardCheck },
  { id: 'resumen_653', label: 'Resumen API 653 (4ª Ed.)', short: 'API 653', icon: BookOpen },
  { id: 'biblioteca', label: 'Biblioteca e Integración', short: 'PDFs / Links', icon: FolderOpen },
];

export function Api651And653TechSuiteView({
  onOpenApi653MasterHub,
  onOpenApi653Calculator,
  onOpenDocumentLibrary,
  onOpenValuaciones,
  initialTab = 'api651',
}: Api651And653TechSuiteViewProps) {
  const [activeTab, setActiveTab] = useState<SuiteTabId>(initialTab);
  const [tankId, setTankId] = useState<string>(INSTITUTIONAL_META.tanques[0]);
  const [pcState, setPcState] = useState<PcStoredState>(() => loadPcState());
  const [lightningState, setLightningState] = useState<LightningDesignState>(() => loadLightningState());
  const [checklistState, setChecklistState] = useState<ChecklistC2StoredState>(() => loadChecklistC2State());
  const [busyCombined, setBusyCombined] = useState(false);
  const [pdfFeedback, setPdfFeedback] = useState<string | null>(null);

  const totalChecklistItems = API653_C2_CHECKLIST_SECTIONS.reduce((acc, s) => acc + s.items.length, 0);
  const evaluatedChecklistItems = API653_C2_CHECKLIST_SECTIONS.reduce(
    (acc, s) =>
      acc +
      s.items.filter((item) => {
        const st = checklistState.entries[item.id]?.status ?? item.defaultStatus ?? 'PEND';
        return st !== 'PEND';
      }).length,
    0
  );

  const handleCombinedExport = async () => {
    setBusyCombined(true);
    try {
      await exportCombinedSuiteExcel({
        tankId,
        entries: checklistState.entries,
        readings: pcState.readings,
      });
    } finally {
      setBusyCombined(false);
    }
  };

  const handlePdfAction = async (mode: 'open' | 'download', assetPath: string, fileName: string) => {
    try {
      setPdfFeedback(`Preparando ${fileName}...`);
      if (mode === 'open') {
        await openPdfWithSession(assetPath, fileName);
      } else {
        await downloadPdfWithSession(assetPath, fileName);
      }
      setPdfFeedback(`Documento listo: ${fileName}`);
      window.setTimeout(() => setPdfFeedback(null), 3000);
    } catch {
      setPdfFeedback('No se pudo abrir el PDF en este momento.');
      window.setTimeout(() => setPdfFeedback(null), 3500);
    }
  };

  return (
    <div className="mx-auto max-w-7xl space-y-5 px-3 py-4 sm:px-5 sm:py-5">
      {/* Top Technological Header */}
      <div className="rounded-2xl bg-gradient-to-br from-sky-400/50 via-teal-300/20 to-indigo-400/45 p-[1px] shadow-[0_18px_40px_-22px_rgba(14,165,233,0.45)]">
        <header className="relative overflow-hidden rounded-[calc(1rem-1px)] bg-gradient-to-br from-slate-950/92 via-slate-900/86 to-sky-950/88 p-5 text-white backdrop-blur-xl">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-white/30 to-transparent"
          />
          <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <div className="text-[11px] font-semibold uppercase tracking-[0.14em] text-sky-300">
              API 651 · Puntas Franklin / ESE · API 653 Anexo C.2 · Resumen 4ª Ed.
            </div>
            <h2 className="mt-1.5 text-2xl font-extrabold tracking-tight text-white sm:text-3xl">
              Centro Tecnológico API 651 / 653
            </h2>
            <p className="mt-1 max-w-2xl text-xs leading-relaxed text-slate-300 sm:text-sm">
              Integración normativa completa de los 3 documentos oficiales: calculadoras interactivas, esquemas SVG en vivo, lista de chequeo fuera de servicio y exportación corporativa a Excel y PDF.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <label className="flex items-center gap-2 rounded-lg border border-white/15 bg-white/10 px-3 py-1.5 text-xs">
              <span className="font-medium text-slate-300">Tanque:</span>
              <select
                value={tankId}
                onChange={(e) => setTankId(e.target.value)}
                className="bg-transparent font-bold text-white focus:outline-none"
              >
                {INSTITUTIONAL_META.tanques.map((t) => (
                  <option key={t} value={t} className="text-slate-900">
                    {t}
                  </option>
                ))}
              </select>
            </label>
            <button
              type="button"
              onClick={handleCombinedExport}
              disabled={busyCombined}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 px-3.5 py-2 text-xs font-bold text-slate-950 transition hover:bg-emerald-400 disabled:opacity-60"
            >
              <FileSpreadsheet className="h-4 w-4" />
              {busyCombined ? 'Generando...' : 'Excel Integral'}
            </button>
          </div>
        </div>

        {/* Clean numeric strip — no pill clutter */}
        <div className="mt-5 grid grid-cols-2 gap-4 border-t border-white/10 pt-3.5 text-xs sm:grid-cols-4">
          <div>
            <span className="text-slate-400">API 651 + Pararrayos</span>
            <div className="mt-0.5 text-sm font-bold text-white">11 Secciones · 4 Métodos</div>
          </div>
          <div>
            <span className="text-slate-400">Checklist Anexo C.2</span>
            <div className="mt-0.5 text-sm font-bold text-teal-300 tabular-nums">
              {evaluatedChecklistItems} / {totalChecklistItems} evaluados
            </div>
          </div>
          <div>
            <span className="text-slate-400">Lecturas PC ({tankId})</span>
            <div className="mt-0.5 text-sm font-bold text-sky-300 tabular-nums">
              {pcState.readings.length} puntos CSE
            </div>
          </div>
          <div>
            <span className="text-slate-400">Resumen API 653</span>
            <div className="mt-0.5 text-sm font-bold text-amber-300">Tablas 4.1–11.1 · Fig. 5.1</div>
          </div>
        </div>
      </header>
      </div>

      {/* Main Navigation Tabs */}
      <nav
        aria-label="Secciones Centro Tecnológico API 651 / 653"
        className="flex flex-wrap gap-1.5 border-b border-slate-200 pb-2"
      >
        {SUITE_TABS.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-bold transition sm:text-sm ${
                active
                  ? 'bg-slate-900 text-white shadow-sm'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              <Icon className="h-4 w-4" />
              <span className="hidden sm:inline">{tab.label}</span>
              <span className="sm:hidden">{tab.short}</span>
            </button>
          );
        })}
      </nav>

      {/* Tab Content */}
      <main>
        {activeTab === 'api651' && (
          <Api651CathodicTab
            tankId={tankId}
            pcState={pcState}
            onChangePcState={setPcState}
            lightningSummary={lightningState}
          />
        )}

        {activeTab === 'pararrayos' && (
          <LightningFranklinTab
            tankId={tankId}
            state={lightningState}
            onChangeState={setLightningState}
            pcState={pcState}
          />
        )}

        {activeTab === 'checklist_c2' && (
          <Api653ChecklistC2Tab
            tankId={tankId}
            state={checklistState}
            onChangeState={setChecklistState}
          />
        )}

        {activeTab === 'resumen_653' && <Api653ResumenTab />}

        {activeTab === 'biblioteca' && (
          <div className="space-y-6">
            <div>
              <h3 className="text-xl font-bold tracking-tight text-slate-900">
                Documentos Oficiales Anexados e Integración con el Sistema
              </h3>
              <p className="mt-0.5 text-sm text-slate-600">
                Los 3 archivos PDF originales están integrados localmente y disponibles para lectura y descarga directa.
              </p>
              {pdfFeedback && (
                <div className="mt-2 rounded-lg bg-sky-50 px-3 py-1.5 text-xs font-semibold text-sky-900">
                  {pdfFeedback}
                </div>
              )}
            </div>

            <div className="divide-y divide-slate-200 overflow-hidden rounded-xl border border-slate-200 bg-white">
              {SUITE_PDF_ASSETS.map((pdf) => (
                <div
                  key={pdf.id}
                  className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="flex items-start gap-3">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-slate-900 text-white">
                      <FileText className="h-5 w-5" />
                    </div>
                    <div>
                      <div className="text-xs font-bold text-sky-700">
                        {pdf.code} · {pdf.pages} págs.
                      </div>
                      <h4 className="text-sm font-bold text-slate-900">{pdf.title}</h4>
                      <p className="mt-0.5 text-xs text-slate-600">{pdf.subtitle}</p>
                      <p className="mt-1 text-[11px] text-slate-500">{pdf.sourceNote}</p>
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <button
                      type="button"
                      onClick={() => void handlePdfAction('open', pdf.assetPath, pdf.fileName)}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800"
                    >
                      <ArrowUpRight className="h-3.5 w-3.5" />
                      Abrir PDF
                    </button>
                    <button
                      type="button"
                      onClick={() => void handlePdfAction('download', pdf.assetPath, pdf.fileName)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-50"
                    >
                      <Download className="h-3.5 w-3.5" />
                      Descargar
                    </button>
                  </div>
                </div>
              ))}
            </div>

            {/* Cross-module Links */}
            <section className="space-y-2.5">
              <h4 className="text-sm font-bold text-slate-900">Enlaces directos a módulos relacionados</h4>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                {onOpenApi653MasterHub && (
                  <button
                    type="button"
                    onClick={onOpenApi653MasterHub}
                    className="flex flex-col items-start gap-1 rounded-xl border border-slate-200 bg-white p-4 text-left transition hover:border-sky-400 hover:bg-sky-50/40"
                  >
                    <span className="text-xs font-bold text-sky-700">Compendio Maestro</span>
                    <span className="text-sm font-bold text-slate-900">API 653 + Cómputos EETT</span>
                    <span className="text-[11px] text-slate-500">Partidas, volumetría y nuevas partidas en amarillo</span>
                  </button>
                )}
                {onOpenApi653Calculator && (
                  <button
                    type="button"
                    onClick={() => onOpenApi653Calculator(1)}
                    className="flex flex-col items-start gap-1 rounded-xl border border-slate-200 bg-white p-4 text-left transition hover:border-indigo-400 hover:bg-indigo-50/40"
                  >
                    <span className="text-xs font-bold text-indigo-700">Herramienta de Campo</span>
                    <span className="text-sm font-bold text-slate-900">Calculadora API 653</span>
                    <span className="text-[11px] text-slate-500">Asistente paso a paso para tanque seleccionado</span>
                  </button>
                )}
                {onOpenValuaciones && (
                  <button
                    type="button"
                    onClick={onOpenValuaciones}
                    className="flex flex-col items-start gap-1 rounded-xl border border-slate-200 bg-white p-4 text-left transition hover:border-amber-400 hover:bg-amber-50/40"
                  >
                    <span className="text-xs font-bold text-amber-700">Valuaciones EETT</span>
                    <span className="text-sm font-bold text-slate-900">Valuaciones T-23-01</span>
                    <span className="text-[11px] text-slate-500">Enlazado en vivo con el catálogo de partidas</span>
                  </button>
                )}
                {onOpenDocumentLibrary && (
                  <button
                    type="button"
                    onClick={onOpenDocumentLibrary}
                    className="flex flex-col items-start gap-1 rounded-xl border border-slate-200 bg-white p-4 text-left transition hover:border-teal-400 hover:bg-teal-50/40"
                  >
                    <span className="text-xs font-bold text-teal-700">Centro Documental</span>
                    <span className="text-sm font-bold text-slate-900">Repositorio Maestro</span>
                    <span className="text-[11px] text-slate-500">Normas, planos y expedientes PDF</span>
                  </button>
                )}
              </div>
            </section>
          </div>
        )}
      </main>
    </div>
  );
}
