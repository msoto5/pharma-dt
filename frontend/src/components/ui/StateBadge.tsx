import { State } from '../../types';

const STATE_CONFIG: Record<State, { bg: string; text: string; label: string }> = {
  [State.MANUFACTURED]: { bg: 'bg-gray-100',    text: 'text-gray-700',    label: 'Manufactured' },
  [State.DISTRIBUTION]: { bg: 'bg-blue-100',    text: 'text-blue-700',    label: 'Distribution' },
  [State.WAREHOUSE]:    { bg: 'bg-amber-100',   text: 'text-amber-700',   label: 'Warehouse' },
  [State.PHARMACY]:     { bg: 'bg-emerald-100', text: 'text-emerald-700', label: 'Pharmacy' },
  [State.PATIENT]:      { bg: 'bg-indigo-100',  text: 'text-indigo-700',  label: 'Patient' },
  [State.INVALIDATED]:  { bg: 'bg-red-100',     text: 'text-red-700',     label: 'Invalidated' },
};

export default function StateBadge({ state }: { state: State | string }) {
  const config = STATE_CONFIG[state as State] ?? {
    bg: 'bg-gray-100',
    text: 'text-gray-700',
    label: state,
  };

  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${config.bg} ${config.text}`}
    >
      {config.label}
    </span>
  );
}
