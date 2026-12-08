import { useState } from 'react';
import {
  Building2,
  CheckCircle2,
  Edit3,
  Landmark,
  Phone,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Trash2,
  X,
} from 'lucide-react';
import { BcvRateSnapshot } from '../../utils/bcvRateService';
import {
  ProcuraCatalogConfig,
  ProcuraSupplierRecord,
  buildDefaultCatalogs,
} from '../../utils/procuraMasterStorage';

interface ProcuraSuppliersTabProps {
  suppliers: ProcuraSupplierRecord[];
  catalogs: ProcuraCatalogConfig;
  liveBcvRate?: BcvRateSnapshot | null;
  bcvRefreshing?: boolean;
  onRefreshBcvRate?: (force?: boolean, silent?: boolean) => Promise<BcvRateSnapshot | null>;
  onChangeSuppliers: (next: ProcuraSupplierRecord[]) => void;
  onChangeCatalogs: (next: ProcuraCatalogConfig) => void;
  onNotify: (tone: 'ok' | 'err', message: string) => void;
}

type CatalogListKey = 'departments' | 'categories' | 'priorities' | 'units';

export function ProcuraSuppliersTab({
  suppliers,
  catalogs,
  liveBcvRate,
  bcvRefreshing = false,
  onRefreshBcvRate,
  onChangeSuppliers,
  onChangeCatalogs,
  onNotify,
}: ProcuraSuppliersTabProps) {
  const [subTab, setSubTab] = useState<'suppliers' | 'catalogs'>('suppliers');
  const [search, setSearch] = useState('');
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [newEntry, setNewEntry] = useState<Record<CatalogListKey, string>>({
    departments: '',
    categories: '',
    priorities: '',
    units: '',
  });

  const nextCode = `PROV-${String(suppliers.length + 1).padStart(3, '0')}`;
  const [draft, setDraft] = useState<Omit<ProcuraSupplierRecord, 'id' | 'code'>>({
    businessName: '',
    rif: '',
    category: 'Materiales Industriales / Repuestos',
    contactName: '',
    phone: '',
    email: '',
    fiscalAddress: '',
    bankName: '',
    bankAccount: '',
    mobilePayInfo: '',
    paymentTerms: catalogs.defaultPaymentTerms,
    approved: true,
    notes: '',
  });

  const filtered = suppliers.filter((s) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      s.code.toLowerCase().includes(q) ||
      s.businessName.toLowerCase().includes(q) ||
      s.rif.toLowerCase().includes(q) ||
      s.category.toLowerCase().includes(q)
    );
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!draft.businessName.trim()) {
      onNotify('err', 'Indica la Razón Social del proveedor.');
      return;
    }

    if (editingId) {
      onChangeSuppliers(
        suppliers.map((s) => (s.id === editingId ? { ...s, ...draft } : s))
      );
      onNotify('ok', `Proveedor ${draft.businessName} actualizado.`);
      setEditingId(null);
      setShowForm(false);
    } else {
      const created: ProcuraSupplierRecord = {
        id: `sup-${Date.now()}`,
        code: nextCode,
        ...draft,
      };
      onChangeSuppliers([...suppliers, created]);
      onNotify('ok', `Proveedor ${created.code} (${created.businessName}) registrado.`);
      setShowForm(false);
      setDraft({
        businessName: '',
        rif: '',
        category: 'Materiales Industriales / Repuestos',
        contactName: '',
        phone: '',
        email: '',
        fiscalAddress: '',
        bankName: '',
        bankAccount: '',
        mobilePayInfo: '',
        paymentTerms: catalogs.defaultPaymentTerms,
        approved: true,
        notes: '',
      });
    }
  };

  const handleEdit = (s: ProcuraSupplierRecord) => {
    setEditingId(s.id);
    setDraft({
      businessName: s.businessName,
      rif: s.rif,
      category: s.category,
      contactName: s.contactName,
      phone: s.phone,
      email: s.email,
      fiscalAddress: s.fiscalAddress,
      bankName: s.bankName,
      bankAccount: s.bankAccount,
      mobilePayInfo: s.mobilePayInfo,
      paymentTerms: s.paymentTerms,
      approved: s.approved,
      notes: s.notes,
    });
    setShowForm(true);
  };

  const handleAddCatalogItem = (key: CatalogListKey, label: string) => {
    const val = newEntry[key].trim();
    if (!val) return;
    if (catalogs[key].some((x) => x.toLowerCase() === val.toLowerCase())) {
      onNotify('err', `"${val}" ya existe en ${label}.`);
      return;
    }
    onChangeCatalogs({
      ...catalogs,
      [key]: [...catalogs[key], val],
    });
    setNewEntry((prev) => ({ ...prev, [key]: '' }));
    onNotify('ok', `"${val}" agregado a ${label}.`);
  };

  const handleRemoveCatalogItem = (key: CatalogListKey, val: string, label: string) => {
    if (catalogs[key].length <= 1) {
      onNotify('err', `Debe quedar al menos un elemento en ${label}.`);
      return;
    }
    onChangeCatalogs({
      ...catalogs,
      [key]: catalogs[key].filter((x) => x !== val),
    });
    onNotify('ok', `"${val}" eliminado de ${label}.`);
  };

  const catalogSections: Array<{ key: CatalogListKey; title: string; placeholder: string }> = [
    { key: 'departments', title: 'Departamentos Solicitantes', placeholder: 'Ej: Control de Calidad' },
    { key: 'categories', title: 'Categorías Técnicas / Rubros', placeholder: 'Ej: Válvulas y Bridas' },
    { key: 'priorities', title: 'Niveles de Prioridad', placeholder: 'Ej: Crítica' },
    { key: 'units', title: 'Unidades de Medida', placeholder: 'Ej: Rollos' },
  ];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
        <div className="flex flex-wrap items-center gap-3">
          <div>
            <h3 className="text-sm font-extrabold uppercase tracking-wide text-slate-900">
              Módulo 4 · Directorio de Proveedores y Catálogos
            </h3>
            <p className="text-xs text-slate-600">
              Administración centralizada de proveedores homologados, catálogos técnicos y parámetros operativos de Procura.
            </p>
          </div>

          <div className="inline-flex rounded-md border border-slate-300 bg-slate-50 p-0.5">
            <button
              type="button"
              onClick={() => setSubTab('suppliers')}
              className={`inline-flex items-center gap-1.5 rounded px-3 py-1.5 text-xs font-bold transition-colors ${
                subTab === 'suppliers'
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-700 hover:text-slate-900'
              }`}
            >
              <Building2 className="h-3.5 w-3.5" />
              1. Proveedores Autorizados ({suppliers.length})
            </button>
            <button
              type="button"
              onClick={() => setSubTab('catalogs')}
              className={`inline-flex items-center gap-1.5 rounded px-3 py-1.5 text-xs font-bold transition-colors ${
                subTab === 'catalogs'
                  ? 'bg-indigo-700 text-white'
                  : 'text-slate-700 hover:text-slate-900'
              }`}
            >
              <SlidersHorizontal className="h-3.5 w-3.5" />
              2. Catálogos y Parámetros
            </button>
          </div>
        </div>

        {subTab === 'suppliers' ? (
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="pointer-events-none absolute top-2.5 left-2.5 h-3.5 w-3.5 text-slate-400" />
              <input
                type="text"
                placeholder="Buscar proveedor, RIF o rubro..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="h-9 w-64 rounded-md border border-slate-300 bg-white pr-3 pl-8 text-xs"
              />
            </div>

            <button
              type="button"
              onClick={() => {
                setEditingId(null);
                setShowForm((p) => !p);
              }}
              className="inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md bg-slate-900 px-3.5 text-xs font-bold text-white hover:bg-slate-800"
            >
              <Plus className="h-3.5 w-3.5" />
              Nuevo Proveedor ({nextCode})
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => {
              onChangeCatalogs(buildDefaultCatalogs());
              onNotify('ok', 'Catálogos y parámetros corporativos restaurados por defecto.');
            }}
            className="inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Restaurar Catálogos por Defecto
          </button>
        )}
      </div>

      {subTab === 'catalogs' ? (
        <div className="space-y-4">
          {/* Default Operational Parameters */}
          <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
            <h4 className="mb-3 border-b border-slate-200 pb-2 text-xs font-extrabold uppercase tracking-wide text-slate-900">
              Parámetros Globales para Nuevas Órdenes de Compra y Proveedores
            </h4>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div>
                <label className="mb-1 block text-[11px] font-bold text-slate-700">
                  Tasa BCV Referencial por Defecto (Bs / USD)
                </label>
                <div className="flex items-center gap-1.5">
                  <input
                    type="number"
                    min={0}
                    step="0.01"
                    value={catalogs.defaultBcvRateVes}
                    onChange={(e) =>
                      onChangeCatalogs({
                        ...catalogs,
                        defaultBcvRateVes: Math.max(0, Number(e.target.value) || 0),
                      })
                    }
                    className="w-full rounded-md border border-sky-300 bg-sky-50 px-2.5 py-1.5 font-mono text-xs font-bold text-sky-950"
                  />
                  {onRefreshBcvRate && (
                    <button
                      type="button"
                      disabled={bcvRefreshing}
                      onClick={() => void onRefreshBcvRate(true, false)}
                      className="inline-flex shrink-0 items-center gap-1 rounded-md border border-sky-300 bg-sky-100 px-2.5 py-1.5 text-[11px] font-bold text-sky-900 hover:bg-sky-200 disabled:opacity-50"
                    >
                      <RefreshCw className={`h-3 w-3 ${bcvRefreshing ? 'animate-spin' : ''}`} />
                      BCV Hoy
                    </button>
                  )}
                </div>
                <p className="mt-1 text-[10px] text-slate-500">
                  {liveBcvRate
                    ? `BCV actualizado al ${liveBcvRate.effectiveDateYmd}: ${liveBcvRate.rateVes.toFixed(2)} Bs/$ (${liveBcvRate.source}).`
                    : 'Se sincroniza automáticamente con la tasa oficial del BCV a la fecha actual.'}
                </p>
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-bold text-slate-700">
                  Condición de Pago por Defecto
                </label>
                <input
                  type="text"
                  value={catalogs.defaultPaymentTerms}
                  onChange={(e) =>
                    onChangeCatalogs({ ...catalogs, defaultPaymentTerms: e.target.value })
                  }
                  className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-bold text-slate-700">
                  Plazo de Entrega por Defecto
                </label>
                <input
                  type="text"
                  value={catalogs.defaultDeliveryDeadline}
                  onChange={(e) =>
                    onChangeCatalogs({ ...catalogs, defaultDeliveryDeadline: e.target.value })
                  }
                  className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                />
              </div>
            </div>
          </div>

          {/* 4 Editable Catalog Lists */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            {catalogSections.map((sec) => (
              <div
                key={sec.key}
                className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-4 shadow-xs"
              >
                <div>
                  <div className="mb-2.5 flex items-center justify-between border-b border-slate-100 pb-2">
                    <h4 className="text-xs font-extrabold uppercase tracking-wide text-slate-900">
                      {sec.title}
                    </h4>
                    <span className="font-mono text-[11px] font-bold text-slate-500">
                      {catalogs[sec.key].length} registros
                    </span>
                  </div>

                  <div className="flex flex-wrap gap-1.5">
                    {catalogs[sec.key].map((val) => (
                      <span
                        key={val}
                        className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-2 py-1 text-xs font-medium text-slate-800"
                      >
                        {val}
                        <button
                          type="button"
                          title={`Quitar ${val}`}
                          onClick={() => handleRemoveCatalogItem(sec.key, val, sec.title)}
                          className="rounded p-0.5 text-slate-400 hover:bg-rose-50 hover:text-rose-700"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </span>
                    ))}
                  </div>
                </div>

                <div className="mt-3 flex gap-2 border-t border-slate-100 pt-3">
                  <input
                    type="text"
                    placeholder={sec.placeholder}
                    value={newEntry[sec.key]}
                    onChange={(e) =>
                      setNewEntry((prev) => ({ ...prev, [sec.key]: e.target.value }))
                    }
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleAddCatalogItem(sec.key, sec.title);
                      }
                    }}
                    className="h-8 flex-1 rounded-md border border-slate-300 bg-white px-2.5 text-xs"
                  />
                  <button
                    type="button"
                    onClick={() => handleAddCatalogItem(sec.key, sec.title)}
                    className="inline-flex h-8 items-center gap-1 rounded-md bg-slate-900 px-3 text-xs font-bold text-white hover:bg-slate-800"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Agregar
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : (
        <>
          {showForm && (
            <form
              onSubmit={handleSubmit}
              className="space-y-3 rounded-xl border border-sky-300 bg-sky-50/50 p-4 shadow-xs"
            >
              <div className="flex items-center justify-between border-b border-sky-200 pb-2">
                <h4 className="text-xs font-extrabold uppercase text-sky-950">
                  {editingId ? 'Editar Proveedor Autorizado' : `Registrar Proveedor (${nextCode})`}
                </h4>
                <button
                  type="button"
                  onClick={() => {
                    setShowForm(false);
                    setEditingId(null);
                  }}
                  className="rounded p-1 text-slate-500 hover:bg-white"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                <div className="lg:col-span-2">
                  <label className="mb-1 block text-[11px] font-bold text-slate-700">Razón Social</label>
                  <input
                    type="text"
                    required
                    value={draft.businessName}
                    onChange={(e) => setDraft({ ...draft, businessName: e.target.value })}
                    className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-bold text-slate-700">RIF / ID Fiscal</label>
                  <input
                    type="text"
                    required
                    value={draft.rif}
                    onChange={(e) => setDraft({ ...draft, rif: e.target.value })}
                    className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-bold text-slate-700">Categoría / Especialidad</label>
                  <input
                    type="text"
                    list="procura-sup-categories-list"
                    value={draft.category}
                    onChange={(e) => setDraft({ ...draft, category: e.target.value })}
                    className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                  />
                  <datalist id="procura-sup-categories-list">
                    {catalogs.categories.map((c) => (
                      <option key={c} value={c} />
                    ))}
                  </datalist>
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-bold text-slate-700">Persona Contacto</label>
                  <input
                    type="text"
                    value={draft.contactName}
                    onChange={(e) => setDraft({ ...draft, contactName: e.target.value })}
                    className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-bold text-slate-700">Teléfono</label>
                  <input
                    type="text"
                    value={draft.phone}
                    onChange={(e) => setDraft({ ...draft, phone: e.target.value })}
                    className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-bold text-slate-700">Correo Electrónico</label>
                  <input
                    type="email"
                    value={draft.email}
                    onChange={(e) => setDraft({ ...draft, email: e.target.value })}
                    className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-bold text-slate-700">Banco</label>
                  <input
                    type="text"
                    value={draft.bankName}
                    onChange={(e) => setDraft({ ...draft, bankName: e.target.value })}
                    className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-bold text-slate-700">Número de Cuenta</label>
                  <input
                    type="text"
                    value={draft.bankAccount}
                    onChange={(e) => setDraft({ ...draft, bankAccount: e.target.value })}
                    className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs"
                  />
                </div>
                <div className="lg:col-span-2">
                  <label className="mb-1 block text-[11px] font-bold text-slate-700">Dirección Fiscal</label>
                  <input
                    type="text"
                    value={draft.fiscalAddress}
                    onChange={(e) => setDraft({ ...draft, fiscalAddress: e.target.value })}
                    className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-bold text-slate-700">Condición de Pago</label>
                  <input
                    type="text"
                    value={draft.paymentTerms}
                    onChange={(e) => setDraft({ ...draft, paymentTerms: e.target.value })}
                    className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-bold text-slate-700">Pago Móvil / Titular</label>
                  <input
                    type="text"
                    value={draft.mobilePayInfo}
                    onChange={(e) => setDraft({ ...draft, mobilePayInfo: e.target.value })}
                    className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                  />
                </div>
                <div className="lg:col-span-2">
                  <label className="mb-1 block text-[11px] font-bold text-slate-700">Notas Comerciales</label>
                  <input
                    type="text"
                    value={draft.notes}
                    onChange={(e) => setDraft({ ...draft, notes: e.target.value })}
                    className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setShowForm(false);
                    setEditingId(null);
                  }}
                  className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="rounded-md bg-sky-700 px-4 py-1.5 text-xs font-bold text-white hover:bg-sky-800"
                >
                  Guardar Proveedor
                </button>
              </div>
            </form>
          )}

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            {filtered.map((s) => (
              <div key={s.id} className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
                <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="rounded bg-slate-900 px-2 py-0.5 font-mono text-[11px] font-bold text-white">
                        {s.code}
                      </span>
                      <span className="font-mono text-xs font-bold text-sky-800">{s.rif}</span>
                      {s.approved && (
                        <span className="inline-flex items-center gap-1 rounded border border-emerald-200 bg-emerald-50 px-1.5 py-0.5 text-[10px] font-bold text-emerald-800">
                          <CheckCircle2 className="h-3 w-3" />
                          Autorizado
                        </span>
                      )}
                    </div>
                    <h4 className="mt-1.5 flex items-center gap-1.5 text-sm font-extrabold text-slate-900">
                      <Building2 className="h-4 w-4 text-sky-700" />
                      {s.businessName}
                    </h4>
                    <p className="text-xs font-medium text-amber-800">{s.category}</p>
                  </div>

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => handleEdit(s)}
                      className="rounded border border-slate-300 bg-white p-1.5 text-slate-700 hover:border-sky-500 hover:text-sky-700"
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onChangeSuppliers(suppliers.filter((x) => x.id !== s.id));
                        onNotify('ok', `Proveedor ${s.code} eliminado.`);
                      }}
                      className="rounded border border-slate-300 bg-white p-1.5 text-rose-600 hover:border-rose-400 hover:bg-rose-50"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                <div className="mt-3 space-y-1.5 text-xs text-slate-700">
                  <div className="flex items-center gap-2">
                    <Phone className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                    <span>
                      <strong>Contacto:</strong> {s.contactName} · {s.phone} {s.email ? `· ${s.email}` : ''}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Landmark className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                    <span className="font-mono">
                      <strong>{s.bankName}:</strong> {s.bankAccount}
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-600">
                    <strong>Dirección Fiscal:</strong> {s.fiscalAddress}
                  </div>
                  <div className="text-[11px] text-slate-600">
                    <strong>Pago:</strong> {s.paymentTerms} · <strong>Notas:</strong> {s.notes || '—'}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
