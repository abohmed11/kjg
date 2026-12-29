import { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ArrowDownToLine, Printer } from 'lucide-react';
import type { ComputedBooking } from '../types';
import {
  exportBookingsToExcelCSV,
  formatCurrency,
  formatDisplayDate,
  PAYMENT_METHOD_LABELS,
  STATUS_LABELS,
  todayISO,
} from '../utils/calculations';

interface ReportsViewProps {
  mode: 'daily-report' | 'report';
  bookings: ComputedBooking[];
  onPrintDaily: (date: string) => void;
}

export function ReportsView({ mode, bookings, onPrintDaily }: ReportsViewProps) {
  const [reportDate, setReportDate] = useState(todayISO());

  const dailyList = useMemo(() => {
    return bookings.filter(
      (b) =>
        b.deliveryDate === reportDate ||
        b.pickupDate === reportDate ||
        b.transferDate === reportDate
    );
  }, [bookings, reportDate]);

  const dailySummary = useMemo(() => {
    const delivered = bookings.filter((b) => b.deliveryDate === reportDate).length;
    const pickedUp = bookings.filter((b) => b.pickupDate === reportDate).length;
    const cash = bookings
      .filter((b) => b.transferDate === reportDate && b.paymentMethod === 'cash')
      .reduce((s, b) => s + b.collected, 0);
    const transfer = bookings
      .filter((b) => b.transferDate === reportDate && b.paymentMethod === 'transfer')
      .reduce((s, b) => s + b.collected, 0);
    return { delivered, pickedUp, cash, transfer, totalCollected: cash + transfer };
  }, [bookings, reportDate]);

  const overallStats = useMemo(() => {
    const totalAmount = bookings.reduce((s, b) => s + b.amount, 0);
    const totalCollected = bookings.reduce((s, b) => s + b.collected, 0);
    const totalUnpaid = bookings.reduce((s, b) => s + b.unpaidAmount, 0);
    const activeOut = bookings.filter((b) => b.status === 'out').length;
    const returned = bookings.filter((b) => b.status === 'returned').length;
    const overdue = bookings.filter((b) => b.needsPickupAlert).length;
    return { totalAmount, totalCollected, totalUnpaid, activeOut, returned, overdue };
  }, [bookings]);

  const districtChartData = useMemo(() => {
    const map = new Map<string, { district: string; المبلغ: number; التحصيل: number; عدد: number }>();
    bookings.forEach((b) => {
      const key = b.district?.trim() || 'غير محدد';
      const entry = map.get(key) || { district: key, المبلغ: 0, التحصيل: 0, عدد: 0 };
      entry.المبلغ += b.amount;
      entry.التحصيل += b.collected;
      entry.عدد += 1;
      map.set(key, entry);
    });
    return Array.from(map.values()).sort((a, b) => b.المبلغ - a.المبلغ).slice(0, 8);
  }, [bookings]);

  const driverStats = useMemo(() => {
    const map = new Map<string, { name: string; deliveries: number; pickups: number }>();
    bookings.forEach((b) => {
      if (b.deliveryDriver) {
        const d = map.get(b.deliveryDriver) || { name: b.deliveryDriver, deliveries: 0, pickups: 0 };
        d.deliveries += 1;
        map.set(b.deliveryDriver, d);
      }
      if (b.pickupDriver) {
        const d = map.get(b.pickupDriver) || { name: b.pickupDriver, deliveries: 0, pickups: 0 };
        d.pickups += 1;
        map.set(b.pickupDriver, d);
      }
    });
    return Array.from(map.values());
  }, [bookings]);

  if (mode === 'daily-report') {
    return (
      <div className="space-y-5">
        <div className="bg-white border border-slate-200 rounded-md p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <label className="text-xs font-bold text-slate-700">تاريخ التقرير اليومي:</label>
            <input
              type="date"
              value={reportDate}
              onChange={(e) => setReportDate(e.target.value)}
              className="px-3 py-1.5 text-xs font-mono border border-slate-300 rounded-md"
            />
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => exportBookingsToExcelCSV(dailyList, `تقرير_يومي_${reportDate}`)}
              disabled={dailyList.length === 0}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 disabled:opacity-50 cursor-pointer"
            >
              <ArrowDownToLine className="w-3.5 h-3.5" />
              تصدير Excel
            </button>
            <button
              type="button"
              onClick={() => onPrintDaily(reportDate)}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-[#0F2744] rounded-md hover:bg-[#17385F] cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              طباعة التقرير
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-5 bg-white border border-slate-200 rounded-md divide-y md:divide-y-0 md:divide-x md:divide-x-reverse divide-slate-200">
          <div className="p-4">
            <div className="text-xs text-slate-500">توصيلات اليوم</div>
            <div className="text-2xl font-mono font-semibold text-slate-900 mt-1">{dailySummary.delivered}</div>
          </div>
          <div className="p-4">
            <div className="text-xs text-slate-500">تفريغات اليوم</div>
            <div className="text-2xl font-mono font-semibold text-red-700 mt-1">{dailySummary.pickedUp}</div>
          </div>
          <div className="p-4">
            <div className="text-xs text-slate-500">تحصيل كاش</div>
            <div className="text-lg font-mono font-semibold text-emerald-700 mt-1">{formatCurrency(dailySummary.cash)}</div>
          </div>
          <div className="p-4">
            <div className="text-xs text-slate-500">تحصيل تحويل</div>
            <div className="text-lg font-mono font-semibold text-sky-800 mt-1">{formatCurrency(dailySummary.transfer)}</div>
          </div>
          <div className="p-4 bg-slate-50/70">
            <div className="text-xs text-slate-600 font-semibold">إجمالي المحصل</div>
            <div className="text-lg font-mono font-bold text-[#0F2744] mt-1">{formatCurrency(dailySummary.totalCollected)}</div>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-md overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-200 text-xs font-bold text-slate-800">
            حركات يوم {formatDisplayDate(reportDate)} ({dailyList.length})
          </div>
          {dailyList.length === 0 ? (
            <div className="py-12 text-center text-xs text-slate-500">
              لا توجد حركات توصيل أو تفريغ أو تحصيل مسجلة في هذا اليوم.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs border-collapse whitespace-nowrap">
                <thead>
                  <tr className="bg-[#0F2744] text-white">
                    <th className="px-3 py-2 text-center border-l border-white/15">رقم الحاوية</th>
                    <th className="px-3 py-2 text-right border-l border-white/15">العميل</th>
                    <th className="px-3 py-2 text-right border-l border-white/15">الحي</th>
                    <th className="px-3 py-2 text-center border-l border-white/15">الحالة</th>
                    <th className="px-3 py-2 text-center border-l border-white/15">السائق</th>
                    <th className="px-3 py-2 text-center border-l border-white/15">المبلغ</th>
                    <th className="px-3 py-2 text-center border-l border-white/15">التحصيل</th>
                    <th className="px-3 py-2 text-center">الدفع</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {dailyList.map((b) => (
                    <tr key={b.id}>
                      <td className="px-3 py-2 text-center font-mono font-semibold border-l border-slate-200">{b.containerNumber}</td>
                      <td className="px-3 py-2 text-right border-l border-slate-200">{b.customerName || '—'}</td>
                      <td className="px-3 py-2 text-right border-l border-slate-200">{b.district || '—'}</td>
                      <td className="px-3 py-2 text-center border-l border-slate-200">{STATUS_LABELS[b.status]}</td>
                      <td className="px-3 py-2 text-center border-l border-slate-200">{b.deliveryDriver || '—'}</td>
                      <td className="px-3 py-2 text-center font-mono border-l border-slate-200">{b.amount}</td>
                      <td className="px-3 py-2 text-center font-mono text-emerald-700 font-semibold border-l border-slate-200">{b.collected}</td>
                      <td className="px-3 py-2 text-center">{b.paymentNote || PAYMENT_METHOD_LABELS[b.paymentMethod]}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Executive Totals */}
      <div className="grid grid-cols-2 md:grid-cols-6 bg-white border border-slate-200 rounded-md divide-y md:divide-y-0 md:divide-x md:divide-x-reverse divide-slate-200">
        <div className="p-4">
          <div className="text-xs text-slate-500">إجمالي المبالغ</div>
          <div className="text-lg font-mono font-bold text-slate-900 mt-1">{formatCurrency(overallStats.totalAmount)}</div>
        </div>
        <div className="p-4">
          <div className="text-xs text-slate-500">إجمالي التحصيل</div>
          <div className="text-lg font-mono font-bold text-emerald-700 mt-1">{formatCurrency(overallStats.totalCollected)}</div>
        </div>
        <div className="p-4">
          <div className="text-xs text-slate-500">لم يسدد</div>
          <div className="text-lg font-mono font-bold text-red-700 mt-1">{formatCurrency(overallStats.totalUnpaid)}</div>
        </div>
        <div className="p-4">
          <div className="text-xs text-slate-500">حاويات بالخارج</div>
          <div className="text-xl font-mono font-bold text-slate-900 mt-1">{overallStats.activeOut}</div>
        </div>
        <div className="p-4">
          <div className="text-xs text-slate-500">تم تفريغها</div>
          <div className="text-xl font-mono font-bold text-emerald-700 mt-1">{overallStats.returned}</div>
        </div>
        <div className="p-4">
          <div className="text-xs text-slate-500">يجب تفريغ</div>
          <div className="text-xl font-mono font-bold text-red-700 mt-1">{overallStats.overdue}</div>
        </div>
      </div>

      {/* Charts + Driver Summary */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div className="lg:col-span-2 bg-white border border-slate-200 rounded-md p-5">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-sm font-bold text-slate-900">الإيرادات والتحصيل حسب الحي</h3>
            <button
              type="button"
              onClick={() => exportBookingsToExcelCSV(bookings, 'التقرير_الشامل')}
              disabled={bookings.length === 0}
              className="inline-flex items-center gap-1.5 px-3 py-1 text-xs font-semibold text-slate-700 border border-slate-300 rounded hover:bg-slate-50 cursor-pointer disabled:opacity-50"
            >
              <ArrowDownToLine className="w-3.5 h-3.5" />
              تصدير الكل
            </button>
          </div>
          {districtChartData.length === 0 ? (
            <div className="h-64 flex items-center justify-center text-xs text-slate-400">
              لا توجد بيانات كافية لعرض الرسم البياني.
            </div>
          ) : (
            <div className="h-72 w-full" dir="ltr">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={districtChartData} margin={{ top: 10, right: 16, left: 0, bottom: 10 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                  <XAxis dataKey="district" tick={{ fontSize: 12, fill: '#334155' }} />
                  <YAxis tick={{ fontSize: 11, fill: '#475569' }} />
                  <Tooltip />
                  <Legend />
                  <Bar dataKey="المبلغ" fill="#0F2744" radius={[3, 3, 0, 0]} />
                  <Bar dataKey="التحصيل" fill="#15803D" radius={[3, 3, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className="bg-white border border-slate-200 rounded-md overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-200 bg-slate-50/70">
            <h3 className="text-sm font-bold text-slate-900">إنتاجية السائقين</h3>
          </div>
          {driverStats.length === 0 ? (
            <div className="py-12 text-center text-xs text-slate-400">
              لا توجد حركات مسجلة للسائقين بعد.
            </div>
          ) : (
            <table className="w-full text-xs border-collapse">
              <thead>
                <tr className="bg-slate-100 text-slate-700 border-b border-slate-200">
                  <th className="px-3 py-2 text-right font-semibold">السائق</th>
                  <th className="px-3 py-2 text-center font-semibold">توصيل</th>
                  <th className="px-3 py-2 text-center font-semibold">تفريغ</th>
                  <th className="px-3 py-2 text-center font-semibold">الإجمالي</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {driverStats.map((d) => (
                  <tr key={d.name}>
                    <td className="px-3 py-2.5 text-right font-semibold text-slate-900">{d.name}</td>
                    <td className="px-3 py-2.5 text-center font-mono text-sky-800">{d.deliveries}</td>
                    <td className="px-3 py-2.5 text-center font-mono text-red-700">{d.pickups}</td>
                    <td className="px-3 py-2.5 text-center font-mono font-bold text-slate-900">
                      {d.deliveries + d.pickups}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
}
