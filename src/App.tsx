import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CalendarCheck,
  ClipboardCheck,
  ClipboardList,
  Clock,
  FileSignature,
  FileSpreadsheet,
  FileText,
  Menu,
  Plus,
  Receipt,
  RotateCcw,
  Settings,
  Table2,
  Truck,
  X,
} from 'lucide-react';
import type {
  ActiveTab,
  Booking,
  BookingInput,
  CompanySettings,
  ComputedBooking,
  ContainerStatus,
  Contract,
  ContractInput,
  Driver,
  FleetContainer,
  PaymentMethod,
  PrintDocument,
  Quote,
  QuoteInput,
  QuoteStatus,
} from './types';
import {
  buildOperationalAlerts,
  buildRollingSchedule,
  computeBooking,
  computeFleetStats,
  formatLiveArabicClock,
  todayISO,
} from './utils/calculations';
import {
  clearLocalWorkspace,
  createSeedLocalData,
  DEFAULT_LOCAL_SETTINGS,
  exportLocalBackupJSON,
  loadLocalWorkspace,
  makeLocalId,
  parseImportedBackupJSON,
  saveLocalWorkspace,
} from './services/localStore';
import { ErrorBoundary } from './components/ErrorBoundary';
import { FleetSummaryBar } from './components/FleetSummaryBar';
import { AlertsBanner } from './components/AlertsBanner';
import { BookingModal } from './components/BookingModal';
import { CollectPaymentModal, PickupModal } from './components/ActionModals';
import { BookingsSheetView } from './components/BookingsSheetView';
import { ContractsView } from './components/ContractsView';
import { QuotesView } from './components/QuotesView';
import { ReportsView } from './components/ReportsView';
import { FleetSettingsView } from './components/FleetSettingsView';
import { PrintView } from './components/PrintView';

interface NavItem {
  id: ActiveTab;
  label: string;
  subtitle: string;
  icon: typeof CalendarCheck;
  accent?: string;
}

const NAV_ITEMS: NavItem[] = [
  { id: 'daily-booking', label: 'الحجز اليومي', subtitle: 'إدارة الحجوزات وجدول السحب والتسليم الأسبوعي', icon: CalendarCheck },
  { id: 'pickup', label: 'تفريغ', subtitle: 'الحاويات المطلوب سحبها وتفريغها مرتبة بالأكثر تأخيراً', icon: ClipboardList, accent: 'text-red-300' },
  { id: 'delivery', label: 'توصيل', subtitle: 'أوامر التوصيل ومتابعة السائقين والشاحنات', icon: Truck },
  { id: 'receipts', label: 'الإيصالات', subtitle: 'التحصيل والسداد وسندات القبض', icon: Receipt, accent: 'text-emerald-300' },
  { id: 'detailed', label: 'التفصيلي', subtitle: 'الجدول الكامل بكافة أعمدة الإكسيل', icon: Table2 },
  { id: 'contracts', label: 'العقود', subtitle: 'عقود مع خصم وعقود بدون خصم', icon: FileSignature },
  { id: 'quotes', label: 'عروض الأسعار', subtitle: 'إنشاء وطباعة عروض الأسعار للعملاء', icon: FileText },
  { id: 'daily-report', label: 'التقرير اليومي', subtitle: 'ملخص حركات وتحصيل يوم محدد', icon: FileSpreadsheet },
  { id: 'report', label: 'التقرير الشامل', subtitle: 'ملخص مالي واضح حسب طرق الدفع والأحياء والسائقين والمستحقات', icon: ClipboardCheck, accent: 'text-violet-300' },
  { id: 'fleet', label: 'الأسطول والنسخ الاحتياطي', subtitle: 'الحاويات، السائقون، حفظ واستعادة نسخة محلية', icon: Settings },
];

