import { useEffect, useState, type FormEvent } from 'react';
import { X } from 'lucide-react';
import type { ComputedBooking, Driver, PaymentMethod } from '../types';
import {
  formatCurrency,
  formatDisplayDate,
  formatNumberInput,
  parseSafeNumber,
  roundMoney,
  sanitizeDecimalInput,
  toEnglishDigits,
  todayISO,
} from '../utils/calculations';

interface PickupModalProps {
  booking: ComputedBooking | null;
  drivers: Driver[];
  onClose: () => void;
  onConfirm: (id: string, data: { pickupDate: string; pickupDriver: string; pickupTruck: string }) => Promise<void>;
}

export function PickupModal({ booking, drivers, onClose, onConfirm }: PickupModalProps) {
  const [pickupDate, setPickupDate] = useState(todayISO());
  const [pickupDriver, setPickupDriver] = useState('');
  const [pickupTruck, setPickupTruck] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!booking) return;
    setError(null);
    setPickupDate(todayISO());
    setPickupDriver(booking.pickupDriver || booking.deliveryDriver || drivers[0]?.name || '');
    setPickupTruck(booking.pickupTruck || booking.deliveryTruck || drivers[0]?.truckNumber || '');
  }, [booking, drivers]);

  if (!booking) return null;

  const handleDriverChange = (name: string) => {
    setPickupDriver(name);
    const found = drivers.find((d) => d.name === name);
    if (found) setPickupTruck(found.truckNumber);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!pickupDriver.trim()) {
      setError('يرجى إدخال اسم سائق التفريغ.');
      return;
    }
    if (booking.deliveryDate && pickupDate < booking.deliveryDate) {
      setError('تاريخ التفريغ لا يمكن أن يكون قبل تاريخ التوصيل.');
      return;
    }
    setError(null);
    setSaving(true);
    try {
      await onConfirm(booking.id, {
        pickupDate,
        pickupDriver: pickupDriver.trim(),
        pickupTruck: toEnglishDigits(pickupTruck).trim(),
      });
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4 no-print">
      <div className="bg-white border border-slate-200 rounded-lg w-full max-w-md overflow-hidden">
        <div className="flex items-center justify-between px-5 py-3.5 bg-red-700 text-white">
          <h3 className="text-sm font-bold">تنفيذ تفريغ الحاوية رقم {booking.containerNumber}</h3>
          <button type="button" onClick={onClose} className="text-white/80 hover:text-white cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          {error && (
            <div className="p-2.5 bg-red-50 border border-red-200 rounded text-xs font-semibold text-red-700">
              {error}
            </div>
          )}

          <div className="text-xs text-slate-600 bg-slate-50 border border-slate-200 rounded p-3 space-y-1">
            <div>
              العميل: <strong className="text-slate-900">{booking.customerName || '—'}</strong> · الحي:{' '}
              <strong className="text-slate-900">{booking.district || '—'}</strong>
            </div>
            <div>
              تاريخ التوصيل:{' '}
              <span className="font-mono num-ltr text-slate-900">
                {formatDisplayDate(booking.deliveryDate)}
              </span>{' '}
              · الجوال:{' '}
              <span className="font-mono num-ltr text-slate-900">{booking.customerPhone || '—'}</span>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">تاريخ التفريغ</label>
            <input
              type="date"
              required
              value={pickupDate}
              onChange={(e) => setPickupDate(e.target.value)}
              className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-md focus:outline-none focus:border-red-700"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">سائق التفريغ</label>
              <input
                type="text"
                list="pickup-driver-list"
                value={pickupDriver}
                onChange={(e) => handleDriverChange(e.target.value)}
                required
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md focus:outline-none focus:border-red-700"
              />
              <datalist id="pickup-driver-list">
                {drivers.map((d) => (
                  <option key={d.id} value={d.name}>
                    {d.name} - {d.truckNumber}
                  </option>
                ))}
              </datalist>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">رقم الشاحنة</label>
              <input
                type="text"
                inputMode="numeric"
                dir="ltr"
                value={pickupTruck}
                onChange={(e) => setPickupTruck(toEnglishDigits(e.target.value))}
                className="w-full px-3 py-2 text-sm font-mono text-right border border-slate-300 rounded-md focus:outline-none focus:border-red-700"
              />
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md cursor-pointer"
            >
              إلغاء
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2 text-xs font-semibold text-white bg-red-700 hover:bg-red-800 rounded-md disabled:opacity-60 cursor-pointer"
            >
              {saving ? 'جاري التحديث...' : 'تأكيد التفريغ وإرجاع الحاوية'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

interface CollectPaymentModalProps {
  booking: ComputedBooking | null;
  onClose: () => void;
  onConfirm: (
    id: string,
    data: {
      collected: number;
      transferDate: string;
      paymentMethod: PaymentMethod;
      paymentNote: string;
      receiptNumber: string;
    }
  ) => Promise<void>;
}

export function CollectPaymentModal({ booking, onClose, onConfirm }: CollectPaymentModalProps) {
  const [collectedInput, setCollectedInput] = useState('0');
  const [transferDate, setTransferDate] = useState(todayISO());
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('transfer');
  const [paymentNote, setPaymentNote] = useState('تحويل');
  const [receiptNumber, setReceiptNumber] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!booking) return;
    // Default to full amount so a 1-click save clears the balance
    setCollectedInput(formatNumberInput(booking.amount || booking.collected || 0));
    setTransferDate(booking.transferDate || todayISO());
    setPaymentMethod(booking.paymentMethod === 'pending' ? 'transfer' : booking.paymentMethod);
    setPaymentNote(
      booking.paymentNote ||
        (booking.paymentMethod === 'cash'
          ? 'كاش'
          : booking.paymentMethod === 'contract'
          ? 'عقد آجل'
          : 'تحويل')
    );
    setReceiptNumber(booking.receiptNumber || `REC-${String(Date.now()).slice(-4)}`);
  }, [booking]);

  if (!booking) return null;

  const collectedNum = parseSafeNumber(collectedInput, 0);
  const remaining = roundMoney(Math.max(0, Number(booking.amount || 0) - collectedNum));
  const overpaid = collectedNum > booking.amount && booking.amount > 0;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await onConfirm(booking.id, {
        collected: collectedNum,
        transferDate: collectedNum > 0 ? transferDate || todayISO() : transferDate,
        paymentMethod,
        paymentNote: paymentNote.trim(),
        receiptNumber: toEnglishDigits(receiptNumber).trim(),
      });
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4 no-print">
      <div className="bg-white border border-slate-200 rounded-lg w-full max-w-md overflow-hidden">
        <div className="flex items-center justify-between px-5 py-3.5 bg-emerald-700 text-white">
          <h3 className="text-sm font-bold">تسجيل تحصيل وإيصال — حاوية {booking.containerNumber}</h3>
          <button type="button" onClick={onClose} className="text-white/80 hover:text-white cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          <div className="grid grid-cols-3 gap-2 text-xs bg-slate-50 border border-slate-200 rounded p-3 text-center">
            <div>
              <div className="text-[11px] text-slate-500">إجمالي المبلغ</div>
              <strong className="font-mono num-ltr text-slate-900">{formatCurrency(booking.amount)}</strong>
            </div>
            <div>
              <div className="text-[11px] text-slate-500">المدفوع سابقاً</div>
              <strong className="font-mono num-ltr text-sky-800">{formatCurrency(booking.collected)}</strong>
            </div>
            <div>
              <div className="text-[11px] text-slate-500">المتبقي بعدها</div>
              <strong
                className={`font-mono num-ltr ${
                  remaining > 0 ? 'text-red-700' : 'text-emerald-700'
                }`}
              >
                {formatCurrency(remaining)}
              </strong>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setCollectedInput(String(booking.amount || 0))}
              className="flex-1 py-1.5 text-[11px] font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 rounded hover:bg-emerald-100 cursor-pointer"
            >
              سداد كامل
            </button>
            <button
              type="button"
              onClick={() => setCollectedInput(String(roundMoney((booking.amount || 0) / 2)))}
              className="flex-1 py-1.5 text-[11px] font-semibold text-sky-800 bg-sky-50 border border-sky-200 rounded hover:bg-sky-100 cursor-pointer"
            >
              نصف المبلغ
            </button>
            <button
              type="button"
              onClick={() => setCollectedInput('0')}
              className="flex-1 py-1.5 text-[11px] font-semibold text-slate-700 bg-slate-50 border border-slate-300 rounded hover:bg-slate-100 cursor-pointer"
            >
              غير مدفوع
            </button>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                إجمالي المبلغ المحصل
              </label>
              <input
                type="text"
                inputMode="decimal"
                dir="ltr"
                required
                value={collectedInput}
                onChange={(e) => setCollectedInput(sanitizeDecimalInput(e.target.value))}
                onFocus={(e) => e.target.select()}
                className="w-full px-3 py-2 text-sm font-mono text-right font-semibold text-emerald-800 border border-slate-300 rounded-md focus:outline-none focus:border-emerald-700"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">تاريخ الدفع</label>
              <input
                type="date"
                required
                value={transferDate}
                onChange={(e) => setTransferDate(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-md focus:outline-none focus:border-emerald-700"
              />
            </div>
          </div>

          {overpaid && (
            <div className="text-[11px] font-semibold text-amber-800 bg-amber-50 border border-amber-200 rounded px-3 py-2">
              تنبيه: المبلغ المدفوع أكبر من قيمة الحجز ({formatCurrency(booking.amount)}).
            </div>
          )}

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">طريقة الدفع</label>
              <select
                value={paymentMethod}
                onChange={(e) => {
                  const v = e.target.value as PaymentMethod;
                  setPaymentMethod(v);
                  if (v === 'transfer') setPaymentNote('تحويل');
                  else if (v === 'cash') setPaymentNote('كاش');
                  else if (v === 'contract') setPaymentNote('عقد آجل');
                }}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white focus:outline-none focus:border-emerald-700"
              >
                <option value="transfer">تحويل بنكي</option>
                <option value="cash">كاش / نقدي</option>
                <option value="contract">عقد آجل</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">رقم الإيصال</label>
              <input
                type="text"
                dir="ltr"
                value={receiptNumber}
                onChange={(e) => setReceiptNumber(toEnglishDigits(e.target.value))}
                className="w-full px-3 py-2 text-sm font-mono text-right border border-slate-300 rounded-md focus:outline-none focus:border-emerald-700"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">ملاحظة</label>
            <input
              type="text"
              value={paymentNote}
              onChange={(e) => setPaymentNote(e.target.value)}
              placeholder="مثال: تحويل الراجحي / استلام كاش"
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md focus:outline-none focus:border-emerald-700"
            />
          </div>

          <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md cursor-pointer"
            >
              إلغاء
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-md disabled:opacity-60 cursor-pointer"
            >
              {saving ? 'جاري الحفظ...' : 'حفظ التحصيل'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
