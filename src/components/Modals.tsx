import { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Check,
  Copy,
  ExternalLink,
  Eye,
  EyeOff,
  FileDown,
  KeyRound,
  Lock,
  MessageCircle,
  Printer,
  Trash2,
  X,
} from 'lucide-react';
import { SPRING_MORPH, SPRING_SNAPPY } from './MotionPrimitives';
import {
  createPinConfig,
  sanitizePinInput,
  savePinLockoutState,
  validatePinChangeInput,
  verifyPinAgainstConfig,
  type StoredPinConfig,
} from '../utils/pinAuth';
import type {
  KavlingOwner,
  KavlingStatus,
  KavlingSummary,
  OrgSettings,
  PaymentReceipt,
  PaymentType,
} from '../types/kavling';
import {
  buildWhatsAppMessage,
  buildWhatsAppUrl,
  createSafeId,
  formatKavlingNoLabel,
  formatRupiah,
  generatePaymentDescription,
  generateReceiptNumber,
  getMonthKeyFromDate,
  normalizeWhatsAppPhone,
  toTerbilangRupiah,
} from '../utils/kavlingMath';
import { ReceiptPaper } from './ReceiptPaper';

/* -------------------------------------------------------------------------- */
/* Modal Shell                                                                */
/* -------------------------------------------------------------------------- */
function ModalBackdrop({
  title,
  subtitle,
  onClose,
  maxWidth = 'max-w-lg',
  children,
}: {
  title: string;
  subtitle?: string;
  onClose: () => void;
  maxWidth?: string;
  children: React.ReactNode;
}) {
  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.18 }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[2px] flex items-center justify-center p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <motion.div
        layout
        initial={{ opacity: 0, scale: 0.94, y: 14 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{
          opacity: 0,
          scale: 0.96,
          y: 8,
          transition: { duration: 0.16, ease: [0.4, 0, 1, 1] },
        }}
        transition={SPRING_MORPH}
        className={`w-full ${maxWidth} bg-white border border-[#E6DDD5] rounded-[26px] shadow-2xl my-auto overflow-hidden`}
      >
        <div className="px-6 py-4 bg-[#FAF7F4] border-b border-[#ECE4DC] flex items-start justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-[#141416]">{title}</h2>
            {subtitle && <p className="text-xs text-[#6B6661] mt-0.5">{subtitle}</p>}
          </div>
          <motion.button
            type="button"
            whileHover={{ scale: 1.05 }}
            whileTap={{ scale: 0.92 }}
            transition={SPRING_SNAPPY}
            onClick={onClose}
            aria-label="Tutup dialog"
            className="w-8 h-8 rounded-full bg-white hover:bg-[#F5EFEA] flex items-center justify-center text-[#141416] transition-colors shrink-0"
          >
            <X className="w-4 h-4" />
          </motion.button>
        </div>
        <div className="p-6 max-h-[82vh] overflow-y-auto">{children}</div>
      </motion.div>
    </motion.div>
  );
}

