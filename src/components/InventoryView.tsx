import React, { useEffect, useRef, useState } from 'react';
import { AlertCircle, FileDown, ImageDown, PackagePlus } from 'lucide-react';
import { adjustMaterialStock } from '../services/firestoreService';
import { Material } from '../types';
import {
  exportElementToPdf,
  exportElementToPng,
  formatGs,
  formatQty,
  safeNum,
  sanitizeNumericInput,
  todayISO,
} from '../utils/format';
import { PrintableStockReport } from './PrintableStockReport';

interface InventoryViewProps {
  materials: Material[];
  onToast: (msg: string) => void;
}

export const InventoryView: React.FC<InventoryViewProps> = ({ materials, onToast }) => {
  const [mobilePane, setMobilePane] = useState<'stock' | 'report'>('stock');
  const [selectedId, setSelectedId] = useState('');
  const [qtyToAdd, setQtyToAdd] = useState('');
  const [newPrice, setNewPrice] = useState('');
  const [updating, setUpdating] = useState(false);
  const [exporting, setExporting] = useState<'png' | 'pdf' | null>(null);
  const reportRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (materials.length === 0) {
      setSelectedId('');
      return;
    }
    if (!selectedId || !materials.some((m) => m.id === selectedId)) {
      setSelectedId(materials[0].id);
    }
  }, [materials, selectedId]);

  const totalInventoryValue = materials.reduce(
    (sum, m) => sum + safeNum(m.stock, 0) * safeNum(m.price, 0),
    0
  );

  const handleLoadStock = async (e: React.FormEvent) => {
    e.preventDefault();
    const mat = materials.find((m) => m.id === selectedId);
    if (!mat) {
      onToast('Elegí un material');
      return;
    }
    const delta = safeNum(qtyToAdd, 0);
    const trimmedPrice = newPrice.trim();
    const parsedPrice =
      trimmedPrice !== '' ? Math.max(0, Math.round(safeNum(trimmedPrice, mat.price))) : undefined;

    if (delta === 0 && parsedPrice === undefined) {
      onToast('Ingresá una cantidad o un nuevo precio');
      return;
    }

    setUpdating(true);
    try {
      await adjustMaterialStock(mat, delta, parsedPrice);
      setQtyToAdd('');
      setNewPrice('');
      onToast('Inventario actualizado');
    } catch {
      onToast('No se pudo actualizar el inventario');
    } finally {
      setUpdating(false);
    }
  };

  const handleExport = async (type: 'png' | 'pdf') => {
    if (!reportRef.current) return;
    setExporting(type);
    try {
      const fname = `Informe_stock_${todayISO()}`;
      if (type === 'png') {
        await exportElementToPng(reportRef.current, fname);
        onToast('Informe en imagen descargado');
      } else {
        await exportElementToPdf(reportRef.current, fname);
        onToast('Informe en PDF descargado');
      }
    } catch {
      onToast(`No se pudo generar el ${type === 'png' ? 'archivo PNG' : 'PDF'}`);
    } finally {
      setExporting(null);
    }
  };

  return (
    <div className="space-y-4">
      {/* Mobile-only pane switcher + total valuation */}
      <div className="lg:hidden flex items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-200/70 dark:bg-[#131924] border border-slate-200 dark:border-[#232C3B]">
          <button
            type="button"
            onClick={() => setMobilePane('stock')}
            className={`min-h-[36px] px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
              mobilePane === 'stock'
                ? 'bg-white dark:bg-[#1E2736] text-slate-900 dark:text-slate-100 shadow-xs'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            Existencias
          </button>
          <button
            type="button"
            onClick={() => setMobilePane('report')}
            className={`min-h-[36px] px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
              mobilePane === 'report'
                ? 'bg-white dark:bg-[#1E2736] text-slate-900 dark:text-slate-100 shadow-xs'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            Informe
          </button>
        </div>

        <div className="text-right min-w-0">
          <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-none">Valor total</p>
          <p className="font-mono-num text-base font-bold text-slate-900 dark:text-slate-100 truncate">
            {formatGs(totalInventoryValue)}
          </p>
        </div>
      </div>

      <div className="grid lg:grid-cols-12 gap-5 items-start">
        {/* Left Column: Load Inventory + Stock List */}
        <div className={`lg:col-span-6 space-y-4 ${mobilePane === 'report' ? 'hidden lg:block' : ''}`}>
          <section className="rounded-2xl bg-white dark:bg-[#131924] border border-slate-200 dark:border-[#232C3B] p-3.5 sm:p-5 space-y-3">
            <h2 className="font-display text-sm sm:text-base font-semibold">Cargar inventario</h2>
            {materials.length === 0 ? (
              <p className="text-sm text-slate-500 dark:text-slate-400">
                Primero agregá materiales en la pestaña Materiales.
              </p>
            ) : (
              <form onSubmit={handleLoadStock} className="space-y-2.5">
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Material
                  </label>
                  <select
                    value={selectedId}
                    onChange={(e) => setSelectedId(e.target.value)}
                    className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-slate-200 dark:border-[#2A3446] bg-slate-50 dark:bg-[#0E131C] text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/40"
                  >
                    {materials.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.name} (Stock: {formatQty(m.stock)})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                      Cantidad a sumar
                    </label>
                    <input
                      type="text"
                      inputMode="decimal"
                      value={qtyToAdd}
                      placeholder="0"
                      onChange={(e) =>
                        setQtyToAdd(
                          sanitizeNumericInput(e.target.value, {
                            allowDecimal: true,
                            allowNegative: true,
                          })
                        )
                      }
                      className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-slate-200 dark:border-[#2A3446] bg-slate-50 dark:bg-[#0E131C] text-sm font-mono-num focus:outline-none focus:ring-2 focus:ring-blue-500/40"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                      Nuevo precio (opcional)
                    </label>
                    <input
                      type="text"
                      inputMode="numeric"
                      pattern="[0-9]*"
                      value={newPrice}
                      placeholder="Mantener"
                      onChange={(e) =>
                        setNewPrice(sanitizeNumericInput(e.target.value, { allowDecimal: false }))
                      }
                      className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-slate-200 dark:border-[#2A3446] bg-slate-50 dark:bg-[#0E131C] text-sm font-mono-num focus:outline-none focus:ring-2 focus:ring-blue-500/40"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={updating}
                  className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 hover:bg-blue-700 active:scale-[0.99] disabled:opacity-60 text-white text-sm font-semibold px-4 py-2 transition-all cursor-pointer"
                >
                  <PackagePlus className="w-4 h-4" />
                  <span>{updating ? 'Cargando...' : 'Cargar'}</span>
                </button>

                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Si ponés un precio nuevo, queda guardado como el último hasta que lo vuelvas a actualizar.
                </p>
              </form>
            )}
          </section>

          <section className="rounded-2xl bg-white dark:bg-[#131924] border border-slate-200 dark:border-[#232C3B] p-3.5 sm:p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display text-sm sm:text-base font-semibold">Existencias</h2>
              <span className="font-mono-num text-sm font-semibold text-slate-900 dark:text-slate-100">
                {formatGs(totalInventoryValue)}
              </span>
            </div>

            {materials.length === 0 ? (
              <p className="text-sm text-slate-500 dark:text-slate-400">Sin materiales.</p>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-[#232C3B]">
                {materials.map((m) => {
                  const lowOrEmpty = m.stock <= 0;
                  return (
                    <div
                      key={m.id}
                      className="py-2.5 first:pt-0 last:pb-0 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                          {m.name}
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400 font-mono-num">
                          Costo: {formatGs(m.price)}
                          <span aria-hidden="true"> · </span>
                          Valor: {formatGs(safeNum(m.stock, 0) * safeNum(m.price, 0))}
                        </p>
                      </div>
                      <div className="text-right shrink-0">
                        <span
                          className={`font-mono-num text-sm font-semibold inline-flex items-center gap-1 ${
                            lowOrEmpty
                              ? 'text-rose-600 dark:text-rose-400'
                              : 'text-slate-900 dark:text-slate-100'
                          }`}
                        >
                          {lowOrEmpty && <AlertCircle className="w-3.5 h-3.5" />}
                          <span>{formatQty(m.stock)}</span>
                        </span>
                        {lowOrEmpty && (
                          <p className="text-[11px] text-rose-600 dark:text-rose-400">
                            {m.stock < 0 ? 'Stock negativo' : 'Sin stock'}
                          </p>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>

        {/* Right Column: Printable Stock Report + Export */}
        <div
          className={`lg:col-span-6 lg:sticky lg:top-20 space-y-3 ${
            mobilePane === 'stock'
              ? 'fixed -left-[9999px] top-0 pointer-events-none lg:static lg:pointer-events-auto'
              : 'block'
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-display text-sm sm:text-base font-semibold">Vista previa del informe</h2>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={exporting !== null}
                onClick={() => void handleExport('png')}
                className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-[#2A3446] bg-white dark:bg-[#131924] hover:bg-slate-50 dark:hover:bg-[#1A2231] text-slate-800 dark:text-slate-100 text-xs font-semibold px-3 py-2 transition-colors cursor-pointer whitespace-nowrap"
              >
                <ImageDown className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                <span>{exporting === 'png' ? 'Generando...' : 'Imagen'}</span>
              </button>
              <button
                type="button"
                disabled={exporting !== null}
                onClick={() => void handleExport('pdf')}
                className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-[#2A3446] bg-white dark:bg-[#131924] hover:bg-slate-50 dark:hover:bg-[#1A2231] text-slate-800 dark:text-slate-100 text-xs font-semibold px-3 py-2 transition-colors cursor-pointer whitespace-nowrap"
              >
                <FileDown className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                <span>{exporting === 'pdf' ? 'Generando...' : 'PDF'}</span>
              </button>
            </div>
          </div>

          <PrintableStockReport materials={materials} reportRef={reportRef} />
        </div>
      </div>
    </div>
  );
};
