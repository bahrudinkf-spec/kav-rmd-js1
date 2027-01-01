import { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  CheckCircle2,
  ChevronDown,
  FileDown,
  MessageCircle,
  Printer,
  RotateCcw,
} from 'lucide-react';
import type {
  InstallmentMode,
  KavlingSummary,
  OrgSettings,
  PaymentReceipt,
  PaymentType,
} from '../types/kavling';
import {
  createSafeId,
  formatRupiah,
  generatePaymentDescription,
  generateReceiptNumber,
  getMonthKeyFromDate,
  toTerbilangRupiah,
} from '../utils/kavlingMath';
import { ReceiptPaper } from './ReceiptPaper';
import {
  RollingNumber,
  SPRING_GENTLE,
  SPRING_MORPH,
  SPRING_SNAPPY,
} from './MotionPrimitives';

interface ReceiptStudioViewProps {
  summaries: KavlingSummary[];
  orgSettings: OrgSettings;
  preselectedKavlingId?: string | null;
  onConfirmSaveReceipt: (receipt: PaymentReceipt, isNew: boolean) => Promise<void>;
  onPrintReceipt: (receipt: PaymentReceipt) => void;
  onDownloadPdf: (receipt: PaymentReceipt) => void;
  onSendWhatsApp: (receipt: PaymentReceipt) => void;
}

function getDefaultDateIso(): string {
  return '2026-12-17';
}

