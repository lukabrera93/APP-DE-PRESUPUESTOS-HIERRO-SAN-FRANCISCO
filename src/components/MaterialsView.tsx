import React, { useEffect, useMemo, useState } from 'react';
import { Plus, Search, Trash2 } from 'lucide-react';
import {
  createMaterial,
  deleteMaterial,
  updateMaterialDetails,
} from '../services/firestoreService';
import { Material, SCHEMA_LIMITS } from '../types';
import {
  calcUnitPrice,
  formatGs,
  formatQty,
  safeNum,
  sanitizeNumericInput,
} from '../utils/format';
import { ConfirmDialog } from './ConfirmDialog';

interface MaterialsViewProps {
  uid: string;
  materials: Material[];
  onToast: (msg: string) => void;
}

interface MaterialRowProps {
  material: Material;
  onUpdate: (id: string, patch: { name: string; price: number; margin: number }) => Promise<void>;
  onAskDelete: (material: Material) => void;
}

const MaterialRow: React.FC<MaterialRowProps> = ({ material, onUpdate, onAskDelete }) => {
  const [name, setName] = useState(material.name);
  const [price, setPrice] = useState(String(Math.round(material.price)));
  const [margin, setMargin] = useState(String(material.margin));

  useEffect(() => {
    setName(material.name);
    setPrice(String(Math.round(material.price)));
    setMargin(String(material.margin));
  }, [material.id, material.name, material.price, material.margin]);

  const commitIfChanged = () => {
    const cleanName = name.trim();
    if (!cleanName) {
      setName(material.name);
      return;
    }
    const np = Math.max(0, Math.round(safeNum(price, material.price)));
    const nm = Math.max(-100, Math.min(10000, safeNum(margin, material.margin)));
    setPrice(String(np));
    setMargin(String(nm));
    if (cleanName !== material.name || np !== material.price || nm !== material.margin) {
      void onUpdate(material.id, { name: cleanName, price: np, margin: nm });
    }
  };

  const salePrice = calcUnitPrice(safeNum(price, 0), safeNum(margin, 0));

  return (
    <div className="py-3.5 first:pt-0 last:pb-0 border-t border-slate-100 dark:border-[#232C3B] first:border-t-0 space-y-2.5">
      <div className="grid grid-cols-12 gap-2.5 items-end">
        <div className="col-span-10 sm:col-span-5">
          <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">Nombre</label>
          <input
            type="text"
            maxLength={SCHEMA_LIMITS.NAME_MAX}
            value={name}
            onChange={(e) => setName(e.target.value)}
            onBlur={commitIfChanged}
            className="w-full min-h-[42px] px-3 py-1.5 rounded-xl border border-slate-200 dark:border-[#2A3446] bg-slate-50 dark:bg-[#0E131C] text-sm font-medium focus:outline-none focus:ring-2 focus:ring-blue-500/40"
          />
        </div>

        <div className="col-span-2 sm:hidden flex justify-end">
          <button
            type="button"
            onClick={() => onAskDelete(material)}
            aria-label={`Eliminar ${material.name}`}
            className="min-h-[42px] min-w-[42px] flex items-center justify-center rounded-xl text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 transition-colors cursor-pointer"
          >
            <Trash2 className="w-4 h-4" />
          </button>
        </div>

        <div className="col-span-6 sm:col-span-3">
          <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">Precio</label>
          <input
            type="text"
            inputMode="numeric"
            pattern="[0-9]*"
            value={price}
            onChange={(e) => setPrice(sanitizeNumericInput(e.target.value, { allowDecimal: false }))}
            onBlur={commitIfChanged}
            className="w-full min-h-[42px] px-3 py-1.5 rounded-xl border border-slate-200 dark:border-[#2A3446] bg-slate-50 dark:bg-[#0E131C] text-sm font-mono-num focus:outline-none focus:ring-2 focus:ring-blue-500/40"
          />
        </div>

        <div className="col-span-6 sm:col-span-3">
          <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">% de venta</label>
          <input
            type="text"
            inputMode="decimal"
            value={margin}
            onChange={(e) =>
              setMargin(sanitizeNumericInput(e.target.value, { allowDecimal: true, allowNegative: true }))
            }
            onBlur={commitIfChanged}
            className="w-full min-h-[42px] px-3 py-1.5 rounded-xl border border-slate-200 dark:border-[#2A3446] bg-slate-50 dark:bg-[#0E131C] text-sm font-mono-num focus:outline-none focus:ring-2 focus:ring-blue-500/40"
          />
        </div>

        <div className="hidden sm:flex sm:col-span-1 justify-end">
          <button
            type="button"
            onClick={() => onAskDelete(material)}
            aria-label={`Eliminar ${material.name}`}
            className="min-h-[42px] min-w-[42px] flex items-center justify-center rounded-xl text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 transition-colors cursor-pointer"
          >
            <Trash2 className="w-4 h-4" />
          </button>
        </div>
      </div>

      <div className="flex items-center justify-between sm:justify-start gap-3 text-xs text-slate-500 dark:text-slate-400">
        <span>
          Venta:{' '}
          <strong className="font-mono-num text-slate-900 dark:text-slate-100">
            {formatGs(salePrice)}
          </strong>
        </span>
        <span aria-hidden="true" className="hidden sm:inline">·</span>
        <span>
          Existencia:{' '}
          <span className="font-mono-num font-medium text-slate-700 dark:text-slate-300">
            {formatQty(material.stock)}
          </span>
        </span>
      </div>
    </div>
  );
};

