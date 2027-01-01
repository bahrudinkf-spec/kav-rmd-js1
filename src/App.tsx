import { useMemo, useState } from 'react';
import { AnimatePresence, MotionConfig, motion } from 'motion/react';
import {
  Cloud,
  History,
  Home,
  Lock,
  LogIn,
  Receipt,
  Settings,
  Table2,
} from 'lucide-react';
import { PAGE_TRANSITION, SPRING_SNAPPY } from './components/MotionPrimitives';
import { ErrorBoundary } from './components/ErrorBoundary';
import { PinLockScreen } from './components/PinLockScreen';
import { DashboardView } from './components/DashboardView';
import { ReceiptStudioView } from './components/ReceiptStudioView';
import { KavlingSheetView } from './components/KavlingSheetView';
import { ReceiptHistoryView } from './components/ReceiptHistoryView';
import { ReceiptPaper } from './components/ReceiptPaper';
import {
  KavlingEditorModal,
  PaymentEditorModal,
  ReceiptDetailModal,
  SettingsModal,
  WhatsAppModal,
} from './components/Modals';
import { ORG_LOGO_COMPACT_URL, ORG_LOGO_URL } from './data/seedData';
import { useKavlingStore } from './hooks/useKavlingStore';
import { signInWithGoogle, signOutUser } from './lib/firebase';
import {
  loadStoredPinConfig,
  saveStoredPinConfig,
  type StoredPinConfig,
} from './utils/pinAuth';
import type { AppTab, KavlingOwner, PaymentReceipt } from './types/kavling';
import { computeAllKavlingSummaries } from './utils/kavlingMath';
import { downloadReceiptPdf } from './utils/pdfReceipt';

const NAV_ITEMS: {
  id: AppTab;
  label: string;
  shortLabel: string;
  heroTitle: string;
  icon: typeof Home;
}[] = [
  {
    id: 'dashboard',
    label: 'Ringkasan',
    shortLabel: 'Dashboard',
    heroTitle: 'Kelola cicilan kavling tanah RMD',
    icon: Home,
  },
  {
    id: 'kwitansi',
    label: 'Buat Kwitansi',
    shortLabel: 'Kwitansi',
    heroTitle: 'Buat & konfirmasi kwitansi otomatis',
    icon: Receipt,
  },
  {
    id: 'kavling',
    label: 'Data Kavling',
    shortLabel: 'Kavling',
    heroTitle: 'Sheet data kavling & detil cicilan',
    icon: Table2,
  },
  {
    id: 'riwayat',
    label: 'Riwayat Nota',
    shortLabel: 'Riwayat',
    heroTitle: 'Riwayat kwitansi & kirim WhatsApp',
    icon: History,
  },
];

const REDUCE_MOTION_STORAGE_KEY = 'kavling_rmd_reduce_motion';

