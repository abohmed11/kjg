import type {
  Booking,
  CompanySettings,
  Contract,
  Driver,
  FleetContainer,
  Quote,
} from '../types';
import { buildSampleSeedData } from '../utils/seedData';
import { todayISO } from '../utils/calculations';

const STORAGE_KEY = 'container_system_local_v1';

export interface LocalWorkspaceData {
  bookings: Booking[];
  containers: FleetContainer[];
  drivers: Driver[];
  contracts: Contract[];
  quotes: Quote[];
  settings: CompanySettings;
  lastSavedAt: string;
}

export const DEFAULT_LOCAL_SETTINGS: CompanySettings = {
  ownerId: 'local',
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

export function loadLocalWorkspace(): LocalWorkspaceData {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return {
        bookings: [],
        containers: [],
        drivers: [],
        contracts: [],
        quotes: [],
        settings: DEFAULT_LOCAL_SETTINGS,
        lastSavedAt: '',
      };
    }
    const parsed = JSON.parse(raw) as Partial<LocalWorkspaceData>;
    return {
      bookings: Array.isArray(parsed.bookings) ? parsed.bookings : [],
      containers: Array.isArray(parsed.containers) ? parsed.containers : [],
      drivers: Array.isArray(parsed.drivers) ? parsed.drivers : [],
      contracts: Array.isArray(parsed.contracts) ? parsed.contracts : [],
      quotes: Array.isArray(parsed.quotes) ? parsed.quotes : [],
      settings: parsed.settings
        ? { ...DEFAULT_LOCAL_SETTINGS, ...parsed.settings }
        : DEFAULT_LOCAL_SETTINGS,
      lastSavedAt: typeof parsed.lastSavedAt === 'string' ? parsed.lastSavedAt : '',
    };
  } catch {
    return {
      bookings: [],
      containers: [],
      drivers: [],
      contracts: [],
      quotes: [],
      settings: DEFAULT_LOCAL_SETTINGS,
      lastSavedAt: '',
    };
  }
}

export function saveLocalWorkspace(data: Omit<LocalWorkspaceData, 'lastSavedAt'>): string {
  const lastSavedAt = new Date().toISOString();
  const payload: LocalWorkspaceData = {
    ...data,
    lastSavedAt,
  };
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
  return lastSavedAt;
}

export function exportLocalBackupJSON(data: LocalWorkspaceData): void {
  const blob = new Blob([JSON.stringify(data, null, 2)], {
    type: 'application/json;charset=utf-8',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `نسخة_احتياطية_الحاويات_${todayISO()}.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function parseImportedBackupJSON(rawText: string): LocalWorkspaceData {
  const parsed = JSON.parse(rawText) as Partial<LocalWorkspaceData>;
  if (!parsed || typeof parsed !== 'object') {
    throw new Error('ملف النسخة الاحتياطية غير صالح.');
  }
  return {
    bookings: Array.isArray(parsed.bookings) ? parsed.bookings : [],
    containers: Array.isArray(parsed.containers) ? parsed.containers : [],
    drivers: Array.isArray(parsed.drivers) ? parsed.drivers : [],
    contracts: Array.isArray(parsed.contracts) ? parsed.contracts : [],
    quotes: Array.isArray(parsed.quotes) ? parsed.quotes : [],
    settings: parsed.settings
      ? { ...DEFAULT_LOCAL_SETTINGS, ...parsed.settings }
      : DEFAULT_LOCAL_SETTINGS,
    lastSavedAt: new Date().toISOString(),
  };
}

export function makeLocalId(prefix: string): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
}

export function createSeedLocalData(current: LocalWorkspaceData): LocalWorkspaceData {
  const sample = buildSampleSeedData();
  const bookings: Booking[] = sample.bookings.map((bk, idx) => ({
    id: `local_seed_bk_${idx + 1}`,
    ownerId: 'local',
    ...bk,
  }));
  const drivers: Driver[] = sample.drivers.map((drv, idx) => ({
    id: `local_seed_drv_${idx + 1}`,
    ownerId: 'local',
    ...drv,
  }));
  const contracts: Contract[] = sample.contracts.map((ctr, idx) => ({
    id: `local_seed_ctr_${idx + 1}`,
    ownerId: 'local',
    ...ctr,
  }));
  const quotes: Quote[] = sample.quotes.map((qt, idx) => ({
    id: `local_seed_qt_${idx + 1}`,
    ownerId: 'local',
    ...qt,
  }));

  return {
    bookings: [...bookings, ...current.bookings.filter((b) => !b.id.startsWith('local_seed_'))],
    containers: current.containers,
    drivers: [...drivers, ...current.drivers.filter((d) => !d.id.startsWith('local_seed_'))],
    contracts: [...contracts, ...current.contracts.filter((c) => !c.id.startsWith('local_seed_'))],
    quotes: [...quotes, ...current.quotes.filter((q) => !q.id.startsWith('local_seed_'))],
    settings: current.settings,
    lastSavedAt: new Date().toISOString(),
  };
}
