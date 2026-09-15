import type { DocumentReference } from '../../../services/document-service';

export interface ServiceEntry {
  id: string;
  date: string;
  mileage: number;
  type: 'service' | 'mot' | 'repair' | 'tyres' | 'other';
  description: string;
  cost: number;
  garage: string;
  nextServiceDate?: string;
  nextServiceMileage?: number;
  documents?: DocumentReference[];
}

export interface MOTRecord {
  id: string;
  testDate: string;
  expiryDate: string;
  testCentre: string;
  mileage: number;
  result: 'pass' | 'fail';
  advisories?: string;
  certificate?: DocumentReference;
  receipt?: DocumentReference;
  otherDocuments?: DocumentReference[];
}

export interface Vehicle {
  id: string;
  registration: string;
  make: string;
  model: string;
  year: string;
  color: string;
  fuelType: 'petrol' | 'diesel' | 'electric' | 'hybrid' | 'other';
  status?: 'active' | 'on_order' | 'archived';
  purchaseDate: string;
  purchasePrice: number;
  purchasedFrom: string;
  ownership: 'owned' | 'financed' | 'leased';
  monthlyPayment: number;
  financeEndDate: string;
  financeDocuments?: DocumentReference[];
  insurer: string;
  insurancePolicyNumber: string;
  insuranceRenewalDate: string;
  insuranceType: 'comprehensive' | 'third_party' | 'third_party_fire_theft' | '';
  insuredDrivers: string;
  insuranceDocuments?: DocumentReference[];
  breakdownProvider: string;
  breakdownMembershipNumber: string;
  breakdownContact: string;
  recoveryContact: string;
  breakdownDocuments?: DocumentReference[];
  motDueDate: string;
  taxDueDate: string;
  motHistory?: MOTRecord[];
  currentMileage: number;
  documents?: DocumentReference[];
  serviceHistory: ServiceEntry[];
  notes: string;
}

export type VehicleStatus = NonNullable<Vehicle['status']>;
export type VehicleDocumentField = 'documents' | 'insuranceDocuments' | 'breakdownDocuments' | 'financeDocuments';

export const emptyVehicle: Omit<Vehicle, 'id'> = {
  registration: '',
  make: '',
  model: '',
  year: '',
  color: '',
  fuelType: 'petrol',
  status: 'active',
  purchaseDate: '',
  purchasePrice: 0,
  purchasedFrom: '',
  ownership: 'owned',
  monthlyPayment: 0,
  financeEndDate: '',
  financeDocuments: [],
  insurer: '',
  insurancePolicyNumber: '',
  insuranceRenewalDate: '',
  insuranceType: '',
  insuredDrivers: '',
  insuranceDocuments: [],
  breakdownProvider: '',
  breakdownMembershipNumber: '',
  breakdownContact: '',
  recoveryContact: '',
  breakdownDocuments: [],
  motDueDate: '',
  taxDueDate: '',
  motHistory: [],
  currentMileage: 0,
  documents: [],
  serviceHistory: [],
  notes: '',
};

export const emptyServiceEntry: Omit<ServiceEntry, 'id'> = {
  date: '',
  mileage: 0,
  type: 'service',
  description: '',
  cost: 0,
  nextServiceDate: '',
  nextServiceMileage: 0,
  documents: [],
  garage: '',
};

export function getNextServiceDueDate(vehicle: Vehicle): string | null {
  const serviceHistory = vehicle.serviceHistory || [];
  if (serviceHistory.length === 0) return null;

  const entriesWithNextDate = serviceHistory
    .filter(entry => entry.nextServiceDate)
    .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

  return entriesWithNextDate.length > 0 ? entriesWithNextDate[0].nextServiceDate! : null;
}

export function getVehicleStatus(vehicle: Vehicle): VehicleStatus {
  return vehicle.status || 'active';
}

export function getStatusLabel(status: VehicleStatus): string {
  switch (status) {
    case 'on_order':
      return 'On Order';
    case 'archived':
      return 'Archived';
    default:
      return 'Active';
  }
}

export function getOwnershipLabel(ownership: Vehicle['ownership']): string {
  switch (ownership) {
    case 'owned':
      return 'Owned';
    case 'financed':
      return 'Financed';
    case 'leased':
      return 'Leased';
    default:
      return ownership;
  }
}

export function getFuelLabel(fuel: Vehicle['fuelType']): string {
  switch (fuel) {
    case 'petrol':
      return 'Petrol';
    case 'diesel':
      return 'Diesel';
    case 'electric':
      return 'Electric';
    case 'hybrid':
      return 'Hybrid';
    default:
      return fuel;
  }
}

export function getServiceTypeLabel(type: ServiceEntry['type']): string {
  switch (type) {
    case 'service':
      return 'Service';
    case 'mot':
      return 'MOT';
    case 'repair':
      return 'Repair';
    case 'tyres':
      return 'Tyres';
    default:
      return 'Other';
  }
}
