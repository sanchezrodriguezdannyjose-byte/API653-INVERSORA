import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Cloud,
  CloudDrizzle,
  CloudLightning,
  CloudRain,
  CloudSun,
  Droplets,
  Eye,
  Gauge,
  MapPin,
  Moon,
  RefreshCw,
  Sun,
  Thermometer,
  Wind,
} from 'lucide-react';

interface GuatireWeatherData {
  ok: true;
  city: string;
  region: string;
  currentTime: string | null;
  isDaytime: boolean;
  conditionType: string;
  conditionText: string;
  iconBaseUri: string | null;
  temperatureC: number | null;
  feelsLikeC: number | null;
  relativeHumidity: number | null;
  uvIndex: number | null;
  cloudCover: number | null;
  windKmh: number | null;
  windCardinal: string | null;
  precipitationProbPct: number | null;
  pressureMbar: number | null;
  visibilityKm: number | null;
  fetchedAt: string;
  cached: boolean;
}

const WIND_CARDINAL_ES: Record<string, string> = {
  NORTH: 'N',
  NORTH_NORTHEAST: 'NNE',
  NORTHEAST: 'NE',
  EAST_NORTHEAST: 'ENE',
  EAST: 'E',
  EAST_SOUTHEAST: 'ESE',
  SOUTHEAST: 'SE',
  SOUTH_SOUTHEAST: 'SSE',
  SOUTH: 'S',
  SOUTH_SOUTHWEST: 'SSO',
  SOUTHWEST: 'SO',
  WEST_SOUTHWEST: 'OSO',
  WEST: 'O',
  WEST_NORTHWEST: 'ONO',
  NORTHWEST: 'NO',
  NORTH_NORTHWEST: 'NNO',
};

const REFRESH_INTERVAL_MS = 15 * 60 * 1000;

function renderFallbackWeatherIcon(conditionType: string, isDaytime: boolean, className: string) {
  const upper = conditionType.toUpperCase();
  if (upper.includes('THUNDER') || upper.includes('STORM')) {
    return <CloudLightning className={`${className} text-amber-600`} />;
  }
  if (upper.includes('HEAVY_RAIN') || upper.includes('RAIN') || upper.includes('SHOWER')) {
    return <CloudRain className={`${className} text-sky-600`} />;
  }
  if (upper.includes('DRIZZLE')) {
    return <CloudDrizzle className={`${className} text-sky-500`} />;
  }
  if (upper.includes('PARTLY')) {
    return <CloudSun className={`${className} text-amber-500`} />;
  }
  if (upper.includes('CLOUD') || upper.includes('OVERCAST') || upper.includes('FOG')) {
    return <Cloud className={`${className} text-slate-500`} />;
  }
  if (!isDaytime) {
    return <Moon className={`${className} text-indigo-500`} />;
  }
  return <Sun className={`${className} text-amber-500`} />;
}

function formatCaracasTime(iso: string | null): string {
  if (!iso) return '—';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  try {
    return new Intl.DateTimeFormat('es-VE', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
      timeZone: 'America/Caracas',
    }).format(date);
  } catch {
    return date.toLocaleTimeString('es-VE', { hour: '2-digit', minute: '2-digit' });
  }
}

