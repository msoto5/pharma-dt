import type { AuditEntry } from '../../types';
import { formatDate, truncateHash } from '../../utils/formatters';
import CopyButton from '../ui/CopyButton';
import { useState } from 'react';
import {
  ChevronDownIcon,
  ChevronRightIcon,
  ShieldCheckIcon,
  ShieldExclamationIcon,
} from '@heroicons/react/24/outline';

const ACTION_COLORS: Record<string, string> = {
  Init: 'bg-gray-100 text-gray-700',
  Transfer: 'bg-blue-100 text-blue-700',
  UpdateTelemetry: 'bg-amber-100 text-amber-700',
  Invalidate: 'bg-red-100 text-red-700',
  BatchRecall: 'bg-red-100 text-red-700',
  ReceiveAtPharmacy: 'bg-emerald-100 text-emerald-700',
  DeliverToPatient: 'bg-indigo-100 text-indigo-700',
};

interface AuditTimelineProps {
  entries: AuditEntry[];
}

export default function AuditTimeline({ entries }: AuditTimelineProps) {
  return (
    <div className="space-y-3">
      {entries.map((entry, i) => (
        <AuditEntryCard key={entry._id || i} entry={entry} index={i} />
      ))}
    </div>
  );
}

function AuditEntryCard({ entry, index }: { entry: AuditEntry; index: number }) {
  const [expanded, setExpanded] = useState(false);
  const colorClass = ACTION_COLORS[entry.action] || 'bg-slate-100 text-slate-700';

  return (
    <div className="rounded-lg border border-slate-200 bg-white">
      <button
        type="button"
        onClick={() => setExpanded(!expanded)}
        className="flex w-full items-center justify-between px-4 py-3 text-left"
      >
        <div className="flex items-center gap-3">
          <span className="flex h-7 w-7 items-center justify-center rounded-full bg-slate-100 text-xs font-bold text-slate-500">
            {index + 1}
          </span>
          <span className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${colorClass}`}>
            {entry.action}
          </span>
          {entry.action === 'UpdateTelemetry' && <TelemetrySignatureBadge payload={entry.payload} />}
          <span className="text-sm text-slate-600">{entry.organizationName}</span>
        </div>
        <div className="flex items-center gap-3">
          <span className="hidden text-xs text-slate-400 sm:block">{formatDate(entry.timestamp)}</span>
          {expanded ? (
            <ChevronDownIcon className="h-4 w-4 text-slate-400" />
          ) : (
            <ChevronRightIcon className="h-4 w-4 text-slate-400" />
          )}
        </div>
      </button>

      {expanded && (
        <div className="border-t border-slate-100 px-4 py-3 text-sm" data-testid="audit-expanded">
          <dl className="space-y-2">
            <div className="flex justify-between">
              <dt className="text-slate-500">State Transition</dt>
              <dd className="text-slate-700">
                {entry.previousState} → {entry.newState}
              </dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-slate-500">Performed By</dt>
              <dd className="font-mono text-xs text-slate-600">{entry.performedBy}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-slate-500">Timestamp</dt>
              <dd className="text-slate-700">{formatDate(entry.timestamp)}</dd>
            </div>
            <div className="flex items-center justify-between">
              <dt className="text-slate-500">Previous Hash</dt>
              <dd className="flex items-center gap-1">
                <span className="font-mono text-xs text-slate-600">
                  {truncateHash(entry.previousHash)}
                </span>
                <CopyButton text={entry.previousHash} />
              </dd>
            </div>
            <div className="flex items-center justify-between">
              <dt className="text-slate-500">Current Hash</dt>
              <dd className="flex items-center gap-1">
                <span className="font-mono text-xs text-slate-600">
                  {truncateHash(entry.currentHash)}
                </span>
                <CopyButton text={entry.currentHash} />
              </dd>
            </div>
            {entry.action === 'UpdateTelemetry' && entry.payload?.signatureVerified !== undefined && (
              <div className="flex justify-between">
                <dt className="text-slate-500">Signature</dt>
                <dd>
                  <TelemetrySignatureBadge payload={entry.payload} />
                </dd>
              </div>
            )}
            {entry.payload && Object.keys(entry.payload).length > 0 && (
              <div>
                <dt className="text-slate-500 mb-1">Payload</dt>
                <dd>
                  <pre className="rounded-lg bg-slate-50 p-2 font-mono text-xs text-slate-600 overflow-x-auto">
                    {JSON.stringify(entry.payload, null, 2)}
                  </pre>
                </dd>
              </div>
            )}
          </dl>
        </div>
      )}
    </div>
  );
}

function TelemetrySignatureBadge({ payload }: { payload?: Record<string, unknown> }) {
  const verified = payload?.signatureVerified;
  if (verified === true) {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-xs font-medium text-emerald-700">
        <ShieldCheckIcon className="h-3 w-3" />
        Signed
      </span>
    );
  }
  if (verified === false) {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-red-100 px-2 py-0.5 text-xs font-medium text-red-700">
        <ShieldExclamationIcon className="h-3 w-3" />
        Sig Failed
      </span>
    );
  }
  return null;
}
