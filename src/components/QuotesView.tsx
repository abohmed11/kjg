import { useState, type FormEvent } from 'react';
import { Pencil, Plus, Printer, Trash2, X } from 'lucide-react';
import type { Quote, QuoteInput, QuoteStatus } from '../types';
import {
  addDaysISO,
  formatCurrency,
  formatDisplayDate,
  formatNumberInput,
  parseSafeNumber,
  roundMoney,
  sanitizeDecimalInput,
  sanitizeIntInput,
  sanitizePhoneInput,
  toEnglishDigits,
  QUOTE_STATUS_LABELS,
  todayISO,
} from '../utils/calculations';

interface QuotesViewProps {
  quotes: Quote[];
  vatRate: number;
  onSave: (input: QuoteInput, existingId?: string) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
  onPrint: (quote: Quote) => void;
  onUpdateStatus: (id: string, status: QuoteStatus) => Promise<void>;
}

export function QuotesView({
  quotes,
  vatRate,
  onSave,
  onDelete,
  onPrint,
  onUpdateStatus,
}: QuotesViewProps) {
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Quote | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const [quoteNumber, setQuoteNumber] = useState('');
  const [customerName, setCustomerName] = useState('');
  const [phone, setPhone] = useState('');
  const [city, setCity] = useState('الدمام');
  const [containerSize, setContainerSize] = useState('20 ياردة');
  const [quantityInput, setQuantityInput] = useState('1');
  const [unitPriceInput, setUnitPriceInput] = useState('480');
  const [discountAmountInput, setDiscountAmountInput] = useState('0');
  const [includeVat, setIncludeVat] = useState(true);
  const [validUntil, setValidUntil] = useState(addDaysISO(todayISO(), 14));
  const [status, setStatus] = useState<QuoteStatus>('draft');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  const openNew = () => {
    setEditing(null);
    setQuoteNumber(`QT-${new Date().getFullYear()}-${String(101 + quotes.length)}`);
    setCustomerName('');
    setPhone('');
    setCity('الدمام');
    setContainerSize('20 ياردة');
    setQuantityInput('1');
    setUnitPriceInput('480');
    setDiscountAmountInput('0');
    setIncludeVat(true);
    setValidUntil(addDaysISO(todayISO(), 14));
    setStatus('draft');
    setNotes('السعر شامل التوصيل والتفريغ في المكب المعتمد.');
    setModalOpen(true);
  };

  const openEdit = (q: Quote) => {
    setEditing(q);
    setQuoteNumber(q.quoteNumber);
    setCustomerName(q.customerName);
    setPhone(q.phone || '');
    setCity(q.city || 'الدمام');
    setContainerSize(q.containerSize || '20 ياردة');
    setQuantityInput(formatNumberInput(q.quantity || 1));
    setUnitPriceInput(formatNumberInput(q.unitPrice));
    setDiscountAmountInput(formatNumberInput(q.discountAmount));
    setIncludeVat(q.includeVat);
    setValidUntil(q.validUntil);
    setStatus(q.status);
    setNotes(q.notes || '');
    setModalOpen(true);
  };

  const quantityNum = Math.max(1, Math.floor(parseSafeNumber(quantityInput, 1)));
  const unitPriceNum = parseSafeNumber(unitPriceInput, 0);
  const previewSub = roundMoney(quantityNum * unitPriceNum);
  const rawDiscountNum = parseSafeNumber(discountAmountInput, 0);
  const discountExceeds = rawDiscountNum > previewSub && previewSub > 0;
  const clampedDiscount = Math.min(previewSub, rawDiscountNum);
  const previewAfter = roundMoney(Math.max(0, previewSub - clampedDiscount));
  const previewTotal = includeVat
    ? roundMoney(previewAfter * (1 + vatRate / 100))
    : previewAfter;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await onSave(
        {
          quoteNumber: toEnglishDigits(quoteNumber).trim(),
          customerName: customerName.trim(),
          phone: sanitizePhoneInput(phone),
          city: city.trim(),
          containerSize: containerSize.trim(),
          quantity: quantityNum,
          unitPrice: unitPriceNum,
          discountAmount: clampedDiscount,
          includeVat,
          validUntil,
          status,
          notes: notes.trim(),
        },
        editing?.id
      );
      setModalOpen(false);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="bg-white border border-slate-200 rounded-md overflow-hidden">
      <div className="p-4 border-b border-slate-200 flex items-center justify-between bg-slate-50/50">
        <div className="text-xs text-slate-600">
          إجمالي عروض الأسعار: <strong className="font-mono text-slate-900">{quotes.length}</strong>
        </div>
        <button
          type="button"
          onClick={openNew}
          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-[#0F2744] rounded-md hover:bg-[#17385F] cursor-pointer whitespace-nowrap"
        >
          <Plus className="w-3.5 h-3.5" />
          عرض سعر جديد
        </button>
      </div>

      {quotes.length === 0 ? (
        <div className="py-14 text-center text-xs text-slate-500">
          لا توجد عروض أسعار مسجلة. اضغط على عرض سعر جديد للبدء.
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-xs border-collapse whitespace-nowrap">
            <thead>
              <tr className="bg-[#0F2744] text-white">
                <th className="px-3 py-2.5 text-center border-l border-white/15">رقم العرض</th>
                <th className="px-3 py-2.5 text-right border-l border-white/15">العميل</th>
                <th className="px-3 py-2.5 text-center border-l border-white/15">الجوال</th>
                <th className="px-3 py-2.5 text-center border-l border-white/15">المقاس</th>
                <th className="px-3 py-2.5 text-center border-l border-white/15">العدد</th>
                <th className="px-3 py-2.5 text-center border-l border-white/15">السعر</th>
                <th className="px-3 py-2.5 text-center border-l border-white/15">الخصم</th>
                <th className="px-3 py-2.5 text-center border-l border-white/15">الإجمالي</th>
                <th className="px-3 py-2.5 text-center border-l border-white/15">صالح حتى</th>
                <th className="px-3 py-2.5 text-center border-l border-white/15">الحالة</th>
                <th className="px-3 py-2.5 text-center">إجراءات</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {quotes.map((q, idx) => {
                const after = roundMoney(Math.max(0, q.quantity * q.unitPrice - q.discountAmount));
                const total = q.includeVat ? roundMoney(after * (1 + vatRate / 100)) : after;
                return (
                  <tr key={q.id} className={idx % 2 === 1 ? 'bg-slate-50/60' : 'bg-white'}>
                    <td className="px-3 py-2.5 text-center font-mono font-semibold text-[#0F2744] border-l border-slate-200">
                      {q.quoteNumber}
                    </td>
                    <td className="px-3 py-2.5 text-right font-semibold text-slate-900 border-l border-slate-200">
                      {q.customerName}
                    </td>
                    <td className="px-3 py-2.5 text-center font-mono num-ltr text-slate-700 border-l border-slate-200">
                      {q.phone || '—'}
                    </td>
                    <td className="px-3 py-2.5 text-center text-slate-700 border-l border-slate-200">
                      {q.containerSize || '—'}
                    </td>
                    <td className="px-3 py-2.5 text-center font-mono border-l border-slate-200">{q.quantity}</td>
                    <td className="px-3 py-2.5 text-center font-mono border-l border-slate-200">
                      {formatCurrency(q.unitPrice)}
                    </td>
                    <td className="px-3 py-2.5 text-center font-mono text-red-700 border-l border-slate-200">
                      {q.discountAmount > 0 ? formatCurrency(q.discountAmount) : '—'}
                    </td>
                    <td className="px-3 py-2.5 text-center font-mono font-semibold text-slate-900 border-l border-slate-200">
                      {formatCurrency(total)}
                    </td>
                    <td className="px-3 py-2.5 text-center font-mono num-ltr text-slate-600 border-l border-slate-200">
                      {formatDisplayDate(q.validUntil)}
                    </td>
                    <td className="px-3 py-2 text-center border-l border-slate-200">
                      <select
                        value={q.status}
                        onChange={(e) => void onUpdateStatus(q.id, e.target.value as QuoteStatus)}
                        className="px-2 py-1 text-xs border border-slate-300 rounded bg-white"
                      >
                        {Object.entries(QUOTE_STATUS_LABELS).map(([k, v]) => (
                          <option key={k} value={k}>
                            {v}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="px-3 py-2 text-center">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => onPrint(q)}
                          title="طباعة عرض السعر"
                          className="p-1 text-slate-600 hover:bg-slate-100 rounded cursor-pointer"
                        >
                          <Printer className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => openEdit(q)}
                          title="تعديل"
                          className="p-1 text-sky-800 hover:bg-sky-50 rounded cursor-pointer"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        {confirmDeleteId === q.id ? (
                          <button
                            type="button"
                            onClick={() => {
                              void onDelete(q.id);
                              setConfirmDeleteId(null);
                            }}
                            className="px-1.5 py-0.5 text-[10px] font-bold bg-red-700 text-white rounded cursor-pointer"
                          >
                            تأكيد
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(q.id)}
                            title="حذف"
                            className="p-1 text-slate-400 hover:text-red-700 rounded cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4 no-print">
          <div className="bg-white border border-slate-200 rounded-lg w-full max-w-xl overflow-hidden">
            <div className="flex items-center justify-between px-5 py-3.5 bg-[#0F2744] text-white">
              <h3 className="text-sm font-bold">{editing ? 'تعديل عرض السعر' : 'إنشاء عرض سعر جديد'}</h3>
              <button type="button" onClick={() => setModalOpen(false)} className="text-white/80 hover:text-white cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSubmit} className="p-5 space-y-4">
              <div className="grid grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">رقم العرض</label>
                  <input
                    type="text"
                    required
                    value={quoteNumber}
                    onChange={(e) => setQuoteNumber(e.target.value)}
                    className="w-full px-3 py-1.5 text-sm font-mono border border-slate-300 rounded-md"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">صالح حتى</label>
                  <input
                    type="date"
                    required
                    value={validUntil}
                    onChange={(e) => setValidUntil(e.target.value)}
                    className="w-full px-3 py-1.5 text-sm font-mono border border-slate-300 rounded-md"
                  />
                </div>
                <div className="col-span-2">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">اسم العميل *</label>
                  <input
                    type="text"
                    required
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    className="w-full px-3 py-1.5 text-sm border border-slate-300 rounded-md"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">الجوال</label>
                  <input
                    type="tel"
                    inputMode="tel"
                    dir="ltr"
                    value={phone}
                    onChange={(e) => setPhone(sanitizePhoneInput(e.target.value))}
                    className="w-full px-3 py-1.5 text-sm font-mono text-right border border-slate-300 rounded-md"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">المدينة</label>
                  <input
                    type="text"
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    className="w-full px-3 py-1.5 text-sm border border-slate-300 rounded-md"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">مقاس الحاوية</label>
                  <input
                    type="text"
                    value={containerSize}
                    onChange={(e) => setContainerSize(e.target.value)}
                    className="w-full px-3 py-1.5 text-sm border border-slate-300 rounded-md"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">الكمية / العدد</label>
                  <input
                    type="text"
                    inputMode="numeric"
                    dir="ltr"
                    value={quantityInput}
                    onChange={(e) => setQuantityInput(sanitizeIntInput(e.target.value))}
                    onFocus={(e) => e.target.select()}
                    className="w-full px-3 py-1.5 text-sm font-mono text-right border border-slate-300 rounded-md"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">سعر الوحدة (ر.س)</label>
                  <input
                    type="text"
                    inputMode="decimal"
                    dir="ltr"
                    value={unitPriceInput}
                    onChange={(e) => setUnitPriceInput(sanitizeDecimalInput(e.target.value))}
                    onFocus={(e) => e.target.select()}
                    className="w-full px-3 py-1.5 text-sm font-mono text-right border border-slate-300 rounded-md"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">قيمة الخصم (ر.س)</label>
                  <input
                    type="text"
                    inputMode="decimal"
                    dir="ltr"
                    value={discountAmountInput}
                    onChange={(e) => setDiscountAmountInput(sanitizeDecimalInput(e.target.value))}
                    onFocus={(e) => e.target.select()}
                    className="w-full px-3 py-1.5 text-sm font-mono text-right border border-slate-300 rounded-md"
                  />
                </div>
              </div>

              {discountExceeds && (
                <div className="text-[11px] font-semibold text-amber-800 bg-amber-50 border border-amber-200 rounded px-3 py-1.5">
                  تنبيه: الخصم أكبر من المجموع الفرعي ({formatCurrency(previewSub)}) وسيُحسب كحد أقصى {formatCurrency(previewSub)}.
                </div>
              )}

              <div className="flex items-center justify-between bg-slate-50 border border-slate-200 rounded p-3 text-xs">
                <label className="inline-flex items-center gap-2 font-semibold text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={includeVat}
                    onChange={(e) => setIncludeVat(e.target.checked)}
                  />
                  شامل الضريبة ({vatRate}%)
                </label>
                <div>
                  الإجمالي النهائي:{' '}
                  <strong className="font-mono text-sm text-[#0F2744]">
                    {formatCurrency(previewTotal)}
                  </strong>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">ملاحظات وشروط العرض</label>
                <textarea
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-md"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 text-xs font-semibold text-slate-700 bg-slate-100 rounded-md cursor-pointer"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2 text-xs font-semibold text-white bg-[#0F2744] rounded-md disabled:opacity-60 cursor-pointer"
                >
                  {saving ? 'جاري الحفظ...' : 'حفظ عرض السعر'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
