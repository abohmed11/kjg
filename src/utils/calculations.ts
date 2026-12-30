import type { Booking, ComputedBooking, FleetContainer } from '../types';

export const ARABIC_DAYS = [
  'الأحد',
  'الإثنين',
  'الثلاثاء',
  'الأربعاء',
  'الخميس',
  'الجمعة',
  'السبت',
];

export const PAYMENT_METHOD_LABELS: Record<string, string> = {
  transfer: 'تحويل',
  cash: 'كاش',
  pending: 'غير محدد',
  contract: 'عقد آجل',
};

export const STATUS_LABELS: Record<string, string> = {
  out: 'خارج',
  returned: 'راجع',
  scheduled: 'مجدول',
};

export const CONTAINER_STATUS_LABELS: Record<string, string> = {
  available: 'متوفر',
  out: 'غير متوفر',
  maintenance: 'صيانة',
};

export const QUOTE_STATUS_LABELS: Record<string, string> = {
  draft: 'مسودة',
  sent: 'مُرسل',
  accepted: 'مقبول',
  rejected: 'مرفوض',
};

export const CONTRACT_STATUS_LABELS: Record<string, string> = {
  active: 'ساري',
  expired: 'منتهي',
  cancelled: 'ملغي',
};

export function todayISO(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function addDaysISO(dateStr: string, days: number): string {
  if (!dateStr || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return '';
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  dt.setUTCDate(dt.getUTCDate() + days);
  const yy = dt.getUTCFullYear();
  const mm = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(dt.getUTCDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}

export function diffDaysISO(fromDateStr: string, toDateStr: string): number {
  if (
    !fromDateStr ||
    !toDateStr ||
    !/^\d{4}-\d{2}-\d{2}$/.test(fromDateStr) ||
    !/^\d{4}-\d{2}-\d{2}$/.test(toDateStr)
  ) {
    return 0;
  }
  const [y1, m1, d1] = fromDateStr.split('-').map(Number);
  const [y2, m2, d2] = toDateStr.split('-').map(Number);
  const t1 = Date.UTC(y1, m1 - 1, d1);
  const t2 = Date.UTC(y2, m2 - 1, d2);
  return Math.round((t2 - t1) / 86400000);
}

export function formatShortDate(dateStr?: string): string {
  if (!dateStr || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return '—';
  const [, m, d] = dateStr.split('-');
  return `${Number(m)}/${Number(d)}`;
}

export function formatDisplayDate(dateStr?: string): string {
  if (!dateStr || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return '—';
  const [y, m, d] = dateStr.split('-');
  return `${d}/${m}/${y}`;
}

/**
 * Converts Arabic-Indic (٠-٩) and Persian (۰-۹) digits to Western English digits (0-9)
 * and normalizes Arabic decimal separator (٫) to a dot (.).
 */
export function toEnglishDigits(value: string): string {
  return String(value ?? '')
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
    .replace(/٫/g, '.');
}

export function sanitizeIntInput(value: string): string {
  return toEnglishDigits(value).replace(/[^\d]/g, '');
}

export function sanitizeDecimalInput(value: string): string {
  const normalized = toEnglishDigits(value).replace(/،/g, '.').replace(/[^0-9.]/g, '');
  const dotIdx = normalized.indexOf('.');
  if (dotIdx === -1) return normalized;
  const intPart = normalized.slice(0, dotIdx);
  const decPart = normalized.slice(dotIdx + 1).replace(/\./g, '').slice(0, 2);
  return `${intPart}.${decPart}`;
}

export function sanitizePhoneInput(value: string): string {
  const normalized = toEnglishDigits(value);
  const hasPlus = normalized.trim().startsWith('+');
  const digits = normalized.replace(/[^\d]/g, '');
  return hasPlus ? `+${digits}` : digits;
}

export function parseSafeNumber(value: string | number | null | undefined, min = 0): number {
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) return min;
    return Math.max(min, Math.round(value * 100) / 100);
  }
  const cleaned = sanitizeDecimalInput(String(value ?? ''));
  if (!cleaned) return min;
  const parsed = Number(cleaned);
  if (!Number.isFinite(parsed)) return min;
  return Math.max(min, Math.round(parsed * 100) / 100);
}

export function formatNumberInput(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '';
  return String(value);
}

export function roundMoney(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round(value * 100) / 100;
}

export function formatCurrency(value: number): string {
  return `${roundMoney(value || 0).toLocaleString('en-US', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  })} ر.س`;
}

export function formatPlainNumber(value: number): string {
  return roundMoney(value || 0).toLocaleString('en-US', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  });
}

export function computeBooking(booking: Booking, refDate = todayISO()): ComputedBooking {
  const safeRequiredDays = Math.max(0, Math.floor(parseSafeNumber(booking.requiredDays, 0)));
  const safeAmount = parseSafeNumber(booking.amount, 0);
  const safeCollected = parseSafeNumber(booking.collected, 0);

  const calculatedPickupDate = addDaysISO(booking.deliveryDate, safeRequiredDays);
  const hasActualPickup = Boolean(booking.pickupDate && booking.pickupDate.length === 10);
  const actualDays = hasActualPickup
    ? Math.max(0, diffDaysISO(booking.deliveryDate, booking.pickupDate!))
    : booking.status === 'out'
    ? Math.max(0, diffDaysISO(booking.deliveryDate, refDate))
    : null;

  // Matches Excel: negative = days remaining until calculated pickup date, positive = overdue delay days
  const delayDays = calculatedPickupDate
    ? diffDaysISO(calculatedPickupDate, hasActualPickup ? booking.pickupDate! : refDate)
    : 0;

  const unpaidAmount = roundMoney(Math.max(0, safeAmount - safeCollected));
  const needsPickupAlert = booking.status === 'out' && delayDays >= 0;

  return {
    ...booking,
    requiredDays: safeRequiredDays,
    amount: safeAmount,
    collected: safeCollected,
    calculatedPickupDate,
    actualDays,
    delayDays,
    unpaidAmount,
    needsPickupAlert,
  };
}

export interface DayScheduleCell {
  iso: string;
  shortLabel: string;
  weekday: string;
  dayTag: string | null; // 'اليوم' | 'بكرا' | null
  scheduledCount: number; // Pickups due (out & calculatedPickupDate === iso)
  deliveryCount: number; // Deliveries scheduled/set on iso
  isToday: boolean;
  isTomorrow: boolean;
}

export function buildRollingSchedule(
  bookings: ComputedBooking[],
  startDate = todayISO(),
  daysCount = 12
): DayScheduleCell[] {
  const cells: DayScheduleCell[] = [];
  for (let i = 0; i < daysCount; i++) {
    const iso = addDaysISO(startDate, i);
    const [y, m, d] = iso.split('-').map(Number);
    const weekday = ARABIC_DAYS[new Date(Date.UTC(y, m - 1, d)).getUTCDay()];
    const scheduledCount = bookings.filter(
      (b) => b.status === 'out' && b.calculatedPickupDate === iso
    ).length;
    const deliveryCount = bookings.filter(
      (b) => b.status !== 'returned' && b.deliveryDate === iso
    ).length;
    cells.push({
      iso,
      shortLabel: `${m}/${d}`,
      weekday,
      dayTag: i === 0 ? 'اليوم' : i === 1 ? 'بكرا' : null,
      scheduledCount,
      deliveryCount,
      isToday: i === 0,
      isTomorrow: i === 1,
    });
  }
  return cells;
}

export interface OperationalAlerts {
  todayIso: string;
  tomorrowIso: string;
  tomorrowWeekday: string;
  overduePickups: ComputedBooking[];
  dueTodayPickups: ComputedBooking[];
  dueTomorrowPickups: ComputedBooking[];
  expiringSoonPickups: ComputedBooking[]; // 2 to 3 days remaining
  deliveriesToday: ComputedBooking[];
  deliveriesTomorrow: ComputedBooking[];
}

export function buildOperationalAlerts(
  bookings: ComputedBooking[],
  refDate = todayISO()
): OperationalAlerts {
  const tomorrowIso = addDaysISO(refDate, 1);
  const [ty, tm, td] = tomorrowIso.split('-').map(Number);
  const tomorrowWeekday = ARABIC_DAYS[new Date(Date.UTC(ty, tm - 1, td)).getUTCDay()];

  const overduePickups = bookings
    .filter((b) => b.status === 'out' && b.calculatedPickupDate && b.calculatedPickupDate < refDate)
    .sort((a, b) => b.delayDays - a.delayDays);

  const dueTodayPickups = bookings.filter(
    (b) => b.status === 'out' && b.calculatedPickupDate === refDate
  );

  const dueTomorrowPickups = bookings.filter(
    (b) => b.status === 'out' && b.calculatedPickupDate === tomorrowIso
  );

  const expiringSoonPickups = bookings
    .filter((b) => {
      if (b.status !== 'out' || !b.calculatedPickupDate) return false;
      const diff = diffDaysISO(refDate, b.calculatedPickupDate);
      return diff >= 2 && diff <= 3;
    })
    .sort((a, b) => a.calculatedPickupDate.localeCompare(b.calculatedPickupDate));

  const deliveriesToday = bookings.filter(
    (b) => b.status !== 'returned' && b.deliveryDate === refDate
  );

  const deliveriesTomorrow = bookings.filter(
    (b) => b.status !== 'returned' && b.deliveryDate === tomorrowIso
  );

  return {
    todayIso: refDate,
    tomorrowIso,
    tomorrowWeekday,
    overduePickups,
    dueTodayPickups,
    dueTomorrowPickups,
    expiringSoonPickups,
    deliveriesToday,
    deliveriesTomorrow,
  };
}

export function formatLiveArabicClock(now: Date): {
  weekday: string;
  dateText: string;
  timeText: string;
  isoDate: string;
} {
  const weekday = ARABIC_DAYS[now.getDay()];
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  const dateText = `${d}/${m}/${y}`;

  const hours24 = now.getHours();
  const period = hours24 >= 12 ? 'م' : 'ص';
  const hours12 = hours24 % 12 || 12;
  const hh = String(hours12).padStart(2, '0');
  const mm = String(now.getMinutes()).padStart(2, '0');
  const ss = String(now.getSeconds()).padStart(2, '0');
  const timeText = `${hh}:${mm}:${ss} ${period}`;

  return {
    weekday,
    dateText,
    timeText,
    isoDate: `${y}-${m}-${d}`,
  };
}

export interface FleetStats {
  total: number;
  available: number;
  out: number;
  maintenance: number;
}

export function computeFleetStats(
  containers: FleetContainer[],
  bookings: ComputedBooking[],
  fallbackTotal = 50
): FleetStats {
  if (containers.length > 0) {
    const total = containers.length;
    const maintenance = containers.filter((c) => c.status === 'maintenance').length;
    const outNumbers = new Set(
      bookings.filter((b) => b.status === 'out').map((b) => b.containerNumber.trim())
    );
    const out = containers.filter(
      (c) => c.status === 'out' || (c.status !== 'maintenance' && outNumbers.has(c.containerNumber.trim()))
    ).length;
    const available = Math.max(0, total - out - maintenance);
    return { total, available, out, maintenance };
  }
  const activeOut = new Set(
    bookings.filter((b) => b.status === 'out').map((b) => b.containerNumber.trim())
  ).size;
  const total = Math.max(fallbackTotal, activeOut);
  return {
    total,
    available: Math.max(0, total - activeOut),
    out: activeOut,
    maintenance: 0,
  };
}

function escapeCsvCell(val: string | number | null | undefined): string {
  const s = String(val ?? '');
  if (/[",\n\r]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export function exportBookingsToExcelCSV(bookings: ComputedBooking[], filename = 'سجل_الحاويات'): void {
  const headers = [
    'رقم الحاوية',
    'تاريخ التوصيل',
    'الأيام المطلوبة',
    'تاريخ التفريغ حسابياً',
    'تاريخ التفريغ',
    'عدد الأيام',
    'أيام التأخير',
    'خارج/راجع',
    'المبلغ',
    'تحصيل',
    'تاريخ التحويل',
    'ملاحظة',
    'مبلغ لم يسدد',
    'سائق توصيل',
    'شاحنة توصيل',
    'سائق تفريغ',
    'شاحنة تفريغ',
    'رقم الجوال',
    'اسم العميل',
    'المدينة',
    'الحي',
    'معلم واضح',
    'E',
    'N',
    'تفاصيل',
    'يجب تفريغ',
  ];

  const rows = bookings.map((b) => [
    b.containerNumber,
    formatDisplayDate(b.deliveryDate),
    b.requiredDays,
    formatDisplayDate(b.calculatedPickupDate),
    b.pickupDate ? formatDisplayDate(b.pickupDate) : '',
    b.actualDays ?? '',
    b.delayDays,
    STATUS_LABELS[b.status] || b.status,
    b.amount,
    b.collected,
    b.transferDate ? formatDisplayDate(b.transferDate) : '',
    b.paymentNote || PAYMENT_METHOD_LABELS[b.paymentMethod] || '',
    b.unpaidAmount,
    b.deliveryDriver || '',
    b.deliveryTruck || '',
    b.pickupDriver || '',
    b.pickupTruck || '',
    b.customerPhone || '',
    b.customerName || '',
    b.city || '',
    b.district || '',
    b.landmark || '',
    b.flagE || '',
    b.flagN || '',
    b.details || '',
    b.needsPickupAlert ? 'يجب التفريغ' : 'طبيعي',
  ]);

  exportRowsToExcelCSV(headers, rows, `${filename}_${todayISO()}`);
}

export function exportRowsToExcelCSV(
  headers: string[],
  rows: Array<Array<string | number | null | undefined>>,
  filename: string
): void {
  const csvLines = [headers, ...rows].map((row) => row.map(escapeCsvCell).join(',')).join('\r\n');
  // UTF-8 BOM ensures Arabic displays properly in Microsoft Excel
  const blob = new Blob(['\uFEFF' + csvLines], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `${filename}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

/**
 * Returns the date a collected payment should be attributed to.
 * Prefers explicit transferDate; if missing while money was collected, falls back to deliveryDate
 * so no collected funds ever disappear from daily reports.
 */
export function effectivePaymentDate(b: ComputedBooking): { date: string; isFallback: boolean } {
  if (b.collected <= 0) return { date: '', isFallback: false };
  if (b.transferDate && b.transferDate.length === 10) {
    return { date: b.transferDate, isFallback: false };
  }
  if (b.deliveryDate && b.deliveryDate.length === 10) {
    return { date: b.deliveryDate, isFallback: true };
  }
  return { date: '', isFallback: false };
}

export interface DailyReportRow {
  booking: ComputedBooking;
  isDelivery: boolean;
  isPickup: boolean;
  isCollection: boolean;
  collectedUsedFallbackDate: boolean;
  movementLabels: string[];
  driverLabel: string;
}

export interface DailyReportSummary {
  date: string;
  rows: DailyReportRow[];
  deliveredCount: number;
  pickedUpCount: number;
  collectionCount: number;
  cashCollected: number;
  transferCollected: number;
  contractCollected: number;
  otherCollected: number;
  totalCollected: number;
  totalAmountForMovements: number;
  totalUnpaidForMovements: number;
  usedFallbackCount: number;
}

export function summarizeDailyReport(
  bookings: ComputedBooking[],
  date: string
): DailyReportSummary {
  const rows: DailyReportRow[] = [];
  let deliveredCount = 0;
  let pickedUpCount = 0;
  let collectionCount = 0;
  let cashCollected = 0;
  let transferCollected = 0;
  let contractCollected = 0;
  let otherCollected = 0;
  let totalAmountForMovements = 0;
  let totalUnpaidForMovements = 0;
  let usedFallbackCount = 0;

  for (const b of bookings) {
    const isDelivery = b.deliveryDate === date;
    const isPickup = b.pickupDate === date;
    const payInfo = effectivePaymentDate(b);
    const isCollection = payInfo.date === date && b.collected > 0;

    if (!isDelivery && !isPickup && !isCollection) continue;

    const movementLabels: string[] = [];
    if (isDelivery) {
      movementLabels.push('توصيل');
      deliveredCount += 1;
    }
    if (isPickup) {
      movementLabels.push('تفريغ');
      pickedUpCount += 1;
    }
    if (isCollection) {
      movementLabels.push('تحصيل');
      collectionCount += 1;
      if (payInfo.isFallback) usedFallbackCount += 1;
      if (b.paymentMethod === 'cash') cashCollected = roundMoney(cashCollected + b.collected);
      else if (b.paymentMethod === 'transfer') transferCollected = roundMoney(transferCollected + b.collected);
      else if (b.paymentMethod === 'contract') contractCollected = roundMoney(contractCollected + b.collected);
      else otherCollected = roundMoney(otherCollected + b.collected);
    }

    totalAmountForMovements = roundMoney(totalAmountForMovements + b.amount);
    totalUnpaidForMovements = roundMoney(totalUnpaidForMovements + b.unpaidAmount);

    const driverParts: string[] = [];
    if (isDelivery && b.deliveryDriver) driverParts.push(`توصيل: ${b.deliveryDriver}`);
    if (isPickup && b.pickupDriver) driverParts.push(`تفريغ: ${b.pickupDriver}`);
    if (driverParts.length === 0) {
      const fallback = b.pickupDriver || b.deliveryDriver;
      if (fallback) driverParts.push(fallback);
    }

    rows.push({
      booking: b,
      isDelivery,
      isPickup,
      isCollection,
      collectedUsedFallbackDate: isCollection && payInfo.isFallback,
      movementLabels,
      driverLabel: driverParts.join(' · ') || '—',
    });
  }

  const totalCollected = roundMoney(
    cashCollected + transferCollected + contractCollected + otherCollected
  );

  return {
    date,
    rows,
    deliveredCount,
    pickedUpCount,
    collectionCount,
    cashCollected,
    transferCollected,
    contractCollected,
    otherCollected,
    totalCollected,
    totalAmountForMovements,
    totalUnpaidForMovements,
    usedFallbackCount,
  };
}

export interface PaymentMethodSummaryRow {
  method: string;
  label: string;
  count: number;
  amount: number;
  collected: number;
  unpaid: number;
  sharePercent: number;
}

export interface DistrictSummaryRow {
  district: string;
  count: number;
  amount: number;
  collected: number;
  unpaid: number;
  collectionPercent: number;
}

export interface DriverSummaryRow {
  name: string;
  deliveries: number;
  pickups: number;
  total: number;
}

export interface FullReportSummary {
  totalBookings: number;
  totalAmount: number;
  totalCollected: number;
  totalUnpaid: number;
  collectionPercent: number;
  activeOut: number;
  returned: number;
  scheduled: number;
  overdue: number;
  paymentMethods: PaymentMethodSummaryRow[];
  districts: DistrictSummaryRow[];
  drivers: DriverSummaryRow[];
  driverTotals: { deliveries: number; pickups: number; total: number };
  unpaidBookings: ComputedBooking[];
}

export function summarizeFullReport(bookings: ComputedBooking[]): FullReportSummary {
  const totalBookings = bookings.length;
  const totalAmount = roundMoney(bookings.reduce((s, b) => s + b.amount, 0));
  const totalCollected = roundMoney(bookings.reduce((s, b) => s + b.collected, 0));
  const totalUnpaid = roundMoney(bookings.reduce((s, b) => s + b.unpaidAmount, 0));
  const collectionPercent =
    totalAmount > 0 ? roundMoney(Math.min(100, (totalCollected / totalAmount) * 100)) : 0;

  const activeOut = bookings.filter((b) => b.status === 'out').length;
  const returned = bookings.filter((b) => b.status === 'returned').length;
  const scheduled = bookings.filter((b) => b.status === 'scheduled').length;
  const overdue = bookings.filter((b) => b.needsPickupAlert).length;

  // Payment methods breakdown
  const pmKeys: Array<'cash' | 'transfer' | 'contract' | 'pending'> = [
    'cash',
    'transfer',
    'contract',
    'pending',
  ];
  const paymentMethods: PaymentMethodSummaryRow[] = pmKeys.map((method) => {
    const group = bookings.filter((b) => (b.paymentMethod || 'pending') === method);
    const amount = roundMoney(group.reduce((s, b) => s + b.amount, 0));
    const collected = roundMoney(group.reduce((s, b) => s + b.collected, 0));
    const unpaid = roundMoney(group.reduce((s, b) => s + b.unpaidAmount, 0));
    const sharePercent =
      totalCollected > 0 ? roundMoney((collected / totalCollected) * 100) : 0;
    return {
      method,
      label: PAYMENT_METHOD_LABELS[method] || method,
      count: group.length,
      amount,
      collected,
      unpaid,
      sharePercent,
    };
  });

  // Districts summary (replaces BarChart!)
  const districtMap = new Map<string, { count: number; amount: number; collected: number; unpaid: number }>();
  for (const b of bookings) {
    const key = b.district?.trim() || 'غير محدد';
    const curr = districtMap.get(key) || { count: 0, amount: 0, collected: 0, unpaid: 0 };
    curr.count += 1;
    curr.amount = roundMoney(curr.amount + b.amount);
    curr.collected = roundMoney(curr.collected + b.collected);
    curr.unpaid = roundMoney(curr.unpaid + b.unpaidAmount);
    districtMap.set(key, curr);
  }
  const districts: DistrictSummaryRow[] = Array.from(districtMap.entries())
    .map(([district, val]) => ({
      district,
      ...val,
      collectionPercent:
        val.amount > 0 ? roundMoney(Math.min(100, (val.collected / val.amount) * 100)) : 0,
    }))
    .sort((a, b) => b.amount - a.amount);

  // Drivers summary
  const driverMap = new Map<string, { deliveries: number; pickups: number }>();
  for (const b of bookings) {
    const delDriver = b.deliveryDriver?.trim();
    if (delDriver) {
      const curr = driverMap.get(delDriver) || { deliveries: 0, pickups: 0 };
      curr.deliveries += 1;
      driverMap.set(delDriver, curr);
    }
    const pickDriver = b.pickupDriver?.trim();
    if (pickDriver) {
      const curr = driverMap.get(pickDriver) || { deliveries: 0, pickups: 0 };
      curr.pickups += 1;
      driverMap.set(pickDriver, curr);
    }
  }
  const drivers: DriverSummaryRow[] = Array.from(driverMap.entries())
    .map(([name, val]) => ({ name, ...val, total: val.deliveries + val.pickups }))
    .sort((a, b) => b.total - a.total);

  const driverTotals = drivers.reduce(
    (acc, d) => ({
      deliveries: acc.deliveries + d.deliveries,
      pickups: acc.pickups + d.pickups,
      total: acc.total + d.total,
    }),
    { deliveries: 0, pickups: 0, total: 0 }
  );

  // Unpaid bookings sorted highest unpaid first
  const unpaidBookings = bookings
    .filter((b) => b.unpaidAmount > 0)
    .sort((a, b) => b.unpaidAmount - a.unpaidAmount);

  return {
    totalBookings,
    totalAmount,
    totalCollected,
    totalUnpaid,
    collectionPercent,
    activeOut,
    returned,
    scheduled,
    overdue,
    paymentMethods,
    districts,
    drivers,
    driverTotals,
    unpaidBookings,
  };
}

export const ARABIC_MONTHS = [
  'يناير',
  'فبراير',
  'مارس',
  'أبريل',
  'مايو',
  'يونيو',
  'يوليو',
  'أغسطس',
  'سبتمبر',
  'أكتوبر',
  'نوفمبر',
  'ديسمبر',
];

export interface MonthlyCollectionRow {
  monthIndex: number; // 1..12
  monthKey: string; // YYYY-MM
  monthName: string;
  issuedCount: number; // عدد الإيصالات المصدرة للتحصيل (Col O)
  issuedValue: number; // قيمة الإيصالات المصدرة (Col P)
  collectedCount: number; // عدد الإيصالات المحصلة (Col Q)
  collectedValue: number; // قيمة التحصيل (Col R)
  unpaidCount: number; // عدد الإيصالات غير المحصلة (Col S)
  unpaidValue: number; // قيمة المبالغ المتبقية غير المحصلة
  isCurrentMonth: boolean;
}

export interface MonthlyCollectionSummary {
  year: number;
  rows: MonthlyCollectionRow[];
  totals: {
    issuedCount: number;
    issuedValue: number;
    collectedCount: number;
    collectedValue: number;
    unpaidCount: number;
    unpaidValue: number;
  };
}

/**
 * Matches the user's blue Excel monthly collection sheet (Cols O, P, Q, R, S).
 * - issuedCount: total bookings with deliveryDate in YYYY-MM
 * - issuedValue: total amount of those bookings
 * - collectedCount: bookings in that month with collected > 0 (full or partial, matching Excel screenshot)
 * - collectedValue: sum of collected amounts for those bookings
 * - unpaidCount: bookings in that month with unpaidAmount > 0
 * - unpaidValue: sum of unpaidAmount for those bookings
 */
export function summarizeMonthlyCollectionReport(
  bookings: ComputedBooking[],
  year: number,
  refDate = todayISO()
): MonthlyCollectionSummary {
  const currentMonthKey = refDate.slice(0, 7);
  const rows: MonthlyCollectionRow[] = ARABIC_MONTHS.map((monthName, idx) => {
    const monthNum = String(idx + 1).padStart(2, '0');
    const monthKey = `${year}-${monthNum}`;
    const monthBookings = bookings.filter(
      (b) => b.deliveryDate && b.deliveryDate.startsWith(monthKey)
    );

    const issuedCount = monthBookings.length;
    const issuedValue = roundMoney(monthBookings.reduce((s, b) => s + b.amount, 0));
    const collectedCount = monthBookings.filter((b) => b.collected > 0).length;
    const collectedValue = roundMoney(monthBookings.reduce((s, b) => s + b.collected, 0));
    const unpaidCount = monthBookings.filter((b) => b.unpaidAmount > 0).length;
    const unpaidValue = roundMoney(monthBookings.reduce((s, b) => s + b.unpaidAmount, 0));

    return {
      monthIndex: idx + 1,
      monthKey,
      monthName,
      issuedCount,
      issuedValue,
      collectedCount,
      collectedValue,
      unpaidCount,
      unpaidValue,
      isCurrentMonth: monthKey === currentMonthKey,
    };
  });

  const totals = rows.reduce(
    (acc, r) => ({
      issuedCount: acc.issuedCount + r.issuedCount,
      issuedValue: roundMoney(acc.issuedValue + r.issuedValue),
      collectedCount: acc.collectedCount + r.collectedCount,
      collectedValue: roundMoney(acc.collectedValue + r.collectedValue),
      unpaidCount: acc.unpaidCount + r.unpaidCount,
      unpaidValue: roundMoney(acc.unpaidValue + r.unpaidValue),
    }),
    {
      issuedCount: 0,
      issuedValue: 0,
      collectedCount: 0,
      collectedValue: 0,
      unpaidCount: 0,
      unpaidValue: 0,
    }
  );

  return { year, rows, totals };
}

export const DEFAULT_CONTRACT_CLAUSES = {
  agreementAr:
    'تقدم الشركة خدمة رفع المخلفات الصلبة والتخلص منها وتوفير المعدات اللازمة لإتمام العمل حسب هذا العقد، ويوافق العميل على دفع المستحقات الموضحة في هذه الاتفاقية والالتزام بشروط هذه الاتفاقية.',
  agreementEn:
    'The company agrees to provide the disposal services and/or equipment specified herein and customer agrees to make the payment as provided herein and abide by the terms and conditions of this agreement.',
  materialAr:
    'المخلفات المطلوب رفعها والتخلص منها وفقاً لهذه الاتفاقية هي مخلفات صلبة ناتجة عن نشاط العميل، باستثناء المواد المشعة والمتفجرة وسريعة الالتهاب والمواد السامة أو الخطرة.',
  materialEn:
    'Material that will be collected and disposed by company is solid material generated by customer excluding radioactive, volatile, highly flammable, explosive, toxic or hazardous material.',
};

export function extractContainerSizeNumber(sizeText?: string): string {
  const digits = toEnglishDigits(sizeText || '').match(/\d+(\.\d+)?/);
  return digits ? digits[0] : '12';
}

export function calculateContractTotals(
  contract: {
    containerCount: number;
    tripPrice: number;
    monthlyDumpingPerCont?: number;
    contractType: 'discounted' | 'standard';
    discountPercent: number;
    includeVat: boolean;
  },
  vatRate: number
) {
  const containers = Math.max(1, Number(contract.containerCount || 1));
  const pricePerContainer = roundMoney(Math.max(0, Number(contract.tripPrice || 0)));
  const monthlyDumpingPerCont = Math.max(1, Number(contract.monthlyDumpingPerCont || 1));
  const totalDumping = containers * monthlyDumpingPerCont;
  const totalMonthlyPrice = roundMoney(pricePerContainer * totalDumping);
  const safeDisc =
    contract.contractType === 'discounted'
      ? Math.min(100, Math.max(0, Number(contract.discountPercent || 0)))
      : 0;
  const discountAmount = roundMoney((totalMonthlyPrice * safeDisc) / 100);
  const afterDiscount = roundMoney(totalMonthlyPrice - discountAmount);
  const vatAmount = contract.includeVat ? roundMoney(afterDiscount * (vatRate / 100)) : 0;
  const grandTotal = roundMoney(afterDiscount + vatAmount);

  return {
    containers,
    pricePerContainer,
    monthlyDumpingPerCont,
    totalDumping,
    totalMonthlyPrice,
    discountPercent: safeDisc,
    discountAmount,
    afterDiscount,
    vatAmount,
    grandTotal,
  };
}

export function normalizeDateRange(fromDate: string, toDate: string): { from: string; to: string } {
  const f = fromDate?.trim() || '';
  const t = toDate?.trim() || '';
  if (f && t && f > t) return { from: t, to: f };
  return { from: f, to: t };
}

export function filterBookingsByDateRange(
  bookings: ComputedBooking[],
  fromDate: string,
  toDate: string
): ComputedBooking[] {
  const { from, to } = normalizeDateRange(fromDate, toDate);
  if (!from && !to) return bookings;
  return bookings.filter((b) => {
    const payDate = effectivePaymentDate(b).date;
    const dates = [b.deliveryDate, b.pickupDate || '', payDate].filter(
      (d) => d && d.length === 10
    );
    return dates.some((d) => (!from || d >= from) && (!to || d <= to));
  });
}

export interface DailyCollectionBreakdownRow {
  date: string;
  weekday: string;
  issuedCount: number;
  issuedValue: number;
  collectedCount: number;
  collectedValue: number;
  unpaidCount: number;
  unpaidValue: number;
}

export interface DateRangeReportRow extends DailyReportRow {
  movementDate: string;
}

export interface DateRangeReportSummary {
  fromDate: string;
  toDate: string;
  isSingleDay: boolean;
  rows: DateRangeReportRow[];
  dailyBreakdown: DailyCollectionBreakdownRow[];
  breakdownTotals: {
    issuedCount: number;
    issuedValue: number;
    collectedCount: number;
    collectedValue: number;
    unpaidCount: number;
    unpaidValue: number;
  };
  deliveredCount: number;
  pickedUpCount: number;
  collectionCount: number;
  cashCollected: number;
  transferCollected: number;
  contractCollected: number;
  otherCollected: number;
  totalCollected: number;
  totalAmountForMovements: number;
  totalUnpaidForMovements: number;
  usedFallbackCount: number;
}

export function summarizeDateRangeReport(
  bookings: ComputedBooking[],
  rawFromDate: string,
  rawToDate: string
): DateRangeReportSummary {
  const { from, to } = normalizeDateRange(
    rawFromDate || todayISO(),
    rawToDate || rawFromDate || todayISO()
  );
  const start = from || to;
  const end = to || from;
  const isSingleDay = start === end;

  const inRange = (d: string | undefined) => Boolean(d && d.length === 10 && d >= start && d <= end);

  const rows: DateRangeReportRow[] = [];
  let deliveredCount = 0;
  let pickedUpCount = 0;
  let collectionCount = 0;
  let cashCollected = 0;
  let transferCollected = 0;
  let contractCollected = 0;
  let otherCollected = 0;
  let totalAmountForMovements = 0;
  let totalUnpaidForMovements = 0;
  let usedFallbackCount = 0;

  for (const b of bookings) {
    const isDelivery = inRange(b.deliveryDate);
    const isPickup = inRange(b.pickupDate);
    const payInfo = effectivePaymentDate(b);
    const isCollection = inRange(payInfo.date) && b.collected > 0;

    if (!isDelivery && !isPickup && !isCollection) continue;

    const movementLabels: string[] = [];
    if (isDelivery) {
      movementLabels.push('توصيل');
      deliveredCount += 1;
    }
    if (isPickup) {
      movementLabels.push('تفريغ');
      pickedUpCount += 1;
    }
    if (isCollection) {
      movementLabels.push('تحصيل');
      collectionCount += 1;
      if (payInfo.isFallback) usedFallbackCount += 1;
      if (b.paymentMethod === 'cash') cashCollected = roundMoney(cashCollected + b.collected);
      else if (b.paymentMethod === 'transfer') transferCollected = roundMoney(transferCollected + b.collected);
      else if (b.paymentMethod === 'contract') contractCollected = roundMoney(contractCollected + b.collected);
      else otherCollected = roundMoney(otherCollected + b.collected);
    }

    totalAmountForMovements = roundMoney(totalAmountForMovements + b.amount);
    totalUnpaidForMovements = roundMoney(totalUnpaidForMovements + b.unpaidAmount);

    const driverParts: string[] = [];
    if (isDelivery && b.deliveryDriver) driverParts.push(`توصيل: ${b.deliveryDriver}`);
    if (isPickup && b.pickupDriver) driverParts.push(`تفريغ: ${b.pickupDriver}`);
    if (driverParts.length === 0) {
      const fallback = b.pickupDriver || b.deliveryDriver;
      if (fallback) driverParts.push(fallback);
    }

    const movementDate =
      (isDelivery && b.deliveryDate) ||
      (isPickup && b.pickupDate) ||
      (isCollection && payInfo.date) ||
      start;

    rows.push({
      booking: b,
      isDelivery,
      isPickup,
      isCollection,
      collectedUsedFallbackDate: isCollection && payInfo.isFallback,
      movementLabels,
      driverLabel: driverParts.join(' · ') || '—',
      movementDate,
    });
  }

  rows.sort((a, b) => b.movementDate.localeCompare(a.movementDate));

  // Build blue-Excel style daily breakdown for all days inside [start, end] that have issued bookings
  const dayMap = new Map<string, ComputedBooking[]>();
  for (const b of bookings) {
    if (inRange(b.deliveryDate)) {
      const list = dayMap.get(b.deliveryDate) || [];
      list.push(b);
      dayMap.set(b.deliveryDate, list);
    }
  }

  const dailyBreakdown: DailyCollectionBreakdownRow[] = Array.from(dayMap.entries())
    .sort(([dA], [dB]) => dA.localeCompare(dB))
    .map(([date, list]) => {
      const [y, m, d] = date.split('-').map(Number);
      const weekday = ARABIC_DAYS[new Date(Date.UTC(y, m - 1, d)).getUTCDay()];
      return {
        date,
        weekday,
        issuedCount: list.length,
        issuedValue: roundMoney(list.reduce((s, b) => s + b.amount, 0)),
        collectedCount: list.filter((b) => b.collected > 0).length,
        collectedValue: roundMoney(list.reduce((s, b) => s + b.collected, 0)),
        unpaidCount: list.filter((b) => b.unpaidAmount > 0).length,
        unpaidValue: roundMoney(list.reduce((s, b) => s + b.unpaidAmount, 0)),
      };
    });

  const breakdownTotals = dailyBreakdown.reduce(
    (acc, r) => ({
      issuedCount: acc.issuedCount + r.issuedCount,
      issuedValue: roundMoney(acc.issuedValue + r.issuedValue),
      collectedCount: acc.collectedCount + r.collectedCount,
      collectedValue: roundMoney(acc.collectedValue + r.collectedValue),
      unpaidCount: acc.unpaidCount + r.unpaidCount,
      unpaidValue: roundMoney(acc.unpaidValue + r.unpaidValue),
    }),
    {
      issuedCount: 0,
      issuedValue: 0,
      collectedCount: 0,
      collectedValue: 0,
      unpaidCount: 0,
      unpaidValue: 0,
    }
  );

  const totalCollected = roundMoney(
    cashCollected + transferCollected + contractCollected + otherCollected
  );

  return {
    fromDate: start,
    toDate: end,
    isSingleDay,
    rows,
    dailyBreakdown,
    breakdownTotals,
    deliveredCount,
    pickedUpCount,
    collectionCount,
    cashCollected,
    transferCollected,
    contractCollected,
    otherCollected,
    totalCollected,
    totalAmountForMovements,
    totalUnpaidForMovements,
    usedFallbackCount,
  };
}
