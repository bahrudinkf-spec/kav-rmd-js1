import { ORG_LOGO_URL, TREASURER_SIGNATURE_URL } from '../data/seedData';
import type { OrgSettings, PaymentReceipt } from '../types/kavling';
import {
  formatIndonesianDate,
  formatPeriodShort,
  formatRupiahNumber,
} from '../utils/kavlingMath';

interface ReceiptPaperProps {
  receipt: PaymentReceipt;
  org: OrgSettings;
  compact?: boolean;
}

export function ReceiptPaper({ receipt, org, compact = false }: ReceiptPaperProps) {
  return (
    <div
      className={`bg-white border border-[#E6DDD5] rounded-[24px] overflow-hidden text-[#141416] ${
        compact ? 'p-4 sm:p-5' : 'p-5 sm:p-7'
      }`}
    >
      {/* Institutional double-rule frame */}
      <div className="border-2 border-emerald-900 p-1">
        <div className="border border-emerald-900/40 p-4 sm:p-6">
          {/* Organization Kop with Official Logo */}
          <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pb-3 border-b-2 border-emerald-900">
            <div className="w-[144px] h-[58px] overflow-hidden shrink-0">
              <img
                src={ORG_LOGO_URL}
                alt="Logo Yayasan Raudhatul Jannatul Makwa"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover object-center"
              />
            </div>

            <div className="text-center sm:text-right flex-1 min-w-0">
              <h2 className="text-sm sm:text-base font-bold tracking-wide text-slate-900 uppercase">
                {org.organizationName}
              </h2>
              <p className="text-xs sm:text-sm font-semibold text-emerald-900 mt-0.5">
                {org.subOrganizationName}
              </p>
              <p className="text-[11px] sm:text-xs text-slate-600 mt-0.5">
                {org.organizationAddress}
              </p>
            </div>
          </div>

          {/* Receipt Number & KWITANSI Header */}
          <div className="flex flex-wrap items-baseline justify-between gap-2 pt-3 pb-4 border-b border-slate-200">
            <span className="font-mono text-xs sm:text-sm font-semibold text-slate-900 tabular-nums">
              {receipt.receiptNumber}
            </span>
            <span className="text-base sm:text-lg font-bold tracking-[0.14em] text-emerald-900">
              KWITANSI
            </span>
          </div>

          {/* Receipt Body Rows */}
          <div className="mt-4 space-y-3 text-xs sm:text-sm">
            <div className="grid grid-cols-1 sm:grid-cols-[136px_12px_1fr] gap-1 sm:gap-2 items-baseline">
              <span className="text-slate-600">Telah terima dari</span>
              <span className="hidden sm:inline text-slate-400">:</span>
              <div className="font-semibold text-slate-900 pb-1 border-b border-slate-200">
                {receipt.ownerName}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-[136px_12px_1fr] gap-1 sm:gap-2 items-center">
              <span className="text-slate-600">Uang sejumlah</span>
              <span className="hidden sm:inline text-slate-400">:</span>
              <div className="bg-slate-100 px-3 py-1.5 rounded font-semibold italic text-slate-900">
                {receipt.terbilang}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-[136px_12px_1fr] gap-1 sm:gap-2 items-baseline">
              <span className="text-slate-600">Untuk Pembayaran</span>
              <span className="hidden sm:inline text-slate-400">:</span>
              <div className="text-slate-900 leading-relaxed pb-1.5 border-b border-slate-200">
                {receipt.description}
              </div>
            </div>
          </div>

          {/* Amount & Signer Section */}
          <div className="mt-5 flex flex-col sm:flex-row sm:items-end justify-between gap-5">
            <div className="sm:w-52 shrink-0">
              <div className="flex items-center justify-between bg-emerald-50/70 border border-emerald-900 rounded px-3.5 py-2">
                <span className="font-semibold text-sm text-emerald-900">Rp</span>
                <span className="font-mono text-lg sm:text-xl font-bold text-slate-900 tabular-nums">
                  {formatRupiahNumber(receipt.amount)}
                </span>
              </div>
              <p className="text-[11px] text-slate-500 mt-1.5">
                {receipt.kavlingNo} ·{' '}
                {receipt.paymentType === 'DP'
                  ? 'Setoran DP Awal'
                  : `Angsuran Ke-${receipt.installmentNumber}`}
              </p>
            </div>

            <div className="text-center sm:min-w-[235px] ml-auto">
              <p className="text-xs sm:text-sm text-slate-800 whitespace-nowrap">
                {receipt.issuePlace}, {formatIndonesianDate(receipt.date)}
              </p>
              <p className="text-xs text-slate-600 mt-0.5">Penerima</p>
              <div className="h-14 flex items-center justify-center my-1">
                <img
                  src={TREASURER_SIGNATURE_URL}
                  alt={`Tanda tangan ${receipt.receiverName}`}
                  referrerPolicy="no-referrer"
                  className="h-12 sm:h-14 w-auto object-contain mix-blend-multiply select-none"
                />
              </div>
              <p className="text-xs sm:text-sm font-semibold text-slate-900 whitespace-nowrap">
                ( {receipt.receiverName} )
              </p>
              <p className="text-xs text-slate-600">{receipt.receiverTitle}</p>
            </div>
          </div>

          {/* Footer line matching CSV row 23 */}
          <div className="mt-5 pt-2.5 border-t border-slate-200 flex items-center justify-between text-[11px] text-slate-500">
            <span>{org.systemCode}</span>
            <span className="font-mono tabular-nums">
              Periode: {formatPeriodShort(receipt.date)}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
