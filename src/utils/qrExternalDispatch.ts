import {
  ActivityArchetype,
  INSTITUTIONAL_META,
  TankId,
  WorkOrder,
} from '../data/activitiesData';
import { ProgramStartState } from '../components/ProgramStartModal';
import { FieldStateMap, getOrderStatus } from '../types/fieldState';
import {
  TankApi653EvaluationsMap,
  resolveApi653LinkForArchetype,
  summarizeTankApi653Status,
} from './api653SystemIntegration';

export interface QrDocSelectionOptions {
  includeHeaderCampaign: boolean;
  includeScheduleCrew: boolean;
  includeSiahoEpp: boolean;
  includeProcedureSteps: boolean;
  includeResources: boolean;
  includeQaNorms: boolean;
  includeApi653Summary: boolean;
  includeMasterDocLinks: boolean;
  includeCustomNote: boolean;
}

export const DEFAULT_QR_DOC_OPTIONS: QrDocSelectionOptions = {
  includeHeaderCampaign: true,
  includeScheduleCrew: true,
  includeSiahoEpp: true,
  includeProcedureSteps: true,
  includeResources: true,
  includeQaNorms: true,
  includeApi653Summary: true,
  includeMasterDocLinks: false,
  includeCustomNote: true,
};

export interface BuildExternalQrDispatchParams {
  selectedOrders: WorkOrder[];
  archetypeMap: Map<string, ActivityArchetype>;
  fieldStateMap: FieldStateMap;
  programStartState: ProgramStartState;
  tankEvaluations: TankApi653EvaluationsMap;
  senderName: string;
  docOptions: QrDocSelectionOptions;
  customDirectiveNote: string;
  maxCharsPerQr?: number;
  appOrigin?: string;
}

export interface ExternalQrDispatchPackage {
  packageCode: string;
  generatedAtIso: string;
  selectedOtCount: number;
  totalHh: number;
  tanksIncluded: TankId[];
  fullPlainText: string;
  qrFrames: string[];
  totalChars: number;
}

function sanitizePlainText(text: string): string {
  return text.replace(/\*/g, '').replace(/\r\n/g, '\n').trim();
}

function buildSingleOtSection(
  wo: WorkOrder,
  arch: ActivityArchetype | undefined,
  fieldStateMap: FieldStateMap,
  docOptions: QrDocSelectionOptions
): string {
  const st = fieldStateMap[wo.otCode];
  const status = getOrderStatus(st);
  const steps = arch?.nivel4Steps ?? [];
  const checkedMap = st?.checkedSteps ?? {};
  const doneStepsCount = steps.filter((_, idx) => Boolean(checkedMap[String(idx)])).length;

  const lines: string[] = [];
  lines.push(`--- ${wo.otCode} [${wo.tank}] ---`);
  lines.push(
    `Actividad: ${wo.name} (EDT ${wo.edt} | ${wo.modality} | Prioridad: ${wo.priority} | Estado: ${status})`
  );

  if (docOptions.includeScheduleCrew) {
    const resp = st?.assignedToName ? ` | Resp: ${st.assignedToName}` : '';
    const execHh =
      typeof st?.executedHh === 'number' ? ` (Ejec: ${st.executedHh.toFixed(1)} HH)` : '';
    lines.push(
      `Prog: ${wo.startDate} al ${wo.endDate} (${wo.days}d) | Turno: ${wo.turno} | ${wo.hh} HH${execHh} | Personal: ${wo.headcount} | Cuadrilla: ${wo.cuadrilla}${resp}`
    );
  }

  if (docOptions.includeSiahoEpp) {
    lines.push(`Permiso SIAHO: ${wo.permisoSiaho} (${wo.permitType})`);
    if (arch?.limitesSiaho) {
      lines.push(`Limites Operativos: ${arch.limitesSiaho}`);
    }
    if (arch?.eppEspecializado) {
      lines.push(`EPP Requerido: ${arch.eppEspecializado}`);
    }
  }

  if (docOptions.includeQaNorms) {
    lines.push(`Norma: ${wo.norma} | Formato: ${wo.formatoNormativo}`);
    if (arch?.criterioQaQc) {
      lines.push(`Criterio QA/QC: ${arch.criterioQaQc}`);
    }
  }

  if (docOptions.includeResources && arch) {
    lines.push(`Equipos: ${arch.equipos}`);
    lines.push(`Herramientas: ${arch.herramientas}`);
    lines.push(`Instrumentos: ${arch.instrumentos}`);
    lines.push(`Materiales: ${arch.materiales}`);
  }

  if (docOptions.includeProcedureSteps && steps.length > 0) {
    lines.push(`Procedimiento Tecnico (${doneStepsCount}/${steps.length} pasos listos):`);
    steps.forEach((step, idx) => {
      const done = Boolean(checkedMap[String(idx)]);
      lines.push(`  [${done ? 'OK' : ' '}] ${idx + 1}. ${step}`);
    });
  }

  if (st?.notes?.trim()) {
    lines.push(`Nota de Campo OT: ${st.notes.trim()}`);
  }

  if (docOptions.includeApi653Summary && arch) {
    const link = resolveApi653LinkForArchetype(arch);
    if (link.isApplicable) {
      lines.push(`Enlace API 653: ${link.normativeClause}`);
    }
  }

  return sanitizePlainText(lines.join('\n'));
}

