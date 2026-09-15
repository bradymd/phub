import type { ChangeEvent } from 'react';
import { FileText, Trash, Upload } from 'lucide-react';
import type { DocumentReference } from '../../../services/document-service';

type DocumentTone = 'blue' | 'orange' | 'purple';

const toneClasses: Record<DocumentTone, { item: string; removeHover: string }> = {
  blue: {
    item: 'bg-blue-100 text-blue-700',
    removeHover: 'hover:bg-blue-200',
  },
  orange: {
    item: 'bg-orange-100 text-orange-700',
    removeHover: 'hover:bg-orange-200',
  },
  purple: {
    item: 'bg-purple-100 text-purple-700',
    removeHover: 'hover:bg-purple-200',
  },
};

interface VehicleDocumentUploadProps {
  documents?: DocumentReference[];
  label: string;
  uploadLabel: string;
  tone: DocumentTone;
  onUpload: (event: ChangeEvent<HTMLInputElement>) => void;
  onRemove: (docRef: DocumentReference) => void;
  onView?: (docRef: DocumentReference) => void;
}

export function VehicleDocumentUpload({
  documents = [],
  label,
  uploadLabel,
  tone,
  onUpload,
  onRemove,
  onView,
}: VehicleDocumentUploadProps) {
  const classes = toneClasses[tone];

  return (
    <div className="mt-3">
      <label className="block text-xs text-gray-500 mb-2">{label}</label>
      <div className="flex flex-wrap gap-2 mb-2">
        {documents.map((doc) => (
          <div key={doc.id} className={`flex items-center gap-2 px-3 py-2 rounded-lg ${classes.item}`}>
            <FileText className="w-4 h-4" />
            {onView ? (
              <button
                onClick={() => onView(doc)}
                className="text-sm hover:underline"
              >
                {doc.filename}
              </button>
            ) : (
              <span className="text-sm">{doc.filename}</span>
            )}
            <button
              onClick={() => onRemove(doc)}
              className={`p-1 rounded ${classes.removeHover}`}
              title="Remove document"
            >
              <Trash className="w-3 h-3" />
            </button>
          </div>
        ))}
      </div>
      <label className="flex items-center gap-2 px-4 py-2 bg-white border border-gray-300 rounded-lg cursor-pointer hover:bg-gray-50 w-fit">
        <Upload className="w-4 h-4 text-gray-500" />
        <span className="text-sm text-gray-600">{uploadLabel}</span>
        <input
          type="file"
          accept="image/*,.pdf"
          onChange={onUpload}
          className="hidden"
        />
      </label>
    </div>
  );
}
