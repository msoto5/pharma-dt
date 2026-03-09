import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import toast from 'react-hot-toast';
import { initMedicine } from '../api/medicineService';
import { extractErrorMessage } from '../utils/formatters';
import LocationInput from '../components/ui/LocationInput';

const schema = z.object({
  productID: z.string().min(1, 'Product ID is required'),
  batchID: z.string().min(1, 'Batch ID is required'),
  name: z.string().min(1, 'Name is required'),
  expiryDate: z.string().min(1, 'Expiry date is required'),
  constraints: z.object({
    minTemp: z.coerce.number({ error: 'Required' }),
    maxTemp: z.coerce.number({ error: 'Required' }),
    minHumidity: z.coerce.number({ error: 'Required' }),
    maxHumidity: z.coerce.number({ error: 'Required' }),
  }),
  passport: z
    .object({
      imageHash: z.string().optional(),
      qualityCertHash: z.string().optional(),
      rawTelemetryHash: z.string().optional(),
      gmpCertificateHash: z.string().optional(),
    })
    .optional(),
});

type FormData = z.infer<typeof schema>;

export default function MedicineNewPage() {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(false);
  const [showPassport, setShowPassport] = useState(false);
  const [locLat, setLocLat] = useState('');
  const [locLng, setLocLng] = useState('');
  const [locLabel, setLocLabel] = useState('');

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(schema),
    defaultValues: {
      passport: {},
    },
  });

  const onSubmit = async (raw: Record<string, unknown>) => {
    setLoading(true);
    try {
      const data = raw as FormData;
      // Convert date to ISO string
      const expiryDate = new Date(data.expiryDate).toISOString();

      // Build location object if coordinates provided
      const location = locLat && locLng
        ? { lat: parseFloat(locLat), lng: parseFloat(locLng), ...(locLabel ? { label: locLabel } : {}) }
        : undefined;

      await initMedicine({
        productID: data.productID,
        batchID: data.batchID,
        name: data.name,
        expiryDate,
        location,
        constraints: data.constraints,
        passport: data.passport,
      });

      toast.success('Medicine pack created successfully');
      navigate(`/medicines/${encodeURIComponent(data.productID)}`);
    } catch (err) {
      toast.error(extractErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  const inputClass =
    'mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm shadow-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500';

  return (
    <div className="mx-auto max-w-2xl">
      <h1 className="mb-6 text-2xl font-bold text-slate-900">Create Medicine Pack</h1>

      <form onSubmit={handleSubmit(onSubmit)} className="space-y-6">
        {/* Basic Info */}
        <div className="rounded-xl border border-slate-200 bg-white p-6">
          <h2 className="mb-4 text-lg font-semibold text-slate-900">Basic Information</h2>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-sm font-medium text-slate-700">Product ID</label>
              <input {...register('productID')} className={inputClass} placeholder="e.g. GTIN-001" />
              {errors.productID && <p className="mt-1 text-xs text-red-600">{errors.productID.message}</p>}
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700">Batch ID</label>
              <input {...register('batchID')} className={inputClass} placeholder="e.g. BATCH-2026-A" />
              {errors.batchID && <p className="mt-1 text-xs text-red-600">{errors.batchID.message}</p>}
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700">Name</label>
              <input {...register('name')} className={inputClass} placeholder="e.g. Aspirin 500mg" />
              {errors.name && <p className="mt-1 text-xs text-red-600">{errors.name.message}</p>}
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700">Expiry Date</label>
              <input type="date" {...register('expiryDate')} className={inputClass} />
              {errors.expiryDate && <p className="mt-1 text-xs text-red-600">{errors.expiryDate.message}</p>}
            </div>
            <div className="sm:col-span-2">
              <LocationInput
                lat={locLat}
                lng={locLng}
                label={locLabel}
                onLatChange={setLocLat}
                onLngChange={setLocLng}
                onLabelChange={setLocLabel}
              />
            </div>
          </div>
        </div>

        {/* Constraints */}
        <div className="rounded-xl border border-slate-200 bg-white p-6">
          <h2 className="mb-4 text-lg font-semibold text-slate-900">Environment Constraints</h2>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-sm font-medium text-slate-700">Min Temp (°C)</label>
              <input type="number" step="any" {...register('constraints.minTemp')} className={inputClass} placeholder="e.g. 2" />
              {errors.constraints?.minTemp && <p className="mt-1 text-xs text-red-600">{errors.constraints.minTemp.message}</p>}
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700">Max Temp (°C)</label>
              <input type="number" step="any" {...register('constraints.maxTemp')} className={inputClass} placeholder="e.g. 25" />
              {errors.constraints?.maxTemp && <p className="mt-1 text-xs text-red-600">{errors.constraints.maxTemp.message}</p>}
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700">Min Humidity (%)</label>
              <input type="number" step="any" {...register('constraints.minHumidity')} className={inputClass} placeholder="e.g. 30" />
              {errors.constraints?.minHumidity && <p className="mt-1 text-xs text-red-600">{errors.constraints.minHumidity.message}</p>}
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700">Max Humidity (%)</label>
              <input type="number" step="any" {...register('constraints.maxHumidity')} className={inputClass} placeholder="e.g. 75" />
              {errors.constraints?.maxHumidity && <p className="mt-1 text-xs text-red-600">{errors.constraints.maxHumidity.message}</p>}
            </div>
          </div>
        </div>

        {/* Digital Passport */}
        <div className="rounded-xl border border-slate-200 bg-white p-6">
          <button
            type="button"
            onClick={() => setShowPassport(!showPassport)}
            className="flex w-full items-center justify-between text-lg font-semibold text-slate-900"
          >
            Digital Passport (Optional)
            <span className="text-sm font-normal text-indigo-600">
              {showPassport ? 'Hide' : 'Show'}
            </span>
          </button>
          {showPassport && (
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-sm font-medium text-slate-700">Image Hash</label>
                <input {...register('passport.imageHash')} className={inputClass} placeholder="SHA-256" />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700">Quality Cert Hash</label>
                <input {...register('passport.qualityCertHash')} className={inputClass} placeholder="SHA-256" />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700">Raw Telemetry Hash</label>
                <input {...register('passport.rawTelemetryHash')} className={inputClass} placeholder="SHA-256" />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700">GMP Certificate Hash</label>
                <input {...register('passport.gmpCertificateHash')} className={inputClass} placeholder="SHA-256" />
              </div>
            </div>
          )}
        </div>

        <button
          type="submit"
          disabled={loading}
          className="w-full rounded-lg bg-indigo-600 px-4 py-3 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {loading ? 'Creating…' : 'Create Medicine Pack'}
        </button>
      </form>
    </div>
  );
}
