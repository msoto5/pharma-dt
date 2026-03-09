import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { Link } from 'react-router-dom';
import {
  DevicePhoneMobileIcon,
  PlusIcon,
  PlayIcon,
  PauseIcon,
  XCircleIcon,
  ArrowPathIcon,
  InformationCircleIcon,
} from '@heroicons/react/24/outline';
import { listGateways, activateGateway, suspendGateway, revokeGateway, rotateGatewayKey } from '../api/gatewayService';
import { DeviceStatus, KeyAlgorithm } from '../types';
import type { IoTDevice } from '../types';
import LoadingSpinner from '../components/ui/LoadingSpinner';
import ErrorAlert from '../components/ui/ErrorAlert';
import ConfirmDialog from '../components/ui/ConfirmDialog';
import { extractErrorMessage } from '../utils/formatters';

function DeviceStatusBadge({ status }: { status: DeviceStatus }) {
  const colors: Record<DeviceStatus, string> = {
    [DeviceStatus.REGISTERED]: 'bg-blue-100 text-blue-700',
    [DeviceStatus.ACTIVE]: 'bg-emerald-100 text-emerald-700',
    [DeviceStatus.SUSPENDED]: 'bg-amber-100 text-amber-700',
    [DeviceStatus.REVOKED]: 'bg-red-100 text-red-700',
  };
  return (
    <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${colors[status]}`}>
      {status}
    </span>
  );
}

export default function GatewayListPage() {
  const queryClient = useQueryClient();
  const [confirmAction, setConfirmAction] = useState<{
    type: 'activate' | 'suspend' | 'revoke';
    device: IoTDevice;
  } | null>(null);
  const [reason, setReason] = useState('');
  const [rotateTarget, setRotateTarget] = useState<IoTDevice | null>(null);
  const [newPublicKey, setNewPublicKey] = useState('');
  const [newKeyAlgorithm, setNewKeyAlgorithm] = useState<KeyAlgorithm>(KeyAlgorithm.Ed25519);

  const { data: devices, isLoading, error } = useQuery({
    queryKey: ['gateways'],
    queryFn: listGateways,
  });

  const activateMutation = useMutation({
    mutationFn: (deviceID: string) => activateGateway(deviceID),
    onSuccess: (d) => {
      toast.success(`Gateway ${d.deviceID} activated`);
      queryClient.invalidateQueries({ queryKey: ['gateways'] });
    },
    onError: (e) => toast.error(extractErrorMessage(e)),
  });

  const suspendMutation = useMutation({
    mutationFn: ({ deviceID, reason }: { deviceID: string; reason: string }) =>
      suspendGateway(deviceID, reason),
    onSuccess: (d) => {
      toast.success(`Gateway ${d.deviceID} suspended`);
      queryClient.invalidateQueries({ queryKey: ['gateways'] });
    },
    onError: (e) => toast.error(extractErrorMessage(e)),
  });

  const revokeMutation = useMutation({
    mutationFn: ({ deviceID, reason }: { deviceID: string; reason: string }) =>
      revokeGateway(deviceID, reason),
    onSuccess: (d) => {
      toast.success(`Gateway ${d.deviceID} revoked`);
      queryClient.invalidateQueries({ queryKey: ['gateways'] });
    },
    onError: (e) => toast.error(extractErrorMessage(e)),
  });

  const rotateMutation = useMutation({
    mutationFn: ({ deviceID, newPublicKey, keyAlgorithm }: { deviceID: string; newPublicKey: string; keyAlgorithm: KeyAlgorithm }) =>
      rotateGatewayKey(deviceID, newPublicKey, keyAlgorithm),
    onSuccess: (d) => {
      toast.success(`Key rotated for ${d.deviceID}`);
      queryClient.invalidateQueries({ queryKey: ['gateways'] });
    },
    onError: (e) => toast.error(extractErrorMessage(e)),
  });

  const handleConfirm = () => {
    if (!confirmAction) return;
    const { type, device } = confirmAction;
    if (type === 'activate') {
      activateMutation.mutate(device.deviceID);
    } else if (type === 'suspend') {
      suspendMutation.mutate({ deviceID: device.deviceID, reason });
    } else if (type === 'revoke') {
      revokeMutation.mutate({ deviceID: device.deviceID, reason });
    }
    setConfirmAction(null);
    setReason('');
  };

  if (isLoading) return <LoadingSpinner />;
  if (error) return <ErrorAlert message={extractErrorMessage(error)} />;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Gateways</h1>
          <p className="mt-1 text-sm text-slate-500">
            Manage IoT gateways and their lifecycle
          </p>
        </div>
        <Link
          to="/gateways/new"
          className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-medium text-white hover:bg-indigo-700"
        >
          <PlusIcon className="h-4 w-4" />
          Register Gateway
        </Link>
      </div>

      {/* Device count summary */}
      {devices && devices.length > 0 && (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {Object.values(DeviceStatus).map((s) => (
            <div key={s} className="rounded-lg border border-slate-200 bg-white p-3 text-center">
              <div className="text-2xl font-bold text-slate-900">
                {devices.filter((d) => d.status === s).length}
              </div>
              <DeviceStatusBadge status={s} />
            </div>
          ))}
        </div>
      )}

      {/* Device list */}
      {!devices || devices.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-12 text-center">
          <DevicePhoneMobileIcon className="mx-auto h-12 w-12 text-slate-300" />
          <h3 className="mt-3 text-sm font-medium text-slate-900">No gateways</h3>
          <p className="mt-1 text-sm text-slate-500">Register your first gateway to get started.</p>
        </div>
      ) : (
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
          <table className="min-w-full divide-y divide-slate-200">
            <thead className="bg-slate-50">
              <tr>
                <th className="px-4 py-3 text-left text-xs font-medium uppercase text-slate-500">Gateway ID</th>
                <th className="px-4 py-3 text-left text-xs font-medium uppercase text-slate-500">Type</th>
                <th className="px-4 py-3 text-left text-xs font-medium uppercase text-slate-500">Status</th>
                <th className="px-4 py-3 text-left text-xs font-medium uppercase text-slate-500">Owner</th>
                <th className="px-4 py-3 text-left text-xs font-medium uppercase text-slate-500">Algorithm</th>
                <th className="px-4 py-3 text-left text-xs font-medium uppercase text-slate-500">Last Seen</th>
                <th className="px-4 py-3 text-right text-xs font-medium uppercase text-slate-500">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {devices.map((d) => (
                <tr key={d._id} className="hover:bg-slate-50">
                  <td className="whitespace-nowrap px-4 py-3 text-sm font-medium text-slate-900">
                    {d.deviceID}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 text-sm text-slate-600">{d.deviceType}</td>
                  <td className="whitespace-nowrap px-4 py-3">
                    <div className="flex items-center gap-1.5">
                      <DeviceStatusBadge status={d.status} />
                      {d.status === DeviceStatus.SUSPENDED && d.suspendedReason && (
                        <span title={d.suspendedReason} className="cursor-help">
                          <InformationCircleIcon className="h-3.5 w-3.5 text-amber-500" />
                        </span>
                      )}
                      {d.status === DeviceStatus.REVOKED && d.revokedReason && (
                        <span title={d.revokedReason} className="cursor-help">
                          <InformationCircleIcon className="h-3.5 w-3.5 text-red-500" />
                        </span>
                      )}
                    </div>
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 text-sm text-slate-600">{d.ownerOrg}</td>
                  <td className="whitespace-nowrap px-4 py-3 text-sm text-slate-600">{d.keyAlgorithm}</td>
                  <td className="whitespace-nowrap px-4 py-3 text-sm text-slate-500">
                    {d.lastSeenAt
                      ? new Date(d.lastSeenAt).toLocaleString()
                      : '—'}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 text-right">
                    <div className="flex items-center justify-end gap-1">
                      {(d.status === DeviceStatus.REGISTERED || d.status === DeviceStatus.SUSPENDED) && (
                        <button
                          onClick={() => setConfirmAction({ type: 'activate', device: d })}
                          className="rounded p-1 text-emerald-600 hover:bg-emerald-50"
                          title="Activate"
                        >
                          <PlayIcon className="h-4 w-4" />
                        </button>
                      )}
                      {d.status === DeviceStatus.ACTIVE && (
                        <button
                          onClick={() => setConfirmAction({ type: 'suspend', device: d })}
                          className="rounded p-1 text-amber-600 hover:bg-amber-50"
                          title="Suspend"
                        >
                          <PauseIcon className="h-4 w-4" />
                        </button>
                      )}
                      {d.status !== DeviceStatus.REVOKED && (
                        <button
                          onClick={() => setRotateTarget(d)}
                          className="rounded p-1 text-indigo-600 hover:bg-indigo-50"
                          title="Rotate Key"
                        >
                          <ArrowPathIcon className="h-4 w-4" />
                        </button>
                      )}
                      {d.status !== DeviceStatus.REVOKED && (
                        <button
                          onClick={() => setConfirmAction({ type: 'revoke', device: d })}
                          className="rounded p-1 text-red-600 hover:bg-red-50"
                          title="Revoke"
                        >
                          <XCircleIcon className="h-4 w-4" />
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Confirm Dialog */}
      <ConfirmDialog
        open={confirmAction !== null}
        title={
          confirmAction
            ? `${confirmAction.type.charAt(0).toUpperCase() + confirmAction.type.slice(1)} Gateway`
            : ''
        }
        message={
          !confirmAction
            ? ''
            : confirmAction.type === 'activate'
              ? `Are you sure you want to activate gateway ${confirmAction.device.deviceID}?`
              : confirmAction.type === 'suspend'
                ? `Provide a reason to suspend gateway ${confirmAction.device.deviceID}:`
                : `⚠️ Revoking gateway ${confirmAction.device.deviceID} is permanent. Provide a reason:`
        }
        onConfirm={handleConfirm}
        onCancel={() => {
          setConfirmAction(null);
          setReason('');
        }}
        confirmLabel={confirmAction?.type === 'revoke' ? 'Revoke Forever' : 'Confirm'}
        destructive={confirmAction?.type === 'revoke'}
      >
        {confirmAction && (confirmAction.type === 'suspend' || confirmAction.type === 'revoke') && (
          <input
            type="text"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="Enter reason..."
            className="mt-2 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm shadow-sm focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500"
            autoFocus
          />
        )}
      </ConfirmDialog>

      {/* Key Rotation Dialog */}
      <ConfirmDialog
        open={rotateTarget !== null}
        title="Rotate Gateway Key"
        message={rotateTarget ? `Provide a new public key for ${rotateTarget.deviceID}:` : ''}
        onConfirm={() => {
          if (rotateTarget && newPublicKey.trim()) {
            rotateMutation.mutate({
              deviceID: rotateTarget.deviceID,
              newPublicKey: newPublicKey.trim(),
              keyAlgorithm: newKeyAlgorithm,
            });
          }
          setRotateTarget(null);
          setNewPublicKey('');
          setNewKeyAlgorithm(KeyAlgorithm.Ed25519);
        }}
        onCancel={() => {
          setRotateTarget(null);
          setNewPublicKey('');
          setNewKeyAlgorithm(KeyAlgorithm.Ed25519);
        }}
        confirmLabel="Rotate Key"
      >
        <div className="mt-2 space-y-3">
          <div>
            <label className="block text-xs font-medium text-slate-600">New Public Key</label>
            <textarea
              value={newPublicKey}
              onChange={(e) => setNewPublicKey(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs shadow-sm focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500"
              rows={3}
              placeholder="Paste PEM or base64 public key..."
              autoFocus
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600">Key Algorithm</label>
            <select
              value={newKeyAlgorithm}
              onChange={(e) => setNewKeyAlgorithm(e.target.value as KeyAlgorithm)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm shadow-sm focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500"
            >
              <option value={KeyAlgorithm.Ed25519}>Ed25519</option>
              <option value={KeyAlgorithm.ECDSA_P256}>ECDSA-P256</option>
            </select>
          </div>
        </div>
      </ConfirmDialog>
    </div>
  );
}
