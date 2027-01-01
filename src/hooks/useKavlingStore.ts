import { useCallback, useEffect, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  auth,
  db,
  handleFirestoreError,
  isFirestoreOfflineError,
  OperationType,
} from '../lib/firebase';
import { DEFAULT_ORG_SETTINGS, INITIAL_KAVLINGS, INITIAL_PAYMENTS } from '../data/seedData';
import type { KavlingOwner, OrgSettings, PaymentReceipt } from '../types/kavling';
import {
  formatKavlingNoLabel,
  getMonthKeyFromDate,
  toTerbilangRupiah,
} from '../utils/kavlingMath';

const LOCAL_STORAGE_KEY = 'kavling_rmd_workspace_v2';

interface LocalWorkspaceData {
  orgSettings: OrgSettings;
  kavlings: KavlingOwner[];
  payments: PaymentReceipt[];
}

function loadLocalWorkspace(): LocalWorkspaceData {
  try {
    const raw = window.localStorage.getItem(LOCAL_STORAGE_KEY);
    if (!raw) {
      return {
        orgSettings: DEFAULT_ORG_SETTINGS,
        kavlings: INITIAL_KAVLINGS,
        payments: INITIAL_PAYMENTS,
      };
    }
    const parsed = JSON.parse(raw) as Partial<LocalWorkspaceData>;
    return {
      orgSettings: { ...DEFAULT_ORG_SETTINGS, ...(parsed.orgSettings || {}) },
      kavlings: Array.isArray(parsed.kavlings) && parsed.kavlings.length > 0 ? parsed.kavlings : INITIAL_KAVLINGS,
      payments: Array.isArray(parsed.payments) ? parsed.payments : INITIAL_PAYMENTS,
    };
  } catch {
    return {
      orgSettings: DEFAULT_ORG_SETTINGS,
      kavlings: INITIAL_KAVLINGS,
      payments: INITIAL_PAYMENTS,
    };
  }
}

function saveLocalWorkspace(data: LocalWorkspaceData): void {
  try {
    window.localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(data));
  } catch {
    // Ignore storage quota errors in restricted environments
  }
}

function clampString(value: string | undefined, maxLen: number): string {
  return (value ?? '').trim().slice(0, maxLen);
}

function sanitizeKavlingForFirestore(kavling: KavlingOwner, ownerId: string, isCreate: boolean) {
  const base = {
    ownerId,
    kavlingNumber: Math.min(10000, Math.max(1, Math.floor(kavling.kavlingNumber))),
    kavlingNo: clampString(kavling.kavlingNo || formatKavlingNoLabel(kavling.kavlingNumber), 40),
    ownerName: clampString(kavling.ownerName, 160),
    phone: clampString(kavling.phone, 30),
    totalPrice: Math.min(100_000_000_000, Math.max(0, Math.round(kavling.totalPrice))),
    dpAmount: Math.min(100_000_000_000, Math.max(0, Math.round(kavling.dpAmount))),
    dpDate: clampString(kavling.dpDate, 20),
    defaultInstallment: Math.min(100_000_000_000, Math.max(0, Math.round(kavling.defaultInstallment))),
    objectDescription: clampString(kavling.objectDescription, 400),
    status: kavling.status,
    notes: clampString(kavling.notes, 500),
    updatedAt: serverTimestamp(),
  };

  if (isCreate) {
    return {
      ...base,
      createdAt: serverTimestamp(),
    };
  }
  return base;
}

function sanitizePaymentForFirestore(payment: PaymentReceipt, ownerId: string, isCreate: boolean) {
  const safeAmount = Math.min(100_000_000_000, Math.max(1, Math.round(payment.amount)));
  const safeDate = /^\d{4}-\d{2}-\d{2}$/.test(payment.date) ? payment.date : '2026-12-17';
  const safeMonthKey = getMonthKeyFromDate(safeDate);
  const base = {
    ownerId,
    kavlingId: clampString(payment.kavlingId, 128),
    kavlingNumber: Math.min(10000, Math.max(1, Math.floor(payment.kavlingNumber))),
    kavlingNo: clampString(payment.kavlingNo, 40),
    ownerName: clampString(payment.ownerName, 160),
    paymentType: payment.paymentType,
    installmentNumber: Math.min(1000, Math.max(0, Math.floor(payment.installmentNumber))),
    amount: safeAmount,
    date: safeDate,
    monthKey: safeMonthKey,
    receiptNumber: clampString(payment.receiptNumber, 80),
    terbilang: clampString(payment.terbilang || toTerbilangRupiah(safeAmount), 300),
    description: clampString(payment.description, 500),
    receiverName: clampString(payment.receiverName, 120),
    receiverTitle: clampString(payment.receiverTitle, 100),
    issuePlace: clampString(payment.issuePlace, 100),
    notes: clampString(payment.notes, 500),
    updatedAt: serverTimestamp(),
  };

  if (isCreate) {
    return {
      ...base,
      createdAt: serverTimestamp(),
    };
  }
  return base;
}

