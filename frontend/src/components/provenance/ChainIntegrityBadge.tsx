import type { ChainIntegrity } from '../../types';
import { CheckCircleIcon, XCircleIcon } from '@heroicons/react/24/solid';

interface ChainIntegrityBadgeProps {
  integrity: ChainIntegrity;
}

export default function ChainIntegrityBadge({ integrity }: ChainIntegrityBadgeProps) {
  if (integrity.valid) {
    return (
      <div className="flex items-center gap-2">
        <CheckCircleIcon className="h-5 w-5 text-emerald-500" />
        <span className="text-sm font-medium text-emerald-700">Chain Integrity: Valid</span>
      </div>
    );
  }

  return (
    <div className="flex items-center gap-2">
      <XCircleIcon className="h-5 w-5 text-red-500" />
      <span className="text-sm font-medium text-red-700">
        Chain Integrity: Broken at entry #{integrity.brokenAt}
      </span>
    </div>
  );
}
