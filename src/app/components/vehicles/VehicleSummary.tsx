import { Car, FileText, Shield } from 'lucide-react';

export interface VehicleSummaryCounts {
  total: number;
  motDue: number;
  insuranceDue: number;
}

interface VehicleSummaryProps {
  counts: VehicleSummaryCounts;
}

export function VehicleSummary({ counts }: VehicleSummaryProps) {
  return (
    <div className="p-6 bg-gradient-to-br from-slate-50 to-slate-100 border-b border-gray-200">
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-white rounded-xl p-4 shadow-sm">
          <div className="flex items-center gap-3 mb-2">
            <div className="p-2 bg-slate-100 text-slate-600 rounded-lg">
              <Car className="w-5 h-5" />
            </div>
            <p className="text-sm text-gray-600">Total Vehicles</p>
          </div>
          <p className="text-2xl font-semibold text-gray-900">{counts.total}</p>
        </div>
        <div className="bg-white rounded-xl p-4 shadow-sm">
          <div className="flex items-center gap-3 mb-2">
            <div className={`p-2 rounded-lg ${counts.motDue > 0 ? 'bg-red-100 text-red-600' : 'bg-green-100 text-green-600'}`}>
              <FileText className="w-5 h-5" />
            </div>
            <p className="text-sm text-gray-600">MOT Due</p>
          </div>
          <p className={`text-2xl font-semibold ${counts.motDue > 0 ? 'text-red-600' : 'text-gray-900'}`}>
            {counts.motDue}
          </p>
        </div>
        <div className="bg-white rounded-xl p-4 shadow-sm">
          <div className="flex items-center gap-3 mb-2">
            <div className={`p-2 rounded-lg ${counts.insuranceDue > 0 ? 'bg-orange-100 text-orange-600' : 'bg-green-100 text-green-600'}`}>
              <Shield className="w-5 h-5" />
            </div>
            <p className="text-sm text-gray-600">Insurance Due</p>
          </div>
          <p className={`text-2xl font-semibold ${counts.insuranceDue > 0 ? 'text-orange-600' : 'text-gray-900'}`}>
            {counts.insuranceDue}
          </p>
        </div>
      </div>
    </div>
  );
}
