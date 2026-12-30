import type { Timestamp } from 'firebase/firestore';

export type BookingStatus = 'out' | 'returned' | 'scheduled';
export type PaymentMethod = 'transfer' | 'cash' | 'pending' | 'contract';
export type ContainerStatus = 'available' | 'out' | 'maintenance';
export type ContractType = 'discounted' | 'standard';
export type ContractStatus = 'active' | 'expired' | 'cancelled';
export type QuoteStatus = 'draft' | 'sent' | 'accepted' | 'rejected';

export type ActiveTab =
  | 'daily-booking'
  | 'pickup'
  | 'delivery'
  | 'receipts'
  | 'detailed'
  | 'contracts'
  | 'quotes'
  | 'daily-report'
  | 'report'
  | 'fleet';

export interface Booking {
  id: string;
  ownerId: string;
  containerNumber: string;
  containerSize?: string;
  deliveryDate: string; // YYYY-MM-DD
  requiredDays: number;
  pickupDate?: string; // YYYY-MM-DD or ''
  status: BookingStatus;
  amount: number;
  collected: number;
  transferDate?: string; // YYYY-MM-DD or ''
  paymentMethod: PaymentMethod;
  paymentNote?: string;
  deliveryDriver?: string;
  deliveryTruck?: string;
  pickupDriver?: string;
  pickupTruck?: string;
  customerPhone?: string;
  customerName?: string;
  city?: string;
  district?: string;
  landmark?: string;
  flagE?: string;
  flagN?: string;
  details?: string;
  receiptNumber?: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export type BookingInput = Omit<Booking, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>;

export interface FleetContainer {
  id: string;
  ownerId: string;
  containerNumber: string;
  size: string;
  status: ContainerStatus;
  notes?: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface Driver {
  id: string;
  ownerId: string;
  name: string;
  truckNumber: string;
  phone?: string;
  active: boolean;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface Contract {
  id: string;
  ownerId: string;
  contractNumber: string;
  contractType: ContractType;
  customerName: string;
  contactPerson?: string;
  commercialReg?: string;
  taxNumber?: string;
  telephone?: string;
  ext?: string;
  fax?: string;
  phone?: string;
  city?: string;
  cityEn?: string;
  district?: string;
  address?: string;
  addressEn?: string;
  containerSize?: string;
  containerCount: number;
  tripPrice: number;
  monthlyDumpingPerCont?: number;
  additionalTripPrice?: number;
  contractPeriodDays?: number;
  discountPercent: number;
  includeVat: boolean;
  startDate: string;
  endDate: string;
  status: ContractStatus;
  terms?: string;
  agreementAr?: string;
  agreementEn?: string;
  materialAr?: string;
  materialEn?: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export type ContractInput = Omit<Contract, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>;

export interface Quote {
  id: string;
  ownerId: string;
  quoteNumber: string;
  customerName: string;
  phone?: string;
  city?: string;
  containerSize?: string;
  quantity: number;
  unitPrice: number;
  discountAmount: number;
  includeVat: boolean;
  validUntil: string;
  status: QuoteStatus;
  notes?: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export type QuoteInput = Omit<Quote, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>;

export interface CompanySettings {
  ownerId: string;
  companyName: string;
  commercialReg?: string;
  taxNumber?: string;
  phone?: string;
  city?: string;
  address?: string;
  defaultRentalDays: number;
  defaultContainerPrice: number;
  defaultTotalContainers: number;
  vatRate: number;
  updatedAt?: Timestamp;
}

export interface ComputedBooking extends Booking {
  calculatedPickupDate: string; // تاريخ التفريغ حسابياً
  actualDays: number | null; // عدد الأيام
  delayDays: number; // أيام التأخير (سالب = متبقي أيام، موجب = تأخير)
  unpaidAmount: number; // مبلغ لم يسدد
  needsPickupAlert: boolean; // ناتج المعادلة > 0 ويجب التفريغ
}

export type PrintDocument =
  | { type: 'receipt'; booking: ComputedBooking }
  | { type: 'delivery-slip'; booking: ComputedBooking }
  | { type: 'contract'; contract: Contract }
  | { type: 'quote'; quote: Quote }
  | { type: 'daily-report'; date: string; toDate?: string }
  | { type: 'full-report'; year?: number; fromDate?: string; toDate?: string }
  | null;
