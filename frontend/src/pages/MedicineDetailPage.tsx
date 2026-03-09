import { useParams, Link } from 'react-router-dom';
import { useProvenance } from '../hooks/useProvenance';
import StateBadge from '../components/ui/StateBadge';
import LoadingSpinner from '../components/ui/LoadingSpinner';
import ErrorAlert from '../components/ui/ErrorAlert';
import CopyButton from '../components/ui/CopyButton';
import TelemetryChart from '../components/telemetry/TelemetryChart';
import ViolationTable from '../components/telemetry/ViolationTable';
import CustodyTimeline from '../components/custody/CustodyTimeline';
import ChainIntegrityBadge from '../components/provenance/ChainIntegrityBadge';
import StateFlowDiagram from '../components/provenance/StateFlowDiagram';
import RouteMap from '../components/map/RouteMap';
import { formatDate, formatDateShort, formatTemp, formatHumidity } from '../utils/formatters';
import type { AuditEntry, GeoLocation } from '../types';
import {
  DevicePhoneMobileIcon,
  ShieldCheckIcon,
} from '@heroicons/react/24/outline';

export default function MedicineDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { data, isLoading, error } = useProvenance(id);

  if (isLoading) return <LoadingSpinner className="py-20" />;
  if (error || !data) return <ErrorAlert message="Could not load medicine details." />;

  const { medicine, auditTrail, chainIntegrity } = data;

  // Extract telemetry data from audit trail
  const telemetryEntries = auditTrail.filter(
    (e: AuditEntry) => e.action === 'UpdateTelemetry'
  );
  const telemetryData = telemetryEntries.map((e: AuditEntry) => ({
    timestamp: e.timestamp,
    temperature: (e.payload?.temperature as number) ?? undefined,
    humidity: (e.payload?.humidity as number) ?? undefined,
  }));

  // Extract ALL route points from audit trail (chronological order)
  const routePoints = auditTrail
    .filter((e: AuditEntry) => {
      const loc = e.payload?.location as GeoLocation | undefined;
      return loc && typeof loc === 'object' && typeof loc.lat === 'number' && typeof loc.lng === 'number';
    })
    .map((e: AuditEntry) => {
      const loc = e.payload!.location as GeoLocation;
      return {
        location: loc,
        label: loc.label || e.action,
        timestamp: e.timestamp,
        action: e.action,
      };
    });

  return (
    <div>
      {/* Header */}
      <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-3">
            <h1 className="text-2xl font-bold text-slate-900">{medicine.name}</h1>
            <StateBadge state={medicine.currentState} />
          </div>
          <p className="mt-1 font-mono text-sm text-slate-500">{medicine.productID}</p>
        </div>
        <div className="flex gap-2">
          <Link
            to={`/provenance/${encodeURIComponent(medicine.productID)}`}
            className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            View Provenance
          </Link>
        </div>
      </div>

      {/* Info Grid */}
      <div className="grid gap-6 md:grid-cols-2">
        {/* Basic Info */}
        <div className="rounded-xl border border-slate-200 bg-white p-6">
          <h2 className="mb-4 text-lg font-semibold text-slate-900">Information</h2>
          <dl className="space-y-3">
            <div className="flex justify-between">
              <dt className="text-sm text-slate-500">Batch ID</dt>
              <dd className="text-sm font-medium text-slate-700">{medicine.batchID}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-sm text-slate-500">Owner</dt>
              <dd className="text-sm font-medium text-slate-700">{medicine.currentOwnerOrg}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-sm text-slate-500">Location</dt>
              <dd className="text-sm font-medium text-slate-700">
                {medicine.location
                  ? `${medicine.location.label ? medicine.location.label + ' — ' : ''}${medicine.location.lat.toFixed(4)}, ${medicine.location.lng.toFixed(4)}`
                  : '—'}
              </dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-sm text-slate-500">Created</dt>
              <dd className="text-sm font-medium text-slate-700">{formatDate(medicine.creationTimestamp)}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-sm text-slate-500">Expiry</dt>
              <dd className="text-sm font-medium text-slate-700">{formatDateShort(medicine.expiryDate)}</dd>
            </div>
          </dl>
        </div>

        {/* Constraints */}
        <div className="rounded-xl border border-slate-200 bg-white p-6">
          <h2 className="mb-4 text-lg font-semibold text-slate-900">Environment Constraints</h2>
          <dl className="space-y-3">
            <div className="flex justify-between">
              <dt className="text-sm text-slate-500">Temperature Range</dt>
              <dd className="text-sm font-medium text-slate-700">
                {formatTemp(medicine.constraints.minTemp)} – {formatTemp(medicine.constraints.maxTemp)}
              </dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-sm text-slate-500">Humidity Range</dt>
              <dd className="text-sm font-medium text-slate-700">
                {formatHumidity(medicine.constraints.minHumidity)} – {formatHumidity(medicine.constraints.maxHumidity)}
              </dd>
            </div>
          </dl>

          {/* Chain Integrity */}
          <div className="mt-6 border-t border-slate-100 pt-4">
            <ChainIntegrityBadge integrity={chainIntegrity} />
          </div>
        </div>
      </div>

      {/* State Flow */}
      <div className="mt-6 rounded-xl border border-slate-200 bg-white p-6">
        <h2 className="mb-4 text-lg font-semibold text-slate-900">Lifecycle State</h2>
        <StateFlowDiagram currentState={medicine.currentState} />
      </div>

      {/* Route Map */}
      {routePoints.length > 0 && (
        <div className="mt-6 rounded-xl border border-slate-200 bg-white p-6">
          <h2 className="mb-4 text-lg font-semibold text-slate-900">Route Map</h2>
          <RouteMap points={routePoints} height="420px" />
        </div>
      )}

      {/* Telemetry Chart */}
      {telemetryData.length > 0 && (
        <div className="mt-6 rounded-xl border border-slate-200 bg-white p-6">
          <h2 className="mb-4 text-lg font-semibold text-slate-900">Telemetry Readings</h2>
          <TelemetryChart data={telemetryData} constraints={medicine.constraints} />
        </div>
      )}

      {/* Violations */}
      {medicine.violations.length > 0 && (
        <div className="mt-6 rounded-xl border border-slate-200 bg-white p-6">
          <h2 className="mb-4 text-lg font-semibold text-slate-900">Violations</h2>
          <ViolationTable violations={medicine.violations} />
        </div>
      )}

      {/* Custody Chain */}
      {medicine.custodyChain.length > 0 && (
        <div className="mt-6 rounded-xl border border-slate-200 bg-white p-6">
          <h2 className="mb-4 text-lg font-semibold text-slate-900">Custody Chain</h2>
          <CustodyTimeline chain={medicine.custodyChain} />
        </div>
      )}

      {/* Digital Passport */}
      {medicine.passport && Object.values(medicine.passport).some(Boolean) && (
        <div className="mt-6 rounded-xl border border-slate-200 bg-white p-6">
          <h2 className="mb-4 text-lg font-semibold text-slate-900">Digital Passport</h2>
          <dl className="space-y-2">
            {Object.entries(medicine.passport).map(
              ([key, value]) =>
                value && (
                  <div key={key} className="flex items-center justify-between gap-2">
                    <dt className="text-sm text-slate-500">{key}</dt>
                    <dd className="flex items-center gap-1">
                      <span className="font-mono text-xs text-slate-600">{value}</span>
                      <CopyButton text={value} />
                    </dd>
                  </div>
                ),
            )}
          </dl>
        </div>
      )}

      {/* Reporting Gateways — auto-populated from telemetry */}
      {(() => {
        // Build device summary from audit trail + attachedDeviceIDs
        const deviceMap = new Map<string, { count: number; lastSeen: string; signed: boolean }>();

        // Track devices from telemetry audit entries
        for (const e of auditTrail) {
          if (e.action !== 'UpdateTelemetry' && !e.action.startsWith('UpdateTelemetry:')) continue;
          const did = e.payload?.deviceID as string | undefined;
          if (!did) continue;
          const prev = deviceMap.get(did);
          deviceMap.set(did, {
            count: (prev?.count ?? 0) + 1,
            lastSeen: e.timestamp,
            signed: (e.payload?.signatureVerified === true) || (prev?.signed ?? false),
          });
        }

        // Also include any attachedDeviceIDs from the model that may not have audit entries yet
        for (const did of medicine.attachedDeviceIDs) {
          if (!deviceMap.has(did)) {
            deviceMap.set(did, { count: 0, lastSeen: '', signed: false });
          }
        }

        if (deviceMap.size === 0) return null;

        return (
          <div className="mt-6 rounded-xl border border-slate-200 bg-white p-6">
            <h2 className="mb-4 flex items-center gap-2 text-lg font-semibold text-slate-900">
              <DevicePhoneMobileIcon className="h-5 w-5 text-slate-400" />
              Reporting Gateways
            </h2>
            <div className="overflow-hidden rounded-lg border border-slate-100">
              <table className="min-w-full divide-y divide-slate-100">
                <thead className="bg-slate-50">
                  <tr>
                    <th className="px-4 py-2.5 text-left text-xs font-medium uppercase text-slate-500">Gateway ID</th>
                    <th className="px-4 py-2.5 text-left text-xs font-medium uppercase text-slate-500">Updates</th>
                    <th className="px-4 py-2.5 text-left text-xs font-medium uppercase text-slate-500">Last Report</th>
                    <th className="px-4 py-2.5 text-left text-xs font-medium uppercase text-slate-500">Signing</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-50">
                  {Array.from(deviceMap.entries()).map(([did, info]) => (
                    <tr key={did} className="hover:bg-slate-50">
                      <td className="whitespace-nowrap px-4 py-2.5 font-mono text-sm text-slate-700">{did}</td>
                      <td className="whitespace-nowrap px-4 py-2.5 text-sm text-slate-600">{info.count}</td>
                      <td className="whitespace-nowrap px-4 py-2.5 text-sm text-slate-500">
                        {info.lastSeen ? formatDate(info.lastSeen) : '—'}
                      </td>
                      <td className="whitespace-nowrap px-4 py-2.5">
                        {info.signed ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-xs font-medium text-emerald-700">
                            <ShieldCheckIcon className="h-3 w-3" />
                            Signed
                          </span>
                        ) : (
                          <span className="text-xs text-slate-400">Unsigned</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        );
      })()}
    </div>
  );
}
