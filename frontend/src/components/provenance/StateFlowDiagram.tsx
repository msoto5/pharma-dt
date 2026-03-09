import { State } from '../../types';

const STATES = [
  State.MANUFACTURED,
  State.DISTRIBUTION,
  State.WAREHOUSE,
  State.PHARMACY,
  State.PATIENT,
];

const STATE_COLORS: Record<string, { active: string; inactive: string; line: string }> = {
  [State.MANUFACTURED]: { active: 'bg-gray-600 text-white',    inactive: 'bg-gray-100 text-gray-400',    line: 'bg-gray-300' },
  [State.DISTRIBUTION]: { active: 'bg-blue-600 text-white',    inactive: 'bg-blue-50 text-blue-300',     line: 'bg-blue-300' },
  [State.WAREHOUSE]:    { active: 'bg-amber-500 text-white',   inactive: 'bg-amber-50 text-amber-300',   line: 'bg-amber-300' },
  [State.PHARMACY]:     { active: 'bg-emerald-600 text-white', inactive: 'bg-emerald-50 text-emerald-300', line: 'bg-emerald-300' },
  [State.PATIENT]:      { active: 'bg-indigo-600 text-white',  inactive: 'bg-indigo-50 text-indigo-300', line: 'bg-indigo-300' },
};

const LABELS: Record<string, string> = {
  [State.MANUFACTURED]: 'Mfg',
  [State.DISTRIBUTION]: 'Dist',
  [State.WAREHOUSE]:    'Whse',
  [State.PHARMACY]:     'Pharm',
  [State.PATIENT]:      'Patient',
};

interface StateFlowDiagramProps {
  currentState: State | string;
}

export default function StateFlowDiagram({ currentState }: StateFlowDiagramProps) {
  const isInvalidated = currentState === State.INVALIDATED;
  const activeIndex = STATES.indexOf(currentState as State);

  return (
    <div>
      <div className="flex items-center justify-between">
        {STATES.map((state, i) => {
          const isActive = i <= activeIndex && !isInvalidated;
          const isCurrent = state === currentState;
          const colors = STATE_COLORS[state];

          return (
            <div key={state} className="flex items-center flex-1">
              <div className="flex flex-col items-center">
                <div
                  className={`flex h-10 w-10 items-center justify-center rounded-full text-xs font-bold transition-colors ${
                    isCurrent
                      ? colors.active + ' ring-2 ring-offset-2 ring-indigo-400'
                      : isActive
                        ? colors.active
                        : colors.inactive
                  }`}
                >
                  {i + 1}
                </div>
                <span
                  className={`mt-1 text-xs font-medium ${
                    isActive || isCurrent ? 'text-slate-700' : 'text-slate-400'
                  }`}
                >
                  {LABELS[state]}
                </span>
              </div>
              {i < STATES.length - 1 && (
                <div
                  className={`mx-1 h-0.5 flex-1 ${
                    i < activeIndex && !isInvalidated ? 'bg-indigo-400' : 'bg-slate-200'
                  }`}
                />
              )}
            </div>
          );
        })}
      </div>

      {isInvalidated && (
        <div className="mt-3 flex items-center justify-center">
          <span className="rounded-full bg-red-100 px-3 py-1 text-xs font-medium text-red-700">
            INVALIDATED
          </span>
        </div>
      )}
    </div>
  );
}
