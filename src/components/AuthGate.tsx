import React, { useState } from 'react';
import { Check, Laptop, Moon, Smartphone, Sun } from 'lucide-react';
import { signInWithGoogle } from '../firebase';
import { ThemePreference } from '../types';
import { PWAInstallButton } from './PWAInstallButton';

interface AuthGateProps {
  theme: ThemePreference;
  onChangeTheme: (next: ThemePreference) => void;
}

export const AuthGate: React.FC<AuthGateProps> = ({ theme, onChangeTheme }) => {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSignIn = async () => {
    setLoading(true);
    setError(null);
    try {
      await signInWithGoogle();
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (msg.includes('popup-closed-by-user')) {
        setError('Cerraste la ventana antes de completar el ingreso.');
      } else if (msg.includes('unauthorized-domain')) {
        setError(
          `El dominio "${window.location.hostname}" aún no está autorizado en Firebase. Agregalo en Firebase Console → Authentication → Settings → Authorized domains.`
        );
      } else {
        setError('No pudimos iniciar sesión con Google. Intentá nuevamente.');
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-[#0B0F17] text-slate-900 dark:text-slate-100 flex flex-col">
      <header className="w-full max-w-6xl mx-auto px-5 py-4 flex items-center justify-between gap-4">
        <span className="font-display text-lg font-bold tracking-tight whitespace-nowrap shrink-0">
          Presupuestos
        </span>
        <div className="flex items-center gap-2">
          <PWAInstallButton variant="compact" />
          <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-200/70 dark:bg-[#131924] border border-slate-200 dark:border-[#232C3B]">
            {(['auto', 'light', 'dark'] as ThemePreference[]).map((opt) => (
              <button
                key={opt}
                type="button"
                onClick={() => onChangeTheme(opt)}
                aria-label={
                  opt === 'auto'
                    ? 'Tema automático'
                    : opt === 'light'
                    ? 'Tema claro'
                    : 'Tema oscuro'
                }
                className={`min-h-[36px] px-2.5 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                  theme === opt
                    ? 'bg-white dark:bg-[#1E2736] text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                {opt === 'auto' && <span className="text-[11px]">Auto</span>}
                {opt === 'light' && <Sun className="w-3.5 h-3.5" />}
                {opt === 'dark' && <Moon className="w-3.5 h-3.5" />}
              </button>
            ))}
          </div>
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center px-4 py-8">
        <div className="w-full max-w-4xl grid lg:grid-cols-12 gap-8 items-center">
          <div className="lg:col-span-7 space-y-5">
            <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-balance leading-tight">
              Presupuestos, historial e inventario sincronizados al instante.
            </h1>
            <p className="text-base text-slate-600 dark:text-slate-300 leading-relaxed max-w-xl">
              Prepará cotizaciones desde tu teléfono en obra o mostrador y continuá en tu computadora sin perder ningún cambio.
            </p>
            <ul className="space-y-3 pt-1 text-sm text-slate-700 dark:text-slate-300">
              <li className="flex items-start gap-3">
                <Check className="w-4 h-4 text-blue-600 dark:text-blue-400 mt-0.5 shrink-0" />
                <span>Historial completo de presupuestos guardados y ventas confirmadas.</span>
              </li>
              <li className="flex items-start gap-3">
                <Check className="w-4 h-4 text-blue-600 dark:text-blue-400 mt-0.5 shrink-0" />
                <span>Sincronización en tiempo real entre celular y computadora con tu cuenta de Google.</span>
              </li>
              <li className="flex items-start gap-3">
                <Check className="w-4 h-4 text-blue-600 dark:text-blue-400 mt-0.5 shrink-0" />
                <span>Exportación directa a imagen PNG y PDF, más respaldo JSON compatible.</span>
              </li>
            </ul>
          </div>

          <div className="lg:col-span-5">
            <div className="rounded-2xl bg-white dark:bg-[#131924] border border-slate-200 dark:border-[#232C3B] p-6 space-y-5">
              <div className="flex items-center gap-3 text-slate-600 dark:text-slate-300">
                <div className="w-10 h-10 rounded-xl bg-blue-50 dark:bg-blue-500/10 text-blue-600 dark:text-blue-400 flex items-center justify-center">
                  <Smartphone className="w-5 h-5" />
                </div>
                <div className="w-10 h-10 rounded-xl bg-slate-100 dark:bg-[#1B2230] text-slate-700 dark:text-slate-300 flex items-center justify-center">
                  <Laptop className="w-5 h-5" />
                </div>
              </div>

              <div className="space-y-1.5">
                <h2 className="font-display text-xl font-semibold">Ingresar a tu espacio</h2>
                <p className="text-sm text-slate-500 dark:text-slate-400">
                  Usá la misma cuenta en todos tus dispositivos para mantener materiales e historial al día.
                </p>
              </div>

              {error && (
                <div className="rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/60 px-3.5 py-2.5 text-sm text-rose-700 dark:text-rose-300">
                  {error}
                </div>
              )}

              <button
                type="button"
                disabled={loading}
                onClick={handleSignIn}
                className="w-full min-h-[48px] inline-flex items-center justify-center gap-3 rounded-xl bg-blue-600 hover:bg-blue-700 active:scale-[0.99] disabled:opacity-60 text-white font-semibold text-sm px-5 py-3 transition-all cursor-pointer"
              >
                <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    fill="currentColor"
                    d="M21.35 11.1h-9.17v2.73h6.51c-.33 3.81-3.5 5.44-6.5 5.44C8.36 19.27 5 16.25 5 12c0-4.1 3.2-7.27 7.2-7.27 3.09 0 4.9 1.97 4.9 1.97L19 4.72S16.56 2 12.1 2C6.42 2 2.03 6.8 2.03 12c0 5.05 4.13 10 10.22 10 5.35 0 9.25-3.67 9.25-9.09 0-1.15-.15-1.81-.15-1.81Z"
                  />
                </svg>
                <span>{loading ? 'Conectando...' : 'Continuar con Google'}</span>
              </button>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
};