function AppContent() {
  const [initial] = useState(() => loadLocalWorkspace());
  const [bookingsRaw, setBookingsRaw] = useState<Booking[]>(initial.bookings);
  const [containers, setContainers] = useState<FleetContainer[]>(initial.containers);
  const [drivers, setDrivers] = useState<Driver[]>(initial.drivers);
  const [contracts, setContracts] = useState<Contract[]>(initial.contracts);
  const [quotes, setQuotes] = useState<Quote[]>(initial.quotes);
  const [settings, setSettings] = useState<CompanySettings>(initial.settings || DEFAULT_LOCAL_SETTINGS);
  const [lastSavedAt, setLastSavedAt] = useState<string>(initial.lastSavedAt);

  // Real-time local clock (updates every second; auto-rolls over date at midnight)
  const [liveClock, setLiveClock] = useState(() => formatLiveArabicClock(new Date()));

  useEffect(() => {
    const timer = setInterval(() => {
      setLiveClock(formatLiveArabicClock(new Date()));
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  const currentDayIso = liveClock.isoDate || todayISO();

  const [activeTab, setActiveTab] = useState<ActiveTab>('daily-booking');
  const [selectedScheduleDate, setSelectedScheduleDate] = useState<string | null>(null);
  const [sidebarOpen, setSidebarOpen] = useState(false);

  // Modals & Printing
  const [bookingModalOpen, setBookingModalOpen] = useState(false);
  const [editingBooking, setEditingBooking] = useState<Booking | null>(null);
  const [pickupTarget, setPickupTarget] = useState<ComputedBooking | null>(null);
  const [collectTarget, setCollectTarget] = useState<ComputedBooking | null>(null);
  const [printDoc, setPrintDoc] = useState<PrintDocument>(null);
  const [seeding, setSeeding] = useState(false);
  const [resetModalOpen, setResetModalOpen] = useState(false);
  const [resetSettingsToo, setResetSettingsToo] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => {
      setToast((prev) => (prev === msg ? null : prev));
    }, 2800);
  }, []);

  // Automatic save to local computer storage on every data change
  useEffect(() => {
    const savedAt = saveLocalWorkspace({
      bookings: bookingsRaw,
      containers,
      drivers,
      contracts,
      quotes,
      settings,
    });
    setLastSavedAt(savedAt);
  }, [bookingsRaw, containers, drivers, contracts, quotes, settings]);

  // Computed Excel formula equivalents synced to real-time currentDayIso
  const computedBookings = useMemo(
    () => bookingsRaw.map((b) => computeBooking(b, currentDayIso)),
    [bookingsRaw, currentDayIso]
  );

  const fleetStats = useMemo(
    () => computeFleetStats(containers, computedBookings, settings.defaultTotalContainers),
    [containers, computedBookings, settings.defaultTotalContainers]
  );

  const rollingSchedule = useMemo(
    () => buildRollingSchedule(computedBookings, currentDayIso, 12),
    [computedBookings, currentDayIso]
  );

  const operationalAlerts = useMemo(
    () => buildOperationalAlerts(computedBookings, currentDayIso),
    [computedBookings, currentDayIso]
  );

  const overdueCount = useMemo(
    () => computedBookings.filter((b) => b.needsPickupAlert).length,
    [computedBookings]
  );

  const unpaidCount = useMemo(
    () => computedBookings.filter((b) => b.unpaidAmount > 0).length,
    [computedBookings]
  );

  const unpaidTotal = useMemo(
    () => computedBookings.reduce((s, b) => s + b.unpaidAmount, 0),
    [computedBookings]
  );

  const triggerPrint = useCallback((docToPrint: PrintDocument) => {
    setPrintDoc(docToPrint);
    setTimeout(() => {
      window.print();
    }, 120);
  }, []);

  // Local CRUD Handlers
  const handleSaveBooking = async (input: BookingInput, existingId?: string) => {
    if (existingId) {
      setBookingsRaw((prev) =>
        prev.map((b) => (b.id === existingId ? { ...b, ...input } : b))
      );
      showToast('تم حفظ التعديلات على الجهاز');
    } else {
      const created: Booking = {
        id: makeLocalId('bk'),
        ownerId: 'local',
        ...input,
      };
      setBookingsRaw((prev) => [created, ...prev]);
      showToast('تم إضافة الحجز وحفظه على الجهاز');
    }
  };

  const handleDeleteBooking = (id: string) => {
    setBookingsRaw((prev) => prev.filter((b) => b.id !== id));
    showToast('تم حذف السجل');
  };

  const handleQuickPickup = async (
    id: string,
    data: { pickupDate: string; pickupDriver: string; pickupTruck: string }
  ) => {
    setBookingsRaw((prev) =>
      prev.map((b) =>
        b.id === id
          ? {
              ...b,
              pickupDate: data.pickupDate,
              pickupDriver: data.pickupDriver,
              pickupTruck: data.pickupTruck,
              status: 'returned',
            }
          : b
      )
    );
    showToast('تم تنفيذ التفريغ وإرجاع الحاوية');
  };

  const handleQuickCollect = async (
    id: string,
    data: {
      collected: number;
      transferDate: string;
      paymentMethod: PaymentMethod;
      paymentNote: string;
      receiptNumber: string;
    }
  ) => {
    setBookingsRaw((prev) =>
      prev.map((b) => (b.id === id ? { ...b, ...data } : b))
    );
    showToast('تم تسجيل التحصيل وحفظه محلياً');
  };

  const handleAddContainer = async (data: {
    containerNumber: string;
    size: string;
    status: ContainerStatus;
    notes?: string;
  }) => {
    const created: FleetContainer = {
      id: makeLocalId('cnt'),
      ownerId: 'local',
      ...data,
    };
    setContainers((prev) =>
      [...prev, created].sort((a, b) =>
        a.containerNumber.localeCompare(b.containerNumber, 'en', { numeric: true })
      )
    );
    showToast('تمت إضافة الحاوية');
  };

  const handleBulkContainers = async (startNum: number, count: number, size: string) => {
    const safeCount = Math.min(Math.max(1, count), 100);
    const added: FleetContainer[] = [];
    const existingNums = new Set(containers.map((c) => c.containerNumber));
    for (let i = 0; i < safeCount; i++) {
      const num = String(startNum + i);
      if (existingNums.has(num)) continue;
      added.push({
        id: makeLocalId('cnt'),
        ownerId: 'local',
        containerNumber: num,
        size,
        status: 'available',
        notes: '',
      });
    }
    setContainers((prev) =>
      [...prev, ...added].sort((a, b) =>
        a.containerNumber.localeCompare(b.containerNumber, 'en', { numeric: true })
      )
    );
    showToast(`تم توليد ${added.length} حاوية وحفظها على الجهاز`);
  };

  const handleUpdateContainerStatus = async (id: string, status: ContainerStatus) => {
    setContainers((prev) => prev.map((c) => (c.id === id ? { ...c, status } : c)));
    showToast('تم تحديث حالة الحاوية');
  };

  const handleDeleteContainer = async (id: string) => {
    setContainers((prev) => prev.filter((c) => c.id !== id));
    showToast('تم حذف الحاوية');
  };

  const handleAddDriver = async (data: {
    name: string;
    truckNumber: string;
    phone?: string;
    active: boolean;
  }) => {
    setDrivers((prev) => [...prev, { id: makeLocalId('drv'), ownerId: 'local', ...data }]);
    showToast('تمت إضافة السائق');
  };

  const handleDeleteDriver = async (id: string) => {
    setDrivers((prev) => prev.filter((d) => d.id !== id));
    showToast('تم حذف السائق');
  };

  const handleSaveContract = async (input: ContractInput, existingId?: string) => {
    if (existingId) {
      setContracts((prev) =>
        prev.map((c) => (c.id === existingId ? { ...c, ...input } : c))
      );
      showToast('تم تحديث العقد');
    } else {
      setContracts((prev) => [
        { id: makeLocalId('ctr'), ownerId: 'local', ...input },
        ...prev,
      ]);
      showToast('تم حفظ العقد الجديد');
    }
  };

  const handleDeleteContract = async (id: string) => {
    setContracts((prev) => prev.filter((c) => c.id !== id));
    showToast('تم حذف العقد');
  };

  const handleSaveQuote = async (input: QuoteInput, existingId?: string) => {
    if (existingId) {
      setQuotes((prev) =>
        prev.map((q) => (q.id === existingId ? { ...q, ...input } : q))
      );
      showToast('تم تحديث عرض السعر');
    } else {
      setQuotes((prev) => [
        { id: makeLocalId('qt'), ownerId: 'local', ...input },
        ...prev,
      ]);
      showToast('تم إنشاء عرض السعر');
    }
  };

  const handleUpdateQuoteStatus = async (id: string, status: QuoteStatus) => {
    setQuotes((prev) => prev.map((q) => (q.id === id ? { ...q, status } : q)));
    showToast('تم تحديث حالة العرض');
  };

  const handleDeleteQuote = async (id: string) => {
    setQuotes((prev) => prev.filter((q) => q.id !== id));
    showToast('تم حذف عرض السعر');
  };

  const handleSaveSettings = async (data: Omit<CompanySettings, 'ownerId' | 'updatedAt'>) => {
    setSettings({ ownerId: 'local', ...data });
    showToast('تم حفظ بيانات المنشأة على الجهاز');
  };

  const handleSeedSample = async () => {
    setSeeding(true);
    try {
      const next = createSeedLocalData({
        bookings: bookingsRaw,
        containers,
        drivers,
        contracts,
        quotes,
        settings,
        lastSavedAt,
      });
      setBookingsRaw(next.bookings);
      setContainers(next.containers);
      setDrivers(next.drivers);
      setContracts(next.contracts);
      setQuotes(next.quotes);
      setSelectedScheduleDate(null);
      showToast('تمت إضافة البيانات التجريبية وحفظها محلياً');
    } finally {
      setSeeding(false);
    }
  };

  const handleConfirmResetAll = () => {
    const cleared = clearLocalWorkspace(settings, resetSettingsToo);
    setBookingsRaw(cleared.bookings);
    setContainers(cleared.containers);
    setDrivers(cleared.drivers);
    setContracts(cleared.contracts);
    setQuotes(cleared.quotes);
    if (resetSettingsToo) {
      setSettings(cleared.settings);
    }
    setLastSavedAt(cleared.lastSavedAt);
    setSelectedScheduleDate(null);
    setEditingBooking(null);
    setPickupTarget(null);
    setCollectTarget(null);
    setPrintDoc(null);
    setResetModalOpen(false);
    setResetSettingsToo(false);
    showToast(
      resetSettingsToo
        ? 'تم مسح جميع البيانات وإعادة تصفير النظام بالكامل'
        : 'تم مسح جميع السجلات وتصفيرها مع الاحتفاظ بإعدادات المؤسسة'
    );
  };

  const handleExportBackup = () => {
    exportLocalBackupJSON({
      bookings: bookingsRaw,
      containers,
      drivers,
      contracts,
      quotes,
      settings,
      lastSavedAt: new Date().toISOString(),
    });
    showToast('تم تنزيل ملف النسخة الاحتياطية على جهازك');
  };

  const handleImportBackup = (rawText: string) => {
    try {
      const restored = parseImportedBackupJSON(rawText);
      setBookingsRaw(restored.bookings);
      setContainers(restored.containers);
      setDrivers(restored.drivers);
      setContracts(restored.contracts);
      setQuotes(restored.quotes);
      setSettings(restored.settings);
      showToast('تم استعادة النسخة الاحتياطية بنجاح');
    } catch {
      showToast('تعذر قراءة ملف النسخة الاحتياطية');
    }
  };

  const currentNav = NAV_ITEMS.find((n) => n.id === activeTab) || NAV_ITEMS[0];
  const showSummaryBar = ['daily-booking', 'pickup', 'delivery', 'receipts', 'detailed'].includes(
    activeTab
  );

  const showAlertsBanner = ['daily-booking', 'pickup', 'delivery'].includes(activeTab);

  return (
    <div className="min-h-screen bg-[#F4F6F9] text-slate-900 flex" dir="rtl">
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-30 bg-slate-900/40 lg:hidden no-print"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* RTL Desktop Sidebar */}
      <aside
        className={`fixed lg:sticky top-0 right-0 z-40 h-screen w-64 bg-[#0F2744] text-white flex flex-col shrink-0 transition-transform duration-200 no-print ${
          sidebarOpen ? 'translate-x-0' : 'translate-x-full lg:translate-x-0'
        }`}
      >
        <div className="px-5 py-5 border-b border-white/10 flex items-center justify-between">
          <div>
            <div className="text-base font-bold tracking-tight whitespace-nowrap">
              نظام إدارة الحاويات
            </div>
            <div className="text-[11px] text-slate-300 mt-0.5 truncate max-w-[180px]">
              {settings.companyName}
            </div>
          </div>
          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            className="lg:hidden text-slate-300 hover:text-white cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto py-3 px-2.5 space-y-0.5">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            const countBadge =
              item.id === 'pickup' && overdueCount > 0
                ? overdueCount
                : item.id === 'receipts' && unpaidCount > 0
                ? unpaidCount
                : null;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setActiveTab(item.id);
                  setSidebarOpen(false);
                }}
                className={`w-full flex items-center justify-between px-3 py-2.5 rounded-md text-sm font-medium transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#1D406B] text-white'
                    : 'text-slate-200 hover:bg-white/10 hover:text-white'
                }`}
              >
                <span className="flex items-center gap-2.5 whitespace-nowrap">
                  <Icon className={`w-4 h-4 shrink-0 ${item.accent || 'text-slate-300'}`} />
                  <span>{item.label}</span>
                </span>
                {countBadge !== null && (
                  <span
                    className={`font-mono text-xs font-semibold tabular-nums ${
                      item.id === 'pickup' ? 'text-red-300' : 'text-emerald-300'
                    }`}
                  >
                    {countBadge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col no-print">
        <header className="sticky top-0 z-20 bg-white border-b border-slate-200 px-5 lg:px-7 py-3.5 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="lg:hidden p-1.5 text-slate-700 hover:bg-slate-100 rounded cursor-pointer"
              aria-label="القائمة"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <h1 className="text-base font-bold text-slate-900 truncate whitespace-nowrap">
                {currentNav.label}
              </h1>
              <p className="text-[11px] text-slate-500 hidden sm:block truncate">
                {currentNav.subtitle}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            {/* Live Local Date & Time */}
            <div className="hidden md:flex items-center gap-2.5 px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-md text-xs">
              <Clock className="w-3.5 h-3.5 text-[#0F2744] shrink-0" />
              <div className="flex items-center gap-2 whitespace-nowrap">
                <span className="font-semibold text-slate-800">{liveClock.weekday}</span>
                <span className="font-mono text-slate-600 num-ltr tabular-nums">{liveClock.dateText}</span>
                <span className="text-slate-300">|</span>
                <span className="font-mono font-bold text-[#0F2744] num-ltr tabular-nums">
                  {liveClock.timeText}
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                setEditingBooking(null);
                setBookingModalOpen(true);
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#0F2744] text-white text-xs font-semibold rounded-md hover:bg-[#17385F] transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <Plus className="w-4 h-4" />
              حجز حاوية جديد
            </button>
          </div>
        </header>

        {/* Compact live clock bar for mobile */}
        <div className="md:hidden px-4 py-2 bg-slate-50 border-b border-slate-200 flex items-center justify-between text-[11px] text-slate-700">
          <span className="font-semibold">{liveClock.weekday} · <span className="font-mono num-ltr">{liveClock.dateText}</span></span>
          <span className="font-mono font-bold text-[#0F2744] num-ltr tabular-nums">{liveClock.timeText}</span>
        </div>

        <main className="flex-1 p-4 lg:p-6 max-w-[1600px] w-full mx-auto">
          {showAlertsBanner && (
            <AlertsBanner
              alerts={operationalAlerts}
              onSelectDate={(iso) => {
                setSelectedScheduleDate(iso);
                if (activeTab !== 'daily-booking' && activeTab !== 'delivery') {
                  setActiveTab('daily-booking');
                }
              }}
              onOpenPickup={(b) => setPickupTarget(b)}
              onEditBooking={(b) => {
                setEditingBooking(b);
                setBookingModalOpen(true);
              }}
              onGoToPickupTab={() => {
                setSelectedScheduleDate(null);
                setActiveTab('pickup');
              }}
            />
          )}

          {showSummaryBar && (
            <FleetSummaryBar
              stats={fleetStats}
              schedule={rollingSchedule}
              selectedDate={selectedScheduleDate}
              onSelectDate={setSelectedScheduleDate}
              overdueCount={overdueCount}
              unpaidTotal={unpaidTotal}
            />
          )}

          {(activeTab === 'daily-booking' ||
            activeTab === 'pickup' ||
            activeTab === 'delivery' ||
            activeTab === 'receipts' ||
            activeTab === 'detailed') && (
            <BookingsSheetView
              mode={activeTab}
              bookings={computedBookings}
              selectedDate={selectedScheduleDate}
              onAddBooking={() => {
                setEditingBooking(null);
                setBookingModalOpen(true);
              }}
              onEditBooking={(b) => {
                setEditingBooking(b);
                setBookingModalOpen(true);
              }}
              onDeleteBooking={handleDeleteBooking}
              onQuickPickup={(b) => setPickupTarget(b)}
              onQuickCollect={(b) => setCollectTarget(b)}
              onPrintReceipt={(b) => triggerPrint({ type: 'receipt', booking: b })}
              onPrintDelivery={(b) => triggerPrint({ type: 'delivery-slip', booking: b })}
              onSeedSample={() => void handleSeedSample()}
              seeding={seeding}
            />
          )}

          {activeTab === 'contracts' && (
            <ContractsView
              contracts={contracts}
              settings={settings}
              onSave={handleSaveContract}
              onDelete={handleDeleteContract}
              onPrint={(contract) => triggerPrint({ type: 'contract', contract })}
            />
          )}

          {activeTab === 'quotes' && (
            <QuotesView
              quotes={quotes}
              vatRate={settings.vatRate}
              onSave={handleSaveQuote}
              onDelete={handleDeleteQuote}
              onPrint={(quote) => triggerPrint({ type: 'quote', quote })}
              onUpdateStatus={handleUpdateQuoteStatus}
            />
          )}

          {(activeTab === 'daily-report' || activeTab === 'report') && (
            <ReportsView
              mode={activeTab}
              bookings={computedBookings}
              onPrintDaily={(date, toDate) => triggerPrint({ type: 'daily-report', date, toDate })}
              onPrintFull={(year, fromDate, toDate) =>
                triggerPrint({ type: 'full-report', year, fromDate, toDate })
              }
            />
          )}

          {activeTab === 'fleet' && (
            <FleetSettingsView
              containers={containers}
              drivers={drivers}
              settings={settings}
              onAddContainer={handleAddContainer}
              onBulkGenerateContainers={handleBulkContainers}
              onUpdateContainerStatus={handleUpdateContainerStatus}
              onDeleteContainer={handleDeleteContainer}
              onAddDriver={handleAddDriver}
              onDeleteDriver={handleDeleteDriver}
              onSaveSettings={handleSaveSettings}
              onSeedSample={handleSeedSample}
              onRequestReset={() => setResetModalOpen(true)}
              onExportBackup={handleExportBackup}
              onImportBackup={handleImportBackup}
              seeding={seeding}
            />
          )}
        </main>
      </div>

      {/* Modals */}
      <BookingModal
        open={bookingModalOpen}
        initialBooking={editingBooking}
        drivers={drivers}
        containers={containers}
        defaultRentalDays={settings.defaultRentalDays}
        defaultPrice={settings.defaultContainerPrice}
        onClose={() => {
          setBookingModalOpen(false);
          setEditingBooking(null);
        }}
        onSave={handleSaveBooking}
      />

      <PickupModal
        booking={pickupTarget}
        drivers={drivers}
        onClose={() => setPickupTarget(null)}
        onConfirm={handleQuickPickup}
      />

      <CollectPaymentModal
        booking={collectTarget}
        onClose={() => setCollectTarget(null)}
        onConfirm={handleQuickCollect}
      />

      {/* Print-Only View */}
      <PrintView doc={printDoc} settings={settings} allBookings={computedBookings} />

      {/* Reset All Data Confirmation Modal */}
      {resetModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 no-print"
          dir="rtl"
        >
          <div className="bg-white border border-slate-200 rounded-lg shadow-xl max-w-md w-full overflow-hidden">
            <div className="px-5 py-4 bg-red-50 border-b border-red-100 flex items-center justify-between">
              <div className="flex items-center gap-2 text-red-800 font-bold text-sm">
                <RotateCcw className="w-4 h-4 shrink-0" />
                تأكيد مسح البيانات وتصفير النظام
              </div>
              <button
                type="button"
                onClick={() => {
                  setResetModalOpen(false);
                  setResetSettingsToo(false);
                }}
                className="text-red-700/70 hover:text-red-900 cursor-pointer"
                aria-label="إغلاق"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4 text-xs text-slate-700">
              <p className="leading-relaxed">
                سيتم مسح السجلات التالية نهائياً من هذا الجهاز وتصفير جميع الأرقام والتقارير:
              </p>
              <div className="grid grid-cols-2 gap-2 bg-slate-50 border border-slate-200 rounded-md p-3 font-medium">
                <div className="flex items-center justify-between">
                  <span className="text-slate-600">الحجوزات:</span>
                  <span className="font-mono font-bold text-slate-900">{bookingsRaw.length}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-600">الحاويات:</span>
                  <span className="font-mono font-bold text-slate-900">{containers.length}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-600">السائقون:</span>
                  <span className="font-mono font-bold text-slate-900">{drivers.length}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-600">العقود:</span>
                  <span className="font-mono font-bold text-slate-900">{contracts.length}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-600">عروض الأسعار:</span>
                  <span className="font-mono font-bold text-slate-900">{quotes.length}</span>
                </div>
              </div>

              <label className="flex items-center gap-2 cursor-pointer select-none text-slate-800">
                <input
                  type="checkbox"
                  checked={resetSettingsToo}
                  onChange={(e) => setResetSettingsToo(e.target.checked)}
                  className="rounded border-slate-300 text-red-600 focus:ring-red-500"
                />
                <span>إرجاع إعدادات المؤسسة للوضع الافتراضي أيضاً</span>
              </label>

              <p className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded px-3 py-2">
                يفضل تنزيل نسخة احتياطية قبل المسح إذا كانت لديك بيانات فعلية تريد الاحتفاظ بها.
              </p>

              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setResetModalOpen(false);
                    setResetSettingsToo(false);
                  }}
                  className="px-4 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md cursor-pointer"
                >
                  إلغاء
                </button>
                <button
                  type="button"
                  onClick={handleConfirmResetAll}
                  className="px-4 py-2 text-xs font-semibold text-white bg-red-600 hover:bg-red-700 rounded-md cursor-pointer"
                >
                  نعم، مسح وتصفير الآن
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Toast Feedback */}
      {toast && (
        <div className="fixed bottom-5 left-5 z-50 bg-[#0F2744] text-white text-xs font-semibold px-4 py-2.5 rounded-md border border-white/10 shadow-lg no-print">
          {toast}
        </div>
      )}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AppContent />
    </ErrorBoundary>
  );
}
