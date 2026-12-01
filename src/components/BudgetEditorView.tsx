import React, { useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  Copy,
  FileDown,
  FilePlus2,
  ImageDown,
  Lock,
  MessageCircle,
  Plus,
  Trash2,
} from 'lucide-react';
import {
  addBudgetLine,
  confirmBudgetSale,
  deleteBudgetLine,
  duplicateBudgetAsDraft,
  updateBudgetLine,
  updateDraftBudgetMeta,
} from '../services/firestoreService';
import { Budget, BudgetLine, Material, SCHEMA_LIMITS } from '../types';
import {
  buildBudgetWhatsAppText,
  calcLinesTotal,
  calcLineTotal,
  calcUnitPrice,
  copyPngBlobToClipboard,
  downloadPngBlob,
  exportElementToPdf,
  exportElementToPng,
  formatGs,
  formatQty,
  renderElementToPngBlob,
  safeNum,
  sanitizeBudgetFileName,
  sanitizeNumericInput,
} from '../utils/format';
import { ConfirmDialog } from './ConfirmDialog';
import { PrintableBudget } from './PrintableBudget';
import { WhatsAppShareModal } from './WhatsAppShareModal';

interface BudgetEditorViewProps {
  uid: string;
  materials: Material[];
  activeBudget: Budget | null;
  lines: BudgetLine[];
  loading: boolean;
  onCreateNewBudget: () => Promise<void>;
  onSelectBudgetId: (id: string) => void;
  onToast: (msg: string) => void;
}

interface LineRowProps {
  line: BudgetLine;
  locked: boolean;
  onUpdate: (lineId: string, patch: { qty: number; price: number; margin: number }) => Promise<void>;
  onDelete: (lineId: string) => Promise<void>;
}

const BudgetLineRow: React.FC<LineRowProps> = ({ line, locked, onUpdate, onDelete }) => {
  const [qty, setQty] = useState(String(line.qty));
  const [price, setPrice] = useState(String(Math.round(line.price)));
  const [margin, setMargin] = useState(String(line.margin));

  useEffect(() => {
    setQty(String(line.qty));
    setPrice(String(Math.round(line.price)));
    setMargin(String(line.margin));
  }, [line.id, line.qty, line.price, line.margin]);

  const commitIfChanged = () => {
    if (locked) return;
    const nq = Math.max(0.0001, safeNum(qty, line.qty));
    const np = Math.max(0, Math.round(safeNum(price, line.price)));
    const nm = Math.max(-100, Math.min(10000, safeNum(margin, line.margin)));
    setQty(String(nq));
    setPrice(String(np));
    setMargin(String(nm));
    if (nq !== line.qty || np !== line.price || nm !== line.margin) {
      void onUpdate(line.id, { qty: nq, price: np, margin: nm });
    }
  };

  const previewLine = {
    qty: Math.max(0, safeNum(qty, 0)),
    price: Math.max(0, safeNum(price, 0)),
    margin: safeNum(margin, 0),
  };

  return (
    <div className="py-3 first:pt-0 last:pb-0 border-t border-slate-100 dark:border-[#232C3B] first:border-t-0 space-y-2">
      <div className="flex items-center justify-between gap-2">
        <span className="font-medium text-sm text-slate-900 dark:text-slate-100 truncate">
          {line.name}
        </span>
        {!locked && (
          <button
            type="button"
            onClick={() => void onDelete(line.id)}
            aria-label={`Quitar ${line.name}`}
            className="min-h-[40px] min-w-[40px] -mr-2 flex items-center justify-center rounded-lg text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 transition-colors cursor-pointer shrink-0"
          >
            <Trash2 className="w-4 h-4" />
          </button>
        )}
      </div>

      <div className="grid grid-cols-3 gap-2">
        <div>
          <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">Cant.</label>
          <input
            type="text"
            inputMode="decimal"
            disabled={locked}
            value={qty}
            onChange={(e) => setQty(sanitizeNumericInput(e.target.value, { allowDecimal: true }))}
            onBlur={commitIfChanged}
            className="w-full min-h-[42px] px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-[#2A3446] bg-slate-50 dark:bg-[#0E131C] text-sm font-mono-num disabled:opacity-60 focus:outline-none focus:ring-2 focus:ring-blue-500/40"
          />
        </div>
        <div>
          <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">Precio</label>
          <input
            type="text"
            inputMode="numeric"
            pattern="[0-9]*"
            disabled={locked}
            value={price}
            onChange={(e) => setPrice(sanitizeNumericInput(e.target.value, { allowDecimal: false }))}
            onBlur={commitIfChanged}
            className="w-full min-h-[42px] px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-[#2A3446] bg-slate-50 dark:bg-[#0E131C] text-sm font-mono-num disabled:opacity-60 focus:outline-none focus:ring-2 focus:ring-blue-500/40"
          />
        </div>
        <div>
          <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">% venta</label>
          <input
            type="text"
            inputMode="decimal"
            disabled={locked}
            value={margin}
            onChange={(e) =>
              setMargin(sanitizeNumericInput(e.target.value, { allowDecimal: true, allowNegative: true }))
            }
            onBlur={commitIfChanged}
            className="w-full min-h-[42px] px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-[#2A3446] bg-slate-50 dark:bg-[#0E131C] text-sm font-mono-num disabled:opacity-60 focus:outline-none focus:ring-2 focus:ring-blue-500/40"
          />
        </div>
      </div>

      <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
        <span>Unitario: {formatGs(calcUnitPrice(previewLine.price, previewLine.margin))}</span>
        <span className="font-mono-num font-semibold text-sm text-slate-900 dark:text-slate-100">
          {formatGs(calcLineTotal(previewLine))}
        </span>
      </div>
    </div>
  );
};