function splitTextCleanlyByLines(text: string, limit: number): string[] {
  if (text.length <= limit) return [text];
  const lines = text.split('\n');
  const chunks: string[] = [];
  let current = '';

  for (const line of lines) {
    if (line.length > limit) {
      if (current) {
        chunks.push(current);
        current = '';
      }
      let offset = 0;
      while (offset < line.length) {
        chunks.push(line.slice(offset, offset + limit));
        offset += limit;
      }
      continue;
    }

    const candidate = current ? `${current}\n${line}` : line;
    if (candidate.length <= limit) {
      current = candidate;
    } else {
      if (current) chunks.push(current);
      current = line;
    }
  }

  if (current) chunks.push(current);
  return chunks;
}

function packSectionsIntoReadableFrames(
  headerBlock: string,
  sections: string[],
  maxCharsPerQr: number
): string[] {
  const safeMax = Math.max(600, maxCharsPerQr);
  const fullText = sanitizePlainText(
    [headerBlock, ...sections].filter(Boolean).join('\n\n')
  );
  if (fullText.length <= safeMax) {
    return [fullText];
  }

  // Reserve room for "[PAQUETE QR X/Y - CONTINUA EN SIGUIENTE QR]\n" header on every frame
  const bodyLimit = Math.max(450, safeMax - 54);
  const rawBodies = splitTextCleanlyByLines(fullText, bodyLimit);
  const total = rawBodies.length;
  if (total <= 1) return rawBodies;

  return rawBodies.map((body, idx) => {
    const partHeader = `[PAQUETE QR ${idx + 1}/${total} - ${
      idx + 1 < total ? 'CONTINUA EN SIGUIENTE QR' : 'FIN DE PAQUETE'
    }]`;
    return sanitizePlainText(`${partHeader}\n${body}`);
  });
}