export function GuatireWeatherWidget() {
  const [weather, setWeather] = useState<GuatireWeatherData | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [errorText, setErrorText] = useState<string | null>(null);
  const [iconFailed, setIconFailed] = useState(false);
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const fetchWeather = useCallback(async (force = false) => {
    if (force) {
      setRefreshing(true);
    } else {
      setLoading((prev) => prev);
    }

    try {
      const endpoint = force ? '/api/weather/guatire?refresh=1' : '/api/weather/guatire';
      const res = await fetch(endpoint, { method: 'GET' });
      const payload = (await res.json().catch(() => null)) as
        | GuatireWeatherData
        | { ok?: false; code?: string; error?: string | { status?: string; message?: string } }
        | null;

      const isQuotaError =
        res.status === 429 ||
        (payload !== null &&
          'code' in payload &&
          payload.code === 'QUOTA_EXCEEDED') ||
        (payload !== null &&
          'error' in payload &&
          typeof payload.error === 'object' &&
          payload.error?.status === 'RESOURCE_EXHAUSTED');

      if (isQuotaError) {
        window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
        setErrorText('Cuota excedida');
        return;
      }

      if (!res.ok || !payload || payload.ok !== true) {
        const message =
          payload && 'error' in payload
            ? typeof payload.error === 'string'
              ? payload.error
              : payload.error?.message || 'Clima no disponible'
            : 'Clima no disponible';
        setErrorText(message);
        return;
      }

      setWeather(payload);
      setIconFailed(false);
      setErrorText(null);
    } catch {
      setErrorText('Sin conexión');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void fetchWeather(false);
    const intervalId = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void fetchWeather(false);
      }
    }, REFRESH_INTERVAL_MS);
    return () => window.clearInterval(intervalId);
  }, [fetchWeather]);

  useEffect(() => {
    if (!open) return;
    const handleOutside = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEscape);
    };
  }, [open]);

  if (loading && !weather) {
    return (
      <div
        aria-label="Cargando clima en Guatire"
        className="inline-flex h-[30px] shrink-0 items-center gap-1.5 rounded-md border border-slate-200 bg-slate-50 px-2.5 text-[11px] font-medium text-slate-500"
      >
        <CloudSun className="h-3.5 w-3.5 animate-pulse text-slate-400" />
        <span className="hidden sm:inline">Guatire…</span>
      </div>
    );
  }

  if (!weather) {
    return (
      <button
        type="button"
        onClick={() => void fetchWeather(true)}
        disabled={refreshing}
        title={errorText ? `Clima de Guatire: ${errorText}. Clic para reintentar.` : 'Reintentar clima de Guatire'}
        className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-slate-600 transition-colors hover:border-sky-600 hover:text-sky-700 disabled:opacity-60"
      >
        <RefreshCw className={`h-3 w-3 ${refreshing ? 'animate-spin' : ''}`} />
        <span className="hidden sm:inline">Guatire</span>
      </button>
    );
  }

  const tempLabel = weather.temperatureC !== null ? `${Math.round(weather.temperatureC)}°C` : '—';
  const windDirEs = weather.windCardinal ? WIND_CARDINAL_ES[weather.windCardinal] ?? '' : '';
  const googleIconUrl =
    weather.iconBaseUri && !iconFailed ? `${weather.iconBaseUri}.svg` : null;

  return (
    <div ref={containerRef} className="relative shrink-0">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
        aria-haspopup="dialog"
        title={`Clima actual en ${weather.city}, ${weather.region}: ${tempLabel} · ${weather.conditionText}`}
        className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md border px-2.5 py-1 text-left transition-colors ${
          open
            ? 'border-sky-600 bg-sky-50 text-slate-900'
            : 'border-slate-300 bg-white text-slate-800 hover:border-sky-600 hover:bg-slate-50'
        }`}
      >
        {googleIconUrl ? (
          <img
            src={googleIconUrl}
            alt={weather.conditionText}
            onError={() => setIconFailed(true)}
            className="h-4 w-4 shrink-0 object-contain"
          />
        ) : (
          renderFallbackWeatherIcon(weather.conditionType, weather.isDaytime, 'h-4 w-4 shrink-0')
        )}
        <span className="font-mono text-xs font-bold leading-none text-slate-900 tabular-nums">
          {tempLabel}
        </span>
        <span className="hidden max-w-[130px] truncate text-[11px] font-medium leading-none text-slate-600 xl:inline">
          Guatire · {weather.conditionText}
        </span>
        <span className="hidden text-[11px] font-medium leading-none text-slate-600 sm:inline xl:hidden">
          Guatire
        </span>
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Condiciones atmosféricas en Guatire"
          className="absolute right-0 top-full z-50 mt-2 w-72 rounded-lg border border-slate-200 bg-white p-3.5 shadow-lg"
        >
          <div className="flex items-start justify-between gap-2 border-b border-slate-100 pb-2.5">
            <div className="min-w-0">
              <div className="flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wide text-sky-700">
                <MapPin className="h-3 w-3 shrink-0" />
                <span>{weather.city}, {weather.region}</span>
              </div>
              <div className="mt-1 flex items-center gap-2">
                {googleIconUrl ? (
                  <img
                    src={googleIconUrl}
                    alt={weather.conditionText}
                    onError={() => setIconFailed(true)}
                    className="h-8 w-8 shrink-0 object-contain"
                  />
                ) : (
                  renderFallbackWeatherIcon(
                    weather.conditionType,
                    weather.isDaytime,
                    'h-7 w-7 shrink-0'
                  )
                )}
                <div className="min-w-0">
                  <div className="font-mono text-xl font-bold leading-none text-slate-900 tabular-nums">
                    {tempLabel}
                  </div>
                  <div className="mt-0.5 truncate text-xs font-medium text-slate-600">
                    {weather.conditionText}
                  </div>
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={() => void fetchWeather(true)}
              disabled={refreshing}
              title="Actualizar condiciones meteorológicas"
              className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-slate-200 bg-white text-slate-600 transition-colors hover:border-sky-600 hover:text-sky-700 disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
            </button>
          </div>

          <div className="mt-2.5 grid grid-cols-2 gap-2 text-[11px]">
            <div className="flex items-center gap-1.5 rounded border border-slate-100 bg-slate-50 px-2 py-1.5">
              <Thermometer className="h-3.5 w-3.5 shrink-0 text-amber-600" />
              <div>
                <div className="text-[10px] text-slate-500">Sensación</div>
                <div className="font-mono font-bold text-slate-800 tabular-nums">
                  {weather.feelsLikeC !== null ? `${Math.round(weather.feelsLikeC)}°C` : '—'}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-1.5 rounded border border-slate-100 bg-slate-50 px-2 py-1.5">
              <Droplets className="h-3.5 w-3.5 shrink-0 text-sky-600" />
              <div>
                <div className="text-[10px] text-slate-500">Humedad</div>
                <div className="font-mono font-bold text-slate-800 tabular-nums">
                  {weather.relativeHumidity !== null ? `${weather.relativeHumidity}%` : '—'}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-1.5 rounded border border-slate-100 bg-slate-50 px-2 py-1.5">
              <Wind className="h-3.5 w-3.5 shrink-0 text-teal-600" />
              <div>
                <div className="text-[10px] text-slate-500">Viento</div>
                <div className="font-mono font-bold text-slate-800 tabular-nums">
                  {weather.windKmh !== null
                    ? `${weather.windKmh} km/h${windDirEs ? ` ${windDirEs}` : ''}`
                    : '—'}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-1.5 rounded border border-slate-100 bg-slate-50 px-2 py-1.5">
              <CloudRain className="h-3.5 w-3.5 shrink-0 text-blue-600" />
              <div>
                <div className="text-[10px] text-slate-500">Prob. Lluvia</div>
                <div className="font-mono font-bold text-slate-800 tabular-nums">
                  {weather.precipitationProbPct !== null
                    ? `${weather.precipitationProbPct}%`
                    : '—'}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-1.5 rounded border border-slate-100 bg-slate-50 px-2 py-1.5">
              <Gauge className="h-3.5 w-3.5 shrink-0 text-slate-600" />
              <div>
                <div className="text-[10px] text-slate-500">Presión</div>
                <div className="font-mono font-bold text-slate-800 tabular-nums">
                  {weather.pressureMbar !== null ? `${weather.pressureMbar} hPa` : '—'}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-1.5 rounded border border-slate-100 bg-slate-50 px-2 py-1.5">
              <Eye className="h-3.5 w-3.5 shrink-0 text-slate-600" />
              <div>
                <div className="text-[10px] text-slate-500">Visibilidad</div>
                <div className="font-mono font-bold text-slate-800 tabular-nums">
                  {weather.visibilityKm !== null ? `${weather.visibilityKm} km` : '—'}
                </div>
              </div>
            </div>
          </div>

          <div className="mt-2.5 flex items-center justify-between border-t border-slate-100 pt-2 text-[10px] text-slate-500">
            <span>
              UV: <strong className="font-mono text-slate-700">{weather.uvIndex ?? '—'}</strong> ·
              Nubes: <strong className="font-mono text-slate-700">{weather.cloudCover ?? '—'}%</strong>
            </span>
            <span className="font-mono tabular-nums">{formatCaracasTime(weather.currentTime)}</span>
          </div>
          <div className="mt-1 flex items-center justify-between text-[10px] text-slate-400">
            <span>Fuente: Google Weather API</span>
            {errorText && <span className="font-medium text-amber-700">{errorText}</span>}
          </div>
        </div>
      )}
    </div>
  );
}
