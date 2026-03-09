import type { CustodyRecord } from '../../types';
import { formatDate } from '../../utils/formatters';

interface CustodyTimelineProps {
  chain: CustodyRecord[];
}

export default function CustodyTimeline({ chain }: CustodyTimelineProps) {
  return (
    <div className="relative">
      <div className="absolute left-4 top-0 bottom-0 w-0.5 bg-slate-200" />
      <div className="space-y-4">
        {chain.map((record, i) => (
          <div key={i} className="relative flex items-start gap-4 pl-10">
            <div className="absolute left-2.5 top-1.5 h-3 w-3 rounded-full border-2 border-indigo-500 bg-white" />
            <div>
              <p className="text-sm font-medium text-slate-900">{record.ownerOrg}</p>
              <p className="text-xs text-slate-500">
                {record.action} — {formatDate(record.timestamp)}
              </p>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
