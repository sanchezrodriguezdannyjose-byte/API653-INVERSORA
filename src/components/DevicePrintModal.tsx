import { useEffect, useRef, useState } from 'react';
import {
  Download,
  ExternalLink,
  FileSpreadsheet,
  FileText,
  Mail,
  Printer,
  Share2,
  Smartphone,
  X,
} from 'lucide-react';
import { tryNativeWindowPrint } from '../utils/mobilePrint';
import { openEmailDocumentModal } from '../utils/emailDocumentRegistry';
import { DesignerCredit } from './DesignerCredit';

interface DevicePrintModalProps {
  isOpen: boolean;
  title: string;
  subtitle: string;
  documentName: string;
  buildPdfBlob: () => Blob | Promise<Blob>;
  buildPrintHtml: () => string | Promise<string>;
  buildCsv?: () => string | Promise<string>;
  onClose: () => void;
}

interface PrintArtifactsState {
  pdfFile: File;
  pdfUrl: string;
  htmlUrl: string;
  csvUrl: string | null;
  canShareFiles: boolean;
}

export function DevicePrintModal({
  isOpen,
  title,
  subtitle,
  documentName,
  buildPdfBlob,
  buildPrintHtml,
  buildCsv,
  onClose,
}: DevicePrintModalProps) {
  const [feedback, setFeedback] = useState<string | null>(null);
  const [artifacts, setArtifacts] = useState<PrintArtifactsState | null>(null);
  const [buildError, setBuildError] = useState<string | null>(null);
  const [retryCount, setRetryCount] = useState<number>(0);

  const buildPdfRef = useRef(buildPdfBlob);
  buildPdfRef.current = buildPdfBlob;
  const buildHtmlRef = useRef(buildPrintHtml);
  buildHtmlRef.current = buildPrintHtml;
  const buildCsvRef = useRef(buildCsv);
  buildCsvRef.current = buildCsv;

  useEffect(() => {
    if (!isOpen) return;
    setFeedback(null);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  useEffect(() => {
    if (!isOpen) {
      setArtifacts(null);
      setBuildError(null);
      return;
    }

    let cancelled = false;
    let revoked = false;
    let revokeTimer: number | null = null;
    let builtUrls: { pdfUrl: string; htmlUrl: string; csvUrl: string | null } | null = null;

    async function prepareArtifacts() {
      try {
        setArtifacts(null);
        setBuildError(null);

        const [pdfBlob, htmlString, csvString] = await Promise.all([
          Promise.resolve(buildPdfRef.current()),
          Promise.resolve(buildHtmlRef.current()),
          buildCsvRef.current ? Promise.resolve(buildCsvRef.current()) : Promise.resolve(null),
        ]);

        if (cancelled) return;

        const pdfFile = new File([pdfBlob], `${documentName}.pdf`, {
          type: 'application/pdf',
        });
        const pdfUrl = URL.createObjectURL(pdfBlob);

        const htmlBlob = new Blob([htmlString], { type: 'text/html;charset=utf-8' });
        const htmlUrl = URL.createObjectURL(htmlBlob);

        let csvUrl: string | null = null;
        if (csvString !== null) {
          const csvBlob = new Blob([csvString], { type: 'text/csv;charset=utf-8;' });
          csvUrl = URL.createObjectURL(csvBlob);
        }

        const canShareFiles =
          typeof navigator !== 'undefined' &&
          typeof navigator.share === 'function' &&
          typeof navigator.canShare === 'function' &&
          (() => {
            try {
              return navigator.canShare({ files: [pdfFile] });
            } catch {
              return false;
            }
          })();

        builtUrls = { pdfUrl, htmlUrl, csvUrl };
        setBuildError(null);
        setArtifacts({ pdfFile, pdfUrl, htmlUrl, csvUrl, canShareFiles });
      } catch (err) {
        if (cancelled) return;
        setArtifacts(null);
        setBuildError(
          err instanceof Error
            ? err.message
            : 'No se pudo preparar el archivo PDF o vista de impresión.'
        );
      }
    }

    void prepareArtifacts();

    return () => {
      cancelled = true;
      if (builtUrls && !revoked) {
        revoked = true;
        const { pdfUrl, htmlUrl, csvUrl } = builtUrls;
        revokeTimer = window.setTimeout(() => {
          URL.revokeObjectURL(pdfUrl);
          URL.revokeObjectURL(htmlUrl);
          if (csvUrl) URL.revokeObjectURL(csvUrl);
        }, 45000);
      }
      if (revokeTimer !== null && typeof window === 'undefined') {
        clearTimeout(revokeTimer);
      }
    };
  }, [isOpen, documentName, title, subtitle, retryCount]);

  if (!isOpen) return null;

  if (buildError || !artifacts) {
    return (
      <div
        className="no-print fixed inset-0 z-[60] flex items-stretch justify-center bg-slate-900/80 p-0 sm:items-center sm:p-5"
        role="dialog"
        aria-modal="true"
        aria-label="Error de generación PDF"
        onClick={onClose}
      >
        <div
          className="h-[100dvh] w-screen rounded-none border-0 bg-white p-5 shadow-2xl sm:h-auto sm:max-w-md sm:rounded-xl sm:border sm:border-slate-200"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="flex items-start justify-between gap-2">
            <h2 className="text-sm font-bold text-slate-900">
              {buildError ? 'No se pudo generar el documento PDF' : 'Preparando documento PDF...'}
            </h2>
            <button
              type="button"
              onClick={onClose}
              className="sgm-close-btn"
              aria-label="Cerrar"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          {buildError && (
            <div className="mt-3 space-y-3">
              <p className="rounded border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-900">
                {buildError}
              </p>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setRetryCount((n) => n + 1)}
                  className="rounded-md bg-sky-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-sky-800"
                >
                  Reintentar
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    );
  }

  const handleMobileSharePrint = async () => {
    setFeedback(null);
    if (typeof navigator === 'undefined' || typeof navigator.share !== 'function') {
      setFeedback(
        'Este visor embebido no expone el menú de compartir nativo. Use "Abrir en Navegador del Dispositivo" o "Descargar Archivo PDF".'
      );
      return;
    }

    try {
      if (artifacts.canShareFiles) {
        await navigator.share({
          files: [artifacts.pdfFile],
          title,
          text: `${subtitle} — Documento PDF listo para imprimir o guardar.`,
        });
        return;
      }
      setFeedback(
        'Este navegador embebido restringe el envío directo de archivos PDF. Use "Abrir en Navegador del Dispositivo" o "Descargar Archivo PDF" abajo.'
      );
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') return;
      setFeedback(
        'El visor embebido bloqueó el menú nativo de compartir. Use "Abrir en Navegador del Dispositivo" para abrir las opciones de impresión PDF o impresora externa.'
      );
    }
  };

  const handleDirectPrint = () => {
    setFeedback(null);
    tryNativeWindowPrint(() => {
      setFeedback(
        'La vista previa embebida bloqueó window.print(). Use "Abrir en Navegador del Dispositivo" o "Descargar Archivo PDF" para acceder a la impresora del teléfono.'
      );
    });
  };

  return (
    <div
      className="no-print fixed inset-0 z-[60] flex items-stretch justify-center bg-slate-900/80 p-0 sm:items-center sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-label="Opciones de Impresión Móvil, PDF e Impresora Externa"
      onClick={onClose}
    >
      <div
        className="flex h-[100dvh] w-screen min-w-0 flex-col overflow-hidden rounded-none border-0 bg-white shadow-2xl sm:h-auto sm:max-h-[92vh] sm:max-w-lg sm:rounded-xl sm:border sm:border-slate-200"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 border-b border-slate-200 bg-slate-50 px-4 py-3.5 sm:px-5">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <Smartphone className="h-4 w-4 shrink-0 text-sky-700" />
              <h2 className="text-sm font-bold text-slate-900">
                Imprimir en Dispositivo Móvil / PDF / Impresora
              </h2>
            </div>
            <p className="mt-0.5 truncate text-xs text-slate-600">{title}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="sgm-close-btn"
            aria-label="Cerrar opciones de impresión"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="min-w-0 flex-1 space-y-3 overflow-y-auto overflow-x-hidden p-4 sm:p-5">
          <p className="text-xs leading-relaxed text-slate-600">
            Seleccione cómo desea enviar <span className="font-semibold text-slate-900">{subtitle}</span> al
            gestor de impresión de su teléfono (<strong>Guardar como PDF</strong> o{' '}
            <strong>Impresora Externa Wi-Fi / Bluetooth / USB</strong>):
          </p>

          {feedback && (
            <div className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-2.5 text-xs leading-relaxed text-amber-950">
              {feedback}
            </div>
          )}

          <div className="space-y-2.5">
            {artifacts.canShareFiles && (
              <button
                type="button"
                onClick={handleMobileSharePrint}
                className="flex w-full items-center gap-3 rounded-lg bg-sky-700 px-3.5 py-3 text-left text-white transition-colors hover:bg-sky-800"
              >
                <Share2 className="h-5 w-5 shrink-0" />
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-bold">
                    Enviar al Menú del Teléfono (Imprimir / Compartir PDF)
                  </div>
                  <div className="mt-0.5 text-[11px] text-sky-100">
                    Abre la hoja nativa del móvil para elegir Imprimir, Impresora Externa o Guardar PDF
                  </div>
                </div>
              </button>
            )}

            <a
              href={artifacts.htmlUrl}
              target="_blank"
              rel="noopener noreferrer"
              className={`flex w-full items-center gap-3 rounded-lg px-3.5 py-3 text-left transition-colors ${
                artifacts.canShareFiles
                  ? 'border border-sky-700 bg-sky-50 text-sky-950 hover:bg-sky-100'
                  : 'bg-sky-700 text-white hover:bg-sky-800'
              }`}
            >
              <ExternalLink className="h-5 w-5 shrink-0" />
              <div className="min-w-0 flex-1">
                <div className="text-xs font-bold">
                  Abrir en Navegador del Dispositivo (Buscar Impresora / PDF)
                </div>
                <div
                  className={`mt-0.5 text-[11px] ${
                    artifacts.canShareFiles ? 'text-sky-800' : 'text-sky-100'
                  }`}
                >
                  Sale de la vista embebida y abre el diálogo de impresión del móvil automáticamente
                </div>
              </div>
            </a>

            <a
              href={artifacts.pdfUrl}
              download={`${documentName}.pdf`}
              className="flex w-full items-center gap-3 rounded-lg border border-slate-300 bg-white px-3.5 py-3 text-left text-slate-900 transition-colors hover:border-sky-600 hover:bg-slate-50"
            >
              <Download className="h-5 w-5 shrink-0 text-sky-700" />
              <div className="min-w-0 flex-1">
                <div className="text-xs font-bold">Descargar Archivo PDF ({documentName}.pdf)</div>
                <div className="mt-0.5 text-[11px] text-slate-600">
                  Guarda el PDF en su teléfono para abrirlo con su visor e imprimir en impresora externa
                </div>
              </div>
            </a>

            {artifacts.csvUrl && (
              <a
                href={artifacts.csvUrl}
                download={`${documentName}.csv`}
                className="flex w-full items-center gap-3 rounded-lg border border-emerald-300 bg-emerald-50/70 px-3.5 py-3 text-left text-emerald-950 transition-colors hover:border-emerald-600 hover:bg-emerald-100/70"
              >
                <FileSpreadsheet className="h-5 w-5 shrink-0 text-emerald-700" />
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-bold">
                    Descargar Hoja de Cálculo CSV ({documentName}.csv)
                  </div>
                  <div className="mt-0.5 text-[11px] text-emerald-800">
                    Archivo tabular directo para abrir en Microsoft Excel, Google Sheets o LibreOffice Calc
                  </div>
                </div>
              </a>
            )}

            <button
              type="button"
              onClick={() =>
                openEmailDocumentModal({
                  subject: `${title} — ${documentName}.pdf`,
                  message: `Adjunto se envía el documento "${subtitle}" (${documentName}.pdf) generado desde SGM API 653.`,
                  preselectedDoc: {
                    filename: `${documentName}.pdf`,
                    blob: artifacts.pdfFile,
                    mimeType: 'application/pdf',
                  },
                })
              }
              className="flex w-full items-center gap-3 rounded-lg border border-sky-300 bg-sky-50 px-3.5 py-3 text-left text-sky-950 transition-colors hover:border-sky-600 hover:bg-sky-100"
            >
              <Mail className="h-5 w-5 shrink-0 text-sky-700" />
              <div className="min-w-0 flex-1">
                <div className="text-xs font-bold">
                  Enviar por Correo Electrónico ({documentName}.pdf)
                </div>
                <div className="mt-0.5 text-[11px] text-sky-800">
                  Envía este PDF directamente al email que ingrese
                </div>
              </div>
            </button>

            <button
              type="button"
              onClick={handleDirectPrint}
              className="flex w-full items-center gap-3 rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-left text-slate-800 transition-colors hover:bg-slate-100"
            >
              <Printer className="h-4 w-4 shrink-0 text-slate-600" />
              <div className="min-w-0 flex-1">
                <div className="text-xs font-semibold">Impresión Directa del Navegador</div>
                <div className="text-[11px] text-slate-500">
                  Útil en PC o cuando abre la aplicación directamente en Chrome / Safari
                </div>
              </div>
            </button>
          </div>

          <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-[11px] leading-relaxed text-slate-600">
            <div className="flex items-center gap-1.5 font-bold text-slate-800">
              <FileText className="h-3.5 w-3.5 text-sky-700" />
              Cómo elegir PDF o impresora externa en móvil:
            </div>
            <p className="mt-1">
              Al abrir el menú del sistema, toque la lista superior de impresoras para seleccionar{' '}
              <strong>Guardar como PDF</strong> o <strong>Todas las impresoras</strong> (Wi-Fi,
              Bluetooth o servicio HP / Epson / Brother / Canon).
            </p>
          </div>
        </div>
        <DesignerCredit />
      </div>
    </div>
  );
}
