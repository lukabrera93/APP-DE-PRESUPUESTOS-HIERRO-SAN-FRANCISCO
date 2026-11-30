import React, { useRef, useState } from 'react';
import {
  AlertTriangle,
  Download,
  LogOut,
  Monitor,
  Moon,
  Sun,
  Upload,
} from 'lucide-react';
import { User } from 'firebase/auth';
import { signOutUser } from '../firebase';
import {
  buildFullBackupPayload,
  importBackupToFirestore,
  updateUserProfile,
} from '../services/firestoreService';
import {
  AppBackupPayload,
  Budget,
  BudgetLine,
  Material,
  SCHEMA_LIMITS,
  ThemePreference,
  UserProfile,
} from '../types';
import { downloadJsonFile, todayISO } from '../utils/format';
import { PWAInstallButton } from './PWAInstallButton';

interface BackupSettingsViewProps {
  user: User;
  profile: UserProfile | null;
  theme: ThemePreference;
  onChangeTheme: (next: ThemePreference) => void;
  materials: Material[];
  budgets: Budget[];
  activeBudget: Budget | null;
  activeLines: BudgetLine[];
  onImportedBudget: (budgetId: string | null) => void;
  onToast: (msg: string) => void;
}

export const BackupSettingsView: React.FC<BackupSettingsViewProps> = ({
  user,
  profile,
  theme,
  onChangeTheme,
  materials,
  budgets,
  activeBudget,
  activeLines,
  onImportedBudget,
  onToast,
}) => {
  const [defaultMaker, setDefaultMaker] = useState(profile?.defaultMaker ?? '');
  const [exportBusy, setExportBusy] = useState(false);
  const [importBusy, setImportBusy] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const lastBackupAt = profile?.lastBackupAt;
  const daysSinceBackup = lastBackupAt
    ? Math.floor((Date.now() - lastBackupAt) / 86_400_000)
    : null;
  const backupOutdated = daysSinceBackup === null || daysSinceBackup > 7;

  const handleExportBackup = async () => {
    setExportBusy(true);
    try {
      const payload = await buildFullBackupPayload(
        user.uid,
        materials,
        budgets,
        activeBudget,
        activeLines
      );
      downloadJsonFile(payload, `respaldo_presupuestos_${todayISO()}.json`);
      await updateUserProfile(user.uid, { lastBackupAt: Date.now() });
      onToast('Copia de respaldo guardada');
    } catch {
      onToast('No se pudo generar el archivo de respaldo');
    } finally {
      setExportBusy(false);
    }
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setImportBusy(true);
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as AppBackupPayload;
      if (!parsed || !Array.isArray(parsed.mats)) {
        throw new Error('Formato inválido');
      }
      const res = await importBackupToFirestore(user.uid, parsed);
      if (res.activeBudgetId) {
        onImportedBudget(res.activeBudgetId);
      }
      onToast(
        `Restaurado: ${res.materialsCount} materiales y ${res.budgetsCount} presupuestos`
      );
    } catch {
      onToast('El archivo seleccionado no es un respaldo válido');
    } finally {
      setImportBusy(false);
    }
  };

  const handleSaveDefaultMaker = async () => {
    try {
      await updateUserProfile(user.uid, { defaultMaker });
      onToast('Nombre predeterminado guardado');
    } catch {
      onToast('No se pudo guardar la preferencia');
    }
  };

  return (
    <div className="grid lg:grid-cols-12 gap-6 items-start">
      {/* Left: Appearance & Account */}
      <div className="lg:col-span-6 space-y-5">
        <section className="rounded-2xl bg-white dark:bg-[#131924] border border-slate-200 dark:border-[#232C3B] p-4 sm:p-5 space-y-4">
          <div className="space-y-1">
            <h2 className="font-display text-base font-semibold">Apariencia y modo oscuro</h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Por defecto sigue la configuración automática del sistema para reducir la fatiga visual.
            </p>
          </div>

          <div className="grid grid-cols-3 gap-2">
            {(
              [
                { id: 'auto', label: 'Automático', Icon: Monitor },
                { id: 'light', label: 'Claro', Icon: Sun },
                { id: 'dark', label: 'Oscuro', Icon: Moon },
              ] as const
            ).map(({ id, label, Icon }) => (
              <button
                key={id}
                type="button"
                onClick={() => onChangeTheme(id)}
                className={`min-h-[46px] px-3 py-2.5 rounded-xl border text-xs font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer ${
                  theme === id
                    ? 'border-blue-600 bg-blue-50 dark:bg-blue-500/15 text-blue-700 dark:text-blue-300'
                    : 'border-slate-200 dark:border-[#2A3446] bg-slate-50 dark:bg-[#0E131C] text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#1B2230]'
                }`}
              >
                <Icon className="w-4 h-4" />
                <span>{label}</span>
              </button>
            ))}
          </div>

          <div className="pt-2 border-t border-slate-100 dark:border-[#232C3B] space-y-2">
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400">
              Nombre predeterminado en "Elaborado por"
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                maxLength={SCHEMA_LIMITS.DISPLAY_NAME_MAX}
                value={defaultMaker}
                placeholder={user.displayName || 'Tu nombre'}
                onChange={(e) => setDefaultMaker(e.target.value)}
                className="flex-1 min-h-[42px] px-3 py-2 rounded-xl border border-slate-200 dark:border-[#2A3446] bg-slate-50 dark:bg-[#0E131C] text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/40"
              />
              <button
                type="button"
                onClick={() => void handleSaveDefaultMaker()}
                className="min-h-[42px] px-4 py-2 rounded-xl bg-slate-200 dark:bg-[#1B2230] hover:bg-slate-300 dark:hover:bg-[#242D3F] text-slate-900 dark:text-slate-100 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
              >
                Guardar
              </button>
            </div>
          </div>
        </section>

        <section className="rounded-2xl bg-white dark:bg-[#131924] border border-slate-200 dark:border-[#232C3B] p-4 sm:p-5 space-y-4">
          <h2 className="font-display text-base font-semibold">Sincronización y cuenta</h2>
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                {user.displayName || 'Usuario'}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                {user.email}
              </p>
            </div>
            <button
              type="button"
              onClick={() => void signOutUser()}
              className="min-h-[42px] inline-flex items-center gap-2 rounded-xl border border-slate-200 dark:border-[#2A3446] bg-slate-50 dark:bg-[#0E131C] hover:bg-slate-100 dark:hover:bg-[#1B2230] text-slate-700 dark:text-slate-200 text-xs font-semibold px-3.5 py-2 transition-colors cursor-pointer whitespace-nowrap"
            >
              <LogOut className="w-4 h-4" />
              <span>Cerrar sesión</span>
            </button>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Iniciando sesión con esta misma cuenta de Google en tu teléfono y computadora, los materiales, el inventario y el historial se mantienen sincronizados en tiempo real.
          </p>
        </section>

        <section className="rounded-2xl bg-white dark:bg-[#131924] border border-slate-200 dark:border-[#232C3B] p-4 sm:p-5 space-y-3.5">
          <div className="space-y-1">
            <h2 className="font-display text-base font-semibold">Instalar aplicación y modo sin conexión</h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Instalá Presupuestos en tu PC o celular para abrirla como aplicación y seguir trabajando sin internet. Al recuperar la señal, tus cambios se sincronizan automáticamente.
            </p>
          </div>
          <PWAInstallButton
            variant="card"
            onInstalled={() => onToast('Aplicación instalada correctamente')}
          />
        </section>
      </div>

      {/* Right: JSON Backup & Restore */}
      <div className="lg:col-span-6 space-y-5">
        <section className="rounded-2xl bg-white dark:bg-[#131924] border border-slate-200 dark:border-[#232C3B] p-4 sm:p-5 space-y-4">
          <h2 className="font-display text-base font-semibold">Copia de respaldo</h2>

          <div
            className={`rounded-xl p-3 text-xs flex items-start gap-2.5 ${
              backupOutdated
                ? 'bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/50 text-amber-800 dark:text-amber-300'
                : 'bg-slate-50 dark:bg-[#0E131C] border border-slate-200 dark:border-[#232C3B] text-slate-600 dark:text-slate-300'
            }`}
          >
            {backupOutdated && <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />}
            <span>
              {lastBackupAt
                ? `Último respaldo: ${new Date(lastBackupAt).toLocaleDateString('es-PY')}${
                    backupOutdated ? ' (hace más de 7 días, conviene respaldar)' : ''
                  }`
                : 'Aún no hiciste ningún respaldo local.'}
            </span>
          </div>

          <button
            type="button"
            disabled={exportBusy}
            onClick={() => void handleExportBackup()}
            className="w-full min-h-[46px] inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 hover:bg-blue-700 active:scale-[0.99] disabled:opacity-60 text-white text-sm font-semibold px-4 py-2.5 transition-all cursor-pointer"
          >
            <Download className="w-4 h-4" />
            <span>{exportBusy ? 'Preparando archivo...' : 'Guardar copia de respaldo'}</span>
          </button>

          <p className="text-xs text-slate-500 dark:text-slate-400">
            Genera un archivo JSON con todos tus materiales, precios, existencias y tu historial completo de presupuestos.
          </p>
        </section>

        <section className="rounded-2xl bg-white dark:bg-[#131924] border border-slate-200 dark:border-[#232C3B] p-4 sm:p-5 space-y-4">
          <h2 className="font-display text-base font-semibold">Importar respaldo</h2>

          <input
            ref={fileInputRef}
            type="file"
            accept=".json,application/json"
            onChange={(e) => void handleImportFile(e)}
            className="hidden"
          />

          <button
            type="button"
            disabled={importBusy}
            onClick={() => fileInputRef.current?.click()}
            className="w-full min-h-[46px] inline-flex items-center justify-center gap-2 rounded-xl bg-slate-200 dark:bg-[#1B2230] hover:bg-slate-300 dark:hover:bg-[#232C3D] disabled:opacity-60 text-slate-900 dark:text-slate-100 text-sm font-semibold px-4 py-2.5 transition-colors cursor-pointer"
          >
            <Upload className="w-4 h-4" />
            <span>{importBusy ? 'Importando datos...' : 'Elegir archivo de respaldo'}</span>
          </button>

          <p className="text-xs text-slate-500 dark:text-slate-400">
            Compatible con copias anteriores de Presupuestos (.json). Agrega los materiales y presupuestos importados directamente a tu cuenta sincronizada.
          </p>
        </section>
      </div>
    </div>
  );
};