export function buildExternalQrDispatchPackage(
  params: BuildExternalQrDispatchParams
): ExternalQrDispatchPackage {
  const {
    selectedOrders,
    archetypeMap,
    fieldStateMap,
    programStartState,
    tankEvaluations,
    senderName,
    docOptions,
    customDirectiveNote,
    maxCharsPerQr = 1350,
    appOrigin,
  } = params;

  const now = new Date();
  const packageCode = `DESP-${now.getTime().toString(36).toUpperCase().slice(-6)}`;
  const dateStamp = now.toISOString().slice(0, 16).replace('T', ' ');
  const tanksIncluded = Array.from(new Set(selectedOrders.map((o) => o.tank))) as TankId[];
  const totalHh = selectedOrders.reduce((acc, o) => acc + o.hh, 0);

  const headerLines: string[] = [];
  if (docOptions.includeHeaderCampaign) {
    headerLines.push(`${INSTITUTIONAL_META.empresa} | SGM API 653`);
    headerLines.push(
      `Despacho: ${packageCode} | Emisor: ${senderName} | Fecha: ${dateStamp}`
    );
    headerLines.push(
      `Campana: ${programStartState.startDate} (${
        programStartState.isStarted ? 'ACTIVA' : 'BASE'
      }) | OT Seleccionadas: ${selectedOrders.length} | Total HH: ${totalHh} | Tanques: ${
        tanksIncluded.length > 0 ? tanksIncluded.join(', ') : 'Ninguno'
      }`
    );
  } else {
    headerLines.push(
      `SGM API 653 | Despacho ${packageCode} | ${selectedOrders.length} OT (${totalHh} HH)`
    );
  }

  if (docOptions.includeCustomNote && customDirectiveNote.trim()) {
    headerLines.push(`INSTRUCCION DE SUPERVISION: ${customDirectiveNote.trim()}`);
  }

  const headerBlock = sanitizePlainText(headerLines.join('\n'));
  const sections: string[] = [];

  selectedOrders.forEach((wo) => {
    const arch = archetypeMap.get(wo.archetypeCode);
    sections.push(buildSingleOtSection(wo, arch, fieldStateMap, docOptions));
  });

  if (docOptions.includeApi653Summary && tanksIncluded.length > 0) {
    const apiLines: string[] = ['--- RESUMEN INTEGRIDAD API 653 POR TANQUE ---'];
    tanksIncluded.forEach((tankId) => {
      const rec = tankEvaluations[tankId];
      if (!rec) return;
      const summary = summarizeTankApi653Status(rec);
      const res = summary.evalResult;
      const u = res.unitLabels;
      if (summary.evaluatedCount === 0) {
        apiLines.push(`${tankId}: Pendiente de evaluacion en Calculadora API 653.`);
      } else {
        apiLines.push(
          `${tankId}: ${summary.status} (${summary.evaluatedCount}/5 pasos) | Factor_UT=${res.factorUt.toFixed(
            4
          )} | H_max=${summary.hMaxLabel} | MRT=${summary.mrtLabel} | ${summary.intervalsLabel}`
        );
      }
      if (rec.evaluatedSteps[2] && res.courseResults.length > 0) {
        const c1 = res.courseResults[0];
        apiLines.push(
          `  Anillo 1 (${tankId}): t1_corr=${c1.t1Corr.toFixed(3)} ${u.lenSmall} / t_min=${c1.tMin.toFixed(
            3
          )} ${u.lenSmall} (${c1.status})`
        );
      }
    });
    sections.push(sanitizePlainText(apiLines.join('\n')));
  }

  if (docOptions.includeMasterDocLinks) {
    const base = appOrigin ? appOrigin.replace(/\/$/, '') : '';
    const docLines: string[] = [
      '--- DOCUMENTACION MAESTRA Y MANUALES DE REFERENCIA ---',
      `Documento Maestro: ${INSTITUTIONAL_META.documentoMaster} (${INSTITUTIONAL_META.selloCodigo})`,
      `Manual Maestro Mant. Petrolero: ${base}${INSTITUTIONAL_META.pdfManualMaestroPath}`,
      `Cronograma EDT API 653: ${base}${INSTITUTIONAL_META.pdfEdtPath}`,
      `Ordenes Programadas Normativas: ${base}${INSTITUTIONAL_META.pdfOrdenesPath}`,
    ];
    sections.push(sanitizePlainText(docLines.join('\n')));
  }

  const fullPlainText = sanitizePlainText(
    [headerBlock, ...sections].filter(Boolean).join('\n\n')
  );

  const qrFrames =
    selectedOrders.length === 0 && !customDirectiveNote.trim() && !docOptions.includeMasterDocLinks
      ? []
      : packSectionsIntoReadableFrames(headerBlock, sections, maxCharsPerQr);

  return {
    packageCode,
    generatedAtIso: now.toISOString(),
    selectedOtCount: selectedOrders.length,
    totalHh,
    tanksIncluded,
    fullPlainText,
    qrFrames,
    totalChars: fullPlainText.length,
  };
}
