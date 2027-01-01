import { useEffect } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Check, Download, FileSpreadsheet, FileText, X } from 'lucide-react';
import {
  ALL_DASHBOARD_EXPORT_KEYS,
  DASHBOARD_EXPORT_SECTIONS,
  type DashboardExportFormat,
  type DashboardExportSectionKey,
} from '../utils/dashboardExport';
import { SPRING_SNAPPY } from './MotionPrimitives';

interface DashboardExportDialogProps {
  open: boolean;
  format: DashboardExportFormat;
  selectedKeys: DashboardExportSectionKey[];
  selectedMonthLabel: string;
  onChangeFormat: (format: DashboardExportFormat) => void;
  onToggleKey: (key: DashboardExportSectionKey) => void;
  onSelectAll: () => void;
  onClearAll: () => void;
  onClose: () => void;
  onConfirm: () => void;
}

const FORMAT_META: Record<
  DashboardExportFormat,
  { label: string; badgeClass: string; icon: typeof Download }
> = {
  csv: { label: 'CSV', badgeClass: 'bg-[#F5EFEA] text-[#141416]', icon: Download },
  excel: { label: 'Excel', badgeClass: 'bg-[#C9F2DE] text-[#141416]', icon: FileSpreadsheet },
  pdf: { label: 'PDF', badgeClass: 'bg-[#F5C7CA] text-[#141416]', icon: FileText },
};

export function DashboardExportDialog({
  open,
  format,
  selectedKeys,
  selectedMonthLabel,
  onChangeFormat,
  onToggleKey,
  onSelectAll,
  onClearAll,
  onClose,
  onConfirm,
}: DashboardExportDialogProps) {
  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, onClose]);

  const selectedSet = new Set(selectedKeys);
  const allSelected = selectedKeys.length === ALL_DASHBOARD_EXPORT_KEYS.length;
  const noneSelected = selectedKeys.length === 0;
  const activeMeta = FORMAT_META[format];
  const ActiveIcon = activeMeta.icon;

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          key="dashboard-export-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          onClick={onClose}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-[2px] p-4"
        >
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-labelledby="dashboard-export-title"
            initial={{ opacity: 0, scale: 0.96, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 8 }}
            transition={SPRING_SNAPPY}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg bg-[#FAF7F4] rounded-[28px] shadow-2xl overflow-hidden flex flex-col max-h-[90vh]"
          >
            {/* Header */}
            <div className="px-6 pt-5 pb-4 flex items-start justify-between gap-3 border-b border-[#EAE1D8]">
              <div className="min-w-0">
                <h2
                  id="dashboard-export-title"
                  className="text-base sm:text-lg font-bold text-[#141416] leading-tight"
                >
                  Pilih Data untuk Diunduh
                </h2>
                <p className="text-xs text-[#6B6661] mt-1">
                  Centang kartu atau tabel yang ingin disertakan ({selectedMonthLabel}). Hanya data
                  terpilih yang akan diunduh.
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Tutup dialog ekspor"
                className="w-8 h-8 rounded-full bg-white hover:bg-[#EFE7E0] flex items-center justify-center text-[#141416] shrink-0 transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Body */}
            <div className="px-6 py-4 overflow-y-auto ledger-scroll space-y-4">
              {/* Format Switcher */}
              <div className="flex items-center justify-between gap-3 flex-wrap">
                <span className="text-xs font-semibold text-[#5E5852]">Format File</span>
                <div className="inline-flex items-center gap-1 p-1 bg-white rounded-full">
                  {(['csv', 'excel', 'pdf'] as DashboardExportFormat[]).map((fmt) => {
                    const meta = FORMAT_META[fmt];
                    const Icon = meta.icon;
                    const isActive = format === fmt;
                    return (
                      <button
                        key={fmt}
                        type="button"
                        onClick={() => onChangeFormat(fmt)}
                        className={`relative px-3 py-1.5 text-xs font-semibold rounded-full inline-flex items-center gap-1.5 transition-colors ${
                          isActive ? 'text-[#141416]' : 'text-[#6B6661] hover:text-[#141416]'
                        }`}
                      >
                        {isActive && (
                          <motion.span
                            layoutId="export-format-pill"
                            transition={SPRING_SNAPPY}
                            className={`absolute inset-0 rounded-full ${meta.badgeClass}`}
                          />
                        )}
                        <Icon className="w-3.5 h-3.5 relative z-10" />
                        <span className="relative z-10">{meta.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Select All / Clear Row */}
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="font-semibold text-[#141416] tabular-nums">
                  {selectedKeys.length} dari {DASHBOARD_EXPORT_SECTIONS.length} bagian dipilih
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={allSelected}
                    onClick={onSelectAll}
                    className="font-semibold text-[#141416] hover:underline disabled:opacity-40 disabled:no-underline"
                  >
                    Pilih Semua
                  </button>
                  <span aria-hidden="true" className="text-[#C8BEB5]">
                    ·
                  </span>
                  <button
                    type="button"
                    disabled={noneSelected}
                    onClick={onClearAll}
                    className="font-medium text-[#6B6661] hover:text-[#141416] hover:underline disabled:opacity-40 disabled:no-underline"
                  >
                    Kosongkan
                  </button>
                </div>
              </div>

              {/* Checklist Items */}
              <div className="space-y-2">
                {DASHBOARD_EXPORT_SECTIONS.map((section) => {
                  const checked = selectedSet.has(section.key);
                  return (
                    <button
                      key={section.key}
                      type="button"
                      role="checkbox"
                      aria-checked={checked}
                      onClick={() => onToggleKey(section.key)}
                      className={`w-full text-left rounded-[18px] px-3.5 py-3 flex items-start gap-3 transition-colors border ${
                        checked
                          ? 'bg-white border-[#141416]/20 shadow-[0_2px_10px_-6px_rgba(20,20,22,0.18)]'
                          : 'bg-[#F3ECE6]/70 border-transparent hover:bg-white/70'
                      }`}
                    >
                      <span
                        className={`mt-0.5 w-5 h-5 rounded-[6px] flex items-center justify-center shrink-0 transition-colors ${
                          checked ? 'bg-[#141416] text-white' : 'bg-white border border-[#CFC6BE]'
                        }`}
                      >
                        {checked && <Check className="w-3.5 h-3.5 stroke-[2.5]" />}
                      </span>
                      <div className="min-w-0">
                        <p className="text-[13px] font-semibold text-[#141416] leading-snug">
                          {section.title}
                        </p>
                        <p className="text-[11px] text-[#6B6661] mt-0.5 leading-snug">
                          {section.description}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Footer */}
            <div className="px-6 py-4 border-t border-[#EAE1D8] bg-[#FAF7F4] flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={onClose}
                className="h-10 px-4 text-xs font-semibold text-[#5E5852] bg-white hover:bg-[#EFE7E0] rounded-full transition-colors"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={noneSelected}
                onClick={onConfirm}
                className="h-10 px-5 text-xs font-semibold text-white bg-[#141416] hover:bg-black disabled:opacity-40 disabled:cursor-not-allowed rounded-full transition-colors inline-flex items-center gap-1.5 whitespace-nowrap"
              >
                <ActiveIcon className="w-3.5 h-3.5" />
                {noneSelected
                  ? 'Pilih minimal 1 data'
                  : `Unduh ${activeMeta.label} (${selectedKeys.length})`}
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
