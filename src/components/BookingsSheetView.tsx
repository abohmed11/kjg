import { useMemo, useState } from 'react';
import {
  ArrowDownToLine,
  CheckCircle2,
  CreditCard,
  Pencil,
  Plus,
  Printer,
  Search,
  Trash2,
} from 'lucide-react';
import type { ActiveTab, ComputedBooking } from '../types';
import {
  exportBookingsToExcelCSV,
  formatDisplayDate,
  PAYMENT_METHOD_LABELS,
  roundMoney,
  STATUS_LABELS,
  toEnglishDigits,
} from '../utils/calculations';

interface BookingsSheetViewProps {
  mode: Extract<ActiveTab, 'daily-booking' | 'pickup' | 'delivery' | 'receipts' | 'detailed'>;
  bookings: ComputedBooking[];
  selectedDate: string | null;
  onAddBooking: () => void;
  onEditBooking: (booking: ComputedBooking) => void;
  onDeleteBooking: (id: string) => void;
  onQuickPickup: (booking: ComputedBooking) => void;
  onQuickCollect: (booking: ComputedBooking) => void;
  onPrintReceipt: (booking: ComputedBooking) => void;
  onPrintDelivery: (booking: ComputedBooking) => void;
  onSeedSample?: () => void;
  seeding?: boolean;
}

