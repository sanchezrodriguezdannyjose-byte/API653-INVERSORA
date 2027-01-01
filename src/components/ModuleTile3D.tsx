import { MouseEvent, ReactNode, useEffect, useRef, useState } from 'react';

export interface ModuleThemePalette {
  surfaceGradient: string;
  slabBg: string;
  slabBorder: string;
  borderIdle: string;
  borderHover: string;
  prismGradient: string;
  prismShadow: string;
  accentHex: string;
  glowRgba: string;
  metaTextClass: string;
  tagLabel: string;
}

const MODULE_PALETTES: Record<string, ModuleThemePalette> = {
  tanques: {
    surfaceGradient: 'from-slate-900 via-sky-950 to-slate-950',
    slabBg: 'bg-sky-700',
    slabBorder: 'border-sky-500/70',
    borderIdle: 'border-sky-500/40',
    borderHover: 'group-hover:border-sky-300',
    prismGradient: 'from-sky-400 to-blue-600',
    prismShadow: 'shadow-[0_10px_22px_-4px_rgba(14,165,233,0.65)]',
    accentHex: '#38bdf8',
    glowRgba: 'rgba(56, 189, 248, 0.28)',
    metaTextClass: 'text-sky-300',
    tagLabel: 'ACTIVOS',
  },
  programa: {
    surfaceGradient: 'from-slate-900 via-indigo-950 to-slate-950',
    slabBg: 'bg-indigo-700',
    slabBorder: 'border-indigo-500/70',
    borderIdle: 'border-indigo-500/40',
    borderHover: 'group-hover:border-indigo-300',
    prismGradient: 'from-indigo-400 to-violet-600',
    prismShadow: 'shadow-[0_10px_22px_-4px_rgba(99,102,241,0.65)]',
    accentHex: '#818cf8',
    glowRgba: 'rgba(129, 140, 248, 0.28)',
    metaTextClass: 'text-indigo-300',
    tagLabel: 'RUTAS',
  },
  planificacion: {
    surfaceGradient: 'from-slate-900 via-emerald-950 to-slate-950',
    slabBg: 'bg-emerald-700',
    slabBorder: 'border-emerald-500/70',
    borderIdle: 'border-emerald-500/40',
    borderHover: 'group-hover:border-emerald-300',
    prismGradient: 'from-emerald-400 to-teal-600',
    prismShadow: 'shadow-[0_10px_22px_-4px_rgba(16,185,129,0.65)]',
    accentHex: '#34d399',
    glowRgba: 'rgba(52, 211, 153, 0.28)',
    metaTextClass: 'text-emerald-300',
    tagLabel: 'CRONOGRAMA',
  },
  ordenes_trabajo: {
    surfaceGradient: 'from-slate-900 via-teal-950 to-slate-950',
    slabBg: 'bg-teal-700',
    slabBorder: 'border-teal-500/70',
    borderIdle: 'border-teal-500/40',
    borderHover: 'group-hover:border-teal-300',
    prismGradient: 'from-teal-400 to-cyan-600',
    prismShadow: 'shadow-[0_10px_22px_-4px_rgba(20,184,166,0.65)]',
    accentHex: '#2dd4bf',
    glowRgba: 'rgba(45, 212, 191, 0.28)',
    metaTextClass: 'text-teal-300',
    tagLabel: 'CAMPO OT',
  },
  gestion_procura: {
    surfaceGradient: 'from-slate-900 via-amber-950 to-slate-950',
    slabBg: 'bg-amber-700',
    slabBorder: 'border-amber-500/70',
    borderIdle: 'border-amber-500/45',
    borderHover: 'group-hover:border-amber-300',
    prismGradient: 'from-amber-400 to-orange-600',
    prismShadow: 'shadow-[0_10px_22px_-4px_rgba(245,158,11,0.65)]',
    accentHex: '#fbbf24',
    glowRgba: 'rgba(251, 191, 36, 0.28)',
    metaTextClass: 'text-amber-300',
    tagLabel: 'PROCURA',
  },
  revision_plan_procura: {
    surfaceGradient: 'from-slate-900 via-sky-950 to-emerald-950',
    slabBg: 'bg-[#0F3D56]',
    slabBorder: 'border-emerald-400/70',
    borderIdle: 'border-emerald-400/45',
    borderHover: 'group-hover:border-emerald-200',
    prismGradient: 'from-sky-400 to-emerald-500',
    prismShadow: 'shadow-[0_10px_22px_-4px_rgba(16,185,129,0.55)]',
    accentHex: '#34d399',
    glowRgba: 'rgba(52, 211, 153, 0.30)',
    metaTextClass: 'text-emerald-200',
    tagLabel: 'PLAN · PROCURA',
  },
  personal: {
    surfaceGradient: 'from-slate-900 via-violet-950 to-slate-950',
    slabBg: 'bg-violet-700',
    slabBorder: 'border-violet-500/70',
    borderIdle: 'border-violet-500/40',
    borderHover: 'group-hover:border-violet-300',
    prismGradient: 'from-violet-400 to-purple-600',
    prismShadow: 'shadow-[0_10px_22px_-4px_rgba(139,92,246,0.65)]',
    accentHex: '#a78bfa',
    glowRgba: 'rgba(167, 139, 250, 0.28)',
    metaTextClass: 'text-violet-300',
    tagLabel: 'PERSONAL · HH',
  },
  indicadores: {
    surfaceGradient: 'from-slate-900 via-rose-950 to-slate-950',
    slabBg: 'bg-rose-700',
    slabBorder: 'border-rose-500/70',
    borderIdle: 'border-rose-500/45',
    borderHover: 'group-hover:border-rose-300',
    prismGradient: 'from-rose-400 to-red-600',
    prismShadow: 'shadow-[0_10px_22px_-4px_rgba(244,63,94,0.65)]',
    accentHex: '#fb7185',
    glowRgba: 'rgba(251, 113, 133, 0.28)',
    metaTextClass: 'text-rose-300',
    tagLabel: 'KPIs',
  },
  seguimiento: {
    surfaceGradient: 'from-slate-900 via-emerald-950 to-slate-950',
    slabBg: 'bg-green-700',
    slabBorder: 'border-emerald-500/70',
    borderIdle: 'border-emerald-500/45',
    borderHover: 'group-hover:border-emerald-300',
    prismGradient: 'from-green-400 to-emerald-600',
    prismShadow: 'shadow-[0_10px_22px_-4px_rgba(34,197,94,0.65)]',
    accentHex: '#4ade80',
    glowRgba: 'rgba(74, 222, 128, 0.28)',
    metaTextClass: 'text-emerald-300',
    tagLabel: 'AVANCE',
  },
  formatos: {
    surfaceGradient: 'from-slate-900 via-cyan-950 to-slate-950',
    slabBg: 'bg-cyan-700',
    slabBorder: 'border-cyan-500/70',
    borderIdle: 'border-cyan-500/40',
    borderHover: 'group-hover:border-cyan-300',
    prismGradient: 'from-cyan-400 to-blue-600',
    prismShadow: 'shadow-[0_10px_22px_-4px_rgba(6,182,212,0.65)]',
    accentHex: '#22d3ee',
    glowRgba: 'rgba(34, 211, 238, 0.28)',
    metaTextClass: 'text-cyan-300',
    tagLabel: 'API 653 · FMT',
  },
  manual_integral: {
    surfaceGradient: 'from-slate-900 via-indigo-950 to-slate-950',
    slabBg: 'bg-indigo-700',
    slabBorder: 'border-indigo-400/70',
    borderIdle: 'border-indigo-400/45',
    borderHover: 'group-hover:border-indigo-300',
    prismGradient: 'from-indigo-400 to-blue-600',
    prismShadow: 'shadow-[0_10px_22px_-4px_rgba(99,102,241,0.65)]',
    accentHex: '#818cf8',
    glowRgba: 'rgba(129, 140, 248, 0.28)',
    metaTextClass: 'text-indigo-300',
    tagLabel: 'ISO 9001',
  },
  pareto_analisis: {
    surfaceGradient: 'from-slate-900 via-amber-950 to-slate-950',
    slabBg: 'bg-amber-600',
    slabBorder: 'border-amber-400/70',
    borderIdle: 'border-amber-400/45',
    borderHover: 'group-hover:border-amber-300',
    prismGradient: 'from-amber-400 to-rose-600',
    prismShadow: 'shadow-[0_10px_22px_-4px_rgba(245,158,11,0.65)]',
    accentHex: '#fcd34d',
    glowRgba: 'rgba(252, 211, 77, 0.28)',
    metaTextClass: 'text-amber-300',
    tagLabel: '80 / 20',
  },
  automatizacion_scada: {
    surfaceGradient: 'from-slate-900 via-cyan-950 to-blue-950',
    slabBg: 'bg-cyan-600',
    slabBorder: 'border-cyan-400/70',
    borderIdle: 'border-cyan-400/50',
    borderHover: 'group-hover:border-cyan-200',
    prismGradient: 'from-cyan-400 to-blue-600',
    prismShadow: 'shadow-[0_10px_22px_-4px_rgba(34,211,238,0.7)]',
    accentHex: '#22d3ee',
    glowRgba: 'rgba(34, 211, 238, 0.34)',
    metaTextClass: 'text-cyan-300',
    tagLabel: 'SCADA / PLC',
  },
  siaho: {
    surfaceGradient: 'from-slate-900 via-emerald-950 to-teal-950',
    slabBg: 'bg-emerald-700',
    slabBorder: 'border-emerald-400/70',
    borderIdle: 'border-emerald-400/50',
    borderHover: 'group-hover:border-emerald-200',
    prismGradient: 'from-emerald-400 to-teal-600',
    prismShadow: 'shadow-[0_10px_22px_-4px_rgba(16,185,129,0.7)]',
    accentHex: '#34d399',
    glowRgba: 'rgba(52, 211, 153, 0.32)',
    metaTextClass: 'text-emerald-300',
    tagLabel: 'SIAHO · EPP',
  },
  archivador_registro: {
    surfaceGradient: 'from-slate-900 via-sky-950 to-indigo-950',
    slabBg: 'bg-sky-700',
    slabBorder: 'border-sky-400/70',
    borderIdle: 'border-sky-400/50',
    borderHover: 'group-hover:border-sky-200',
    prismGradient: 'from-sky-400 to-indigo-600',
    prismShadow: 'shadow-[0_10px_22px_-4px_rgba(56,189,248,0.7)]',
    accentHex: '#38bdf8',
    glowRgba: 'rgba(56, 189, 248, 0.34)',
    metaTextClass: 'text-sky-300',
    tagLabel: 'REGISTRO · NUBE',
  },
  centro_documental: {
    surfaceGradient: 'from-slate-900 via-rose-950 to-blue-950',
    slabBg: 'bg-rose-800',
    slabBorder: 'border-rose-400/70',
    borderIdle: 'border-rose-400/50',
    borderHover: 'group-hover:border-rose-200',
    prismGradient: 'from-rose-400 to-blue-600',
    prismShadow: 'shadow-[0_10px_22px_-4px_rgba(244,63,94,0.65)]',
    accentHex: '#fb7185',
    glowRgba: 'rgba(244, 63, 94, 0.34)',
    metaTextClass: 'text-rose-200',
    tagLabel: 'PDF · WORD',
  },
  testigos_valuacion: {
    surfaceGradient: 'from-slate-900 via-blue-950 to-slate-950',
    slabBg: 'bg-blue-800',
    slabBorder: 'border-blue-400/70',
    borderIdle: 'border-blue-400/50',
    borderHover: 'group-hover:border-blue-200',
    prismGradient: 'from-blue-400 to-sky-700',
    prismShadow: 'shadow-[0_10px_22px_-4px_rgba(37,99,235,0.65)]',
    accentHex: '#60a5fa',
    glowRgba: 'rgba(96, 165, 250, 0.32)',
    metaTextClass: 'text-blue-300',
    tagLabel: 'DOCX · PDVSA',
  },
  libro_obras: {
    surfaceGradient: 'from-slate-900 via-slate-800 to-stone-950',
    slabBg: 'bg-slate-700',
    slabBorder: 'border-stone-400/70',
    borderIdle: 'border-stone-400/45',
    borderHover: 'group-hover:border-stone-200',
    prismGradient: 'from-stone-300 to-slate-600',
    prismShadow: 'shadow-[0_10px_22px_-4px_rgba(148,163,184,0.55)]',
    accentHex: '#e2e8f0',
    glowRgba: 'rgba(226, 232, 240, 0.28)',
    metaTextClass: 'text-stone-200',
    tagLabel: 'CIV · PDF/DOCX',
  },
  calculo_limpieza: {
    surfaceGradient: 'from-slate-900 via-cyan-950 to-slate-950',
    slabBg: 'bg-[#0F3D56]',
    slabBorder: 'border-sky-400/70',
    borderIdle: 'border-sky-400/50',
    borderHover: 'group-hover:border-sky-200',
    prismGradient: 'from-sky-400 to-cyan-700',
    prismShadow: 'shadow-[0_10px_22px_-4px_rgba(14,165,233,0.65)]',
    accentHex: '#38bdf8',
    glowRgba: 'rgba(56, 189, 248, 0.34)',
    metaTextClass: 'text-sky-300',
    tagLabel: 'API 650 · PDF/SVG',
  },
  avance_fibra: {
    surfaceGradient: 'from-slate-900 via-emerald-950 to-slate-950',
    slabBg: 'bg-emerald-800',
    slabBorder: 'border-emerald-400/75',
    borderIdle: 'border-emerald-400/50',
    borderHover: 'group-hover:border-emerald-200',
    prismGradient: 'from-emerald-400 to-teal-700',
    prismShadow: 'shadow-[0_10px_22px_-4px_rgba(16,185,129,0.52)]',
    accentHex: '#34d399',
    glowRgba: 'rgba(52, 211, 153, 0.30)',
    metaTextClass: 'text-emerald-200',
    tagLabel: 'T23-01 · PNG/PDF',
  },
  tornilleria_torque: {
    surfaceGradient: 'from-slate-900 via-sky-950 to-slate-950',
    slabBg: 'bg-[#0F3D56]',
    slabBorder: 'border-sky-400/75',
    borderIdle: 'border-sky-400/50',
    borderHover: 'group-hover:border-sky-200',
    prismGradient: 'from-sky-400 to-blue-700',
    prismShadow: 'shadow-[0_10px_22px_-4px_rgba(2,132,199,0.55)]',
    accentHex: '#38bdf8',
    glowRgba: 'rgba(56, 189, 248, 0.30)',
    metaTextClass: 'text-sky-200',
    tagLabel: 'PCC-1 · API 650/653',
  },
  catalogo_valvulas_bridas: {
    surfaceGradient: 'from-slate-900 via-slate-800 to-cyan-950',
    slabBg: 'bg-[#0F3D56]',
    slabBorder: 'border-amber-400/75',
    borderIdle: 'border-amber-400/45',
    borderHover: 'group-hover:border-amber-200',
    prismGradient: 'from-amber-400 to-sky-700',
    prismShadow: 'shadow-[0_10px_22px_-4px_rgba(217,119,6,0.45)]',
    accentHex: '#fbbf24',
    glowRgba: 'rgba(251, 191, 36, 0.28)',
    metaTextClass: 'text-amber-200',
    tagLabel: '6.3–6.7 · BOM/RFQ',
  },
  cierre_t2307: {
    surfaceGradient: 'from-slate-900 via-teal-950 to-slate-950',
    slabBg: 'bg-[#0F3D56]',
    slabBorder: 'border-emerald-400/75',
    borderIdle: 'border-emerald-400/50',
    borderHover: 'group-hover:border-emerald-200',
    prismGradient: 'from-emerald-400 to-sky-600',
    prismShadow: 'shadow-[0_10px_22px_-4px_rgba(16,185,129,0.52)]',
    accentHex: '#34d399',
    glowRgba: 'rgba(52, 211, 153, 0.30)',
    metaTextClass: 'text-emerald-200',
    tagLabel: '17/12 · PDF/MP4 HD',
  },
  minuta_t2301: {
    surfaceGradient: 'from-slate-900 via-blue-950 to-amber-950',
    slabBg: 'bg-[#0F375F]',
    slabBorder: 'border-amber-400/75',
    borderIdle: 'border-sky-400/50',
    borderHover: 'group-hover:border-amber-200',
    prismGradient: 'from-sky-400 to-amber-500',
    prismShadow: 'shadow-[0_10px_22px_-4px_rgba(245,158,11,0.45)]',
    accentHex: '#fbbf24',
    glowRgba: 'rgba(251, 191, 36, 0.28)',
    metaTextClass: 'text-amber-200',
    tagLabel: 'T23-01 · 6.17.1',
  },
  calibracion_tanques: {
    surfaceGradient: 'from-slate-900 via-cyan-950 to-indigo-950',
    slabBg: 'bg-[#0F375F]',
    slabBorder: 'border-cyan-300/75',
    borderIdle: 'border-cyan-400/50',
    borderHover: 'group-hover:border-cyan-200',
    prismGradient: 'from-cyan-400 to-sky-600',
    prismShadow: 'shadow-[0_10px_22px_-4px_rgba(34,211,238,0.45)]',
    accentHex: '#22d3ee',
    glowRgba: 'rgba(34, 211, 238, 0.28)',
    metaTextClass: 'text-cyan-200',
    tagLabel: 'ISO 7507 · FO-CT-03',
  },
  valuaciones_t2301: {
    surfaceGradient: 'from-slate-900 via-emerald-950 to-sky-950',
    slabBg: 'bg-[#0F375F]',
    slabBorder: 'border-emerald-300/75',
    borderIdle: 'border-emerald-400/50',
    borderHover: 'group-hover:border-emerald-200',
    prismGradient: 'from-emerald-400 to-sky-600',
    prismShadow: 'shadow-[0_10px_22px_-4px_rgba(52,211,153,0.45)]',
    accentHex: '#34d399',
    glowRgba: 'rgba(52, 211, 153, 0.28)',
    metaTextClass: 'text-emerald-200',
    tagLabel: 'T23-01 · GTEC Rev.4',
  },
  inicio_api653: {
    surfaceGradient: 'from-slate-900 via-sky-950 to-slate-950',
    slabBg: 'bg-[#0F375F]',
    slabBorder: 'border-amber-400/75',
    borderIdle: 'border-amber-400/50',
    borderHover: 'group-hover:border-amber-200',
    prismGradient: 'from-amber-400 to-sky-600',
    prismShadow: 'shadow-[0_10px_22px_-4px_rgba(245,158,11,0.52)]',
    accentHex: '#fbbf24',
    glowRgba: 'rgba(251, 191, 36, 0.28)',
    metaTextClass: 'text-amber-200',
    tagLabel: 'API 653 · 8 Tanques',
  },
  enciclopedia_api653: {
    surfaceGradient: 'from-slate-900 via-sky-950 to-indigo-950',
    slabBg: 'bg-sky-700',
    slabBorder: 'border-sky-300/80',
    borderIdle: 'border-sky-400/55',
    borderHover: 'group-hover:border-sky-200',
    prismGradient: 'from-sky-400 to-indigo-500',
    prismShadow: 'shadow-[0_10px_22px_-4px_rgba(14,165,233,0.52)]',
    accentHex: '#38bdf8',
    glowRgba: 'rgba(56, 189, 248, 0.30)',
    metaTextClass: 'text-sky-200',
    tagLabel: 'Compendio API 653',
  },
  suite_api651_653: {
    surfaceGradient: 'from-slate-950 via-teal-950 to-sky-950',
    slabBg: 'bg-teal-700',
    slabBorder: 'border-teal-300/80',
    borderIdle: 'border-teal-400/55',
    borderHover: 'group-hover:border-teal-200',
    prismGradient: 'from-teal-400 to-sky-500',
    prismShadow: 'shadow-[0_10px_22px_-4px_rgba(20,184,166,0.52)]',
    accentHex: '#2dd4bf',
    glowRgba: 'rgba(45, 212, 191, 0.30)',
    metaTextClass: 'text-teal-200',
    tagLabel: 'API 651 · Rayos · C.2',
  },
  auditoria_tpm: {
    surfaceGradient: 'from-slate-900 via-indigo-950 to-slate-950',
    slabBg: 'bg-indigo-700',
    slabBorder: 'border-amber-400/70',
    borderIdle: 'border-amber-400/50',
    borderHover: 'group-hover:border-amber-200',
    prismGradient: 'from-amber-400 to-indigo-600',
    prismShadow: 'shadow-[0_10px_22px_-4px_rgba(245,158,11,0.65)]',
    accentHex: '#fbbf24',
    glowRgba: 'rgba(251, 191, 36, 0.32)',
    metaTextClass: 'text-amber-300',
    tagLabel: 'IATF · 7 PRUEBAS',
  },
  calculadora_api653: {
    surfaceGradient: 'from-slate-900 via-sky-950 to-slate-950',
    slabBg: 'bg-sky-700',
    slabBorder: 'border-sky-400/70',
    borderIdle: 'border-sky-400/50',
    borderHover: 'group-hover:border-sky-200',
    prismGradient: 'from-sky-400 to-indigo-600',
    prismShadow: 'shadow-[0_10px_22px_-4px_rgba(56,189,248,0.65)]',
    accentHex: '#38bdf8',
    glowRgba: 'rgba(56, 189, 248, 0.32)',
    metaTextClass: 'text-sky-300',
    tagLabel: 'INGENIERÍA',
  },
  visor_3d_2d: {
    surfaceGradient: 'from-slate-900 via-cyan-950 to-slate-950',
    slabBg: 'bg-cyan-700',
    slabBorder: 'border-cyan-400/70',
    borderIdle: 'border-cyan-400/50',
    borderHover: 'group-hover:border-cyan-200',
    prismGradient: 'from-cyan-400 to-sky-600',
    prismShadow: 'shadow-[0_10px_22px_-4px_rgba(34,211,238,0.65)]',
    accentHex: '#22d3ee',
    glowRgba: 'rgba(34, 211, 238, 0.32)',
    metaTextClass: 'text-cyan-300',
    tagLabel: 'VISUALIZACIÓN',
  },
  pdf_semanal: {
    surfaceGradient: 'from-slate-900 via-emerald-950 to-slate-950',
    slabBg: 'bg-emerald-700',
    slabBorder: 'border-emerald-400/70',
    borderIdle: 'border-emerald-400/50',
    borderHover: 'group-hover:border-emerald-200',
    prismGradient: 'from-emerald-400 to-teal-600',
    prismShadow: 'shadow-[0_10px_22px_-4px_rgba(16,185,129,0.65)]',
    accentHex: '#34d399',
    glowRgba: 'rgba(52, 211, 153, 0.32)',
    metaTextClass: 'text-emerald-300',
    tagLabel: 'REPORTE SEMANAL',
  },
  exportar_imprimir: {
    surfaceGradient: 'from-slate-900 via-blue-950 to-slate-950',
    slabBg: 'bg-blue-700',
    slabBorder: 'border-blue-400/70',
    borderIdle: 'border-blue-400/50',
    borderHover: 'group-hover:border-blue-200',
    prismGradient: 'from-blue-400 to-sky-600',
    prismShadow: 'shadow-[0_10px_22px_-4px_rgba(59,130,246,0.65)]',
    accentHex: '#60a5fa',
    glowRgba: 'rgba(96, 165, 250, 0.32)',
    metaTextClass: 'text-blue-300',
    tagLabel: 'IMPRESIÓN / PDF',
  },
  documentos_pdf: {
    surfaceGradient: 'from-slate-900 via-indigo-950 to-slate-950',
    slabBg: 'bg-indigo-700',
    slabBorder: 'border-indigo-400/70',
    borderIdle: 'border-indigo-400/50',
    borderHover: 'group-hover:border-indigo-200',
    prismGradient: 'from-indigo-400 to-blue-600',
    prismShadow: 'shadow-[0_10px_22px_-4px_rgba(99,102,241,0.65)]',
    accentHex: '#818cf8',
    glowRgba: 'rgba(129, 140, 248, 0.32)',
    metaTextClass: 'text-indigo-300',
    tagLabel: 'BIBLIOTECA PDF',
  },
  tablero_ejecutivo: {
    surfaceGradient: 'from-slate-900 via-sky-950 to-slate-950',
    slabBg: 'bg-sky-700',
    slabBorder: 'border-sky-400/70',
    borderIdle: 'border-sky-400/50',
    borderHover: 'group-hover:border-sky-200',
    prismGradient: 'from-sky-400 to-blue-700',
    prismShadow: 'shadow-[0_10px_22px_-4px_rgba(14,165,233,0.7)]',
    accentHex: '#38bdf8',
    glowRgba: 'rgba(56, 189, 248, 0.34)',
    metaTextClass: 'text-sky-300',
    tagLabel: 'MANDO · SALUD',
  },
  iniciar_programa: {
    surfaceGradient: 'from-slate-900 via-emerald-950 to-slate-950',
    slabBg: 'bg-emerald-700',
    slabBorder: 'border-emerald-400/70',
    borderIdle: 'border-emerald-400/50',
    borderHover: 'group-hover:border-emerald-200',
    prismGradient: 'from-emerald-400 to-green-600',
    prismShadow: 'shadow-[0_10px_22px_-4px_rgba(16,185,129,0.7)]',
    accentHex: '#34d399',
    glowRgba: 'rgba(52, 211, 153, 0.34)',
    metaTextClass: 'text-emerald-300',
    tagLabel: 'CICLO 55D',
  },
  ejecucion_guiada: {
    surfaceGradient: 'from-slate-900 via-blue-950 to-slate-950',
    slabBg: 'bg-blue-700',
    slabBorder: 'border-blue-400/70',
    borderIdle: 'border-blue-400/50',
    borderHover: 'group-hover:border-blue-200',
    prismGradient: 'from-sky-400 to-blue-600',
    prismShadow: 'shadow-[0_10px_22px_-4px_rgba(37,99,235,0.7)]',
    accentHex: '#60a5fa',
    glowRgba: 'rgba(96, 165, 250, 0.34)',
    metaTextClass: 'text-sky-300',
    tagLabel: 'PASO A PASO',
  },
  usuario_notificaciones: {
    surfaceGradient: 'from-slate-900 via-violet-950 to-slate-950',
    slabBg: 'bg-violet-700',
    slabBorder: 'border-violet-400/70',
    borderIdle: 'border-violet-400/50',
    borderHover: 'group-hover:border-violet-200',
    prismGradient: 'from-violet-400 to-indigo-600',
    prismShadow: 'shadow-[0_10px_22px_-4px_rgba(139,92,246,0.65)]',
    accentHex: '#a78bfa',
    glowRgba: 'rgba(167, 139, 250, 0.32)',
    metaTextClass: 'text-violet-300',
    tagLabel: 'PERFIL · OT',
  },
  qr_equipo_ot: {
    surfaceGradient: 'from-slate-900 via-sky-950 to-indigo-950',
    slabBg: 'bg-sky-700',
    slabBorder: 'border-sky-400/70',
    borderIdle: 'border-sky-400/50',
    borderHover: 'group-hover:border-sky-200',
    prismGradient: 'from-sky-400 to-cyan-600',
    prismShadow: 'shadow-[0_10px_22px_-4px_rgba(14,165,233,0.65)]',
    accentHex: '#38bdf8',
    glowRgba: 'rgba(56, 189, 248, 0.3)',
    metaTextClass: 'text-sky-300',
    tagLabel: 'EMITIR QR',
  },
  escanear_qr: {
    surfaceGradient: 'from-slate-900 via-teal-950 to-emerald-950',
    slabBg: 'bg-teal-700',
    slabBorder: 'border-teal-400/70',
    borderIdle: 'border-teal-400/50',
    borderHover: 'group-hover:border-teal-200',
    prismGradient: 'from-emerald-400 to-teal-600',
    prismShadow: 'shadow-[0_10px_22px_-4px_rgba(20,184,166,0.65)]',
    accentHex: '#2dd4bf',
    glowRgba: 'rgba(45, 212, 191, 0.3)',
    metaTextClass: 'text-teal-300',
    tagLabel: 'ESCÁNER QR',
  },
  alertas_48h: {
    surfaceGradient: 'from-slate-900 via-rose-950 to-slate-950',
    slabBg: 'bg-rose-700',
    slabBorder: 'border-rose-400/70',
    borderIdle: 'border-rose-400/50',
    borderHover: 'group-hover:border-rose-200',
    prismGradient: 'from-rose-400 to-amber-600',
    prismShadow: 'shadow-[0_10px_22px_-4px_rgba(244,63,94,0.7)]',
    accentHex: '#fb7185',
    glowRgba: 'rgba(251, 113, 133, 0.34)',
    metaTextClass: 'text-rose-300',
    tagLabel: 'ALERTAS <48H',
  },
  progreso_tanques: {
    surfaceGradient: 'from-slate-900 via-cyan-950 to-blue-950',
    slabBg: 'bg-cyan-700',
    slabBorder: 'border-cyan-400/70',
    borderIdle: 'border-cyan-400/50',
    borderHover: 'group-hover:border-cyan-200',
    prismGradient: 'from-cyan-400 to-blue-600',
    prismShadow: 'shadow-[0_10px_22px_-4px_rgba(34,211,238,0.65)]',
    accentHex: '#22d3ee',
    glowRgba: 'rgba(34, 211, 238, 0.32)',
    metaTextClass: 'text-cyan-300',
    tagLabel: 'AVANCE %',
  },
  telemetria_horizontes: {
    surfaceGradient: 'from-slate-900 via-indigo-950 to-violet-950',
    slabBg: 'bg-indigo-700',
    slabBorder: 'border-indigo-400/70',
    borderIdle: 'border-indigo-400/50',
    borderHover: 'group-hover:border-indigo-200',
    prismGradient: 'from-indigo-400 to-purple-600',
    prismShadow: 'shadow-[0_10px_22px_-4px_rgba(99,102,241,0.65)]',
    accentHex: '#818cf8',
    glowRgba: 'rgba(129, 140, 248, 0.32)',
    metaTextClass: 'text-indigo-300',
    tagLabel: 'HORIZONTES',
  },
  ayuda_tutorial: {
    surfaceGradient: 'from-slate-900 via-indigo-950 to-slate-950',
    slabBg: 'bg-indigo-700',
    slabBorder: 'border-indigo-400/70',
    borderIdle: 'border-indigo-400/50',
    borderHover: 'group-hover:border-indigo-200',
    prismGradient: 'from-indigo-400 to-sky-600',
    prismShadow: 'shadow-[0_10px_22px_-4px_rgba(99,102,241,0.65)]',
    accentHex: '#818cf8',
    glowRgba: 'rgba(129, 140, 248, 0.3)',
    metaTextClass: 'text-indigo-300',
    tagLabel: 'GUÍA · AYUDA',
  },
};

