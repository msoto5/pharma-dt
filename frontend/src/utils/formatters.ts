/** Truncate a hash string for display */
export function truncateHash(hash: string, chars = 8): string {
  if (!hash || hash.length <= chars * 2 + 3) return hash;
  return `${hash.slice(0, chars)}…${hash.slice(-chars)}`;
}

/** Format ISO date string to readable format */
export function formatDate(dateStr: string): string {
  if (!dateStr) return '—';
  const d = new Date(dateStr);
  return d.toLocaleDateString('en-GB', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

/** Format ISO date string to short date only */
export function formatDateShort(dateStr: string): string {
  if (!dateStr) return '—';
  const d = new Date(dateStr);
  return d.toLocaleDateString('en-GB', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

/** Format temperature with °C unit */
export function formatTemp(value: number | undefined): string {
  if (value === undefined || value === null) return '—';
  return `${value.toFixed(1)} °C`;
}

/** Format humidity with % unit */
export function formatHumidity(value: number | undefined): string {
  if (value === undefined || value === null) return '—';
  return `${value.toFixed(1)} %`;
}

/** Extract error message from API error response */
export function extractErrorMessage(error: unknown): string {
  if (typeof error === 'object' && error !== null) {
    const e = error as Record<string, unknown>;
    if (e.response && typeof e.response === 'object') {
      const resp = e.response as Record<string, unknown>;
      if (resp.data && typeof resp.data === 'object') {
        const data = resp.data as Record<string, unknown>;
        if (typeof data.error === 'string') return data.error;
      }
    }
    if (e.message && typeof e.message === 'string') return e.message;
  }
  return 'An unexpected error occurred';
}
