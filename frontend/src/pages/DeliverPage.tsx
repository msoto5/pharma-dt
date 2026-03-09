import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import toast from 'react-hot-toast';
import { deliverToPatient } from '../api/custodyService';
import { extractErrorMessage } from '../utils/formatters';
import ConfirmDialog from '../components/ui/ConfirmDialog';

const schema = z.object({
  productID: z.string().min(1, 'Product ID is required'),
});

type FormData = z.infer<typeof schema>;

export default function DeliverPage() {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [pendingData, setPendingData] = useState<FormData | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<FormData>({ resolver: zodResolver(schema) });

  const onSubmit = (data: FormData) => {
    setPendingData(data);
    setConfirmOpen(true);
  };

  const handleConfirm = async () => {
    if (!pendingData) return;
    setConfirmOpen(false);
    setLoading(true);
    try {
      const res = await deliverToPatient(pendingData);
      toast.success(res.message);
      navigate(`/medicines/${encodeURIComponent(pendingData.productID)}`);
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
      <h1 className="mb-6 text-2xl font-bold text-slate-900">Deliver to Patient</h1>
      <div className="rounded-xl border border-slate-200 bg-white p-6">
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-slate-700">Product ID</label>
            <input {...register('productID')} className={inputClass} placeholder="e.g. GTIN-001" />
            {errors.productID && <p className="mt-1 text-xs text-red-600">{errors.productID.message}</p>}
          </div>
          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {loading ? 'Delivering…' : 'Deliver to Patient'}
          </button>
        </form>
      </div>

      <ConfirmDialog
        open={confirmOpen}
        title="Confirm Delivery"
        message="This action is irreversible. The medicine will be marked as delivered to the patient (terminal state). Are you sure?"
        confirmLabel="Deliver"
        onConfirm={handleConfirm}
        onCancel={() => setConfirmOpen(false)}
      />
    </div>
  );
}