export function useKavlingStore() {
  const initialLocal = loadLocalWorkspace();
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [loadingCloud, setLoadingCloud] = useState(false);
  const [syncingCloud, setSyncingCloud] = useState(false);
  const [cloudNeedsSeed, setCloudNeedsSeed] = useState(false);
  const [cloudError, setCloudError] = useState<string | null>(null);
  const [isCloudOffline, setIsCloudOffline] = useState(false);
  const [retryNonce, setRetryNonce] = useState(0);

  const [orgSettings, setOrgSettings] = useState<OrgSettings>(initialLocal.orgSettings);
  const [kavlings, setKavlings] = useState<KavlingOwner[]>(initialLocal.kavlings);
  const [payments, setPayments] = useState<PaymentReceipt[]>(initialLocal.payments);

  const uid = user?.uid ?? null;
  const isCloudMode = Boolean(authReady && uid);

  // Persist local workspace whenever signed out
  useEffect(() => {
    if (!isCloudMode) {
      saveLocalWorkspace({ orgSettings, kavlings, payments });
    }
  }, [isCloudMode, orgSettings, kavlings, payments]);

  // Auth listener
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
      if (!nextUser) {
        const local = loadLocalWorkspace();
        setOrgSettings(local.orgSettings);
        setKavlings(local.kavlings);
        setPayments(local.payments);
        setCloudNeedsSeed(false);
        setCloudError(null);
        setIsCloudOffline(false);
      }
    });
    return unsub;
  }, []);

  // Automatically retry syncing when browser connectivity recovers
  useEffect(() => {
    if (!isCloudMode || !isCloudOffline) return;
    const handleOnline = () => setRetryNonce((n) => n + 1);
    window.addEventListener('online', handleOnline);
    return () => window.removeEventListener('online', handleOnline);
  }, [isCloudMode, isCloudOffline]);

  // Ensure workspace doc exists and subscribe to cloud collections when signed in
  useEffect(() => {
    if (!authReady || !uid) return;

    let cancelled = false;
    let unsubKavlings: (() => void) | null = null;
    let unsubPayments: (() => void) | null = null;

    const initCloud = async () => {
      setLoadingCloud(true);
      setCloudError(null);
      setIsCloudOffline(false);
      const workspacePath = `users/${uid}`;
      const workspaceRef = doc(db, 'users', uid);
      let currentOp: OperationType = OperationType.GET;

      try {
        const snap = await getDoc(workspaceRef);
        if (!snap.exists()) {
          currentOp = OperationType.WRITE;
          await setDoc(workspaceRef, {
            ownerId: uid,
            email: clampString(auth.currentUser?.email ?? '', 200),
            displayName: clampString(auth.currentUser?.displayName ?? '', 150),
            organizationName: clampString(DEFAULT_ORG_SETTINGS.organizationName, 160),
            subOrganizationName: clampString(DEFAULT_ORG_SETTINGS.subOrganizationName, 160),
            organizationAddress: clampString(DEFAULT_ORG_SETTINGS.organizationAddress, 300),
            defaultObjectDescription: clampString(DEFAULT_ORG_SETTINGS.defaultObjectDescription, 400),
            defaultReceiverName: clampString(DEFAULT_ORG_SETTINGS.defaultReceiverName, 120),
            defaultReceiverTitle: clampString(DEFAULT_ORG_SETTINGS.defaultReceiverTitle, 100),
            defaultIssuePlace: clampString(DEFAULT_ORG_SETTINGS.defaultIssuePlace, 100),
            systemCode: clampString(DEFAULT_ORG_SETTINGS.systemCode, 80),
            whatsappTemplate: clampString(DEFAULT_ORG_SETTINGS.whatsappTemplate, 1500),
            seeded: false,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          if (!cancelled) {
            setOrgSettings(DEFAULT_ORG_SETTINGS);
            setCloudNeedsSeed(true);
          }
        } else {
          const data = snap.data();
          if (!cancelled) {
            setOrgSettings({
              organizationName: data.organizationName || DEFAULT_ORG_SETTINGS.organizationName,
              subOrganizationName: data.subOrganizationName || DEFAULT_ORG_SETTINGS.subOrganizationName,
              organizationAddress: data.organizationAddress || DEFAULT_ORG_SETTINGS.organizationAddress,
              defaultObjectDescription:
                data.defaultObjectDescription || DEFAULT_ORG_SETTINGS.defaultObjectDescription,
              defaultReceiverName: data.defaultReceiverName || DEFAULT_ORG_SETTINGS.defaultReceiverName,
              defaultReceiverTitle: data.defaultReceiverTitle || DEFAULT_ORG_SETTINGS.defaultReceiverTitle,
              defaultIssuePlace: data.defaultIssuePlace || DEFAULT_ORG_SETTINGS.defaultIssuePlace,
              systemCode: data.systemCode || DEFAULT_ORG_SETTINGS.systemCode,
              whatsappTemplate: data.whatsappTemplate || DEFAULT_ORG_SETTINGS.whatsappTemplate,
            });
            setCloudNeedsSeed(!data.seeded);
          }
        }
      } catch (error) {
        if (cancelled) return;
        setLoadingCloud(false);
        if (isFirestoreOfflineError(error)) {
          setIsCloudOffline(true);
          setCloudError(
            'Koneksi ke Cloud Firestore sedang tidak terjangkau. Data lokal tetap tampil dan dapat digunakan sementara.',
          );
          console.warn(
            `Firestore offline during ${currentOp} on ${workspacePath}:`,
            error instanceof Error ? error.message : String(error),
          );
          return;
        }
        setIsCloudOffline(false);
        setCloudError('Gagal memuat profil cloud. Pastikan akun Google terverifikasi.');
        handleFirestoreError(error, currentOp, workspacePath);
      }

      if (cancelled) return;

      const kavlingsPath = `users/${uid}/kavlings`;
      const kavlingsQuery = query(
        collection(db, kavlingsPath),
        where('ownerId', '==', uid),
        limit(200),
      );
      unsubKavlings = onSnapshot(
        kavlingsQuery,
        (snapshot) => {
          const nextKavlings: KavlingOwner[] = snapshot.docs.map((d) => {
            const data = d.data();
            return {
              id: d.id,
              kavlingNumber: Number(data.kavlingNumber) || 1,
              kavlingNo: String(data.kavlingNo || ''),
              ownerName: String(data.ownerName || ''),
              phone: String(data.phone || ''),
              totalPrice: Number(data.totalPrice) || 0,
              dpAmount: Number(data.dpAmount) || 0,
              dpDate: String(data.dpDate || ''),
              defaultInstallment: Number(data.defaultInstallment) || 0,
              objectDescription: String(data.objectDescription || DEFAULT_ORG_SETTINGS.defaultObjectDescription),
              status: (data.status as KavlingOwner['status']) || 'aktif',
              notes: String(data.notes || ''),
            };
          });
          setKavlings(nextKavlings);
          if (nextKavlings.length > 0) {
            setCloudNeedsSeed(false);
          }
          setLoadingCloud(false);
          setIsCloudOffline(false);
        },
        (error) => {
          setLoadingCloud(false);
          if (isFirestoreOfflineError(error)) {
            setIsCloudOffline(true);
            setCloudError(
              'Sinkronisasi data kavling tertunda karena koneksi offline. Data lokal tetap ditampilkan.',
            );
            return;
          }
          setCloudError('Gagal menyinkronkan data kavling dari Firestore.');
          handleFirestoreError(error, OperationType.LIST, kavlingsPath);
        },
      );

      const paymentsPath = `users/${uid}/payments`;
      const paymentsQuery = query(
        collection(db, paymentsPath),
        where('ownerId', '==', uid),
        limit(500),
      );
      unsubPayments = onSnapshot(
        paymentsQuery,
        (snapshot) => {
          const nextPayments: PaymentReceipt[] = snapshot.docs.map((d) => {
            const data = d.data();
            return {
              id: d.id,
              kavlingId: String(data.kavlingId || ''),
              kavlingNumber: Number(data.kavlingNumber) || 1,
              kavlingNo: String(data.kavlingNo || ''),
              ownerName: String(data.ownerName || ''),
              paymentType: data.paymentType === 'DP' ? 'DP' : 'ANGSURAN',
              installmentNumber: Number(data.installmentNumber) || 0,
              amount: Number(data.amount) || 0,
              date: String(data.date || '2026-12-17'),
              monthKey: String(data.monthKey || getMonthKeyFromDate(String(data.date || '2026-12-17'))),
              receiptNumber: String(data.receiptNumber || ''),
              terbilang: String(data.terbilang || ''),
              description: String(data.description || ''),
              receiverName: String(data.receiverName || DEFAULT_ORG_SETTINGS.defaultReceiverName),
              receiverTitle: String(data.receiverTitle || DEFAULT_ORG_SETTINGS.defaultReceiverTitle),
              issuePlace: String(data.issuePlace || DEFAULT_ORG_SETTINGS.defaultIssuePlace),
              notes: String(data.notes || ''),
            };
          });
          setPayments(nextPayments);
        },
        (error) => {
          if (isFirestoreOfflineError(error)) {
            setIsCloudOffline(true);
            setCloudError(
              'Sinkronisasi riwayat pembayaran tertunda karena koneksi offline. Data lokal tetap ditampilkan.',
            );
            return;
          }
          setCloudError('Gagal menyinkronkan riwayat pembayaran dari Firestore.');
          handleFirestoreError(error, OperationType.LIST, paymentsPath);
        },
      );
    };

    void initCloud();

    return () => {
      cancelled = true;
      unsubKavlings?.();
      unsubPayments?.();
    };
  }, [authReady, uid, retryNonce]);

  const retryCloudSync = useCallback(() => {
    setRetryNonce((n) => n + 1);
  }, []);

  // Explicit user-triggered cloud seed import (imports initial Kavling-RMD dataset into Firestore)
  const seedCloudWithInitialData = useCallback(async () => {
    if (!uid) return;
    setSyncingCloud(true);
    setCloudError(null);
    try {
      const localSnapshot = loadLocalWorkspace();
      const sourceKavlings = localSnapshot.kavlings.length > 0 ? localSnapshot.kavlings : INITIAL_KAVLINGS;
      const sourcePayments = localSnapshot.payments.length > 0 ? localSnapshot.payments : INITIAL_PAYMENTS;

      // Batch 1: Kavlings (must exist before payments due to Master Gate rule)
      const kavBatch = writeBatch(db);
      for (const k of sourceKavlings) {
        const ref = doc(db, 'users', uid, 'kavlings', k.id);
        kavBatch.set(ref, sanitizeKavlingForFirestore(k, uid, true));
      }
      await kavBatch.commit();

      // Batch 2: Payments
      const payBatch = writeBatch(db);
      for (const p of sourcePayments) {
        const ref = doc(db, 'users', uid, 'payments', p.id);
        payBatch.set(ref, sanitizePaymentForFirestore(p, uid, true));
      }
      payBatch.update(doc(db, 'users', uid), {
        seeded: true,
        updatedAt: serverTimestamp(),
      });
      await payBatch.commit();
      setCloudNeedsSeed(false);
    } catch (error) {
      setCloudError('Gagal mengimpor data awal ke Firebase.');
      handleFirestoreError(error, OperationType.WRITE, `users/${uid}`);
    } finally {
      setSyncingCloud(false);
    }
  }, [uid]);

  const saveKavling = useCallback(
    async (kavling: KavlingOwner, isNew: boolean) => {
      if (!uid) {
        setKavlings((prev) => {
          const exists = prev.some((item) => item.id === kavling.id);
          return exists ? prev.map((item) => (item.id === kavling.id ? kavling : item)) : [...prev, kavling];
        });
        // Keep ownerName/kavlingNo synced in related payments locally
        if (!isNew) {
          setPayments((prev) =>
            prev.map((p) =>
              p.kavlingId === kavling.id
                ? {
                    ...p,
                    ownerName: kavling.ownerName,
                    kavlingNumber: kavling.kavlingNumber,
                    kavlingNo: kavling.kavlingNo,
                  }
                : p,
            ),
          );
        }
        return;
      }

      const path = `users/${uid}/kavlings/${kavling.id}`;
      try {
        const ref = doc(db, 'users', uid, 'kavlings', kavling.id);
        if (isNew) {
          await setDoc(ref, sanitizeKavlingForFirestore(kavling, uid, true));
        } else {
          await updateDoc(ref, sanitizeKavlingForFirestore(kavling, uid, false));
        }
      } catch (error) {
        handleFirestoreError(error, isNew ? OperationType.CREATE : OperationType.UPDATE, path);
      }
    },
    [uid],
  );

  const deleteKavling = useCallback(
    async (kavlingId: string) => {
      if (!uid) {
        setKavlings((prev) => prev.filter((k) => k.id !== kavlingId));
        setPayments((prev) => prev.filter((p) => p.kavlingId !== kavlingId));
        return;
      }

      const path = `users/${uid}/kavlings/${kavlingId}`;
      try {
        const batch = writeBatch(db);
        const relatedPayments = payments.filter((p) => p.kavlingId === kavlingId);
        for (const p of relatedPayments) {
          batch.delete(doc(db, 'users', uid, 'payments', p.id));
        }
        batch.delete(doc(db, 'users', uid, 'kavlings', kavlingId));
        await batch.commit();
      } catch (error) {
        handleFirestoreError(error, OperationType.DELETE, path);
      }
    },
    [uid, payments],
  );

  const savePayment = useCallback(
    async (payment: PaymentReceipt, isNew: boolean) => {
      if (!uid) {
        setPayments((prev) => {
          const exists = prev.some((item) => item.id === payment.id);
          return exists ? prev.map((item) => (item.id === payment.id ? payment : item)) : [...prev, payment];
        });
        return;
      }

      const path = `users/${uid}/payments/${payment.id}`;
      try {
        const ref = doc(db, 'users', uid, 'payments', payment.id);
        if (isNew) {
          await setDoc(ref, sanitizePaymentForFirestore(payment, uid, true));
        } else {
          await updateDoc(ref, sanitizePaymentForFirestore(payment, uid, false));
        }
      } catch (error) {
        handleFirestoreError(error, isNew ? OperationType.CREATE : OperationType.UPDATE, path);
      }
    },
    [uid],
  );

  const deletePayment = useCallback(
    async (paymentId: string) => {
      if (!uid) {
        setPayments((prev) => prev.filter((p) => p.id !== paymentId));
        return;
      }

      const path = `users/${uid}/payments/${paymentId}`;
      try {
        await deleteDoc(doc(db, 'users', uid, 'payments', paymentId));
      } catch (error) {
        handleFirestoreError(error, OperationType.DELETE, path);
      }
    },
    [uid],
  );

  const saveOrgSettings = useCallback(
    async (next: OrgSettings) => {
      setOrgSettings(next);
      if (!uid) return;
      const path = `users/${uid}`;
      try {
        await updateDoc(doc(db, 'users', uid), {
          organizationName: clampString(next.organizationName, 160),
          subOrganizationName: clampString(next.subOrganizationName, 160),
          organizationAddress: clampString(next.organizationAddress, 300),
          defaultObjectDescription: clampString(next.defaultObjectDescription, 400),
          defaultReceiverName: clampString(next.defaultReceiverName, 120),
          defaultReceiverTitle: clampString(next.defaultReceiverTitle, 100),
          defaultIssuePlace: clampString(next.defaultIssuePlace, 100),
          systemCode: clampString(next.systemCode, 80),
          whatsappTemplate: clampString(next.whatsappTemplate, 1500),
          updatedAt: serverTimestamp(),
        });
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, path);
      }
    },
    [uid],
  );

  const resetLocalDemoData = useCallback(() => {
    if (uid) return;
    setOrgSettings(DEFAULT_ORG_SETTINGS);
    setKavlings(INITIAL_KAVLINGS);
    setPayments(INITIAL_PAYMENTS);
    saveLocalWorkspace({
      orgSettings: DEFAULT_ORG_SETTINGS,
      kavlings: INITIAL_KAVLINGS,
      payments: INITIAL_PAYMENTS,
    });
  }, [uid]);

  return {
    user,
    authReady,
    isCloudMode,
    loadingCloud,
    syncingCloud,
    cloudNeedsSeed,
    cloudError,
    isCloudOffline,
    orgSettings,
    kavlings,
    payments,
    retryCloudSync,
    seedCloudWithInitialData,
    saveKavling,
    deleteKavling,
    savePayment,
    deletePayment,
    saveOrgSettings,
    resetLocalDemoData,
  };
}
