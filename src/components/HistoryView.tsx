import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  ChevronRight,
  Clock,
  Copy,
  Edit3,
  FileDown,
  FilePlus2,
  ImageDown,
  MessageCircle,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import {
  deleteDraftBudget,
  duplicateBudgetAsDraft,
  subscribeBudgetLines,
} from '../services/firestoreService';
import { Budget, BudgetLine } from '../types';
import {
  buildBudgetWhatsAppText,
  copyPngBlobToClipboard,
  downloadPngBlob,
  exportElementToPdf,
  exportElementToPng,
  formatGs,
  formatShortDate,
  renderElementToPngBlob,
  sanitizeBudgetFileName,
} from '../utils/format';
import { ConfirmDialog } from './ConfirmDialog';
import { PrintableBudget } from './PrintableBudget';
import { WhatsAppShareModal } from './WhatsAppShareModal';

interface HistoryViewProps {
  uid: string;
  budgets: Budget[];
  activeBudgetId: string | null;
  onEditDraft: (budgetId: string) => void;
  onCreateNewBudget: () => Promise<void>;
  onToast: (msg: string) => void;
}

type HistoryFilter = 'all' | 'confirmed' | 'draft';

export const HistoryView: React.FC<HistoryViewProps> = ({
  uid,
  budgets,
  activeBudgetId,
  onEditDraft,
  onCreateNewBudget,
  onToast,
}) => {
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<HistoryFilter>('all');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [mobileModalOpen, setMobileModalOpen] = useState(false);
  const [selectedLines, setSelectedLines] = useState<BudgetLine[]>([]);
  const [loadingLines, setLoadingLines] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<Budget | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [exporting, setExporting] = useState<'png' | 'whatsapp' | 'pdf' | null>(null);
  const [shareModal, setShareModal] = useState<{
    blob: Blob;
    filenameBase: string;
    copied: boolean;
    text: string;
  } | null>(null);
  const previewRef = useRef<HTMLDivElement | null>(null);

  const filteredBudgets = useMemo(() => {
    const q = search.trim().toLowerCase();
    return budgets.filter((b) => {
      if (filter !== 'all' && b.status !== filter) return false;
      if (!q) return true;
      return (
        b.client.toLowerCase().includes(q) ||
        b.maker.toLowerCase().includes(q) ||
        b.date.includes(q)
      );
    });
  }, [budgets, filter, search]);

  const stats = useMemo(() => {
    const confirmed = budgets.filter((b) => b.status === 'confirmed');
    const drafts = budgets.filter((b) => b.status === 'draft');
    const confirmedTotal = confirmed.reduce((sum, b) => sum + b.totalAmount, 0);
    return {
      totalCount: budgets.length,
      confirmedCount: confirmed.length,
      draftCount: drafts.length,
      confirmedTotal,
    };
  }, [budgets]);

  useEffect(() => {
    if (filteredBudgets.length === 0) {
      setSelectedId(null);
      return;
    }
    if (!selectedId || !filteredBudgets.some((b) => b.id === selectedId)) {
      setSelectedId(filteredBudgets[0].id);
    }
  }, [filteredBudgets, selectedId]);

  const selectedBudget = useMemo(
    () => budgets.find((b) => b.id === selectedId) ?? null,
    [budgets, selectedId]
  );

  useEffect(() => {
    if (!selectedBudget) {
      setSelectedLines([]);
      return;
    }
    setLoadingLines(true);
    const unsub = subscribeBudgetLines(uid, selectedBudget.id, (lines) => {
      setSelectedLines(lines);
      setLoadingLines(false);
    });
    return () => unsub();
  }, [uid, selectedBudget?.id]);

  const handleSelectRow = (budgetId: string) => {
    setSelectedId(budgetId);
    if (window.innerWidth < 1024) {
      setMobileModalOpen(true);
    }
  };

  const handleDuplicate = async (budget: Budget) => {
    try {
      const newId = await duplicateBudgetAsDraft(uid, budget, selectedLines);
      setMobileModalOpen(false);
      onEditDraft(newId);
      onToast('Presupuesto duplicado como nuevo borrador');
    } catch {
      onToast('No se pudo duplicar el presupuesto');
    }
  };

  const handleDeleteDraft = async () => {
    if (!deleteTarget) return;
    setDeleteBusy(true);
    try {
      await deleteDraftBudget(uid, deleteTarget.id);
      if (selectedId === deleteTarget.id) {
        setSelectedId(null);
        setMobileModalOpen(false);
      }
      setDeleteTarget(null);
      onToast('Borrador eliminado');
    } catch {
      onToast('No se pudo eliminar el borrador');
    } finally {
      setDeleteBusy(false);
    }
  };

  const handleShareWhatsApp = async (budget: Budget) => {
    if (!previewRef.current) return;
    setExporting('whatsapp');
    try {
      const blob = await renderElementToPngBlob(previewRef.current);
      const fname = sanitizeBudgetFileName(budget.client);
      const text = buildBudgetWhatsAppText(budget, selectedLines);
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

  const handleExport = async (type: 'png' | 'pdf', budget: Budget) => {
    if (!previewRef.current) return;
    setExporting(type);
    try {
      const fname = sanitizeBudgetFileName(budget.client);
      if (type === 'png') {
        await exportElementToPng(previewRef.current, fname);
        onToast('Imagen descargada');
      } else {
        await exportElementToPdf(previewRef.current, fname);
        onToast('PDF descargado');
      }
    } catch {
      onToast(`No se pudo generar el ${type === 'png' ? 'archivo PNG' : 'PDF'}`);
    } finally {
      setExporting(null);
    }
  };

  const renderInspector = (budget: Budget) => (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="font-display text-lg font-semibold">
            {budget.client.trim() || 'Sin nombre de cliente'}
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {formatShortDate(budget.date)}
            <span aria-hidden="true"> · </span>
            {budget.maker.trim() || 'Sin responsable'}
            <span aria-hidden="true"> · </span>
            {budget.status === 'confirmed' ? 'Venta confirmada' : 'Borrador'}
          </p>
        </div>
        <span className="font-mono-num text-lg font-bold text-slate-900 dark:text-slate-100">
          {formatGs(budget.totalAmount)}
        </span>
      </div>

      {budget.stockShortages && budget.stockShortages.length > 0 && (
        <div className="rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/50 px-3.5 py-2.5 text-xs text-amber-800 dark:text-amber-300">
          Sin stock suficiente al confirmar: {budget.stockShortages.join(', ')}
        </div>
      )}

      <div className="flex flex-wrap gap-2">
        {budget.status === 'draft' && (
          <button
            type="button"
            onClick={() => {
              setMobileModalOpen(false);
              onEditDraft(budget.id);
            }}
            className="min-h-[42px] inline-flex items-center gap-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold px-3.5 py-2 transition-colors cursor-pointer whitespace-nowrap"
          >
            <Edit3 className="w-3.5 h-3.5" />
            <span>{budget.id === activeBudgetId ? 'Editando ahora' : 'Editar borrador'}</span>
          </button>
        )}

        <button
          type="button"
          disabled={loadingLines}
          onClick={() => void handleDuplicate(budget)}
          className="min-h-[42px] inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-[#2A3446] bg-white dark:bg-[#1B2230] hover:bg-slate-50 dark:hover:bg-[#232C3D] text-slate-800 dark:text-slate-100 text-xs font-semibold px-3.5 py-2 transition-colors cursor-pointer whitespace-nowrap"
        >
          <Copy className="w-3.5 h-3.5" />
          <span>Duplicar</span>
        </button>

        <button
          type="button"
          disabled={exporting !== null || loadingLines}
          onClick={() => void handleExport('png', budget)}
          className="min-h-[42px] inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-[#2A3446] bg-white dark:bg-[#1B2230] hover:bg-slate-50 dark:hover:bg-[#232C3D] text-slate-800 dark:text-slate-100 text-xs font-semibold px-3.5 py-2 transition-colors cursor-pointer whitespace-nowrap"
        >
          <ImageDown className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
          <span>{exporting === 'png' ? 'Generando...' : 'Imagen'}</span>
        </button>

        <button
          type="button"
          disabled={exporting !== null || loadingLines}
          onClick={() => void handleShareWhatsApp(budget)}
          className="min-h-[42px] inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 dark:border-emerald-800/60 bg-emerald-50/70 dark:bg-emerald-950/30 hover:bg-emerald-100/80 dark:hover:bg-emerald-950/50 text-emerald-800 dark:text-emerald-300 text-xs font-semibold px-3.5 py-2 transition-colors cursor-pointer whitespace-nowrap"
        >
          <MessageCircle className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
          <span>{exporting === 'whatsapp' ? 'Generando...' : 'WhatsApp'}</span>
        </button>

        <button
          type="button"
          disabled={exporting !== null || loadingLines}
          onClick={() => void handleExport('pdf', budget)}
          className="min-h-[42px] inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-[#2A3446] bg-white dark:bg-[#1B2230] hover:bg-slate-50 dark:hover:bg-[#232C3D] text-slate-800 dark:text-slate-100 text-xs font-semibold px-3.5 py-2 transition-colors cursor-pointer whitespace-nowrap"
        >
          <FileDown className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
          <span>{exporting === 'pdf' ? 'Generando...' : 'PDF'}</span>
        </button>

        {budget.status === 'draft' && budgets.length > 1 && (
          <button
            type="button"
            onClick={() => setDeleteTarget(budget)}
            className="min-h-[42px] inline-flex items-center gap-1.5 rounded-xl border border-rose-200 dark:border-rose-900/50 bg-rose-50 dark:bg-rose-950/30 hover:bg-rose-100 dark:hover:bg-rose-950/50 text-rose-700 dark:text-rose-300 text-xs font-semibold px-3.5 py-2 transition-colors cursor-pointer whitespace-nowrap"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>Eliminar</span>
          </button>
        )}
      </div>

      {loadingLines ? (
        <div className="h-64 rounded-xl bg-slate-100 dark:bg-[#1B2230] animate-pulse" />
      ) : (
        <PrintableBudget docRef={previewRef} budget={budget} lines={selectedLines} />
      )}
    </div>
  );

  return (
    <div className="space-y-4">
      {/* KPI Summary Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 sm:gap-3">
        <div className="rounded-2xl bg-white dark:bg-[#131924] border border-slate-200 dark:border-[#232C3B] p-3 sm:p-4">
          <p className="text-xs text-slate-500 dark:text-slate-400">Preparados</p>
          <p className="font-mono-num text-xl sm:text-2xl font-bold mt-0.5">{stats.totalCount}</p>
        </div>
        <div className="rounded-2xl bg-white dark:bg-[#131924] border border-slate-200 dark:border-[#232C3B] p-3 sm:p-4">
          <p className="text-xs text-slate-500 dark:text-slate-400">Confirmados</p>
          <p className="font-mono-num text-xl sm:text-2xl font-bold mt-0.5 text-emerald-600 dark:text-emerald-400">
            {stats.confirmedCount}
          </p>
        </div>
        <div className="col-span-2 sm:col-span-1 rounded-2xl bg-white dark:bg-[#131924] border border-slate-200 dark:border-[#232C3B] p-3 sm:p-4 flex items-center justify-between sm:block">
          <p className="text-xs text-slate-500 dark:text-slate-400">Ventas totales</p>
          <p className="font-mono-num text-lg sm:text-xl font-bold sm:mt-0.5">
            {formatGs(stats.confirmedTotal)}
          </p>
        </div>
      </div>

      {/* Filter & Search Bar */}
      <div className="flex flex-col sm:flex-row gap-3 sm:items-center justify-between">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar por cliente, responsable o fecha..."
            className="w-full min-h-[44px] pl-10 pr-3.5 py-2 rounded-xl border border-slate-200 dark:border-[#2A3446] bg-white dark:bg-[#131924] text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/40"
          />
        </div>

        <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-200/70 dark:bg-[#131924] border border-slate-200 dark:border-[#232C3B] self-start sm:self-auto">
          {(
            [
              { id: 'all', label: 'Todos' },
              { id: 'confirmed', label: 'Confirmados' },
              { id: 'draft', label: 'Borradores' },
            ] as Array<{ id: HistoryFilter; label: string }>
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id)}
              className={`min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                filter === tab.id
                  ? 'bg-white dark:bg-[#1E2736] text-slate-900 dark:text-slate-100 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Main Split Content */}
      {filteredBudgets.length === 0 ? (
        <div className="rounded-2xl bg-white dark:bg-[#131924] border border-slate-200 dark:border-[#232C3B] p-8 text-center space-y-3">
          <p className="text-sm text-slate-500 dark:text-slate-400">
            {budgets.length === 0
              ? 'Todavía no preparaste ningún presupuesto.'
              : 'No encontramos presupuestos con ese criterio de búsqueda.'}
          </p>
          <button
            type="button"
            onClick={() => void onCreateNewBudget()}
            className="min-h-[44px] inline-flex items-center gap-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold px-4 py-2.5 transition-colors cursor-pointer"
          >
            <FilePlus2 className="w-4 h-4" />
            <span>Crear presupuesto</span>
          </button>
        </div>
      ) : (
        <div className="grid lg:grid-cols-12 gap-6 items-start">
          {/* List */}
          <div className="lg:col-span-5 rounded-2xl bg-white dark:bg-[#131924] border border-slate-200 dark:border-[#232C3B] divide-y divide-slate-100 dark:divide-[#232C3B] overflow-hidden">
            {filteredBudgets.map((b) => {
              const isSelected = b.id === selectedId;
              const isConfirmed = b.status === 'confirmed';
              return (
                <button
                  key={b.id}
                  type="button"
                  onClick={() => handleSelectRow(b.id)}
                  className={`w-full min-h-[64px] text-left px-4 py-3.5 flex items-center justify-between gap-3 transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-blue-50/80 dark:bg-blue-500/10'
                      : 'hover:bg-slate-50 dark:hover:bg-[#18202D]'
                  }`}
                >
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex items-center gap-2">
                      {isConfirmed ? (
                        <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                      ) : (
                        <Clock className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                      )}
                      <span className="font-medium text-sm text-slate-900 dark:text-slate-100 truncate">
                        {b.client.trim() || 'Sin nombre de cliente'}
                      </span>
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                      <span>{formatShortDate(b.date)}</span>
                      <span aria-hidden="true"> · </span>
                      <span>
                        {b.lineCount} {b.lineCount === 1 ? 'ítem' : 'ítems'}
                      </span>
                      <span aria-hidden="true"> · </span>
                      <span>{isConfirmed ? 'Confirmado' : 'Borrador'}</span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <span className="font-mono-num text-sm font-semibold text-slate-900 dark:text-slate-100">
                      {formatGs(b.totalAmount)}
                    </span>
                    <ChevronRight className="w-4 h-4 text-slate-400 lg:hidden" />
                  </div>
                </button>
              );
            })}
          </div>

          {/* Desktop Detail Inspector */}
          <div className="hidden lg:block lg:col-span-7 rounded-2xl bg-white dark:bg-[#131924] border border-slate-200 dark:border-[#232C3B] p-5 sticky top-20">
            {selectedBudget ? (
              renderInspector(selectedBudget)
            ) : (
              <p className="text-sm text-slate-500 dark:text-slate-400 py-8 text-center">
                Seleccioná un presupuesto para ver su detalle.
              </p>
            )}
          </div>
        </div>
      )}

      {/* Mobile Detail Sheet / Modal */}
      {mobileModalOpen && selectedBudget && (
        <div
          className="fixed inset-0 z-50 lg:hidden bg-black/50 backdrop-blur-xs flex items-end"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-h-[90vh] overflow-y-auto rounded-t-3xl bg-white dark:bg-[#131924] border-t border-slate-200 dark:border-[#232C3B] p-4 pb-safe space-y-4">
            <div className="flex items-center justify-between sticky top-0 bg-white dark:bg-[#131924] pb-2 border-b border-slate-100 dark:border-[#232C3B]">
              <span className="font-display text-sm font-semibold">Detalle del presupuesto</span>
              <button
                type="button"
                onClick={() => setMobileModalOpen(false)}
                aria-label="Cerrar detalle"
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-500 hover:text-slate-900 dark:hover:text-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            {renderInspector(selectedBudget)}
          </div>
        </div>
      )}

      <ConfirmDialog
        open={deleteTarget !== null}
        title="Eliminar borrador"
        description={`¿Querés eliminar el borrador${deleteTarget?.client ? ` de "${deleteTarget.client}"` : ''}? Esta acción no se puede deshacer.`}
        confirmLabel="Eliminar"
        variant="danger"
        busy={deleteBusy}
        onConfirm={() => void handleDeleteDraft()}
        onCancel={() => setDeleteTarget(null)}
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