/* -------------------------------------------------------------------------- */
/* 1. Add / Edit Kavling Owner Modal                                          */
/* -------------------------------------------------------------------------- */
export function KavlingEditorModal({
  kavling,
  nextSuggestedNumber,
  defaultObjectDescription,
  onSave,
  onDelete,
  onClose,
}: {
  kavling: KavlingOwner | null;
  nextSuggestedNumber: number;
  defaultObjectDescription: string;
  onSave: (data: KavlingOwner, isNew: boolean) => Promise<void>;
  onDelete?: (kavlingId: string) => Promise<void>;
  onClose: () => void;
}) {
  const isNew = !kavling;
  const [kavlingNumber, setKavlingNumber] = useState<string>(
    String(kavling?.kavlingNumber ?? nextSuggestedNumber),
  );
  const [ownerName, setOwnerName] = useState<string>(kavling?.ownerName ?? '');
  const [phone, setPhone] = useState<string>(kavling?.phone ?? '');
  const [totalPrice, setTotalPrice] = useState<string>(String(kavling?.totalPrice ?? 60_000_000));
  const [dpAmount, setDpAmount] = useState<string>(String(kavling?.dpAmount ?? 10_000_000));
  const [dpDate, setDpDate] = useState<string>(kavling?.dpDate ?? '2026-12-17');
  const [defaultInstallment, setDefaultInstallment] = useState<string>(
    String(kavling?.defaultInstallment ?? 1_000_000),
  );
  const [status, setStatus] = useState<KavlingStatus>(kavling?.status ?? 'aktif');
  const [objectDescription, setObjectDescription] = useState<string>(
    kavling?.objectDescription ?? defaultObjectDescription,
  );
  const [notes, setNotes] = useState<string>(kavling?.notes ?? '');
  const [error, setError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<boolean>(false);
  const [submitting, setSubmitting] = useState<boolean>(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const parsedNum = Number(kavlingNumber);
    const parsedPrice = Number(totalPrice.replace(/[^\d]/g, ''));
    const parsedDp = Number(dpAmount.replace(/[^\d]/g, ''));
    const parsedInstallment = Number(defaultInstallment.replace(/[^\d]/g, ''));

    if (!ownerName.trim()) {
      setError('Nama pemilik kavling wajib diisi.');
      return;
    }
    if (!Number.isFinite(parsedNum) || parsedNum < 1) {
      setError('Nomor kavling harus berupa angka minimal 1.');
      return;
    }
    if (!Number.isFinite(parsedPrice) || parsedPrice <= 0) {
      setError('Total harga kavling harus lebih dari 0.');
      return;
    }

    setSubmitting(true);
    try {
      const next: KavlingOwner = {
        id: kavling?.id ?? createSafeId(`kav_${parsedNum}`),
        kavlingNumber: Math.floor(parsedNum),
        kavlingNo: formatKavlingNoLabel(parsedNum),
        ownerName: ownerName.trim().toUpperCase(),
        phone: phone.trim(),
        totalPrice: parsedPrice,
        dpAmount: Math.max(0, parsedDp || 0),
        dpDate: dpDate.trim() || '2026-12-17',
        defaultInstallment: Math.max(0, parsedInstallment || 1_000_000),
        objectDescription: objectDescription.trim() || defaultObjectDescription,
        status,
        notes: notes.trim(),
      };
      await onSave(next, isNew);
      onClose();
    } catch {
      setError('Gagal menyimpan data pemilik kavling.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ModalBackdrop
      title={isNew ? 'Tambah Baris Pemilik Kavling' : `Edit Manual — ${kavling.ownerName}`}
      subtitle="Data otomatis tersambung ke dropdown kwitansi, sheet horizontal, dan WhatsApp."
      onClose={onClose}
      maxWidth="max-w-xl"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label htmlFor="kav-num" className="block text-xs font-semibold text-slate-700 mb-1">
              No. Kavling
            </label>
            <input
              id="kav-num"
              type="number"
              min={1}
              value={kavlingNumber}
              onChange={(e) => setKavlingNumber(e.target.value)}
              className="w-full h-10 px-3 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:border-emerald-900"
            />
          </div>
          <div className="sm:col-span-2">
            <label htmlFor="kav-name" className="block text-xs font-semibold text-slate-700 mb-1">
              Nama Pemilik Kavling
            </label>
            <input
              id="kav-name"
              type="text"
              value={ownerName}
              onChange={(e) => setOwnerName(e.target.value)}
              placeholder="Contoh: H. ABDULLAH - BTR"
              className="w-full h-10 px-3 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-emerald-900"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label htmlFor="kav-phone" className="block text-xs font-semibold text-slate-700 mb-1">
              Nomor WhatsApp Pemilik
            </label>
            <input
              id="kav-phone"
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="0812xxxxxxxx"
              className="w-full h-10 px-3 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:border-emerald-900"
            />
          </div>

          <div>
            <label htmlFor="kav-status" className="block text-xs font-semibold text-slate-700 mb-1">
              Status Kavling
            </label>
            <select
              id="kav-status"
              value={status}
              onChange={(e) => setStatus(e.target.value as KavlingStatus)}
              className="w-full h-10 px-3 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:border-emerald-900"
            >
              <option value="aktif">Aktif (Berjalan)</option>
              <option value="lunas">Lunas</option>
              <option value="nonaktif">Nonaktif</option>
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label htmlFor="kav-price" className="block text-xs font-semibold text-slate-700 mb-1">
              Harga Kavling (Rp)
            </label>
            <input
              id="kav-price"
              type="text"
              inputMode="numeric"
              value={totalPrice}
              onChange={(e) => setTotalPrice(e.target.value.replace(/[^\d]/g, ''))}
              className="w-full h-10 px-3 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:border-emerald-900"
            />
          </div>
          <div>
            <label htmlFor="kav-dp" className="block text-xs font-semibold text-slate-700 mb-1">
              DP Awal (Rp)
            </label>
            <input
              id="kav-dp"
              type="text"
              inputMode="numeric"
              value={dpAmount}
              onChange={(e) => setDpAmount(e.target.value.replace(/[^\d]/g, ''))}
              className="w-full h-10 px-3 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:border-emerald-900"
            />
          </div>
          <div>
            <label htmlFor="kav-inst" className="block text-xs font-semibold text-slate-700 mb-1">
              Angsuran Rutin (Rp)
            </label>
            <input
              id="kav-inst"
              type="text"
              inputMode="numeric"
              value={defaultInstallment}
              onChange={(e) => setDefaultInstallment(e.target.value.replace(/[^\d]/g, ''))}
              className="w-full h-10 px-3 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:border-emerald-900"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label htmlFor="kav-dpdate" className="block text-xs font-semibold text-slate-700 mb-1">
              Tanggal DP Awal
            </label>
            <input
              id="kav-dpdate"
              type="date"
              value={dpDate}
              onChange={(e) => setDpDate(e.target.value)}
              className="w-full h-10 px-3 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:border-emerald-900"
            />
          </div>
          <div>
            <label htmlFor="kav-notes" className="block text-xs font-semibold text-slate-700 mb-1">
              Catatan
            </label>
            <input
              id="kav-notes"
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Catatan tambahan (opsional)"
              className="w-full h-10 px-3 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-emerald-900"
            />
          </div>
        </div>

        <div>
          <label htmlFor="kav-obj" className="block text-xs font-semibold text-slate-700 mb-1">
            Keterangan Objek Kavling (di Kwitansi)
          </label>
          <textarea
            id="kav-obj"
            rows={2}
            value={objectDescription}
            onChange={(e) => setObjectDescription(e.target.value)}
            className="w-full p-2.5 text-xs border border-slate-300 rounded-lg focus:outline-none focus:border-emerald-900"
          />
        </div>

        {error && (
          <div role="alert" className="p-3 text-xs font-medium text-red-700 bg-red-50 border border-red-200 rounded-lg">
            {error}
          </div>
        )}

        <div className="pt-3 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2">
          {!isNew && onDelete ? (
            confirmDelete ? (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={async () => {
                    await onDelete(kavling.id);
                    onClose();
                  }}
                  className="h-9 px-3 text-xs font-semibold text-white bg-red-700 hover:bg-red-800 rounded-lg"
                >
                  Ya, Hapus Permanen
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmDelete(false)}
                  className="h-9 px-2.5 text-xs text-slate-600 hover:text-slate-900"
                >
                  Batal
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmDelete(true)}
                className="h-9 px-3 text-xs font-medium text-red-700 hover:bg-red-50 rounded-lg inline-flex items-center gap-1.5"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Hapus Pemilik
              </button>
            )
          ) : (
            <span />
          )}

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="h-10 px-4 text-sm font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="h-10 px-4 text-sm font-semibold text-white bg-[#141416] hover:bg-black disabled:opacity-60 rounded-full"
            >
              {submitting ? 'Menyimpan...' : isNew ? 'Simpan Baris Baru' : 'Simpan Perubahan'}
            </button>
          </div>
        </div>
      </form>
    </ModalBackdrop>
  );
}

/* -------------------------------------------------------------------------- */
/* 2. Manual Payment / Receipt Correction Modal                               */
/* -------------------------------------------------------------------------- */
export function PaymentEditorModal({
  payment,
  kavling,
  onSave,
  onDelete,
  onPrint,
  onDownloadPdf,
  onSendWhatsApp,
  onClose,
}: {
  payment: PaymentReceipt;
  kavling?: KavlingOwner;
  onSave: (updated: PaymentReceipt) => Promise<void>;
  onDelete: (paymentId: string) => Promise<void>;
  onPrint: (receipt: PaymentReceipt) => void;
  onDownloadPdf: (receipt: PaymentReceipt) => void;
  onSendWhatsApp: (receipt: PaymentReceipt) => void;
  onClose: () => void;
}) {
  const [paymentType, setPaymentType] = useState<PaymentType>(payment.paymentType);
  const [installmentNumber, setInstallmentNumber] = useState<string>(
    String(payment.installmentNumber),
  );
  const [amount, setAmount] = useState<string>(String(payment.amount));
  const [date, setDate] = useState<string>(payment.date);
  const [receiptNumber, setReceiptNumber] = useState<string>(payment.receiptNumber);
  const [description, setDescription] = useState<string>(payment.description);
  const [receiverName, setReceiverName] = useState<string>(payment.receiverName);
  const [receiverTitle, setReceiverTitle] = useState<string>(payment.receiverTitle);
  const [issuePlace, setIssuePlace] = useState<string>(payment.issuePlace);
  const [notes, setNotes] = useState<string>(payment.notes);
  const [error, setError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<boolean>(false);
  const [saving, setSaving] = useState<boolean>(false);

  const parsedAmount = Number(amount.replace(/[^\d]/g, '')) || 0;

  const handleRegenerateMeta = () => {
    const inst = paymentType === 'DP' ? 0 : Math.max(1, Number(installmentNumber) || 1);
    setReceiptNumber(generateReceiptNumber(inst, date, paymentType));
    setDescription(
      generatePaymentDescription(
        inst,
        paymentType,
        kavling?.objectDescription ||
          'Pembelian Tanah Kavling ukuran ±60m2 di Jalan katapang 001, Putat Nutug, Ciseeng, Jawa Barat.',
        payment.kavlingNumber,
      ),
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (parsedAmount <= 0) {
      setError('Nominal pembayaran harus lebih dari Rp 0.');
      return;
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      setError('Tanggal tidak valid.');
      return;
    }

    setSaving(true);
    try {
      const updated: PaymentReceipt = {
        ...payment,
        paymentType,
        installmentNumber: paymentType === 'DP' ? 0 : Math.max(1, Number(installmentNumber) || 1),
        amount: parsedAmount,
        date,
        monthKey: getMonthKeyFromDate(date),
        receiptNumber: receiptNumber.trim() || payment.receiptNumber,
        terbilang: toTerbilangRupiah(parsedAmount),
        description: description.trim() || payment.description,
        receiverName: receiverName.trim() || payment.receiverName,
        receiverTitle: receiverTitle.trim() || payment.receiverTitle,
        issuePlace: issuePlace.trim() || payment.issuePlace,
        notes: notes.trim(),
      };
      await onSave(updated);
      onClose();
    } catch {
      setError('Gagal memperbarui transaksi.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <ModalBackdrop
      title={`Koreksi Manual — ${payment.ownerName}`}
      subtitle={`${payment.kavlingNo} · ${payment.receiptNumber}`}
      onClose={onClose}
      maxWidth="max-w-xl"
    >
      {/* Quick action strip */}
      <div className="mb-4 pb-3 border-b border-slate-100 flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => onPrint(payment)}
          className="h-9 px-3 text-xs font-medium text-slate-700 bg-slate-50 border border-slate-200 hover:bg-slate-100 rounded-lg inline-flex items-center gap-1.5"
        >
          <Printer className="w-3.5 h-3.5" />
          Cetak
        </button>
        <button
          type="button"
          onClick={() => onDownloadPdf(payment)}
          className="h-9 px-3 text-xs font-medium text-slate-700 bg-slate-50 border border-slate-200 hover:bg-slate-100 rounded-lg inline-flex items-center gap-1.5"
        >
          <FileDown className="w-3.5 h-3.5" />
          Unduh PDF
        </button>
        <button
          type="button"
          onClick={() => onSendWhatsApp(payment)}
          className="h-9 px-3 text-xs font-medium text-emerald-900 bg-emerald-50 border border-emerald-200 hover:bg-emerald-100 rounded-lg inline-flex items-center gap-1.5"
        >
          <MessageCircle className="w-3.5 h-3.5" />
          Kirim WhatsApp
        </button>
      </div>

      <form onSubmit={handleSubmit} className="space-y-3.5">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label htmlFor="edit-pay-type" className="block text-xs font-semibold text-slate-700 mb-1">
              Jenis
            </label>
            <select
              id="edit-pay-type"
              value={paymentType}
              onChange={(e) => setPaymentType(e.target.value as PaymentType)}
              className="w-full h-10 px-3 text-sm bg-white border border-slate-300 rounded-lg"
            >
              <option value="ANGSURAN">Angsuran</option>
              <option value="DP">DP Awal</option>
            </select>
          </div>

          <div>
            <label htmlFor="edit-pay-num" className="block text-xs font-semibold text-slate-700 mb-1">
              Cicilan Ke-
            </label>
            <input
              id="edit-pay-num"
              type="number"
              min={0}
              disabled={paymentType === 'DP'}
              value={paymentType === 'DP' ? '0' : installmentNumber}
              onChange={(e) => setInstallmentNumber(e.target.value)}
              className="w-full h-10 px-3 text-sm font-mono border border-slate-300 rounded-lg disabled:bg-slate-100"
            />
          </div>

          <div>
            <label htmlFor="edit-pay-date" className="block text-xs font-semibold text-slate-700 mb-1">
              Tanggal Bayar
            </label>
            <input
              id="edit-pay-date"
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="w-full h-10 px-3 text-sm font-mono border border-slate-300 rounded-lg"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <div className="flex items-center justify-between mb-1">
              <label htmlFor="edit-pay-amount" className="text-xs font-semibold text-slate-700">
                Nominal (Rp)
              </label>
              <span className="text-[11px] font-mono text-slate-500">
                {formatRupiah(parsedAmount)}
              </span>
            </div>
            <input
              id="edit-pay-amount"
              type="text"
              inputMode="numeric"
              value={amount}
              onChange={(e) => setAmount(e.target.value.replace(/[^\d]/g, ''))}
              className="w-full h-10 px-3 text-sm font-mono font-semibold border border-slate-300 rounded-lg"
            />
          </div>

          <div>
            <div className="flex items-center justify-between mb-1">
              <label htmlFor="edit-pay-no" className="text-xs font-semibold text-slate-700">
                No. Kwitansi
              </label>
              <button
                type="button"
                onClick={handleRegenerateMeta}
                className="text-[11px] font-medium text-emerald-900 hover:underline"
              >
                Sesuaikan Otomatis
              </button>
            </div>
            <input
              id="edit-pay-no"
              type="text"
              value={receiptNumber}
              onChange={(e) => setReceiptNumber(e.target.value)}
              className="w-full h-10 px-3 text-xs font-mono border border-slate-300 rounded-lg"
            />
          </div>
        </div>

        <div>
          <label htmlFor="edit-pay-desc" className="block text-xs font-semibold text-slate-700 mb-1">
            Uraian Pembayaran
          </label>
          <textarea
            id="edit-pay-desc"
            rows={2}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            className="w-full p-2.5 text-xs border border-slate-300 rounded-lg"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          <div>
            <label htmlFor="edit-pay-rec" className="block text-xs font-medium text-slate-600 mb-1">
              Penerima
            </label>
            <input
              id="edit-pay-rec"
              type="text"
              value={receiverName}
              onChange={(e) => setReceiverName(e.target.value)}
              className="w-full h-9 px-2.5 text-xs border border-slate-300 rounded-lg"
            />
          </div>
          <div>
            <label htmlFor="edit-pay-title" className="block text-xs font-medium text-slate-600 mb-1">
              Jabatan
            </label>
            <input
              id="edit-pay-title"
              type="text"
              value={receiverTitle}
              onChange={(e) => setReceiverTitle(e.target.value)}
              className="w-full h-9 px-2.5 text-xs border border-slate-300 rounded-lg"
            />
          </div>
          <div>
            <label htmlFor="edit-pay-place" className="block text-xs font-medium text-slate-600 mb-1">
              Tempat Terbit
            </label>
            <input
              id="edit-pay-place"
              type="text"
              value={issuePlace}
              onChange={(e) => setIssuePlace(e.target.value)}
              className="w-full h-9 px-2.5 text-xs border border-slate-300 rounded-lg"
            />
          </div>
        </div>

        <div>
          <label htmlFor="edit-pay-notes" className="block text-xs font-medium text-slate-600 mb-1">
            Catatan Koreksi
          </label>
          <input
            id="edit-pay-notes"
            type="text"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            className="w-full h-9 px-2.5 text-xs border border-slate-300 rounded-lg"
          />
        </div>

        {error && (
          <div role="alert" className="p-3 text-xs font-medium text-red-700 bg-red-50 border border-red-200 rounded-lg">
            {error}
          </div>
        )}

        <div className="pt-3 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2">
          {confirmDelete ? (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={async () => {
                  await onDelete(payment.id);
                  onClose();
                }}
                className="h-9 px-3 text-xs font-semibold text-white bg-red-700 hover:bg-red-800 rounded-lg"
              >
                Ya, Hapus Setoran
              </button>
              <button
                type="button"
                onClick={() => setConfirmDelete(false)}
                className="h-9 px-2.5 text-xs text-slate-600"
              >
                Batal
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmDelete(true)}
              className="h-9 px-3 text-xs font-medium text-red-700 hover:bg-red-50 rounded-lg inline-flex items-center gap-1.5"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Hapus Transaksi
            </button>
          )}

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="h-10 px-4 text-sm font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={saving}
              className="h-10 px-4 text-sm font-semibold text-white bg-emerald-900 hover:bg-emerald-800 disabled:opacity-60 rounded-lg"
            >
              {saving ? 'Menyimpan...' : 'Simpan Koreksi'}
            </button>
          </div>
        </div>
      </form>
    </ModalBackdrop>
  );
}

/* -------------------------------------------------------------------------- */
/* 3. WhatsApp Automatic Receipt Delivery Modal                               */
/* -------------------------------------------------------------------------- */
export function WhatsAppModal({
  receipt,
  summary,
  orgSettings,
  onClose,
}: {
  receipt: PaymentReceipt;
  summary?: KavlingSummary;
  orgSettings: OrgSettings;
  onClose: () => void;
}) {
  const [phone, setPhone] = useState<string>(summary?.kavling.phone ?? '');
  const [message, setMessage] = useState<string>(() =>
    buildWhatsAppMessage(receipt, summary, orgSettings),
  );
  const [copied, setCopied] = useState<boolean>(false);

  const normalized = normalizeWhatsAppPhone(phone);
  const waUrl = buildWhatsAppUrl(phone, message);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(message);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Fallback ignored in headless environments
    }
  };

  return (
    <ModalBackdrop
      title="Kirim Nota Kwitansi via WhatsApp"
      subtitle={`${receipt.ownerName} · ${receipt.receiptNumber}`}
      onClose={onClose}
      maxWidth="max-w-lg"
    >
      <div className="space-y-4">
        <div>
          <label htmlFor="wa-phone" className="block text-xs font-semibold text-slate-700 mb-1">
            Nomor WhatsApp Tujuan
          </label>
          <input
            id="wa-phone"
            type="tel"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="0812xxxxxxxx"
            className="w-full h-10 px-3 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:border-emerald-900"
          />
          <p className="text-[11px] text-slate-500 mt-1">
            {normalized
              ? `Format internasional otomatis: +${normalized}`
              : 'Kosongkan untuk memilih kontak langsung di aplikasi WhatsApp.'}
          </p>
        </div>

        <div>
          <label htmlFor="wa-message" className="block text-xs font-semibold text-slate-700 mb-1">
            Pesan Nota Otomatis (Dapat Diedit)
          </label>
          <textarea
            id="wa-message"
            rows={12}
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            className="w-full p-3 text-xs font-mono leading-relaxed bg-slate-50 border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:bg-white focus:border-emerald-900"
          />
        </div>

        <div className="pt-2 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            onClick={handleCopy}
            className="h-10 px-3.5 text-sm font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg inline-flex items-center gap-2"
          >
            {copied ? (
              <>
                <Check className="w-4 h-4 text-emerald-700" />
                Tersalin
              </>
            ) : (
              <>
                <Copy className="w-4 h-4 text-slate-500" />
                Salin Teks
              </>
            )}
          </button>

          <a
            href={waUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="h-10 px-5 text-sm font-semibold text-white bg-[#141416] hover:bg-black rounded-full inline-flex items-center gap-2 whitespace-nowrap"
          >
            <MessageCircle className="w-4 h-4" />
            Buka & Kirim WhatsApp
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
        </div>
      </div>
    </ModalBackdrop>
  );
}

/* -------------------------------------------------------------------------- */
/* 4. Receipt Detail / Print Modal                                            */
/* -------------------------------------------------------------------------- */
export function ReceiptDetailModal({
  receipt,
  orgSettings,
  onPrint,
  onDownloadPdf,
  onSendWhatsApp,
  onClose,
}: {
  receipt: PaymentReceipt;
  orgSettings: OrgSettings;
  onPrint: (receipt: PaymentReceipt) => void;
  onDownloadPdf: (receipt: PaymentReceipt) => void;
  onSendWhatsApp: (receipt: PaymentReceipt) => void;
  onClose: () => void;
}) {
  return (
    <ModalBackdrop
      title="Pratinjau Kwitansi Resmi"
      subtitle={`${receipt.receiptNumber} · ${receipt.ownerName}`}
      onClose={onClose}
      maxWidth="max-w-3xl"
    >
      <div className="space-y-4">
        <ReceiptPaper receipt={receipt} org={orgSettings} compact />

        <div className="pt-2 flex flex-wrap items-center justify-end gap-2">
          <button
            type="button"
            onClick={() => onSendWhatsApp(receipt)}
            className="h-10 px-4 text-sm font-medium text-emerald-950 bg-emerald-50 border border-emerald-200 hover:bg-emerald-100 rounded-lg inline-flex items-center gap-2"
          >
            <MessageCircle className="w-4 h-4" />
            Kirim WhatsApp
          </button>
          <button
            type="button"
            onClick={() => onDownloadPdf(receipt)}
            className="h-10 px-4 text-sm font-medium text-slate-800 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg inline-flex items-center gap-2"
          >
            <FileDown className="w-4 h-4" />
            Unduh PDF
          </button>
          <button
            type="button"
            onClick={() => onPrint(receipt)}
            className="h-10 px-5 text-sm font-semibold text-white bg-[#141416] hover:bg-black rounded-full inline-flex items-center gap-2"
          >
            <Printer className="w-4 h-4" />
            Cetak Kwitansi
          </button>
        </div>
      </div>
    </ModalBackdrop>
  );
}

/* -------------------------------------------------------------------------- */
/* 5. Organization & WhatsApp Settings Modal                                  */
/* -------------------------------------------------------------------------- */
export function SettingsModal({
  orgSettings,
  isCloudMode,
  reduceMotion,
  pinConfig,
  onToggleReduceMotion,
  onChangePin,
  onLockApp,
  onSave,
  onResetLocalDemo,
  onClose,
}: {
  orgSettings: OrgSettings;
  isCloudMode: boolean;
  reduceMotion: boolean;
  pinConfig: StoredPinConfig;
  onToggleReduceMotion: (next: boolean) => void;
  onChangePin: (nextConfig: StoredPinConfig) => void;
  onLockApp: () => void;
  onSave: (next: OrgSettings) => Promise<void>;
  onResetLocalDemo: () => void;
  onClose: () => void;
}) {
  const [form, setForm] = useState<OrgSettings>(orgSettings);
  const [saving, setSaving] = useState(false);

  // PIN management state (independent from org form save)
  const [pinPanelOpen, setPinPanelOpen] = useState(false);
  const [currentPin, setCurrentPin] = useState('');
  const [newPin, setNewPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [showPinValues, setShowPinValues] = useState(false);
  const [pinError, setPinError] = useState<string | null>(null);
  const [pinSuccess, setPinSuccess] = useState<string | null>(null);
  const [savingPin, setSavingPin] = useState(false);

  const handleSavePin = async () => {
    setPinError(null);
    setPinSuccess(null);

    const validationErr = validatePinChangeInput({
      currentPin,
      newPin,
      confirmPin,
    });
    if (validationErr) {
      setPinError(validationErr);
      return;
    }

    setSavingPin(true);
    try {
      const matches = await verifyPinAgainstConfig(currentPin, pinConfig);
      if (!matches) {
        setPinError('PIN saat ini tidak sesuai.');
        return;
      }

      const nextConfig = await createPinConfig(newPin);
      onChangePin(nextConfig);
      savePinLockoutState({ failedAttempts: 0, lockoutUntil: null });
      setCurrentPin('');
      setNewPin('');
      setConfirmPin('');
      setPinSuccess(`PIN berhasil diubah (${nextConfig.pinLength} digit).`);
    } catch {
      setPinError('Gagal memperbarui PIN di perangkat ini.');
    } finally {
      setSavingPin(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await onSave(form);
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <ModalBackdrop
      title="Pengaturan Yayasan & Template Nota"
      subtitle="Digunakan secara otomatis pada kop kwitansi, PDF, dan pesan WhatsApp."
      onClose={onClose}
      maxWidth="max-w-xl"
    >
      <form onSubmit={handleSubmit} className="space-y-3.5">
        {/* Reduce Motion Accessibility Preference */}
        <div className="p-3.5 bg-[#F5EFEA] rounded-[18px] flex items-center justify-between gap-4">
          <div className="min-w-0">
            <p className="text-xs font-semibold text-[#141416]">
              Kurangi Animasi (Reduce Motion)
            </p>
            <p className="text-[11px] text-[#6B6661] mt-0.5 leading-snug">
              Matikan efek transisi gerak berlebih. Sistem juga mengikuti preferensi perangkat secara otomatis.
            </p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={reduceMotion}
            aria-label="Kurangi Animasi (Reduce Motion)"
            onClick={() => onToggleReduceMotion(!reduceMotion)}
            className={`w-12 h-7 rounded-full p-1 transition-colors flex items-center shrink-0 ${
              reduceMotion ? 'bg-[#141416] justify-end' : 'bg-[#D7CEC5] justify-start'
            }`}
          >
            <motion.span
              layout
              transition={SPRING_SNAPPY}
              className="w-5 h-5 rounded-full bg-white shadow-sm block"
            />
          </button>
        </div>

        {/* PIN Keamanan Aplikasi Section */}
        <div className="p-3.5 bg-[#F5EFEA] rounded-[18px] space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-start gap-2.5 min-w-0">
              <span className="w-8 h-8 rounded-full bg-white text-[#141416] flex items-center justify-center shrink-0 mt-0.5">
                <KeyRound className="w-4 h-4" />
              </span>
              <div className="min-w-0">
                <p className="text-xs font-semibold text-[#141416]">
                  PIN Keamanan Aplikasi
                </p>
                <p className="text-[11px] text-[#6B6661] mt-0.5 leading-snug">
                  Aktif · {pinConfig.pinLength} digit {pinConfig.isDefault ? '(PIN standar)' : '(PIN khusus)'}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onLockApp();
                }}
                className="h-8 px-3 rounded-full bg-white hover:bg-[#ECE3DB] text-[#141416] text-[11px] font-semibold inline-flex items-center gap-1.5 transition-colors"
              >
                <Lock className="w-3 h-3" />
                Kunci
              </button>
              <button
                type="button"
                aria-expanded={pinPanelOpen}
                onClick={() => {
                  setPinPanelOpen((prev) => !prev);
                  setPinError(null);
                  setPinSuccess(null);
                }}
                className={`h-8 px-3 rounded-full text-[11px] font-semibold transition-colors ${
                  pinPanelOpen
                    ? 'bg-[#141416] text-white'
                    : 'bg-white hover:bg-[#ECE3DB] text-[#141416]'
                }`}
              >
                {pinPanelOpen ? 'Tutup' : 'Ubah PIN'}
              </button>
            </div>
          </div>

          <AnimatePresence initial={false}>
            {pinPanelOpen && (
              <motion.div
                key="pin-change-panel"
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                exit={{ opacity: 0, height: 0 }}
                transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
                className="overflow-hidden"
              >
                <div className="pt-3 border-t border-[#E5DBD1] space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-[11px] text-[#6B6661]">
                      Gunakan 4–8 digit angka. Disimpan terenkripsi (SHA-256) di perangkat ini.
                    </p>
                    <button
                      type="button"
                      onClick={() => setShowPinValues((prev) => !prev)}
                      aria-label={showPinValues ? 'Sembunyikan angka PIN' : 'Tampilkan angka PIN'}
                      className="text-[11px] font-medium text-[#141416] inline-flex items-center gap-1 shrink-0"
                    >
                      {showPinValues ? (
                        <>
                          <EyeOff className="w-3.5 h-3.5" />
                          Sembunyi
                        </>
                      ) : (
                        <>
                          <Eye className="w-3.5 h-3.5" />
                          Lihat
                        </>
                      )}
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    <div>
                      <label htmlFor="pin-current" className="block text-[11px] font-semibold text-[#141416] mb-1">
                        PIN Saat Ini
                      </label>
                      <input
                        id="pin-current"
                        type={showPinValues ? 'text' : 'password'}
                        inputMode="numeric"
                        autoComplete="off"
                        maxLength={8}
                        value={currentPin}
                        onChange={(e) => {
                          setCurrentPin(sanitizePinInput(e.target.value));
                          setPinError(null);
                          setPinSuccess(null);
                        }}
                        placeholder={`${pinConfig.pinLength} digit`}
                        className="w-full h-9 px-3 text-xs font-mono bg-white border border-[#DED4CB] rounded-xl focus:outline-none focus:border-[#141416]"
                      />
                    </div>
                    <div>
                      <label htmlFor="pin-new" className="block text-[11px] font-semibold text-[#141416] mb-1">
                        PIN Baru
                      </label>
                      <input
                        id="pin-new"
                        type={showPinValues ? 'text' : 'password'}
                        inputMode="numeric"
                        autoComplete="new-password"
                        maxLength={8}
                        value={newPin}
                        onChange={(e) => {
                          setNewPin(sanitizePinInput(e.target.value));
                          setPinError(null);
                          setPinSuccess(null);
                        }}
                        placeholder="4–8 digit"
                        className="w-full h-9 px-3 text-xs font-mono bg-white border border-[#DED4CB] rounded-xl focus:outline-none focus:border-[#141416]"
                      />
                    </div>
                    <div>
                      <label htmlFor="pin-confirm" className="block text-[11px] font-semibold text-[#141416] mb-1">
                        Konfirmasi PIN
                      </label>
                      <input
                        id="pin-confirm"
                        type={showPinValues ? 'text' : 'password'}
                        inputMode="numeric"
                        autoComplete="new-password"
                        maxLength={8}
                        value={confirmPin}
                        onChange={(e) => {
                          setConfirmPin(sanitizePinInput(e.target.value));
                          setPinError(null);
                          setPinSuccess(null);
                        }}
                        placeholder="Ulangi PIN"
                        className="w-full h-9 px-3 text-xs font-mono bg-white border border-[#DED4CB] rounded-xl focus:outline-none focus:border-[#141416]"
                      />
                    </div>
                  </div>

                  <AnimatePresence mode="wait">
                    {pinError && (
                      <motion.p
                        key="pin-err"
                        initial={{ opacity: 0, y: -3 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -3 }}
                        role="alert"
                        className="text-[11px] font-medium text-[#B42318]"
                      >
                        {pinError}
                      </motion.p>
                    )}
                    {pinSuccess && (
                      <motion.div
                        key="pin-ok"
                        initial={{ opacity: 0, y: -3 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -3 }}
                        role="status"
                        className="px-3 py-1.5 rounded-xl bg-[#C9F2DE] text-[#141416] text-[11px] font-semibold inline-flex items-center gap-1.5"
                      >
                        <Check className="w-3.5 h-3.5" />
                        {pinSuccess}
                      </motion.div>
                    )}
                  </AnimatePresence>

                  <div className="flex justify-end pt-1">
                    <motion.button
                      type="button"
                      whileTap={{ scale: 0.96 }}
                      transition={SPRING_SNAPPY}
                      disabled={savingPin}
                      onClick={() => void handleSavePin()}
                      className="h-9 px-4 rounded-full bg-[#141416] hover:bg-black disabled:opacity-60 text-white text-xs font-semibold"
                    >
                      {savingPin ? 'Menyimpan PIN...' : 'Simpan PIN Baru'}
                    </motion.button>
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
        <div>
          <label htmlFor="set-org" className="block text-xs font-semibold text-slate-700 mb-1">
            Nama Yayasan
          </label>
          <input
            id="set-org"
            type="text"
            value={form.organizationName}
            onChange={(e) => setForm({ ...form, organizationName: e.target.value })}
            className="w-full h-10 px-3 text-sm border border-slate-300 rounded-lg"
          />
        </div>

        <div>
          <label htmlFor="set-sub" className="block text-xs font-semibold text-slate-700 mb-1">
            Sub-Unit / Masjid
          </label>
          <input
            id="set-sub"
            type="text"
            value={form.subOrganizationName}
            onChange={(e) => setForm({ ...form, subOrganizationName: e.target.value })}
            className="w-full h-10 px-3 text-sm border border-slate-300 rounded-lg"
          />
        </div>

        <div>
          <label htmlFor="set-addr" className="block text-xs font-semibold text-slate-700 mb-1">
            Alamat Yayasan
          </label>
          <input
            id="set-addr"
            type="text"
            value={form.organizationAddress}
            onChange={(e) => setForm({ ...form, organizationAddress: e.target.value })}
            className="w-full h-10 px-3 text-sm border border-slate-300 rounded-lg"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label htmlFor="set-rec" className="block text-xs font-semibold text-slate-700 mb-1">
              Nama Penerima Default
            </label>
            <input
              id="set-rec"
              type="text"
              value={form.defaultReceiverName}
              onChange={(e) => setForm({ ...form, defaultReceiverName: e.target.value })}
              className="w-full h-10 px-3 text-sm border border-slate-300 rounded-lg"
            />
          </div>
          <div>
            <label htmlFor="set-title" className="block text-xs font-semibold text-slate-700 mb-1">
              Jabatan Default
            </label>
            <input
              id="set-title"
              type="text"
              value={form.defaultReceiverTitle}
              onChange={(e) => setForm({ ...form, defaultReceiverTitle: e.target.value })}
              className="w-full h-10 px-3 text-sm border border-slate-300 rounded-lg"
            />
          </div>
          <div>
            <label htmlFor="set-place" className="block text-xs font-semibold text-slate-700 mb-1">
              Tempat Terbit
            </label>
            <input
              id="set-place"
              type="text"
              value={form.defaultIssuePlace}
              onChange={(e) => setForm({ ...form, defaultIssuePlace: e.target.value })}
              className="w-full h-10 px-3 text-sm border border-slate-300 rounded-lg"
            />
          </div>
        </div>

        <div>
          <label htmlFor="set-obj" className="block text-xs font-semibold text-slate-700 mb-1">
            Deskripsi Objek Kavling Default
          </label>
          <textarea
            id="set-obj"
            rows={2}
            value={form.defaultObjectDescription}
            onChange={(e) => setForm({ ...form, defaultObjectDescription: e.target.value })}
            className="w-full p-2.5 text-xs border border-slate-300 rounded-lg"
          />
        </div>

        <div>
          <label htmlFor="set-wa" className="block text-xs font-semibold text-slate-700 mb-1">
            Template Pesan WhatsApp
          </label>
          <textarea
            id="set-wa"
            rows={5}
            value={form.whatsappTemplate}
            onChange={(e) => setForm({ ...form, whatsappTemplate: e.target.value })}
            className="w-full p-2.5 text-xs font-mono border border-slate-300 rounded-lg"
          />
          <p className="text-[11px] text-slate-500 mt-1">
            Variabel tersedia: {'{nama}'}, {'{no_kwitansi}'}, {'{no_kavling}'}, {'{jenis_bayar}'}, {'{nominal}'}, {'{terbilang}'}, {'{tanggal}'}, {'{total_dibayar}'}, {'{sisa_kewajiban}'}
          </p>
        </div>

        <div className="pt-3 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2">
          {!isCloudMode ? (
            <button
              type="button"
              onClick={() => {
                onResetLocalDemo();
                onClose();
              }}
              className="h-9 px-3 text-xs font-medium text-slate-600 hover:text-red-700 hover:bg-red-50 rounded-lg"
            >
              Reset Data Lokal Awal
            </button>
          ) : (
            <span />
          )}

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="h-10 px-4 text-sm font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={saving}
              className="h-10 px-4 text-sm font-semibold text-white bg-emerald-900 hover:bg-emerald-800 disabled:opacity-60 rounded-lg"
            >
              {saving ? 'Menyimpan...' : 'Simpan Pengaturan'}
            </button>
          </div>
        </div>
      </form>
    </ModalBackdrop>
  );
}
