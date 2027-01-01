export type AppTab = 'dashboard' | 'kwitansi' | 'kavling' | 'riwayat';

export type KavlingStatus = 'aktif' | 'lunas' | 'nonaktif';

export type PaymentType = 'DP' | 'ANGSURAN';

export type InstallmentMode = 'next' | 'latest' | 'manual';

export interface OrgSettings {
  organizationName: string;
  subOrganizationName: string;
  organizationAddress: string;
  defaultObjectDescription: string;
  defaultReceiverName: string;
  defaultReceiverTitle: string;
  defaultIssuePlace: string;
  systemCode: string;
  whatsappTemplate: string;
}

export interface KavlingOwner {
  id: string;
  kavlingNumber: number;
  kavlingNo: string;
  ownerName: string;
  phone: string;
  totalPrice: number;
  dpAmount: number;
  dpDate: string; // YYYY-MM-DD
  defaultInstallment: number;
  objectDescription: string;
  status: KavlingStatus;
  notes: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface PaymentReceipt {
  id: string;
  kavlingId: string;
  kavlingNumber: number;
  kavlingNo: string;
  ownerName: string;
  paymentType: PaymentType;
  installmentNumber: number; // 0 for DP, 1..N for Angsuran
  amount: number;
  date: string; // YYYY-MM-DD
  monthKey: string; // YYYY-MM
  receiptNumber: string;
  terbilang: string;
  description: string;
  receiverName: string;
  receiverTitle: string;
  issuePlace: string;
  notes: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface KavlingSummary {
  kavling: KavlingOwner;
  dpPaid: number;
  dpPayment: PaymentReceipt | null;
  installmentPayments: PaymentReceipt[];
  installmentCount: number;
  highestInstallmentNumber: number;
  nextInstallmentNumber: number;
  totalInstallmentsPaid: number;
  totalPaid: number;
  remainingBalance: number;
  progressPercent: number;
  derivedStatus: KavlingStatus;
  lastPaymentDate: string | null;
  installmentsByNumber: Record<number, PaymentReceipt>;
}

export interface MonthlyReportRow {
  monthKey: string; // YYYY-MM
  label: string; // e.g., "Des 2026"
  fullLabel: string; // e.g., "Desember 2026"
  dpTotal: number;
  installmentTotal: number;
  grandTotal: number;
  transactionCount: number;
  dpCount: number;
  installmentCount: number;
}

export interface DashboardMetrics {
  totalCollected: number;
  totalContractValue: number;
  totalRemaining: number;
  collectionRate: number;
  currentMonthTotal: number;
  currentMonthCount: number;
  activeKavlingCount: number;
  paidOffKavlingCount: number;
  totalKavlingCount: number;
  totalReceiptsCount: number;
}

export interface KavlingDisciplineItem {
  summary: KavlingSummary;
  startMonthKey: string;
  endMonthKey: string;
  expectedMonths: number;
  paidMonthsCount: number;
  missedMonthsCount: number;
  routineRate: number; // 0..100 integer percentage
  totalPaid: number;
}

export interface PaymentDisciplineReport {
  referenceMonthKey: string;
  referenceMonthLabel: string;
  thresholdAmount: number;
  mostDisciplined: KavlingDisciplineItem[];
  needsAttention: KavlingDisciplineItem[];
}

