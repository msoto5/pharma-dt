import { useEffect, useRef, useState } from 'react';
import { MapContainer, TileLayer, Marker, Popup, Polyline, useMap } from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import type { GeoLocation } from '../../types';

// Fix default marker icons (Leaflet + bundler issue)
import markerIcon2x from 'leaflet/dist/images/marker-icon-2x.png';
import markerIcon from 'leaflet/dist/images/marker-icon.png';
import markerShadow from 'leaflet/dist/images/marker-shadow.png';

delete (L.Icon.Default.prototype as unknown as Record<string, unknown>)._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl: markerIcon2x,
  iconUrl: markerIcon,
  shadowUrl: markerShadow,
});

// Numbered marker factory
function createNumberedIcon(index: number, _total: number, isFirst: boolean, isLast: boolean) {
  const color = isFirst ? '#4f46e5' : isLast ? '#059669' : '#6366f1';
  const size = isFirst || isLast ? 32 : 26;

  return L.divIcon({
    className: 'custom-marker',
    html: `<div style="
      background: ${color};
      color: white;
      border-radius: 50%;
      width: ${size}px;
      height: ${size}px;
      display: flex;
      align-items: center;
      justify-content: center;
      font-size: ${size > 28 ? 14 : 12}px;
      font-weight: 700;
      box-shadow: 0 2px 8px rgba(0,0,0,0.3);
      border: 2px solid white;
    ">${index + 1}</div>`,
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
    popupAnchor: [0, -(size / 2)],
  });
}

interface RoutePoint {
  location: GeoLocation;
  label: string;
  timestamp?: string;
  action?: string;
}

interface RouteMapProps {
  points: RoutePoint[];
  height?: string;
  className?: string;
}

function FitBounds({ points }: { points: RoutePoint[] }) {
  const map = useMap();
  const fitted = useRef(false);

  useEffect(() => {
    if (points.length > 0 && !fitted.current) {
      const bounds = L.latLngBounds(points.map((p) => [p.location.lat, p.location.lng]));
      map.fitBounds(bounds, { padding: [40, 40], maxZoom: 14 });
      fitted.current = true;
    }
  }, [points, map]);

  return null;
}

export default function RouteMap({ points, height = '400px', className = '' }: RouteMapProps) {
  const [, setSelectedIdx] = useState<number | null>(null);

  if (points.length === 0) {
    return (
      <div className={`flex items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-sm text-slate-400 ${className}`} style={{ height }}>
        No location data available
      </div>
    );
  }

  const center: [number, number] = [points[0].location.lat, points[0].location.lng];
  const polyline: [number, number][] = points.map((p) => [p.location.lat, p.location.lng]);

  return (
    <div className={`overflow-hidden rounded-xl border border-slate-200 shadow-sm ${className}`} style={{ height }}>
      <MapContainer
        center={center}
        zoom={6}
        scrollWheelZoom={true}
        style={{ height: '100%', width: '100%' }}
      >
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        <FitBounds points={points} />

        {/* Route polyline */}
        {points.length > 1 && (
          <Polyline
            positions={polyline}
            pathOptions={{
              color: '#6366f1',
              weight: 2,
              opacity: 0.8,
            }}
          />
        )}

        {/* Markers */}
        {points.map((point, idx) => {
          const isFirst = idx === 0;
          const isLast = idx === points.length - 1;
          return (
            <Marker
              key={idx}
              position={[point.location.lat, point.location.lng]}
              icon={createNumberedIcon(idx, points.length, isFirst, isLast)}
              eventHandlers={{
                click: () => setSelectedIdx(idx),
              }}
            >
              <Popup>
                <div className="min-w-[180px]">
                  <div className="mb-1 flex items-center gap-2">
                    <span className="rounded-full bg-indigo-100 px-2 py-0.5 text-xs font-bold text-indigo-700">
                      #{idx + 1}
                    </span>
                    {isFirst && <span className="text-xs font-medium text-indigo-600">Origin</span>}
                    {isLast && !isFirst && <span className="text-xs font-medium text-emerald-600">Latest</span>}
                  </div>
                  <p className="text-sm font-semibold text-slate-900">{point.label}</p>
                  {point.action && (
                    <p className="text-xs text-slate-500 mt-0.5">{point.action}</p>
                  )}
                  {point.timestamp && (
                    <p className="mt-1 text-xs text-slate-400">
                      {new Date(point.timestamp).toLocaleString()}
                    </p>
                  )}
                  <p className="mt-1 text-xs text-slate-400">
                    {point.location.lat.toFixed(5)}, {point.location.lng.toFixed(5)}
                  </p>
                </div>
              </Popup>
            </Marker>
          );
        })}
      </MapContainer>

      {/* Legend bar */}
      <div className="flex items-center gap-4 border-t border-slate-200 bg-white px-4 py-2 text-xs text-slate-500">
        <span className="flex items-center gap-1">
          <span className="inline-block h-3 w-3 rounded-full bg-indigo-700" /> Origin
        </span>
        <span className="flex items-center gap-1">
          <span className="inline-block h-3 w-3 rounded-full bg-emerald-600" /> Latest
        </span>
        <span className="flex items-center gap-1">
          <span className="inline-block h-3 w-3 rounded-full bg-indigo-500" /> Waypoint
        </span>
        <span className="ml-auto">{points.length} location{points.length !== 1 ? 's' : ''} recorded</span>
      </div>
    </div>
  );
}
