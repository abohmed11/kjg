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

export function formatCurrency(value: number): string {
  return `${Number(value || 0).toLocaleString('en-US', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  })} ر.س`;
}

export function formatPlainNumber(value: number): string {
  return Number(value || 0).toLocaleString('en-US', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  });
}

export function computeBooking(booking: Booking, refDate = todayISO()): ComputedBooking {
  const calculatedPickupDate = addDaysISO(booking.deliveryDate, booking.requiredDays || 0);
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

  const unpaidAmount = Math.max(0, Number(booking.amount || 0) - Number(booking.collected || 0));
  const needsPickupAlert = booking.status === 'out' && delayDays >= 0;

  return {
    ...booking,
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
  scheduledCount: number;
  isToday: boolean;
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
    cells.push({
      iso,
      shortLabel: `${m}/${d}`,
      weekday,
      scheduledCount,
      isToday: i === 0,
    });
  }
  return cells;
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

  const csvLines = [headers, ...rows].map((row) => row.map(escapeCsvCell).join(',')).join('\r\n');
  // UTF-8 BOM ensures Arabic displays properly in Microsoft Excel
  const blob = new Blob(['\uFEFF' + csvLines], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `${filename}_${todayISO()}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