export function BookingsSheetView({
  mode,
  bookings,
  selectedDate,
  onAddBooking,
  onEditBooking,
  onDeleteBooking,
  onQuickPickup,
  onQuickCollect,
  onPrintReceipt,
  onPrintDelivery,
  onSeedSample,
  seeding,
}: BookingsSheetViewProps) {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'out' | 'returned' | 'overdue' | 'unpaid'>('all');
  const [driverFilter, setDriverFilter] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const uniqueDrivers = useMemo(() => {
    const set = new Set<string>();
    bookings.forEach((b) => {
      if (b.deliveryDriver) set.add(b.deliveryDriver);
      if (b.pickupDriver) set.add(b.pickupDriver);
    });
    return Array.from(set);
  }, [bookings]);

  const filtered = useMemo(() => {
    let list = [...bookings];

    if (selectedDate) {
      list = list.filter(
        (b) =>
          b.calculatedPickupDate === selectedDate ||
          (b.status !== 'returned' && b.deliveryDate === selectedDate)
      );
    }

    if (mode === 'pickup') {
      list = list.filter((b) => b.status === 'out');
      // Sort overdue first
      list.sort((a, b) => b.delayDays - a.delayDays);
    }

    if (statusFilter === 'out') list = list.filter((b) => b.status === 'out');
    else if (statusFilter === 'returned') list = list.filter((b) => b.status === 'returned');
    else if (statusFilter === 'overdue') list = list.filter((b) => b.needsPickupAlert);
    else if (statusFilter === 'unpaid') list = list.filter((b) => b.unpaidAmount > 0);

    if (driverFilter) {
      list = list.filter(
        (b) => b.deliveryDriver === driverFilter || b.pickupDriver === driverFilter
      );
    }

    const q = toEnglishDigits(search).trim().toLowerCase();
    if (q) {
      list = list.filter((b) =>
        [
          b.containerNumber,
          b.customerName,
          b.customerPhone,
          b.district,
          b.city,
          b.deliveryDriver,
          b.pickupDriver,
          b.deliveryTruck,
          b.receiptNumber,
          b.paymentNote,
        ]
          .filter(Boolean)
          .some((val) => String(val).toLowerCase().includes(q))
      );
    }

    return list;
  }, [bookings, selectedDate, mode, statusFilter, driverFilter, search]);

  const totals = useMemo(() => {
    const raw = filtered.reduce(
      (acc, b) => {
        acc.amount += Number(b.amount || 0);
        acc.collected += Number(b.collected || 0);
        acc.unpaid += Number(b.unpaidAmount || 0);
        return acc;
      },
      { amount: 0, collected: 0, unpaid: 0 }
    );
    return {
      amount: roundMoney(raw.amount),
      collected: roundMoney(raw.collected),
      unpaid: roundMoney(raw.unpaid),
    };
  }, [filtered]);

  const isDetailed = mode === 'detailed';
  const isReceipts = mode === 'receipts';
  const isPickup = mode === 'pickup';
  const isDelivery = mode === 'delivery';

  const headerColorClass = isPickup
    ? 'bg-red-800'
    : isReceipts
    ? 'bg-emerald-800'
    : 'bg-[#0F2744]';

  return (
    <div className="bg-white border border-slate-200 rounded-md overflow-hidden">
      {/* Toolbar */}
      <div className="p-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3 bg-slate-50/50">
        <div className="flex flex-wrap items-center gap-2.5 flex-1 min-w-[260px]">
          <div className="relative flex-1 max-w-xs">
            <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="بحث برقم الحاوية، الجوال، العميل، الحي..."
              className="w-full pr-9 pl-3 py-1.5 text-xs bg-white border border-slate-300 rounded-md focus:outline-none focus:border-[#0F2744]"
            />
          </div>

          {!isPickup && (
            <div className="flex items-center gap-1 p-0.5 bg-slate-200/70 rounded-md">
              {[
                { id: 'all', label: 'الكل' },
                { id: 'out', label: 'خارج' },
                { id: 'returned', label: 'راجع' },
                { id: 'overdue', label: 'يجب تفريغ' },
                { id: 'unpaid', label: 'غير مسدد' },
              ].map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setStatusFilter(tab.id as typeof statusFilter)}
                  className={`px-2.5 py-1 text-xs font-medium rounded transition-colors cursor-pointer whitespace-nowrap ${
                    statusFilter === tab.id
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          )}

          {uniqueDrivers.length > 0 && (
            <select
              value={driverFilter}
              onChange={(e) => setDriverFilter(e.target.value)}
              className="px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-md focus:outline-none focus:border-[#0F2744]"
            >
              <option value="">جميع السائقين</option>
              {uniqueDrivers.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>
          )}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => exportBookingsToExcelCSV(filtered, isReceipts ? 'الإيصالات' : isDetailed ? 'التفصيلي' : 'الحجوزات')}
            disabled={filtered.length === 0}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 transition-colors disabled:opacity-50 cursor-pointer whitespace-nowrap"
          >
            <ArrowDownToLine className="w-3.5 h-3.5" />
            تصدير Excel
          </button>

          <button
            type="button"
            onClick={onAddBooking}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-[#0F2744] rounded-md hover:bg-[#17385F] transition-colors cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            حجز جديد
          </button>
        </div>
      </div>

      {/* Empty State */}
      {bookings.length === 0 ? (
        <div className="py-16 px-6 text-center">
          <h3 className="text-base font-bold text-slate-900 mb-1.5">لا توجد حجوزات مسجلة حتى الآن</h3>
          <p className="text-xs text-slate-500 max-w-md mx-auto mb-6 leading-relaxed">
            ابدأ بإضافة أول حجز حاوية أو قم بتحميل البيانات التجريبية المطابقة لملف الإكسيل (الحاويات والسائقين والأحياء) لتجربة النظام فوراً.
          </p>
          <div className="flex items-center justify-center gap-3 flex-wrap">
            <button
              type="button"
              onClick={onAddBooking}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#0F2744] rounded-md hover:bg-[#17385F] cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              إضافة أول حجز
            </button>
            {onSeedSample && (
              <button
                type="button"
                onClick={onSeedSample}
                disabled={seeding}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-slate-800 bg-slate-100 border border-slate-300 rounded-md hover:bg-slate-200 disabled:opacity-60 cursor-pointer"
              >
                {seeding ? 'جاري التحميل...' : 'تحميل بيانات تجريبية مطابقة للإكسيل'}
              </button>
            )}
          </div>
        </div>
      ) : filtered.length === 0 ? (
        <div className="py-12 text-center text-xs text-slate-500">
          لا توجد سجلات تطابق معايير البحث أو التصفية الحالية.
        </div>
      ) : (
        /* High-Density Spreadsheet Table */
        <div className="overflow-x-auto max-h-[62vh]">
          <table className="w-full text-xs border-collapse whitespace-nowrap">
            <thead className="sticky top-0 z-10">
              <tr className={`${headerColorClass} text-white`}>
                <th className="px-3 py-2.5 text-center font-semibold border-l border-white/15">رقم الحاوية</th>
                <th className="px-3 py-2.5 text-center font-semibold border-l border-white/15">تاريخ التوصيل</th>
                {!isReceipts && (
                  <>
                    <th className="px-2.5 py-2.5 text-center font-semibold border-l border-white/15">الأيام</th>
                    <th className="px-3 py-2.5 text-center font-semibold border-l border-white/15">التفريغ حسابياً</th>
                    <th className="px-3 py-2.5 text-center font-semibold border-l border-white/15">تاريخ التفريغ</th>
                    <th className="px-2.5 py-2.5 text-center font-semibold border-l border-white/15">عدد الأيام</th>
                    <th className="px-2.5 py-2.5 text-center font-semibold border-l border-white/15">المتبقي / التأخير</th>
                  </>
                )}
                <th className="px-3 py-2.5 text-center font-semibold border-l border-white/15">خارج/راجع</th>
                {!isDelivery && (
                  <>
                    <th className="px-3 py-2.5 text-center font-semibold border-l border-white/15">المبلغ</th>
                    <th className="px-3 py-2.5 text-center font-semibold border-l border-white/15">تحصيل</th>
                    <th className="px-3 py-2.5 text-center font-semibold border-l border-white/15">تاريخ التحويل</th>
                    <th className="px-3 py-2.5 text-center font-semibold border-l border-white/15">ملاحظة</th>
                    <th className="px-3 py-2.5 text-center font-semibold border-l border-white/15">لم يسدد</th>
                  </>
                )}
                {!isReceipts && (
                  <>
                    <th className="px-3 py-2.5 text-center font-semibold border-l border-white/15">سائق توصيل</th>
                    <th className="px-2.5 py-2.5 text-center font-semibold border-l border-white/15">شاحنة</th>
                  </>
                )}
                {(isDetailed || isPickup) && (
                  <>
                    <th className="px-3 py-2.5 text-center font-semibold border-l border-white/15">سائق تفريغ</th>
                    <th className="px-2.5 py-2.5 text-center font-semibold border-l border-white/15">شاحنة تفريغ</th>
                  </>
                )}
                <th className="px-3 py-2.5 text-center font-semibold border-l border-white/15">رقم الجوال</th>
                <th className="px-3 py-2.5 text-right font-semibold border-l border-white/15">اسم العميل</th>
                {isDetailed && (
                  <th className="px-3 py-2.5 text-right font-semibold border-l border-white/15">المدينة</th>
                )}
                <th className="px-3 py-2.5 text-right font-semibold border-l border-white/15">الحي</th>
                {isDetailed && (
                  <>
                    <th className="px-3 py-2.5 text-right font-semibold border-l border-white/15">معلم واضح</th>
                    <th className="px-2 py-2.5 text-center font-semibold border-l border-white/15">E</th>
                    <th className="px-2 py-2.5 text-center font-semibold border-l border-white/15">N</th>
                    <th className="px-3 py-2.5 text-right font-semibold border-l border-white/15">تفاصيل</th>
                  </>
                )}
                <th className="px-3 py-2.5 text-center font-semibold border-l border-white/15">التنبيه</th>
                <th className="px-3 py-2.5 text-center font-semibold">إجراءات</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {filtered.map((b, idx) => (
                <tr
                  key={b.id}
                  className={`transition-colors hover:bg-sky-50/60 ${
                    b.needsPickupAlert
                      ? 'bg-red-50/45'
                      : idx % 2 === 1
                      ? 'bg-slate-50/60'
                      : 'bg-white'
                  }`}
                >
                  <td className="px-3 py-2 text-center font-mono font-semibold text-amber-800 border-l border-slate-200">
                    {b.containerNumber}
                  </td>
                  <td className="px-3 py-2 text-center font-mono num-ltr text-slate-700 border-l border-slate-200">
                    {formatDisplayDate(b.deliveryDate)}
                  </td>
                  {!isReceipts && (
                    <>
                      <td className="px-2.5 py-2 text-center font-mono text-slate-700 border-l border-slate-200">
                        {b.requiredDays}
                      </td>
                      <td className="px-3 py-2 text-center font-mono num-ltr text-sky-800 font-medium border-l border-slate-200">
                        {formatDisplayDate(b.calculatedPickupDate)}
                      </td>
                      <td className="px-3 py-2 text-center font-mono num-ltr text-slate-700 border-l border-slate-200">
                        {b.pickupDate ? formatDisplayDate(b.pickupDate) : '—'}
                      </td>
                      <td className="px-2.5 py-2 text-center font-mono text-slate-700 border-l border-slate-200">
                        {b.actualDays ?? '—'}
                      </td>
                      <td
                        className={`px-2.5 py-2 text-center font-semibold border-l border-slate-200 ${
                          b.status === 'out' && b.delayDays > 0
                            ? 'text-red-700'
                            : b.status === 'out' && b.delayDays === 0
                            ? 'text-amber-700'
                            : 'text-slate-600'
                        }`}
                      >
                        {b.status === 'out'
                          ? b.delayDays > 0
                            ? `متأخر ${b.delayDays} يوم`
                            : b.delayDays === 0
                            ? 'موعد السحب اليوم'
                            : `باقي ${Math.abs(b.delayDays)} يوم`
                          : b.delayDays > 0
                          ? `متأخر ${b.delayDays} يوم`
                          : 'في الموعد'}
                      </td>
                    </>
                  )}
                  <td
                    className={`px-3 py-2 text-center font-semibold border-l border-slate-200 ${
                      b.status === 'out'
                        ? 'text-red-700'
                        : b.status === 'returned'
                        ? 'text-emerald-700'
                        : 'text-slate-600'
                    }`}
                  >
                    {STATUS_LABELS[b.status]}
                  </td>
                  {!isDelivery && (
                    <>
                      <td className="px-3 py-2 text-center font-mono text-slate-900 border-l border-slate-200">
                        {b.amount.toLocaleString('en-US')}
                      </td>
                      <td className="px-3 py-2 text-center font-mono text-emerald-700 font-semibold border-l border-slate-200">
                        {b.collected.toLocaleString('en-US')}
                      </td>
                      <td className="px-3 py-2 text-center font-mono num-ltr text-slate-600 border-l border-slate-200">
                        {b.transferDate ? formatDisplayDate(b.transferDate) : '—'}
                      </td>
                      <td className="px-3 py-2 text-center text-slate-700 border-l border-slate-200">
                        {b.paymentNote || PAYMENT_METHOD_LABELS[b.paymentMethod] || '—'}
                      </td>
                      <td
                        className={`px-3 py-2 text-center font-mono font-semibold border-l border-slate-200 ${
                          b.unpaidAmount > 0 ? 'text-red-700' : 'text-slate-400'
                        }`}
                      >
                        {b.unpaidAmount > 0 ? b.unpaidAmount.toLocaleString('en-US') : '0'}
                      </td>
                    </>
                  )}
                  {!isReceipts && (
                    <>
                      <td className="px-3 py-2 text-center text-slate-800 border-l border-slate-200">
                        {b.deliveryDriver || '—'}
                      </td>
                      <td className="px-2.5 py-2 text-center font-mono text-sky-900 border-l border-slate-200">
                        {b.deliveryTruck || '—'}
                      </td>
                    </>
                  )}
                  {(isDetailed || isPickup) && (
                    <>
                      <td className="px-3 py-2 text-center text-slate-800 border-l border-slate-200">
                        {b.pickupDriver || '—'}
                      </td>
                      <td className="px-2.5 py-2 text-center font-mono text-sky-900 border-l border-slate-200">
                        {b.pickupTruck || '—'}
                      </td>
                    </>
                  )}
                  <td className="px-3 py-2 text-center font-mono num-ltr text-slate-800 border-l border-slate-200">
                    {b.customerPhone || '—'}
                  </td>
                  <td className="px-3 py-2 text-right font-medium text-slate-900 border-l border-slate-200 max-w-[160px] truncate">
                    {b.customerName || '—'}
                  </td>
                  {isDetailed && (
                    <td className="px-3 py-2 text-right text-slate-700 border-l border-slate-200">
                      {b.city || '—'}
                    </td>
                  )}
                  <td className="px-3 py-2 text-right text-slate-800 border-l border-slate-200">
                    {b.district || '—'}
                  </td>
                  {isDetailed && (
                    <>
                      <td className="px-3 py-2 text-right text-slate-600 border-l border-slate-200 max-w-[150px] truncate">
                        {b.landmark || '—'}
                      </td>
                      <td className="px-2 py-2 text-center font-mono text-rose-800 border-l border-slate-200">
                        {b.flagE || '—'}
                      </td>
                      <td className="px-2 py-2 text-center font-mono text-rose-800 border-l border-slate-200">
                        {b.flagN || '—'}
                      </td>
                      <td className="px-3 py-2 text-right text-slate-600 border-l border-slate-200 max-w-[180px] truncate">
                        {b.details || '—'}
                      </td>
                    </>
                  )}
                  <td className="px-3 py-2 text-center border-l border-slate-200">
                    {b.needsPickupAlert ? (
                      <span className="font-semibold text-red-700">يجب التفريغ</span>
                    ) : (
                      <span className="text-slate-400">طبيعي</span>
                    )}
                  </td>
                  <td className="px-2.5 py-1.5 text-center">
                    <div className="inline-flex items-center gap-1">
                      {b.status === 'out' && (
                        <button
                          type="button"
                          onClick={() => onQuickPickup(b)}
                          title="تنفيذ التفريغ"
                          className="p-1 text-red-700 hover:bg-red-50 rounded cursor-pointer"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                      {b.unpaidAmount > 0 && (
                        <button
                          type="button"
                          onClick={() => onQuickCollect(b)}
                          title="تسجيل تحصيل"
                          className="p-1 text-emerald-700 hover:bg-emerald-50 rounded cursor-pointer"
                        >
                          <CreditCard className="w-3.5 h-3.5" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => (isDelivery ? onPrintDelivery(b) : onPrintReceipt(b))}
                        title={isDelivery ? 'طباعة أمر توصيل' : 'طباعة إيصال'}
                        className="p-1 text-slate-600 hover:bg-slate-100 rounded cursor-pointer"
                      >
                        <Printer className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onEditBooking(b)}
                        title="تعديل"
                        className="p-1 text-sky-800 hover:bg-sky-50 rounded cursor-pointer"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      {confirmDeleteId === b.id ? (
                        <button
                          type="button"
                          onClick={() => {
                            onDeleteBooking(b.id);
                            setConfirmDeleteId(null);
                          }}
                          className="px-1.5 py-0.5 text-[10px] font-bold bg-red-700 text-white rounded cursor-pointer"
                        >
                          تأكيد
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(b.id)}
                          title="حذف"
                          className="p-1 text-slate-400 hover:text-red-700 hover:bg-red-50 rounded cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Quiet Summary Footer */}
      {filtered.length > 0 && (
        <div className="px-4 py-2.5 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-between gap-4 text-xs text-slate-600">
          <div>
            عدد السجلات: <strong className="font-mono text-slate-900">{filtered.length}</strong>
          </div>
          {!isDelivery && (
            <div className="flex items-center gap-5">
              <span>
                إجمالي المبالغ:{' '}
                <strong className="font-mono text-slate-900">
                  {totals.amount.toLocaleString('en-US')} ر.س
                </strong>
              </span>
              <span>
                المحصل:{' '}
                <strong className="font-mono text-emerald-700">
                  {totals.collected.toLocaleString('en-US')} ر.س
                </strong>
              </span>
              <span>
                غير مسدد:{' '}
                <strong className={`font-mono ${totals.unpaid > 0 ? 'text-red-700' : 'text-slate-600'}`}>
                  {totals.unpaid.toLocaleString('en-US')} ر.س
                </strong>
              </span>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
