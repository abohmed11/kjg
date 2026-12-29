import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import type {
  Booking,
  BookingInput,
  CompanySettings,
  Contract,
  ContractInput,
  Driver,
  FleetContainer,
  Quote,
  QuoteInput,
} from '../types';
import { buildSampleSeedData } from '../utils/seedData';

function makeId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}_${Date.now()}_${rand}`;
}

function clampStr(val: string | undefined | null, maxLen: number): string {
  return String(val ?? '').trim().slice(0, maxLen);
}

function sanitizeDate(val: string | undefined | null): string {
  const s = String(val ?? '').trim();
  return /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : '';
}

function clampNum(val: number | string | undefined | null, min: number, max: number): number {
  const n = Number(val);
  if (!Number.isFinite(n)) return min;
  return Math.min(max, Math.max(min, n));
}

function sanitizeBookingPayload(input: BookingInput) {
  return {
    containerNumber: clampStr(input.containerNumber, 32) || '0',
    containerSize: clampStr(input.containerSize, 40),
    deliveryDate: sanitizeDate(input.deliveryDate) || new Date().toISOString().slice(0, 10),
    requiredDays: Math.round(clampNum(input.requiredDays, 0, 3650)),
    pickupDate: sanitizeDate(input.pickupDate),
    status: input.status,
    amount: clampNum(input.amount, 0, 1000000),
    collected: clampNum(input.collected, 0, 1000000),
    transferDate: sanitizeDate(input.transferDate),
    paymentMethod: input.paymentMethod,
    paymentNote: clampStr(input.paymentNote, 120),
    deliveryDriver: clampStr(input.deliveryDriver, 80),
    deliveryTruck: clampStr(input.deliveryTruck, 40),
    pickupDriver: clampStr(input.pickupDriver, 80),
    pickupTruck: clampStr(input.pickupTruck, 40),
    customerPhone: clampStr(input.customerPhone, 32),
    customerName: clampStr(input.customerName, 120),
    city: clampStr(input.city, 80),
    district: clampStr(input.district, 80),
    landmark: clampStr(input.landmark, 160),
    flagE: clampStr(input.flagE || 'E', 10),
    flagN: clampStr(input.flagN || 'N', 10),
    details: clampStr(input.details, 500),
    receiptNumber: clampStr(input.receiptNumber, 40),
  };
}

// --- Load all owner-scoped collections ---
export async function fetchAllWorkspaceData(ownerId: string) {
  const [bookingsSnap, containersSnap, driversSnap, contractsSnap, quotesSnap, settingsSnap] =
    await Promise.all([
      getDocs(query(collection(db, 'bookings'), where('ownerId', '==', ownerId), limit(500))).catch(
        (err) => handleFirestoreError(err, OperationType.LIST, 'bookings')
      ),
      getDocs(query(collection(db, 'containers'), where('ownerId', '==', ownerId), limit(200))).catch(
        (err) => handleFirestoreError(err, OperationType.LIST, 'containers')
      ),
      getDocs(query(collection(db, 'drivers'), where('ownerId', '==', ownerId), limit(100))).catch(
        (err) => handleFirestoreError(err, OperationType.LIST, 'drivers')
      ),
      getDocs(query(collection(db, 'contracts'), where('ownerId', '==', ownerId), limit(200))).catch(
        (err) => handleFirestoreError(err, OperationType.LIST, 'contracts')
      ),
      getDocs(query(collection(db, 'quotes'), where('ownerId', '==', ownerId), limit(200))).catch(
        (err) => handleFirestoreError(err, OperationType.LIST, 'quotes')
      ),
      getDoc(doc(db, 'settings', ownerId)).catch((err) => {
        console.warn('Settings read skipped:', err);
        return null;
      }),
    ]);

  const bookings = bookingsSnap.docs
    .map((d) => ({ id: d.id, ...(d.data() as Omit<Booking, 'id'>) }))
    .sort((a, b) => (b.deliveryDate || '').localeCompare(a.deliveryDate || ''));

  const containers = containersSnap.docs
    .map((d) => ({ id: d.id, ...(d.data() as Omit<FleetContainer, 'id'>) }))
    .sort((a, b) => a.containerNumber.localeCompare(b.containerNumber, 'en', { numeric: true }));

  const drivers = driversSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Driver, 'id'>) }));

  const contracts = contractsSnap.docs
    .map((d) => ({ id: d.id, ...(d.data() as Omit<Contract, 'id'>) }))
    .sort((a, b) => (b.startDate || '').localeCompare(a.startDate || ''));

  const quotes = quotesSnap.docs
    .map((d) => ({ id: d.id, ...(d.data() as Omit<Quote, 'id'>) }))
    .sort((a, b) => (b.validUntil || '').localeCompare(a.validUntil || ''));

  const settings =
    settingsSnap && settingsSnap.exists()
      ? (settingsSnap.data() as CompanySettings)
      : {
          ownerId,
          companyName: 'مؤسسة إدارة وتأجير الحاويات',
          commercialReg: '',
          taxNumber: '',
          phone: '',
          city: 'الدمام',
          address: '',
          defaultRentalDays: 11,
          defaultContainerPrice: 450,
          defaultTotalContainers: 50,
          vatRate: 15,
        };

  return { bookings, containers, drivers, contracts, quotes, settings };
}

// --- Bookings ---
export async function createBooking(ownerId: string, input: BookingInput): Promise<Booking> {
  const id = makeId('bk');
  const payload = {
    ownerId,
    ...sanitizeBookingPayload(input),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  try {
    await setDoc(doc(db, 'bookings', id), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `bookings/${id}`);
  }
  return { id, ownerId, ...sanitizeBookingPayload(input) };
}

export async function updateBooking(
  id: string,
  ownerId: string,
  input: BookingInput
): Promise<Booking> {
  const clean = sanitizeBookingPayload(input);
  try {
    await updateDoc(doc(db, 'bookings', id), {
      ...clean,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `bookings/${id}`);
  }
  return { id, ownerId, ...clean };
}

export async function quickPickupBooking(
  id: string,
  data: { pickupDate: string; pickupDriver: string; pickupTruck: string }
): Promise<void> {
  try {
    await updateDoc(doc(db, 'bookings', id), {
      pickupDate: sanitizeDate(data.pickupDate),
      pickupDriver: clampStr(data.pickupDriver, 80),
      pickupTruck: clampStr(data.pickupTruck, 40),
      status: 'returned',
      flagE: 'E',
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `bookings/${id}`);
  }
}

export async function quickCollectPayment(
  id: string,
  data: {
    collected: number;
    transferDate: string;
    paymentMethod: Booking['paymentMethod'];
    paymentNote: string;
    receiptNumber: string;
  }
): Promise<void> {
  try {
    await updateDoc(doc(db, 'bookings', id), {
      collected: clampNum(data.collected, 0, 1000000),
      transferDate: sanitizeDate(data.transferDate),
      paymentMethod: data.paymentMethod,
      paymentNote: clampStr(data.paymentNote, 120),
      receiptNumber: clampStr(data.receiptNumber, 40),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `bookings/${id}`);
  }
}

export async function deleteBooking(id: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'bookings', id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `bookings/${id}`);
  }
}

// --- Fleet Containers ---
export async function saveContainer(
  ownerId: string,
  data: { containerNumber: string; size: string; status: FleetContainer['status']; notes?: string },
  existingId?: string
): Promise<FleetContainer> {
  const id = existingId || makeId('cnt');
  const clean = {
    containerNumber: clampStr(data.containerNumber, 32),
    size: clampStr(data.size || '12 ياردة', 40),
    status: data.status,
    notes: clampStr(data.notes, 300),
  };
  try {
    if (existingId) {
      await updateDoc(doc(db, 'containers', id), {
        ...clean,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(doc(db, 'containers', id), {
        ownerId,
        ...clean,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, existingId ? OperationType.UPDATE : OperationType.CREATE, `containers/${id}`);
  }
  return { id, ownerId, ...clean };
}

export async function updateContainerStatus(
  id: string,
  status: FleetContainer['status']
): Promise<void> {
  try {
    await updateDoc(doc(db, 'containers', id), {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `containers/${id}`);
  }
}

export async function deleteContainer(id: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'containers', id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `containers/${id}`);
  }
}

// --- Drivers ---
export async function saveDriver(
  ownerId: string,
  data: { name: string; truckNumber: string; phone?: string; active: boolean },
  existingId?: string
): Promise<Driver> {
  const id = existingId || makeId('drv');
  const clean = {
    name: clampStr(data.name, 80),
    truckNumber: clampStr(data.truckNumber, 40),
    phone: clampStr(data.phone, 32),
    active: Boolean(data.active),
  };
  try {
    if (existingId) {
      await updateDoc(doc(db, 'drivers', id), {
        ...clean,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(doc(db, 'drivers', id), {
        ownerId,
        ...clean,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, existingId ? OperationType.UPDATE : OperationType.CREATE, `drivers/${id}`);
  }
  return { id, ownerId, ...clean };
}

export async function deleteDriver(id: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'drivers', id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `drivers/${id}`);
  }
}

// --- Contracts ---
function sanitizeContractPayload(input: ContractInput) {
  return {
    contractNumber: clampStr(input.contractNumber, 40),
    contractType: input.contractType,
    customerName: clampStr(input.customerName, 140),
    commercialReg: clampStr(input.commercialReg, 40),
    taxNumber: clampStr(input.taxNumber, 40),
    phone: clampStr(input.phone, 32),
    city: clampStr(input.city, 80),
    district: clampStr(input.district, 80),
    containerSize: clampStr(input.containerSize, 40),
    containerCount: Math.round(clampNum(input.containerCount, 1, 1000)),
    tripPrice: clampNum(input.tripPrice, 0, 100000),
    discountPercent: clampNum(input.discountPercent, 0, 100),
    includeVat: Boolean(input.includeVat),
    startDate: sanitizeDate(input.startDate) || new Date().toISOString().slice(0, 10),
    endDate: sanitizeDate(input.endDate) || new Date().toISOString().slice(0, 10),
    status: input.status,
    terms: clampStr(input.terms, 1000),
  };
}

export async function saveContract(
  ownerId: string,
  input: ContractInput,
  existingId?: string
): Promise<Contract> {
  const id = existingId || makeId('ctr');
  const clean = sanitizeContractPayload(input);
  try {
    if (existingId) {
      await updateDoc(doc(db, 'contracts', id), {
        ...clean,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(doc(db, 'contracts', id), {
        ownerId,
        ...clean,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, existingId ? OperationType.UPDATE : OperationType.CREATE, `contracts/${id}`);
  }
  return { id, ownerId, ...clean };
}

export async function deleteContract(id: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'contracts', id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `contracts/${id}`);
  }
}

// --- Quotes ---
function sanitizeQuotePayload(input: QuoteInput) {
  return {
    quoteNumber: clampStr(input.quoteNumber, 40),
    customerName: clampStr(input.customerName, 140),
    phone: clampStr(input.phone, 32),
    city: clampStr(input.city, 80),
    containerSize: clampStr(input.containerSize, 40),
    quantity: Math.round(clampNum(input.quantity, 1, 1000)),
    unitPrice: clampNum(input.unitPrice, 0, 100000),
    discountAmount: clampNum(input.discountAmount, 0, 1000000),
    includeVat: Boolean(input.includeVat),
    validUntil: sanitizeDate(input.validUntil) || new Date().toISOString().slice(0, 10),
    status: input.status,
    notes: clampStr(input.notes, 800),
  };
}

export async function saveQuote(
  ownerId: string,
  input: QuoteInput,
  existingId?: string
): Promise<Quote> {
  const id = existingId || makeId('qt');
  const clean = sanitizeQuotePayload(input);
  try {
    if (existingId) {
      await updateDoc(doc(db, 'quotes', id), {
        ...clean,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(doc(db, 'quotes', id), {
        ownerId,
        ...clean,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, existingId ? OperationType.UPDATE : OperationType.CREATE, `quotes/${id}`);
  }
  return { id, ownerId, ...clean };
}

export async function updateQuoteStatus(id: string, status: Quote['status']): Promise<void> {
  try {
    await updateDoc(doc(db, 'quotes', id), {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `quotes/${id}`);
  }
}

export async function deleteQuote(id: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'quotes', id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `quotes/${id}`);
  }
}

// --- Settings ---
export async function saveCompanySettings(
  ownerId: string,
  settings: Omit<CompanySettings, 'ownerId' | 'updatedAt'>
): Promise<CompanySettings> {
  const clean = {
    ownerId,
    companyName: clampStr(settings.companyName || 'مؤسسة إدارة وتأجير الحاويات', 140),
    commercialReg: clampStr(settings.commercialReg, 40),
    taxNumber: clampStr(settings.taxNumber, 40),
    phone: clampStr(settings.phone, 40),
    city: clampStr(settings.city, 80),
    address: clampStr(settings.address, 240),
    defaultRentalDays: Math.round(clampNum(settings.defaultRentalDays, 1, 365)),
    defaultContainerPrice: clampNum(settings.defaultContainerPrice, 0, 100000),
    defaultTotalContainers: Math.round(clampNum(settings.defaultTotalContainers, 1, 10000)),
    vatRate: clampNum(settings.vatRate, 0, 100),
  };
  try {
    await setDoc(doc(db, 'settings', ownerId), {
      ...clean,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `settings/${ownerId}`);
  }
  return clean;
}

// --- Seed Sample Data (explicit user action only, quota-friendly batch <= 10 docs) ---
export async function seedExcelSampleData(ownerId: string): Promise<void> {
  const sample = buildSampleSeedData();
  const batch = writeBatch(db);
  const prefix = ownerId.slice(0, 10);

  sample.bookings.forEach((bk, idx) => {
    const id = `${prefix}_seed_bk_${idx + 1}`;
    batch.set(doc(db, 'bookings', id), {
      ownerId,
      ...sanitizeBookingPayload(bk),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  });

  sample.drivers.forEach((drv, idx) => {
    const id = `${prefix}_seed_drv_${idx + 1}`;
    batch.set(doc(db, 'drivers', id), {
      ownerId,
      name: drv.name,
      truckNumber: drv.truckNumber,
      phone: drv.phone,
      active: drv.active,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  });

  sample.contracts.forEach((ctr, idx) => {
    const id = `${prefix}_seed_ctr_${idx + 1}`;
    batch.set(doc(db, 'contracts', id), {
      ownerId,
      ...sanitizeContractPayload(ctr),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  });

  sample.quotes.forEach((qt, idx) => {
    const id = `${prefix}_seed_qt_${idx + 1}`;
    batch.set(doc(db, 'quotes', id), {
      ownerId,
      ...sanitizeQuotePayload(qt),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  });

  // Note: We keep seed batch to 12 small docs (7 bookings + 2 drivers + 2 contracts + 1 quote)
  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'batch_seed');
  }
}

export async function generateContainerFleetRange(
  ownerId: string,
  startNum: number,
  count: number,
  size = '12 ياردة'
): Promise<void> {
  const batch = writeBatch(db);
  const safeCount = Math.min(Math.max(1, count), 100);
  for (let i = 0; i < safeCount; i++) {
    const num = String(startNum + i);
    const id = `cnt_${ownerId.slice(0, 6)}_${num}`;
    batch.set(doc(db, 'containers', id), {
      ownerId,
      containerNumber: num,
      size: clampStr(size, 40),
      status: 'available',
      notes: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }
  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'containers_bulk');
  }
}
