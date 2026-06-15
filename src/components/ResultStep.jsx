import { useState, useEffect } from 'react';
import { MapContainer, TileLayer, Marker, Popup, Polyline, useMap } from 'react-leaflet';
import { getRouteGeometry } from '../utils/routing.js';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { ROUTE_COLORS } from './SetupStep.jsx';

function pin(color, symbol, size = 30) {
  return L.divIcon({
    className: '',
    html: `<div style="
      width:${size}px;height:${size}px;border-radius:50%;
      background:${color};border:3px solid white;
      box-shadow:0 2px 6px rgba(0,0,0,0.35);
      display:flex;align-items:center;justify-content:center;
      color:white;font-weight:700;font-size:${Math.round(size * 0.42)}px;
      font-family:sans-serif;
    ">${symbol}</div>`,
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
    popupAnchor: [0, -size / 2 - 4],
  });
}

function AutoFit({ routes, meetup }) {
  const map = useMap();
  const pts = [];
  if (meetup?.lat) pts.push([meetup.lat, meetup.lng]);
  routes.forEach(r => {
    if (r.driver.lat) pts.push([r.driver.lat, r.driver.lng]);
    r.passengers.forEach(p => { if (p.lat) pts.push([p.lat, p.lng]); });
  });
  if (pts.length > 1) map.fitBounds(L.latLngBounds(pts), { padding: [48, 48], maxZoom: 14 });
  return null;
}

function buildInstructions(route, meetup, colorIndex) {
  const color = ROUTE_COLORS[colorIndex % ROUTE_COLORS.length];
  const lines = [];
  lines.push(`Driver: ${route.driver.name}`);
  lines.push(`Starting from: ${route.driver.address}`);
  lines.push('');
  route.passengers.forEach((p, i) => {
    lines.push(`${i + 1}. Pick up ${p.name} at: ${p.address}`);
  });
  if (route.passengers.length > 0) {
    lines.push(`${route.passengers.length + 1}. Head to meetup point: ${meetup.name || `${meetup.lat?.toFixed(4)}, ${meetup.lng?.toFixed(4)}`}`);
  } else {
    lines.push(`1. Head to meetup point: ${meetup.name || `${meetup.lat?.toFixed(4)}, ${meetup.lng?.toFixed(4)}`}`);
    lines.push('   (no passengers — driving solo)');
  }
  lines.push('');
  lines.push(`Total route: ~${route.totalDistance.toFixed(1)} km`);
  return lines.join('\n');
}

function CopyButton({ text, label = 'Copy' }) {
  const [copied, setCopied] = useState(false);
  async function handleCopy() {
    await navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }
  return (
    <button className="btn btn-sm btn-outline copy-btn" onClick={handleCopy}>
      {copied ? '✓ Copied!' : label}
    </button>
  );
}

