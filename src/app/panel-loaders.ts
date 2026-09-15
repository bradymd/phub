import { lazy, type ComponentType, type LazyExoticComponent } from 'react';
import type { PanelId } from '../config/panels';

export interface PanelComponentProps {
  onClose: () => void;
}

export const systemPanelIds = ['ai', 'backup'] as const;
export type SystemPanelId = typeof systemPanelIds[number];
export type PanelModalId = PanelId | SystemPanelId;
type PanelComponent = ComponentType<PanelComponentProps>;

function lazyPanel(
  loader: () => Promise<Record<string, unknown>>,
  exportName: string,
): LazyExoticComponent<PanelComponent> {
  return lazy(async () => {
    const loadedModule = await loader();
    return { default: loadedModule[exportName] as PanelComponent };
  });
}

export const panelLoaders: Record<PanelModalId, LazyExoticComponent<PanelComponent>> = {
  certificates: lazyPanel(() => import('./components/CertificateManagerSecure'), 'CertificateManagerSecure'),
  education: lazyPanel(() => import('./components/EducationManagerSecure'), 'EducationManagerSecure'),
  employment: lazyPanel(() => import('./components/EmploymentManagerSecure'), 'EmploymentManagerSecure'),
  health: lazyPanel(() => import('./components/MedicalHistoryManagerSecure'), 'MedicalHistoryManagerSecure'),
  dental: lazyPanel(() => import('./components/DentalManagerSecure'), 'DentalManagerSecure'),
  finance: lazyPanel(() => import('./components/FinanceManagerSecure'), 'FinanceManagerSecure'),
  pensions: lazyPanel(() => import('./components/PensionManagerSecure'), 'PensionManagerSecure'),
  budget: lazyPanel(() => import('./components/BudgetManagerSecure'), 'BudgetManagerSecure'),
  kakeibo: lazyPanel(() => import('./components/KakeiboManagerSecure'), 'KakeiboManagerSecure'),
  vehicles: lazyPanel(() => import('./components/vehicles/VehicleManagerSecure'), 'VehicleManagerSecure'),
  property: lazyPanel(() => import('./components/PropertyManagerSecure'), 'PropertyManagerSecure'),
  files: lazyPanel(() => import('./components/FilesManagerSecure'), 'FilesManagerSecure'),
  contacts: lazyPanel(() => import('./components/ContactsManagerSecure'), 'ContactsManagerSecure'),
  websites: lazyPanel(() => import('./components/VirtualHighStreetSecure'), 'VirtualHighStreetSecure'),
  pets: lazyPanel(() => import('./components/PetsManagerSecure'), 'PetsManagerSecure'),
  holidayplans: lazyPanel(() => import('./components/HolidayPlansManagerSecure'), 'HolidayPlansManagerSecure'),
  ai: lazyPanel(() => import('./components/AIOverview'), 'AIOverview'),
  backup: lazyPanel(() => import('./components/BackupManager'), 'BackupManager'),
};