export const BudgetEditorView: React.FC<BudgetEditorViewProps> = ({
  uid,
  materials,
  activeBudget,
  lines,
  loading,
  onCreateNewBudget,
  onSelectBudgetId,
  onToast,
}) => {
  const [mobilePane, setMobilePane] = useState<'edit' | 'preview'>('edit');
  const [client, setClient] = useState('');
  const [maker, setMaker] = useState('');
  const [date, setDate] = useState('');
  const [selectedMaterialId, setSelectedMaterialId] = useState('');
  const [qtyInput, setQtyInput] = useState('1');
  const [addingLine, setAddingLine] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [confirmBusy, setConfirmBusy] = useState(false);
  const [exporting, setExporting] = useState<'png' | 'whatsapp' | 'pdf' | null>(null);
  const [shareModal, setShareModal] = useState<{
    blob: Blob;
    filenameBase: string;
    copied: boolean;
    text: string;
  } | null>(null);
  const metaTimerRef = useRef<number | null>(null);
  const docRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!activeBudget) return;
    setClient(activeBudget.client);
    setMaker(activeBudget.maker);
    setDate(activeBudget.date);
  }, [activeBudget?.id, activeBudget?.client, activeBudget?.maker, activeBudget?.date]);

  useEffect(() => {
    if (materials.length === 0) {
      setSelectedMaterialId('');
      return;
    }
    if (!selectedMaterialId || !materials.some((m) => m.id === selectedMaterialId)) {
      setSelectedMaterialId(materials[0].id);
    }
  }, [materials, selectedMaterialId]);

  if (loading || !activeBudget) {
    return (
      <div className="grid lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 space-y-4">
          <div className="h-40 rounded-2xl bg-white dark:bg-[#131924] border border-slate-200 dark:border-[#232C3B] animate-pulse" />
          <div className="h-32 rounded-2xl bg-white dark:bg-[#131924] border border-slate-200 dark:border-[#232C3B] animate-pulse" />
        </div>
        <div className="hidden lg:block lg:col-span-5 h-96 rounded-2xl bg-white dark:bg-[#131924] border border-slate-200 dark:border-[#232C3B] animate-pulse" />
      </div>
    );
  }

  const locked = activeBudget.status === 'confirmed';
  const total = calcLinesTotal(lines);

  const scheduleMetaSave = (nextClient: string, nextMaker: string, nextDate: string) => {
    if (locked) return;
    if (metaTimerRef.current) window.clearTimeout(metaTimerRef.current);
    metaTimerRef.current = window.setTimeout(() => {
      void updateDraftBudgetMeta(activeBudget.id, {
        client: nextClient,
        maker: nextMaker,
        date: nextDate,
      });
    }, 350);
  };

  const flushMetaNow = async () => {
    if (locked) return;
    if (metaTimerRef.current) {
      window.clearTimeout(metaTimerRef.current);
      metaTimerRef.current = null;
    }
    if (
      client !== activeBudget.client ||
      maker !== activeBudget.maker ||
      date !== activeBudget.date
    ) {
      await updateDraftBudgetMeta(activeBudget.id, { client, maker, date });
    }
  };

  const handleAddLine = async (e: React.FormEvent) => {
    e.preventDefault();
    if (locked) return;
    const mat = materials.find((m) => m.id === selectedMaterialId);
    if (!mat) {
      onToast('Elegí un material primero');
      return;
    }
    const qty = Math.max(0.0001, safeNum(qtyInput, 1));
    setAddingLine(true);
    try {
      await flushMetaNow();
      await addBudgetLine(uid, activeBudget.id, lines, mat, qty);
      setQtyInput('1');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'No se pudo agregar el producto');
    } finally {
      setAddingLine(false);
    }
  };

  const handleUpdateLine = async (
    lineId: string,
    patch: { qty: number; price: number; margin: number }
  ) => {
    await updateBudgetLine(activeBudget.id, lineId, lines, patch);
  };

  const handleDeleteLine = async (lineId: string) => {
    await deleteBudgetLine(activeBudget.id, lineId, lines);
  };

  const handleConfirmSale = async () => {
    setConfirmBusy(true);
    try {
      await flushMetaNow();
      const mergedBudget: Budget = {
        ...activeBudget,
        client,
        maker,
        date,
      };
      const shortages = await confirmBudgetSale(mergedBudget, lines, materials);
      setConfirmOpen(false);
      if (shortages.length > 0) {
        onToast(`Venta confirmada. Sin stock suficiente en: ${shortages.join(', ')}`);
      } else {
        onToast('Venta confirmada e inventario descontado');
      }
    } catch {
      onToast('No se pudo confirmar la venta');
    } finally {
      setConfirmBusy(false);
    }
  };

  const handleDuplicate = async () => {
    try {
      const newId = await duplicateBudgetAsDraft(uid, activeBudget, lines);
      onSelectBudgetId(newId);
      setMobilePane('edit');
      onToast('Copia creada como nuevo borrador');
    } catch {
      onToast('No se pudo duplicar el presupuesto');
    }
  };

  const handleShareWhatsApp = async () => {
    if (!docRef.current) return;
    setExporting('whatsapp');
    try {
      const blob = await renderElementToPngBlob(docRef.current);
      const fname = sanitizeBudgetFileName(client);
      const text = buildBudgetWhatsAppText(
        { client, maker, date, status: activeBudget.status },
        lines
      );
      const file = new File([blob], `${fname}.png`, { type: 'image/png' });

      if (
        typeof navigator !== 'undefined' &&
        typeof navigator.canShare === 'function' &&
        navigator.canShare({ files: [file] }) &&
        typeof navigator.share === 'function'
      ) {
        try {
          await navigator.share({ files: [file], title: fname, text });
          return;
        } catch (err) {
          if (err instanceof Error && err.name === 'AbortError') {
            return;
          }
          // Fall through to clipboard + download + WhatsApp Web modal
        }
      }

      const copied = await copyPngBlobToClipboard(blob);
      downloadPngBlob(blob, fname);
      setShareModal({ blob, filenameBase: fname, copied, text });
      onToast(
        copied
          ? 'Imagen copiada y descargada para WhatsApp'
          : 'Imagen descargada para enviar por WhatsApp'
      );
    } catch {
      onToast('No se pudo generar la imagen para WhatsApp');
    } finally {
      setExporting(null);
    }
  };

  const handleExport = async (type: 'png' | 'pdf') => {
    if (!docRef.current) return;
    setExporting(type);
    try {
      const fname = sanitizeBudgetFileName(client);
      if (type === 'png') {
        await exportElementToPng(docRef.current, fname);
        onToast('Imagen descargada');
      } else {
        await exportElementToPdf(docRef.current, fname);
        onToast('PDF descargado');
      }
    } catch {
      onToast(`No se pudo generar el ${type === 'png' ? 'archivo PNG' : 'PDF'}`);
    } finally {
      setExporting(null);
    }
  };

  const selectedMat = materials.find((m) => m.id === selectedMaterialId);

  return (
    <div className="space-y-4">
      {/* Mobile-only compact pane toggle + running total */}
      <div className="lg:hidden flex items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-200/70 dark:bg-[#131924] border border-slate-200 dark:border-[#232C3B]">
          <button
            type="button"
            onClick={() => setMobilePane('edit')}
            className={`min-h-[36px] px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
              mobilePane === 'edit'
                ? 'bg-white dark:bg-[#1E2736] text-slate-900 dark:text-slate-100 shadow-xs'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            Editar
          </button>
          <button
            type="button"
            onClick={() => setMobilePane('preview')}
            className={`min-h-[36px] px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
              mobilePane === 'preview'
                ? 'bg-white dark:bg-[#1E2736] text-slate-900 dark:text-slate-100 shadow-xs'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            Vista previa
          </button>
        </div>

        <div className="text-right min-w-0">
          <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-none">Total</p>
          <p className="font-mono-num text-base font-bold text-slate-900 dark:text-slate-100 truncate">
            {formatGs(total)}
          </p>
        </div>
      </div>

      <div className="grid lg:grid-cols-12 gap-5 items-start">
        {/* Left Column: Editor */}
        <div className={`lg:col-span-7 space-y-4 ${mobilePane === 'preview' ? 'hidden lg:block' : ''}`}>
          {locked && (
            <div className="rounded-2xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/60 p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start gap-2.5">
                <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                <div>
                  <p className="text-sm font-semibold text-emerald-900 dark:text-emerald-200">
                    Venta confirmada · Inventario descontado
                  </p>
                  <p className="text-xs text-emerald-700 dark:text-emerald-300/90 mt-0.5">
                    Guardado en historial. Podés iniciar uno nuevo o duplicarlo.
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={handleDuplicate}
                  className="min-h-[40px] px-3 py-2 rounded-xl border border-emerald-300 dark:border-emerald-700 bg-white dark:bg-[#131924] text-emerald-800 dark:text-emerald-200 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                >
                  <Copy className="w-3.5 h-3.5" />
                  <span>Duplicar</span>
                </button>
                <button
                  type="button"
                  onClick={() => void onCreateNewBudget()}
                  className="min-h-[40px] px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                >
                  <FilePlus2 className="w-3.5 h-3.5" />
                  <span>Nuevo</span>
                </button>
              </div>
            </div>
          )}

          {/* Datos del presupuesto */}
          <section className="rounded-2xl bg-white dark:bg-[#131924] border border-slate-200 dark:border-[#232C3B] p-3.5 sm:p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display text-sm sm:text-base font-semibold">Datos del presupuesto</h2>
              {locked ? (
                <span className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 dark:text-slate-400">
                  <Lock className="w-3.5 h-3.5" />
                  Protegido
                </span>
              ) : (
                <span className="text-xs text-slate-500 dark:text-slate-400">Borrador</span>
              )}
            </div>

            <div className="grid grid-cols-2 gap-2.5 sm:gap-3">
              <div className="col-span-2">
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  A nombre de
                </label>
                <input
                  type="text"
                  maxLength={SCHEMA_LIMITS.CLIENT_MAX}
                  disabled={locked}
                  value={client}
                  placeholder="Nombre del cliente o empresa"
                  onChange={(e) => {
                    setClient(e.target.value);
                    scheduleMetaSave(e.target.value, maker, date);
                  }}
                  onBlur={() => void flushMetaNow()}
                  className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-slate-200 dark:border-[#2A3446] bg-slate-50 dark:bg-[#0E131C] text-sm disabled:opacity-60 focus:outline-none focus:ring-2 focus:ring-blue-500/40"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Elaborado por
                </label>
                <input
                  type="text"
                  maxLength={SCHEMA_LIMITS.MAKER_MAX}
                  disabled={locked}
                  value={maker}
                  placeholder="Tu nombre"
                  onChange={(e) => {
                    setMaker(e.target.value);
                    scheduleMetaSave(client, e.target.value, date);
                  }}
                  onBlur={() => void flushMetaNow()}
                  className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-slate-200 dark:border-[#2A3446] bg-slate-50 dark:bg-[#0E131C] text-sm disabled:opacity-60 focus:outline-none focus:ring-2 focus:ring-blue-500/40"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Fecha
                </label>
                <input
                  type="date"
                  disabled={locked}
                  value={date}
                  onChange={(e) => {
                    setDate(e.target.value);
                    scheduleMetaSave(client, maker, e.target.value);
                  }}
                  onBlur={() => void flushMetaNow()}
                  className="w-full min-h-[42px] px-2.5 sm:px-3 py-2 rounded-xl border border-slate-200 dark:border-[#2A3446] bg-slate-50 dark:bg-[#0E131C] text-sm disabled:opacity-60 focus:outline-none focus:ring-2 focus:ring-blue-500/40"
                />
              </div>
            </div>
          </section>

          {/* Agregar producto */}
          {!locked && (
            <section className="rounded-2xl bg-white dark:bg-[#131924] border border-slate-200 dark:border-[#232C3B] p-3.5 sm:p-5 space-y-2.5">
              <h2 className="font-display text-sm sm:text-base font-semibold">Agregar producto</h2>

              {materials.length === 0 ? (
                <p className="text-sm text-slate-500 dark:text-slate-400">
                  Todavía no tenés materiales cargados. Agregalos desde la pestaña Materiales.
                </p>
              ) : (
                <form onSubmit={handleAddLine} className="grid grid-cols-12 gap-2.5 items-end">
                  <div className="col-span-12 sm:col-span-6">
                    <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                      Material
                    </label>
                    <select
                      value={selectedMaterialId}
                      onChange={(e) => setSelectedMaterialId(e.target.value)}
                      className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-slate-200 dark:border-[#2A3446] bg-slate-50 dark:bg-[#0E131C] text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/40"
                    >
                      {materials.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.name} ({formatGs(calcUnitPrice(m.price, m.margin))})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="col-span-5 sm:col-span-3">
                    <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                      Cantidad
                    </label>
                    <input
                      type="text"
                      inputMode="decimal"
                      value={qtyInput}
                      onChange={(e) =>
                        setQtyInput(sanitizeNumericInput(e.target.value, { allowDecimal: true }))
                      }
                      className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-slate-200 dark:border-[#2A3446] bg-slate-50 dark:bg-[#0E131C] text-sm font-mono-num focus:outline-none focus:ring-2 focus:ring-blue-500/40"
                    />
                  </div>

                  <div className="col-span-7 sm:col-span-3">
                    <button
                      type="submit"
                      disabled={addingLine}
                      className="w-full min-h-[42px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 active:scale-[0.99] text-white text-sm font-semibold px-4 py-2 transition-all cursor-pointer disabled:opacity-60 whitespace-nowrap"
                    >
                      <Plus className="w-4 h-4" />
                      <span>Agregar</span>
                    </button>
                  </div>
                </form>
              )}

              {selectedMat && (
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Stock: <span className="font-mono-num font-medium text-slate-700 dark:text-slate-200">{formatQty(selectedMat.stock)}</span>
                  <span aria-hidden="true"> · </span>
                  Venta: <span className="font-mono-num font-medium text-slate-700 dark:text-slate-200">{formatGs(calcUnitPrice(selectedMat.price, selectedMat.margin))}</span>
                </p>
              )}
            </section>
          )}

          {/* Detalle de líneas */}
          <section className="rounded-2xl bg-white dark:bg-[#131924] border border-slate-200 dark:border-[#232C3B] p-3.5 sm:p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display text-sm sm:text-base font-semibold">Detalle</h2>
              <span className="text-xs text-slate-500 dark:text-slate-400 font-mono-num">
                {lines.length} {lines.length === 1 ? 'producto' : 'productos'}
              </span>
            </div>

            {lines.length === 0 ? (
              <p className="text-sm text-slate-500 dark:text-slate-400 py-1">
                Agregá productos al presupuesto para calcular el total.
              </p>
            ) : (
              <div>
                {lines.map((line) => (
                  <BudgetLineRow
                    key={line.id}
                    line={line}
                    locked={locked}
                    onUpdate={handleUpdateLine}
                    onDelete={handleDeleteLine}
                  />
                ))}
              </div>
            )}

            <div className="pt-3 border-t border-slate-200 dark:border-[#232C3B] flex items-center justify-between gap-4">
              <span className="text-sm font-medium text-slate-600 dark:text-slate-300">Total general</span>
              <span className="font-mono-num text-lg sm:text-xl font-bold text-slate-900 dark:text-slate-100">
                {formatGs(total)}
              </span>
            </div>
          </section>

          {/* Actions */}
          <section className="space-y-2">
            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                disabled={exporting !== null}
                onClick={() => void handleExport('png')}
                className="min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 dark:border-[#2A3446] bg-white dark:bg-[#131924] hover:bg-slate-50 dark:hover:bg-[#1A2231] text-slate-800 dark:text-slate-100 text-xs sm:text-sm font-semibold px-2.5 sm:px-3 py-2 transition-colors cursor-pointer whitespace-nowrap"
              >
                <ImageDown className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
                <span>{exporting === 'png' ? 'Generando...' : 'Imagen'}</span>
              </button>

              <button
                type="button"
                disabled={exporting !== null}
                onClick={() => void handleShareWhatsApp()}
                className="min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-xl border border-emerald-200 dark:border-emerald-800/60 bg-emerald-50/70 dark:bg-emerald-950/30 hover:bg-emerald-100/80 dark:hover:bg-emerald-950/50 text-emerald-800 dark:text-emerald-300 text-xs sm:text-sm font-semibold px-2.5 sm:px-3 py-2 transition-colors cursor-pointer whitespace-nowrap"
              >
                <MessageCircle className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                <span>{exporting === 'whatsapp' ? 'Generando...' : 'WhatsApp'}</span>
              </button>

              <button
                type="button"
                disabled={exporting !== null}
                onClick={() => void handleExport('pdf')}
                className="min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 dark:border-[#2A3446] bg-white dark:bg-[#131924] hover:bg-slate-50 dark:hover:bg-[#1A2231] text-slate-800 dark:text-slate-100 text-xs sm:text-sm font-semibold px-2.5 sm:px-3 py-2 transition-colors cursor-pointer whitespace-nowrap"
              >
                <FileDown className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
                <span>{exporting === 'pdf' ? 'Generando...' : 'PDF'}</span>
              </button>
            </div>

            {!locked && (
              <button
                type="button"
                disabled={lines.length === 0}
                onClick={() => setConfirmOpen(true)}
                className="w-full min-h-[46px] inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 hover:bg-blue-700 active:scale-[0.99] disabled:opacity-50 text-white text-sm font-semibold px-4 py-2.5 transition-all cursor-pointer"
              >
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>Confirmar venta (descontar inventario)</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => void onCreateNewBudget()}
              className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl bg-slate-200/80 dark:bg-[#1B2230] hover:bg-slate-200 dark:hover:bg-[#232C3D] text-slate-800 dark:text-slate-200 text-sm font-semibold px-4 py-2 transition-colors cursor-pointer"
            >
              <FilePlus2 className="w-4 h-4 shrink-0" />
              <span>Nuevo presupuesto</span>
            </button>
          </section>
        </div>

        {/* Right Column: Live Printable Preview (kept mounted off-screen when mobilePane is edit so PNG/PDF export always works) */}
        <div
          className={`lg:col-span-5 lg:sticky lg:top-20 space-y-3 ${
            mobilePane === 'edit'
              ? 'fixed -left-[9999px] top-0 pointer-events-none lg:static lg:pointer-events-auto'
              : 'block'
          }`}
        >
          <div className="flex items-center justify-between">
            <h2 className="font-display text-sm sm:text-base font-semibold">Vista previa del documento</h2>
            <span className="text-xs text-slate-500 dark:text-slate-400">Listo para enviar</span>
          </div>

          <PrintableBudget
            docRef={docRef}
            budget={{ client, maker, date, status: activeBudget.status }}
            lines={lines}
          />

          <div className="grid grid-cols-3 gap-2 lg:hidden pt-1">
            <button
              type="button"
              disabled={exporting !== null}
              onClick={() => void handleExport('png')}
              className="min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 dark:border-[#2A3446] bg-white dark:bg-[#131924] text-slate-800 dark:text-slate-100 text-xs font-semibold px-2 py-2 cursor-pointer whitespace-nowrap"
            >
              <ImageDown className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
              <span>{exporting === 'png' ? 'Generando...' : 'Imagen'}</span>
            </button>
            <button
              type="button"
              disabled={exporting !== null}
              onClick={() => void handleShareWhatsApp()}
              className="min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-xl border border-emerald-200 dark:border-emerald-800/60 bg-emerald-50/70 dark:bg-emerald-950/30 text-emerald-800 dark:text-emerald-300 text-xs font-semibold px-2 py-2 cursor-pointer whitespace-nowrap"
            >
              <MessageCircle className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
              <span>{exporting === 'whatsapp' ? 'Generando...' : 'WhatsApp'}</span>
            </button>
            <button
              type="button"
              disabled={exporting !== null}
              onClick={() => void handleExport('pdf')}
              className="min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 dark:border-[#2A3446] bg-white dark:bg-[#131924] text-slate-800 dark:text-slate-100 text-xs font-semibold px-2 py-2 cursor-pointer whitespace-nowrap"
            >
              <FileDown className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
              <span>{exporting === 'pdf' ? 'Generando...' : 'PDF'}</span>
            </button>
          </div>
        </div>
      </div>

      <ConfirmDialog
        open={confirmOpen}
        title="Confirmar venta"
        description={`Se descontarán del inventario las cantidades de los ${lines.length} productos incluidos y el presupuesto quedará guardado como venta confirmada por ${formatGs(total)}.`}
        confirmLabel="Confirmar venta"
        busy={confirmBusy}
        onConfirm={() => void handleConfirmSale()}
        onCancel={() => setConfirmOpen(false)}
      />

      <WhatsAppShareModal
        open={shareModal !== null}
        blob={shareModal?.blob ?? null}
        filenameBase={shareModal?.filenameBase ?? 'Presupuesto'}
        copiedInitially={shareModal?.copied ?? false}
        text={shareModal?.text ?? ''}
        onClose={() => setShareModal(null)}
        onToast={onToast}
      />
    </div>
  );
};