export default function ResultStep({ result, meetup, onBack, onReset }) {
  const { routes, totalDirectDistance, totalCarpoolDistance, unassigned } = result;
  const [routeGeometries, setRouteGeometries] = useState({});

  useEffect(() => {
    routes.forEach((route, i) => {
      const waypoints = [route.driver, ...route.passengers, meetup].filter(p => p.lat && p.lng);
      getRouteGeometry(waypoints)
        .then(geom => setRouteGeometries(prev => ({ ...prev, [i]: geom })))
        .catch(() => {}); // straight-line fallback stays in place
    });
  }, []);
  const saved = totalDirectDistance - totalCarpoolDistance;
  const pct = totalDirectDistance > 0 ? Math.round((saved / totalDirectDistance) * 100) : 0;

  const allInstructions = routes.map((r, i) => buildInstructions(r, meetup, i)).join('\n---\n\n');

  const mapCenter = meetup.lat
    ? [meetup.lat, meetup.lng]
    : routes[0]?.driver.lat
    ? [routes[0].driver.lat, routes[0].driver.lng]
    : [45.5, -73.6];

  return (
    <div className="step-container result-step">
      <div className="result-sidebar">
        <div className="result-summary">
          <h2>Optimized Routes</h2>
          <div className="summary-stats">
            <div className="stat">
              <span className="stat-value">{routes.length}</span>
              <span className="stat-label">cars</span>
            </div>
            <div className="stat">
              <span className="stat-value">{routes.reduce((s, r) => s + r.passengers.length, 0)}</span>
              <span className="stat-label">passengers</span>
            </div>
            <div className="stat">
              <span className="stat-value">{totalCarpoolDistance.toFixed(0)} km</span>
              <span className="stat-label">total driven</span>
            </div>
            <div className="stat saved">
              <span className="stat-value">↓ {saved.toFixed(0)} km</span>
              <span className="stat-label">saved ({pct}%)</span>
            </div>
          </div>
        </div>

        {unassigned?.length > 0 && (
          <div className="alert alert-warn">
            {unassigned.length} person{unassigned.length > 1 ? 's' : ''} could not be assigned
            (not enough driver capacity). Add more drivers in the previous step.
          </div>
        )}

        <div className="routes-list">
          {routes.map((route, i) => {
            const color = ROUTE_COLORS[i % ROUTE_COLORS.length];
            const instructions = buildInstructions(route, meetup, i);
            return (
              <div key={i} className="route-card" style={{ borderLeft: `4px solid ${color}` }}>
                <div className="route-card-header">
                  <div className="route-driver">
                    <span className="route-dot" style={{ background: color }} />
                    <span className="route-driver-name">{route.driver.name}</span>
                    <span className="route-dist">{route.totalDistance.toFixed(1)} km</span>
                  </div>
                  <CopyButton text={instructions} label="Copy" />
                </div>

                <div className="route-stops">
                  <div className="stop start-stop">
                    <span className="stop-icon home">🏠</span>
                    <span>{route.driver.name}</span>
                  </div>
                  {route.passengers.map((p, j) => (
                    <div key={j} className="stop">
                      <span className="stop-num">{j + 1}</span>
                      <div className="stop-info">
                        <span className="stop-name">{p.name}</span>
                        <span className="stop-addr">{p.address}</span>
                      </div>
                    </div>
                  ))}
                  <div className="stop meetup-stop">
                    <span className="stop-icon star">★</span>
                    <span>{meetup.name || 'Meetup Point'}</span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        <div className="result-actions">
          <CopyButton text={allInstructions} label="Copy all instructions" />
          <button className="btn btn-outline" onClick={onBack}>← Edit</button>
          <button className="btn btn-ghost" onClick={onReset}>Start over</button>
        </div>
      </div>

      <div className="result-map">
        <MapContainer center={mapCenter} zoom={11} style={{ height: '100%', width: '100%' }}>
          <TileLayer
            attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          />
          <AutoFit routes={routes} meetup={meetup} />

          {routes.map((route, i) => {
            const color = ROUTE_COLORS[i % ROUTE_COLORS.length];
            // Use road geometry if loaded, fall back to straight-line segments
            const positions = routeGeometries[i]
              ?? [route.driver, ...route.passengers, meetup]
                   .filter(p => p.lat && p.lng)
                   .map(p => [p.lat, p.lng]);

            return (
              <Polyline
                key={i}
                positions={positions}
                pathOptions={{ color, weight: 4, opacity: 0.85 }}
              />
            );
          })}

          {routes.map((route, i) => {
            const color = ROUTE_COLORS[i % ROUTE_COLORS.length];
            return route.driver.lat ? (
              <Marker
                key={`driver-${i}`}
                position={[route.driver.lat, route.driver.lng]}
                icon={pin(color, '🚗', 34)}
              >
                <Popup>
                  <strong>{route.driver.name}</strong> (driver)<br />
                  {route.driver.address}<br />
                  Carrying: {route.passengers.length === 0 ? 'solo' : route.passengers.map(p => p.name).join(', ')}
                </Popup>
              </Marker>
            ) : null;
          })}

          {routes.flatMap((route, i) =>
            route.passengers.filter(p => p.lat && p.lng).map((p, j) => {
              const color = ROUTE_COLORS[i % ROUTE_COLORS.length];
              return (
                <Marker
                  key={`pass-${i}-${j}`}
                  position={[p.lat, p.lng]}
                  icon={pin(color, String(j + 1), 28)}
                >
                  <Popup>
                    <strong>{p.name}</strong> (pickup #{j + 1})<br />
                    {p.address}<br />
                    In {route.driver.name}'s car
                  </Popup>
                </Marker>
              );
            })
          )}

          {meetup.lat && (
            <Marker position={[meetup.lat, meetup.lng]} icon={pin('#ef4444', '★', 38)}>
              <Popup><strong>Meetup Point</strong><br />{meetup.name}</Popup>
            </Marker>
          )}
        </MapContainer>
      </div>
    </div>
  );
}
