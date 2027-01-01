import { useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Download, Edit3, FileDown, FileSpreadsheet, FileText, MessageCircle, Printer, Search } from 'lucide-react';
import type { KavlingOwner, PaymentReceipt } from '../types/kavling';
import { formatMonthKeyLabel, formatRupiah, formatShortDate } from '../utils/kavlingMath';
import { exportReceiptHistoryCsv } from '../utils/csvExport';
import { exportReceiptHistoryExcel } from '../utils/excelExport';
import { exportReceiptHistoryPdf } from '../utils/pdfReportExport';
import { RollingNumber, SPRING_GENTLE } from './MotionPrimitives';

interface ReceiptHistoryViewProps {
  payments: PaymentReceipt[];
  kavlings: KavlingOwner[];
  onPreviewReceipt: (receipt: PaymentReceipt) => void;
  onEditPayment: (payment: PaymentReceipt, kavling?: KavlingOwner) => void;
  onDownloadPdf: (receipt: PaymentReceipt) => void;
  onSendWhatsApp: (receipt: PaymentReceipt) => void;
}

export function ReceiptHistoryView({
  payments,
  kavlings,
  onPreviewReceipt,
  onEditPayment,
  onDownloadPdf,
  onSendWhatsApp,
}: ReceiptHistoryViewProps) {
  const [search, setSearch] = useState('');
  const [monthFilter, setMonthFilter] = useState<string>('ALL');

  const kavlingMap = useMemo(() => {
    const map = new Map<string, KavlingOwner>();
    for (const k of kavlings) map.set(k.id, k);
    return map;
  }, [kavlings]);

  const monthOptions = useMemo(() => {
    const set = new Set(payments.map((p) => p.monthKey));
    return Array.from(set).sort().reverse();
  }, [payments]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return [...payments]
      .filter((p) => {
        if (monthFilter !== 'ALL' && p.monthKey !== monthFilter) return false;
        if (!q) return true;
        return (
          p.ownerName.toLowerCase().includes(q) ||
          p.receiptNumber.toLowerCase().includes(q) ||
          p.kavlingNo.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => b.date.localeCompare(a.date) || b.installmentNumber - a.installmentNumber);
  }, [payments, search, monthFilter]);

  const totalFilteredAmount = useMemo(
    () => filtered.reduce((sum, p) => sum + p.amount, 0),
    [filtered],
  );

  return (
    <div className="space-y-5">
      {/* Filter Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-[#6B6661] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <label htmlFor="history-search" className="sr-only">
            Cari riwayat kwitansi
          </label>
          <input
            id="history-search"
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari nama pemilik, no. kwitansi, atau kavling..."
            className="w-full h-11 pl-10 pr-4 text-sm bg-[#F5EFEA] rounded-full text-[#141416] placeholder:text-[#7A746E] focus:outline-none focus:ring-2 focus:ring-[#141416]/15"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <label htmlFor="history-month-filter" className="sr-only">
            Filter bulan
          </label>
          <select
            id="history-month-filter"
            value={monthFilter}
            onChange={(e) => setMonthFilter(e.target.value)}
            className="h-10 px-4 text-xs font-medium bg-[#F5EFEA] rounded-full text-[#141416] focus:outline-none cursor-pointer"
          >
            <option value="ALL">Semua Periode ({payments.length})</option>
            {monthOptions.map((m) => (
              <option key={m} value={m}>
                {formatMonthKeyLabel(m).full}
              </option>
            ))}
          </select>

          <span className="text-xs text-[#6B6661] tabular-nums whitespace-nowrap bg-[#FAF7F4] px-3.5 py-2 rounded-full">
            Subtotal:{' '}
            <strong className="text-[#141416]">
              <RollingNumber
                value={totalFilteredAmount}
                formatter={formatRupiah}
                duration={0.4}
                rollOnMount={false}
              />
            </strong>
          </span>

          <button
            type="button"
            onClick={() => exportReceiptHistoryCsv(filtered)}
            className="h-9 px-3 text-xs font-medium text-[#141416] bg-[#F5EFEA] hover:bg-[#EAE1D8] rounded-full transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5" />
            CSV
          </button>

          <button
            type="button"
            onClick={() => exportReceiptHistoryExcel(filtered)}
            className="h-9 px-3 text-xs font-semibold text-[#141416] bg-[#C9F2DE] hover:bg-[#B4EBD0] rounded-full transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            Excel
          </button>

          <button
            type="button"
            onClick={() => exportReceiptHistoryPdf(filtered)}
            className="h-9 px-3 text-xs font-semibold text-[#141416] bg-[#F5C7CA] hover:bg-[#EEB2B6] rounded-full transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <FileText className="w-3.5 h-3.5" />
            PDF
          </button>
        </div>
      </div>

      {/* Receipt Archive List */}
      <div className="bg-[#FAF7F4] rounded-[24px] p-4 sm:p-5">
        {filtered.length === 0 ? (
          <div className="py-10 text-center text-sm text-[#6B6661]">
            Tidak ada kwitansi yang cocok dengan filter pencarian.
          </div>
        ) : (
          <div className="bg-white rounded-[18px] overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead className="bg-[#F5EFEA] text-[11px] font-semibold text-[#5E5852]">
                  <tr>
                    <th className="py-3 px-4">Tanggal</th>
                    <th className="py-3 px-3">No. Kwitansi</th>
                    <th className="py-3 px-3">Pemilik & Kavling</th>
                    <th className="py-3 px-3">Jenis</th>
                    <th className="py-3 px-3 text-right">Nominal</th>
                    <th className="py-3 px-4 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F2ECE6] text-xs sm:text-sm">
                  <AnimatePresence initial={false}>
                    {filtered.map((p) => (
                      <motion.tr
                        key={p.id}
                        layout="position"
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        transition={SPRING_GENTLE}
                        className="hover:bg-[#FAF7F4] transition-colors"
                      >
                        <td className="py-3 px-4 text-xs tabular-nums text-[#6B6661] whitespace-nowrap">
                          {formatShortDate(p.date)}
                        </td>
                        <td className="py-3 px-3 text-xs font-medium text-[#141416] tabular-nums whitespace-nowrap">
                          {p.receiptNumber}
                        </td>
                        <td className="py-3 px-3">
                          <div className="font-semibold text-[#141416]">{p.ownerName}</div>
                          <div className="text-xs text-[#6B6661]">{p.kavlingNo}</div>
                        </td>
                        <td className="py-3 px-3 text-xs text-[#5E5852] whitespace-nowrap">
                          {p.paymentType === 'DP' ? 'DP Awal' : `Angsuran Ke-${p.installmentNumber}`}
                        </td>
                        <td className="py-3 px-3 text-right font-semibold tabular-nums text-[#141416] whitespace-nowrap">
                          {formatRupiah(p.amount)}
                        </td>
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => onPreviewReceipt(p)}
                              aria-label={`Lihat dan cetak ${p.receiptNumber}`}
                              title="Lihat & Cetak"
                              className="w-8 h-8 rounded-full bg-[#F5EFEA] hover:bg-[#E7DDD4] inline-flex items-center justify-center text-[#141416] transition-colors"
                            >
                              <Printer className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => onDownloadPdf(p)}
                              aria-label={`Unduh PDF ${p.receiptNumber}`}
                              title="Unduh PDF"
                              className="w-8 h-8 rounded-full bg-[#F5EFEA] hover:bg-[#E7DDD4] inline-flex items-center justify-center text-[#141416] transition-colors"
                            >
                              <FileDown className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => onSendWhatsApp(p)}
                              aria-label={`Kirim WhatsApp ${p.receiptNumber}`}
                              title="Kirim WhatsApp"
                              className="w-8 h-8 rounded-full bg-[#C9F2DE] hover:bg-[#B2E9CE] inline-flex items-center justify-center text-[#141416] transition-colors"
                            >
                              <MessageCircle className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => onEditPayment(p, kavlingMap.get(p.kavlingId))}
                              aria-label={`Edit manual ${p.receiptNumber}`}
                              title="Koreksi Manual / Hapus"
                              className="w-8 h-8 rounded-full bg-[#FAD8B8] hover:bg-[#F5C69A] inline-flex items-center justify-center text-[#141416] transition-colors"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </motion.tr>
                    ))}
                  </AnimatePresence>
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
