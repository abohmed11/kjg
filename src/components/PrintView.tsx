import type { CompanySettings, ComputedBooking, PrintDocument } from '../types';
import {
  formatCurrency,
  formatDisplayDate,
  PAYMENT_METHOD_LABELS,
} from '../utils/calculations';

interface PrintViewProps {
  doc: PrintDocument;
  settings: CompanySettings;
  dailyBookings?: ComputedBooking[];
}

export function PrintView({ doc, settings, dailyBookings = [] }: PrintViewProps) {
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
    const c = doc.contract;
    const subtotal = c.containerCount * c.tripPrice;
    const discountVal = c.contractType === 'discounted' ? (subtotal * c.discountPercent) / 100 : 0;
    const afterDiscount = subtotal - discountVal;
    const vatVal = c.includeVat ? afterDiscount * (settings.vatRate / 100) : 0;
    const total = afterDiscount + vatVal;

    return (
      <div className="print-only print-area p-8 text-slate-900 bg-white" dir="rtl">
        <Header
          title={c.contractType === 'discounted' ? 'عقد تأجير حاويات (مع خصم)' : 'عقد تأجير حاويات (بدون خصم)'}
          refNumber={c.contractNumber}
        />
        <div className="text-sm leading-7 space-y-4">
          <p>
            تم إبرام هذا العقد بين كل من:
            <br />
            <strong>الطرف الأول:</strong> {settings.companyName} — سجل تجاري:{' '}
            <span className="font-mono num-ltr">{settings.commercialReg || '—'}</span>
            <br />
            <strong>الطرف الثاني:</strong> {c.customerName} — سجل تجاري:{' '}
            <span className="font-mono num-ltr">{c.commercialReg || '—'}</span> — جوال:{' '}
            <span className="font-mono num-ltr">{c.phone || '—'}</span>
          </p>

          <table className="w-full text-sm border-collapse border border-slate-300 my-4">
            <tbody>
              <tr>
                <td className="border border-slate-300 p-2.5 bg-slate-50 font-semibold w-1/3">موقع المشروع</td>
                <td className="border border-slate-300 p-2.5">{c.city || '—'} — {c.district || '—'}</td>
              </tr>
              <tr>
                <td className="border border-slate-300 p-2.5 bg-slate-50 font-semibold">مدة العقد</td>
                <td className="border border-slate-300 p-2.5 font-mono num-ltr">
                  من {formatDisplayDate(c.startDate)} إلى {formatDisplayDate(c.endDate)}
                </td>
              </tr>
              <tr>
                <td className="border border-slate-300 p-2.5 bg-slate-50 font-semibold">عدد ومقاس الحاويات</td>
                <td className="border border-slate-300 p-2.5">
                  {c.containerCount} حاوية ({c.containerSize || '12 ياردة'})
                </td>
              </tr>
              <tr>
                <td className="border border-slate-300 p-2.5 bg-slate-50 font-semibold">سعر الرد الواحد</td>
                <td className="border border-slate-300 p-2.5 font-mono">{formatCurrency(c.tripPrice)}</td>
              </tr>
              {c.contractType === 'discounted' && (
                <tr>
                  <td className="border border-slate-300 p-2.5 bg-slate-50 font-semibold">نسبة الخصم</td>
                  <td className="border border-slate-300 p-2.5 font-mono">{c.discountPercent}%</td>
                </tr>
              )}
              <tr>
                <td className="border border-slate-300 p-2.5 bg-slate-50 font-semibold">
                  القيمة التقديرية للدفعة {c.includeVat ? `(شامل ضريبة ${settings.vatRate}%)` : '(غير شامل الضريبة)'}
                </td>
                <td className="border border-slate-300 p-2.5 font-mono font-bold">
                  {formatCurrency(total)}
                </td>
              </tr>
            </tbody>
          </table>

          {c.terms && (
            <div className="border border-slate-300 p-4 rounded bg-slate-50">
              <div className="font-bold mb-1">الشروط والأحكام:</div>
              <p className="whitespace-pre-line">{c.terms}</p>
            </div>
          )}
        </div>

        <div className="grid grid-cols-2 gap-12 text-sm text-center mt-16">
          <div>
            <div className="font-semibold mb-10">الطرف الأول ({settings.companyName})</div>
            <div className="border-t border-slate-400 pt-2 text-xs text-slate-500">التوقيع والختم</div>
          </div>
          <div>
            <div className="font-semibold mb-10">الطرف الثاني ({c.customerName})</div>
            <div className="border-t border-slate-400 pt-2 text-xs text-slate-500">التوقيع والختم</div>
          </div>
        </div>
      </div>
    );
  }

  if (doc.type === 'quote') {
    const q = doc.quote;
    const subtotal = q.quantity * q.unitPrice;
    const afterDiscount = Math.max(0, subtotal - q.discountAmount);
    const vatVal = q.includeVat ? afterDiscount * (settings.vatRate / 100) : 0;
    const total = afterDiscount + vatVal;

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

  // Daily report print
  return (
    <div className="print-only print-area p-6 text-slate-900 bg-white" dir="rtl">
      <Header title={`التقرير اليومي (${formatDisplayDate(doc.date)})`} />
      <table className="w-full text-xs border-collapse border border-slate-300">
        <thead>
          <tr className="bg-[#0F2744] text-white">
            <th className="border border-slate-300 p-2">رقم الحاوية</th>
            <th className="border border-slate-300 p-2">العميل</th>
            <th className="border border-slate-300 p-2">الحي</th>
            <th className="border border-slate-300 p-2">التوصيل</th>
            <th className="border border-slate-300 p-2">التفريغ</th>
            <th className="border border-slate-300 p-2">السائق</th>
            <th className="border border-slate-300 p-2">المبلغ</th>
            <th className="border border-slate-300 p-2">التحصيل</th>
            <th className="border border-slate-300 p-2">الدفع</th>
          </tr>
        </thead>
        <tbody>
          {dailyBookings.map((b) => (
            <tr key={b.id}>
              <td className="border border-slate-300 p-1.5 text-center font-mono">{b.containerNumber}</td>
              <td className="border border-slate-300 p-1.5">{b.customerName || '—'}</td>
              <td className="border border-slate-300 p-1.5">{b.district || '—'}</td>
              <td className="border border-slate-300 p-1.5 text-center font-mono num-ltr">
                {formatDisplayDate(b.deliveryDate)}
              </td>
              <td className="border border-slate-300 p-1.5 text-center font-mono num-ltr">
                {b.pickupDate ? formatDisplayDate(b.pickupDate) : '—'}
              </td>
              <td className="border border-slate-300 p-1.5 text-center">{b.deliveryDriver || '—'}</td>
              <td className="border border-slate-300 p-1.5 text-center font-mono">{b.amount}</td>
              <td className="border border-slate-300 p-1.5 text-center font-mono">{b.collected}</td>
              <td className="border border-slate-300 p-1.5 text-center">
                {b.paymentNote || PAYMENT_METHOD_LABELS[b.paymentMethod]}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
