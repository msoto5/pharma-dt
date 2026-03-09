import { useParams, Link } from 'react-router-dom';
import { useProvenance } from '../hooks/useProvenance';
import LoadingSpinner from '../components/ui/LoadingSpinner';
import ErrorAlert from '../components/ui/ErrorAlert';
import StateBadge from '../components/ui/StateBadge';
import ChainIntegrityBadge from '../components/provenance/ChainIntegrityBadge';
import AuditTimeline from '../components/provenance/AuditTimeline';
import RouteMap from '../components/map/RouteMap';
import { ArrowDownTrayIcon } from '@heroicons/react/24/outline';
import type { AuditEntry, GeoLocation } from '../types';

export default function ProvenancePage() {
  const { id } = useParams<{ id: string }>();
  const { data, isLoading, error } = useProvenance(id);

  if (isLoading) return <LoadingSpinner className="py-20" />;
  if (error || !data) return <ErrorAlert message="Could not load provenance data." />;

  const { medicine, auditTrail, chainIntegrity } = data;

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

  const handleExport = () => {
    const json = JSON.stringify(data, null, 2);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `provenance-${medicine.productID}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div>
      {/* Header */}
      <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-3">
            <h1 className="text-2xl font-bold text-slate-900">Provenance</h1>
            <StateBadge state={medicine.currentState} />
          </div>
          <p className="mt-1 font-mono text-sm text-slate-500">{medicine.productID}</p>
        </div>
        <div className="flex gap-2">
          <Link
            to={`/medicines/${encodeURIComponent(medicine.productID)}`}
            className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            View Details
          </Link>
          <button
            onClick={handleExport}
            className="flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700"
          >
            <ArrowDownTrayIcon className="h-4 w-4" />
            Export JSON
          </button>
        </div>
      </div>

      {/* Chain Integrity */}
      <div className="mb-6 rounded-xl border border-slate-200 bg-white p-4">
        <ChainIntegrityBadge integrity={chainIntegrity} />
        <p className="mt-2 text-xs text-slate-500">
          {auditTrail.length} audit entries in the chain
        </p>
      </div>

      {/* Route Map */}
      {routePoints.length > 0 && (
        <div className="mb-6 rounded-xl border border-slate-200 bg-white p-6">
          <h2 className="mb-4 text-lg font-semibold text-slate-900">Supply Chain Route</h2>
          <RouteMap points={routePoints} height="380px" />
        </div>
      )}

      {/* Audit Timeline */}
      <AuditTimeline entries={auditTrail} />
    </div>
  );
}
