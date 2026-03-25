import { useNavigate } from 'react-router-dom';
import { useState } from 'react';
import { useAuth } from '../hooks/useAuth';
import { Role } from '../types';
import {
  PlusIcon,
  TruckIcon,
  ArrowPathIcon,
  MagnifyingGlassIcon,
  BeakerIcon,
  ExclamationTriangleIcon,
  DocumentTextIcon,
  ArrowRightIcon,
} from '@heroicons/react/24/outline';

interface QuickAction {
  label: string;
  path: string;
  icon: React.ElementType;
  color: string;
  roles: Role[];
}

const QUICK_ACTIONS: QuickAction[] = [
  {
    label: 'Custody Status',
    path: '/custody-status',
    icon: MagnifyingGlassIcon,
    color: 'bg-cyan-50 text-cyan-700 hover:bg-cyan-100',
    roles: [Role.MANUFACTURER, Role.LOGISTICS, Role.PHARMACY, Role.REGULATOR],
  },
  {
    label: 'Create Medicine',
    path: '/medicines/new',
    icon: PlusIcon,
    color: 'bg-indigo-50 text-indigo-700 hover:bg-indigo-100',
    roles: [Role.MANUFACTURER],
  },
  {
    label: 'Transfer Custody',
    path: '/transfer',
    icon: TruckIcon,
    color: 'bg-blue-50 text-blue-700 hover:bg-blue-100',
    roles: [Role.MANUFACTURER, Role.LOGISTICS],
  },
  {
    label: 'Submit Telemetry',
    path: '/telemetry',
    icon: BeakerIcon,
    color: 'bg-amber-50 text-amber-700 hover:bg-amber-100',
    roles: [Role.MANUFACTURER, Role.LOGISTICS],
  },
  {
    label: 'Receive at Pharmacy',
    path: '/receive',
    icon: ArrowPathIcon,
    color: 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100',
    roles: [Role.PHARMACY],
  },
  {
    label: 'Deliver to Patient',
    path: '/deliver',
    icon: DocumentTextIcon,
    color: 'bg-indigo-50 text-indigo-700 hover:bg-indigo-100',
    roles: [Role.PHARMACY],
  },
  {
    label: 'Dispense Product',
    path: '/dispense',
    icon: DocumentTextIcon,
    color: 'bg-violet-50 text-violet-700 hover:bg-violet-100',
    roles: [Role.PHARMACY],
  },
  {
    label: 'Recall / Invalidate',
    path: '/recall',
    icon: ExclamationTriangleIcon,
    color: 'bg-red-50 text-red-700 hover:bg-red-100',
    roles: [Role.REGULATOR, Role.MANUFACTURER],
  },
];

export default function DashboardPage() {
  const { user, role, isVerified } = useAuth();
  const navigate = useNavigate();
  const [searchInput, setSearchInput] = useState('');

  if (!role || !user) return null;

  const actions = QUICK_ACTIONS.filter((a) => a.roles.includes(role));

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = searchInput.trim();
    if (trimmed) {
      navigate(`/medicines/${encodeURIComponent(trimmed)}`);
    }
  };

  return (
    <div>
      {/* Welcome */}
      <div className="mb-8">
        <h1 className="text-2xl font-bold text-slate-900">
          Welcome, {user.organizationName}
        </h1>
        <p className="mt-1 text-sm text-slate-500">
          Logged in as <span className="font-medium">{role}</span> — {user.email}
          {!isVerified && (
            <span className="ml-2 inline-flex items-center rounded-full bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-800">
              Account pending verification
            </span>
          )}
        </p>
      </div>

      {/* Search */}
      <div className="mb-8">
        <h2 className="mb-3 text-lg font-semibold text-slate-900">Quick Search</h2>
        <form onSubmit={handleSearch} className="flex gap-2">
          <div className="relative flex-1">
            <MagnifyingGlassIcon className="absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Enter Product ID to view details…"
              className="w-full rounded-lg border border-slate-300 py-2.5 pl-10 pr-4 text-sm shadow-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
            />
          </div>
          <button
            type="submit"
            className="flex items-center gap-1 rounded-lg bg-indigo-600 px-5 py-2.5 text-sm font-medium text-white hover:bg-indigo-700"
          >
            Go
            <ArrowRightIcon className="h-4 w-4" />
          </button>
        </form>
      </div>

      {/* Quick Actions */}
      <div>
        <h2 className="mb-3 text-lg font-semibold text-slate-900">Quick Actions</h2>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {actions.map((action) => {
            const Icon = action.icon;
            return (
              <button
                key={action.path}
                onClick={() => navigate(action.path)}
                className={`flex items-center gap-4 rounded-xl border border-slate-200 p-5 text-left transition-colors ${action.color}`}
              >
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg bg-white/80 shadow-sm">
                  <Icon className="h-6 w-6" />
                </div>
                <div>
                  <p className="text-sm font-semibold">{action.label}</p>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Search All link */}
      <div className="mt-8 rounded-xl border border-slate-200 bg-white p-6 text-center">
        <p className="text-sm text-slate-500 mb-3">
          Browse and search all medicines in the system
        </p>
        <button
          onClick={() => navigate('/medicines')}
          className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
        >
          Go to Medicines
        </button>
      </div>
    </div>
  );
}
