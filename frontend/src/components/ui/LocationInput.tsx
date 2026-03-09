import { useState } from 'react';
import { MapPinIcon, ChevronDownIcon, ChevronUpIcon } from '@heroicons/react/24/outline';

interface LocationInputProps {
  lat: string;
  lng: string;
  label: string;
  onLatChange: (v: string) => void;
  onLngChange: (v: string) => void;
  onLabelChange: (v: string) => void;
  errors?: { lat?: string; lng?: string; label?: string };
  required?: boolean;
}

const inputClass =
  'mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm shadow-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500';

export default function LocationInput({
  lat,
  lng,
  label,
  onLatChange,
  onLngChange,
  onLabelChange,
  errors,
  required = false,
}: LocationInputProps) {
  const [open, setOpen] = useState(!!lat || !!lng || required);

  return (
    <div className="rounded-lg border border-slate-200 bg-slate-50 p-4">
      <button
        type="button"
        onClick={() => setOpen(!open)}
        className="flex w-full items-center justify-between text-sm font-medium text-slate-700"
      >
        <span className="flex items-center gap-2">
          <MapPinIcon className="h-4 w-4 text-indigo-500" />
          Location (GPS Coordinates)
          {!required && <span className="text-slate-400 font-normal">— optional</span>}
        </span>
        {open ? (
          <ChevronUpIcon className="h-4 w-4 text-slate-400" />
        ) : (
          <ChevronDownIcon className="h-4 w-4 text-slate-400" />
        )}
      </button>

      {open && (
        <div className="mt-3 space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-600">Latitude</label>
              <input
                type="number"
                step="any"
                min={-90}
                max={90}
                value={lat}
                onChange={(e) => onLatChange(e.target.value)}
                className={inputClass}
                placeholder="e.g. 48.8566"
              />
              {errors?.lat && <p className="mt-1 text-xs text-red-600">{errors.lat}</p>}
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600">Longitude</label>
              <input
                type="number"
                step="any"
                min={-180}
                max={180}
                value={lng}
                onChange={(e) => onLngChange(e.target.value)}
                className={inputClass}
                placeholder="e.g. 2.3522"
              />
              {errors?.lng && <p className="mt-1 text-xs text-red-600">{errors.lng}</p>}
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600">Label (optional description)</label>
            <input
              type="text"
              value={label}
              onChange={(e) => onLabelChange(e.target.value)}
              className={inputClass}
              placeholder="e.g. Warehouse B, Loading Dock"
            />
          </div>
        </div>
      )}
    </div>
  );
}