const DEFAULT_PALETTE = MODULE_PALETTES.tanques;

interface ModuleTile3DProps {
  id: string;
  title: string;
  subtitle: string;
  meta: string;
  icon: ReactNode;
  badgeCount?: number;
  badgeLabel?: string;
  isRedBadge?: boolean;
  onActivate: () => void;
}

export function ModuleTile3D({
  id,
  title,
  subtitle,
  meta,
  icon,
  badgeCount,
  badgeLabel,
  isRedBadge,
  onActivate,
}: ModuleTile3DProps) {
  const palette = MODULE_PALETTES[id] ?? DEFAULT_PALETTE;
  const [tilt, setTilt] = useState<{ rx: number; ry: number; lx: number; ly: number }>({
    rx: 3,
    ry: -3,
    lx: 50,
    ly: 25,
  });
  const [isHovered, setIsHovered] = useState(false);
  const [isPressed, setIsPressed] = useState(false);
  const [isPointerTracking, setIsPointerTracking] = useState(false);
  const [isLaunching, setIsLaunching] = useState(false);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
    };
  }, []);

  const handleMouseMove = (e: MouseEvent<HTMLButtonElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const px = (e.clientX - rect.left) / Math.max(1, rect.width);
    const py = (e.clientY - rect.top) / Math.max(1, rect.height);
    const ry = (px - 0.5) * 16; // -8deg .. +8deg
    const rx = (0.5 - py) * 16; // -8deg .. +8deg
    setIsPointerTracking(true);
    setTilt({
      rx,
      ry,
      lx: Math.round(px * 100),
      ly: Math.round(py * 100),
    });
  };

  const handleMouseLeave = () => {
    setIsHovered(false);
    setIsPressed(false);
    setIsPointerTracking(false);
    setTilt({ rx: 3, ry: -3, lx: 50, ly: 25 });
  };

  const handleClick = () => {
    if (isLaunching) return;
    setIsPressed(false);
    setIsLaunching(true);
    timerRef.current = window.setTimeout(() => {
      setIsLaunching(false);
      onActivate();
    }, 300);
  };

  const liftY = isPressed ? 2 : isHovered ? -5 : 0;
  const tileScale = isPressed ? 0.975 : isHovered ? 1.032 : 1;
  const tileTransform = `translateY(${liftY}px) rotateX(${tilt.rx}deg) rotateY(${tilt.ry}deg) scale(${tileScale})`;
  const prismTransform = `translateY(${isHovered && !isPressed ? -2 : 0}px) rotateY(${
    isHovered ? 10 : 0
  }deg) scale(${isPressed ? 0.95 : isHovered ? 1.09 : 1})`;
  const slabTransform = isPressed
    ? 'translate3d(2px, 3px, -10px)'
    : isHovered
      ? 'translate3d(6px, 10px, -22px)'
      : 'translate3d(4px, 7px, -16px)';

  return (
    <div className="module-3d-perspective relative pt-1 pb-2 pr-1">
      <button
        type="button"
        onClick={handleClick}
        onMouseEnter={() => {
          setIsHovered(true);
          setIsPointerTracking(false);
        }}
        onMouseMove={handleMouseMove}
        onMouseLeave={handleMouseLeave}
        onMouseDown={() => setIsPressed(true)}
        onMouseUp={() => setIsPressed(false)}
        onTouchStart={() => setIsPressed(true)}
        onTouchEnd={() => setIsPressed(false)}
        onTouchCancel={() => setIsPressed(false)}
        aria-label={`Abrir módulo ${title}`}
        style={{
          transformStyle: 'preserve-3d',
          transform: isLaunching ? undefined : tileTransform,
          transition: isLaunching
            ? undefined
            : isPointerTracking && !isPressed
              ? 'transform 110ms cubic-bezier(0.22, 1, 0.36, 1)'
              : 'transform 260ms cubic-bezier(0.22, 1, 0.36, 1)',
        }}
        className={`group relative flex h-full w-full min-w-0 cursor-pointer flex-col items-center justify-between text-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 focus-visible:ring-offset-2 ${
          isLaunching ? 'animate-tech-launch' : ''
        }`}
      >
        {/* Extruded 3D Chassis Base (gives real physical 3D slab depth) */}
        <div
          aria-hidden="true"
          style={{
            transform: slabTransform,
            transition:
              'transform 260ms cubic-bezier(0.22, 1, 0.36, 1), opacity 260ms ease',
          }}
          className={`pointer-events-none absolute inset-0 rounded-2xl border ${palette.slabBorder} ${palette.slabBg} opacity-90 group-hover:opacity-100`}
        />

        {/* Main 3D Architectural Module Card Face */}
        <div
          style={{
            transformStyle: 'preserve-3d',
            boxShadow: isPressed
              ? `0 6px 14px -6px ${palette.glowRgba}, inset 0 1px 0 rgba(255,255,255,0.14)`
              : isHovered
                ? `0 20px 38px -10px ${palette.glowRgba}, inset 0 1px 0 rgba(255,255,255,0.26)`
                : '0 10px 20px -8px rgba(15, 23, 42, 0.45), inset 0 1px 0 rgba(255,255,255,0.16)',
            transition: 'box-shadow 280ms cubic-bezier(0.22, 1, 0.36, 1), border-color 240ms ease',
          }}
          className={`relative flex h-full w-full flex-col items-center justify-between gap-2.5 overflow-hidden rounded-2xl border bg-gradient-to-br ${palette.surfaceGradient} ${palette.borderIdle} ${palette.borderHover} px-3 py-4 sm:px-4 sm:py-5`}
        >
          {/* Specular Metallic Sheen Tracking Cursor */}
          <div
            aria-hidden="true"
            style={{
              background: `radial-gradient(circle at ${tilt.lx}% ${tilt.ly}%, ${palette.glowRgba}, transparent 68%)`,
            }}
            className="pointer-events-none absolute inset-0 opacity-75 transition-opacity duration-300 ease-out group-hover:opacity-100"
          />

          {/* Subtle Tech Micro-Grid Pattern */}
          <div
            aria-hidden="true"
            style={{
              backgroundImage:
                'linear-gradient(rgba(255,255,255,0.035) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.035) 1px, transparent 1px)',
              backgroundSize: '14px 14px',
            }}
            className="pointer-events-none absolute inset-0"
          />

          {/* Top Luminous Edge Bar & Precision Corner Brackets */}
          <div
            aria-hidden="true"
            style={{ backgroundColor: palette.accentHex }}
            className="pointer-events-none absolute inset-x-6 top-0 h-0.5 rounded-full opacity-80 transition-all duration-300 ease-out group-hover:inset-x-3 group-hover:opacity-100"
          />
          <span
            aria-hidden="true"
            style={{ borderColor: palette.accentHex }}
            className="pointer-events-none absolute left-2.5 top-2.5 h-2 w-2 border-l-2 border-t-2 opacity-60 transition-all duration-250 ease-out group-hover:-translate-x-0.5 group-hover:-translate-y-0.5 group-hover:opacity-100"
          />
          <span
            aria-hidden="true"
            style={{ borderColor: palette.accentHex }}
            className="pointer-events-none absolute right-2.5 top-2.5 h-2 w-2 border-r-2 border-t-2 opacity-60 transition-all duration-250 ease-out group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:opacity-100"
          />

          {/* Technological Laser Scan & Holographic Ring Burst on Click */}
          {isLaunching && (
            <>
              <div
                aria-hidden="true"
                style={{
                  background: `linear-gradient(to bottom, transparent, ${palette.accentHex}, transparent)`,
                }}
                className="animate-tech-scan pointer-events-none absolute inset-x-0 top-0 h-14 opacity-90"
              />
              <div
                aria-hidden="true"
                style={{ borderColor: palette.accentHex }}
                className="animate-tech-pulse-ring pointer-events-none absolute inset-3 rounded-xl border-2"
              />
            </>
          )}

          {/* Top Category Kicker */}
          <div
            style={{ transform: 'translateZ(18px)' }}
            className="relative z-10 flex w-full items-center justify-center"
          >
            <span className={`font-mono text-[9.5px] font-bold tracking-[0.14em] transition-colors duration-250 ${palette.metaTextClass}`}>
              {palette.tagLabel}
            </span>
          </div>

          {/* Floating 3D Icon Prism + Raised Notification Badge */}
          <div
            style={{ transformStyle: 'preserve-3d', transform: 'translateZ(26px)' }}
            className="relative z-10 my-0.5 flex items-center justify-center"
          >
            {/* 3D Extruded Backplate for Icon Prism */}
            <div
              aria-hidden="true"
              style={{ transform: 'translate3d(3px, 4px, -10px)' }}
              className="pointer-events-none absolute inset-0 rounded-xl bg-black/55 blur-[1px] transition-transform duration-250 ease-out group-hover:scale-105"
            />

            <div
              style={{
                transform: isLaunching ? undefined : prismTransform,
                transition: isLaunching
                  ? undefined
                  : 'transform 260ms cubic-bezier(0.22, 1, 0.36, 1)',
              }}
              className={`relative flex h-13 w-13 shrink-0 items-center justify-center rounded-xl border border-white/30 bg-gradient-to-br ${palette.prismGradient} text-white ${palette.prismShadow} sm:h-14 sm:w-14 ${
                isLaunching ? 'animate-tech-prism-spin' : ''
              }`}
            >
              {icon}
            </div>

            {typeof badgeCount === 'number' && badgeCount > 0 && (
              <span
                title={badgeLabel}
                aria-label={badgeLabel}
                style={{ transform: 'translateZ(16px)' }}
                className={`absolute -right-2.5 -top-2.5 flex h-6 min-w-6 items-center justify-center rounded-full px-1.5 font-mono text-[11px] font-bold text-white ring-2 ring-slate-950 transition-transform duration-200 ease-out group-hover:scale-110 tabular-nums ${
                  isRedBadge ? 'bg-rose-600' : 'bg-amber-600'
                }`}
              >
                {badgeCount}
              </span>
            )}
          </div>

          {/* Title, Subtitle & Telemetry Meta floating above card plane */}
          <div
            style={{ transform: 'translateZ(20px)' }}
            className="relative z-10 w-full min-w-0 space-y-1"
          >
            <div className="break-words text-xs font-bold leading-tight text-white sm:text-sm">
              {title}
            </div>
            <div className="break-words text-[11px] leading-snug text-slate-300 transition-colors duration-250 group-hover:text-slate-200">
              {subtitle}
            </div>
            <div className={`truncate font-mono text-[11px] font-semibold tabular-nums ${palette.metaTextClass}`}>
              {meta}
            </div>
          </div>
        </div>
      </button>
    </div>
  );
}
