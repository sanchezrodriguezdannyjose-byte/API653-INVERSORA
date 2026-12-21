import { Component, ErrorInfo, ReactNode } from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  isChunkError: boolean;
  message: string;
}

function isDynamicImportError(message: string): boolean {
  const lower = message.toLowerCase();
  return (
    lower.includes('failed to fetch dynamically imported module') ||
    lower.includes('importing a module script failed') ||
    lower.includes('loading chunk') ||
    lower.includes('error loading dynamically imported module')
  );
}

export class ProcuraErrorBoundary extends Component<Props, State> {
  state: State = {
    hasError: false,
    isChunkError: false,
    message: '',
  };

  static getDerivedStateFromError(error: Error): State {
    const rawMessage = error.message || '';
    if (isDynamicImportError(rawMessage)) {
      return {
        hasError: true,
        isChunkError: true,
        message:
          'No se pudo cargar un módulo actualizado o hubo una interrupción temporal de conexión. Recarga la página para continuar.',
      };
    }

    let readable = rawMessage || 'Error inesperado en sincronización en la nube.';
    try {
      const parsed = JSON.parse(rawMessage) as {
        error?: string;
        operationType?: string;
        path?: string;
      };
      if (parsed && parsed.error) {
        if (parsed.error.toLowerCase().includes('quota exceeded')) {
          readable =
            'Se alcanzó el límite diario gratuito de operaciones en la nube. Intenta nuevamente mañana o revisa el plan de la base de datos.';
        } else if (parsed.error.toLowerCase().includes('permission')) {
          readable = `Acceso denegado en la operación (${parsed.operationType ?? 'lectura/escritura'}). Verifica que tu usuario esté activo y autorizado.`;
        } else {
          readable = parsed.error;
        }
      }
    } catch {
      // Plain error message
    }
    return {
      hasError: true,
      isChunkError: false,
      message: readable,
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('ProcuraErrorBoundary caught:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="mx-auto my-8 max-w-xl rounded-xl border border-rose-200 bg-rose-50 p-6 text-rose-950 shadow-xs">
          <div className="flex items-start gap-3">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-rose-700" />
            <div className="flex-1">
              <h3 className="text-sm font-bold">
                {this.state.isChunkError
                  ? 'Actualización de módulo pendiente'
                  : 'Error de Sincronización en Línea — Procura'}
              </h3>
              <p className="mt-1 text-xs leading-relaxed text-rose-900">
                {this.state.message}
              </p>
              <div className="mt-4 flex flex-wrap gap-2">
                {this.state.isChunkError && (
                  <button
                    type="button"
                    onClick={() => window.location.reload()}
                    className="inline-flex items-center gap-1.5 rounded-md bg-rose-700 px-3 py-1.5 text-xs font-bold text-white hover:bg-rose-800"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    Recargar página
                  </button>
                )}
                <button
                  type="button"
                  onClick={() =>
                    this.setState({ hasError: false, isChunkError: false, message: '' })
                  }
                  className={
                    this.state.isChunkError
                      ? 'inline-flex items-center gap-1.5 rounded-md border border-rose-300 bg-white px-3 py-1.5 text-xs font-bold text-rose-800 hover:bg-rose-100'
                      : 'inline-flex items-center gap-1.5 rounded-md bg-rose-700 px-3 py-1.5 text-xs font-bold text-white hover:bg-rose-800'
                  }
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Reintentar vista
                </button>
              </div>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
