import {
  Timestamp,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';

export type LicenseDuration = '1m' | '3m' | '1y' | 'lifetime';
export type LicenseStatus = 'unused' | 'active' | 'expired' | 'revoked';

export interface ActivatedDevice {
  deviceId: string;
  activatedAt: string;
  lastSeenAt: string;
}

export interface AdminLicenseItem {
  id: string;
  keyHash: string;
  keyMasked: string;
  merchantName: string;
  merchantPhone: string;
  boundDeviceId: string;
  maxDevices: number;
  activatedDevices: ActivatedDevice[];
  activatedDeviceIds: string[];
  lastActivatedDeviceId: string;
  duration: LicenseDuration;
  expiresAt: string | null;
  revoked: boolean;
  status: LicenseStatus;
  notes: string;
  createdAt: string;
}

export interface ActivationLogItem {
  id: string;
  timestamp: string;
  deviceId: string;
  keyMasked: string;
  result: 'success' | 'rejected';
  reason: string;
  merchantName: string;
}

interface FirestoreLicenseDoc {
  keyHash: string;
  keyMasked: string;
  merchantName: string;
  merchantPhone: string;
  boundDeviceId: string;
  maxDevices: number;
  activatedDevices: ActivatedDevice[];
  activatedDeviceIds: string[];
  lastActivatedDeviceId: string;
  duration: LicenseDuration;
  expiresAt: Timestamp | null;
  revoked: boolean;
  notes: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

interface FirestoreActivationDoc {
  deviceId: string;
  licenseHash: string;
  merchantName: string;
  duration: LicenseDuration;
  keyMasked: string;
  activatedAt?: Timestamp;
  lastSeenAt?: Timestamp;
  updatedAt?: Timestamp;
}

interface FirestoreLogDoc {
  deviceId: string;
  keyMasked: string;
  merchantName: string;
  result: 'success' | 'rejected';
  reason: string;
  timestamp?: Timestamp;
}

export const SUPER_ADMIN_EMAIL = 'abo7amdy011@gmail.com';

export function normalizeLicenseKey(raw: string): string {
  return String(raw || '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '');
}

export function isValidDeviceId(val: string): boolean {
  return /^DEV-[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}$/.test(val.trim().toUpperCase());
}

export function maskLicenseKey(raw: string): string {
  const clean = normalizeLicenseKey(raw);
  const last4 = clean.slice(-4) || 'XXXX';
  return `LIC-••••-••••-••••-${last4}`;
}

export async function hashLicenseKey(raw: string): Promise<string> {
  const norm = normalizeLicenseKey(raw);
  const bytes = new TextEncoder().encode(norm);
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
}

export function generateReadableLicenseKey(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const group = () => {
    const arr = new Uint8Array(4);
    crypto.getRandomValues(arr);
    let out = '';
    for (let i = 0; i < 4; i++) {
      out += alphabet[arr[i] % alphabet.length];
    }
    return out;
  };
  return `LIC-${group()}-${group()}-${group()}-${group()}`;
}

function makeLogId(): string {
  const arr = new Uint8Array(6);
  crypto.getRandomValues(arr);
  return `log_${Array.from(arr, (b) => b.toString(16).padStart(2, '0')).join('')}`;
}

function addDurationToDate(base: Date, duration: LicenseDuration): Date | null {
  if (duration === 'lifetime') return null;
  const dt = new Date(base.getTime());
  if (duration === '1m') dt.setUTCMonth(dt.getUTCMonth() + 1);
  else if (duration === '3m') dt.setUTCMonth(dt.getUTCMonth() + 3);
  else if (duration === '1y') dt.setUTCFullYear(dt.getUTCFullYear() + 1);
  return dt;
}

function tsToIso(val?: Timestamp | null): string {
  if (!val) return '';
  return val.toDate().toISOString();
}

function computeStatus(lic: {
  revoked: boolean;
  expiresAt: Timestamp | null;
  activatedDeviceIds: string[];
}): LicenseStatus {
  if (lic.revoked) return 'revoked';
  if (lic.expiresAt && lic.expiresAt.toMillis() < Date.now()) return 'expired';
  if (lic.activatedDeviceIds.length === 0) return 'unused';
  return 'active';
}

function mapLicenseDoc(id: string, d: FirestoreLicenseDoc): AdminLicenseItem {
  return {
    id,
    keyHash: d.keyHash,
    keyMasked: d.keyMasked,
    merchantName: d.merchantName,
    merchantPhone: d.merchantPhone || '',
    boundDeviceId: d.boundDeviceId || '',
    maxDevices: d.maxDevices || 1,
    activatedDevices: Array.isArray(d.activatedDevices) ? d.activatedDevices : [],
    activatedDeviceIds: Array.isArray(d.activatedDeviceIds) ? d.activatedDeviceIds : [],
    lastActivatedDeviceId: d.lastActivatedDeviceId || '',
    duration: d.duration,
    expiresAt: d.expiresAt ? tsToIso(d.expiresAt) : null,
    revoked: Boolean(d.revoked),
    status: computeStatus(d),
    notes: d.notes || '',
    createdAt: tsToIso(d.createdAt),
  };
}

async function appendLogBestEffort(entry: Omit<FirestoreLogDoc, 'timestamp'>): Promise<void> {
  try {
    await setDoc(doc(db, 'activationLogs', makeLogId()), {
      deviceId: entry.deviceId.slice(0, 40) || 'INVALID',
      keyMasked: entry.keyMasked.slice(0, 32),
      merchantName: (entry.merchantName || '').slice(0, 140),
      result: entry.result,
      reason: entry.reason.slice(0, 160),
      timestamp: serverTimestamp(),
    });
  } catch {
    // Non-blocking audit log write
  }
}

// --- Super Admin Cloud Operations (restricted by Firestore Rules to verified owner email) ---
export async function listLicensesAndLogs(): Promise<{
  licenses: AdminLicenseItem[];
  logs: ActivationLogItem[];
}> {
  const [licSnap, logSnap] = await Promise.all([
    getDocs(query(collection(db, 'licenses'), orderBy('createdAt', 'desc'), limit(200))).catch(
      (err) => handleFirestoreError(err, OperationType.LIST, 'licenses')
    ),
    getDocs(query(collection(db, 'activationLogs'), orderBy('timestamp', 'desc'), limit(200))).catch(
      (err) => handleFirestoreError(err, OperationType.LIST, 'activationLogs')
    ),
  ]);

  const licenses = licSnap.docs.map((snap) =>
    mapLicenseDoc(snap.id, snap.data() as FirestoreLicenseDoc)
  );
  const logs: ActivationLogItem[] = logSnap.docs.map((snap) => {
    const d = snap.data() as FirestoreLogDoc;
    return {
      id: snap.id,
      timestamp: tsToIso(d.timestamp),
      deviceId: d.deviceId,
      keyMasked: d.keyMasked,
      merchantName: d.merchantName || '',
      result: d.result,
      reason: d.reason,
    };
  });

  return { licenses, logs };
}

export async function createCloudLicense(input: {
  merchantName: string;
  merchantPhone: string;
  boundDeviceId: string;
  duration: LicenseDuration;
  maxDevices: number;
  notes: string;
}): Promise<{ plainKeyOnce: string; license: AdminLicenseItem }> {
  const merchantName = input.merchantName.trim().slice(0, 140);
  const merchantPhone = input.merchantPhone.trim().slice(0, 32);
  const boundDeviceId = input.boundDeviceId.trim().toUpperCase();
  const maxDevices = Math.min(20, Math.max(1, Math.round(Number(input.maxDevices) || 1)));
  const notes = input.notes.trim().slice(0, 300);

  if (!merchantName) {
    throw new Error('يرجى إدخال اسم المحل أو التاجر.');
  }
  if (boundDeviceId && !isValidDeviceId(boundDeviceId)) {
    throw new Error('صيغة الـ Device ID غير صحيحة. يجب أن تكون مثل: DEV-XXXX-XXXX-XXXX');
  }

  const plainKeyOnce = generateReadableLicenseKey();
  const keyHash = await hashLicenseKey(plainKeyOnce);
  const keyMasked = maskLicenseKey(plainKeyOnce);
  const expiresDate = addDurationToDate(new Date(), input.duration);
  const expiresAt = expiresDate ? Timestamp.fromDate(expiresDate) : null;

  const docRef = doc(db, 'licenses', keyHash);
  try {
    await setDoc(docRef, {
      keyHash,
      keyMasked,
      merchantName,
      merchantPhone,
      boundDeviceId,
      maxDevices,
      activatedDevices: [],
      activatedDeviceIds: [],
      lastActivatedDeviceId: '',
      duration: input.duration,
      expiresAt,
      revoked: false,
      notes,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `licenses/${keyHash}`);
  }

  const license: AdminLicenseItem = {
    id: keyHash,
    keyHash,
    keyMasked,
    merchantName,
    merchantPhone,
    boundDeviceId,
    maxDevices,
    activatedDevices: [],
    activatedDeviceIds: [],
    lastActivatedDeviceId: '',
    duration: input.duration,
    expiresAt: expiresDate ? expiresDate.toISOString() : null,
    revoked: false,
    status: 'unused',
    notes,
    createdAt: new Date().toISOString(),
  };

  return { plainKeyOnce, license };
}

export async function setCloudLicenseRevoked(keyHash: string, revoked: boolean): Promise<void> {
  const path = `licenses/${keyHash}`;
  try {
    await updateDoc(doc(db, 'licenses', keyHash), {
      revoked,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function extendCloudLicense(
  lic: AdminLicenseItem,
  duration: LicenseDuration
): Promise<void> {
  const now = Date.now();
  const base =
    lic.expiresAt && new Date(lic.expiresAt).getTime() > now
      ? new Date(lic.expiresAt)
      : new Date(now);
  const nextExpiry = addDurationToDate(base, duration);
  const path = `licenses/${lic.keyHash}`;
  try {
    await updateDoc(doc(db, 'licenses', lic.keyHash), {
      duration,
      expiresAt: nextExpiry ? Timestamp.fromDate(nextExpiry) : null,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function deleteCloudLicense(lic: AdminLicenseItem): Promise<void> {
  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, 'licenses', lic.keyHash));
    for (const devId of lic.activatedDeviceIds) {
      if (isValidDeviceId(devId)) {
        batch.delete(doc(db, 'deviceActivations', devId));
      }
    }
    await batch.commit();
  } catch {
    try {
      await deleteDoc(doc(db, 'licenses', lic.keyHash));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `licenses/${lic.keyHash}`);
    }
  }
}

// --- Public Device Activation & Real-Time Heartbeat ---
export async function activateLicenseOnDevice(
  rawKey: string,
  rawDeviceId: string
): Promise<{ ok: boolean; error?: string; expiresAt?: string | null }> {
  const deviceId = rawDeviceId.trim().toUpperCase();
  const cleanKey = rawKey.trim();

  if (!isValidDeviceId(deviceId)) {
    await appendLogBestEffort({
      deviceId: deviceId || 'INVALID',
      keyMasked: maskLicenseKey(cleanKey),
      merchantName: '',
      result: 'rejected',
      reason: 'بصمة جهاز غير صالحة',
    });
    return { ok: false, error: 'بصمة الجهاز غير صالحة.' };
  }

  if (!cleanKey) {
    return { ok: false, error: 'يرجى إدخال كود التفعيل.' };
  }

  const keyHash = await hashLicenseKey(cleanKey);
  const licRef = doc(db, 'licenses', keyHash);
  const snap = await getDoc(licRef);

  if (!snap.exists()) {
    await appendLogBestEffort({
      deviceId,
      keyMasked: maskLicenseKey(cleanKey),
      merchantName: '',
      result: 'rejected',
      reason: 'كود التفعيل غير صحيح أو غير موجود',
    });
    return { ok: false, error: 'كود التفعيل غير صحيح. تأكد من إدخال الكود بدقة.' };
  }

  const lic = snap.data() as FirestoreLicenseDoc;

  if (lic.revoked) {
    await appendLogBestEffort({
      deviceId,
      keyMasked: lic.keyMasked,
      merchantName: lic.merchantName,
      result: 'rejected',
      reason: 'الكود ملغي من المشرف العام',
    });
    return {
      ok: false,
      error: 'تم إلغاء كود التفعيل هذا من الإدارة. يرجى التواصل للحصول على كود جديد.',
    };
  }

  if (lic.expiresAt && lic.expiresAt.toMillis() < Date.now()) {
    await appendLogBestEffort({
      deviceId,
      keyMasked: lic.keyMasked,
      merchantName: lic.merchantName,
      result: 'rejected',
      reason: 'انتهت مدة صلاحية الكود',
    });
    return { ok: false, error: 'انتهت مدة صلاحية كود التفعيل. يرجى تجديد الاشتراك.' };
  }

  if (lic.boundDeviceId && lic.boundDeviceId !== deviceId) {
    await appendLogBestEffort({
      deviceId,
      keyMasked: lic.keyMasked,
      merchantName: lic.merchantName,
      result: 'rejected',
      reason: 'الكود مخصص لجهاز آخر',
    });
    return {
      ok: false,
      error: 'هذا الكود مربوط بجهاز آخر ولا يمكن تفعيله على هذا الجهاز.',
    };
  }

  const existingIds = Array.isArray(lic.activatedDeviceIds) ? lic.activatedDeviceIds : [];
  const existingDevices = Array.isArray(lic.activatedDevices) ? lic.activatedDevices : [];
  const alreadyActivatedHere = existingIds.includes(deviceId);

  if (!alreadyActivatedHere && existingIds.length >= lic.maxDevices) {
    await appendLogBestEffort({
      deviceId,
      keyMasked: lic.keyMasked,
      merchantName: lic.merchantName,
      result: 'rejected',
      reason: `تجاوز الحد الأقصى للأجهزة (${lic.maxDevices})`,
    });
    return {
      ok: false,
      error: `تم استخدام هذا الكود بالفعل على الحد الأقصى المسموح من الأجهزة (${lic.maxDevices}).`,
    };
  }

  const nowIso = new Date().toISOString();
  const activationRef = doc(db, 'deviceActivations', deviceId);
  const logRef = doc(db, 'activationLogs', makeLogId());

  const batch = writeBatch(db);
  if (!alreadyActivatedHere) {
    batch.update(licRef, {
      activatedDevices: [
        ...existingDevices,
        { deviceId, activatedAt: nowIso, lastSeenAt: nowIso },
      ],
      activatedDeviceIds: [...existingIds, deviceId],
      lastActivatedDeviceId: deviceId,
      updatedAt: serverTimestamp(),
    });
  }

  batch.set(activationRef, {
    deviceId,
    licenseHash: keyHash,
    merchantName: lic.merchantName,
    duration: lic.duration,
    keyMasked: lic.keyMasked,
    activatedAt: serverTimestamp(),
    lastSeenAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  batch.set(logRef, {
    deviceId,
    keyMasked: lic.keyMasked,
    merchantName: lic.merchantName,
    result: 'success',
    reason: 'تم التفعيل بنجاح',
    timestamp: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `licenses/${keyHash}`);
  }

  return {
    ok: true,
    expiresAt: lic.expiresAt ? tsToIso(lic.expiresAt) : null,
  };
}

export function subscribeDeviceLicense(
  deviceId: string,
  onStatus: (state: {
    valid: boolean;
    message: string | null;
    expiresAtMs: number | null;
  }) => void
): Unsubscribe {
  const cleanDeviceId = deviceId.trim().toUpperCase();
  if (!isValidDeviceId(cleanDeviceId)) {
    onStatus({ valid: false, message: null, expiresAtMs: null });
    return () => {};
  }

  let unsubLicense: Unsubscribe | null = null;
  let unsubActivation: Unsubscribe | null = null;
  let activeLicenseHash: string | null = null;

  const stopLicense = () => {
    if (unsubLicense) {
      unsubLicense();
      unsubLicense = null;
    }
    activeLicenseHash = null;
  };

  unsubActivation = onSnapshot(
    doc(db, 'deviceActivations', cleanDeviceId),
    (actSnap) => {
      if (!actSnap.exists()) {
        stopLicense();
        onStatus({ valid: false, message: null, expiresAtMs: null });
        return;
      }
      const act = actSnap.data() as FirestoreActivationDoc;
      if (act.licenseHash === activeLicenseHash) return;

      stopLicense();
      activeLicenseHash = act.licenseHash;
      unsubLicense = onSnapshot(
        doc(db, 'licenses', act.licenseHash),
        (licSnap) => {
          if (!licSnap.exists()) {
            onStatus({
              valid: false,
              message: 'تم حذف أو إلغاء ترخيص هذا الجهاز من الإدارة. يرجى إدخال كود تفعيل جديد.',
              expiresAtMs: null,
            });
            return;
          }
          const lic = licSnap.data() as FirestoreLicenseDoc;
          if (lic.revoked) {
            onStatus({
              valid: false,
              message: 'تم إلغاء ترخيص هذا الجهاز من الإدارة. يرجى إدخال كود تفعيل جديد.',
              expiresAtMs: null,
            });
            return;
          }
          const expiresAtMs = lic.expiresAt ? lic.expiresAt.toMillis() : null;
          if (expiresAtMs !== null && expiresAtMs < Date.now()) {
            onStatus({
              valid: false,
              message: 'انتهت مدة الترخيص لهذا الجهاز. يرجى التجديد وإدخال كود تفعيل جديد.',
              expiresAtMs,
            });
            return;
          }
          if (!Array.isArray(lic.activatedDeviceIds) || !lic.activatedDeviceIds.includes(cleanDeviceId)) {
            onStatus({
              valid: false,
              message: 'هذا الجهاز غير مرتبط بهذا الترخيص. يرجى إدخال كود تفعيل جديد.',
              expiresAtMs: null,
            });
            return;
          }
          onStatus({ valid: true, message: null, expiresAtMs });
        },
        () => {
          onStatus({ valid: false, message: null, expiresAtMs: null });
        }
      );
    },
    () => {
      onStatus({ valid: false, message: null, expiresAtMs: null });
    }
  );

  return () => {
    stopLicense();
    if (unsubActivation) unsubActivation();
  };
}