function KavlingWorkspaceApp() {
  const store = useKavlingStore();
  const [activeTab, setActiveTab] = useState<AppTab>('dashboard');
  const [preselectedKavlingId, setPreselectedKavlingId] = useState<string | null>(null);
  const [reduceMotion, setReduceMotion] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem(REDUCE_MOTION_STORAGE_KEY) === 'true';
    } catch {
      return false;
    }
  });

  const [pinConfig, setPinConfig] = useState<StoredPinConfig>(() => loadStoredPinConfig());
  const [isUnlocked, setIsUnlocked] = useState<boolean>(false);

  const handleToggleReduceMotion = (next: boolean) => {
    setReduceMotion(next);
    try {
      window.localStorage.setItem(REDUCE_MOTION_STORAGE_KEY, String(next));
    } catch {
      // Ignore storage errors in restricted environments
    }
  };

  const handleChangePin = (nextConfig: StoredPinConfig) => {
    saveStoredPinConfig(nextConfig);
    setPinConfig(nextConfig);
  };

  const handleLockApp = () => {
    setSettingsOpen(false);
    setEditingKavling({ open: false, data: null });
    setEditingPayment(null);
    setWhatsappReceipt(null);
    setPreviewReceipt(null);
    setIsUnlocked(false);
  };

  // Active Modals
  const [editingKavling, setEditingKavling] = useState<{ open: boolean; data: KavlingOwner | null }>({
    open: false,
    data: null,
  });
  const [editingPayment, setEditingPayment] = useState<{
    payment: PaymentReceipt;
    kavling?: KavlingOwner;
  } | null>(null);
  const [whatsappReceipt, setWhatsappReceipt] = useState<PaymentReceipt | null>(null);
  const [previewReceipt, setPreviewReceipt] = useState<PaymentReceipt | null>(null);
  const [printTarget, setPrintTarget] = useState<PaymentReceipt | null>(null);
  const [settingsOpen, setSettingsOpen] = useState<boolean>(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const summaries = useMemo(
    () => computeAllKavlingSummaries(store.kavlings, store.payments),
    [store.kavlings, store.payments],
  );

  const summaryByKavlingId = useMemo(() => {
    return new Map(summaries.map((s) => [s.kavling.id, s]));
  }, [summaries]);

  const nextSuggestedKavlingNumber = useMemo(() => {
    const maxNum = store.kavlings.reduce((max, k) => Math.max(max, k.kavlingNumber), 0);
    return maxNum + 1;
  }, [store.kavlings]);

  const handleOpenCreateReceipt = (kavlingId?: string) => {
    if (kavlingId) {
      setPreselectedKavlingId(kavlingId);
    }
    setActiveTab('kwitansi');
  };

  const handlePrintReceipt = (receipt: PaymentReceipt) => {
    setPrintTarget(receipt);
    setTimeout(() => {
      window.print();
    }, 60);
  };

  const handleDownloadPdf = (receipt: PaymentReceipt) => {
    void downloadReceiptPdf(receipt, store.orgSettings);
  };

  const handleGoogleSignIn = async () => {
    setAuthError(null);
    try {
      await signInWithGoogle();
    } catch {
      setAuthError('Login Google dibatalkan atau gagal. Mode lokal tetap aktif.');
    }
  };

  const activeNavMeta = NAV_ITEMS.find((n) => n.id === activeTab) || NAV_ITEMS[0];

  return (
    <MotionConfig reducedMotion={reduceMotion ? 'always' : 'user'}>
      <AnimatePresence mode="wait" initial={false}>
        {!isUnlocked ? (
          <PinLockScreen
            key="pin-lock-screen"
            pinConfig={pinConfig}
            onUnlock={() => setIsUnlocked(true)}
          />
        ) : (
          <motion.div
            key="kavling-workspace"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.99 }}
            transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
            className="no-print min-h-screen bg-[#FFFFFF] text-[#141416] flex flex-col"
          >
            {/* Mobile Top Bar (< lg) */}
            <header className="lg:hidden sticky top-0 z-30 h-14 bg-white/95 backdrop-blur-xs border-b border-[#F0E9E2] px-4 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-9 h-9 rounded-full bg-white overflow-hidden shrink-0 flex items-center justify-center">
                  <img
                    src={ORG_LOGO_COMPACT_URL}
                    alt="Logo Yayasan Raudhotul Jannatul Makwa"
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-contain"
                  />
                </div>
                <span className="text-sm font-bold tracking-tight text-[#141416] whitespace-nowrap">
                  Kavling-RMD
                </span>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <motion.button
                  type="button"
                  whileTap={{ scale: 0.92 }}
                  transition={SPRING_SNAPPY}
                  onClick={handleLockApp}
                  aria-label="Kunci Aplikasi"
                  className="w-9 h-9 rounded-full bg-[#F5EFEA] flex items-center justify-center text-[#141416]"
                >
                  <Lock className="w-4 h-4" />
                </motion.button>
                <motion.button
                  type="button"
                  whileTap={{ scale: 0.92 }}
                  transition={SPRING_SNAPPY}
                  onClick={() => setSettingsOpen(true)}
                  aria-label="Pengaturan Yayasan"
                  className="w-9 h-9 rounded-full bg-[#F5EFEA] flex items-center justify-center text-[#141416]"
                >
                  <Settings className="w-4 h-4" />
                </motion.button>
                <motion.button
                  type="button"
                  layout
                  whileTap={{ scale: 0.95 }}
                  transition={SPRING_SNAPPY}
                  onClick={() =>
                    activeTab === 'kwitansi'
                      ? setEditingKavling({ open: true, data: null })
                      : handleOpenCreateReceipt()
                  }
                  className="h-9 px-3.5 text-xs font-semibold text-white bg-[#141416] hover:bg-black rounded-full whitespace-nowrap shrink-0"
                >
                  {activeTab === 'kwitansi' ? '+ Kavling' : '+ Kwitansi'}
                </motion.button>
              </div>
            </header>

        {/* Main Full-Width Clean Workspace Frame (No Side Panels on Desktop) */}
        <div className="flex-1 w-full max-w-[1320px] mx-auto px-4 sm:px-6 lg:px-8 py-4 lg:py-6 pb-24 lg:pb-10 min-w-0">
          <main className="w-full min-w-0 flex flex-col">
            {/* Editorial Display Heading with Smooth Exit/Enter Swap */}
            <div className="pt-1 pb-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="min-w-0 flex-1 flex items-center min-h-[56px] sm:min-h-[62px]">
                <AnimatePresence mode="wait" initial={false}>
                  <motion.h1
                    key={activeTab}
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -6 }}
                    transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
                    className="text-[26px] sm:text-[32px] lg:text-[38px] font-normal tracking-[-0.03em] leading-[1.15] text-[#141416] text-balance lg:whitespace-nowrap"
                  >
                    {activeNavMeta.heroTitle}
                  </motion.h1>
                </AnimatePresence>
              </div>

              <div className="hidden sm:flex items-center gap-3 shrink-0">
                <div className="w-[152px] h-[62px] overflow-hidden shrink-0">
                  <img
                    src={ORG_LOGO_URL}
                    alt="Yayasan Raudhotul Jannatul Makwa"
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover object-center"
                  />
                </div>
              </div>
            </div>

            {/* Reference-Style Capsule Navigation Pill Strip (Shared Element Gliding Active Pill) */}
            <div className="flex items-center justify-between gap-3 mb-5">
              <div
                role="tablist"
                aria-label="Menu Utama"
                className="flex items-center gap-2.5 overflow-x-auto pb-1 ledger-scroll"
              >
                {NAV_ITEMS.map((item) => {
                  const Icon = item.icon;
                  const isActive = activeTab === item.id;
                  return (
                    <motion.button
                      key={item.id}
                      type="button"
                      role="tab"
                      aria-selected={isActive}
                      whileTap={{ scale: 0.97 }}
                      transition={SPRING_SNAPPY}
                      onClick={() => setActiveTab(item.id)}
                      className={`relative h-12 pl-1.5 pr-4 rounded-full inline-flex items-center gap-2.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 overflow-hidden ${
                        isActive
                          ? 'text-white'
                          : 'bg-[#F5EFEA] hover:bg-[#ECE3DB] text-[#141416]'
                      }`}
                    >
                      {isActive && (
                        <motion.span
                          layoutId="top-nav-active-pill"
                          transition={SPRING_SNAPPY}
                          className="absolute inset-0 rounded-full bg-[#141416]"
                        />
                      )}
                      <span className="relative z-10 w-9 h-9 rounded-full bg-white text-[#141416] flex items-center justify-center shrink-0">
                        <Icon className="w-4 h-4" />
                      </span>
                      <span className="relative z-10">{item.label}</span>
                    </motion.button>
                  );
                })}
              </div>

              <div className="hidden md:flex items-center gap-2 shrink-0">
                <motion.button
                  type="button"
                  whileHover={{ scale: 1.04 }}
                  whileTap={{ scale: 0.92 }}
                  transition={SPRING_SNAPPY}
                  onClick={handleLockApp}
                  aria-label="Kunci Aplikasi"
                  title="Kunci Aplikasi dengan PIN"
                  className="w-10 h-10 rounded-full bg-[#F5EFEA] hover:bg-[#ECE3DB] text-[#141416] flex items-center justify-center transition-colors shrink-0"
                >
                  <Lock className="w-4 h-4" />
                </motion.button>

                <motion.button
                  type="button"
                  whileHover={{ rotate: 24 }}
                  whileTap={{ scale: 0.92 }}
                  transition={SPRING_SNAPPY}
                  onClick={() => setSettingsOpen(true)}
                  aria-label="Pengaturan Yayasan & WA"
                  title="Pengaturan Yayasan, PIN & Template WA"
                  className="w-10 h-10 rounded-full bg-[#F5EFEA] hover:bg-[#ECE3DB] text-[#141416] flex items-center justify-center transition-colors shrink-0"
                >
                  <Settings className="w-4 h-4" />
                </motion.button>

                <motion.button
                  type="button"
                  layout
                  whileTap={{ scale: 0.95 }}
                  transition={SPRING_SNAPPY}
                  onClick={() => (store.isCloudMode ? void signOutUser() : void handleGoogleSignIn())}
                  title={
                    store.isCloudMode
                      ? `Cloud aktif (${store.user?.email || ''}) — Klik untuk keluar`
                      : 'Masuk Google untuk sinkronisasi Firebase Cloud'
                  }
                  className={`inline-flex items-center gap-2 h-10 px-4 rounded-full text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                    store.isCloudMode
                      ? 'bg-[#C9F2DE] text-[#141416] hover:bg-[#B4EBD0]'
                      : 'bg-[#F5EFEA] text-[#141416] hover:bg-[#ECE3DB]'
                  }`}
                >
                  {store.isCloudMode ? (
                    <Cloud className="w-3.5 h-3.5" />
                  ) : (
                    <LogIn className="w-3.5 h-3.5" />
                  )}
                  <span>{store.isCloudMode ? 'Cloud Aktif' : 'Sync Cloud'}</span>
                </motion.button>
              </div>
            </div>

            {authError && (
              <div
                role="alert"
                className="mb-4 p-3 text-xs font-medium text-red-800 bg-red-50 rounded-[16px]"
              >
                {authError}
              </div>
            )}

            {/* Cloud Seed Notice or Error */}
            {store.isCloudMode && store.cloudNeedsSeed && store.kavlings.length === 0 && (
              <div className="mb-5 p-4 bg-[#C9F2DE] rounded-[20px] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-semibold text-[#141416]">
                    Akun Firebase Cloud Siap Digunakan
                  </p>
                  <p className="text-xs text-[#2B4337] mt-0.5">
                    Impor data awal Yayasan Raudhotul Jannatul Makwa atau mulai tambah kavling secara manual.
                  </p>
                </div>
                <button
                  type="button"
                  disabled={store.syncingCloud}
                  onClick={() => void store.seedCloudWithInitialData()}
                  className="h-9 px-4 text-xs font-semibold text-white bg-[#141416] hover:bg-black rounded-full whitespace-nowrap shrink-0"
                >
                  {store.syncingCloud ? 'Mengimpor...' : 'Impor Data Awal'}
                </button>
              </div>
            )}

            {store.cloudError && (
              <div
                role="alert"
                className={`mb-5 p-3.5 text-xs font-medium rounded-[16px] flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                  store.isCloudOffline
                    ? 'text-[#4A2E14] bg-[#FAD8B8]/70'
                    : 'text-red-800 bg-red-50'
                }`}
              >
                <span>{store.cloudError}</span>
                <button
                  type="button"
                  onClick={store.retryCloudSync}
                  className="h-8 px-3.5 text-xs font-semibold text-white bg-[#141416] hover:bg-black rounded-full whitespace-nowrap shrink-0 self-start sm:self-auto"
                >
                  Coba Lagi
                </button>
              </div>
            )}

            {/* Active Workspace View with Exit + Enter Animation */}
            {store.loadingCloud ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {[1, 2, 3, 4].map((i) => (
                  <div
                    key={i}
                    className="h-40 bg-[#F5EFEA] rounded-[24px] animate-pulse"
                  />
                ))}
              </div>
            ) : (
              <AnimatePresence mode="wait" initial={false}>
                <motion.div
                  key={activeTab}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -8 }}
                  transition={PAGE_TRANSITION}
                >
                  {activeTab === 'dashboard' && (
                    <DashboardView
                      summaries={summaries}
                      payments={store.payments}
                      orgSettings={store.orgSettings}
                      onCreateReceipt={handleOpenCreateReceipt}
                      onSelectReceiptForAction={(receipt) => setPreviewReceipt(receipt)}
                      onSendWhatsApp={(receipt) => setWhatsappReceipt(receipt)}
                      onDownloadPdf={handleDownloadPdf}
                    />
                  )}

                  {activeTab === 'kwitansi' && (
                    <ReceiptStudioView
                      summaries={summaries}
                      orgSettings={store.orgSettings}
                      preselectedKavlingId={preselectedKavlingId}
                      onConfirmSaveReceipt={store.savePayment}
                      onPrintReceipt={handlePrintReceipt}
                      onDownloadPdf={handleDownloadPdf}
                      onSendWhatsApp={(receipt) => setWhatsappReceipt(receipt)}
                    />
                  )}

                  {activeTab === 'kavling' && (
                    <KavlingSheetView
                      summaries={summaries}
                      onAddKavling={() => setEditingKavling({ open: true, data: null })}
                      onEditKavling={(kavling) => setEditingKavling({ open: true, data: kavling })}
                      onCreateReceiptForKavling={(kavlingId) => handleOpenCreateReceipt(kavlingId)}
                      onEditPaymentCell={(payment, kavling) =>
                        setEditingPayment({ payment, kavling })
                      }
                    />
                  )}

                  {activeTab === 'riwayat' && (
                    <ReceiptHistoryView
                      payments={store.payments}
                      kavlings={store.kavlings}
                      onPreviewReceipt={(receipt) => setPreviewReceipt(receipt)}
                      onEditPayment={(payment, kavling) => setEditingPayment({ payment, kavling })}
                      onDownloadPdf={handleDownloadPdf}
                      onSendWhatsApp={(receipt) => setWhatsappReceipt(receipt)}
                    />
                  )}
                </motion.div>
              </AnimatePresence>
            )}
          </main>
        </div>

        {/* Mobile Bottom Navigation (60px height, Shared Element Gliding Pill) */}
        <nav
          aria-label="Navigasi Mobile"
          className="lg:hidden fixed bottom-0 inset-x-0 z-30 h-[60px] bg-white border-t border-[#ECE4DC] grid grid-cols-4"
        >
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <motion.button
                key={item.id}
                type="button"
                whileTap={{ scale: 0.92 }}
                transition={SPRING_SNAPPY}
                onClick={() => setActiveTab(item.id)}
                className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition-colors ${
                  isActive ? 'text-[#141416]' : 'text-[#8E8780]'
                }`}
              >
                <span className="relative w-10 h-6 rounded-full flex items-center justify-center">
                  {isActive && (
                    <motion.span
                      layoutId="mobile-nav-active-pill"
                      transition={SPRING_SNAPPY}
                      className="absolute inset-0 rounded-full bg-[#141416]"
                    />
                  )}
                  <Icon
                    className={`relative z-10 w-4 h-4 transition-colors ${
                      isActive ? 'text-white' : ''
                    }`}
                  />
                </span>
                <span className="whitespace-nowrap">{item.shortLabel}</span>
              </motion.button>
            );
          })}
        </nav>

        {/* Modals wrapped in AnimatePresence for smooth exit animations */}
        <AnimatePresence>
          {editingKavling.open && (
            <KavlingEditorModal
              key="modal-kavling-editor"
              kavling={editingKavling.data}
              nextSuggestedNumber={nextSuggestedKavlingNumber}
              defaultObjectDescription={store.orgSettings.defaultObjectDescription}
              onSave={store.saveKavling}
              onDelete={store.deleteKavling}
              onClose={() => setEditingKavling({ open: false, data: null })}
            />
          )}
        </AnimatePresence>

        <AnimatePresence>
          {editingPayment && (
            <PaymentEditorModal
              key="modal-payment-editor"
              payment={editingPayment.payment}
              kavling={editingPayment.kavling}
              onSave={(updated) => store.savePayment(updated, false)}
              onDelete={store.deletePayment}
              onPrint={handlePrintReceipt}
              onDownloadPdf={handleDownloadPdf}
              onSendWhatsApp={(receipt) => {
                setEditingPayment(null);
                setWhatsappReceipt(receipt);
              }}
              onClose={() => setEditingPayment(null)}
            />
          )}
        </AnimatePresence>

        <AnimatePresence>
          {whatsappReceipt && (
            <WhatsAppModal
              key="modal-whatsapp"
              receipt={whatsappReceipt}
              summary={summaryByKavlingId.get(whatsappReceipt.kavlingId)}
              orgSettings={store.orgSettings}
              onClose={() => setWhatsappReceipt(null)}
            />
          )}
        </AnimatePresence>

        <AnimatePresence>
          {previewReceipt && (
            <ReceiptDetailModal
              key="modal-receipt-detail"
              receipt={previewReceipt}
              orgSettings={store.orgSettings}
              onPrint={handlePrintReceipt}
              onDownloadPdf={handleDownloadPdf}
              onSendWhatsApp={(receipt) => {
                setPreviewReceipt(null);
                setWhatsappReceipt(receipt);
              }}
              onClose={() => setPreviewReceipt(null)}
            />
          )}
        </AnimatePresence>

        <AnimatePresence>
          {settingsOpen && (
            <SettingsModal
              key="modal-settings"
              orgSettings={store.orgSettings}
              isCloudMode={store.isCloudMode}
              reduceMotion={reduceMotion}
              pinConfig={pinConfig}
              onToggleReduceMotion={handleToggleReduceMotion}
              onChangePin={handleChangePin}
              onLockApp={handleLockApp}
              onSave={store.saveOrgSettings}
              onResetLocalDemo={store.resetLocalDemoData}
              onClose={() => setSettingsOpen(false)}
            />
          )}
        </AnimatePresence>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Dedicated Landscape Print Surface */}
      {printTarget && isUnlocked && (
        <div className="hidden print-only-receipt">
          <ReceiptPaper receipt={printTarget} org={store.orgSettings} />
        </div>
      )}
    </MotionConfig>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <KavlingWorkspaceApp />
    </ErrorBoundary>
  );
}
