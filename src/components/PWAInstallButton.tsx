import React, { useState } from 'react';
import { CheckCircle2, Download, Laptop, Share, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  variant?: 'compact' | 'sidebar' | 'card';
  onInstalled?: () => void;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  variant = 'card',
  onInstalled,
}) => {
  const { isInstallable, isInstalled, isIOS, isInIframe, install } = usePWAInstall();
  const [guideOpen, setGuideOpen] = useState(false);

  const handleInstallClick = async () => {
    if (isInstallable) {
      const ok = await install();
      if (ok && onInstalled) onInstalled();
      return;
    }
    setGuideOpen(true);
  };

  if (isInstalled) {
    if (variant === 'card') {
      return (
        <div className="rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/60 p-3 text-xs text-emerald-800 dark:text-emerald-300 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>La aplicación ya está instalada en este dispositivo.</span>
        </div>
      );
    }
    return null;
  }

  const buttonLabel = isInstallable
    ? 'Instalar aplicación'
    : isIOS
    ? 'Instalar en iPhone / iPad'
    : 'Instalar en PC o celular';

  return (
    <>
      <button
        type="button"
        onClick={() => void handleInstallClick()}
        className="w-full min-h-[46px] inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 hover:bg-blue-700 active:scale-[0.99] text-white text-sm font-semibold px-4 py-2.5 transition-all cursor-pointer"
      >
        <Download className="w-4 h-4" />
        <span>{buttonLabel}</span>
      </button>

      {guideOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-xs p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="pwa-guide-title"
        >
          <div className="w-full sm:max-w-md rounded-t-3xl sm:rounded-2xl bg-white dark:bg-[#131924] border border-slate-200 dark:border-[#232C3B] p-5 sm:p-6 space-y-4 pb-safe">
            <div className="mx-auto w-10 h-1 rounded-full bg-slate-300 dark:bg-slate-700 sm:hidden" />
            <div className="flex items-start justify-between gap-3">
              <h3 id="pwa-guide-title" className="font-display text-lg font-semibold">
                Instalar Presupuestos
              </h3>
              <button
                type="button"
                onClick={() => setGuideOpen(false)}
                aria-label="Cerrar"
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {isInIframe && (
              <div className="rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/50 p-3 text-xs text-amber-900 dark:text-amber-200">
                Estás viendo la app dentro de una vista previa embebida. Abrí el enlace directo de tu app (por ejemplo en GitHub Pages o en una pestaña nueva) para poder instalarla en tu escritorio o celular.
              </div>
            )}

            {isIOS ? (
              <div className="space-y-3 text-sm text-slate-600 dark:text-slate-300">
                <p>Para instalar la app en tu iPhone o iPad desde Safari:</p>
                <ol className="space-y-2 list-decimal pl-5">
                  <li>
                    Tocá el botón{' '}
                    <span className="inline-flex items-center gap-1 font-semibold text-slate-900 dark:text-slate-100">
                      Compartir <Share className="w-3.5 h-3.5" />
                    </span>{' '}
                    en la barra de Safari.
                  </li>
                  <li>
                    Deslizá hacia abajo y tocá{' '}
                    <strong className="text-slate-900 dark:text-slate-100">
                      Agregar a inicio
                    </strong>
                    .
                  </li>
                  <li>
                    Tocá <strong className="text-slate-900 dark:text-slate-100">Agregar</strong>{' '}
                    arriba a la derecha.
                  </li>
                </ol>
              </div>
            ) : (
              <div className="space-y-3 text-sm text-slate-600 dark:text-slate-300">
                <div className="flex items-start gap-3">
                  <Laptop className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0 mt-1" />
                  <div>
                    <p className="font-semibold text-slate-900 dark:text-slate-100">
                      En computadora (Chrome / Edge)
                    </p>
                    <p className="text-xs mt-0.5 leading-relaxed">
                      Hacé clic en el ícono de computadora/instalación en el extremo derecho de la barra de direcciones, o abrí el menú <strong>⋮ → Guardar y compartir → Instalar página como aplicación</strong>.
                    </p>
                  </div>
                </div>
                <div className="flex items-start gap-3">
                  <Smartphone className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0 mt-1" />
                  <div>
                    <p className="font-semibold text-slate-900 dark:text-slate-100">
                      En Android (Chrome)
                    </p>
                    <p className="text-xs mt-0.5 leading-relaxed">
                      Tocá el menú <strong>⋮</strong> arriba a la derecha y elegí{' '}
                      <strong>Instalar aplicación</strong> o <strong>Agregar a la pantalla principal</strong>.
                    </p>
                  </div>
                </div>
              </div>
            )}

            <button
              type="button"
              onClick={() => setGuideOpen(false)}
              className="w-full min-h-[44px] rounded-xl bg-slate-200 dark:bg-[#1B2230] hover:bg-slate-300 dark:hover:bg-[#242D3F] text-slate-900 dark:text-slate-100 text-sm font-semibold py-2.5 transition-colors cursor-pointer"
            >
              Entendido
            </button>
          </div>
        </div>
      )}
    </>
  );
};
