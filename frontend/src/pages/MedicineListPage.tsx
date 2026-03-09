import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { MagnifyingGlassIcon } from '@heroicons/react/24/outline';
import { useProvenance } from '../hooks/useProvenance';
import StateBadge from '../components/ui/StateBadge';
import LoadingSpinner from '../components/ui/LoadingSpinner';
import ErrorAlert from '../components/ui/ErrorAlert';
import { formatDateShort } from '../utils/formatters';

const RECENT_KEY = 'pharma-dt-recent-searches';

function getRecent(): string[] {
  try {
    return JSON.parse(localStorage.getItem(RECENT_KEY) || '[]');
  } catch {
    return [];
  }
}

function addRecent(id: string) {
  const list = getRecent().filter((x) => x !== id);
  list.unshift(id);
  localStorage.setItem(RECENT_KEY, JSON.stringify(list.slice(0, 10)));
}

export default function MedicineListPage() {
  const navigate = useNavigate();
  const [searchInput, setSearchInput] = useState('');
  const [searchID, setSearchID] = useState('');
  const { data, isLoading, error } = useProvenance(searchID || undefined);

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = searchInput.trim();
    if (trimmed) {
      setSearchID(trimmed);
      addRecent(trimmed);
    }
  };

  const handleRecentClick = (id: string) => {
    setSearchInput(id);
    setSearchID(id);
    addRecent(id);
  };

  const recent = getRecent();

  return (
    <div>
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-slate-900">Medicines</h1>
        <p className="mt-1 text-sm text-slate-500">Search by Product ID to view medicine details</p>
      </div>

      {/* Search */}
      <form onSubmit={handleSearch} className="mb-6">
        <div className="flex gap-2">
          <div className="relative flex-1">
            <MagnifyingGlassIcon className="absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Enter Product ID (e.g. GTIN-001)"
              className="w-full rounded-lg border border-slate-300 py-2.5 pl-10 pr-4 text-sm shadow-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
            />
          </div>
          <button
            type="submit"
            className="rounded-lg bg-indigo-600 px-6 py-2.5 text-sm font-medium text-white hover:bg-indigo-700"
          >
            Search
          </button>
        </div>
      </form>

      {/* Recent searches */}
      {!searchID && recent.length > 0 && (
        <div className="mb-6">
          <h3 className="text-sm font-medium text-slate-500 mb-2">Recent Searches</h3>
          <div className="flex flex-wrap gap-2">
            {recent.map((id) => (
              <button
                key={id}
                onClick={() => handleRecentClick(id)}
                className="rounded-full border border-slate-200 bg-white px-3 py-1 text-sm text-slate-600 hover:bg-slate-50"
              >
                {id}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Loading */}
      {isLoading && <LoadingSpinner className="py-12" />}

      {/* Error */}
      {error && !isLoading && (
        <ErrorAlert message={`Medicine not found or error fetching data.`} />
      )}

      {/* Result */}
      {data && !isLoading && (
        <div
          onClick={() => navigate(`/medicines/${encodeURIComponent(data.medicine.productID)}`)}
          className="cursor-pointer rounded-xl border border-slate-200 bg-white p-6 shadow-sm hover:shadow-md transition-shadow"
        >
          <div className="flex items-start justify-between">
            <div>
              <h3 className="text-lg font-semibold text-slate-900">{data.medicine.name}</h3>
              <p className="mt-1 font-mono text-sm text-slate-500">{data.medicine.productID}</p>
            </div>
            <StateBadge state={data.medicine.currentState} />
          </div>
          <div className="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-4">
            <div>
              <p className="text-xs text-slate-500">Batch</p>
              <p className="text-sm font-medium text-slate-700">{data.medicine.batchID}</p>
            </div>
            <div>
              <p className="text-xs text-slate-500">Owner</p>
              <p className="text-sm font-medium text-slate-700">{data.medicine.currentOwnerOrg}</p>
            </div>
            <div>
              <p className="text-xs text-slate-500">Expiry</p>
              <p className="text-sm font-medium text-slate-700">{formatDateShort(data.medicine.expiryDate)}</p>
            </div>
            <div>
              <p className="text-xs text-slate-500">Audit Entries</p>
              <p className="text-sm font-medium text-slate-700">{data.auditTrail.length}</p>
            </div>
          </div>
        </div>
      )}

      {/* Empty state */}
      {!searchID && !recent.length && (
        <div className="rounded-xl border-2 border-dashed border-slate-200 py-16 text-center">
          <MagnifyingGlassIcon className="mx-auto h-12 w-12 text-slate-300" />
          <p className="mt-4 text-sm text-slate-500">Enter a Product ID above to search</p>
        </div>
      )}
    </div>
  );
}
