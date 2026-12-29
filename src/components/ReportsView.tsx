import { useMemo, useState } from 'react';
import { ArrowDownToLine, ChevronLeft, ChevronRight, Printer } from 'lucide-react';
import type { ComputedBooking } from '../types';
import {
  addDaysISO,
  exportBookingsToExcelCSV,
  exportRowsToExcelCSV,
  formatCurrency,
  formatDisplayDate,
  formatPlainNumber,
  PAYMENT_METHOD_LABELS,
  STATUS_LABELS,
  summarizeDailyReport,
  summarizeFullReport,
  summarizeMonthlyCollectionReport,
  todayISO,
} from '../utils/calculations';

interface ReportsViewProps {
  mode: 'daily-report' | 'report';
  bookings: ComputedBooking[];
  onPrintDaily: (date: string) => void;
  onPrintFull: (year: number) => void;
}

export function ReportsView({ mode, bookings, onPrintDaily, onPrintFull }: ReportsViewProps) {
  const [reportDate, setReportDate] = useState(todayISO());
  const [reportYear, setReportYear] = useState(() => Number(todayISO().slice(0, 4)) || 2026);

  const daily = useMemo(
    () => summarizeDailyReport(bookings, reportDate),
    [bookings, reportDate]
  );

  const full = useMemo(() => summarizeFullReport(bookings), [bookings]);

  const monthly = useMemo(
    () => summarizeMonthlyCollectionReport(bookings, reportYear),
    [bookings, reportYear]
  );

  const handleExportMonthlyExcel = () => {
    const headers = [
      'الشهر',
      'عدد الإيصالات المصدرة للتحصيل',
      'قيمة الإيصالات المصدرة',
      'عدد الإيصالات المحصلة',
      'قيمة التحصيل',
      'عدد الإيصالات غير المحصلة',
      'قيمة غير المحصلة',
    ];
    const rows = monthly.rows.map((r) => [
      `${r.monthName} ${reportYear}`,
      r.issuedCount,
      r.issuedValue,
      r.collectedCount,
      r.collectedValue,
      r.unpaidCount,
      r.unpaidValue,
    ]);
    rows.push([
      `الإجمالي ${reportYear}`,
      monthly.totals.issuedCount,
      monthly.totals.issuedValue,
      monthly.totals.collectedCount,
      monthly.totals.collectedValue,
      monthly.totals.unpaidCount,
      monthly.totals.unpaidValue,
    ]);
    exportRowsToExcelCSV(headers, rows, `تقرير_الإيصالات_والتحصيل_${reportYear}`);
  };

  const handleExportDailyExcel = () => {
    const headers = [
      'نوع الحركة',
      'رقم الحاوية',
      'العميل',
      'الجوال',
      'الحي',
      'الحالة',
      'السائق',
      'المبلغ (ر.س)',
      'المحصل (ر.س)',
      'المتبقي (ر.س)',
      'طريقة الدفع',
      'ملاحظة',
    ];
    const rows = daily.rows.map((r) => [
      r.movementLabels.join(' + '),
      r.booking.containerNumber,
      r.booking.customerName || '',
      r.booking.customerPhone || '',
      r.booking.district || '',
      STATUS_LABELS[r.booking.status] || r.booking.status,
      r.driverLabel,
      r.booking.amount,
      r.booking.collected,
      r.booking.unpaidAmount,
      PAYMENT_METHOD_LABELS[r.booking.paymentMethod] || r.booking.paymentMethod,
      r.booking.paymentNote || '',
    ]);
    rows.push([
      'الإجمالي',
      `${daily.rows.length} حركة`,
      '',
      '',
      '',
      '',
      '',
      daily.totalAmountForMovements,
      daily.totalCollected,
      daily.totalUnpaidForMovements,
      '',
      `كاش: ${daily.cashCollected} | تحويل: ${daily.transferCollected} | عقد: ${daily.contractCollected}`,
    ]);
    exportRowsToExcelCSV(headers, rows, `تقرير_يومي_${reportDate}`);
  };

  const handleExportSummaryExcel = () => {
    const headers = [
      'الحي / المنطقة',
      'عدد الحجوزات',
      'إجمالي المبالغ (ر.س)',
      'المحصل (ر.س)',
      'المتبقي (ر.س)',
      'نسبة التحصيل %',
    ];
    const rows = full.districts.map((d) => [
      d.district,
      d.count,
      d.amount,
      d.collected,
      d.unpaid,
      `${d.collectionPercent}%`,
    ]);
    rows.push([
      'الإجمالي العام',
      full.totalBookings,
      full.totalAmount,
      full.totalCollected,
      full.totalUnpaid,
      `${full.collectionPercent}%`,
    ]);
    exportRowsToExcelCSV(headers, rows, `ملخص_الأحياء_${todayISO()}`);
  };

  if (mode === 'daily-report') {
    const today = todayISO();
    const yesterday = addDaysISO(today, -1);
    const tomorrow = addDaysISO(today, 1);

    return (
      <div className="space-y-5">
        {/* Date & Actions Bar */}
        <div className="bg-white border border-slate-200 rounded-md p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5">
            <label className="text-xs font-bold text-slate-800">اختر اليوم:</label>
            <input
              type="date"
              value={reportDate}
              onChange={(e) => setReportDate(e.target.value)}
              className="px-3 py-1.5 text-xs font-mono border border-slate-300 rounded-md focus:outline-none focus:border-[#0F2744]"
            />
            <div className="flex items-center gap-1 bg-slate-100 p-0.5 rounded-md">
              {[
                { label: 'أمس', iso: yesterday },
                { label: 'اليوم', iso: today },
                { label: 'بكرا', iso: tomorrow },
              ].map((btn) => (
                <button
                  key={btn.label}
                  type="button"
                  onClick={() => setReportDate(btn.iso)}
                  className={`px-3 py-1 text-xs font-semibold rounded cursor-pointer transition-colors ${
                    reportDate === btn.iso
                      ? 'bg-[#0F2744] text-white'
                      : 'text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  {btn.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleExportDailyExcel}
              disabled={daily.rows.length === 0}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-800 bg-white border border-slate-300 rounded-md hover:bg-slate-50 disabled:opacity-50 cursor-pointer"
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

        {/* Daily Totals Strip */}
        <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-7 bg-white border border-slate-200 rounded-md divide-y md:divide-y-0 md:divide-x md:divide-x-reverse divide-slate-200">
          <div className="p-4">
            <div className="text-[11px] text-slate-500">توصيلات اليوم</div>
            <div className="text-xl font-mono font-bold text-slate-900 mt-1">{daily.deliveredCount}</div>
          </div>
          <div className="p-4">
            <div className="text-[11px] text-slate-500">تفريغات اليوم</div>
            <div className="text-xl font-mono font-bold text-red-700 mt-1">{daily.pickedUpCount}</div>
          </div>
          <div className="p-4">
            <div className="text-[11px] text-slate-500">تحصيل كاش</div>
            <div className="text-base font-mono font-semibold text-emerald-700 mt-1">
              {formatCurrency(daily.cashCollected)}
            </div>
          </div>
          <div className="p-4">
            <div className="text-[11px] text-slate-500">تحصيل تحويل</div>
            <div className="text-base font-mono font-semibold text-sky-800 mt-1">
              {formatCurrency(daily.transferCollected)}
            </div>
          </div>
          <div className="p-4">
            <div className="text-[11px] text-slate-500">تحصيل عقود / أخرى</div>
            <div className="text-base font-mono font-semibold text-slate-800 mt-1">
              {formatCurrency(daily.contractCollected + daily.otherCollected)}
            </div>
          </div>
          <div className="p-4 bg-emerald-50/50">
            <div className="text-[11px] text-emerald-900 font-semibold">إجمالي المحصل</div>
            <div className="text-base font-mono font-bold text-emerald-800 mt-1">
              {formatCurrency(daily.totalCollected)}
            </div>
          </div>
          <div className="p-4 bg-red-50/40">
            <div className="text-[11px] text-red-900 font-semibold">المتبقي من الحركات</div>
            <div className="text-base font-mono font-bold text-red-700 mt-1">
              {formatCurrency(daily.totalUnpaidForMovements)}
            </div>
          </div>
        </div>

        {daily.usedFallbackCount > 0 && (
          <div className="text-[11px] text-slate-600 bg-slate-50 border border-slate-200 rounded px-3.5 py-2">
            ملاحظة: يوجد {daily.usedFallbackCount} عملية تحصيل بدون تاريخ دفع محدد، وتم احتسابها تلقائياً على تاريخ التوصيل لضمان عدم ضياع أي مبلغ من التقرير.
          </div>
        )}

        {/* Daily Movements Table */}
        <div className="bg-white border border-slate-200 rounded-md overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between bg-slate-50/60">
            <h3 className="text-xs font-bold text-slate-900">
              تفاصيل حركات يوم {formatDisplayDate(reportDate)} ({daily.rows.length} حركة)
            </h3>
            <span className="text-[11px] text-slate-500">
              عمليات التحصيل في هذا اليوم: {daily.collectionCount}
            </span>
          </div>

          {daily.rows.length === 0 ? (
            <div className="py-12 text-center text-xs text-slate-500">
              لا توجد حركات توصيل أو تفريغ أو تحصيل مسجلة في يوم {formatDisplayDate(reportDate)}.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs border-collapse whitespace-nowrap">
                <thead>
                  <tr className="bg-[#0F2744] text-white">
                    <th className="px-3 py-2.5 text-center border-l border-white/15">نوع الحركة</th>
                    <th className="px-3 py-2.5 text-center border-l border-white/15">رقم الحاوية</th>
                    <th className="px-3 py-2.5 text-right border-l border-white/15">العميل</th>
                    <th className="px-3 py-2.5 text-right border-l border-white/15">الحي</th>
                    <th className="px-3 py-2.5 text-center border-l border-white/15">الحالة</th>
                    <th className="px-3 py-2.5 text-right border-l border-white/15">السائق</th>
                    <th className="px-3 py-2.5 text-center border-l border-white/15">المبلغ</th>
                    <th className="px-3 py-2.5 text-center border-l border-white/15">المحصل</th>
                    <th className="px-3 py-2.5 text-center border-l border-white/15">المتبقي</th>
                    <th className="px-3 py-2.5 text-center">طريقة الدفع</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {daily.rows.map((r, idx) => {
                    const b = r.booking;
                    return (
                      <tr key={b.id} className={idx % 2 === 1 ? 'bg-slate-50/50' : 'bg-white'}>
                        <td className="px-3 py-2.5 text-center font-semibold text-[#0F2744] border-l border-slate-200">
                          {r.movementLabels.join(' + ')}
                        </td>
                        <td className="px-3 py-2.5 text-center font-mono font-bold text-slate-900 border-l border-slate-200">
                          {b.containerNumber}
                        </td>
                        <td className="px-3 py-2.5 text-right text-slate-900 border-l border-slate-200">
                          {b.customerName || '—'}
                        </td>
                        <td className="px-3 py-2.5 text-right text-slate-700 border-l border-slate-200">
                          {b.district || '—'}
                        </td>
                        <td className="px-3 py-2.5 text-center border-l border-slate-200">
                          {STATUS_LABELS[b.status] || b.status}
                        </td>
                        <td className="px-3 py-2.5 text-right text-slate-700 border-l border-slate-200">
                          {r.driverLabel}
                        </td>
                        <td className="px-3 py-2.5 text-center font-mono border-l border-slate-200">
                          {formatCurrency(b.amount)}
                        </td>
                        <td className="px-3 py-2.5 text-center font-mono font-semibold text-emerald-700 border-l border-slate-200">
                          {r.isCollection ? formatCurrency(b.collected) : '—'}
                          {r.collectedUsedFallbackDate && (
                            <span className="text-[10px] text-slate-400 mr-1">*</span>
                          )}
                        </td>
                        <td
                          className={`px-3 py-2.5 text-center font-mono font-semibold border-l border-slate-200 ${
                            b.unpaidAmount > 0 ? 'text-red-700' : 'text-slate-400'
                          }`}
                        >
                          {b.unpaidAmount > 0 ? formatCurrency(b.unpaidAmount) : '0 ر.س'}
                        </td>
                        <td className="px-3 py-2.5 text-center text-slate-700">
                          {PAYMENT_METHOD_LABELS[b.paymentMethod] || b.paymentMethod}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
                <tfoot>
                  <tr className="bg-slate-100 border-t-2 border-[#0F2744] font-bold text-slate-900">
                    <td colSpan={6} className="px-3 py-2.5 text-right border-l border-slate-200">
                      إجمالي اليوم ({daily.rows.length} حركة — توصيل: {daily.deliveredCount} | تفريغ: {daily.pickedUpCount} | تحصيل: {daily.collectionCount})
                    </td>
                    <td className="px-3 py-2.5 text-center font-mono border-l border-slate-200">
                      {formatCurrency(daily.totalAmountForMovements)}
                    </td>
                    <td className="px-3 py-2.5 text-center font-mono text-emerald-800 border-l border-slate-200">
                      {formatCurrency(daily.totalCollected)}
                    </td>
                    <td className="px-3 py-2.5 text-center font-mono text-red-700 border-l border-slate-200">
                      {formatCurrency(daily.totalUnpaidForMovements)}
                    </td>
                    <td className="px-3 py-2.5 text-center text-[11px] font-normal text-slate-600">
                      كاش {formatCurrency(daily.cashCollected)} · تحويل {formatCurrency(daily.transferCollected)}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          )}
        </div>
      </div>
    );
  }

  // Comprehensive Report (mode === 'report') — Pure, Clear Tabular Arabic Reports (No Charts / No Arrows)
  return (
    <div className="space-y-5">
      {/* Actions Bar */}
      <div className="bg-white border border-slate-200 rounded-md p-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-bold text-[#0F2744]">التقرير المالي والتشغيلي الشامل</h2>
          <p className="text-[11px] text-slate-500 mt-0.5">
            أرقام وجداول واضحة ومباشرة تشمل جميع الحجوزات المسجلة ({full.totalBookings} حجز).
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleExportSummaryExcel}
            disabled={full.districts.length === 0}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-800 bg-white border border-slate-300 rounded-md hover:bg-slate-50 disabled:opacity-50 cursor-pointer"
          >
            <ArrowDownToLine className="w-3.5 h-3.5" />
            تصدير ملخص الأحياء
          </button>
          <button
            type="button"
            onClick={() => exportBookingsToExcelCSV(bookings, 'التقرير_الشامل_كل_الحجوزات')}
            disabled={bookings.length === 0}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-800 bg-white border border-slate-300 rounded-md hover:bg-slate-50 disabled:opacity-50 cursor-pointer"
          >
            <ArrowDownToLine className="w-3.5 h-3.5" />
            تصدير كل الحجوزات
          </button>
          <button
            type="button"
            onClick={() => onPrintFull(reportYear)}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-[#1E507B] rounded-md hover:bg-[#173E60] cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" />
            طباعة التقرير ({reportYear})
          </button>
        </div>
      </div>

      {/* PRIMARY: Exact Blue Excel 12-Month Collection Table matching image_6d45ba4b.png */}
      <div className="bg-white border border-[#2F6B96]/40 rounded-md overflow-hidden shadow-sm">
        <div className="px-4 py-3 bg-[#EBF3F9] border-b border-[#2F6B96]/25 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <h3 className="text-sm font-bold text-[#1E507B]">
              تقرير الإيصالات والتحصيل الشهري — سنة {reportYear}
            </h3>
            <div className="inline-flex items-center border border-[#2F6B96]/40 rounded bg-white overflow-hidden">
              <button
                type="button"
                onClick={() => setReportYear((y) => y - 1)}
                className="p-1.5 hover:bg-slate-100 text-[#1E507B] cursor-pointer"
                title="السنة السابقة"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
              <span className="px-3 py-1 text-xs font-mono font-bold text-[#1E507B] num-ltr">
                {reportYear}
              </span>
              <button
                type="button"
                onClick={() => setReportYear((y) => y + 1)}
                className="p-1.5 hover:bg-slate-100 text-[#1E507B] cursor-pointer"
                title="السنة التالية"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
            </div>
          </div>

          <button
            type="button"
            onClick={handleExportMonthlyExcel}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#1E507B] bg-white border border-[#2F6B96]/40 rounded hover:bg-sky-50 cursor-pointer"
          >
            <ArrowDownToLine className="w-3.5 h-3.5" />
            تصدير الجدول الشهري Excel
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm border-collapse whitespace-nowrap">
            <thead>
              <tr className="bg-[#3376A3] text-white font-bold">
                <th className="px-4 py-3 text-center border-l border-white/25">الشهر</th>
                <th className="px-4 py-3 text-center border-l border-white/25 leading-snug">
                  عدد الإيصالات
                  <br />
                  المصدرة للتحصيل
                </th>
                <th className="px-4 py-3 text-center border-l border-white/25 leading-snug">
                  قيمة الإيصالات
                  <br />
                  المصدرة
                </th>
                <th className="px-4 py-3 text-center border-l border-white/25 leading-snug">
                  عدد الإيصالات
                  <br />
                  المحصلة
                </th>
                <th className="px-4 py-3 text-center border-l border-white/25 leading-snug">
                  قيمة
                  <br />
                  التحصيل
                </th>
                <th className="px-4 py-3 text-center border-l border-white/25 leading-snug">
                  عدد الإيصالات
                  <br />
                  غير المحصلة
                </th>
                <th className="px-4 py-3 text-center leading-snug">
                  المتبقي
                  <br />
                  (غير محصل)
                </th>
              </tr>
            </thead>
            <tbody>
              {monthly.rows.map((r, idx) => (
                <tr
                  key={r.monthKey}
                  className={
                    r.isCurrentMonth
                      ? 'bg-[#9BD0EB] text-[#0F2744] font-bold'
                      : idx % 2 === 0
                      ? 'bg-[#E3E8EE] text-[#111827] font-semibold'
                      : 'bg-[#F4F7FA] text-[#111827] font-semibold'
                  }
                >
                  <td className="px-4 py-2.5 text-center border-b border-l border-slate-300">
                    {r.monthName}
                    {r.isCurrentMonth && (
                      <span className="mr-1.5 text-[10px] font-bold text-[#1E507B]">
                        (الحالي)
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-2.5 text-center font-mono num-ltr border-b border-l border-slate-300">
                    {formatPlainNumber(r.issuedCount)}
                  </td>
                  <td className="px-4 py-2.5 text-center font-mono num-ltr border-b border-l border-slate-300">
                    {formatPlainNumber(r.issuedValue)}
                  </td>
                  <td className="px-4 py-2.5 text-center font-mono num-ltr border-b border-l border-slate-300">
                    {formatPlainNumber(r.collectedCount)}
                  </td>
                  <td className="px-4 py-2.5 text-center font-mono num-ltr border-b border-l border-slate-300">
                    {formatPlainNumber(r.collectedValue)}
                  </td>
                  <td
                    className={`px-4 py-2.5 text-center font-mono num-ltr border-b border-l border-slate-300 ${
                      r.unpaidCount > 0 ? 'text-red-800 font-bold' : ''
                    }`}
                  >
                    {formatPlainNumber(r.unpaidCount)}
                  </td>
                  <td
                    className={`px-4 py-2.5 text-center font-mono num-ltr border-b border-slate-300 ${
                      r.unpaidValue > 0 ? 'text-red-800 font-bold' : ''
                    }`}
                  >
                    {formatPlainNumber(r.unpaidValue)}
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="bg-[#1E507B] text-white font-bold text-base">
                <td className="px-4 py-3 text-center border-l border-white/25">الإجمالي</td>
                <td className="px-4 py-3 text-center font-mono num-ltr border-l border-white/25">
                  {formatPlainNumber(monthly.totals.issuedCount)}
                </td>
                <td className="px-4 py-3 text-center font-mono num-ltr border-l border-white/25">
                  {formatPlainNumber(monthly.totals.issuedValue)}
                </td>
                <td className="px-4 py-3 text-center font-mono num-ltr border-l border-white/25">
                  {formatPlainNumber(monthly.totals.collectedCount)}
                </td>
                <td className="px-4 py-3 text-center font-mono num-ltr border-l border-white/25">
                  {formatPlainNumber(monthly.totals.collectedValue)}
                </td>
                <td className="px-4 py-3 text-center font-mono num-ltr border-l border-white/25">
                  {formatPlainNumber(monthly.totals.unpaidCount)}
                </td>
                <td className="px-4 py-3 text-center font-mono num-ltr">
                  {formatPlainNumber(monthly.totals.unpaidValue)}
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      </div>

      {/* 1. Executive Summary Numbers */}
      <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-8 bg-white border border-slate-200 rounded-md divide-y md:divide-y-0 md:divide-x md:divide-x-reverse divide-slate-200">
        <div className="p-3.5">
          <div className="text-[11px] text-slate-500">إجمالي الحجوزات</div>
          <div className="text-xl font-mono font-bold text-slate-900 mt-1">{full.totalBookings}</div>
        </div>
        <div className="p-3.5">
          <div className="text-[11px] text-slate-500">إجمالي المبالغ</div>
          <div className="text-sm font-mono font-bold text-slate-900 mt-1.5">
            {formatCurrency(full.totalAmount)}
          </div>
        </div>
        <div className="p-3.5 bg-emerald-50/40">
          <div className="text-[11px] text-emerald-900">إجمالي المحصل</div>
          <div className="text-sm font-mono font-bold text-emerald-700 mt-1.5">
            {formatCurrency(full.totalCollected)}
          </div>
        </div>
        <div className="p-3.5">
          <div className="text-[11px] text-slate-500">نسبة التحصيل</div>
          <div className="text-lg font-mono font-bold text-[#0F2744] mt-1">
            {full.collectionPercent}%
          </div>
        </div>
        <div className="p-3.5 bg-red-50/40">
          <div className="text-[11px] text-red-900">المتبقي غير مسدد</div>
          <div className="text-sm font-mono font-bold text-red-700 mt-1.5">
            {formatCurrency(full.totalUnpaid)}
          </div>
        </div>
        <div className="p-3.5">
          <div className="text-[11px] text-slate-500">بالخارج حالياً</div>
          <div className="text-xl font-mono font-bold text-slate-900 mt-1">{full.activeOut}</div>
        </div>
        <div className="p-3.5">
          <div className="text-[11px] text-slate-500">تم تفريغها</div>
          <div className="text-xl font-mono font-bold text-emerald-700 mt-1">{full.returned}</div>
        </div>
        <div className="p-3.5">
          <div className="text-[11px] text-slate-500">متأخر عن السحب</div>
          <div className="text-xl font-mono font-bold text-red-700 mt-1">{full.overdue}</div>
        </div>
      </div>

      {/* 2. Payment Methods Table + Drivers Table */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Payment Methods */}
        <div className="bg-white border border-slate-200 rounded-md overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-200 bg-slate-50/70">
            <h3 className="text-xs font-bold text-[#0F2744]">أولاً: الحساب حسب طريقة الدفع</h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs border-collapse whitespace-nowrap">
              <thead>
                <tr className="bg-slate-100 text-slate-800 border-b border-slate-200">
                  <th className="px-3 py-2 text-right font-bold border-l border-slate-200">طريقة الدفع</th>
                  <th className="px-3 py-2 text-center font-bold border-l border-slate-200">العدد</th>
                  <th className="px-3 py-2 text-center font-bold border-l border-slate-200">المطلوب</th>
                  <th className="px-3 py-2 text-center font-bold border-l border-slate-200">المحصل</th>
                  <th className="px-3 py-2 text-center font-bold">المتبقي</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {full.paymentMethods.map((pm) => (
                  <tr key={pm.method}>
                    <td className="px-3 py-2.5 text-right font-semibold text-slate-900 border-l border-slate-200">
                      {pm.label}
                    </td>
                    <td className="px-3 py-2.5 text-center font-mono border-l border-slate-200">
                      {pm.count}
                    </td>
                    <td className="px-3 py-2.5 text-center font-mono border-l border-slate-200">
                      {formatCurrency(pm.amount)}
                    </td>
                    <td className="px-3 py-2.5 text-center font-mono font-semibold text-emerald-700 border-l border-slate-200">
                      {formatCurrency(pm.collected)}
                    </td>
                    <td
                      className={`px-3 py-2.5 text-center font-mono font-semibold ${
                        pm.unpaid > 0 ? 'text-red-700' : 'text-slate-400'
                      }`}
                    >
                      {formatCurrency(pm.unpaid)}
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="bg-slate-100 border-t-2 border-[#0F2744] font-bold text-slate-900">
                  <td className="px-3 py-2.5 text-right border-l border-slate-200">الإجمالي</td>
                  <td className="px-3 py-2.5 text-center font-mono border-l border-slate-200">
                    {full.totalBookings}
                  </td>
                  <td className="px-3 py-2.5 text-center font-mono border-l border-slate-200">
                    {formatCurrency(full.totalAmount)}
                  </td>
                  <td className="px-3 py-2.5 text-center font-mono text-emerald-800 border-l border-slate-200">
                    {formatCurrency(full.totalCollected)}
                  </td>
                  <td className="px-3 py-2.5 text-center font-mono text-red-700">
                    {formatCurrency(full.totalUnpaid)}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        </div>

        {/* Drivers Summary */}
        <div className="bg-white border border-slate-200 rounded-md overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-200 bg-slate-50/70">
            <h3 className="text-xs font-bold text-[#0F2744]">ثانياً: عدد مشاوير السائقين</h3>
          </div>
          {full.drivers.length === 0 ? (
            <div className="py-12 text-center text-xs text-slate-400">
              لا توجد حركات مسجلة للسائقين بعد.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs border-collapse whitespace-nowrap">
                <thead>
                  <tr className="bg-slate-100 text-slate-800 border-b border-slate-200">
                    <th className="px-3 py-2 text-right font-bold border-l border-slate-200">اسم السائق</th>
                    <th className="px-3 py-2 text-center font-bold border-l border-slate-200">توصيل</th>
                    <th className="px-3 py-2 text-center font-bold border-l border-slate-200">تفريغ</th>
                    <th className="px-3 py-2 text-center font-bold">إجمالي الحركات</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {full.drivers.map((d) => (
                    <tr key={d.name}>
                      <td className="px-3 py-2.5 text-right font-semibold text-slate-900 border-l border-slate-200">
                        {d.name}
                      </td>
                      <td className="px-3 py-2.5 text-center font-mono text-sky-800 border-l border-slate-200">
                        {d.deliveries}
                      </td>
                      <td className="px-3 py-2.5 text-center font-mono text-red-700 border-l border-slate-200">
                        {d.pickups}
                      </td>
                      <td className="px-3 py-2.5 text-center font-mono font-bold text-slate-900">
                        {d.total}
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="bg-slate-100 border-t-2 border-[#0F2744] font-bold text-slate-900">
                    <td className="px-3 py-2.5 text-right border-l border-slate-200">الإجمالي</td>
                    <td className="px-3 py-2.5 text-center font-mono text-sky-800 border-l border-slate-200">
                      {full.driverTotals.deliveries}
                    </td>
                    <td className="px-3 py-2.5 text-center font-mono text-red-700 border-l border-slate-200">
                      {full.driverTotals.pickups}
                    </td>
                    <td className="px-3 py-2.5 text-center font-mono">
                      {full.driverTotals.total}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          )}
        </div>
      </div>

      {/* 3. Districts Table (Replaces BarChart!) */}
      <div className="bg-white border border-slate-200 rounded-md overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 bg-slate-50/70">
          <h3 className="text-xs font-bold text-[#0F2744]">
            ثالثاً: الإيرادات والتحصيل حسب الحي / المنطقة ({full.districts.length} منطقة)
          </h3>
        </div>
        {full.districts.length === 0 ? (
          <div className="py-10 text-center text-xs text-slate-400">
            لا توجد بيانات مسجلة لعرض تقرير الأحياء.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs border-collapse whitespace-nowrap">
              <thead>
                <tr className="bg-[#0F2744] text-white">
                  <th className="px-3 py-2.5 text-right border-l border-white/15">الحي / المنطقة</th>
                  <th className="px-3 py-2.5 text-center border-l border-white/15">عدد الحجوزات</th>
                  <th className="px-3 py-2.5 text-center border-l border-white/15">إجمالي المبالغ</th>
                  <th className="px-3 py-2.5 text-center border-l border-white/15">المحصل</th>
                  <th className="px-3 py-2.5 text-center border-l border-white/15">المتبقي</th>
                  <th className="px-3 py-2.5 text-center">نسبة التحصيل</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {full.districts.map((d, idx) => (
                  <tr key={d.district} className={idx % 2 === 1 ? 'bg-slate-50/50' : 'bg-white'}>
                    <td className="px-3 py-2.5 text-right font-semibold text-slate-900 border-l border-slate-200">
                      {d.district}
                    </td>
                    <td className="px-3 py-2.5 text-center font-mono border-l border-slate-200">
                      {d.count}
                    </td>
                    <td className="px-3 py-2.5 text-center font-mono border-l border-slate-200">
                      {formatCurrency(d.amount)}
                    </td>
                    <td className="px-3 py-2.5 text-center font-mono font-semibold text-emerald-700 border-l border-slate-200">
                      {formatCurrency(d.collected)}
                    </td>
                    <td
                      className={`px-3 py-2.5 text-center font-mono font-semibold border-l border-slate-200 ${
                        d.unpaid > 0 ? 'text-red-700' : 'text-slate-400'
                      }`}
                    >
                      {formatCurrency(d.unpaid)}
                    </td>
                    <td className="px-3 py-2.5 text-center font-mono font-bold text-[#0F2744]">
                      {d.collectionPercent}%
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="bg-slate-100 border-t-2 border-[#0F2744] font-bold text-slate-900">
                  <td className="px-3 py-2.5 text-right border-l border-slate-200">الإجمالي العام</td>
                  <td className="px-3 py-2.5 text-center font-mono border-l border-slate-200">
                    {full.totalBookings}
                  </td>
                  <td className="px-3 py-2.5 text-center font-mono border-l border-slate-200">
                    {formatCurrency(full.totalAmount)}
                  </td>
                  <td className="px-3 py-2.5 text-center font-mono text-emerald-800 border-l border-slate-200">
                    {formatCurrency(full.totalCollected)}
                  </td>
                  <td className="px-3 py-2.5 text-center font-mono text-red-700 border-l border-slate-200">
                    {formatCurrency(full.totalUnpaid)}
                  </td>
                  <td className="px-3 py-2.5 text-center font-mono text-[#0F2744]">
                    {full.collectionPercent}%
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        )}
      </div>

      {/* 4. Outstanding Unpaid Bookings */}
      <div className="bg-white border border-slate-200 rounded-md overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 bg-red-50/40 flex items-center justify-between">
          <h3 className="text-xs font-bold text-red-900">
            رابعاً: المبالغ المتبقية على العملاء ({full.unpaidBookings.length} عميل)
          </h3>
          <span className="text-xs font-mono font-bold text-red-800">
            الإجمالي: {formatCurrency(full.totalUnpaid)}
          </span>
        </div>
        {full.unpaidBookings.length === 0 ? (
          <div className="py-8 text-center text-xs font-semibold text-emerald-700">
            ممتاز! جميع الحجوزات مسددة بالكامل ولا توجد مبالغ متبقية.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs border-collapse whitespace-nowrap">
              <thead>
                <tr className="bg-slate-100 text-slate-800 border-b border-slate-200">
                  <th className="px-3 py-2 text-center font-bold border-l border-slate-200">رقم الحاوية</th>
                  <th className="px-3 py-2 text-right font-bold border-l border-slate-200">العميل</th>
                  <th className="px-3 py-2 text-center font-bold border-l border-slate-200">الجوال</th>
                  <th className="px-3 py-2 text-right font-bold border-l border-slate-200">الحي</th>
                  <th className="px-3 py-2 text-center font-bold border-l border-slate-200">المطلوب</th>
                  <th className="px-3 py-2 text-center font-bold border-l border-slate-200">المدفوع</th>
                  <th className="px-3 py-2 text-center font-bold">المتبقي</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {full.unpaidBookings.map((b) => (
                  <tr key={b.id}>
                    <td className="px-3 py-2.5 text-center font-mono font-bold text-slate-900 border-l border-slate-200">
                      {b.containerNumber}
                    </td>
                    <td className="px-3 py-2.5 text-right text-slate-900 border-l border-slate-200">
                      {b.customerName || '—'}
                    </td>
                    <td className="px-3 py-2.5 text-center font-mono num-ltr text-slate-700 border-l border-slate-200">
                      {b.customerPhone || '—'}
                    </td>
                    <td className="px-3 py-2.5 text-right text-slate-700 border-l border-slate-200">
                      {b.district || '—'}
                    </td>
                    <td className="px-3 py-2.5 text-center font-mono border-l border-slate-200">
                      {formatCurrency(b.amount)}
                    </td>
                    <td className="px-3 py-2.5 text-center font-mono text-emerald-700 border-l border-slate-200">
                      {formatCurrency(b.collected)}
                    </td>
                    <td className="px-3 py-2.5 text-center font-mono font-bold text-red-700">
                      {formatCurrency(b.unpaidAmount)}
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="bg-slate-100 border-t-2 border-red-800 font-bold text-slate-900">
                  <td colSpan={4} className="px-3 py-2.5 text-right border-l border-slate-200">
                    إجمالي المستحقات ({full.unpaidBookings.length})
                  </td>
                  <td className="px-3 py-2.5 text-center font-mono border-l border-slate-200">
                    {formatCurrency(full.unpaidBookings.reduce((s, b) => s + b.amount, 0))}
                  </td>
                  <td className="px-3 py-2.5 text-center font-mono text-emerald-800 border-l border-slate-200">
                    {formatCurrency(full.unpaidBookings.reduce((s, b) => s + b.collected, 0))}
                  </td>
                  <td className="px-3 py-2.5 text-center font-mono text-red-700">
                    {formatCurrency(full.totalUnpaid)}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
