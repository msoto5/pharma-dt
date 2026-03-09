import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import toast from 'react-hot-toast';
import { updateTelemetry } from '../api/telemetryService';
import { extractErrorMessage } from '../utils/formatters';
import type { TelemetryResponse } from '../types';
import LocationInput from '../components/ui/LocationInput';
import {
  ShieldCheckIcon,
  ShieldExclamationIcon,
  ChevronDownIcon,
  ChevronRightIcon,
} from '@heroicons/react/24/outline';

const schema = z.object({
  productID: z.string().min(1, 'Product ID is required'),
  deviceID: z.string().min(1, 'Gateway ID is required'),
  temperature: z.coerce.number().optional(),
  humidity: z.coerce.number().optional(),
  signedPayload: z.string().optional(),
  gatewaySignature: z.string().optional(),
  gatewayAlgorithm: z.string().optional(),
  sequenceNumber: z.coerce.number().int().min(1).optional(),
});

type FormData = z.infer<typeof schema>;

export default function TelemetryPage() {
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<TelemetryResponse | null>(null);
  const [locLat, setLocLat] = useState('');
  const [locLng, setLocLng] = useState('');
  const [locLabel, setLocLabel] = useState('');
  const [showSignature, setShowSignature] = useState(false);

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm({ resolver: zodResolver(schema) });

  const onSubmit = async (raw: Record<string, unknown>) => {
    const data = raw as FormData;
    setLoading(true);
    setResult(null);
    try {
      const payload: Record<string, unknown> = {
        productID: data.productID,
        deviceID: data.deviceID,
      };
      if (data.temperature !== undefined && !isNaN(data.temperature)) payload.temperature = data.temperature;
      if (data.humidity !== undefined && !isNaN(data.humidity)) payload.humidity = data.humidity;
      if (locLat && locLng) {
        payload.location = { lat: parseFloat(locLat), lng: parseFloat(locLng), ...(locLabel ? { label: locLabel } : {}) };
      }

      // Attach gateway signature fields if all 3 + sequenceNumber are provided
      if (data.signedPayload && data.gatewaySignature && data.gatewayAlgorithm) {
        payload.signedPayload = data.signedPayload;
        payload.gatewaySignature = data.gatewaySignature;
        payload.gatewayAlgorithm = data.gatewayAlgorithm;
        if (data.sequenceNumber) payload.sequenceNumber = data.sequenceNumber;
      }

      const res = await updateTelemetry(payload as FormData);
      setResult(res);

      if (res.invalidated) {
        toast.error('Telemetry violation detected — medicine INVALIDATED');
      } else {
        toast.success('Telemetry updated successfully');
      }
    } catch (err) {
      toast.error(extractErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  const inputClass =
    'mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm shadow-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500';

  return (
    <div className="mx-auto max-w-lg">
      <h1 className="mb-6 text-2xl font-bold text-slate-900">Submit Telemetry</h1>
      <div className="rounded-xl border border-slate-200 bg-white p-6">
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-slate-700">Product ID</label>
            <input {...register('productID')} className={inputClass} placeholder="e.g. GTIN-001" />
            {errors.productID && <p className="mt-1 text-xs text-red-600">{errors.productID.message}</p>}
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700">Gateway ID</label>
            <input {...register('deviceID')} className={inputClass} placeholder="e.g. GW-TEMP-001" />
            {errors.deviceID && <p className="mt-1 text-xs text-red-600">{errors.deviceID.message}</p>}
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-slate-700">Temperature (°C)</label>
              <input type="number" step="any" {...register('temperature')} className={inputClass} placeholder="e.g. 22.5" />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700">Humidity (%)</label>
              <input type="number" step="any" {...register('humidity')} className={inputClass} placeholder="e.g. 55.0" />
            </div>
          </div>
          <div>
            <LocationInput
              lat={locLat}
              lng={locLng}
              label={locLabel}
              onLatChange={setLocLat}
              onLngChange={setLocLng}
              onLabelChange={setLocLabel}
            />
          </div>

          {/* ── Gateway Signature Fields (collapsible) ── */}
          <div className="rounded-lg border border-slate-200">
            <button
              type="button"
              onClick={() => setShowSignature(!showSignature)}
              className="flex w-full items-center justify-between px-4 py-3 text-left text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              <span className="flex items-center gap-2">
                <ShieldCheckIcon className="h-4 w-4 text-indigo-500" />
                Gateway Signature (optional)
              </span>
              {showSignature ? (
                <ChevronDownIcon className="h-4 w-4 text-slate-400" />
              ) : (
                <ChevronRightIcon className="h-4 w-4 text-slate-400" />
              )}
            </button>
            {showSignature && (
              <div className="space-y-3 border-t border-slate-200 px-4 py-3">
                <p className="text-xs text-slate-500">
                  Provide all fields to submit gateway-signed telemetry. Generate with:{' '}
                  <code className="rounded bg-slate-100 px-1">node crypto-cli.js gateway-sign</code>
                </p>
                <div>
                  <label className="block text-xs font-medium text-slate-600">Signed Payload</label>
                  <textarea
                    {...register('signedPayload')}
                    className={`${inputClass} font-mono text-xs`}
                    rows={2}
                    placeholder='{"deviceID":"...","temperature":...}'
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600">Gateway Signature</label>
                  <input {...register('gatewaySignature')} className={`${inputClass} font-mono text-xs`} placeholder="Base64 signature..." />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-600">Gateway Algorithm</label>
                    <select {...register('gatewayAlgorithm')} className={inputClass}>
                      <option value="">Select...</option>
                      <option value="Ed25519">Ed25519</option>
                      <option value="ECDSA-P256">ECDSA-P256</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600">Sequence Number</label>
                    <input type="number" {...register('sequenceNumber')} className={inputClass} placeholder="e.g. 1" />
                  </div>
                </div>
              </div>
            )}
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {loading ? 'Submitting…' : 'Submit Telemetry'}
          </button>
        </form>
      </div>

      {/* Result */}
      {result && (
        <div
          className={`mt-6 rounded-xl border p-6 ${
            result.invalidated
              ? 'border-red-200 bg-red-50'
              : 'border-emerald-200 bg-emerald-50'
          }`}
        >
          <div className="flex items-center justify-between">
            <h3
              className={`text-sm font-semibold ${
                result.invalidated ? 'text-red-800' : 'text-emerald-800'
              }`}
            >
              {result.message}
            </h3>
            <SignatureBadge verified={result.signatureVerified} />
          </div>
          {result.violations && result.violations.length > 0 && (
            <div className="mt-3 space-y-1">
              {result.violations.map((v, i) => (
                <p key={i} className="text-sm text-red-700">
                  {v.type}: {v.value}
                </p>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function SignatureBadge({ verified }: { verified?: boolean }) {
  if (verified === true) {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-medium text-emerald-700">
        <ShieldCheckIcon className="h-3.5 w-3.5" />
        Signature Verified
      </span>
    );
  }
  if (verified === false) {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-red-100 px-2.5 py-0.5 text-xs font-medium text-red-700">
        <ShieldExclamationIcon className="h-3.5 w-3.5" />
        Signature Failed
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-500">
      Unsigned
    </span>
  );
}
