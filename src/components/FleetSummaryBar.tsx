import type { DayScheduleCell, FleetStats } from '../utils/calculations';

interface FleetSummaryBarProps {
  stats: FleetStats;
  schedule: DayScheduleCell[];
  selectedDate: string | null;
  onSelectDate: (iso: string | null) => void;
  overdueCount: number;
  unpaidTotal: number;
}

export function FleetSummaryBar({
  stats,
  schedule,
  selectedDate,
  onSelectDate,
  overdueCount,
  unpaidTotal,
}: FleetSummaryBarProps) {
  return (
    <div className="bg-white border border-slate-200 rounded-md overflow-hidden mb-5">
      {/* Row 1: Fleet Status KPIs */}
      <div className="grid grid-cols-2 md:grid-cols-6 divide-y md:divide-y-0 md:divide-x md:divide-x-reverse divide-slate-200 border-b border-slate-200">
        <div className="px-4 py-3 flex items-center justify-between bg-slate-50/70">
          <span className="text-xs font-semibold text-slate-600">عدد الحاويات</span>
          <span className="font-mono text-xl font-bold text-slate-900 tabular-nums">
            {stats.total}
          </span>
        </div>

        <div className="px-4 py-3 flex items-center justify-between">
          <span className="text-xs font-semibold text-emerald-800">المتوفر</span>
          <span className="font-mono text-xl font-bold text-emerald-700 tabular-nums">
            {stats.available}
          </span>
        </div>

        <div className="px-4 py-3 flex items-center justify-between">
          <span className="text-xs font-semibold text-red-800">غير متوفر</span>
          <span className="font-mono text-xl font-bold text-red-700 tabular-nums">
            {stats.out}
          </span>
        </div>

        <div className="px-4 py-3 flex items-center justify-between">
          <span className="text-xs font-semibold text-amber-800">صيانة</span>
          <span className="font-mono text-xl font-bold text-amber-700 tabular-nums">
            {stats.maintenance}
          </span>
        </div>

        <div className="px-4 py-3 flex items-center justify-between">
          <span className="text-xs font-semibold text-red-700">يجب تفريغ</span>
          <span className="font-mono text-xl font-bold text-red-700 tabular-nums">
            {overdueCount}
          </span>
        </div>

        <div className="px-4 py-3 flex items-center justify-between">
          <span className="text-xs font-semibold text-slate-600">لم يسدد</span>
          <span className="font-mono text-base font-bold text-slate-900 tabular-nums">
            {unpaidTotal.toLocaleString('en-US')}{' '}
            <span className="text-[11px] font-sans text-slate-500">ر.س</span>
          </span>
        </div>
      </div>

      {/* Row 2: 12-Day Rolling Schedule Matrix highlighting Today & Tomorrow */}
      <div className="overflow-x-auto">
        <div className="min-w-[880px] grid grid-cols-[120px_repeat(12,minmax(0,1fr))] text-center text-xs">
          {/* Date header */}
          <div className="bg-[#0F2744] text-white font-semibold flex flex-col justify-center px-2 py-2 border-l border-[#1C3D66]">
            <span>جدول السحب</span>
          </div>
          {schedule.map((cell) => {
            const isSelected = selectedDate === cell.iso;
            return (
              <button
                key={cell.iso}
                type="button"
                onClick={() => onSelectDate(isSelected ? null : cell.iso)}
                className={`py-2 px-1 border-l border-[#1C3D66] last:border-l-0 transition-colors cursor-pointer ${
                  isSelected
                    ? 'bg-sky-600 text-white'
                    : cell.isToday
                    ? 'bg-[#1D4673] text-white hover:bg-[#24568C]'
                    : cell.isTomorrow
                    ? 'bg-[#163A63] text-sky-100 hover:bg-[#1D4673]'
                    : 'bg-[#0F2744] text-slate-100 hover:bg-[#1B3B61]'
                }`}
                title={`تصفية حسب تاريخ ${cell.shortLabel}`}
              >
                <div className="font-mono text-[11px] font-semibold tabular-nums num-ltr">
                  {cell.shortLabel}
                </div>
                {cell.dayTag && (
                  <div className="text-[10px] font-bold text-amber-300 mt-0.5 leading-none">
                    {cell.dayTag}
                  </div>
                )}
              </button>
            );
          })}

          {/* Weekday row */}
          <div className="bg-slate-100 text-slate-700 font-semibold flex items-center justify-center py-1.5 border-l border-t border-slate-200">
            اليوم
          </div>
          {schedule.map((cell) => {
            const isSelected = selectedDate === cell.iso;
            return (
              <button
                key={`${cell.iso}-day`}
                type="button"
                onClick={() => onSelectDate(isSelected ? null : cell.iso)}
                className={`py-1.5 border-l border-t border-slate-200 last:border-l-0 text-[11px] font-semibold transition-colors cursor-pointer ${
                  isSelected
                    ? 'bg-sky-50 text-sky-900'
                    : cell.isToday
                    ? 'bg-amber-50/70 text-slate-900'
                    : cell.isTomorrow
                    ? 'bg-sky-50/60 text-sky-950'
                    : 'bg-white text-slate-600 hover:bg-slate-50'
                }`}
              >
                {cell.weekday}
              </button>
            );
          })}

          {/* Pickup status row */}
          <div className="bg-emerald-700 text-white font-semibold flex items-center justify-center py-2 border-l border-t border-emerald-800">
            السحب / التسليم
          </div>
          {schedule.map((cell) => {
            const isSelected = selectedDate === cell.iso;
            const hasPickup = cell.scheduledCount > 0;
            const hasDelivery = cell.deliveryCount > 0;
            return (
              <button
                key={`${cell.iso}-cnt`}
                type="button"
                onClick={() => onSelectDate(isSelected ? null : cell.iso)}
                className={`py-1.5 px-1 border-l border-t border-slate-200 last:border-l-0 transition-colors cursor-pointer flex flex-col items-center justify-center gap-0.5 ${
                  isSelected
                    ? 'bg-sky-100 text-sky-950'
                    : hasPickup
                    ? 'bg-amber-50 text-amber-900 hover:bg-amber-100'
                    : cell.isToday
                    ? 'bg-emerald-50/60 text-slate-600'
                    : cell.isTomorrow
                    ? 'bg-sky-50/40 text-slate-600'
                    : 'bg-white text-slate-400 hover:bg-slate-50'
                }`}
              >
                {hasPickup ? (
                  <span className="font-mono text-xs font-bold tabular-nums text-amber-900">
                    {cell.scheduledCount} سحب
                  </span>
                ) : (
                  <span className="text-[10px] font-medium text-slate-400">
                    لا يوجد
                  </span>
                )}
                {hasDelivery && (
                  <span className="font-mono text-[10px] font-semibold text-emerald-700">
                    {cell.deliveryCount} تسليم
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {selectedDate && (
        <div className="px-4 py-2 bg-sky-50 border-t border-sky-200 flex items-center justify-between text-xs text-sky-900">
          <span>
            يتم عرض الحركات المرتبطة بتاريخ{' '}
            <strong className="font-mono num-ltr">{selectedDate}</strong>
          </span>
          <button
            type="button"
            onClick={() => onSelectDate(null)}
            className="text-sky-800 hover:underline font-semibold cursor-pointer whitespace-nowrap"
          >
            إظهار الكل
          </button>
        </div>
      )}
    </div>
  );
}
