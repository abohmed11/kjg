import { useState } from 'react';
import {
  AlertTriangle,
  Bell,
  CalendarClock,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Truck,
} from 'lucide-react';
import type { ComputedBooking } from '../types';
import {
  diffDaysISO,
  formatDisplayDate,
  type OperationalAlerts,
} from '../utils/calculations';

interface AlertsBannerProps {
  alerts: OperationalAlerts;
  onSelectDate: (iso: string | null) => void;
  onOpenPickup: (booking: ComputedBooking) => void;
  onEditBooking: (booking: ComputedBooking) => void;
  onGoToPickupTab: () => void;
}

export function AlertsBanner({
  alerts,
  onSelectDate,
  onOpenPickup,
  onEditBooking,
  onGoToPickupTab,
}: AlertsBannerProps) {
  const [expanded, setExpanded] = useState(false);

  const totalActionable =
    alerts.overduePickups.length +
    alerts.dueTodayPickups.length +
    alerts.dueTomorrowPickups.length +
    alerts.expiringSoonPickups.length +
    alerts.deliveriesTomorrow.length;

  const urgentRows: Array<{
    booking: ComputedBooking;
    label: string;
    tone: 'red' | 'amber' | 'sky' | 'violet' | 'emerald';
    action: 'pickup' | 'edit';
  }> = [
    ...alerts.overduePickups.map((b) => ({
      booking: b,
      label: `متأخر ${Math.max(1, b.delayDays)} يوم`,
      tone: 'red' as const,
      action: 'pickup' as const,
    })),
    ...alerts.dueTodayPickups.map((b) => ({
      booking: b,
      label: 'سحب اليوم',
      tone: 'amber' as const,
      action: 'pickup' as const,
    })),
    ...alerts.dueTomorrowPickups.map((b) => ({
      booking: b,
      label: 'سحب بكرا',
      tone: 'sky' as const,
      action: 'pickup' as const,
    })),
    ...alerts.deliveriesTomorrow.map((b) => ({
      booking: b,
      label: 'تسليم بكرا',
      tone: 'emerald' as const,
      action: 'edit' as const,
    })),
    ...alerts.expiringSoonPickups.map((b) => ({
      booking: b,
      label: `باقي ${diffDaysISO(alerts.todayIso, b.calculatedPickupDate)} أيام`,
      tone: 'violet' as const,
      action: 'pickup' as const,
    })),
  ];

  const toneText: Record<typeof urgentRows[number]['tone'], string> = {
    red: 'text-red-700',
    amber: 'text-amber-800',
    sky: 'text-sky-800',
    violet: 'text-violet-800',
    emerald: 'text-emerald-800',
  };

  return (
    <div className="bg-white border border-slate-200 rounded-md overflow-hidden mb-4">
      {/* 4 Crisp Operational Pulse Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 divide-x divide-x-reverse divide-slate-200">
        {/* 1. Overdue */}
        <button
          type="button"
          onClick={onGoToPickupTab}
          className={`px-4 py-3 text-right transition-colors cursor-pointer flex items-center justify-between gap-2 ${
            alerts.overduePickups.length > 0
              ? 'bg-red-50/70 hover:bg-red-50'
              : 'hover:bg-slate-50'
          }`}
        >
          <div className="min-w-0">
            <div className="text-[11px] font-semibold text-slate-600 flex items-center gap-1.5">
              <AlertTriangle
                className={`w-3.5 h-3.5 shrink-0 ${
                  alerts.overduePickups.length > 0 ? 'text-red-600' : 'text-slate-400'
                }`}
              />
              <span>متأخر عن السحب</span>
            </div>
            <div
              className={`text-xs font-bold mt-1 ${
                alerts.overduePickups.length > 0 ? 'text-red-700' : 'text-emerald-700'
              }`}
            >
              {alerts.overduePickups.length > 0
                ? `يوجد ${alerts.overduePickups.length} حاوية متأخرة`
                : 'لا توجد متأخرات'}
            </div>
          </div>
          <span
            className={`font-mono text-xl font-bold tabular-nums shrink-0 ${
              alerts.overduePickups.length > 0 ? 'text-red-700' : 'text-slate-400'
            }`}
          >
            {alerts.overduePickups.length}
          </span>
        </button>

        {/* 2. Today */}
        <button
          type="button"
          onClick={() => onSelectDate(alerts.todayIso)}
          className={`px-4 py-3 text-right transition-colors cursor-pointer flex items-center justify-between gap-2 ${
            alerts.dueTodayPickups.length > 0
              ? 'bg-amber-50/70 hover:bg-amber-50'
              : 'hover:bg-slate-50'
          }`}
        >
          <div className="min-w-0">
            <div className="text-[11px] font-semibold text-slate-600 flex items-center gap-1.5">
              <Clock
                className={`w-3.5 h-3.5 shrink-0 ${
                  alerts.dueTodayPickups.length > 0 ? 'text-amber-600' : 'text-slate-400'
                }`}
              />
              <span>سحب اليوم</span>
            </div>
            <div
              className={`text-xs font-bold mt-1 ${
                alerts.dueTodayPickups.length > 0 ? 'text-amber-800' : 'text-slate-500'
              }`}
            >
              {alerts.dueTodayPickups.length > 0
                ? `مطلوب سحب ${alerts.dueTodayPickups.length} حاوية`
                : 'لا يوجد سحب اليوم'}
            </div>
          </div>
          <span
            className={`font-mono text-xl font-bold tabular-nums shrink-0 ${
              alerts.dueTodayPickups.length > 0 ? 'text-amber-700' : 'text-slate-400'
            }`}
          >
            {alerts.dueTodayPickups.length}
          </span>
        </button>

        {/* 3. Tomorrow (explicitly answers "في سحب بكرا ول مفهاش") */}
        <button
          type="button"
          onClick={() => onSelectDate(alerts.tomorrowIso)}
          className={`px-4 py-3 text-right transition-colors cursor-pointer flex items-center justify-between gap-2 ${
            alerts.dueTomorrowPickups.length > 0 || alerts.deliveriesTomorrow.length > 0
              ? 'bg-sky-50/80 hover:bg-sky-50'
              : 'hover:bg-slate-50'
          }`}
        >
          <div className="min-w-0">
            <div className="text-[11px] font-semibold text-slate-600 flex items-center gap-1.5">
              <CalendarClock
                className={`w-3.5 h-3.5 shrink-0 ${
                  alerts.dueTomorrowPickups.length > 0 ? 'text-sky-700' : 'text-slate-400'
                }`}
              />
              <span>بكرا ({alerts.tomorrowWeekday})</span>
            </div>
            <div
              className={`text-xs font-bold mt-1 truncate ${
                alerts.dueTomorrowPickups.length > 0
                  ? 'text-sky-900'
                  : 'text-slate-500'
              }`}
            >
              {alerts.dueTomorrowPickups.length > 0
                ? `يوجد سحب ${alerts.dueTomorrowPickups.length} حاوية`
                : 'لا يوجد سحب بكرا'}
              {alerts.deliveriesTomorrow.length > 0 && (
                <span className="text-emerald-700 mr-1.5">
                  · تسليم {alerts.deliveriesTomorrow.length}
                </span>
              )}
            </div>
          </div>
          <span
            className={`font-mono text-xl font-bold tabular-nums shrink-0 ${
              alerts.dueTomorrowPickups.length > 0 ? 'text-sky-800' : 'text-slate-400'
            }`}
          >
            {alerts.dueTomorrowPickups.length}
          </span>
        </button>

        {/* 4. Expiring Soon (2-3 days) */}
        <div
          className={`px-4 py-3 flex items-center justify-between gap-2 ${
            alerts.expiringSoonPickups.length > 0 ? 'bg-violet-50/60' : ''
          }`}
        >
          <div className="min-w-0">
            <div className="text-[11px] font-semibold text-slate-600 flex items-center gap-1.5">
              <Bell
                className={`w-3.5 h-3.5 shrink-0 ${
                  alerts.expiringSoonPickups.length > 0 ? 'text-violet-700' : 'text-slate-400'
                }`}
              />
              <span>قرب انتهاء المدة (2–3 أيام)</span>
            </div>
            <div
              className={`text-xs font-bold mt-1 ${
                alerts.expiringSoonPickups.length > 0 ? 'text-violet-900' : 'text-slate-500'
              }`}
            >
              {alerts.expiringSoonPickups.length > 0
                ? `${alerts.expiringSoonPickups.length} حاوية قرب موعدها`
                : 'لا توجد تنبيهات قريبة'}
            </div>
          </div>
          <span
            className={`font-mono text-xl font-bold tabular-nums shrink-0 ${
              alerts.expiringSoonPickups.length > 0 ? 'text-violet-800' : 'text-slate-400'
            }`}
          >
            {alerts.expiringSoonPickups.length}
          </span>
        </div>
      </div>

      {/* Expandable Details Drawer when there are upcoming/overdue items */}
      {totalActionable > 0 && (
        <div className="border-t border-slate-200 bg-slate-50/60">
          <button
            type="button"
            onClick={() => setExpanded((prev) => !prev)}
            className="w-full px-4 py-2 flex items-center justify-between text-xs font-semibold text-slate-700 hover:bg-slate-100/80 cursor-pointer"
          >
            <span className="flex items-center gap-2">
              <Bell className="w-3.5 h-3.5 text-[#0F2744]" />
              <span>تفاصيل التنبيهات والمواعيد القريبة ({urgentRows.length})</span>
            </span>
            <span className="inline-flex items-center gap-1 text-[11px] text-[#0F2744]">
              {expanded ? 'إخفاء' : 'عرض التفاصيل'}
              {expanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
            </span>
          </button>

          {expanded && (
            <div className="border-t border-slate-200 divide-y divide-slate-200 bg-white max-h-64 overflow-y-auto">
              {urgentRows.map(({ booking, label, tone, action }) => (
                <div
                  key={`${booking.id}-${label}`}
                  className="px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs hover:bg-slate-50"
                >
                  <div className="flex flex-wrap items-center gap-3 min-w-0">
                    <span className={`font-bold whitespace-nowrap ${toneText[tone]}`}>
                      {label}
                    </span>
                    <span className="font-mono font-bold text-slate-900 bg-slate-100 px-2 py-0.5 rounded">
                      حاوية {booking.containerNumber}
                    </span>
                    <span className="font-semibold text-slate-800 truncate">
                      {booking.customerName || 'عميل'}
                    </span>
                    {(booking.district || booking.city) && (
                      <span className="text-slate-500">
                        {[booking.city, booking.district].filter(Boolean).join(' - ')}
                      </span>
                    )}
                    <span className="text-slate-500 font-mono num-ltr">
                      {formatDisplayDate(
                        action === 'edit' ? booking.deliveryDate : booking.calculatedPickupDate
                      )}
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={() =>
                      action === 'pickup' ? onOpenPickup(booking) : onEditBooking(booking)
                    }
                    className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-white bg-[#0F2744] rounded hover:bg-[#17385F] cursor-pointer whitespace-nowrap"
                  >
                    {action === 'pickup' ? (
                      <>
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        تسجيل التفريغ
                      </>
                    ) : (
                      <>
                        <Truck className="w-3.5 h-3.5" />
                        عرض التسليم
                      </>
                    )}
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
