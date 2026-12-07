import { useState } from 'react';
import {
  Building2,
  CheckCircle2,
  Edit3,
  Landmark,
  Phone,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { ProcuraSupplierRecord } from '../../utils/procuraMasterStorage';

interface ProcuraSuppliersTabProps {
  suppliers: ProcuraSupplierRecord[];
  onChangeSuppliers: (next: ProcuraSupplierRecord[]) => void;
  onNotify: (tone: 'ok' | 'err', message: string) => void;
}

export function ProcuraSuppliersTab({
  suppliers,
  onChangeSuppliers,
  onNotify,
}: ProcuraSuppliersTabProps) {
  const [search, setSearch] = useState('');
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);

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
    paymentTerms: 'Contado / Transferencia',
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
        paymentTerms: 'Contado / Transferencia',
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

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
        <div>
          <h3 className="text-sm font-extrabold uppercase tracking-wide text-slate-900">
            Módulo 4 · Directorio de Proveedores Autorizados
          </h3>
          <p className="text-xs text-slate-600">
            Catálogo corporativo de proveedores homologados con datos fiscales y cuentas bancarias para Requisiciones y Órdenes de Compra.
          </p>
        </div>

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
      </div>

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
                value={draft.category}
                onChange={(e) => setDraft({ ...draft, category: e.target.value })}
                className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
              />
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
            <div className="lg:col-span-3">
              <label className="mb-1 block text-[11px] font-bold text-slate-700">Pago Móvil / Notas</label>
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
    </div>
  );
}
