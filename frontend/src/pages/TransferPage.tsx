import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import toast from 'react-hot-toast';
import { transfer } from '../api/custodyService';
import { extractErrorMessage } from '../utils/formatters';
import LocationInput from '../components/ui/LocationInput';

const schema = z.object({
  productID: z.string().min(1, 'Product ID is required'),
  newOwnerOrg: z.string().min(1, 'New owner organization is required'),
});

type FormData = z.infer<typeof schema>;

export default function TransferPage() {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(false);
  const [locLat, setLocLat] = useState('');
  const [locLng, setLocLng] = useState('');
  const [locLabel, setLocLabel] = useState('');

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<FormData>({ resolver: zodResolver(schema) });

  const onSubmit = async (data: FormData) => {
    setLoading(true);
    try {
      const location = locLat && locLng
        ? { lat: parseFloat(locLat), lng: parseFloat(locLng), ...(locLabel ? { label: locLabel } : {}) }
        : undefined;
      const res = await transfer({ ...data, location });
      toast.success(res.message);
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
    <div className="mx-auto max-w-lg">
      <h1 className="mb-6 text-2xl font-bold text-slate-900">Transfer Custody</h1>
      <div className="rounded-xl border border-slate-200 bg-white p-6">
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-slate-700">Product ID</label>
            <input {...register('productID')} className={inputClass} placeholder="e.g. GTIN-001" />
            {errors.productID && <p className="mt-1 text-xs text-red-600">{errors.productID.message}</p>}
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700">New Owner Organization</label>
            <input {...register('newOwnerOrg')} className={inputClass} placeholder="e.g. LogiCorp" />
            {errors.newOwnerOrg && <p className="mt-1 text-xs text-red-600">{errors.newOwnerOrg.message}</p>}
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
          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {loading ? 'Transferring…' : 'Transfer Custody'}
          </button>
        </form>
      </div>
    </div>
  );
}
