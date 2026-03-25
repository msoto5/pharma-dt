import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import toast from 'react-hot-toast';
import { getCustodyByProduct } from '../api/custodyService';
import { extractErrorMessage } from '../utils/formatters';
import type { CustodyStatusResponse } from '../types';

const schema = z.object({
  productID: z.string().min(1, 'Product ID is required'),
});

type FormData = z.infer<typeof schema>;

export default function CustodyStatusPage() {
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<CustodyStatusResponse | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<FormData>({ resolver: zodResolver(schema) });

  const onSubmit = async (data: FormData) => {
    setLoading(true);
    try {
      const res = await getCustodyByProduct(data.productID.trim());
      setResult(res);
      toast.success('Custody status loaded');
    } catch (err) {
      setResult(null);
      toast.error(extractErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  const inputClass =
    'mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm shadow-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500';

  return (
    <div className="mx-auto max-w-2xl">
      <h1 className="mb-6 text-2xl font-bold text-slate-900">Custody Status</h1>
      <div className="rounded-xl border border-slate-200 bg-white p-6">
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-slate-700">Product ID</label>
            <input {...register('productID')} className={inputClass} placeholder="e.g. GTIN-0001-SN-001" />
            {errors.productID && <p className="mt-1 text-xs text-red-600">{errors.productID.message}</p>}
          </div>
          <button
            type="submit"
            disabled={loading}
            className="rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-medium text-white hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {loading ? 'Loading…' : 'Check Custody'}
          </button>
        </form>
      </div>

      {result && (
        <div className="mt-6 rounded-xl border border-slate-200 bg-white p-6">
          <h2 className="mb-4 text-lg font-semibold text-slate-900">Current Status</h2>
          <dl className="grid gap-4 sm:grid-cols-2">
            <div>
              <dt className="text-xs uppercase tracking-wide text-slate-500">Product ID</dt>
              <dd className="mt-1 text-sm font-medium text-slate-900">{result.productID}</dd>
            </div>
            <div>
              <dt className="text-xs uppercase tracking-wide text-slate-500">Current State</dt>
              <dd className="mt-1 text-sm font-medium text-slate-900">{result.currentState}</dd>
            </div>
            <div className="sm:col-span-2">
              <dt className="text-xs uppercase tracking-wide text-slate-500">Current Owner Org</dt>
              <dd className="mt-1 text-sm font-medium text-slate-900">{result.currentOwnerOrg}</dd>
            </div>
          </dl>
        </div>
      )}
    </div>
  );
}