export function ReceiptStudioView({
  summaries,
  orgSettings,
  preselectedKavlingId,
  onConfirmSaveReceipt,
  onPrintReceipt,
  onDownloadPdf,
  onSendWhatsApp,
}: ReceiptStudioViewProps) {
  const selectableSummaries = useMemo(() => {
    const active = summaries.filter(
      (s) => s.derivedStatus !== 'nonaktif' || s.kavling.id === preselectedKavlingId,
    );
    return active.length > 0 ? active : summaries;
  }, [summaries, preselectedKavlingId]);

  const defaultOwnerId = useMemo(() => {
    if (
      preselectedKavlingId &&
      selectableSummaries.some((s) => s.kavling.id === preselectedKavlingId)
    ) {
      return preselectedKavlingId;
    }
    const abi = selectableSummaries.find((s) => s.kavling.ownerName.includes('ABI ARIO'));
    return abi?.kavling.id || selectableSummaries[0]?.kavling.id || '';
  }, [preselectedKavlingId, selectableSummaries]);

  const [selectedKavlingId, setSelectedKavlingId] = useState<string>(defaultOwnerId);
  const [paymentType, setPaymentType] = useState<PaymentType>('ANGSURAN');
  const [installmentMode, setInstallmentMode] = useState<InstallmentMode>('next');
  const [manualOverrideNumber, setManualOverrideNumber] = useState<string>('');
  const [date, setDate] = useState<string>(getDefaultDateIso());
  const [amountInput, setAmountInput] = useState<string>('1000000');
  const [objectDescription, setObjectDescription] = useState<string>(
    orgSettings.defaultObjectDescription,
  );
  const [receiverName, setReceiverName] = useState<string>(orgSettings.defaultReceiverName);
  const [receiverTitle, setReceiverTitle] = useState<string>(orgSettings.defaultReceiverTitle);
  const [issuePlace, setIssuePlace] = useState<string>(orgSettings.defaultIssuePlace);
  const [notes, setNotes] = useState<string>('');
  const [showAdvanced, setShowAdvanced] = useState<boolean>(false);

  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState<boolean>(false);
  const [savedReceipt, setSavedReceipt] = useState<PaymentReceipt | null>(null);

  useEffect(() => {
    if (preselectedKavlingId && summaries.some((s) => s.kavling.id === preselectedKavlingId)) {
      setSelectedKavlingId(preselectedKavlingId);
      setSavedReceipt(null);
    }
  }, [preselectedKavlingId, summaries]);

  const selectedSummary = useMemo(
    () => summaries.find((s) => s.kavling.id === selectedKavlingId) || summaries[0] || null,
    [summaries, selectedKavlingId],
  );

  useEffect(() => {
    if (!selectedSummary) return;
    setAmountInput(
      String(
        paymentType === 'DP'
          ? selectedSummary.kavling.dpAmount || 10_000_000
          : selectedSummary.kavling.defaultInstallment || 1_000_000,
      ),
    );
    setObjectDescription(
      selectedSummary.kavling.objectDescription || orgSettings.defaultObjectDescription,
    );
    setManualOverrideNumber('');
    setFormError(null);
  }, [selectedSummary?.kavling.id, paymentType, orgSettings.defaultObjectDescription]);

  useEffect(() => {
    setReceiverName(orgSettings.defaultReceiverName);
    setReceiverTitle(orgSettings.defaultReceiverTitle);
    setIssuePlace(orgSettings.defaultIssuePlace);
  }, [
    orgSettings.defaultReceiverName,
    orgSettings.defaultReceiverTitle,
    orgSettings.defaultIssuePlace,
  ]);

  const activeInstallmentNumber = useMemo(() => {
    if (!selectedSummary) return 1;
    if (paymentType === 'DP') return 0;

    const overrideNum = Number(manualOverrideNumber);
    if (manualOverrideNumber.trim() !== '' && Number.isFinite(overrideNum) && overrideNum >= 1) {
      return Math.floor(overrideNum);
    }

    if (installmentMode === 'latest') {
      return Math.max(1, selectedSummary.highestInstallmentNumber || 1);
    }
    return selectedSummary.nextInstallmentNumber;
  }, [selectedSummary, paymentType, installmentMode, manualOverrideNumber]);

  const parsedAmount = useMemo(() => {
    const digits = amountInput.replace(/[^\d]/g, '');
    return digits ? Number(digits) : 0;
  }, [amountInput]);

  const draftReceipt: PaymentReceipt | null = useMemo(() => {
    if (!selectedSummary) return null;
    const kav = selectedSummary.kavling;
    const safeDate = /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : getDefaultDateIso();

    return {
      id: createSafeId('pay'),
      kavlingId: kav.id,
      kavlingNumber: kav.kavlingNumber,
      kavlingNo: kav.kavlingNo,
      ownerName: kav.ownerName,
      paymentType,
      installmentNumber: activeInstallmentNumber,
      amount: parsedAmount,
      date: safeDate,
      monthKey: getMonthKeyFromDate(safeDate),
      receiptNumber: generateReceiptNumber(activeInstallmentNumber, safeDate, paymentType),
      terbilang: toTerbilangRupiah(parsedAmount),
      description: generatePaymentDescription(
        activeInstallmentNumber,
        paymentType,
        objectDescription || orgSettings.defaultObjectDescription,
        kav.kavlingNumber,
      ),
      receiverName: receiverName.trim() || orgSettings.defaultReceiverName,
      receiverTitle: receiverTitle.trim() || orgSettings.defaultReceiverTitle,
      issuePlace: issuePlace.trim() || orgSettings.defaultIssuePlace,
      notes: notes.trim(),
    };
  }, [
    selectedSummary,
    date,
    paymentType,
    activeInstallmentNumber,
    parsedAmount,
    objectDescription,
    orgSettings.defaultObjectDescription,
    orgSettings.defaultReceiverName,
    orgSettings.defaultReceiverTitle,
    orgSettings.defaultIssuePlace,
    receiverName,
    receiverTitle,
    issuePlace,
    notes,
  ]);

  const existingSameInstallment = useMemo(() => {
    if (!selectedSummary) return null;
    if (paymentType === 'DP') return selectedSummary.dpPayment;
    return selectedSummary.installmentsByNumber[activeInstallmentNumber] || null;
  }, [selectedSummary, paymentType, activeInstallmentNumber]);

  const handleConfirm = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!selectedSummary || !draftReceipt) {
      setFormError('Pilih pemilik kavling terlebih dahulu.');
      return;
    }
    if (!parsedAmount || parsedAmount <= 0) {
      setFormError('Nominal pembayaran harus lebih dari Rp 0.');
      return;
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      setFormError('Format tanggal tidak valid.');
      return;
    }
    if (!receiverName.trim()) {
      setFormError('Nama penerima kwitansi wajib diisi.');
      return;
    }

    setSaving(true);
    try {
      const isUpdatingExisting = Boolean(existingSameInstallment && installmentMode === 'latest');
      const finalReceipt: PaymentReceipt =
        isUpdatingExisting && existingSameInstallment
          ? { ...draftReceipt, id: existingSameInstallment.id }
          : draftReceipt;

      await onConfirmSaveReceipt(finalReceipt, !isUpdatingExisting);
      setSavedReceipt(finalReceipt);
    } catch {
      setFormError('Gagal menyimpan kwitansi. Silakan coba lagi.');
    } finally {
      setSaving(false);
    }
  };

  if (summaries.length === 0) {
    return (
      <div className="bg-[#FAF7F4] rounded-[24px] p-10 text-center">
        <h2 className="text-base font-semibold text-[#141416]">Belum Ada Pemilik Kavling</h2>
        <p className="text-xs text-[#6B6661] mt-1">
          Tambahkan minimal satu pemilik kavling di menu Data Kavling sebelum membuat kwitansi.
        </p>
      </div>
    );
  }

  const displayedReceipt = savedReceipt || draftReceipt;

  return (
    <motion.div layout className="space-y-6">
      {/* Post-Save Success & Action Card — Morph + Exit Animation */}
      <AnimatePresence mode="popLayout">
        {savedReceipt && (
          <motion.div
            key={savedReceipt.id}
            layout
            initial={{ opacity: 0, y: -12, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -10, scale: 0.97 }}
            transition={SPRING_MORPH}
            role="status"
            className="bg-[#C9F2DE] rounded-[24px] p-5 space-y-3.5"
          >
            <div className="flex items-start gap-3">
              <motion.span
                initial={{ scale: 0.6, rotate: -20 }}
                animate={{ scale: 1, rotate: 0 }}
                transition={SPRING_SNAPPY}
                className="w-9 h-9 rounded-full bg-white flex items-center justify-center shrink-0"
              >
                <CheckCircle2 className="w-5 h-5 text-[#141416]" />
              </motion.span>
              <div className="min-w-0 flex-1">
                <h2 className="text-sm font-semibold text-[#141416]">
                  Kwitansi Tersimpan & Data Cicilan Diperbarui
                </h2>
                <p className="text-xs text-[#2B4337] mt-0.5 leading-relaxed">
                  {savedReceipt.receiptNumber} untuk{' '}
                  <strong className="font-semibold text-[#141416]">{savedReceipt.ownerName}</strong> senilai{' '}
                  <strong className="tabular-nums text-[#141416]">{formatRupiah(savedReceipt.amount)}</strong> otomatis memperbarui sheet kavling dan laporan keuangan bulanan.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-1">
              <motion.button
                type="button"
                whileHover={{ scale: 1.03 }}
                whileTap={{ scale: 0.96 }}
                transition={SPRING_SNAPPY}
                onClick={() => onPrintReceipt(savedReceipt)}
                className="h-10 px-4 text-xs font-semibold text-white bg-[#141416] hover:bg-black rounded-full transition-colors inline-flex items-center gap-2 whitespace-nowrap"
              >
                <Printer className="w-3.5 h-3.5" />
                Cetak Kwitansi
              </motion.button>

              <motion.button
                type="button"
                whileHover={{ scale: 1.03 }}
                whileTap={{ scale: 0.96 }}
                transition={SPRING_SNAPPY}
                onClick={() => onDownloadPdf(savedReceipt)}
                className="h-10 px-4 text-xs font-semibold text-[#141416] bg-white hover:bg-white/90 rounded-full transition-colors inline-flex items-center gap-2 whitespace-nowrap"
              >
                <FileDown className="w-3.5 h-3.5" />
                Unduh PDF
              </motion.button>

              <motion.button
                type="button"
                whileHover={{ scale: 1.03 }}
                whileTap={{ scale: 0.96 }}
                transition={SPRING_SNAPPY}
                onClick={() => onSendWhatsApp(savedReceipt)}
                className="h-10 px-4 text-xs font-semibold text-[#141416] bg-white hover:bg-white/90 rounded-full transition-colors inline-flex items-center gap-2 whitespace-nowrap"
              >
                <MessageCircle className="w-3.5 h-3.5" />
                Kirim WhatsApp
              </motion.button>

              <button
                type="button"
                onClick={() => setSavedReceipt(null)}
                className="h-10 px-3 text-xs font-medium text-[#2B4337] hover:text-[#141416] inline-flex items-center gap-1.5 ml-auto whitespace-nowrap"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Input Baru
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Control Panel + Auto Summary */}
      <motion.form
        layout
        transition={SPRING_GENTLE}
        onSubmit={handleConfirm}
        className="bg-[#FAF7F4] rounded-[24px] p-5 sm:p-6 space-y-5"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-[#141416]">
              Panel Input & Kontrol Kwitansi
            </h2>
            <p className="text-xs text-[#6B6661] mt-0.5">
              Pilih pemilik kavling — nomor kavling, DP awal, dan cicilan ke- terisi otomatis.
            </p>
          </div>
          {displayedReceipt && (
            <span className="bg-white rounded-full px-3 py-1 text-xs font-semibold text-[#141416] tabular-nums">
              {displayedReceipt.receiptNumber}
            </span>
          )}
        </div>

        {/* Owner Selector + Quick Pastel Summary */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
          <div className="lg:col-span-6 space-y-3">
            <div>
              <label
                htmlFor="receipt-owner-select"
                className="block text-xs font-semibold text-[#141416] mb-1.5"
              >
                Pilih Nama Pemilik Kavling
              </label>
              <select
                id="receipt-owner-select"
                value={selectedSummary?.kavling.id || ''}
                onChange={(e) => {
                  setSelectedKavlingId(e.target.value);
                  setSavedReceipt(null);
                }}
                className="w-full h-11 px-3.5 text-sm font-medium bg-white border border-[#E6DDD5] rounded-[14px] text-[#141416] focus:outline-none focus:border-[#141416]"
              >
                {selectableSummaries.map((s) => (
                  <option key={s.kavling.id} value={s.kavling.id}>
                    {s.kavling.ownerName} ({s.kavling.kavlingNo})
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="receipt-payment-type"
                  className="block text-xs font-semibold text-[#141416] mb-1.5"
                >
                  Jenis Setoran
                </label>
                <select
                  id="receipt-payment-type"
                  value={paymentType}
                  onChange={(e) => {
                    setPaymentType(e.target.value as PaymentType);
                    setSavedReceipt(null);
                  }}
                  className="w-full h-10 px-3 text-xs font-medium bg-white border border-[#E6DDD5] rounded-[14px] text-[#141416] focus:outline-none focus:border-[#141416]"
                >
                  <option value="ANGSURAN">Angsuran Bulanan</option>
                  <option value="DP">Setoran DP Awal</option>
                </select>
              </div>

              <div>
                <label
                  htmlFor="receipt-mode-select"
                  className="block text-xs font-semibold text-[#141416] mb-1.5"
                >
                  Mode Nomor Cicilan
                </label>
                <select
                  id="receipt-mode-select"
                  value={installmentMode}
                  disabled={paymentType === 'DP'}
                  onChange={(e) => {
                    setInstallmentMode(e.target.value as InstallmentMode);
                    setManualOverrideNumber('');
                    setSavedReceipt(null);
                  }}
                  className="w-full h-10 px-3 text-xs font-medium bg-white border border-[#E6DDD5] rounded-[14px] text-[#141416] disabled:opacity-50 focus:outline-none focus:border-[#141416]"
                >
                  <option value="next">Cicilan Baru (+1)</option>
                  <option value="latest">Cicilan Terakhir</option>
                </select>
              </div>
            </div>
          </div>

          {/* Auto-detected Owner Pastel Card (#FAD8B8 Warm Peach) with Rolling Numbers */}
          {selectedSummary && (
            <motion.div
              layout
              transition={SPRING_GENTLE}
              className="lg:col-span-6 bg-[#FAD8B8] rounded-[20px] p-4 flex flex-col justify-between"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="bg-white rounded-full px-3 py-1 text-xs font-semibold text-[#141416]">
                  {selectedSummary.kavling.kavlingNo}
                </span>
                <span className="text-xs font-semibold text-[#141416] tabular-nums">
                  <RollingNumber
                    value={selectedSummary.installmentCount}
                    formatter={(v) => `${Math.round(v)} kali cicilan`}
                    duration={0.35}
                    rollOnMount={false}
                  />
                </span>
              </div>

              <div className="mt-3 grid grid-cols-2 gap-3 text-xs">
                <div>
                  <span className="text-[#56483B]">Setoran DP Awal</span>
                  <p className="font-semibold text-[#141416] tabular-nums mt-0.5">
                    <RollingNumber
                      value={selectedSummary.dpPaid}
                      formatter={formatRupiah}
                      duration={0.4}
                      rollOnMount={false}
                    />
                  </p>
                </div>
                <div>
                  <span className="text-[#56483B]">Total Sudah Dibayar</span>
                  <p className="font-bold text-[#141416] tabular-nums mt-0.5">
                    <RollingNumber
                      value={selectedSummary.totalPaid}
                      formatter={formatRupiah}
                      duration={0.45}
                      rollOnMount={false}
                    />
                  </p>
                </div>
              </div>

              <div className="mt-3 pt-2.5 border-t border-[#141416]/10 flex items-center justify-between text-xs">
                <span className="font-medium text-[#56483B]">Sisa Kewajiban Saat Ini</span>
                <span className="font-bold text-sm text-[#141416] tabular-nums">
                  <RollingNumber
                    value={selectedSummary.remainingBalance}
                    formatter={formatRupiah}
                    duration={0.45}
                    rollOnMount={false}
                  />
                </span>
              </div>
            </motion.div>
          )}
        </div>

        {/* Date, Override, and Amount Row */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label
              htmlFor="receipt-date"
              className="block text-xs font-semibold text-[#141416] mb-1.5"
            >
              Tanggal Kwitansi
            </label>
            <input
              id="receipt-date"
              type="date"
              value={date}
              onChange={(e) => {
                setDate(e.target.value);
                setSavedReceipt(null);
              }}
              className="w-full h-11 px-3 text-sm bg-white border border-[#E6DDD5] rounded-[14px] text-[#141416] tabular-nums focus:outline-none focus:border-[#141416]"
            />
          </div>

          <div>
            <label
              htmlFor="receipt-override"
              className="block text-xs font-semibold text-[#141416] mb-1.5"
            >
              Override Cicilan Ke- (Opsional)
            </label>
            <input
              id="receipt-override"
              type="number"
              min={1}
              max={1000}
              disabled={paymentType === 'DP'}
              placeholder={`Otomatis: Ke-${selectedSummary?.nextInstallmentNumber ?? 1}`}
              value={manualOverrideNumber}
              onChange={(e) => {
                setManualOverrideNumber(e.target.value);
                setSavedReceipt(null);
              }}
              className="w-full h-11 px-3 text-sm bg-white border border-[#E6DDD5] rounded-[14px] text-[#141416] placeholder:text-[#8E8780] disabled:opacity-50 tabular-nums focus:outline-none focus:border-[#141416]"
            />
          </div>

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label
                htmlFor="receipt-amount"
                className="block text-xs font-semibold text-[#141416]"
              >
                Nominal Pembayaran (Rp)
              </label>
              <span className="text-[11px] font-medium text-[#6B6661] tabular-nums">
                {formatRupiah(parsedAmount)}
              </span>
            </div>
            <input
              id="receipt-amount"
              type="text"
              inputMode="numeric"
              value={amountInput}
              onChange={(e) => {
                setAmountInput(e.target.value.replace(/[^\d]/g, ''));
                setSavedReceipt(null);
              }}
              placeholder="1000000"
              className="w-full h-11 px-3.5 text-sm font-bold bg-white border border-[#E6DDD5] rounded-[14px] text-[#141416] tabular-nums focus:outline-none focus:border-[#141416]"
            />
          </div>
        </div>

        <p className="text-xs text-[#6B6661] italic -mt-2">
          Terbilang: <strong className="font-medium text-[#141416]">{toTerbilangRupiah(parsedAmount)}</strong>
        </p>

        {/* Collapsible Manual Signer & Object Description — Morphing Height + Chevron */}
        <div className="border-t border-[#EAE2DA] pt-2">
          <button
            type="button"
            onClick={() => setShowAdvanced((v) => !v)}
            aria-expanded={showAdvanced}
            className="w-full flex items-center justify-between py-1.5 text-xs font-semibold text-[#5E5852] hover:text-[#141416] transition-colors"
          >
            <span>Ubah Manual Keterangan Objek & Penandatangan</span>
            <motion.span
              animate={{ rotate: showAdvanced ? 180 : 0 }}
              transition={SPRING_SNAPPY}
              className="inline-flex"
            >
              <ChevronDown className="w-4 h-4" />
            </motion.span>
          </button>

          <AnimatePresence initial={false}>
            {showAdvanced && (
              <motion.div
                key="advanced-panel"
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                exit={{ opacity: 0, height: 0 }}
                transition={SPRING_MORPH}
                className="overflow-hidden"
              >
                <div className="mt-3 space-y-3 pb-1">
                  <div>
                    <label
                      htmlFor="receipt-object-desc"
                      className="block text-xs font-medium text-[#5E5852] mb-1"
                    >
                      Keterangan Objek Kavling
                    </label>
                    <textarea
                      id="receipt-object-desc"
                      rows={2}
                      value={objectDescription}
                      onChange={(e) => {
                        setObjectDescription(e.target.value);
                        setSavedReceipt(null);
                      }}
                      className="w-full p-3 text-xs bg-white border border-[#E6DDD5] rounded-[14px] text-[#141416] focus:outline-none focus:border-[#141416]"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    <div>
                      <label
                        htmlFor="receipt-receiver"
                        className="block text-xs font-medium text-[#5E5852] mb-1"
                      >
                        Nama Penerima
                      </label>
                      <input
                        id="receipt-receiver"
                        type="text"
                        value={receiverName}
                        onChange={(e) => {
                          setReceiverName(e.target.value);
                          setSavedReceipt(null);
                        }}
                        className="w-full h-9 px-3 text-xs bg-white border border-[#E6DDD5] rounded-[12px] text-[#141416]"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="receipt-title"
                        className="block text-xs font-medium text-[#5E5852] mb-1"
                      >
                        Jabatan
                      </label>
                      <input
                        id="receipt-title"
                        type="text"
                        value={receiverTitle}
                        onChange={(e) => {
                          setReceiverTitle(e.target.value);
                          setSavedReceipt(null);
                        }}
                        className="w-full h-9 px-3 text-xs bg-white border border-[#E6DDD5] rounded-[12px] text-[#141416]"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="receipt-place"
                        className="block text-xs font-medium text-[#5E5852] mb-1"
                      >
                        Tempat Terbit
                      </label>
                      <input
                        id="receipt-place"
                        type="text"
                        value={issuePlace}
                        onChange={(e) => {
                          setIssuePlace(e.target.value);
                          setSavedReceipt(null);
                        }}
                        className="w-full h-9 px-3 text-xs bg-white border border-[#E6DDD5] rounded-[12px] text-[#141416]"
                      />
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="receipt-notes"
                      className="block text-xs font-medium text-[#5E5852] mb-1"
                    >
                      Catatan Internal (Opsional)
                    </label>
                    <input
                      id="receipt-notes"
                      type="text"
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      placeholder="Contoh: Transfer Bank BSI tgl 17/12"
                      className="w-full h-9 px-3 text-xs bg-white border border-[#E6DDD5] rounded-[12px] text-[#141416]"
                    />
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        <AnimatePresence>
          {formError && (
            <motion.div
              key="form-error"
              initial={{ opacity: 0, y: -6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={SPRING_SNAPPY}
              role="alert"
              className="p-3 text-xs font-medium text-red-700 bg-red-50 rounded-[14px]"
            >
              {formError}
            </motion.div>
          )}
        </AnimatePresence>

        {existingSameInstallment && installmentMode === 'next' && !savedReceipt && (
          <p className="text-xs text-[#6B4A1E] bg-[#FAF1E4] rounded-[14px] p-3">
            Catatan: Nomor cicilan Ke-{activeInstallmentNumber} sudah pernah tercatat untuk pemilik ini. Anda tetap bisa menyimpannya atau mengubah nomor override.
          </p>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <motion.button
            type="submit"
            disabled={saving}
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.97 }}
            transition={SPRING_SNAPPY}
            className="h-11 px-6 text-sm font-semibold text-white bg-[#141416] hover:bg-black disabled:opacity-60 rounded-full transition-colors whitespace-nowrap"
          >
            {saving
              ? 'Menyimpan Kwitansi...'
              : installmentMode === 'latest' && existingSameInstallment
                ? 'Konfirmasi & Perbarui Kwitansi'
                : 'Konfirmasi & Simpan Kwitansi'}
          </motion.button>

          {displayedReceipt && !savedReceipt && (
            <div className="flex items-center gap-2">
              <motion.button
                type="button"
                whileHover={{ scale: 1.03 }}
                whileTap={{ scale: 0.96 }}
                transition={SPRING_SNAPPY}
                onClick={() => onPrintReceipt(displayedReceipt)}
                className="h-10 px-4 text-xs font-medium text-[#141416] bg-white hover:bg-[#F5EFEA] border border-[#E6DDD5] rounded-full inline-flex items-center gap-1.5 whitespace-nowrap"
              >
                <Printer className="w-3.5 h-3.5" />
                Pratinjau Cetak
              </motion.button>
              <motion.button
                type="button"
                whileHover={{ scale: 1.03 }}
                whileTap={{ scale: 0.96 }}
                transition={SPRING_SNAPPY}
                onClick={() => onDownloadPdf(displayedReceipt)}
                className="h-10 px-4 text-xs font-medium text-[#141416] bg-white hover:bg-[#F5EFEA] border border-[#E6DDD5] rounded-full inline-flex items-center gap-1.5 whitespace-nowrap"
              >
                <FileDown className="w-3.5 h-3.5" />
                PDF Draft
              </motion.button>
            </div>
          )}
        </div>
      </motion.form>

      {/* Live Official Receipt Preview — Layout & Morph Highlight */}
      {displayedReceipt && (
        <motion.div layout transition={SPRING_GENTLE} className="space-y-2.5">
          <div className="flex items-center justify-between px-1">
            <h2 className="text-sm font-semibold text-[#141416]">
              {savedReceipt ? 'Kwitansi Resmi Tersimpan' : 'Pratinjau Kwitansi Otomatis'}
            </h2>
            <span className="text-xs text-[#6B6661]">Format cetak A5 Landscape</span>
          </div>

          <motion.div
            layout
            animate={{
              boxShadow: savedReceipt
                ? '0 10px 30px -12px rgba(15, 81, 50, 0.22)'
                : '0 2px 10px -4px rgba(20, 20, 22, 0.06)',
            }}
            transition={SPRING_MORPH}
            className="rounded-[24px]"
          >
            <ReceiptPaper receipt={displayedReceipt} org={orgSettings} />
          </motion.div>
        </motion.div>
      )}
    </motion.div>
  );
}
