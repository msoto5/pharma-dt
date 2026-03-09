import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { registerGateway } from '../api/gatewayService';
import { DeviceType, KeyAlgorithm } from '../types';
import { extractErrorMessage } from '../utils/formatters';

const schema = z.object({
  deviceID: z.string().min(1, 'Gateway ID is required'),
  deviceType: z.nativeEnum(DeviceType, { error: 'Select a device type' }),
  publicKey: z.string().min(1, 'Public key is required'),
  keyAlgorithm: z.nativeEnum(KeyAlgorithm),
  calibrationDate: z.string().min(1, 'Calibration date is required'),
  model: z.string().optional(),
  firmware: z.string().optional(),
  location: z.string().optional(),
});

type FormData = z.infer<typeof schema>;

export default function GatewayRegisterPage() {
  const navigate = useNavigate();
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<FormData>({
    resolver: zodResolver(schema),
    defaultValues: {
      keyAlgorithm: KeyAlgorithm.Ed25519,
    },
  });

  const onSubmit = async (data: FormData) => {
    try {
      const metadata =
        data.model || data.firmware || data.location
          ? { model: data.model, firmware: data.firmware, location: data.location }
          : undefined;

      await registerGateway({
        deviceID: data.deviceID,
        deviceType: data.deviceType,
        publicKey: data.publicKey,
        keyAlgorithm: data.keyAlgorithm,
        calibrationDate: new Date(data.calibrationDate).toISOString(),
        metadata,
      });

      toast.success(`Gateway ${data.deviceID} registered!`);
      navigate('/gateways');
    } catch (e) {
      toast.error(extractErrorMessage(e));
    }
  };

  const labelCls = 'block text-sm font-medium text-slate-700';
  const inputCls =
    'mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm shadow-sm focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500';
  const errCls = 'mt-1 text-xs text-red-600';

  return (
    <div className="mx-auto max-w-lg">
      <h1 className="text-2xl font-bold text-slate-900">Register Gateway</h1>
      <p className="mt-1 text-sm text-slate-500">
        Add a new IoT gateway to the platform.
      </p>

      <form onSubmit={handleSubmit(onSubmit)} className="mt-6 space-y-5">
        <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm space-y-4">
          {/* Gateway ID */}
          <div>
            <label className={labelCls}>Gateway ID</label>
            <input {...register('deviceID')} className={inputCls} placeholder="e.g. GW-TEMP-001" />
            {errors.deviceID && <p className={errCls}>{errors.deviceID.message}</p>}
          </div>

          {/* Sensor Type */}
          <div>
            <label className={labelCls}>Sensor Type</label>
            <select {...register('deviceType')} className={inputCls}>
              <option value="">Select type...</option>
              {Object.values(DeviceType).map((t) => (
                <option key={t} value={t}>{t}</option>
              ))}
            </select>
            {errors.deviceType && <p className={errCls}>{errors.deviceType.message}</p>}
          </div>

          {/* Public Key */}
          <div>
            <label className={labelCls}>Public Key (Base64)</label>
            <textarea
              {...register('publicKey')}
              className={`${inputCls} font-mono text-xs`}
              rows={3}
              placeholder="MCowBQYDK2VwAyEA..."
            />
            {errors.publicKey && <p className={errCls}>{errors.publicKey.message}</p>}
            <p className="mt-1 text-xs text-slate-400">
              Base64-encoded SPKI DER public key. Generate with: <code>node crypto-cli.js generate-keys</code>
            </p>
          </div>

          {/* Key Algorithm */}
          <div>
            <label className={labelCls}>Signing Algorithm</label>
            <select {...register('keyAlgorithm')} className={inputCls}>
              {Object.values(KeyAlgorithm).map((a) => (
                <option key={a} value={a}>{a}</option>
              ))}
            </select>
          </div>

          {/* Calibration Date */}
          <div>
            <label className={labelCls}>Calibration Date</label>
            <input type="date" {...register('calibrationDate')} className={inputCls} />
            {errors.calibrationDate && <p className={errCls}>{errors.calibrationDate.message}</p>}
          </div>
        </div>

        {/* Metadata */}
        <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm space-y-4">
          <h2 className="text-sm font-medium text-slate-900">Metadata (optional)</h2>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label className={labelCls}>Model</label>
              <input {...register('model')} className={inputCls} placeholder="TempSensor-v3" />
            </div>
            <div>
              <label className={labelCls}>Firmware</label>
              <input {...register('firmware')} className={inputCls} placeholder="2.1.0" />
            </div>
            <div>
              <label className={labelCls}>Location</label>
              <input {...register('location')} className={inputCls} placeholder="Warehouse A" />
            </div>
          </div>
        </div>

        {/* Actions */}
        <div className="flex justify-end gap-3">
          <button
            type="button"
            onClick={() => navigate('/gateways')}
            className="rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={isSubmitting}
            className="rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-50"
          >
            {isSubmitting ? 'Registering...' : 'Register Gateway'}
          </button>
        </div>
      </form>
    </div>
  );
}
