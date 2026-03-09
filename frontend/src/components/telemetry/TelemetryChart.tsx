import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ReferenceLine,
  ResponsiveContainer,
} from 'recharts';
import type { EnvironmentConstraints } from '../../types';
import { ShieldCheckIcon } from '@heroicons/react/24/outline';

interface TelemetryPoint {
  timestamp: string;
  temperature?: number;
  humidity?: number;
  signatureVerified?: boolean;
}

interface TelemetryChartProps {
  data: TelemetryPoint[];
  constraints: EnvironmentConstraints;
}

/* Custom dot renderer: filled green circle for signed, hollow grey for unsigned */
function SignedDot(props: Record<string, unknown>) {
  const { cx, cy, payload } = props as { cx: number; cy: number; payload: TelemetryPoint };
  if (cx == null || cy == null) return null;
  if (payload?.signatureVerified === true) {
    return <circle cx={cx} cy={cy} r={4} fill="#10b981" stroke="#059669" strokeWidth={1.5} />;
  }
  return <circle cx={cx} cy={cy} r={3} fill="none" stroke="#94a3b8" strokeWidth={1.5} />;
}

export default function TelemetryChart({ data, constraints }: TelemetryChartProps) {
  const formatted = data.map((d) => ({
    ...d,
    time: new Date(d.timestamp).toLocaleTimeString('en-GB', {
      hour: '2-digit',
      minute: '2-digit',
    }),
  }));

  const hasTemp = data.some((d) => d.temperature !== undefined);
  const hasHumidity = data.some((d) => d.humidity !== undefined);
  const hasSigned = data.some((d) => d.signatureVerified === true);

  return (
    <div>
      <div className="h-72">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={formatted} margin={{ top: 5, right: 20, left: 0, bottom: 5 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
            <XAxis dataKey="time" tick={{ fontSize: 12 }} stroke="#94a3b8" />
            <YAxis tick={{ fontSize: 12 }} stroke="#94a3b8" />
            <Tooltip
              contentStyle={{
                fontSize: '12px',
                borderRadius: '8px',
                border: '1px solid #e2e8f0',
              }}
            />
            <Legend wrapperStyle={{ fontSize: '12px' }} />

            {hasTemp && (
              <>
                <Line
                  type="monotone"
                  dataKey="temperature"
                  stroke="#ef4444"
                  strokeWidth={2}
                  dot={<SignedDot />}
                  name="Temperature (°C)"
                />
                <ReferenceLine
                  y={constraints.maxTemp}
                  stroke="#ef4444"
                  strokeDasharray="5 5"
                  label={{ value: `Max ${constraints.maxTemp}°C`, fill: '#ef4444', fontSize: 10 }}
                />
                <ReferenceLine
                  y={constraints.minTemp}
                  stroke="#3b82f6"
                  strokeDasharray="5 5"
                  label={{ value: `Min ${constraints.minTemp}°C`, fill: '#3b82f6', fontSize: 10 }}
                />
              </>
            )}

            {hasHumidity && (
              <Line
                type="monotone"
                dataKey="humidity"
                stroke="#3b82f6"
                strokeWidth={2}
                dot={<SignedDot />}
                name="Humidity (%)"
              />
            )}
          </LineChart>
        </ResponsiveContainer>
      </div>
      {hasSigned && (
        <div className="mt-2 flex items-center gap-1.5 text-xs text-slate-500">
          <ShieldCheckIcon className="h-3.5 w-3.5 text-emerald-500" />
          <span>Filled dots = cryptographically signed data points</span>
        </div>
      )}
    </div>
  );
}
