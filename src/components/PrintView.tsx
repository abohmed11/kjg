import type { CompanySettings, ComputedBooking, PrintDocument } from '../types';
import {
  filterBookingsByDateRange,
  formatCurrency,
  formatDisplayDate,
  formatPlainNumber,
  PAYMENT_METHOD_LABELS,
  roundMoney,
  STATUS_LABELS,
  summarizeDateRangeReport,
  summarizeFullReport,
  summarizeMonthlyCollectionReport,
  todayISO,
} from '../utils/calculations';
import { ContractDocumentView } from './ContractDocumentView';

interface PrintViewProps {
  doc: PrintDocument;
  settings: CompanySettings;
  allBookings?: ComputedBooking[];
}

export function PrintView({ doc, settings, allBookings = [] }: PrintViewProps) {
  if (!doc) return null;

  const Header = ({ title, refNumber }: { title: string; refNumber?: string }) => (
    <div className="flex items-start justify-between border-b-2 border-[#0F2744] pb-4 mb-6">
      <div>
        <h1 className="text-xl font-bold text-[#0F2744]">{settings.companyName}</h1>
        <div className="text-xs text-slate-600 mt-1 space-x-2 space-x-reverse">
          {settings.city && <span>{settings.city}</span>}
          {settings.address && <span>· {settings.address}</span>}
          {settings.phone && (
            <span>
              · هاتف: <span className="font-mono num-ltr">{settings.phone}</span>
            </span>
          )}
        </div>
        <div className="text-xs text-slate-600 mt-0.5 space-x-2 space-x-reverse">
          {settings.commercialReg && (
            <span>
              سجل تجاري: <span className="font-mono num-ltr">{settings.commercialReg}</span>
            </span>
          )}
          {settings.taxNumber && (
            <span>
              · الرقم الضريبي: <span className="font-mono num-ltr">{settings.taxNumber}</span>
            </span>
          )}
        </div>
      </div>
      <div className="text-left">
        <div className="text-lg font-bold text-slate-900">{title}</div>
        {refNumber && (
          <div className="text-xs text-slate-600 mt-1">
            رقم المستند: <strong className="font-mono num-ltr">{refNumber}</strong>
          </div>
        )}
      </div>
    </div>
  );

  if (doc.type === 'receipt') {
    const b = doc.booking;
    return (
      <div className="print-only print-area p-8 text-slate-900 bg-white" dir="rtl">
        <Header title="سند قبض / إيصال استلام" refNumber={b.receiptNumber || `REC-${b.containerNumber}`} />
        <div className="grid grid-cols-2 gap-4 text-sm mb-6 bg-slate-50 border border-slate-200 p-4 rounded">
          <div>
            استلمنا من السادة / <strong>{b.customerName || 'العميل'}</strong>
          </div>
          <div>
            رقم الجوال: <strong className="font-mono num-ltr">{b.customerPhone || '—'}</strong>
          </div>
          <div>
            الموقع: <strong>{b.city || ''} - {b.district || '—'}</strong>
          </div>
          <div>
            تاريخ التحويل/القبض:{' '}
            <strong className="font-mono num-ltr">{formatDisplayDate(b.transferDate || b.deliveryDate)}</strong>
          </div>
        </div>

        <table className="w-full text-sm border-collapse border border-slate-300 mb-6">
          <thead>
            <tr className="bg-[#0F2744] text-white">
              <th className="border border-slate-300 p-2.5 text-right">البيان</th>
              <th className="border border-slate-300 p-2.5 text-center">رقم الحاوية</th>
              <th className="border border-slate-300 p-2.5 text-center">تاريخ التوصيل</th>
              <th className="border border-slate-300 p-2.5 text-center">طريقة الدفع</th>
              <th className="border border-slate-300 p-2.5 text-left">المبلغ (ر.س)</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td className="border border-slate-300 p-3">
                إيجار حاوية ({b.containerSize || '12 ياردة'}) — مدة {b.requiredDays} يوم
              </td>
              <td className="border border-slate-300 p-3 text-center font-mono">{b.containerNumber}</td>
              <td className="border border-slate-300 p-3 text-center font-mono num-ltr">
                {formatDisplayDate(b.deliveryDate)}
              </td>
              <td className="border border-slate-300 p-3 text-center">
                {b.paymentNote || PAYMENT_METHOD_LABELS[b.paymentMethod]}
              </td>
              <td className="border border-slate-300 p-3 text-left font-mono font-semibold">
                {formatCurrency(b.amount)}
              </td>
            </tr>
          </tbody>
        </table>

        <div className="grid grid-cols-3 gap-4 text-sm border border-slate-300 p-4 rounded mb-12">
          <div>
            إجمالي المبلغ: <strong className="font-mono">{formatCurrency(b.amount)}</strong>
          </div>
          <div className="text-emerald-800">
            المبلغ المحصل: <strong className="font-mono">{formatCurrency(b.collected)}</strong>
          </div>
          <div className={b.unpaidAmount > 0 ? 'text-red-700' : 'text-slate-700'}>
            المتبقي: <strong className="font-mono">{formatCurrency(b.unpaidAmount)}</strong>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-12 text-sm text-center mt-16">
          <div>
            <div className="font-semibold mb-10">توقيع المستلم / المحاسب</div>
            <div className="border-t border-slate-400 pt-2 text-xs text-slate-500">الاسم والتوقيع</div>
          </div>
          <div>
            <div className="font-semibold mb-10">ختم المؤسسة</div>
            <div className="border-t border-slate-400 pt-2 text-xs text-slate-500">الختم الرسمي</div>
          </div>
        </div>
      </div>
    );
  }

  if (doc.type === 'delivery-slip') {
    const b = doc.booking;
    return (
      <div className="print-only print-area p-8 text-slate-900 bg-white" dir="rtl">
        <Header title="أمر توصيل حاوية" refNumber={`DLV-${b.containerNumber}`} />
        <div className="grid grid-cols-2 gap-4 text-sm border border-slate-300 p-5 rounded mb-6">
          <div>رقم الحاوية: <strong className="font-mono text-base">{b.containerNumber}</strong></div>
          <div>المقاس: <strong>{b.containerSize || '12 ياردة'}</strong></div>
          <div>تاريخ التوصيل: <strong className="font-mono num-ltr">{formatDisplayDate(b.deliveryDate)}</strong></div>
          <div>تاريخ التفريغ المتوقع: <strong className="font-mono num-ltr">{formatDisplayDate(b.calculatedPickupDate)}</strong></div>
          <div>اسم العميل: <strong>{b.customerName || '—'}</strong></div>
          <div>رقم الجوال: <strong className="font-mono num-ltr">{b.customerPhone || '—'}</strong></div>
          <div>المدينة / الحي: <strong>{b.city || ''} — {b.district || '—'}</strong></div>
          <div>معلم واضح: <strong>{b.landmark || '—'}</strong></div>
          <div>سائق التوصيل: <strong>{b.deliveryDriver || '—'}</strong></div>
          <div>رقم الشاحنة: <strong className="font-mono">{b.deliveryTruck || '—'}</strong></div>
        </div>
        {b.details && (
          <div className="text-sm border border-slate-300 p-4 rounded mb-10">
            <strong>ملاحظات:</strong> {b.details}
          </div>
        )}
        <div className="grid grid-cols-2 gap-12 text-sm text-center mt-16">
          <div>
            <div className="font-semibold mb-10">توقيع السائق</div>
            <div className="border-t border-slate-400 pt-2 text-xs text-slate-500">{b.deliveryDriver || '—'}</div>
          </div>
          <div>
            <div className="font-semibold mb-10">توقيع العميل بالاستلام</div>
            <div className="border-t border-slate-400 pt-2 text-xs text-slate-500">أقر باستلام الحاوية بحالة سليمة</div>
          </div>
        </div>
      </div>
    );
  }

  if (doc.type === 'contract') {
    return (
      <div className="print-only print-area bg-white">
        <ContractDocumentView contract={doc.contract} settings={settings} />
      </div>
    );
  }

  if (doc.type === 'quote') {
    const q = doc.quote;
    const subtotal = roundMoney(q.quantity * q.unitPrice);
    const afterDiscount = roundMoney(Math.max(0, subtotal - q.discountAmount));
    const vatVal = q.includeVat ? roundMoney(afterDiscount * (settings.vatRate / 100)) : 0;
    const total = roundMoney(afterDiscount + vatVal);

    return (
      <div className="print-only print-area p-8 text-slate-900 bg-white" dir="rtl">
        <Header title="عرض سعر رسمي" refNumber={q.quoteNumber} />
        <div className="grid grid-cols-2 gap-4 text-sm bg-slate-50 border border-slate-200 p-4 rounded mb-6">
          <div>السادة / <strong>{q.customerName}</strong></div>
          <div>رقم الجوال: <strong className="font-mono num-ltr">{q.phone || '—'}</strong></div>
          <div>المدينة: <strong>{q.city || '—'}</strong></div>
          <div>صالح حتى: <strong className="font-mono num-ltr">{formatDisplayDate(q.validUntil)}</strong></div>
        </div>

        <table className="w-full text-sm border-collapse border border-slate-300 mb-6">
          <thead>
            <tr className="bg-[#0F2744] text-white">
              <th className="border border-slate-300 p-2.5 text-right">البيان / الخدمة</th>
              <th className="border border-slate-300 p-2.5 text-center">الكمية</th>
              <th className="border border-slate-300 p-2.5 text-center">سعر الوحدة</th>
              <th className="border border-slate-300 p-2.5 text-left">الإجمالي</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td className="border border-slate-300 p-3">
                تأجير وتفريغ حاوية مقاس ({q.containerSize || '12 ياردة'})
              </td>
              <td className="border border-slate-300 p-3 text-center font-mono">{q.quantity}</td>
              <td className="border border-slate-300 p-3 text-center font-mono">
                {formatCurrency(q.unitPrice)}
              </td>
              <td className="border border-slate-300 p-3 text-left font-mono">
                {formatCurrency(subtotal)}
              </td>
            </tr>
          </tbody>
        </table>

        <div className="mr-auto w-72 text-sm space-y-2 border border-slate-300 p-4 rounded mb-8">
          <div className="flex justify-between">
            <span>المجموع الفرعي:</span>
            <span className="font-mono">{formatCurrency(subtotal)}</span>
          </div>
          {q.discountAmount > 0 && (
            <div className="flex justify-between text-red-700">
              <span>الخصم:</span>
              <span className="font-mono">- {formatCurrency(q.discountAmount)}</span>
            </div>
          )}
          {q.includeVat && (
            <div className="flex justify-between">
              <span>ضريبة القيمة المضافة ({settings.vatRate}%):</span>
              <span className="font-mono">{formatCurrency(vatVal)}</span>
            </div>
          )}
          <div className="flex justify-between font-bold text-base border-t border-slate-300 pt-2">
            <span>الإجمالي النهائي:</span>
            <span className="font-mono">{formatCurrency(total)}</span>
          </div>
        </div>

        {q.notes && (
          <div className="text-xs text-slate-700 border border-slate-200 bg-slate-50 p-4 rounded">
            <strong>ملاحظات وشروط العرض:</strong> {q.notes}
          </div>
        )}
      </div>
    );
  }

  if (doc.type === 'full-report') {
    const year = doc.year || Number(todayISO().slice(0, 4)) || 2026;
    const hasFilter = Boolean(doc.fromDate || doc.toDate);
    const scopedBookings = hasFilter
      ? filterBookingsByDateRange(allBookings, doc.fromDate || '', doc.toDate || '')
      : allBookings;
    const monthly = summarizeMonthlyCollectionReport(allBookings, year);
    const periodSummary = hasFilter
      ? summarizeDateRangeReport(allBookings, doc.fromDate || '2000-01-01', doc.toDate || '2099-12-31')
      : null;
    const full = summarizeFullReport(scopedBookings);
    const titleText = hasFilter
      ? `تقرير الفترة من ${doc.fromDate ? formatDisplayDate(doc.fromDate) : 'البداية'} إلى ${doc.toDate ? formatDisplayDate(doc.toDate) : 'اليوم'}`
      : `التقرير الشهري والشامل — سنة ${year}`;
    return (
      <div className="print-only print-area p-6 text-slate-900 bg-white space-y-5" dir="rtl">
        <Header title={titleText} />

        {periodSummary && periodSummary.dailyBreakdown.length > 0 && (
          <div>
            <h3 className="text-xs font-bold mb-1.5 text-[#1E507B]">
              تقرير الأيام المختارة
            </h3>
            <table className="w-full text-xs border-collapse border border-slate-400">
              <thead>
                <tr className="bg-[#3376A3] text-white font-bold">
                  <th className="border border-slate-400 p-1.5">التاريخ</th>
                  <th className="border border-slate-400 p-1.5">عدد الإيصالات المصدرة</th>
                  <th className="border border-slate-400 p-1.5">قيمة الإيصالات المصدرة</th>
                  <th className="border border-slate-400 p-1.5">عدد الإيصالات المحصلة</th>
                  <th className="border border-slate-400 p-1.5">قيمة التحصيل</th>
                  <th className="border border-slate-400 p-1.5">عدد غير المحصلة</th>
                  <th className="border border-slate-400 p-1.5">المتبقي</th>
                </tr>
              </thead>
              <tbody>
                {periodSummary.dailyBreakdown.map((r, idx) => (
                  <tr key={r.date} className={idx % 2 === 0 ? 'bg-[#E3E8EE]' : 'bg-white'}>
                    <td className="border border-slate-400 p-1 text-center font-semibold">
                      {r.weekday} ({formatDisplayDate(r.date)})
                    </td>
                    <td className="border border-slate-400 p-1 text-center font-mono">{formatPlainNumber(r.issuedCount)}</td>
                    <td className="border border-slate-400 p-1 text-center font-mono">{formatPlainNumber(r.issuedValue)}</td>
                    <td className="border border-slate-400 p-1 text-center font-mono">{formatPlainNumber(r.collectedCount)}</td>
                    <td className="border border-slate-400 p-1 text-center font-mono">{formatPlainNumber(r.collectedValue)}</td>
                    <td className="border border-slate-400 p-1 text-center font-mono">{formatPlainNumber(r.unpaidCount)}</td>
                    <td className="border border-slate-400 p-1 text-center font-mono">{formatPlainNumber(r.unpaidValue)}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="bg-[#1E507B] text-white font-bold">
                  <td className="border border-slate-400 p-1.5 text-center">الإجمالي</td>
                  <td className="border border-slate-400 p-1.5 text-center font-mono">{formatPlainNumber(periodSummary.breakdownTotals.issuedCount)}</td>
                  <td className="border border-slate-400 p-1.5 text-center font-mono">{formatPlainNumber(periodSummary.breakdownTotals.issuedValue)}</td>
                  <td className="border border-slate-400 p-1.5 text-center font-mono">{formatPlainNumber(periodSummary.breakdownTotals.collectedCount)}</td>
                  <td className="border border-slate-400 p-1.5 text-center font-mono">{formatPlainNumber(periodSummary.breakdownTotals.collectedValue)}</td>
                  <td className="border border-slate-400 p-1.5 text-center font-mono">{formatPlainNumber(periodSummary.breakdownTotals.unpaidCount)}</td>
                  <td className="border border-slate-400 p-1.5 text-center font-mono">{formatPlainNumber(periodSummary.breakdownTotals.unpaidValue)}</td>
                </tr>
              </tfoot>
            </table>
          </div>
        )}

        <div>
          <h3 className="text-xs font-bold mb-1.5 text-[#1E507B]">
            تقرير الإيصالات والتحصيل الشهري — {year}
          </h3>
          <table className="w-full text-xs border-collapse border border-slate-400">
            <thead>
              <tr className="bg-[#3376A3] text-white font-bold">
                <th className="border border-slate-400 p-1.5">الشهر</th>
                <th className="border border-slate-400 p-1.5">عدد الإيصالات المصدرة</th>
                <th className="border border-slate-400 p-1.5">قيمة الإيصالات المصدرة</th>
                <th className="border border-slate-400 p-1.5">عدد الإيصالات المحصلة</th>
                <th className="border border-slate-400 p-1.5">قيمة التحصيل</th>
                <th className="border border-slate-400 p-1.5">عدد غير المحصلة</th>
                <th className="border border-slate-400 p-1.5">المتبقي</th>
              </tr>
            </thead>
            <tbody>
              {monthly.rows.map((r, idx) => (
                <tr
                  key={r.monthKey}
                  className={
                    r.isCurrentMonth
                      ? 'bg-[#9BD0EB] font-bold'
                      : idx % 2 === 0
                      ? 'bg-[#E3E8EE]'
                      : 'bg-white'
                  }
                >
                  <td className="border border-slate-400 p-1 text-center font-semibold">{r.monthName}</td>
                  <td className="border border-slate-400 p-1 text-center font-mono">{formatPlainNumber(r.issuedCount)}</td>
                  <td className="border border-slate-400 p-1 text-center font-mono">{formatPlainNumber(r.issuedValue)}</td>
                  <td className="border border-slate-400 p-1 text-center font-mono">{formatPlainNumber(r.collectedCount)}</td>
                  <td className="border border-slate-400 p-1 text-center font-mono">{formatPlainNumber(r.collectedValue)}</td>
                  <td className="border border-slate-400 p-1 text-center font-mono">{formatPlainNumber(r.unpaidCount)}</td>
                  <td className="border border-slate-400 p-1 text-center font-mono">{formatPlainNumber(r.unpaidValue)}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="bg-[#1E507B] text-white font-bold">
                <td className="border border-slate-400 p-1.5 text-center">الإجمالي</td>
                <td className="border border-slate-400 p-1.5 text-center font-mono">{formatPlainNumber(monthly.totals.issuedCount)}</td>
                <td className="border border-slate-400 p-1.5 text-center font-mono">{formatPlainNumber(monthly.totals.issuedValue)}</td>
                <td className="border border-slate-400 p-1.5 text-center font-mono">{formatPlainNumber(monthly.totals.collectedCount)}</td>
                <td className="border border-slate-400 p-1.5 text-center font-mono">{formatPlainNumber(monthly.totals.collectedValue)}</td>
                <td className="border border-slate-400 p-1.5 text-center font-mono">{formatPlainNumber(monthly.totals.unpaidCount)}</td>
                <td className="border border-slate-400 p-1.5 text-center font-mono">{formatPlainNumber(monthly.totals.unpaidValue)}</td>
              </tr>
            </tfoot>
          </table>
        </div>

        <div className="grid grid-cols-4 gap-3 text-xs border border-slate-300 p-3 rounded">
          <div>إجمالي الحجوزات: <strong className="font-mono">{full.totalBookings}</strong></div>
          <div>إجمالي المبالغ: <strong className="font-mono">{formatCurrency(full.totalAmount)}</strong></div>
          <div>إجمالي المحصل: <strong className="font-mono text-emerald-800">{formatCurrency(full.totalCollected)}</strong></div>
          <div>المتبقي: <strong className="font-mono text-red-700">{formatCurrency(full.totalUnpaid)}</strong></div>
          <div>نسبة التحصيل: <strong className="font-mono">{full.collectionPercent}%</strong></div>
          <div>بالخارج: <strong className="font-mono">{full.activeOut}</strong></div>
          <div>تم تفريغها: <strong className="font-mono">{full.returned}</strong></div>
          <div>متأخر عن السحب: <strong className="font-mono text-red-700">{full.overdue}</strong></div>
        </div>

        <div>
          <h3 className="text-xs font-bold mb-1.5">أولاً: ملخص طرق الدفع</h3>
          <table className="w-full text-xs border-collapse border border-slate-300">
            <thead>
              <tr className="bg-[#0F2744] text-white">
                <th className="border border-slate-300 p-1.5 text-right">طريقة الدفع</th>
                <th className="border border-slate-300 p-1.5">العدد</th>
                <th className="border border-slate-300 p-1.5">المطلوب</th>
                <th className="border border-slate-300 p-1.5">المحصل</th>
                <th className="border border-slate-300 p-1.5">المتبقي</th>
              </tr>
            </thead>
            <tbody>
              {full.paymentMethods.map((pm) => (
                <tr key={pm.method}>
                  <td className="border border-slate-300 p-1.5 font-semibold">{pm.label}</td>
                  <td className="border border-slate-300 p-1.5 text-center font-mono">{pm.count}</td>
                  <td className="border border-slate-300 p-1.5 text-center font-mono">{formatCurrency(pm.amount)}</td>
                  <td className="border border-slate-300 p-1.5 text-center font-mono">{formatCurrency(pm.collected)}</td>
                  <td className="border border-slate-300 p-1.5 text-center font-mono">{formatCurrency(pm.unpaid)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div>
          <h3 className="text-xs font-bold mb-1.5">ثانياً: ملخص الأحياء / المناطق</h3>
          <table className="w-full text-xs border-collapse border border-slate-300">
            <thead>
              <tr className="bg-[#0F2744] text-white">
                <th className="border border-slate-300 p-1.5 text-right">الحي / المنطقة</th>
                <th className="border border-slate-300 p-1.5">العدد</th>
                <th className="border border-slate-300 p-1.5">المطلوب</th>
                <th className="border border-slate-300 p-1.5">المحصل</th>
                <th className="border border-slate-300 p-1.5">المتبقي</th>
                <th className="border border-slate-300 p-1.5">نسبة التحصيل</th>
              </tr>
            </thead>
            <tbody>
              {full.districts.map((d) => (
                <tr key={d.district}>
                  <td className="border border-slate-300 p-1.5 font-semibold">{d.district}</td>
                  <td className="border border-slate-300 p-1.5 text-center font-mono">{d.count}</td>
                  <td className="border border-slate-300 p-1.5 text-center font-mono">{formatCurrency(d.amount)}</td>
                  <td className="border border-slate-300 p-1.5 text-center font-mono">{formatCurrency(d.collected)}</td>
                  <td className="border border-slate-300 p-1.5 text-center font-mono">{formatCurrency(d.unpaid)}</td>
                  <td className="border border-slate-300 p-1.5 text-center font-mono">{d.collectionPercent}%</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {full.drivers.length > 0 && (
          <div>
            <h3 className="text-xs font-bold mb-1.5">ثالثاً: مشاوير السائقين</h3>
            <table className="w-full text-xs border-collapse border border-slate-300">
              <thead>
                <tr className="bg-[#0F2744] text-white">
                  <th className="border border-slate-300 p-1.5 text-right">السائق</th>
                  <th className="border border-slate-300 p-1.5">توصيل</th>
                  <th className="border border-slate-300 p-1.5">تفريغ</th>
                  <th className="border border-slate-300 p-1.5">الإجمالي</th>
                </tr>
              </thead>
              <tbody>
                {full.drivers.map((d) => (
                  <tr key={d.name}>
                    <td className="border border-slate-300 p-1.5 font-semibold">{d.name}</td>
                    <td className="border border-slate-300 p-1.5 text-center font-mono">{d.deliveries}</td>
                    <td className="border border-slate-300 p-1.5 text-center font-mono">{d.pickups}</td>
                    <td className="border border-slate-300 p-1.5 text-center font-mono font-bold">{d.total}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    );
  }

  // Daily / Date-Range report print
  const daily = summarizeDateRangeReport(allBookings, doc.date, doc.toDate || doc.date);
  const dailyTitle = daily.isSingleDay
    ? `التقرير اليومي (${formatDisplayDate(daily.fromDate)})`
    : `تقرير الفترة (${formatDisplayDate(daily.fromDate)} إلى ${formatDisplayDate(daily.toDate)})`;
  return (
    <div className="print-only print-area p-6 text-slate-900 bg-white space-y-4" dir="rtl">
      <Header title={dailyTitle} />

      <div className="grid grid-cols-5 gap-2 text-xs border border-slate-300 p-3 rounded text-center">
        <div>التوصيلات: <strong className="font-mono">{daily.deliveredCount}</strong></div>
        <div>التفريغات: <strong className="font-mono">{daily.pickedUpCount}</strong></div>
        <div>كاش: <strong className="font-mono">{formatCurrency(daily.cashCollected)}</strong></div>
        <div>تحويل: <strong className="font-mono">{formatCurrency(daily.transferCollected)}</strong></div>
        <div>إجمالي المحصل: <strong className="font-mono">{formatCurrency(daily.totalCollected)}</strong></div>
      </div>

      <table className="w-full text-xs border-collapse border border-slate-300">
        <thead>
          <tr className="bg-[#0F2744] text-white">
            {!daily.isSingleDay && <th className="border border-slate-300 p-2">التاريخ</th>}
            <th className="border border-slate-300 p-2">نوع الحركة</th>
            <th className="border border-slate-300 p-2">رقم الحاوية</th>
            <th className="border border-slate-300 p-2">العميل</th>
            <th className="border border-slate-300 p-2">الحي</th>
            <th className="border border-slate-300 p-2">الحالة</th>
            <th className="border border-slate-300 p-2">السائق</th>
            <th className="border border-slate-300 p-2">المبلغ</th>
            <th className="border border-slate-300 p-2">المحصل</th>
            <th className="border border-slate-300 p-2">المتبقي</th>
            <th className="border border-slate-300 p-2">الدفع</th>
          </tr>
        </thead>
        <tbody>
          {daily.rows.map((r) => {
            const b = r.booking;
            return (
              <tr key={b.id}>
                {!daily.isSingleDay && (
                  <td className="border border-slate-300 p-1.5 text-center font-mono num-ltr">
                    {formatDisplayDate(r.movementDate)}
                  </td>
                )}
                <td className="border border-slate-300 p-1.5 text-center font-semibold">
                  {r.movementLabels.join(' + ')}
                </td>
                <td className="border border-slate-300 p-1.5 text-center font-mono">{b.containerNumber}</td>
                <td className="border border-slate-300 p-1.5">{b.customerName || '—'}</td>
                <td className="border border-slate-300 p-1.5">{b.district || '—'}</td>
                <td className="border border-slate-300 p-1.5 text-center">{STATUS_LABELS[b.status]}</td>
                <td className="border border-slate-300 p-1.5">{r.driverLabel}</td>
                <td className="border border-slate-300 p-1.5 text-center font-mono">{formatCurrency(b.amount)}</td>
                <td className="border border-slate-300 p-1.5 text-center font-mono">
                  {r.isCollection ? formatCurrency(b.collected) : '—'}
                </td>
                <td className="border border-slate-300 p-1.5 text-center font-mono">
                  {formatCurrency(b.unpaidAmount)}
                </td>
                <td className="border border-slate-300 p-1.5 text-center">
                  {PAYMENT_METHOD_LABELS[b.paymentMethod]}
                </td>
              </tr>
            );
          })}
        </tbody>
        <tfoot>
          <tr className="bg-slate-100 font-bold">
            <td colSpan={daily.isSingleDay ? 6 : 7} className="border border-slate-300 p-2 text-right">
              الإجمالي ({daily.rows.length} حركة)
            </td>
            <td className="border border-slate-300 p-2 text-center font-mono">
              {formatCurrency(daily.totalAmountForMovements)}
            </td>
            <td className="border border-slate-300 p-2 text-center font-mono">
              {formatCurrency(daily.totalCollected)}
            </td>
            <td className="border border-slate-300 p-2 text-center font-mono">
              {formatCurrency(daily.totalUnpaidForMovements)}
            </td>
            <td className="border border-slate-300 p-2 text-center text-[10px]">
              عقود: {formatCurrency(daily.contractCollected + daily.otherCollected)}
            </td>
          </tr>
        </tfoot>
      </table>
    </div>
  );
}