export const MaterialsView: React.FC<MaterialsViewProps> = ({ uid, materials, onToast }) => {
  const [name, setName] = useState('');
  const [price, setPrice] = useState('');
  const [margin, setMargin] = useState('0');
  const [saving, setSaving] = useState(false);
  const [search, setSearch] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<Material | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return materials;
    return materials.filter((m) => m.name.toLowerCase().includes(q));
  }, [materials, search]);

  const previewSalePrice = calcUnitPrice(safeNum(price, 0), safeNum(margin, 0));

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = name.trim();
    if (!cleanName) {
      onToast('Escribí el nombre del material');
      return;
    }
    setSaving(true);
    try {
      await createMaterial(uid, {
        name: cleanName,
        price: Math.round(safeNum(price, 0)),
        margin: safeNum(margin, 0),
      });
      setName('');
      setPrice('');
      setMargin('0');
      onToast('Material guardado');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'No se pudo guardar el material');
    } finally {
      setSaving(false);
    }
  };

  const handleUpdate = async (
    id: string,
    patch: { name: string; price: number; margin: number }
  ) => {
    try {
      await updateMaterialDetails(id, patch);
      onToast('Material actualizado');
    } catch {
      onToast('No se pudo actualizar el material');
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleteBusy(true);
    try {
      await deleteMaterial(deleteTarget.id);
      setDeleteTarget(null);
      onToast('Material eliminado');
    } catch {
      onToast('No se pudo eliminar el material');
    } finally {
      setDeleteBusy(false);
    }
  };

  return (
    <div className="grid lg:grid-cols-12 gap-5 items-start">
      {/* Create Form */}
      <section className="lg:col-span-4 rounded-2xl bg-white dark:bg-[#131924] border border-slate-200 dark:border-[#232C3B] p-3.5 sm:p-5 space-y-3 lg:sticky lg:top-20">
        <h2 className="font-display text-sm sm:text-base font-semibold">Nuevo material</h2>
        <form onSubmit={handleCreate} className="space-y-2.5">
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
              Nombre
            </label>
            <input
              type="text"
              maxLength={SCHEMA_LIMITS.NAME_MAX}
              value={name}
              placeholder="Ej. Cemento Portland 50kg"
              onChange={(e) => setName(e.target.value)}
              className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-slate-200 dark:border-[#2A3446] bg-slate-50 dark:bg-[#0E131C] text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/40"
            />
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Precio base
              </label>
              <input
                type="text"
                inputMode="numeric"
                pattern="[0-9]*"
                value={price}
                placeholder="0"
                onChange={(e) => setPrice(sanitizeNumericInput(e.target.value, { allowDecimal: false }))}
                className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-slate-200 dark:border-[#2A3446] bg-slate-50 dark:bg-[#0E131C] text-sm font-mono-num focus:outline-none focus:ring-2 focus:ring-blue-500/40"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                % de venta
              </label>
              <input
                type="text"
                inputMode="decimal"
                value={margin}
                onChange={(e) =>
                  setMargin(sanitizeNumericInput(e.target.value, { allowDecimal: true, allowNegative: true }))
                }
                className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-slate-200 dark:border-[#2A3446] bg-slate-50 dark:bg-[#0E131C] text-sm font-mono-num focus:outline-none focus:ring-2 focus:ring-blue-500/40"
              />
            </div>
          </div>

          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 pt-0.5">
            <span>Precio final de venta</span>
            <span className="font-mono-num font-semibold text-sm text-slate-900 dark:text-slate-100">
              {formatGs(previewSalePrice)}
            </span>
          </div>

          <button
            type="submit"
            disabled={saving}
            className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 hover:bg-blue-700 active:scale-[0.99] disabled:opacity-60 text-white text-sm font-semibold px-4 py-2 transition-all cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>{saving ? 'Guardando...' : 'Guardar material'}</span>
          </button>
        </form>
      </section>

      {/* Catalog List */}
      <section className="lg:col-span-8 rounded-2xl bg-white dark:bg-[#131924] border border-slate-200 dark:border-[#232C3B] p-3.5 sm:p-5 space-y-3.5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div>
            <h2 className="font-display text-sm sm:text-base font-semibold">Materiales registrados</h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {materials.length} {materials.length === 1 ? 'material' : 'materiales'} en catálogo
            </p>
          </div>
          <div className="relative w-full sm:w-64">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filtrar materiales..."
              className="w-full min-h-[40px] pl-9 pr-3 py-1.5 rounded-xl border border-slate-200 dark:border-[#2A3446] bg-slate-50 dark:bg-[#0E131C] text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/40"
            />
          </div>
        </div>

        {filtered.length === 0 ? (
          <p className="text-sm text-slate-500 dark:text-slate-400 py-4">
            {materials.length === 0
              ? 'Aún no hay materiales registrados.'
              : 'Ningún material coincide con tu búsqueda.'}
          </p>
        ) : (
          <div>
            {filtered.map((mat) => (
              <MaterialRow
                key={mat.id}
                material={mat}
                onUpdate={handleUpdate}
                onAskDelete={setDeleteTarget}
              />
            ))}
          </div>
        )}
      </section>

      <ConfirmDialog
        open={deleteTarget !== null}
        title="Eliminar material"
        description={`¿Querés eliminar "${deleteTarget?.name}" del catálogo? Los presupuestos ya creados conservarán sus importes.`}
        confirmLabel="Eliminar"
        variant="danger"
        busy={deleteBusy}
        onConfirm={() => void handleDelete()}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
};
