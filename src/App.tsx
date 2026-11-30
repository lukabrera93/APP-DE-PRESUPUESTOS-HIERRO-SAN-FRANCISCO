import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, User } from 'firebase/auth';
import {
  Boxes,
  CheckCircle2,
  FilePlus2,
  HardDrive,
  History,
  Moon,
  Package,
  ReceiptText,
  Sun,
  WifiOff,
} from 'lucide-react';
import { AuthGate } from './components/AuthGate';
import { BackupSettingsView } from './components/BackupSettingsView';
import { BudgetEditorView } from './components/BudgetEditorView';
import { HistoryView } from './components/HistoryView';
import { InventoryView } from './components/InventoryView';
import { MaterialsView } from './components/MaterialsView';
import { PWAInstallButton } from './components/PWAInstallButton';
import { auth } from './firebase';
import { useOnlineStatus } from './hooks/useOnlineStatus';
import {
  createDraftBudget,
  ensureUserProfile,
  subscribeBudgetLines,
  subscribeBudgets,
  subscribeMaterials,
  subscribeUserProfile,
  updateUserProfile,
} from './services/firestoreService';
import { Budget, BudgetLine, Material, TabId, ThemePreference, UserProfile } from './types';
import { todayISO } from './utils/format';

const THEME_STORAGE_KEY = 'presup_theme_pref';

function getStoredTheme(): ThemePreference {
  try {
    const val = localStorage.getItem(THEME_STORAGE_KEY);
    if (val === 'light' || val === 'dark' || val === 'auto') return val;
  } catch {
    // Ignore storage read error
  }
  return 'auto';
}

