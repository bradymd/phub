import { describe, expect, it } from 'vitest';
import {
  Vehicle,
  emptyServiceEntry,
  emptyVehicle,
  getFuelLabel,
  getNextServiceDueDate,
  getOwnershipLabel,
  getServiceTypeLabel,
  getStatusLabel,
  getVehicleStatus,
} from './model';

function vehicle(overrides: Partial<Vehicle> = {}): Vehicle {
  return {
    ...emptyVehicle,
    id: 'vehicle-1',
    registration: 'AB12 CDE',
    serviceHistory: [],
    ...overrides,
  };
}

describe('vehicle model helpers', () => {
  it('defaults new vehicles and service entries to active usable shapes', () => {
    expect(emptyVehicle.status).toBe('active');
    expect(emptyVehicle.serviceHistory).toEqual([]);
    expect(emptyVehicle.motHistory).toEqual([]);
    expect(emptyServiceEntry.type).toBe('service');
    expect(emptyServiceEntry.documents).toEqual([]);
  });

  it('treats legacy vehicles without status as active', () => {
    const legacyVehicle = vehicle({ status: undefined });

    expect(getVehicleStatus(legacyVehicle)).toBe('active');
    expect(getStatusLabel('active')).toBe('Active');
    expect(getStatusLabel('on_order')).toBe('On Order');
    expect(getStatusLabel('archived')).toBe('Archived');
  });

  it('formats select-backed vehicle labels', () => {
    expect(getFuelLabel('petrol')).toBe('Petrol');
    expect(getFuelLabel('other')).toBe('other');
    expect(getOwnershipLabel('financed')).toBe('Financed');
    expect(getServiceTypeLabel('mot')).toBe('MOT');
    expect(getServiceTypeLabel('other')).toBe('Other');
  });

  it('uses the most recent service entry with a next-service date', () => {
    const nextDate = getNextServiceDueDate(vehicle({
      serviceHistory: [
        {
          ...emptyServiceEntry,
          id: 'older',
          date: '2024-01-10',
          description: 'Annual service',
          nextServiceDate: '2025-01-10',
        },
        {
          ...emptyServiceEntry,
          id: 'newer',
          date: '2024-08-10',
          description: 'Repair',
          nextServiceDate: '2025-08-10',
        },
        {
          ...emptyServiceEntry,
          id: 'newest-without-next',
          date: '2024-12-10',
          description: 'Tyres',
          nextServiceDate: '',
        },
      ],
    }));

    expect(nextDate).toBe('2025-08-10');
  });
});
