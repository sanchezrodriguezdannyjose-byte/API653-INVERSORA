import { ChangeEvent, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { User } from 'firebase/auth';
import {
  AlertTriangle,
  ArrowLeft,
  BookOpen,
  Camera,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ClipboardList,
  Cloud,
  CloudOff,
  CloudUpload,
  Compass,
  Database,
  Download,
  ExternalLink,
  Eye,
  FileCode2,
  FileSpreadsheet,
  FileText,
  Film,
  Folder,
  FolderOpen,
  FolderPlus,
  HardDrive,
  Image as ImageIcon,
  LayoutGrid,
  List,
  Loader2,
  LogOut,
  Pencil,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldCheck,
  Trash2,
  Upload,
  Video,
  Wrench,
  X,
} from 'lucide-react';
import {
  ActivityArchetype,
  INSTITUTIONAL_META,
  TankId,
  WorkOrder,
} from '../../data/activitiesData';
import { FieldStateMap, getOrderStatus } from '../../types/fieldState';
import {
  EvidenceRecord,
  listAllEvidences,
  loadOtPhotoEvidencesForPdf,
  optimizeCapturedImage,
} from '../../utils/evidenceStorage';
import {
  QaQualityReportRecord,
  generateQaQualityReportPdfBlob,
} from '../../utils/qaReportPdf';
import {
  TankApi653EvaluationsMap,
  summarizeTankApi653Status,
} from '../../utils/api653SystemIntegration';
import { generateIso9001MasterPdfBlob } from '../../utils/iso9001PdfExport';
import {
  generateConsolidatedHistoryCsv,
  generateConsolidatedHistoryPdfBlob,
  generateTrackingAuditPdfBlob,
} from '../../utils/mobilePrint';
import { fetchPdfWithOfflineCache } from '../../utils/offlineCache';
import { SiahoIncidentRecord, UnsafeActRecord, EppInspectionRecord } from '../../types/siaho';
import { MEDIA_ITEMS } from './MediaGalleryModuleView';
import {
  signInWithGooglePopup,
  signOutFirebase,
  subscribeFirebaseAuth,
} from '../../firebase';
import {
  ArchiveCategory,
  ArchiveFileRecord,
  ArchiveFolderRecord,
  FileCategory,
  MAX_ARCHIVE_FILE_BYTES,
  buildDefaultFolders,
  createFolderCloud,
  deleteFileCloud,
  deleteFolderAndFilesCloud,
  deleteLocalArchiveBlob,
  ensureCloudSeededAndPushLocal,
  formatArchiveBytes,
  generateUniqueArchiveId,
  inferFileCategory,
  inferFileExtension,
  loadLocalArchiveFiles,
  loadLocalArchiveFolders,
  markSystemFolderDeletedLocally,
  resolveFileBlob,
  restoreAllSystemFoldersLocally,
  restoreDefaultSystemFoldersCloud,
  saveLocalArchiveBlob,
  saveLocalArchiveFiles,
  saveLocalArchiveFolders,
  subscribeArchiveCloud,
  updateFileMetadataCloud,
  updateFolderCloud,
  uploadBlobToCloud,
} from '../../utils/archiveStorage';

type FilterTab = 'registros' | 'normativa_api' | 'sistema_sgm' | 'todas';
type ViewMode = 'tarjetas' | 'lista';
type RailMode = 'explorador' | 'buscar' | 'carpetas' | 'nube';

interface SystemVirtualItem {
  id: string;
  folderId: string;
  isRootShortcut?: boolean;
  name: string;
  extension: string;
  fileCategory: FileCategory;
  sizeLabel: string;
  sizeBytesApprox: number;
  tankTag: string;
  otCode?: string;
  description: string;
  sourceLabel: string;
  previewKind: 'pdf_asset' | 'pdf_builder' | 'image_url' | 'video_sim' | 'text_builder' | 'evidence_blob';
  assetUrl?: string;
  evidenceRecord?: EvidenceRecord;
  buildBlob: () => Promise<Blob>;
}

interface GlobalArchiverModuleViewProps {
  workOrders: WorkOrder[];
  archetypes: ActivityArchetype[];
  fieldStateMap: FieldStateMap;
  programStartDate: string;
  programEpoch: number;
  qaReports: QaQualityReportRecord[];
  tankApi653Evaluations: TankApi653EvaluationsMap;
  siahoIncidents: SiahoIncidentRecord[];
  siahoUnsafeActs: UnsafeActRecord[];
  siahoEppInspections: EppInspectionRecord[];
  onPopupOpenChange?: (isOpen: boolean) => void;
}

const FOLDER_COLOR_STYLES: Record<
  string,
  { icon: string; badge: string; uploadBtn: string; ring: string }
> = {
  blue: {
    icon: 'text-sky-400',
    badge: 'bg-sky-500/20 text-sky-300',
    uploadBtn: 'border-sky-500/30 bg-sky-500/15 text-sky-400 hover:bg-sky-500/25',
    ring: 'border-sky-500/35',
  },
  sky: {
    icon: 'text-sky-400',
    badge: 'bg-sky-500/20 text-sky-300',
    uploadBtn: 'border-sky-500/30 bg-sky-500/15 text-sky-400 hover:bg-sky-500/25',
    ring: 'border-sky-500/35',
  },
  amber: {
    icon: 'text-amber-400',
    badge: 'bg-amber-500/20 text-amber-300',
    uploadBtn: 'border-amber-500/30 bg-amber-500/15 text-amber-400 hover:bg-amber-500/25',
    ring: 'border-amber-500/35',
  },
  violet: {
    icon: 'text-violet-400',
    badge: 'bg-violet-500/20 text-violet-300',
    uploadBtn: 'border-violet-500/30 bg-violet-500/15 text-violet-400 hover:bg-violet-500/25',
    ring: 'border-violet-500/35',
  },
  rose: {
    icon: 'text-rose-400',
    badge: 'bg-rose-500/20 text-rose-300',
    uploadBtn: 'border-rose-500/30 bg-rose-500/15 text-rose-400 hover:bg-rose-500/25',
    ring: 'border-rose-500/35',
  },
  emerald: {
    icon: 'text-emerald-400',
    badge: 'bg-emerald-500/20 text-emerald-300',
    uploadBtn: 'border-emerald-500/30 bg-emerald-500/15 text-emerald-400 hover:bg-emerald-500/25',
    ring: 'border-emerald-500/35',
  },
  teal: {
    icon: 'text-teal-400',
    badge: 'bg-teal-500/20 text-teal-300',
    uploadBtn: 'border-teal-500/30 bg-teal-500/15 text-teal-400 hover:bg-teal-500/25',
    ring: 'border-teal-500/35',
  },
  lime: {
    icon: 'text-lime-400',
    badge: 'bg-lime-500/20 text-lime-300',
    uploadBtn: 'border-lime-500/30 bg-lime-500/15 text-lime-400 hover:bg-lime-500/25',
    ring: 'border-lime-500/35',
  },
  cyan: {
    icon: 'text-cyan-400',
    badge: 'bg-cyan-500/20 text-cyan-300',
    uploadBtn: 'border-cyan-500/30 bg-cyan-500/15 text-cyan-400 hover:bg-cyan-500/25',
    ring: 'border-cyan-500/35',
  },
  indigo: {
    icon: 'text-indigo-400',
    badge: 'bg-indigo-500/20 text-indigo-300',
    uploadBtn: 'border-indigo-500/30 bg-indigo-500/15 text-indigo-400 hover:bg-indigo-500/25',
    ring: 'border-indigo-500/35',
  },
  fuchsia: {
    icon: 'text-fuchsia-400',
    badge: 'bg-fuchsia-500/20 text-fuchsia-300',
    uploadBtn: 'border-fuchsia-500/30 bg-fuchsia-500/15 text-fuchsia-400 hover:bg-fuchsia-500/25',
    ring: 'border-fuchsia-500/35',
  },
  orange: {
    icon: 'text-orange-400',
    badge: 'bg-orange-500/20 text-orange-300',
    uploadBtn: 'border-orange-500/30 bg-orange-500/15 text-orange-400 hover:bg-orange-500/25',
    ring: 'border-orange-500/35',
  },
};

function getFolderColorStyle(color: string) {
  return FOLDER_COLOR_STYLES[color] ?? FOLDER_COLOR_STYLES.sky;
}

function getExtensionBadgeStyle(ext: string, cat: FileCategory): string {
  const e = ext.toUpperCase();
  if (e === 'PDF') return 'bg-rose-500/20 text-rose-300 border-rose-500/30';
  if (['XLSX', 'XLS', 'CSV'].includes(e) || cat === 'spreadsheet')
    return 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30';
  if (['JSON', 'XML', 'YAML'].includes(e) || cat === 'data')
    return 'bg-amber-500/20 text-amber-300 border-amber-500/30';
  if (['DWG', 'DXF', 'CAD', 'SVG'].includes(e) || cat === 'blueprint')
    return 'bg-amber-600/20 text-amber-300 border-amber-500/30';
  if (cat === 'image') return 'bg-sky-500/20 text-sky-300 border-sky-500/30';
  if (cat === 'video') return 'bg-fuchsia-500/20 text-fuchsia-300 border-fuchsia-500/30';
  return 'bg-slate-700/70 text-slate-200 border-slate-600';
}

function renderCategoryIcon(cat: FileCategory) {
  if (cat === 'image') return <ImageIcon className="h-4 w-4 text-sky-400" />;
  if (cat === 'video') return <Video className="h-4 w-4 text-fuchsia-400" />;
  if (cat === 'blueprint') return <Compass className="h-4 w-4 text-amber-400" />;
  if (cat === 'spreadsheet') return <FileSpreadsheet className="h-4 w-4 text-emerald-400" />;
  if (cat === 'data') return <FileCode2 className="h-4 w-4 text-amber-300" />;
  return <FileText className="h-4 w-4 text-rose-400" />;
}

function buildTankBlueprintSvg(tankEvaluations: TankApi653EvaluationsMap): string {
  const tanks: TankId[] = ['T-2303', 'T-2208', 'T-2209'];
  const rows = tanks
    .map((id, idx) => {
      const summary = summarizeTankApi653Status(tankEvaluations[id]);
      const x = 40 + idx * 250;
      return `
      <g transform="translate(${x}, 95)">
        <rect x="0" y="0" width="210" height="260" rx="10" fill="#0f172a" stroke="#38bdf8" stroke-width="1.5"/>
        <ellipse cx="105" cy="58" rx="68" ry="18" fill="none" stroke="#38bdf8" stroke-width="2"/>
        <path d="M37 58 V175 C37 186 68 195 105 195 C142 195 173 186 173 175 V58" fill="none" stroke="#38bdf8" stroke-width="2"/>
        <line x1="37" y1="100" x2="173" y2="100" stroke="#475569" stroke-dasharray="4 3"/>
        <line x1="37" y1="140" x2="173" y2="140" stroke="#475569" stroke-dasharray="4 3"/>
        <text x="105" y="28" text-anchor="middle" fill="#f8fafc" font-family="monospace" font-size="14" font-weight="bold">${id}</text>
        <text x="105" y="220" text-anchor="middle" fill="#38bdf8" font-family="monospace" font-size="11">H_max: ${summary.hMaxLabel}</text>
        <text x="105" y="238" text-anchor="middle" fill="#94a3b8" font-family="monospace" font-size="10">MRT Fondo: ${summary.mrtLabel}</text>
      </g>`;
    })
    .join('\n');

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="840" height="420" viewBox="0 0 840 420">
  <rect width="840" height="420" fill="#020617"/>
  <rect x="16" y="16" width="808" height="388" rx="8" fill="none" stroke="#1e293b" stroke-width="2"/>
  <text x="36" y="48" fill="#38bdf8" font-family="monospace" font-size="15" font-weight="bold">PLANOS ESQUEMÁTICOS API 653 / API 650 — INVERSORA LA EXPERTA B.G., C.A.</text>
  <text x="36" y="68" fill="#94a3b8" font-family="monospace" font-size="11">TANQUES ATMOSFÉRICOS T-2303 · T-2208 · T-2209 | DOC: ${INSTITUTIONAL_META.documentoMaster}</text>
  ${rows}
  <text x="36" y="388" fill="#64748b" font-family="monospace" font-size="10">Generado en vivo por SGM API 653 · ${new Date().toISOString()}</text>
</svg>`;
}

export function GlobalArchiverModuleView({
  workOrders,
  archetypes,
  fieldStateMap,
  programStartDate,
  programEpoch,
  qaReports,
  tankApi653Evaluations,
  siahoIncidents,
  siahoUnsafeActs,
  siahoEppInspections,
  onPopupOpenChange,
}: GlobalArchiverModuleViewProps) {
  // Firebase Auth state
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState<boolean>(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [cloudStatus, setCloudStatus] = useState<'local' | 'syncing' | 'synced' | 'error'>('local');
  const [cloudLastSyncIso, setCloudLastSyncIso] = useState<string | null>(null);
  const [cloudErrorMsg, setCloudErrorMsg] = useState<string | null>(null);
  const [isOnline, setIsOnline] = useState<boolean>(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );

  // Local & Cloud Folders / Files
  const [localFolders, setLocalFolders] = useState<ArchiveFolderRecord[]>(loadLocalArchiveFolders);
  const [localFiles, setLocalFiles] = useState<ArchiveFileRecord[]>(loadLocalArchiveFiles);
  const [cloudFolders, setCloudFolders] = useState<ArchiveFolderRecord[] | null>(null);
  const [cloudFiles, setCloudFiles] = useState<ArchiveFileRecord[] | null>(null);
  const [localEvidences, setLocalEvidences] = useState<EvidenceRecord[]>([]);

  // Explorer & View Controls
  const [filterTab, setFilterTab] = useState<FilterTab>('registros');
  const [viewMode, setViewMode] = useState<ViewMode>('tarjetas');
  const [railMode, setRailMode] = useState<RailMode>('explorador');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [selectedFolderId, setSelectedFolderId] = useState<string | null>(null);
  const [rootExpanded, setRootExpanded] = useState<boolean>(true);
  const [expandedGroups, setExpandedGroups] = useState<Record<string, boolean>>({
    normativa_api: false,
    registros: true,
    sistema_sgm: true,
    personalizado: true,
  });

  // Modals & Interactive Operations
  const [folderModal, setFolderModal] = useState<{
    mode: 'create' | 'edit';
    folder?: ArchiveFolderRecord;
    defaultCategory?: ArchiveCategory;
  } | null>(null);
  const [folderNameInput, setFolderNameInput] = useState('');
  const [folderDescInput, setFolderDescInput] = useState('');
  const [folderCategoryInput, setFolderCategoryInput] = useState<ArchiveCategory>('registros');
  const [folderColorInput, setFolderColorInput] = useState('sky');
  const [folderSaving, setFolderSaving] = useState(false);

  const [uploadModalOpen, setUploadModalOpen] = useState(false);
  const [uploadTargetFolderId, setUploadTargetFolderId] = useState<string>('01_diseno_construccion');
  const [uploadTankTag, setUploadTankTag] = useState<string>('General');
  const [uploadOtCode, setUploadOtCode] = useState<string>('');
  const [uploadNotes, setUploadNotes] = useState<string>('');
  const [uploadPendingFiles, setUploadPendingFiles] = useState<File[]>([]);
  const [uploadProgressPct, setUploadProgressPct] = useState<number>(0);
  const [isUploading, setIsUploading] = useState<boolean>(false);
  const [uploadError, setUploadError] = useState<string | null>(null);

  const [editFileModal, setEditFileModal] = useState<ArchiveFileRecord | null>(null);
  const [editFileName, setEditFileName] = useState('');
  const [editFileFolderId, setEditFileFolderId] = useState('');
  const [editFileTank, setEditFileTank] = useState('General');
  const [editFileOt, setEditFileOt] = useState('');
  const [editFileNotes, setEditFileNotes] = useState('');
  const [editFileSaving, setEditFileSaving] = useState(false);

  const [deleteConfirmModal, setDeleteConfirmModal] = useState<
    | { kind: 'folder'; folder: ArchiveFolderRecord; childCount: number }
    | { kind: 'file'; file: ArchiveFileRecord }
    | null
  >(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const [previewState, setPreviewState] = useState<{
    title: string;
    extension: string;
    mimeType: string;
    category: FileCategory;
    subtitle: string;
    url: string | null;
    textContent: string | null;
    blob: Blob | null;
    loading: boolean;
    error: string | null;
  } | null>(null);

  const [actionToast, setActionToast] = useState<string | null>(null);
  const [backingUpEvidenceId, setBackingUpEvidenceId] = useState<string | null>(null);
  const [syncingSystemPack, setSyncingSystemPack] = useState(false);

  const searchInputRef = useRef<HTMLInputElement>(null);
  const filePickerRef = useRef<HTMLInputElement>(null);
  const cameraPhotoRef = useRef<HTMLInputElement>(null);
  const cameraVideoRef = useRef<HTMLInputElement>(null);

  const isAnySubModalOpen =
    folderModal !== null ||
    uploadModalOpen ||
    editFileModal !== null ||
    deleteConfirmModal !== null ||
    previewState !== null;

  useEffect(() => {
    onPopupOpenChange?.(isAnySubModalOpen);
  }, [isAnySubModalOpen, onPopupOpenChange]);

  useEffect(() => {
    return () => onPopupOpenChange?.(false);
  }, [onPopupOpenChange]);

  useEffect(() => {
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  // Load camera/field evidences from IndexedDB
  useEffect(() => {
    let active = true;
    void listAllEvidences().then((records) => {
      if (active) setLocalEvidences(records);
    });
    return () => {
      active = false;
    };
  }, [programEpoch]);

  // Subscribe to Firebase Auth
  useEffect(() => {
    const unsub = subscribeFirebaseAuth((user) => {
      setFirebaseUser(user);
      if (!user) {
        setCloudFolders(null);
        setCloudFiles(null);
        setCloudStatus('local');
        setCloudErrorMsg(null);
      }
    });
    return () => unsub();
  }, []);

  // Subscribe to Firestore Archive Collections when signed in
  useEffect(() => {
    if (!firebaseUser || !firebaseUser.emailVerified) return;

    setCloudStatus('syncing');
    setCloudErrorMsg(null);
    let seededOnce = false;

    let latestFolders: ArchiveFolderRecord[] = [];
    let latestFiles: ArchiveFileRecord[] = [];
    let foldersArrived = false;
    let filesArrived = false;

    const maybeSeed = () => {
      if (seededOnce || !foldersArrived || !filesArrived) return;
      seededOnce = true;
      void ensureCloudSeededAndPushLocal(
        firebaseUser.uid,
        firebaseUser.email ?? '',
        latestFolders,
        latestFiles
      )
        .then(() => {
          setCloudStatus('synced');
          setCloudLastSyncIso(new Date().toISOString());
        })
        .catch((err) => {
          setCloudStatus('error');
          setCloudErrorMsg(err instanceof Error ? err.message : String(err));
        });
    };

    const unsub = subscribeArchiveCloud(firebaseUser.uid, {
      onFolders: (folders) => {
        latestFolders = folders;
        foldersArrived = true;
        setCloudFolders(folders);
        setCloudStatus('synced');
        setCloudLastSyncIso(new Date().toISOString());
        maybeSeed();
      },
      onFiles: (files) => {
        latestFiles = files;
        filesArrived = true;
        setCloudFiles(files);
        setCloudStatus('synced');
        setCloudLastSyncIso(new Date().toISOString());
        maybeSeed();
      },
      onError: (err) => {
        setCloudStatus('error');
        setCloudErrorMsg(err.message);
      },
    });

    return () => unsub();
  }, [firebaseUser]);

  // Effective active folders and files (Cloud when connected, Local otherwise)
  const folders = useMemo(() => {
    if (firebaseUser && cloudFolders !== null) {
      return cloudFolders;
    }
    return localFolders;
  }, [firebaseUser, cloudFolders, localFolders]);

  const storedFiles = useMemo(() => {
    if (firebaseUser && cloudFiles !== null) {
      return cloudFiles;
    }
    return localFiles;
  }, [firebaseUser, cloudFiles, localFiles]);

  // Live System-Generated Documents & Audiovisuals mapped into key system folders
  const systemItems = useMemo<SystemVirtualItem[]>(() => {
    const items: SystemVirtualItem[] = [];

    // 1. Root Shortcuts matching Screenshot 1 (ficha_tanque.pdf, historial.xlsx, checklist.json, planos.dwg, informe_api653.pdf)
    items.push({
      id: 'sys-root-ficha-tanque',
      folderId: '01_diseno_construccion',
      isRootShortcut: true,
      name: 'ficha_tanque.pdf',
      extension: 'PDF',
      fileCategory: 'document',
      sizeLabel: 'PDF Vivo',
      sizeBytesApprox: 480,
      tankTag: 'T-2303 / T-2208 / T-2209',
      description: 'Ficha técnica e historial consolidado de los 3 tanques API 653',
      sourceLabel: 'Sistema SGM',
      previewKind: 'pdf_builder',
      buildBlob: async () =>
        generateConsolidatedHistoryPdfBlob({
          workOrders,
          archetypes,
          fieldStateMap,
          programStartDate,
        }),
    });

    items.push({
      id: 'sys-root-historial-xlsx',
      folderId: '09_ordenes_trabajo_ot',
      isRootShortcut: true,
      name: 'historial.xlsx',
      extension: 'XLSX',
      fileCategory: 'spreadsheet',
      sizeLabel: 'CSV/Excel',
      sizeBytesApprox: 420,
      tankTag: 'Todos',
      description: `Matriz exportable de las ${workOrders.length} Órdenes de Trabajo, HH y estatus`,
      sourceLabel: 'Sistema SGM',
      previewKind: 'text_builder',
      buildBlob: async () => {
        const csv = generateConsolidatedHistoryCsv({
          workOrders,
          archetypes,
          fieldStateMap,
          programStartDate,
        });
        return new Blob([csv], { type: 'text/csv;charset=utf-8' });
      },
    });

    items.push({
      id: 'sys-root-checklist-json',
      folderId: '08_certificacion',
      isRootShortcut: true,
      name: 'checklist.json',
      extension: 'JSON',
      fileCategory: 'data',
      sizeLabel: 'JSON Vivo',
      sizeBytesApprox: 360,
      tankTag: 'Todos',
      description: 'Lista de verificación API 653, estados de OT y evaluaciones estructurales',
      sourceLabel: 'Sistema SGM',
      previewKind: 'text_builder',
      buildBlob: async () => {
        const summary = {
          sistema: INSTITUTIONAL_META.sistema,
          empresa: INSTITUTIONAL_META.empresa,
          documentoMaster: INSTITUTIONAL_META.documentoMaster,
          generadoEn: new Date().toISOString(),
          totalOrdenes: workOrders.length,
          ordenesCompletadas: workOrders.filter(
            (w) => getOrderStatus(fieldStateMap[w.otCode]) === 'Completada'
          ).length,
          evaluacionesApi653: INSTITUTIONAL_META.tanques.map((t) => {
            const s = summarizeTankApi653Status(tankApi653Evaluations[t]);
            return {
              tanque: t,
              estado: s.status,
              hMax: s.hMaxLabel,
              mrtFondo: s.mrtLabel,
              intervalos: s.intervalsLabel,
            };
          }),
          reportesQaQc: qaReports.length,
        };
        return new Blob([JSON.stringify(summary, null, 2)], {
          type: 'application/json;charset=utf-8',
        });
      },
    });

    items.push({
      id: 'sys-root-planos-dwg',
      folderId: '01_diseno_construccion',
      isRootShortcut: true,
      name: 'planos.dwg',
      extension: 'DWG',
      fileCategory: 'blueprint',
      sizeLabel: 'Plano SVG/CAD',
      sizeBytesApprox: 440,
      tankTag: 'T-2303 / T-2208 / T-2209',
      description: 'Esquema geométrico dimensional de virolas, techo y fondo API 653/650',
      sourceLabel: 'Sistema SGM',
      previewKind: 'image_url',
      buildBlob: async () => {
        const svg = buildTankBlueprintSvg(tankApi653Evaluations);
        return new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
      },
    });

    items.push({
      id: 'sys-root-informe-api653',
      folderId: '08_certificacion',
      isRootShortcut: true,
      name: 'informe_api653.pdf',
      extension: 'PDF',
      fileCategory: 'document',
      sizeLabel: 'PDF Maestro',
      sizeBytesApprox: 400,
      tankTag: 'Todos',
      description: 'Informe Maestro ISO 9001 / API 653 con cronograma, EDT y procedimientos',
      sourceLabel: 'Sistema SGM',
      previewKind: 'pdf_builder',
      buildBlob: async () =>
        generateIso9001MasterPdfBlob({
          archetypes,
          workOrders,
          fieldStateMap,
          programStartDate,
        }),
    });

    // 2. Normativa API Official PDFs (in normativa_api_653)
    items.push(
      {
        id: 'sys-pdf-ordenes-normativas',
        folderId: 'normativa_api_653',
        name: 'Ordenes_Programadas_Normativas_T2303_T2208_T2209.pdf',
        extension: 'PDF',
        fileCategory: 'document',
        sizeLabel: '136 págs.',
        sizeBytesApprox: 2450,
        tankTag: 'T-2303 / T-2208 / T-2209',
        description: '96 OT integradas con MM-MANT-API-001, formatos FMT-SGM y Niveles I–V',
        sourceLabel: 'Documento Oficial',
        previewKind: 'pdf_asset',
        assetUrl: INSTITUTIONAL_META.pdfOrdenesPath,
        buildBlob: async () => {
          const { buffer } = await fetchPdfWithOfflineCache(INSTITUTIONAL_META.pdfOrdenesPath);
          return new Blob([buffer], { type: 'application/pdf' });
        },
      },
      {
        id: 'sys-pdf-edt-cronograma',
        folderId: 'normativa_api_653',
        name: 'EDT_Cronograma_Especificaciones_Tanques_API653.pdf',
        extension: 'PDF',
        fileCategory: 'document',
        sizeLabel: '5 págs.',
        sizeBytesApprox: 890,
        tankTag: 'Todos',
        description: 'EDT Fases I–VI, Consolidado HH Multi-Tanque y Especificaciones API 653',
        sourceLabel: 'Documento Oficial',
        previewKind: 'pdf_asset',
        assetUrl: INSTITUTIONAL_META.pdfEdtPath,
        buildBlob: async () => {
          const { buffer } = await fetchPdfWithOfflineCache(INSTITUTIONAL_META.pdfEdtPath);
          return new Blob([buffer], { type: 'application/pdf' });
        },
      },
      {
        id: 'sys-pdf-manual-maestro',
        folderId: 'normativa_api_653',
        name: 'Manual_Maestro_Mantenimiento_MM_MANT_API_001.pdf',
        extension: 'PDF',
        fileCategory: 'document',
        sizeLabel: '12 págs.',
        sizeBytesApprox: 1120,
        tankTag: 'Todos',
        description: 'Taxonomía Sistemas 100/200/300, Matriz Anual M1–M12 y SOPs 3.1–3.6',
        sourceLabel: 'Documento Oficial',
        previewKind: 'pdf_asset',
        assetUrl: INSTITUTIONAL_META.pdfManualMaestroPath,
        buildBlob: async () => {
          const { buffer } = await fetchPdfWithOfflineCache(INSTITUTIONAL_META.pdfManualMaestroPath);
          return new Blob([buffer], { type: 'application/pdf' });
        },
      }
    );

    // 3. API 653 Tank Integrity Summaries in 04_espesores_ut
    INSTITUTIONAL_META.tanques.forEach((tankId) => {
      const rec = tankApi653Evaluations[tankId];
      const summary = summarizeTankApi653Status(rec);
      items.push({
        id: `sys-api653-eval-${tankId}`,
        folderId: '04_espesores_ut',
        name: `Evaluacion_Espesores_API653_${tankId}.json`,
        extension: 'JSON',
        fileCategory: 'data',
        sizeLabel: `${summary.evaluatedCount}/5 pasos`,
        sizeBytesApprox: 180,
        tankTag: tankId,
        description: `Estado: ${summary.status} · H_max: ${summary.hMaxLabel} · MRT: ${summary.mrtLabel}`,
        sourceLabel: 'Calculadora API 653',
        previewKind: 'text_builder',
        buildBlob: async () =>
          new Blob([JSON.stringify({ tankId, summary, record: rec }, null, 2)], {
            type: 'application/json;charset=utf-8',
          }),
      });
    });

    // 4. Generated QA/QC Reports in 10_reportes_qa_qc
    qaReports.forEach((rep) => {
      const wo = workOrders.find((w) => w.otCode === rep.otCode);
      const arch = wo ? archetypes.find((a) => a.code === wo.archetypeCode) : undefined;
      if (!wo || !arch) return;
      items.push({
        id: `sys-qa-${rep.id}`,
        folderId: '10_reportes_qa_qc',
        name: `${rep.reportCode}_${rep.otCode}.pdf`,
        extension: 'PDF',
        fileCategory: 'document',
        sizeLabel: `${rep.witnessCount} test.`,
        sizeBytesApprox: 320,
        tankTag: rep.tank,
        otCode: rep.otCode,
        description: `${rep.otName} · ${rep.stepsChecked}/${rep.stepsTotal} pasos · ${rep.executedHh} HH`,
        sourceLabel: 'QA/QC Auto-Generado',
        previewKind: 'pdf_builder',
        buildBlob: async () => {
          const photoEvidences = await loadOtPhotoEvidencesForPdf(wo.otCode);
          return generateQaQualityReportPdfBlob({
            workOrder: wo,
            archetype: arch,
            orderState: fieldStateMap[wo.otCode],
            reportRecord: rep,
            witnessCount: Math.max(rep.witnessCount, photoEvidences.length),
            photoEvidences,
            tankApi653Record: tankApi653Evaluations[wo.tank],
          });
        },
      });
    });

    // 5. Tracking Audit PDF in 13_procura_scada_kpi
    items.push({
      id: 'sys-audit-tracking-pdf',
      folderId: '13_procura_scada_kpi',
      name: `Auditoria_Seguimiento_SGM_${programStartDate}.pdf`,
      extension: 'PDF',
      fileCategory: 'document',
      sizeLabel: 'PDF Auditoría',
      sizeBytesApprox: 380,
      tankTag: 'Todos',
      description: 'Auditoría de trazabilidad, bitácoras y avance físico de campaña',
      sourceLabel: 'Sistema SGM',
      previewKind: 'pdf_builder',
      buildBlob: async () =>
        generateTrackingAuditPdfBlob({
          workOrders,
          archetypes,
          fieldStateMap,
          programStartDate,
        }),
    });

    // 6. SIAHO Summary JSON in 12_siaho_permisos_epp
    items.push({
      id: 'sys-siaho-consolidado',
      folderId: '12_siaho_permisos_epp',
      name: 'Registro_SIAHO_Incidentes_EPP.json',
      extension: 'JSON',
      fileCategory: 'data',
      sizeLabel: `${siahoIncidents.length + siahoUnsafeActs.length + siahoEppInspections.length} reg.`,
      sizeBytesApprox: 220,
      tankTag: 'Todos',
      description: `Incidentes (${siahoIncidents.length}), Actos Inseguros (${siahoUnsafeActs.length}), EPP (${siahoEppInspections.length})`,
      sourceLabel: 'Módulo SIAHO',
      previewKind: 'text_builder',
      buildBlob: async () =>
        new Blob(
          [
            JSON.stringify(
              {
                generadoEn: new Date().toISOString(),
                incidentes: siahoIncidents,
                actosInseguros: siahoUnsafeActs,
                inspeccionesEpp: siahoEppInspections,
              },
              null,
              2
            ),
          ],
          { type: 'application/json;charset=utf-8' }
        ),
    });

    // 7. System Multimedia References (12 items from Galería Multimedia) in 11_evidencia_audiovisual
    MEDIA_ITEMS.forEach((m) => {
      items.push({
        id: `sys-media-${m.id}`,
        folderId: '11_evidencia_audiovisual',
        name: `${m.relatedOtCode}_${m.id}.${m.kind === 'video' ? 'txt' : 'jpg'}`,
        extension: m.kind === 'video' ? 'VIDEO-REF' : 'JPG',
        fileCategory: m.kind === 'video' ? 'video' : 'image',
        sizeLabel: m.kind === 'video' ? `${m.durationSec ?? 15}s` : 'Ref. Técnica',
        sizeBytesApprox: 280,
        tankTag: m.tanks.join(', '),
        otCode: m.relatedOtCode,
        description: `${m.title} — ${m.norma}`,
        sourceLabel: `Galería ${m.modality}`,
        previewKind: m.kind === 'video' ? 'image_url' : 'image_url',
        assetUrl: m.imageSrc,
        buildBlob: async () => {
          const resp = await fetch(m.imageSrc);
          return await resp.blob();
        },
      });
    });

    // 8. Local Camera / Field Evidences captured in OTs (from IndexedDB evidenceStorage) in 11_evidencia_audiovisual
    localEvidences.forEach((ev) => {
      const ext = inferFileExtension(ev.title, ev.mimeType);
      items.push({
        id: `sys-ev-${ev.id}`,
        folderId: '11_evidencia_audiovisual',
        name: `${ev.otCode}_${ev.title.replace(/[^a-zA-Z0-9_\-]/g, '_').slice(0, 48)}.${ext.toLowerCase()}`,
        extension: ext,
        fileCategory: ev.kind === 'video' ? 'video' : 'image',
        sizeLabel: formatArchiveBytes(ev.sizeBytes),
        sizeBytesApprox: ev.sizeBytes,
        tankTag: ev.tank,
        otCode: ev.otCode,
        description: ev.notes || `Testigo capturado en campo (${ev.modality})`,
        sourceLabel: 'Cámara OT (Local)',
        previewKind: 'evidence_blob',
        evidenceRecord: ev,
        buildBlob: async () => ev.blob,
      });
    });

    return items;
  }, [
    workOrders,
    archetypes,
    fieldStateMap,
    programStartDate,
    qaReports,
    tankApi653Evaluations,
    siahoIncidents,
    siahoUnsafeActs,
    siahoEppInspections,
    localEvidences,
  ]);

  // Folder counts & totals
  const filesByFolderId = useMemo(() => {
    const map: Record<string, ArchiveFileRecord[]> = {};
    storedFiles.forEach((f) => {
      if (!map[f.folderId]) map[f.folderId] = [];
      map[f.folderId].push(f);
    });
    return map;
  }, [storedFiles]);

  const systemItemsByFolderId = useMemo(() => {
    const map: Record<string, SystemVirtualItem[]> = {};
    systemItems.forEach((item) => {
      if (!map[item.folderId]) map[item.folderId] = [];
      map[item.folderId].push(item);
    });
    return map;
  }, [systemItems]);

  const rootShortcutItems = useMemo(
    () => systemItems.filter((item) => item.isRootShortcut),
    [systemItems]
  );

  // Filtered folders according to tab & search query
  const filteredFolders = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return folders.filter((folder) => {
      if (filterTab === 'registros' && folder.category !== 'registros' && folder.category !== 'personalizado') {
        return false;
      }
      if (filterTab === 'normativa_api' && folder.category !== 'normativa_api') {
        return false;
      }
      if (filterTab === 'sistema_sgm' && folder.category !== 'sistema_sgm') {
        return false;
      }
      if (!q) return true;
      const matchFolder =
        folder.name.toLowerCase().includes(q) ||
        folder.description.toLowerCase().includes(q);
      const childFiles = filesByFolderId[folder.id] ?? [];
      const matchStored = childFiles.some(
        (f) =>
          f.name.toLowerCase().includes(q) ||
          f.otCode.toLowerCase().includes(q) ||
          f.tankTag.toLowerCase().includes(q)
      );
      const childSys = systemItemsByFolderId[folder.id] ?? [];
      const matchSys = childSys.some(
        (s) =>
          s.name.toLowerCase().includes(q) ||
          (s.otCode ?? '').toLowerCase().includes(q) ||
          s.tankTag.toLowerCase().includes(q)
      );
      return matchFolder || matchStored || matchSys;
    });
  }, [folders, filterTab, searchQuery, filesByFolderId, systemItemsByFolderId]);

  // Global search matching files across ALL folders
  const searchMatchingFiles = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return [];
    return storedFiles.filter(
      (f) =>
        f.name.toLowerCase().includes(q) ||
        f.extension.toLowerCase().includes(q) ||
        f.tankTag.toLowerCase().includes(q) ||
        f.otCode.toLowerCase().includes(q) ||
        f.notes.toLowerCase().includes(q)
    );
  }, [storedFiles, searchQuery]);

  const searchMatchingSystemItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return [];
    return systemItems.filter(
      (s) =>
        s.name.toLowerCase().includes(q) ||
        s.extension.toLowerCase().includes(q) ||
        s.tankTag.toLowerCase().includes(q) ||
        (s.otCode ?? '').toLowerCase().includes(q) ||
        s.description.toLowerCase().includes(q)
    );
  }, [systemItems, searchQuery]);

  const activeFolder = useMemo(
    () => folders.find((f) => f.id === selectedFolderId) ?? null,
    [folders, selectedFolderId]
  );

  // Total stats shown above explorer
  const totalStoredSizeBytes = useMemo(
    () =>
      storedFiles.reduce((acc, f) => acc + f.sizeBytes, 0) +
      systemItems.reduce((acc, s) => acc + s.sizeBytesApprox, 0),
    [storedFiles, systemItems]
  );

  const totalFilesCount = storedFiles.length + systemItems.length;

  const showToast = useCallback((msg: string) => {
    setActionToast(msg);
    window.setTimeout(() => {
      setActionToast((curr) => (curr === msg ? null : curr));
    }, 4000);
  }, []);

  // Google Auth handlers
  const handleConnectGoogle = async () => {
    setAuthLoading(true);
    setAuthError(null);
    try {
      await signInWithGooglePopup();
      showToast('Cuenta Google conectada. Sincronizando archivador en tiempo real...');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'No se pudo iniciar sesión con Google.';
      setAuthError(msg);
    } finally {
      setAuthLoading(false);
    }
  };

  const handleDisconnectGoogle = async () => {
    setAuthLoading(true);
    try {
      await signOutFirebase();
      showToast('Sesión de Google cerrada. Trabajando en almacenamiento local.');
    } finally {
      setAuthLoading(false);
    }
  };

  // Folder Create / Rename / Delete handlers
  const openCreateFolderModal = (defaultCat?: ArchiveCategory) => {
    setFolderNameInput('');
    setFolderDescInput('');
    setFolderCategoryInput(
      defaultCat ??
        (filterTab === 'normativa_api'
          ? 'normativa_api'
          : filterTab === 'sistema_sgm'
            ? 'sistema_sgm'
            : 'registros')
    );
    setFolderColorInput('sky');
    setFolderModal({ mode: 'create', defaultCategory: defaultCat });
  };

  const openEditFolderModal = (folder: ArchiveFolderRecord) => {
    setFolderNameInput(folder.name);
    setFolderDescInput(folder.description);
    setFolderCategoryInput(folder.category);
    setFolderColorInput(folder.color || 'sky');
    setFolderModal({ mode: 'edit', folder });
  };

  const handleSubmitFolderModal = async () => {
    const cleanName = folderNameInput.trim();
    if (!cleanName) return;
    setFolderSaving(true);
    try {
      if (folderModal?.mode === 'create') {
        if (firebaseUser && firebaseUser.emailVerified) {
          const newId = await createFolderCloud(firebaseUser.uid, {
            name: cleanName,
            description: folderDescInput.trim(),
            category: folderCategoryInput,
            color: folderColorInput,
          });
          setSelectedFolderId(newId);
        } else {
          const nowIso = new Date().toISOString();
          const newFolder: ArchiveFolderRecord = {
            id: generateUniqueArchiveId('carpeta'),
            ownerId: 'local',
            name: cleanName.slice(0, 120),
            description: folderDescInput.trim().slice(0, 300),
            category: folderCategoryInput,
            parentId: 'root',
            color: folderColorInput,
            iconKey: 'folder',
            sortOrder: 500 + localFolders.length,
            isSystemFolder: false,
            systemKey: '',
            createdAtIso: nowIso,
            updatedAtIso: nowIso,
            syncedToCloud: false,
          };
          const next = [...localFolders, newFolder];
          setLocalFolders(next);
          saveLocalArchiveFolders(next);
          setSelectedFolderId(newFolder.id);
        }
        showToast(`Carpeta "${cleanName}" creada permanentemente.`);
      } else if (folderModal?.mode === 'edit' && folderModal.folder) {
        const target = folderModal.folder;
        if (firebaseUser && firebaseUser.emailVerified) {
          await updateFolderCloud(firebaseUser.uid, target.id, {
            name: cleanName,
            description: folderDescInput.trim(),
            category: folderCategoryInput,
            color: folderColorInput,
          });
        } else {
          const nowIso = new Date().toISOString();
          const next = localFolders.map((f) =>
            f.id === target.id
              ? {
                  ...f,
                  name: cleanName.slice(0, 120),
                  description: folderDescInput.trim().slice(0, 300),
                  category: folderCategoryInput,
                  color: folderColorInput,
                  updatedAtIso: nowIso,
                }
              : f
          );
          setLocalFolders(next);
          saveLocalArchiveFolders(next);
        }
        showToast(`Nombre y detalles de "${cleanName}" actualizados.`);
      }
      setFolderModal(null);
    } catch (err) {
      setCloudErrorMsg(err instanceof Error ? err.message : 'Error guardando carpeta.');
    } finally {
      setFolderSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteConfirmModal) return;
    setIsDeleting(true);
    try {
      if (deleteConfirmModal.kind === 'folder') {
        const target = deleteConfirmModal.folder;
        const childFiles = filesByFolderId[target.id] ?? [];
        if (firebaseUser && firebaseUser.emailVerified) {
          await deleteFolderAndFilesCloud(firebaseUser.uid, target.id, childFiles);
        } else {
          for (const file of childFiles) {
            await deleteLocalArchiveBlob(file.id);
          }
          const nextFiles = localFiles.filter((f) => f.folderId !== target.id);
          setLocalFiles(nextFiles);
          saveLocalArchiveFiles(nextFiles);

          const nextFolders = localFolders.filter((f) => f.id !== target.id);
          setLocalFolders(nextFolders);
          saveLocalArchiveFolders(nextFolders);
          markSystemFolderDeletedLocally(target.id);
        }
        if (selectedFolderId === target.id) {
          setSelectedFolderId(null);
        }
        showToast(`Carpeta "${target.name}" eliminada.`);
      } else {
        const targetFile = deleteConfirmModal.file;
        if (firebaseUser && firebaseUser.emailVerified) {
          await deleteFileCloud(firebaseUser.uid, targetFile.id);
        } else {
          await deleteLocalArchiveBlob(targetFile.id);
          const nextFiles = localFiles.filter((f) => f.id !== targetFile.id);
          setLocalFiles(nextFiles);
          saveLocalArchiveFiles(nextFiles);
        }
        showToast(`Archivo "${targetFile.name}" eliminado permanentemente.`);
      }
      setDeleteConfirmModal(null);
    } catch (err) {
      setCloudErrorMsg(err instanceof Error ? err.message : 'No se pudo completar la eliminación.');
    } finally {
      setIsDeleting(false);
    }
  };

  // Upload Files / Camera Capture
  const openUploadForFolder = (folderId?: string) => {
    const fallbackFolderId =
      folderId ??
      selectedFolderId ??
      folders[0]?.id ??
      '01_diseno_construccion';
    setUploadTargetFolderId(fallbackFolderId);
    setUploadPendingFiles([]);
    setUploadProgressPct(0);
    setUploadError(null);
    setUploadModalOpen(true);
  };

  const handleSelectedInputFiles = (e: ChangeEvent<HTMLInputElement>) => {
    const list = e.target.files ? Array.from(e.target.files) : [];
    e.target.value = '';
    if (list.length === 0) return;
    const oversized = list.find((f) => f.size > MAX_ARCHIVE_FILE_BYTES);
    if (oversized) {
      setUploadError(
        `"${oversized.name}" supera el límite de ${formatArchiveBytes(MAX_ARCHIVE_FILE_BYTES)} por archivo.`
      );
      return;
    }
    const empty = list.find((f) => f.size === 0);
    if (empty) {
      setUploadError(`"${empty.name}" está vacío (0 bytes).`);
      return;
    }
    setUploadError(null);
    setUploadPendingFiles((prev) => [...prev, ...list]);
  };

  const handleUploadSubmit = async () => {
    if (uploadPendingFiles.length === 0) return;
    setIsUploading(true);
    setUploadError(null);
    setUploadProgressPct(5);

    try {
      const total = uploadPendingFiles.length;
      for (let i = 0; i < total; i += 1) {
        const rawFile = uploadPendingFiles[i];
        let finalBlob: Blob = rawFile;
        let finalMime = rawFile.type || 'application/octet-stream';

        // Keep original unless it's a huge camera photo (>2.5MB) to save bandwidth while keeping HD clarity
        if (rawFile.type.startsWith('image/') && rawFile.size > 2.5 * 1024 * 1024) {
          const optimized = await optimizeCapturedImage(rawFile);
          finalBlob = optimized.blob;
          finalMime = optimized.mimeType;
        }

        const sourceType =
          rawFile.name.startsWith('image_') || rawFile.name.startsWith('IMG_')
            ? 'camera_capture'
            : 'user_upload';

        if (firebaseUser && firebaseUser.emailVerified) {
          await uploadBlobToCloud(firebaseUser.uid, firebaseUser.email ?? '', {
            folderId: uploadTargetFolderId,
            name: rawFile.name,
            mimeType: finalMime,
            tankTag: uploadTankTag,
            otCode: uploadOtCode.trim(),
            notes: uploadNotes.trim(),
            sourceType,
            blob: finalBlob,
            onProgress: (pct) => {
              const overall = Math.round(((i + pct / 100) / total) * 100);
              setUploadProgressPct(overall);
            },
          });
        } else {
          const fileId = generateUniqueArchiveId('archivo');
          await saveLocalArchiveBlob(fileId, finalBlob);
          const nowIso = new Date().toISOString();
          const newRecord: ArchiveFileRecord = {
            id: fileId,
            ownerId: 'local',
            folderId: uploadTargetFolderId,
            name: rawFile.name.slice(0, 180),
            extension: inferFileExtension(rawFile.name, finalMime),
            mimeType: finalMime.slice(0, 120),
            fileCategory: inferFileCategory(rawFile.name, finalMime),
            sizeBytes: finalBlob.size,
            chunkCount: 1,
            tankTag: uploadTankTag,
            otCode: uploadOtCode.trim().slice(0, 40),
            notes: uploadNotes.trim().slice(0, 600),
            sourceType,
            uploadedByEmail: '',
            createdAtIso: nowIso,
            updatedAtIso: nowIso,
            syncedToCloud: false,
          };
          setLocalFiles((prev) => {
            const next = [newRecord, ...prev];
            saveLocalArchiveFiles(next);
            return next;
          });
          setUploadProgressPct(Math.round(((i + 1) / total) * 100));
        }
      }

      setUploadModalOpen(false);
      setSelectedFolderId(uploadTargetFolderId);
      showToast(
        `${uploadPendingFiles.length} ${uploadPendingFiles.length === 1 ? 'archivo guardado' : 'archivos guardados'} ${firebaseUser ? 'y sincronizados en la nube' : 'en el archivador local'}.`
      );
    } catch (err) {
      setUploadError(
        err instanceof Error ? err.message : 'Ocurrió un error al guardar los archivos.'
      );
    } finally {
      setIsUploading(false);
    }
  };

  // Edit File Metadata / Rename / Move Folder
  const openEditFile = (file: ArchiveFileRecord) => {
    setEditFileName(file.name);
    setEditFileFolderId(file.folderId);
    setEditFileTank(file.tankTag || 'General');
    setEditFileOt(file.otCode || '');
    setEditFileNotes(file.notes || '');
    setEditFileModal(file);
  };

  const handleSaveEditFile = async () => {
    if (!editFileModal || !editFileName.trim()) return;
    setEditFileSaving(true);
    try {
      if (firebaseUser && firebaseUser.emailVerified) {
        await updateFileMetadataCloud(firebaseUser.uid, editFileModal.id, {
          name: editFileName.trim(),
          folderId: editFileFolderId,
          tankTag: editFileTank,
          otCode: editFileOt.trim(),
          notes: editFileNotes.trim(),
        });
      } else {
        const nowIso = new Date().toISOString();
        const next = localFiles.map((f) =>
          f.id === editFileModal.id
            ? {
                ...f,
                name: editFileName.trim().slice(0, 180),
                folderId: editFileFolderId,
                tankTag: editFileTank,
                otCode: editFileOt.trim().slice(0, 40),
                notes: editFileNotes.trim().slice(0, 600),
                updatedAtIso: nowIso,
              }
            : f
        );
        setLocalFiles(next);
        saveLocalArchiveFiles(next);
      }
      setEditFileModal(null);
      showToast(`Archivo "${editFileName.trim()}" actualizado.`);
    } catch (err) {
      setCloudErrorMsg(err instanceof Error ? err.message : 'No se pudo actualizar el archivo.');
    } finally {
      setEditFileSaving(false);
    }
  };

  // Preview / Download Stored File
  const handlePreviewStoredFile = async (file: ArchiveFileRecord) => {
    setPreviewState({
      title: file.name,
      extension: file.extension,
      mimeType: file.mimeType,
      category: file.fileCategory,
      subtitle: `${formatArchiveBytes(file.sizeBytes)} · ${file.tankTag}${file.otCode ? ` · ${file.otCode}` : ''}`,
      url: null,
      textContent: null,
      blob: null,
      loading: true,
      error: null,
    });

    try {
      const blob = await resolveFileBlob(firebaseUser?.uid ?? null, file);
      if (!blob) {
        setPreviewState((prev) =>
          prev ? { ...prev, loading: false, error: 'No se encontró el contenido binario del archivo.' } : null
        );
        return;
      }

      const isTextLike =
        file.fileCategory === 'data' ||
        ['TXT', 'CSV', 'JSON', 'XML', 'MD', 'DXF', 'SVG'].includes(file.extension.toUpperCase());

      let textContent: string | null = null;
      if (isTextLike && blob.size < 2 * 1024 * 1024) {
        textContent = await blob.text();
      }
      const url = URL.createObjectURL(blob);
      setPreviewState((prev) =>
        prev
          ? {
              ...prev,
              url,
              textContent,
              blob,
              loading: false,
            }
          : null
      );
    } catch (err) {
      setPreviewState((prev) =>
        prev
          ? {
              ...prev,
              loading: false,
              error: err instanceof Error ? err.message : 'Error descargando archivo desde la nube.',
            }
          : null
      );
    }
  };

  const handleDownloadStoredFile = async (file: ArchiveFileRecord) => {
    try {
      const blob = await resolveFileBlob(firebaseUser?.uid ?? null, file);
      if (!blob) {
        showToast('No se pudo obtener el archivo para descargar.');
        return;
      }
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = file.name;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (err) {
      setCloudErrorMsg(err instanceof Error ? err.message : 'Error al descargar archivo.');
    }
  };

  // Preview / Download System Virtual Item
  const handlePreviewSystemItem = async (item: SystemVirtualItem) => {
    setPreviewState({
      title: item.name,
      extension: item.extension,
      mimeType: item.fileCategory === 'document' ? 'application/pdf' : 'application/octet-stream',
      category: item.fileCategory,
      subtitle: `${item.sourceLabel} · ${item.tankTag}${item.otCode ? ` · ${item.otCode}` : ''}`,
      url: item.assetUrl ?? null,
      textContent: null,
      blob: null,
      loading: true,
      error: null,
    });

    try {
      const blob = await item.buildBlob();
      const url = URL.createObjectURL(blob);
      let textContent: string | null = null;
      if (item.previewKind === 'text_builder' && blob.size < 2 * 1024 * 1024) {
        textContent = await blob.text();
      }
      setPreviewState((prev) =>
        prev
          ? {
              ...prev,
              url,
              textContent,
              blob,
              mimeType: blob.type || prev.mimeType,
              loading: false,
            }
          : null
      );
    } catch (err) {
      setPreviewState((prev) =>
        prev
          ? {
              ...prev,
              loading: false,
              error: err instanceof Error ? err.message : 'No se pudo generar la vista previa.',
            }
          : null
      );
    }
  };

  const handleDownloadSystemItem = async (item: SystemVirtualItem) => {
    try {
      const blob = await item.buildBlob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = item.name;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (err) {
      setCloudErrorMsg(err instanceof Error ? err.message : 'Error al exportar documento del sistema.');
    }
  };

  // Backup a local system/camera item directly into Google Cloud Firestore
  const handleBackupSystemItemToCloud = async (item: SystemVirtualItem) => {
    if (!firebaseUser || !firebaseUser.emailVerified) {
      void handleConnectGoogle();
      return;
    }
    setBackingUpEvidenceId(item.id);
    try {
      const blob = await item.buildBlob();
      const targetFolderId = folders.some((f) => f.id === item.folderId)
        ? item.folderId
        : folders[0]?.id ?? '11_evidencia_audiovisual';
      await uploadBlobToCloud(firebaseUser.uid, firebaseUser.email ?? '', {
        folderId: targetFolderId,
        name: item.name,
        mimeType: blob.type || 'application/octet-stream',
        tankTag: item.tankTag.slice(0, 20),
        otCode: item.otCode ?? '',
        notes: item.description.slice(0, 600),
        sourceType: 'system_sync',
        blob,
      });
      showToast(`"${item.name}" respaldado permanentemente en tu nube Google.`);
    } catch (err) {
      setCloudErrorMsg(err instanceof Error ? err.message : 'No se pudo respaldar en la nube.');
    } finally {
      setBackingUpEvidenceId(null);
    }
  };

  const handleSyncAllSystemRecordsToCloud = async () => {
    if (!firebaseUser || !firebaseUser.emailVerified) {
      void handleConnectGoogle();
      return;
    }
    setSyncingSystemPack(true);
    try {
      await restoreDefaultSystemFoldersCloud(firebaseUser.uid);
      const existingNames = new Set(storedFiles.map((f) => f.name));
      let uploaded = 0;

      // Sync local camera evidences + root system snapshots that aren't backed up yet
      const toSync = [
        ...rootShortcutItems,
        ...systemItems.filter((s) => s.previewKind === 'evidence_blob'),
      ];
      for (const item of toSync) {
        if (existingNames.has(item.name)) continue;
        const blob = await item.buildBlob();
        if (blob.size > MAX_ARCHIVE_FILE_BYTES) continue;
        await uploadBlobToCloud(firebaseUser.uid, firebaseUser.email ?? '', {
          folderId: item.folderId,
          name: item.name,
          mimeType: blob.type || 'application/octet-stream',
          tankTag: item.tankTag.slice(0, 20),
          otCode: item.otCode ?? '',
          notes: item.description.slice(0, 600),
          sourceType: 'system_sync',
          blob,
        });
        uploaded += 1;
      }

      showToast(
        uploaded > 0
          ? `Sincronización completa: ${uploaded} registros del sistema respaldados en la nube.`
          : 'Carpetas clave verificadas y todos los registros del sistema al día.'
      );
    } catch (err) {
      setCloudErrorMsg(err instanceof Error ? err.message : 'Error sincronizando registros del sistema.');
    } finally {
      setSyncingSystemPack(false);
    }
  };

  const handleRestoreKeyFolders = async () => {
    if (firebaseUser && firebaseUser.emailVerified) {
      await restoreDefaultSystemFoldersCloud(firebaseUser.uid);
    } else {
      const restored = restoreAllSystemFoldersLocally();
      setLocalFolders(restored);
    }
    showToast('Carpetas clave API 653 y del sistema SGM restauradas.');
  };

  const closePreviewModal = () => {
    if (previewState?.url && previewState.url.startsWith('blob:')) {
      URL.revokeObjectURL(previewState.url);
    }
    setPreviewState(null);
  };

  // Folder groups in Tree
  const treeGroups = useMemo<
    { key: ArchiveCategory; label: string; items: ArchiveFolderRecord[] }[]
  >(() => {
    const groups: { key: ArchiveCategory; label: string; items: ArchiveFolderRecord[] }[] = [
      {
        key: 'normativa_api',
        label: 'normativa_api',
        items: folders.filter((f) => f.category === 'normativa_api'),
      },
      {
        key: 'registros',
        label: 'registros',
        items: folders.filter((f) => f.category === 'registros'),
      },
      {
        key: 'sistema_sgm',
        label: 'sistema_sgm',
        items: folders.filter((f) => f.category === 'sistema_sgm'),
      },
      {
        key: 'personalizado',
        label: 'carpetas_personalizadas',
        items: folders.filter((f) => f.category === 'personalizado'),
      },
    ];
    return groups.filter((g) => g.items.length > 0);
  }, [folders]);

  const activeFolderStoredFiles = activeFolder ? filesByFolderId[activeFolder.id] ?? [] : [];
  const activeFolderSystemItems = activeFolder
    ? systemItemsByFolderId[activeFolder.id] ?? []
    : [];

  return (
    <div className="min-w-0 space-y-4 rounded-2xl border border-slate-800 bg-[#070d19] p-3.5 text-slate-100 shadow-2xl sm:p-6">
      {/* Top Header (Matches Screenshot 2) */}
      <div className="flex flex-col gap-3.5 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex items-start gap-3">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-sky-500/35 bg-sky-950/50 text-sky-400 shadow-inner">
            <Database className="h-6 w-6" />
          </div>
          <div className="min-w-0">
            <h2 className="text-xl font-extrabold tracking-tight text-white sm:text-2xl">
              Registro <span className="text-sky-400">API 653</span>
            </h2>
            <p className="text-xs text-slate-400 sm:text-sm">
              Organización normativa y trazabilidad · Sincronización en tiempo real
            </p>
          </div>
        </div>

        {/* Action Buttons: Conectar Google | Guardar archivos | Nueva carpeta */}
        <div className="flex flex-wrap items-center gap-2">
          {firebaseUser ? (
            <div className="inline-flex items-center gap-2 rounded-xl border border-emerald-500/40 bg-emerald-950/50 px-3 py-2 text-xs font-semibold text-emerald-200">
              <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
              <span className="max-w-[160px] truncate">{firebaseUser.email}</span>
              <button
                type="button"
                onClick={() => void handleDisconnectGoogle()}
                disabled={authLoading}
                title="Cerrar sesión de Google"
                className="ml-1 inline-flex items-center gap-1 rounded-md bg-slate-900/70 px-1.5 py-0.5 text-[11px] text-slate-300 hover:bg-slate-800 hover:text-white"
              >
                <LogOut className="h-3 w-3" />
                Salir
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => void handleConnectGoogle()}
              disabled={authLoading}
              className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-3.5 py-2 text-xs font-bold text-slate-950 shadow-sm transition-colors hover:bg-emerald-400 disabled:opacity-60 sm:text-sm"
            >
              {authLoading ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Cloud className="h-4 w-4" />
              )}
              <span>Conectar Google</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => openUploadForFolder()}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-900 px-3.5 py-2 text-xs font-semibold text-slate-100 transition-colors hover:border-sky-500/60 hover:bg-slate-800 sm:text-sm"
          >
            <Upload className="h-4 w-4 text-sky-400" />
            <span>Guardar archivos</span>
          </button>

          <button
            type="button"
            onClick={() => openCreateFolderModal()}
            className="inline-flex items-center gap-2 rounded-xl bg-sky-500 px-3.5 py-2 text-xs font-bold text-slate-950 shadow-sm transition-colors hover:bg-sky-400 sm:text-sm"
          >
            <FolderPlus className="h-4 w-4" />
            <span>Nueva carpeta</span>
          </button>
        </div>
      </div>

      {/* Global Real-Time Sync Banner (Matches Screenshot 2) */}
      {!firebaseUser ? (
        <div className="rounded-2xl border border-sky-500/35 bg-gradient-to-br from-[#0b172c] to-[#081224] p-4 shadow-lg">
          <div className="flex items-start gap-3">
            <Cloud className="mt-0.5 h-5 w-5 shrink-0 text-sky-400" />
            <p className="text-xs leading-relaxed text-slate-200 sm:text-sm">
              <strong className="text-white">Sincronización mundial en tiempo real:</strong> Conecta tu cuenta Google para que cada carpeta y archivo guardado (documentos, fotos, planos, vídeos) se actualice automáticamente en cualquier dispositivo y lugar del mundo.
            </p>
          </div>
          {authError && (
            <div className="mt-2.5 rounded-lg border border-rose-500/40 bg-rose-950/40 px-3 py-2 text-xs text-rose-200">
              {authError}
            </div>
          )}
          <button
            type="button"
            onClick={() => void handleConnectGoogle()}
            disabled={authLoading}
            className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl bg-sky-500 px-4 py-2.5 text-sm font-bold text-slate-950 transition-colors hover:bg-sky-400 disabled:opacity-60"
          >
            {authLoading ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <CloudUpload className="h-4 w-4" />
            )}
            <span>Activar sincronización</span>
          </button>
        </div>
      ) : (
        <div className="flex flex-col gap-2.5 rounded-2xl border border-emerald-500/35 bg-emerald-950/20 p-3.5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2.5 text-xs text-emerald-100">
            {isOnline ? (
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
            ) : (
              <CloudOff className="h-4 w-4 shrink-0 text-amber-400" />
            )}
            <div>
              <span className="font-bold text-white">
                {!isOnline
                  ? 'Sin conexión (caché offline activa · sincronizará al reconectar)'
                  : cloudStatus === 'syncing'
                    ? 'Sincronizando carpetas y archivos en tiempo real...'
                    : 'Sincronización mundial activa en tiempo real'}
              </span>
              {cloudLastSyncIso && (
                <span className="ml-2 font-mono text-[11px] text-emerald-300/90">
                  · Última actualización: {new Date(cloudLastSyncIso).toLocaleTimeString('es-VE')}
                </span>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void handleSyncAllSystemRecordsToCloud()}
              disabled={syncingSystemPack}
              className="inline-flex items-center gap-1.5 rounded-lg border border-sky-500/40 bg-sky-500/15 px-3 py-1.5 text-xs font-semibold text-sky-300 hover:bg-sky-500/25 disabled:opacity-60"
            >
              {syncingSystemPack ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <RefreshCw className="h-3.5 w-3.5" />
              )}
              <span>Respaldar registros SGM en Nube</span>
            </button>
            <button
              type="button"
              onClick={() => void handleRestoreKeyFolders()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs font-semibold text-slate-300 hover:border-slate-500 hover:text-white"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Restaurar carpetas clave</span>
            </button>
          </div>
        </div>
      )}

      {cloudErrorMsg && (
        <div className="flex items-start justify-between gap-2 rounded-xl border border-rose-500/40 bg-rose-950/40 px-3.5 py-2.5 text-xs text-rose-200">
          <div className="flex items-start gap-2">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
            <span>{cloudErrorMsg}</span>
          </div>
          <button
            type="button"
            onClick={() => setCloudErrorMsg(null)}
            className="text-rose-300 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {actionToast && (
        <div className="flex items-center justify-between gap-2 rounded-xl border border-emerald-500/40 bg-emerald-950/60 px-3.5 py-2 text-xs font-semibold text-emerald-200">
          <span className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 text-emerald-400" />
            {actionToast}
          </span>
          <button type="button" onClick={() => setActionToast(null)}>
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Search Bar */}
      <div className="relative">
        <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
        <input
          ref={searchInputRef}
          type="text"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="Buscar carpetas o archivos por nombre, OT, tanque o extensión..."
          className="w-full rounded-xl border border-slate-700/80 bg-[#0b1324] py-2.5 pl-10 pr-10 text-xs text-slate-100 placeholder:text-slate-500 focus:border-sky-500 focus:outline-none sm:text-sm"
        />
        {searchQuery && (
          <button
            type="button"
            onClick={() => setSearchQuery('')}
            aria-label="Limpiar búsqueda"
            className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>

      {/* Category Filter Tabs + View Switcher + Live Counter */}
      <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-1 rounded-xl border border-slate-800 bg-[#0b1324] p-1">
          {(
            [
              { id: 'registros', label: 'Registros' },
              { id: 'normativa_api', label: 'Normativa API' },
              { id: 'sistema_sgm', label: 'Sistema SGM' },
              { id: 'todas', label: 'Todas las carpetas' },
            ] as { id: FilterTab; label: string }[]
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                setFilterTab(tab.id);
                setSelectedFolderId(null);
              }}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                filterTab === tab.id
                  ? 'bg-slate-800 text-white shadow-sm'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex items-center gap-1 rounded-xl border border-slate-800 bg-[#0b1324] p-1">
            <button
              type="button"
              onClick={() => setViewMode('tarjetas')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                viewMode === 'tarjetas'
                  ? 'border border-sky-500/50 bg-sky-950/60 text-sky-300'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <LayoutGrid className="h-3.5 w-3.5" />
              <span>Tarjetas</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('lista')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                viewMode === 'lista'
                  ? 'border border-sky-500/50 bg-sky-950/60 text-sky-300'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <List className="h-3.5 w-3.5" />
              <span>Lista Detallada</span>
            </button>
          </div>

          <div className="font-mono text-xs font-medium text-slate-400 tabular-nums">
            {folders.length} carpetas • {totalFilesCount} archivos • {formatArchiveBytes(totalStoredSizeBytes)}
          </div>
        </div>
      </div>

      {/* macOS-Style Dark EXPLORADOR Window (Matches Screenshot 1 & 2) */}
      <div className="overflow-hidden rounded-2xl border border-slate-800 bg-[#080f1e] shadow-xl">
        {/* Window Top Bar */}
        <div className="flex items-center justify-between border-b border-slate-800/90 bg-[#0b1426] px-4 py-2.5">
          <div className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-rose-500" />
            <span className="h-2.5 w-2.5 rounded-full bg-amber-400" />
            <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" />
          </div>
          <div className="font-mono text-[11px] font-bold tracking-[0.2em] text-slate-400">
            EXPLORADOR
          </div>
          <button
            type="button"
            onClick={() => openCreateFolderModal()}
            className="inline-flex items-center gap-1 rounded-md border border-sky-500/35 bg-sky-500/10 px-2.5 py-1 text-xs font-semibold text-sky-400 hover:bg-sky-500/20"
          >
            <FolderPlus className="h-3.5 w-3.5" />
            <span>Nueva</span>
          </button>
        </div>

        {/* Window Split Body: Left Icon Rail + Explorer Tree */}
        <div className="flex min-w-0">
          {/* Left Icon Rail */}
          <div className="flex w-12 shrink-0 flex-col items-center gap-2 border-r border-slate-800/80 bg-[#070d1a] py-3">
            <button
              type="button"
              onClick={() => setRailMode('explorador')}
              title="Árbol del Explorador SGM_API653"
              className={`flex h-9 w-9 items-center justify-center rounded-lg border transition-colors ${
                railMode === 'explorador'
                  ? 'border-sky-500/60 bg-sky-950/60 text-sky-400'
                  : 'border-transparent text-slate-500 hover:text-slate-200'
              }`}
            >
              <FileText className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => {
                setRailMode('buscar');
                searchInputRef.current?.focus();
              }}
              title="Buscar en todo el archivador"
              className={`flex h-9 w-9 items-center justify-center rounded-lg border transition-colors ${
                railMode === 'buscar'
                  ? 'border-sky-500/60 bg-sky-950/60 text-sky-400'
                  : 'border-transparent text-slate-500 hover:text-slate-200'
              }`}
            >
              <Search className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => {
                setRailMode('carpetas');
                setFilterTab('todas');
                setSelectedFolderId(null);
              }}
              title="Ver todas las carpetas clave del sistema"
              className={`flex h-9 w-9 items-center justify-center rounded-lg border transition-colors ${
                railMode === 'carpetas'
                  ? 'border-sky-500/60 bg-sky-950/60 text-sky-400'
                  : 'border-transparent text-slate-500 hover:text-slate-200'
              }`}
            >
              <Folder className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => {
                setRailMode('nube');
                openUploadForFolder();
              }}
              title="Subir archivos o capturar foto/vídeo"
              className={`flex h-9 w-9 items-center justify-center rounded-lg border transition-colors ${
                railMode === 'nube'
                  ? 'border-sky-500/60 bg-sky-950/60 text-sky-400'
                  : 'border-transparent text-slate-500 hover:text-slate-200'
              }`}
            >
              <HardDrive className="h-4 w-4" />
            </button>
          </div>

          {/* Tree Content */}
          <div className="min-w-0 flex-1 p-3 sm:p-4">
            {/* Root Node: SGM_API653 */}
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => {
                  setRootExpanded((prev) => !prev);
                  setSelectedFolderId(null);
                }}
                className="flex items-center gap-1.5 font-mono text-xs font-bold tracking-wider text-white hover:text-sky-300 sm:text-sm"
              >
                {rootExpanded ? (
                  <ChevronDown className="h-4 w-4 text-slate-400" />
                ) : (
                  <ChevronRight className="h-4 w-4 text-slate-400" />
                )}
                <span>SGM_API653</span>
              </button>

              <button
                type="button"
                onClick={() => openUploadForFolder()}
                title="Guardar archivo en SGM_API653"
                className="rounded-md p-1.5 text-slate-400 hover:bg-slate-800 hover:text-sky-400"
              >
                <Upload className="h-4 w-4" />
              </button>
            </div>

            {rootExpanded && (
              <div className="mt-2 space-y-1 pl-3 sm:pl-4">
                {treeGroups.map((group) => {
                  const isExpanded = expandedGroups[group.key] ?? true;
                  return (
                    <div key={group.key}>
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedGroups((prev) => ({
                            ...prev,
                            [group.key]: !isExpanded,
                          }))
                        }
                        className="flex w-full items-center justify-between rounded-lg px-2 py-1.5 font-mono text-xs text-slate-300 hover:bg-slate-800/60"
                      >
                        <span className="flex items-center gap-2">
                          {isExpanded ? (
                            <ChevronDown className="h-3.5 w-3.5 text-slate-500" />
                          ) : (
                            <ChevronRight className="h-3.5 w-3.5 text-slate-500" />
                          )}
                          <span>{group.label}</span>
                        </span>
                        <span className="text-slate-500">{group.items.length}</span>
                      </button>

                      {isExpanded && (
                        <div className="mt-0.5 space-y-0.5 pl-4">
                          {group.items.map((folder) => {
                            const style = getFolderColorStyle(folder.color);
                            const count =
                              (filesByFolderId[folder.id]?.length ?? 0) +
                              (systemItemsByFolderId[folder.id]?.length ?? 0);
                            const isSelected = selectedFolderId === folder.id;
                            return (
                              <button
                                key={folder.id}
                                type="button"
                                onClick={() => setSelectedFolderId(folder.id)}
                                className={`flex w-full items-center justify-between rounded-lg px-2 py-1.5 font-mono text-xs transition-colors ${
                                  isSelected
                                    ? 'bg-sky-950/70 text-white ring-1 ring-sky-500/40'
                                    : 'text-slate-300 hover:bg-slate-800/50 hover:text-white'
                                }`}
                              >
                                <span className="flex min-w-0 items-center gap-2">
                                  <ChevronRight className="h-3 w-3 shrink-0 text-slate-600" />
                                  <Folder className={`h-4 w-4 shrink-0 fill-current ${style.icon}`} />
                                  <span className="truncate">{folder.name}</span>
                                </span>
                                <span className="ml-2 shrink-0 text-slate-500 tabular-nums">
                                  {count}
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })}

                {/* Root Quick-Access System Files (Matches Screenshot 1) */}
                <div className="mt-3 space-y-1 border-t border-slate-800/80 pt-3">
                  {rootShortcutItems.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => void handlePreviewSystemItem(item)}
                      className="flex w-full items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-left font-mono text-xs text-slate-200 transition-colors hover:bg-slate-800/60"
                    >
                      <span className="flex min-w-0 items-center gap-2.5">
                        <span
                          className={`inline-flex w-11 shrink-0 items-center justify-center rounded border px-1.5 py-0.5 text-[10px] font-bold ${getExtensionBadgeStyle(
                            item.extension,
                            item.fileCategory
                          )}`}
                        >
                          {item.extension}
                        </span>
                        <span className="truncate">{item.name}</span>
                      </span>
                      <span className="shrink-0 text-[10px] text-slate-500">
                        {item.sizeLabel}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Search Results across all files when user types a search query */}
      {searchQuery.trim() && (searchMatchingFiles.length > 0 || searchMatchingSystemItems.length > 0) && (
        <div className="space-y-2 rounded-2xl border border-sky-500/30 bg-[#0b1324] p-4">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-bold uppercase tracking-wider text-sky-300">
              Resultados de búsqueda en archivos ({searchMatchingFiles.length + searchMatchingSystemItems.length})
            </h3>
          </div>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {searchMatchingFiles.map((f) => (
              <div
                key={f.id}
                className="flex items-center justify-between gap-2 rounded-xl border border-slate-800 bg-slate-900/70 px-3 py-2"
              >
                <button
                  type="button"
                  onClick={() => void handlePreviewStoredFile(f)}
                  className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
                >
                  {renderCategoryIcon(f.fileCategory)}
                  <div className="min-w-0">
                    <div className="truncate text-xs font-semibold text-white">{f.name}</div>
                    <div className="truncate text-[11px] text-slate-400">
                      {f.extension} · {formatArchiveBytes(f.sizeBytes)} · {f.tankTag}
                    </div>
                  </div>
                </button>
                <div className="flex shrink-0 items-center gap-1">
                  <button
                    type="button"
                    onClick={() => void handleDownloadStoredFile(f)}
                    className="rounded p-1.5 text-slate-400 hover:bg-slate-800 hover:text-sky-300"
                    title="Descargar"
                  >
                    <Download className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
            {searchMatchingSystemItems.map((item) => (
              <div
                key={item.id}
                className="flex items-center justify-between gap-2 rounded-xl border border-slate-800 bg-slate-900/70 px-3 py-2"
              >
                <button
                  type="button"
                  onClick={() => void handlePreviewSystemItem(item)}
                  className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
                >
                  {renderCategoryIcon(item.fileCategory)}
                  <div className="min-w-0">
                    <div className="truncate text-xs font-semibold text-white">{item.name}</div>
                    <div className="truncate text-[11px] text-slate-400">
                      {item.sourceLabel} · {item.tankTag}
                    </div>
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => void handleDownloadSystemItem(item)}
                  className="rounded p-1.5 text-slate-400 hover:bg-slate-800 hover:text-sky-300"
                  title="Descargar"
                >
                  <Download className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Selected Folder View OR Folder Cards / Detailed List (Matches Screenshot 3) */}
      {activeFolder ? (
        <div className="space-y-4 rounded-2xl border border-slate-800 bg-[#0a1120] p-4">
          {/* Folder Header Bar */}
          <div className="flex flex-col gap-3 border-b border-slate-800 pb-3.5 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex min-w-0 items-center gap-3">
              <button
                type="button"
                onClick={() => setSelectedFolderId(null)}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-semibold text-slate-200 hover:border-sky-500/60 hover:text-white"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                <span>Carpetas</span>
              </button>
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <FolderOpen
                    className={`h-5 w-5 shrink-0 ${getFolderColorStyle(activeFolder.color).icon}`}
                  />
                  <h3 className="truncate font-mono text-sm font-bold text-white sm:text-base">
                    {activeFolder.name}
                  </h3>
                </div>
                <p className="truncate text-xs text-slate-400">{activeFolder.description}</p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => openUploadForFolder(activeFolder.id)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-sky-500 px-3 py-1.5 text-xs font-bold text-slate-950 hover:bg-sky-400"
              >
                <Upload className="h-3.5 w-3.5" />
                <span>Subir aquí</span>
              </button>
              <button
                type="button"
                onClick={() => openEditFolderModal(activeFolder)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs font-semibold text-slate-200 hover:border-sky-500/50"
              >
                <Pencil className="h-3.5 w-3.5" />
                <span>Editar nombre</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  setDeleteConfirmModal({
                    kind: 'folder',
                    folder: activeFolder,
                    childCount: activeFolderStoredFiles.length,
                  })
                }
                className="inline-flex items-center gap-1.5 rounded-lg border border-rose-500/35 bg-rose-950/30 px-2.5 py-1.5 text-xs font-semibold text-rose-300 hover:bg-rose-900/50"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>Eliminar</span>
              </button>
            </div>
          </div>

          {/* Stored User/Cloud Files inside Folder */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400">
                Archivos guardados en esta carpeta ({activeFolderStoredFiles.length})
              </h4>
            </div>

            {activeFolderStoredFiles.length === 0 ? (
              <div className="flex flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-slate-800 bg-slate-950/50 px-4 py-7 text-center">
                <Upload className="h-6 w-6 text-slate-500" />
                <p className="text-xs text-slate-400">
                  No hay archivos cargados aún en <strong>{activeFolder.name}</strong>. Sube documentos, fotos, planos DWG/PDF o vídeos aquí.
                </p>
                <button
                  type="button"
                  onClick={() => openUploadForFolder(activeFolder.id)}
                  className="mt-1 inline-flex items-center gap-1.5 rounded-lg border border-sky-500/40 bg-sky-500/15 px-3 py-1.5 text-xs font-semibold text-sky-300 hover:bg-sky-500/25"
                >
                  <Upload className="h-3.5 w-3.5" />
                  <span>Agregar archivos o fotos</span>
                </button>
              </div>
            ) : (
              <div className="space-y-2">
                {activeFolderStoredFiles.map((file) => (
                  <div
                    key={file.id}
                    className="flex flex-col gap-2.5 rounded-xl border border-slate-800 bg-[#0e172a] p-3 transition-colors hover:border-slate-700 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <button
                      type="button"
                      onClick={() => void handlePreviewStoredFile(file)}
                      className="flex min-w-0 flex-1 items-start gap-3 text-left"
                    >
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-slate-700 bg-slate-900">
                        {renderCategoryIcon(file.fileCategory)}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="truncate text-xs font-bold text-white sm:text-sm">
                            {file.name}
                          </span>
                          <span
                            className={`rounded border px-1.5 py-0.5 font-mono text-[10px] font-bold ${getExtensionBadgeStyle(
                              file.extension,
                              file.fileCategory
                            )}`}
                          >
                            {file.extension}
                          </span>
                          <span
                            className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                              file.syncedToCloud
                                ? 'bg-emerald-500/15 text-emerald-300'
                                : 'bg-amber-500/15 text-amber-300'
                            }`}
                          >
                            {file.syncedToCloud ? 'Nube en línea' : 'Local'}
                          </span>
                        </div>
                        <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-[11px] text-slate-400">
                          <span className="font-mono">{formatArchiveBytes(file.sizeBytes)}</span>
                          <span>·</span>
                          <span>{file.tankTag}</span>
                          {file.otCode && (
                            <>
                              <span>·</span>
                              <span className="font-mono text-sky-400">{file.otCode}</span>
                            </>
                          )}
                          <span>·</span>
                          <span>{new Date(file.updatedAtIso).toLocaleDateString('es-VE')}</span>
                        </div>
                        {file.notes && (
                          <p className="mt-1 truncate text-[11px] text-slate-500">{file.notes}</p>
                        )}
                      </div>
                    </button>

                    <div className="flex shrink-0 items-center justify-end gap-1.5">
                      <button
                        type="button"
                        onClick={() => void handlePreviewStoredFile(file)}
                        title="Ver / Reproducir"
                        className="rounded-lg border border-slate-700 bg-slate-900 p-2 text-slate-300 hover:border-sky-500/50 hover:text-sky-300"
                      >
                        <Eye className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDownloadStoredFile(file)}
                        title="Descargar archivo"
                        className="rounded-lg border border-slate-700 bg-slate-900 p-2 text-slate-300 hover:border-emerald-500/50 hover:text-emerald-300"
                      >
                        <Download className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => openEditFile(file)}
                        title="Renombrar / Editar / Mover"
                        className="rounded-lg border border-slate-700 bg-slate-900 p-2 text-slate-300 hover:border-amber-500/50 hover:text-amber-300"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteConfirmModal({ kind: 'file', file })}
                        title="Eliminar permanentemente"
                        className="rounded-lg border border-slate-700 bg-slate-900 p-2 text-slate-300 hover:border-rose-500/50 hover:text-rose-400"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Live System-Generated Items Linked to this Folder */}
          {activeFolderSystemItems.length > 0 && (
            <div className="space-y-2 border-t border-slate-800 pt-4">
              <h4 className="text-xs font-bold uppercase tracking-wider text-sky-300">
                Documentos y audiovisuales generados por el sistema SGM ({activeFolderSystemItems.length})
              </h4>
              <div className="space-y-2">
                {activeFolderSystemItems.map((item) => (
                  <div
                    key={item.id}
                    className="flex flex-col gap-2.5 rounded-xl border border-slate-800/90 bg-[#0b1528] p-3 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <button
                      type="button"
                      onClick={() => void handlePreviewSystemItem(item)}
                      className="flex min-w-0 flex-1 items-start gap-3 text-left"
                    >
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-sky-500/30 bg-sky-950/40">
                        {renderCategoryIcon(item.fileCategory)}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="truncate text-xs font-bold text-white sm:text-sm">
                            {item.name}
                          </span>
                          <span
                            className={`rounded border px-1.5 py-0.5 font-mono text-[10px] font-bold ${getExtensionBadgeStyle(
                              item.extension,
                              item.fileCategory
                            )}`}
                          >
                            {item.extension}
                          </span>
                          <span className="rounded bg-sky-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-sky-300">
                            {item.sourceLabel}
                          </span>
                        </div>
                        <div className="mt-0.5 text-[11px] text-slate-400">
                          {item.sizeLabel} · {item.tankTag}
                          {item.otCode ? ` · ${item.otCode}` : ''}
                        </div>
                        <p className="mt-0.5 truncate text-[11px] text-slate-500">
                          {item.description}
                        </p>
                      </div>
                    </button>

                    <div className="flex shrink-0 items-center justify-end gap-1.5">
                      <button
                        type="button"
                        onClick={() => void handlePreviewSystemItem(item)}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs font-semibold text-slate-200 hover:border-sky-500/50 hover:text-sky-300"
                      >
                        <Eye className="h-3.5 w-3.5" />
                        <span>Ver</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDownloadSystemItem(item)}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs font-semibold text-slate-200 hover:border-emerald-500/50 hover:text-emerald-300"
                      >
                        <Download className="h-3.5 w-3.5" />
                        <span>Descargar</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleBackupSystemItemToCloud(item)}
                        disabled={backingUpEvidenceId === item.id}
                        title="Guardar copia permanente en tu nube Google"
                        className="inline-flex items-center gap-1 rounded-lg border border-sky-500/40 bg-sky-500/15 px-2.5 py-1.5 text-xs font-semibold text-sky-300 hover:bg-sky-500/25 disabled:opacity-60"
                      >
                        {backingUpEvidenceId === item.id ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <CloudUpload className="h-3.5 w-3.5" />
                        )}
                        <span className="hidden sm:inline">Nube</span>
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      ) : viewMode === 'tarjetas' ? (
        /* Folder Cards List (Matches Screenshot 3!) */
        <div className="space-y-3">
          {filteredFolders.length === 0 ? (
            <div className="rounded-2xl border border-slate-800 bg-[#0b1324] px-6 py-10 text-center text-xs text-slate-400">
              No se encontraron carpetas para el filtro actual. Puedes crear una nueva carpeta o restaurar las carpetas clave del sistema.
            </div>
          ) : (
            filteredFolders.map((folder) => {
              const style = getFolderColorStyle(folder.color);
              const storedCount = filesByFolderId[folder.id]?.length ?? 0;
              const sysCount = systemItemsByFolderId[folder.id]?.length ?? 0;
              const totalCount = storedCount + sysCount;
              return (
                <div
                  key={folder.id}
                  className="flex items-center justify-between gap-3 rounded-2xl border border-slate-800/90 bg-[#0b1324] px-4 py-3.5 transition-colors hover:border-slate-700"
                >
                  <button
                    type="button"
                    onClick={() => setSelectedFolderId(folder.id)}
                    className="flex min-w-0 flex-1 items-center gap-3.5 text-left"
                  >
                    <div className="relative flex h-11 w-11 shrink-0 items-center justify-center">
                      <Folder className={`h-10 w-10 fill-current ${style.icon}`} />
                      <span
                        className={`absolute -bottom-0.5 -right-0.5 flex h-4.5 w-4.5 items-center justify-center rounded-full border border-[#0b1324] bg-slate-900 ${style.icon}`}
                      >
                        {folder.category === 'normativa_api' ? (
                          <BookOpen className="h-2.5 w-2.5" />
                        ) : folder.category === 'sistema_sgm' ? (
                          <ShieldCheck className="h-2.5 w-2.5" />
                        ) : (
                          <Wrench className="h-2.5 w-2.5" />
                        )}
                      </span>
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-baseline gap-2">
                        <span className="truncate font-mono text-sm font-bold text-white">
                          {folder.name}
                        </span>
                        <span className="shrink-0 font-mono text-xs text-slate-400 tabular-nums">
                          {totalCount} {totalCount === 1 ? 'archivo' : 'archivos'}
                        </span>
                      </div>
                      <p className="mt-0.5 truncate text-xs text-slate-400">
                        {folder.description || 'Carpeta de almacenamiento SGM API 653'}
                      </p>
                    </div>
                  </button>

                  {/* 4 Action Buttons matching Screenshot 3: Upload, Open, Rename/Edit, Delete */}
                  <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
                    <button
                      type="button"
                      onClick={() => openUploadForFolder(folder.id)}
                      title={`Subir archivo a ${folder.name}`}
                      className={`inline-flex h-9 w-9 items-center justify-center rounded-xl border transition-colors ${style.uploadBtn}`}
                    >
                      <Upload className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setSelectedFolderId(folder.id)}
                      title={`Abrir carpeta ${folder.name}`}
                      className="inline-flex h-9 w-9 items-center justify-center rounded-xl text-slate-400 transition-colors hover:bg-slate-800 hover:text-white"
                    >
                      <FolderOpen className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => openEditFolderModal(folder)}
                      title={`Editar nombre de ${folder.name}`}
                      className="inline-flex h-9 w-9 items-center justify-center rounded-xl text-slate-400 transition-colors hover:bg-slate-800 hover:text-sky-300"
                    >
                      <Pencil className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setDeleteConfirmModal({
                          kind: 'folder',
                          folder,
                          childCount: storedCount,
                        })
                      }
                      title={`Eliminar carpeta ${folder.name}`}
                      className="inline-flex h-9 w-9 items-center justify-center rounded-xl text-slate-400 transition-colors hover:bg-rose-950/60 hover:text-rose-400"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      ) : (
        /* Detailed Table Mode (Lista Detallada) */
        <div className="overflow-x-auto rounded-2xl border border-slate-800 bg-[#0b1324]">
          <table className="w-full min-w-[680px] text-left text-xs">
            <thead className="border-b border-slate-800 bg-[#0e172a] font-mono text-[11px] uppercase text-slate-400">
              <tr>
                <th className="px-4 py-3">Carpeta / Archivo</th>
                <th className="px-3 py-3">Categoría</th>
                <th className="px-3 py-3">Guardados</th>
                <th className="px-3 py-3">Sistema SGM</th>
                <th className="px-4 py-3 text-right">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/80">
              {filteredFolders.map((folder) => {
                const style = getFolderColorStyle(folder.color);
                const storedCount = filesByFolderId[folder.id]?.length ?? 0;
                const sysCount = systemItemsByFolderId[folder.id]?.length ?? 0;
                return (
                  <tr key={folder.id} className="hover:bg-slate-900/60">
                    <td className="px-4 py-3">
                      <button
                        type="button"
                        onClick={() => setSelectedFolderId(folder.id)}
                        className="flex items-center gap-2.5 text-left"
                      >
                        <Folder className={`h-5 w-5 shrink-0 fill-current ${style.icon}`} />
                        <div>
                          <div className="font-mono font-bold text-white hover:text-sky-300">
                            {folder.name}
                          </div>
                          <div className="max-w-xs truncate text-[11px] text-slate-400">
                            {folder.description}
                          </div>
                        </div>
                      </button>
                    </td>
                    <td className="px-3 py-3 font-mono text-[11px] text-slate-300">
                      {folder.category}
                    </td>
                    <td className="px-3 py-3 font-mono text-slate-200 tabular-nums">
                      {storedCount}
                    </td>
                    <td className="px-3 py-3 font-mono text-sky-300 tabular-nums">
                      {sysCount}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => openUploadForFolder(folder.id)}
                          className="rounded-lg border border-slate-700 bg-slate-900 p-1.5 text-sky-400 hover:border-sky-500/50"
                          title="Subir archivo"
                        >
                          <Upload className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setSelectedFolderId(folder.id)}
                          className="rounded-lg border border-slate-700 bg-slate-900 p-1.5 text-slate-300 hover:text-white"
                          title="Abrir carpeta"
                        >
                          <FolderOpen className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => openEditFolderModal(folder)}
                          className="rounded-lg border border-slate-700 bg-slate-900 p-1.5 text-slate-300 hover:text-sky-300"
                          title="Editar nombre"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setDeleteConfirmModal({
                              kind: 'folder',
                              folder,
                              childCount: storedCount,
                            })
                          }
                          className="rounded-lg border border-slate-700 bg-slate-900 p-1.5 text-slate-300 hover:text-rose-400"
                          title="Eliminar carpeta"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Create / Edit Folder Modal */}
      {folderModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-xs"
          onClick={() => !folderSaving && setFolderModal(null)}
        >
          <div
            className="w-full max-w-md rounded-2xl border border-slate-700 bg-[#0b1324] p-5 text-slate-100 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <div className="flex items-center gap-2.5">
                <FolderPlus className="h-5 w-5 text-sky-400" />
                <h3 className="text-sm font-bold text-white sm:text-base">
                  {folderModal.mode === 'create' ? 'Crear Nueva Carpeta' : 'Editar Nombre y Detalles'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => !folderSaving && setFolderModal(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 space-y-3.5 text-xs">
              <div>
                <label className="mb-1 block font-semibold text-slate-300">
                  Nombre de la carpeta *
                </label>
                <input
                  type="text"
                  maxLength={120}
                  value={folderNameInput}
                  onChange={(e) => setFolderNameInput(e.target.value)}
                  placeholder="Ej: 09_planos_as_built_T2303"
                  className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-white focus:border-sky-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block font-semibold text-slate-300">
                  Descripción / Alcance técnico
                </label>
                <textarea
                  rows={2}
                  maxLength={300}
                  value={folderDescInput}
                  onChange={(e) => setFolderDescInput(e.target.value)}
                  placeholder="Planos, registros fotográficos, memorias de cálculo o vídeos..."
                  className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-white focus:border-sky-500 focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block font-semibold text-slate-300">Sección</label>
                  <select
                    value={folderCategoryInput}
                    onChange={(e) => setFolderCategoryInput(e.target.value as ArchiveCategory)}
                    className="w-full rounded-xl border border-slate-700 bg-slate-900 px-2.5 py-2 text-xs text-white focus:border-sky-500 focus:outline-none"
                  >
                    <option value="registros">Registros API 653</option>
                    <option value="normativa_api">Normativa API</option>
                    <option value="sistema_sgm">Sistema SGM</option>
                    <option value="personalizado">Personalizada</option>
                  </select>
                </div>

                <div>
                  <label className="mb-1 block font-semibold text-slate-300">Color de carpeta</label>
                  <select
                    value={folderColorInput}
                    onChange={(e) => setFolderColorInput(e.target.value)}
                    className="w-full rounded-xl border border-slate-700 bg-slate-900 px-2.5 py-2 text-xs text-white focus:border-sky-500 focus:outline-none"
                  >
                    <option value="blue">Azul</option>
                    <option value="sky">Celeste</option>
                    <option value="amber">Ámbar</option>
                    <option value="violet">Violeta</option>
                    <option value="rose">Rojo / Coral</option>
                    <option value="emerald">Esmeralda</option>
                    <option value="teal">Turquesa</option>
                    <option value="lime">Lima</option>
                    <option value="indigo">Índigo</option>
                    <option value="fuchsia">Fucsia</option>
                    <option value="orange">Naranja</option>
                  </select>
                </div>
              </div>
            </div>

            <div className="mt-5 flex items-center justify-end gap-2 border-t border-slate-800 pt-3.5">
              <button
                type="button"
                onClick={() => setFolderModal(null)}
                disabled={folderSaving}
                className="rounded-xl border border-slate-700 bg-slate-900 px-3.5 py-2 text-xs font-semibold text-slate-300 hover:text-white"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => void handleSubmitFolderModal()}
                disabled={folderSaving || !folderNameInput.trim()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-sky-500 px-4 py-2 text-xs font-bold text-slate-950 hover:bg-sky-400 disabled:opacity-50"
              >
                {folderSaving ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Check className="h-3.5 w-3.5" />
                )}
                <span>{folderModal.mode === 'create' ? 'Crear carpeta' : 'Guardar cambios'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Upload Files / Camera Modal */}
      {uploadModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-xs"
          onClick={() => !isUploading && setUploadModalOpen(false)}
        >
          <div
            className="flex max-h-[90vh] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-slate-700 bg-[#0b1324] text-slate-100 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-800 px-5 py-3.5">
              <div className="flex items-center gap-2.5">
                <Upload className="h-5 w-5 text-sky-400" />
                <div>
                  <h3 className="text-sm font-bold text-white sm:text-base">
                    Guardar Archivos en Archivador Global
                  </h3>
                  <p className="text-[11px] text-slate-400">
                    Documentos PDF/Office, fotos, imágenes, planos DWG/DXF/CAD y vídeos (máx. 20 MB/archivo)
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => !isUploading && setUploadModalOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 space-y-3.5 overflow-y-auto p-5 text-xs">
              <div>
                <label className="mb-1 block font-semibold text-slate-300">
                  Carpeta de destino *
                </label>
                <select
                  value={uploadTargetFolderId}
                  onChange={(e) => setUploadTargetFolderId(e.target.value)}
                  className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-white focus:border-sky-500 focus:outline-none"
                >
                  {folders.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.name} — {f.description.slice(0, 48)}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block font-semibold text-slate-300">Tanque asociado</label>
                  <select
                    value={uploadTankTag}
                    onChange={(e) => setUploadTankTag(e.target.value)}
                    className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-white focus:border-sky-500 focus:outline-none"
                  >
                    <option value="General">General (Todos)</option>
                    <option value="T-2303">T-2303</option>
                    <option value="T-2208">T-2208</option>
                    <option value="T-2209">T-2209</option>
                  </select>
                </div>

                <div>
                  <label className="mb-1 block font-semibold text-slate-300">
                    Código OT (Opcional)
                  </label>
                  <input
                    type="text"
                    maxLength={40}
                    value={uploadOtCode}
                    onChange={(e) => setUploadOtCode(e.target.value)}
                    placeholder="Ej: OT-2303-P06"
                    className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 font-mono text-xs text-white focus:border-sky-500 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block font-semibold text-slate-300">
                  Notas técnicas / Descripción
                </label>
                <input
                  type="text"
                  maxLength={600}
                  value={uploadNotes}
                  onChange={(e) => setUploadNotes(e.target.value)}
                  placeholder="Descripción breve del documento, plano o evidencia..."
                  className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-white focus:border-sky-500 focus:outline-none"
                />
              </div>

              {/* Hidden file inputs */}
              <input
                ref={filePickerRef}
                type="file"
                multiple
                accept=".pdf,.doc,.docx,.xls,.xlsx,.csv,.txt,.json,.dwg,.dxf,.cad,.svg,.zip,.rar,image/*,video/*"
                onChange={handleSelectedInputFiles}
                className="hidden"
              />
              <input
                ref={cameraPhotoRef}
                type="file"
                accept="image/*"
                capture="environment"
                onChange={handleSelectedInputFiles}
                className="hidden"
              />
              <input
                ref={cameraVideoRef}
                type="file"
                accept="video/*"
                capture="environment"
                onChange={handleSelectedInputFiles}
                className="hidden"
              />

              {/* Multi-source Capture & File Selection Buttons */}
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                <button
                  type="button"
                  onClick={() => filePickerRef.current?.click()}
                  className="flex flex-col items-center justify-center gap-1.5 rounded-xl border border-dashed border-sky-500/50 bg-sky-950/30 p-3 text-sky-300 transition-colors hover:bg-sky-950/60"
                >
                  <Upload className="h-5 w-5" />
                  <span className="font-bold">Elegir Archivos</span>
                  <span className="text-[10px] text-slate-400">PDF, DWG, XLSX, Fotos, Vídeos</span>
                </button>
                <button
                  type="button"
                  onClick={() => cameraPhotoRef.current?.click()}
                  className="flex flex-col items-center justify-center gap-1.5 rounded-xl border border-emerald-500/40 bg-emerald-950/25 p-3 text-emerald-300 transition-colors hover:bg-emerald-950/50"
                >
                  <Camera className="h-5 w-5" />
                  <span className="font-bold">Tomar Foto</span>
                  <span className="text-[10px] text-slate-400">Cámara del dispositivo</span>
                </button>
                <button
                  type="button"
                  onClick={() => cameraVideoRef.current?.click()}
                  className="flex flex-col items-center justify-center gap-1.5 rounded-xl border border-fuchsia-500/40 bg-fuchsia-950/25 p-3 text-fuchsia-300 transition-colors hover:bg-fuchsia-950/50"
                >
                  <Film className="h-5 w-5" />
                  <span className="font-bold">Grabar Vídeo</span>
                  <span className="text-[10px] text-slate-400">Inspección audiovisual</span>
                </button>
              </div>

              {uploadError && (
                <div className="rounded-xl border border-rose-500/40 bg-rose-950/40 px-3 py-2 text-xs text-rose-200">
                  {uploadError}
                </div>
              )}

              {uploadPendingFiles.length > 0 && (
                <div className="space-y-1.5 rounded-xl border border-slate-800 bg-slate-900/70 p-3">
                  <div className="font-semibold text-slate-300">
                    Archivos listos para guardar ({uploadPendingFiles.length}):
                  </div>
                  {uploadPendingFiles.map((f, idx) => (
                    <div
                      key={`${f.name}-${idx}`}
                      className="flex items-center justify-between gap-2 rounded-lg bg-slate-950/60 px-2.5 py-1.5"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="truncate font-semibold text-white">{f.name}</div>
                        <div className="font-mono text-[10px] text-slate-400">
                          {inferFileExtension(f.name, f.type)} · {formatArchiveBytes(f.size)}
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={isUploading}
                        onClick={() =>
                          setUploadPendingFiles((prev) => prev.filter((_, i) => i !== idx))
                        }
                        className="text-slate-400 hover:text-rose-400"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}

              {isUploading && (
                <div className="space-y-1.5">
                  <div className="flex justify-between font-mono text-[11px] text-sky-300">
                    <span>
                      {firebaseUser
                        ? 'Subiendo y sincronizando en tiempo real...'
                        : 'Guardando localmente...'}
                    </span>
                    <span>{uploadProgressPct}%</span>
                  </div>
                  <div className="h-2 overflow-hidden rounded-full bg-slate-800">
                    <div
                      className="h-full bg-sky-500 transition-all"
                      style={{ width: `${uploadProgressPct}%` }}
                    />
                  </div>
                </div>
              )}
            </div>

            <div className="flex items-center justify-end gap-2 border-t border-slate-800 px-5 py-3.5">
              <button
                type="button"
                onClick={() => setUploadModalOpen(false)}
                disabled={isUploading}
                className="rounded-xl border border-slate-700 bg-slate-900 px-3.5 py-2 text-xs font-semibold text-slate-300 hover:text-white"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => void handleUploadSubmit()}
                disabled={isUploading || uploadPendingFiles.length === 0}
                className="inline-flex items-center gap-1.5 rounded-xl bg-sky-500 px-4 py-2 text-xs font-bold text-slate-950 hover:bg-sky-400 disabled:opacity-50"
              >
                {isUploading ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Check className="h-3.5 w-3.5" />
                )}
                <span>
                  {firebaseUser ? 'Guardar y Sincronizar' : 'Guardar en Archivador'}
                </span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Edit / Rename / Move File Modal */}
      {editFileModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-xs"
          onClick={() => !editFileSaving && setEditFileModal(null)}
        >
          <div
            className="w-full max-w-md rounded-2xl border border-slate-700 bg-[#0b1324] p-5 text-slate-100 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <div className="flex items-center gap-2">
                <Pencil className="h-4 w-4 text-amber-400" />
                <h3 className="text-sm font-bold text-white">Editar o Mover Archivo</h3>
              </div>
              <button
                type="button"
                onClick={() => !editFileSaving && setEditFileModal(null)}
                className="rounded p-1 text-slate-400 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 space-y-3 text-xs">
              <div>
                <label className="mb-1 block font-semibold text-slate-300">
                  Nombre del archivo *
                </label>
                <input
                  type="text"
                  maxLength={180}
                  value={editFileName}
                  onChange={(e) => setEditFileName(e.target.value)}
                  className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-white focus:border-sky-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block font-semibold text-slate-300">Carpeta</label>
                <select
                  value={editFileFolderId}
                  onChange={(e) => setEditFileFolderId(e.target.value)}
                  className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-white focus:border-sky-500 focus:outline-none"
                >
                  {folders.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block font-semibold text-slate-300">Tanque</label>
                  <select
                    value={editFileTank}
                    onChange={(e) => setEditFileTank(e.target.value)}
                    className="w-full rounded-xl border border-slate-700 bg-slate-900 px-2.5 py-2 text-xs text-white focus:border-sky-500 focus:outline-none"
                  >
                    <option value="General">General</option>
                    <option value="T-2303">T-2303</option>
                    <option value="T-2208">T-2208</option>
                    <option value="T-2209">T-2209</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block font-semibold text-slate-300">Código OT</label>
                  <input
                    type="text"
                    maxLength={40}
                    value={editFileOt}
                    onChange={(e) => setEditFileOt(e.target.value)}
                    className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 font-mono text-xs text-white focus:border-sky-500 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block font-semibold text-slate-300">Notas</label>
                <textarea
                  rows={2}
                  maxLength={600}
                  value={editFileNotes}
                  onChange={(e) => setEditFileNotes(e.target.value)}
                  className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-white focus:border-sky-500 focus:outline-none"
                />
              </div>
            </div>

            <div className="mt-5 flex justify-end gap-2 border-t border-slate-800 pt-3">
              <button
                type="button"
                onClick={() => setEditFileModal(null)}
                disabled={editFileSaving}
                className="rounded-xl border border-slate-700 bg-slate-900 px-3.5 py-2 text-xs font-semibold text-slate-300"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => void handleSaveEditFile()}
                disabled={editFileSaving || !editFileName.trim()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-sky-500 px-4 py-2 text-xs font-bold text-slate-950 hover:bg-sky-400 disabled:opacity-50"
              >
                {editFileSaving ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Check className="h-3.5 w-3.5" />
                )}
                <span>Guardar cambios</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal (No window.confirm) */}
      {deleteConfirmModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-xs"
          onClick={() => !isDeleting && setDeleteConfirmModal(null)}
        >
          <div
            className="w-full max-w-md rounded-2xl border border-rose-500/40 bg-[#0b1324] p-5 text-slate-100 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-rose-500/20 text-rose-400">
                <Trash2 className="h-5 w-5" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-white">
                  {deleteConfirmModal.kind === 'folder'
                    ? `¿Eliminar carpeta "${deleteConfirmModal.folder.name}"?`
                    : `¿Eliminar archivo "${deleteConfirmModal.file.name}"?`}
                </h3>
                <p className="mt-1 text-xs text-slate-400">
                  {deleteConfirmModal.kind === 'folder'
                    ? deleteConfirmModal.childCount > 0
                      ? `Esta acción borrará permanentemente la carpeta y sus ${deleteConfirmModal.childCount} archivos guardados en todos tus dispositivos.`
                      : 'La carpeta se eliminará permanentemente. Si es una carpeta clave del sistema podrás restaurarla cuando quieras.'
                    : 'El archivo y todos sus datos sincronizados se borrarán permanentemente en todos tus dispositivos.'}
                </p>
              </div>
            </div>

            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeleteConfirmModal(null)}
                disabled={isDeleting}
                className="rounded-xl border border-slate-700 bg-slate-900 px-3.5 py-2 text-xs font-semibold text-slate-300"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => void handleConfirmDelete()}
                disabled={isDeleting}
                className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-4 py-2 text-xs font-bold text-white hover:bg-rose-500 disabled:opacity-50"
              >
                {isDeleting ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Trash2 className="h-3.5 w-3.5" />
                )}
                <span>Eliminar permanentemente</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Rich File Preview Modal */}
      {previewState && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/85 p-3 backdrop-blur-xs sm:p-5"
          onClick={closePreviewModal}
        >
          <div
            className="flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-slate-700 bg-[#0b1324] text-slate-100 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-3 border-b border-slate-800 px-4 py-3 sm:px-5">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span
                    className={`rounded border px-1.5 py-0.5 font-mono text-[10px] font-bold ${getExtensionBadgeStyle(
                      previewState.extension,
                      previewState.category
                    )}`}
                  >
                    {previewState.extension}
                  </span>
                  <h3 className="truncate text-sm font-bold text-white">{previewState.title}</h3>
                </div>
                <p className="truncate text-[11px] text-slate-400">{previewState.subtitle}</p>
              </div>

              <div className="flex shrink-0 items-center gap-2">
                {previewState.blob && (
                  <button
                    type="button"
                    onClick={() => {
                      if (!previewState.blob) return;
                      const url = URL.createObjectURL(previewState.blob);
                      const a = document.createElement('a');
                      a.href = url;
                      a.download = previewState.title;
                      document.body.appendChild(a);
                      a.click();
                      document.body.removeChild(a);
                      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-sky-500 px-3 py-1.5 text-xs font-bold text-slate-950 hover:bg-sky-400"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>Descargar</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={closePreviewModal}
                  className="rounded-lg border border-slate-700 bg-slate-900 p-1.5 text-slate-300 hover:text-white"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-auto bg-[#070d19] p-4">
              {previewState.loading ? (
                <div className="flex h-64 flex-col items-center justify-center gap-2 text-xs text-slate-400">
                  <Loader2 className="h-6 w-6 animate-spin text-sky-400" />
                  <span>Cargando vista previa...</span>
                </div>
              ) : previewState.error ? (
                <div className="rounded-xl border border-rose-500/40 bg-rose-950/40 p-4 text-xs text-rose-200">
                  {previewState.error}
                </div>
              ) : previewState.textContent !== null ? (
                <pre className="max-h-[68vh] overflow-auto rounded-xl border border-slate-800 bg-slate-950 p-4 font-mono text-xs leading-relaxed text-slate-200">
                  {previewState.textContent}
                </pre>
              ) : (previewState.category === 'image' ||
                  previewState.mimeType.startsWith('image/')) &&
                previewState.url ? (
                <div className="flex justify-center">
                  <img
                    src={previewState.url}
                    alt={previewState.title}
                    className="max-h-[70vh] rounded-xl border border-slate-800 object-contain"
                  />
                </div>
              ) : previewState.category === 'video' && previewState.url ? (
                <div className="flex justify-center">
                  <video
                    src={previewState.url}
                    controls
                    playsInline
                    className="max-h-[70vh] w-full rounded-xl border border-slate-800 bg-black"
                  />
                </div>
              ) : previewState.extension === 'PDF' && previewState.url ? (
                <div className="space-y-2">
                  <iframe
                    src={previewState.url}
                    title={previewState.title}
                    className="h-[66vh] w-full rounded-xl border border-slate-800 bg-white"
                  />
                  <div className="flex justify-end">
                    <a
                      href={previewState.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-sky-400 hover:underline"
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                      <span>Abrir PDF en pestaña nativa</span>
                    </a>
                  </div>
                </div>
              ) : (
                <div className="flex h-60 flex-col items-center justify-center gap-3 text-center">
                  <ClipboardList className="h-10 w-10 text-sky-400" />
                  <div className="text-sm font-bold text-white">{previewState.title}</div>
                  <p className="max-w-md text-xs text-slate-400">
                    Este formato ({previewState.extension}) está almacenado íntegro y listo para descargar en tu dispositivo.
                  </p>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