const NAV_ITEMS: Array<{
  id: TabId;
  label: string;
  shortLabel: string;
  Icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'presupuesto', label: 'Presupuesto', shortLabel: 'Presup.', Icon: ReceiptText },
  { id: 'historial', label: 'Historial', shortLabel: 'Historial', Icon: History },
  { id: 'materiales', label: 'Materiales', shortLabel: 'Materiales', Icon: Package },
  { id: 'inventario', label: 'Inventario', shortLabel: 'Stock', Icon: Boxes },
  { id: 'respaldo', label: 'Respaldo y ajustes', shortLabel: 'Respaldo', Icon: HardDrive },
];

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [theme, setTheme] = useState<ThemePreference>(getStoredTheme);
  const [activeTab, setActiveTab] = useState<TabId>('presupuesto');

  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [materials, setMaterials] = useState<Material[]>([]);
  const [budgets, setBudgets] = useState<Budget[]>([]);
  const [budgetsLoaded, setBudgetsLoaded] = useState(false);
  const [activeBudgetId, setActiveBudgetId] = useState<string | null>(null);
  const [activeLines, setActiveLines] = useState<BudgetLine[]>([]);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const { isOnline, justReconnected } = useOnlineStatus();

  const toastTimerRef = useRef<number | null>(null);
  const autoCreatingDraftRef = useRef(false);

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToastMsg(null), 3200);
  }, []);

  // Apply automatic or manual dark mode to <html>
  useEffect(() => {
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const apply = () => {
      const shouldBeDark = theme === 'dark' || (theme === 'auto' && media.matches);
      document.documentElement.classList.toggle('dark', shouldBeDark);
    };
    apply();
    try {
      localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // Ignore storage error
    }
    media.addEventListener('change', apply);
    return () => media.removeEventListener('change', apply);
  }, [theme]);

  const handleChangeTheme = useCallback(
    (next: ThemePreference) => {
      setTheme(next);
      if (user) {
        void updateUserProfile(user.uid, { themePreference: next });
      }
    },
    [user]
  );

  // Firebase Auth listener
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (u) => {
      setUser(u);
      setAuthReady(true);
      if (!u) {
        setProfile(null);
        setMaterials([]);
        setBudgets([]);
        setBudgetsLoaded(false);
        setActiveBudgetId(null);
        setActiveLines([]);
        autoCreatingDraftRef.current = false;
      }
    });
    return () => unsub();
  }, []);

  // Firestore real-time subscriptions once authenticated
  useEffect(() => {
    if (!user) return;
    let cancelled = false;

    void ensureUserProfile(user.uid, user.displayName || '', theme);

    const unsubProfile = subscribeUserProfile(user.uid, (p) => {
      if (cancelled) return;
      setProfile(p);
      if (p?.themePreference) {
        setTheme(p.themePreference);
      }
    });

    const unsubMaterials = subscribeMaterials(user.uid, (list) => {
      if (!cancelled) setMaterials(list);
    });

    const unsubBudgets = subscribeBudgets(user.uid, (list) => {
      if (cancelled) return;
      setBudgets(list);
      setBudgetsLoaded(true);
    });

    return () => {
      cancelled = true;
      unsubProfile();
      unsubMaterials();
      unsubBudgets();
    };
  }, [user?.uid]);

  // Select or create an initial active draft budget when budgets load
  useEffect(() => {
    if (!user || !budgetsLoaded) return;

    if (activeBudgetId && budgets.some((b) => b.id === activeBudgetId)) {
      return;
    }

    const latestDraft = budgets.find((b) => b.status === 'draft');
    if (latestDraft) {
      setActiveBudgetId(latestDraft.id);
      return;
    }

    if (!autoCreatingDraftRef.current) {
      autoCreatingDraftRef.current = true;
      void createDraftBudget(user.uid, {
        client: '',
        maker: profile?.defaultMaker || user.displayName || '',
        date: todayISO(),
      })
        .then((newId) => {
          setActiveBudgetId(newId);
        })
        .finally(() => {
          autoCreatingDraftRef.current = false;
        });
    }
  }, [user, budgetsLoaded, budgets, activeBudgetId, profile?.defaultMaker]);

  // Subscribe to lines of the active budget in real time
  useEffect(() => {
    if (!user || !activeBudgetId) {
      setActiveLines([]);
      return;
    }
    const unsub = subscribeBudgetLines(user.uid, activeBudgetId, (lines) => {
      setActiveLines(lines);
    });
    return () => unsub();
  }, [user?.uid, activeBudgetId]);

  const activeBudget = useMemo(
    () => budgets.find((b) => b.id === activeBudgetId) ?? null,
    [budgets, activeBudgetId]
  );

  const handleCreateNewBudget = useCallback(async () => {
    if (!user) return;
    try {
      const newId = await createDraftBudget(user.uid, {
        client: '',
        maker: profile?.defaultMaker || user.displayName || '',
        date: todayISO(),
      });
      setActiveBudgetId(newId);
      setActiveTab('presupuesto');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch {
      showToast('No se pudo crear un nuevo presupuesto');
    }
  }, [user, profile?.defaultMaker, showToast]);

  const handleEditDraft = useCallback((budgetId: string) => {
    setActiveBudgetId(budgetId);
    setActiveTab('presupuesto');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  if (!authReady) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-[#0B0F17] text-slate-600 dark:text-slate-300">
        <span className="text-sm font-medium">Cargando espacio de trabajo...</span>
      </div>
    );
  }

  if (!user) {
    return <AuthGate theme={theme} onChangeTheme={handleChangeTheme} />;
  }

  const activeNavItem = NAV_ITEMS.find((n) => n.id === activeTab) ?? NAV_ITEMS[0];
  const cycleTheme = () => {
    const order: ThemePreference[] = ['auto', 'light', 'dark'];
    const idx = order.indexOf(theme);
    handleChangeTheme(order[(idx + 1) % order.length]);
  };

  return (
    <div className="min-h-screen overflow-x-hidden bg-slate-50 dark:bg-[#0B0F17] text-slate-900 dark:text-slate-100 flex flex-col lg:flex-row">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:shrink-0 lg:sticky lg:top-0 lg:h-screen bg-white dark:bg-[#131924] border-r border-slate-200 dark:border-[#232C3B] p-4 justify-between">
        <div className="space-y-6">
          <div className="px-2 pt-1">
            <span className="font-display text-xl font-bold tracking-tight">Presupuestos</span>
          </div>

          <button
            type="button"
            onClick={() => void handleCreateNewBudget()}
            className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold px-4 py-2.5 transition-colors cursor-pointer whitespace-nowrap"
          >
            <FilePlus2 className="w-4 h-4" />
            <span>Nuevo presupuesto</span>
          </button>

          <nav className="space-y-1" aria-label="Navegación principal">
            {NAV_ITEMS.map(({ id, label, Icon }) => {
              const active = activeTab === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => {
                    setActiveTab(id);
                    window.scrollTo({ top: 0 });
                  }}
                  className={`w-full min-h-[44px] px-3 py-2.5 rounded-xl flex items-center gap-3 text-sm font-medium transition-colors cursor-pointer whitespace-nowrap ${
                    active
                      ? 'bg-blue-50 dark:bg-blue-500/15 text-blue-700 dark:text-blue-300 font-semibold'
                      : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-[#1B2230] hover:text-slate-900 dark:hover:text-slate-100'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span className="truncate">{label}</span>
                  {id === 'historial' && budgets.length > 0 && (
                    <span className="ml-auto text-xs font-mono-num text-slate-400 dark:text-slate-500">
                      {budgets.length}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        <div className="pt-4 border-t border-slate-200 dark:border-[#232C3B] space-y-3">
          <PWAInstallButton
            variant="sidebar"
            onInstalled={() => showToast('Aplicación instalada')}
          />
          <div className="flex items-center justify-between px-2">
            <span className="text-xs text-slate-500 dark:text-slate-400">Tema</span>
            <button
              type="button"
              onClick={cycleTheme}
              className="min-h-[34px] px-2.5 py-1 rounded-lg border border-slate-200 dark:border-[#2A3446] bg-slate-50 dark:bg-[#0E131C] text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
            >
              {theme === 'dark' ? (
                <Moon className="w-3.5 h-3.5" />
              ) : theme === 'light' ? (
                <Sun className="w-3.5 h-3.5" />
              ) : (
                <Moon className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
              )}
              <span>
                {theme === 'auto' ? 'Auto' : theme === 'light' ? 'Claro' : 'Oscuro'}
              </span>
            </button>
          </div>
          <div className="px-2">
            <p className="text-xs font-medium text-slate-800 dark:text-slate-200 truncate">
              {user.displayName || 'Cuenta conectada'}
            </p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
              {user.email}
            </p>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Mobile Compact Top Bar (52px) */}
        <header className="lg:hidden sticky top-0 z-30 h-13 pt-safe bg-white/90 dark:bg-[#131924]/90 backdrop-blur-md border-b border-slate-200 dark:border-[#232C3B] px-3 flex items-center justify-between gap-2">
          <span className="font-display text-base font-bold tracking-tight whitespace-nowrap shrink-0">
            Presupuestos
          </span>
          <span className="text-xs font-medium text-slate-500 dark:text-slate-400 truncate">
            {activeNavItem.label}
          </span>
          <div className="flex items-center gap-1 shrink-0">
            <PWAInstallButton
              variant="compact"
              onInstalled={() => showToast('Aplicación instalada')}
            />
            <button
              type="button"
              onClick={cycleTheme}
              aria-label={`Cambiar tema (actual: ${theme})`}
              className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#1B2230] cursor-pointer"
            >
              {theme === 'light' ? (
                <Sun className="w-4 h-4" />
              ) : (
                <Moon className="w-4 h-4" />
              )}
            </button>
          </div>
        </header>

        {/* Desktop Top Bar */}
        <header className="hidden lg:flex items-center justify-between gap-8 px-8 h-16 bg-white/80 dark:bg-[#131924]/80 backdrop-blur-md border-b border-slate-200 dark:border-[#232C3B] sticky top-0 z-30">
          <h1 className="font-display text-lg font-semibold whitespace-nowrap">
            {activeNavItem.label}
          </h1>
          <button
            type="button"
            onClick={() => void handleCreateNewBudget()}
            className="min-h-[40px] inline-flex items-center gap-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold px-4 py-2 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <FilePlus2 className="w-4 h-4" />
            <span>Nuevo presupuesto</span>
          </button>
        </header>

        {/* Offline / Reconnected Sync Banner */}
        {!isOnline && (
          <div
            role="status"
            className="bg-amber-50 dark:bg-amber-950/40 border-b border-amber-200 dark:border-amber-800/60 px-4 py-2 text-xs font-medium text-amber-900 dark:text-amber-200 flex items-center justify-center gap-2 text-center"
          >
            <WifiOff className="w-3.5 h-3.5 shrink-0" />
            <span>
              Sin conexión · Podés seguir cargando datos; se sincronizarán automáticamente al volver internet.
            </span>
          </div>
        )}
        {isOnline && justReconnected && (
          <div
            role="status"
            className="bg-emerald-50 dark:bg-emerald-950/40 border-b border-emerald-200 dark:border-emerald-800/60 px-4 py-2 text-xs font-medium text-emerald-900 dark:text-emerald-200 flex items-center justify-center gap-2 text-center"
          >
            <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
            <span>Conexión restablecida · Cambios sincronizados en tiempo real.</span>
          </div>
        )}

        {/* View Container */}
        <main className="flex-1 w-full max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 py-3.5 sm:py-5 pb-24 lg:pb-10">
          {activeTab === 'presupuesto' && (
            <BudgetEditorView
              uid={user.uid}
              materials={materials}
              activeBudget={activeBudget}
              lines={activeLines}
              loading={!budgetsLoaded}
              onCreateNewBudget={handleCreateNewBudget}
              onSelectBudgetId={(id) => setActiveBudgetId(id)}
              onToast={showToast}
            />
          )}

          {activeTab === 'historial' && (
            <HistoryView
              uid={user.uid}
              budgets={budgets}
              activeBudgetId={activeBudgetId}
              onEditDraft={handleEditDraft}
              onCreateNewBudget={handleCreateNewBudget}
              onToast={showToast}
            />
          )}

          {activeTab === 'materiales' && (
            <MaterialsView
              uid={user.uid}
              materials={materials}
              onToast={showToast}
            />
          )}

          {activeTab === 'inventario' && (
            <InventoryView materials={materials} onToast={showToast} />
          )}

          {activeTab === 'respaldo' && (
            <BackupSettingsView
              user={user}
              profile={profile}
              theme={theme}
              onChangeTheme={handleChangeTheme}
              materials={materials}
              budgets={budgets}
              activeBudget={activeBudget}
              activeLines={activeLines}
              onImportedBudget={(id) => {
                if (id) setActiveBudgetId(id);
              }}
              onToast={showToast}
            />
          )}
        </main>
      </div>

      {/* Mobile Fixed Bottom Navigation Bar (64px) */}
      <nav
        className="lg:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 dark:bg-[#131924]/95 backdrop-blur-md border-t border-slate-200 dark:border-[#232C3B] pb-safe"
        aria-label="Menú inferior"
      >
        <div className="grid grid-cols-5 h-16">
          {NAV_ITEMS.map(({ id, shortLabel, Icon }) => {
            const active = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => {
                  setActiveTab(id);
                  window.scrollTo({ top: 0 });
                }}
                className={`min-h-[44px] flex flex-col items-center justify-center gap-1 px-1 transition-colors cursor-pointer ${
                  active
                    ? 'text-blue-600 dark:text-blue-400'
                    : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                }`}
              >
                <Icon className="w-5 h-5 shrink-0" />
                <span className="text-[11px] font-medium leading-none truncate max-w-full">
                  {shortLabel}
                </span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Toast Notification */}
      {toastMsg && (
        <div
          role="status"
          aria-live="polite"
          className="fixed left-4 right-4 sm:left-auto sm:right-6 bottom-20 lg:bottom-6 z-50 sm:max-w-sm rounded-xl bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 px-4 py-3 text-sm font-medium shadow-lg text-center sm:text-left"
        >
          {toastMsg}
        </div>
      )}
    </div>
  );
}
