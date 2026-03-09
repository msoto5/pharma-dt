import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import toast from 'react-hot-toast';
import { invalidate, batchRecall } from '../api/recallService';
import { extractErrorMessage } from '../utils/formatters';
import type { BatchRecallResponse } from '../types';

const singleSchema = z.object({
  productID: z.string().min(1, 'Product ID is required'),
  reason: z.string().min(1, 'Reason is required'),
});

const batchSchema = z.object({
  batchID: z.string().min(1, 'Batch ID is required'),
  reason: z.string().min(1, 'Reason is required'),
});

type SingleForm = z.infer<typeof singleSchema>;
type BatchForm = z.infer<typeof batchSchema>;

export default function RecallPage() {
  const [tab, setTab] = useState<'single' | 'batch'>('single');
  const [loading, setLoading] = useState(false);
  const [batchResult, setBatchResult] = useState<BatchRecallResponse | null>(null);

  const single = useForm<SingleForm>({ resolver: zodResolver(singleSchema) });
  const batch = useForm<BatchForm>({ resolver: zodResolver(batchSchema) });

  const onSingle = async (data: SingleForm) => {
    setLoading(true);
    try {
      const res = await invalidate(data);
      toast.success(res.message);
    } catch (err) {
      toast.error(extractErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  const onBatch = async (data: BatchForm) => {
    setLoading(true);
    setBatchResult(null);
    try {
      const res = await batchRecall(data);
      setBatchResult(res);
      toast.success(res.message);
    } catch (err) {
      toast.error(extractErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  const inputClass =
    'mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm shadow-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500';

  const tabClass = (active: boolean) =>
    `flex-1 rounded-lg px-4 py-2 text-sm font-medium transition-colors ${
      active
        ? 'bg-indigo-600 text-white'
        : 'bg-white text-slate-600 hover:bg-slate-100 border border-slate-300'
    }`;

  return (
    <div className="mx-auto max-w-lg">
      <h1 className="mb-6 text-2xl font-bold text-slate-900">Recall / Invalidate</h1>

      {/* Tabs */}
      <div className="mb-6 flex gap-2">
        <button type="button" onClick={() => setTab('single')} className={tabClass(tab === 'single')}>
          Single Pack
        </button>
        <button type="button" onClick={() => setTab('batch')} className={tabClass(tab === 'batch')}>
          Batch Recall
        </button>
      </div>

      {/* Single */}
      {tab === 'single' && (
        <div className="rounded-xl border border-slate-200 bg-white p-6">
          <form onSubmit={single.handleSubmit(onSingle)} className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-slate-700">Product ID</label>
              <input {...single.register('productID')} className={inputClass} placeholder="e.g. GTIN-001" />
              {single.formState.errors.productID && (
                <p className="mt-1 text-xs text-red-600">{single.formState.errors.productID.message}</p>
              )}
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700">Reason</label>
              <textarea {...single.register('reason')} rows={3} className={inputClass} placeholder="Reason for invalidation…" />
              {single.formState.errors.reason && (
                <p className="mt-1 text-xs text-red-600">{single.formState.errors.reason.message}</p>
              )}
            </div>
            <button
              type="submit"
              disabled={loading}
              className="w-full rounded-lg bg-red-600 px-4 py-2.5 text-sm font-medium text-white hover:bg-red-700 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {loading ? 'Invalidating…' : 'Invalidate Pack'}
            </button>
          </form>
        </div>
      )}

      {/* Batch */}
      {tab === 'batch' && (
        <>
          <div className="rounded-xl border border-slate-200 bg-white p-6">
            <form onSubmit={batch.handleSubmit(onBatch)} className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-slate-700">Batch ID</label>
                <input {...batch.register('batchID')} className={inputClass} placeholder="e.g. BATCH-2026-A" />
                {batch.formState.errors.batchID && (
                  <p className="mt-1 text-xs text-red-600">{batch.formState.errors.batchID.message}</p>
                )}
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700">Reason</label>
                <textarea {...batch.register('reason')} rows={3} className={inputClass} placeholder="Reason for batch recall…" />
                {batch.formState.errors.reason && (
                  <p className="mt-1 text-xs text-red-600">{batch.formState.errors.reason.message}</p>
                )}
              </div>
              <button
                type="submit"
                disabled={loading}
                className="w-full rounded-lg bg-red-600 px-4 py-2.5 text-sm font-medium text-white hover:bg-red-700 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {loading ? 'Recalling…' : 'Issue Batch Recall'}
              </button>
            </form>
          </div>

          {/* Batch result table */}
          {batchResult && (
            <div className="mt-6 rounded-xl border border-slate-200 bg-white p-6">
              <h3 className="mb-3 text-sm font-semibold text-slate-900">
                Affected Packs ({batchResult.affectedPacks.length})
              </h3>
              <div className="overflow-x-auto">
                <table className="min-w-full text-sm">
                  <thead>
                    <tr className="border-b border-slate-200">
                      <th className="py-2 pr-4 text-left font-medium text-slate-500">Product ID</th>
                      <th className="py-2 text-left font-medium text-slate-500">Previous State</th>
                    </tr>
                  </thead>
                  <tbody>
                    {batchResult.affectedPacks.map((p) => (
                      <tr key={p.productID} className="border-b border-slate-100">
                        <td className="py-2 pr-4 font-mono text-slate-700">{p.productID}</td>
                        <td className="py-2 text-slate-600">{p.previousState}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
