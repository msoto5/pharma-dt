import type { TelemetryViolation } from '../../types';
import { formatDate } from '../../utils/formatters';

interface ViolationTableProps {
  violations: TelemetryViolation[];
}

export default function ViolationTable({ violations }: ViolationTableProps) {
  return (
    <div className="overflow-x-auto">
      <table className="min-w-full text-sm">
        <thead>
          <tr className="border-b border-slate-200">
            <th className="py-2 pr-4 text-left font-medium text-slate-500">Type</th>
            <th className="py-2 pr-4 text-left font-medium text-slate-500">Value</th>
            <th className="py-2 pr-4 text-left font-medium text-slate-500">Device</th>
            <th className="py-2 text-left font-medium text-slate-500">Timestamp</th>
          </tr>
        </thead>
        <tbody>
          {violations.map((v, i) => (
            <tr key={i} className="border-b border-slate-100">
              <td className="py-2 pr-4">
                <span className="rounded-full bg-red-100 px-2 py-0.5 text-xs font-medium text-red-700">
                  {v.type}
                </span>
              </td>
              <td className="py-2 pr-4 font-mono text-slate-700">{v.value}</td>
              <td className="py-2 pr-4 font-mono text-xs text-slate-600">{v.recordedByDevice}</td>
              <td className="py-2 text-slate-600">{formatDate(v.timestamp)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
