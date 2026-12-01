import React, { useEffect, useState } from 'react';
import { Check, Copy, Download, ExternalLink, MessageCircle, X } from 'lucide-react';
import {
  buildWhatsAppShareUrl,
  copyPngBlobToClipboard,
  downloadPngBlob,
} from '../utils/format';

interface WhatsAppShareModalProps {
  open: boolean;
  blob: Blob | null;
  filenameBase: string;
  copiedInitially: boolean;
  text: string;
  onClose: () => void;
  onToast: (msg: string) => void;
}

export const WhatsAppShareModal: React.FC<WhatsAppShareModalProps> = ({
  open,
  blob,
  filenameBase,
  copiedInitially,
  text,
  onClose,
  onToast,
}) => {
  const [phone, setPhone] = useState('');
  const [copied, setCopied] = useState(copiedInitially);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);

  useEffect(() => {
    setCopied(copiedInitially);
  }, [copiedInitially, open]);

  useEffect(() => {
    if (!open || !blob) {
      setPreviewUrl(null);
      return;
    }
    const url = URL.createObjectURL(blob);
    setPreviewUrl(url);
    return () => {
      URL.revokeObjectURL(url);
    };
  }, [open, blob]);

  if (!open || !blob) return null;

  const waUrl = buildWhatsAppShareUrl(phone, text);

  const handleRecopy = async () => {
    const ok = await copyPngBlobToClipboard(blob);
    setCopied(ok);
    onToast(ok ? 'Imagen copiada al portapapeles' : 'No se pudo copiar; usá el archivo descargado');
  };

  const handleRedownload = () => {
    downloadPngBlob(blob, filenameBase);
    onToast('Imagen descargada');
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-xs p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="whatsapp-share-title"
    >
      <div className="w-full sm:max-w-md rounded-t-3xl sm:rounded-2xl bg-white dark:bg-[#131924] border border-slate-200 dark:border-[#232C3B] p-5 sm:p-6 space-y-4 pb-safe max-h-[92vh] overflow-y-auto">
        <div className="mx-auto w-10 h-1 rounded-full bg-slate-300 dark:bg-slate-700 sm:hidden" />

        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
              <MessageCircle className="w-5 h-5" />
            </div>
            <div>
              <h3 id="whatsapp-share-title" className="font-display text-base font-semibold">
                Enviar imagen por WhatsApp
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {copied
                  ? 'Imagen copiada al portapapeles y descargada.'
                  : 'Imagen descargada lista para adjuntar.'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar"
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {previewUrl && (
          <div className="rounded-xl border border-slate-200 dark:border-[#232C3B] bg-slate-50 dark:bg-[#0E131C] p-2 flex justify-center max-h-48 overflow-hidden">
            <img
              src={previewUrl}
              alt="Vista previa del presupuesto"
              className="max-h-44 w-auto object-contain rounded-lg shadow-xs"
            />
          </div>
        )}

        <div className="rounded-xl bg-emerald-50/80 dark:bg-emerald-950/25 border border-emerald-200/80 dark:border-emerald-900/50 p-3 text-xs text-emerald-900 dark:text-emerald-200 leading-relaxed">
          {copied
            ? 'Al abrir el chat de WhatsApp, pegá la imagen con Ctrl+V (o Cmd+V en Mac) o adjuntá el archivo descargado.'
            : `Al abrir el chat de WhatsApp, adjuntá el archivo "${filenameBase}.png" desde tu carpeta de descargas.`}
        </div>

        <div>
          <label
            htmlFor="whatsapp-phone-input"
            className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1"
          >
            Número de WhatsApp (opcional)
          </label>
          <input
            id="whatsapp-phone-input"
            type="tel"
            inputMode="tel"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="Ej: 595981123456 (dejá vacío para elegir contacto)"
            className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-200 dark:border-[#2A3446] bg-slate-50 dark:bg-[#0E131C] text-sm font-mono-num focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
          />
        </div>

        <div className="space-y-2 pt-1">
          <a
            href={waUrl}
            target="_blank"
            rel="noopener noreferrer"
            onClick={onClose}
            className="w-full min-h-[46px] inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold px-4 py-2.5 transition-colors"
          >
            <MessageCircle className="w-4 h-4 shrink-0" />
            <span>Abrir WhatsApp</span>
            <ExternalLink className="w-3.5 h-3.5 opacity-80 shrink-0" />
          </a>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => void handleRecopy()}
              className="min-h-[42px] inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 dark:border-[#2A3446] bg-slate-50 dark:bg-[#1B2230] hover:bg-slate-100 dark:hover:bg-[#232C3D] text-slate-700 dark:text-slate-200 text-xs font-semibold px-3 py-2 transition-colors cursor-pointer whitespace-nowrap"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copied ? 'Copiada' : 'Copiar imagen'}</span>
            </button>

            <button
              type="button"
              onClick={handleRedownload}
              className="min-h-[42px] inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 dark:border-[#2A3446] bg-slate-50 dark:bg-[#1B2230] hover:bg-slate-100 dark:hover:bg-[#232C3D] text-slate-700 dark:text-slate-200 text-xs font-semibold px-3 py-2 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Descargar PNG</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
