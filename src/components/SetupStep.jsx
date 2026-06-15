import { useState, useRef } from 'react';
import { MapContainer, TileLayer, Marker, Popup, useMap, useMapEvents } from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { geocodeAll, geocodeAddress } from '../utils/geocode.js';
import { optimize } from '../utils/optimize.js';
import { getDistanceMatrix } from '../utils/routing.js';
import { haversine } from '../utils/haversine.js';

export const ROUTE_COLORS = [
  '#e74c3c', '#3498db', '#2ecc71', '#f39c12',
  '#9b59b6', '#1abc9c', '#e67e22', '#c0392b',
];

function makePin(color, symbol, size = 32) {
  return L.divIcon({
    className: '',
    html: `<div style="
      width:${size}px;height:${size}px;border-radius:50%;
      background:${color};border:3px solid white;
      box-shadow:0 2px 6px rgba(0,0,0,0.35);
      display:flex;align-items:center;justify-content:center;
      color:white;font-weight:700;font-size:${Math.round(size * 0.45)}px;
      font-family:sans-serif;user-select:none;
    ">${symbol}</div>`,
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
    popupAnchor: [0, -size / 2 - 4],
  });
}

function BoundsFitter({ people, meetup }) {
  const map = useMap();
  const fitted = useRef(false);

  const geocodedCount = people.filter(p => p.lat).length;
  const prevCount = useRef(0);

  if (geocodedCount !== prevCount.current) {
    prevCount.current = geocodedCount;
    const pts = people.filter(p => p.lat && p.lng).map(p => [p.lat, p.lng]);
    if (meetup?.lat) pts.push([meetup.lat, meetup.lng]);
    if (pts.length >= 2 && !fitted.current) {
      fitted.current = true;
      map.fitBounds(L.latLngBounds(pts), { padding: [48, 48], maxZoom: 14 });
    } else if (pts.length === 1 && !fitted.current) {
      fitted.current = true;
      map.setView(pts[0], 13);
    }
  }

  return null;
}

function MapClickHandler({ active, onMapClick }) {
  useMapEvents({
    click(e) {
      if (active) onMapClick(e.latlng);
    },
  });
  return null;
}

export default function SetupStep({ people, meetup, onPeopleChange, onMeetupChange, onBack, onComplete }) {
  const [phase, setPhase] = useState('config'); // 'config' | 'geocoding' | 'setup'
  const [region, setRegion] = useState('Victoria, BC, Canada');
  const [geocodeProgress, setGeoProgress] = useState({ index: 0, total: 0, address: '' });
  const [localPeople, setLocalPeople] = useState(people);
  const [localMeetup, setLocalMeetup] = useState(meetup);
  const [meetupInput, setMeetupInput] = useState(meetup.name || '');
  const [settingMeetup, setSettingMeetup] = useState(false);
  const [settingPositionFor, setSettingPositionFor] = useState(null);
  const [meetupGeocoding, setMeetupGeocoding] = useState(false);
  // pre-fill with original address for failed geocodes so users can edit
  const [addrInputs, setAddrInputs] = useState({});
  const [optimizing, setOptimizing] = useState(false);
  const [error, setError] = useState('');
  const cancelRef = useRef(false);

  async function startGeocoding() {
    cancelRef.current = false;
    const suffix = region.trim() ? `, ${region.trim()}` : '';
    setPhase('geocoding');

    const result = await geocodeAll(people, suffix, progress => {
      if (cancelRef.current) return;
      setGeoProgress({ index: progress.index, total: progress.total, address: progress.address || '' });
      if (progress.people) setLocalPeople(progress.people);
    });

    if (!cancelRef.current) {
      // Pre-fill address inputs with original addresses for any that failed to geocode
      const prefills = {};
      result.forEach(p => {
        if ((p.geocodeStatus === 'error' || p.geocodeStatus === 'no-address') && p.address) {
          prefills[p.id] = p.address;
        }
      });
      setAddrInputs(prefills);
      setLocalPeople(result);
      onPeopleChange(result);
      setPhase('setup');
    }
  }

  function toggleDriver(id) {
    setLocalPeople(prev => {
      const updated = prev.map(p => p.id === id ? { ...p, isDriver: !p.isDriver } : p);
      onPeopleChange(updated);
      return updated;
    });
  }

  function updatePosition(id, lat, lng) {
    setLocalPeople(prev => {
      const updated = prev.map(p =>
        p.id === id ? { ...p, lat, lng, geocodeStatus: 'done' } : p
      );
      onPeopleChange(updated);
      return updated;
    });
  }

  async function handleMeetupGeocode() {
    if (!meetupInput.trim()) return;
    setMeetupGeocoding(true);
    setError('');
    try {
      const coords = await geocodeAddress(meetupInput);
      const updated = { name: meetupInput, lat: coords.lat, lng: coords.lng };
      setLocalMeetup(updated);
      onMeetupChange(updated);
    } catch (e) {
      setError(`Could not find meetup address: ${e.message}`);
    } finally {
      setMeetupGeocoding(false);
    }
  }

  function handleMapClick(latlng) {
    if (settingPositionFor !== null) {
      updatePosition(settingPositionFor, latlng.lat, latlng.lng);
      setSettingPositionFor(null);
      return;
    }
    if (settingMeetup) {
      const updated = { ...localMeetup, lat: latlng.lat, lng: latlng.lng };
      setLocalMeetup(updated);
      onMeetupChange(updated);
      setSettingMeetup(false);
    }
  }

  async function handleInlineGeocode(id) {
    const addr = addrInputs[id]?.trim();
    if (!addr) return;
    // Use the same full address as batch geocoding so the cache entry is shared
    const suffix = region.trim() ? `, ${region.trim()}` : '';
    const fullAddr = addr.toLowerCase().includes(region.trim().toLowerCase()) ? addr : addr + suffix;
    setLocalPeople(prev => prev.map(p => p.id === id ? { ...p, geocodeStatus: 'loading' } : p));
    try {
      const coords = await geocodeAddress(fullAddr);
      setLocalPeople(prev => {
        const updated = prev.map(p => p.id === id
          ? { ...p, address: addr, lat: coords.lat, lng: coords.lng, geocodeStatus: 'done', geocodeError: null }
          : p
        );
        onPeopleChange(updated);
        return updated;
      });
    } catch (e) {
      setLocalPeople(prev => prev.map(p =>
        p.id === id ? { ...p, geocodeStatus: 'error', geocodeError: e.message } : p
      ));
    }
  }

  async function handleOptimize() {
    const drivers = localPeople.filter(p => p.isDriver && p.lat && p.lng);
    const passengers = localPeople.filter(p => !p.isDriver && p.lat && p.lng);
    if (drivers.length === 0) { setError('Mark at least one driver.'); return; }
    if (!localMeetup.lat) { setError('Set the meetup point first.'); return; }

    setOptimizing(true);
    setError('');

    const allPoints = [...drivers, ...passengers, localMeetup];
    let distFn = haversine;
    try {
      const matrix = await getDistanceMatrix(allPoints);
      distFn = (a, b) => {
        const ai = allPoints.indexOf(a);
        const bi = allPoints.indexOf(b);
        return ai >= 0 && bi >= 0 ? matrix[ai][bi] : haversine(a, b);
      };
    } catch {
      // OSRM unavailable — fall back to straight-line distances
    }

    const result = optimize(drivers, passengers, localMeetup, 3, distFn);
    setOptimizing(false);
    onComplete(result);
  }

  // ── Config phase ──────────────────────────────────────────────────
  if (phase === 'config') {
    const toGeocode = people.filter(p => p.address).length;
    const noAddr = people.filter(p => !p.address).length;
    return (
      <div className="step-container geocoding-screen">
        <div className="geocoding-card">
          <h2>Ready to look up addresses</h2>
          <p style={{ marginBottom: 20 }}>
            {toGeocode} address{toGeocode !== 1 ? 'es' : ''} to geocode
            {noAddr > 0 ? `, ${noAddr} without an address` : ''}.
          </p>

          <label className="region-label">
            Default region
            <span className="region-hint">(appended to all addresses for better accuracy)</span>
            <input
              className="region-input"
              type="text"
              value={region}
              onChange={e => setRegion(e.target.value)}
              placeholder="e.g. Victoria, BC, Canada"
            />
          </label>

          <div style={{ display: 'flex', gap: 10, marginTop: 24, justifyContent: 'center' }}>
            <button className="btn btn-outline" onClick={onBack}>← Back</button>
            <button className="btn btn-primary" onClick={startGeocoding}>
              Look up {toGeocode} address{toGeocode !== 1 ? 'es' : ''} →
            </button>
          </div>
        </div>
      </div>
    );
  }

  // ── Geocoding phase ───────────────────────────────────────────────
  if (phase === 'geocoding') {
    const { index, total, address } = geocodeProgress;
    const pct = total > 0 ? Math.round((index / total) * 100) : 100;
    return (
      <div className="step-container geocoding-screen">
        <div className="geocoding-card">
          <div className="geocoding-spinner" />
          <h2>Looking up addresses…</h2>
          <p>{index} / {total}</p>
          {address && <p className="geocoding-name">"{address}"</p>}
          <div className="progress-bar">
            <div className="progress-fill" style={{ width: `${pct}%` }} />
          </div>
          <p className="geocoding-note">OpenStreetMap Nominatim · rate-limited to 1 req/s</p>
        </div>
      </div>
    );
  }

  // ── Setup phase ───────────────────────────────────────────────────
  const geocoded = localPeople.filter(p => p.lat && p.lng);
  const drivers = localPeople.filter(p => p.isDriver);
  const mapCenter = geocoded.length > 0 ? [geocoded[0].lat, geocoded[0].lng] : [48.4, -123.4];
  const mapClickActive = settingMeetup || settingPositionFor !== null;

  return (
    <div className="step-container setup-step">
      <div className="setup-sidebar">
        <div className="sidebar-section">
          <h3>Meetup Point</h3>
          <div className="meetup-row">
            <input
              type="text"
              className="meetup-input"
              placeholder="Address or place name…"
              value={meetupInput}
              onChange={e => setMeetupInput(e.target.value)}
              onKeyDown={e => e.key === 'Enter' && handleMeetupGeocode()}
            />
            <button className="btn btn-sm btn-secondary" onClick={handleMeetupGeocode} disabled={meetupGeocoding}>
              {meetupGeocoding ? '…' : 'Find'}
            </button>
          </div>
          <button
            className={`btn btn-sm ${settingMeetup ? 'btn-active' : 'btn-outline'}`}
            onClick={() => { setSettingMeetup(s => !s); setSettingPositionFor(null); }}
          >
            {settingMeetup ? '📍 Click map to place' : '🗺 Click map to set point'}
          </button>
          {localMeetup.lat && (
            <div className="meetup-set">
              ✓ {localMeetup.name || `${localMeetup.lat.toFixed(4)}, ${localMeetup.lng.toFixed(4)}`}
            </div>
          )}
        </div>

        <div className="sidebar-section people-section">
          <h3>Participants <span className="count-badge">{localPeople.length}</span></h3>
          <p className="hint">Toggle drivers — each car fits 3 passengers + driver.</p>
          <div className="people-list">
            {localPeople.map(p => {
              const driverIdx = drivers.indexOf(p);
              const color = p.isDriver ? ROUTE_COLORS[driverIdx % ROUTE_COLORS.length] : '#94a3b8';
              const needsAddress = p.geocodeStatus === 'no-address' || (p.geocodeStatus === 'error' && !p.lat);
              const placingThis = settingPositionFor === p.id;
              return (
                <div key={p.id} className={`person-row ${p.isDriver ? 'is-driver' : ''} ${needsAddress ? 'geo-error' : ''}`}>
                  <div className="person-dot" style={{ background: color }} />
                  <div className="person-info">
                    <span className="person-name">{p.name}</span>
                    {needsAddress ? (
                      <div className="inline-addr-entry">
                        <input
                          type="text"
                          className="inline-addr-input"
                          placeholder="Enter address…"
                          value={addrInputs[p.id] ?? ''}
                          onChange={e => setAddrInputs(prev => ({ ...prev, [p.id]: e.target.value }))}
                          onKeyDown={e => e.key === 'Enter' && handleInlineGeocode(p.id)}
                        />
                        <button
                          className="btn btn-sm btn-secondary"
                          onClick={() => handleInlineGeocode(p.id)}
                          disabled={p.geocodeStatus === 'loading'}
                        >
                          {p.geocodeStatus === 'loading' ? '…' : 'Find'}
                        </button>
                        <button
                          className={`btn btn-sm ${placingThis ? 'btn-active' : 'btn-outline'}`}
                          title="Click on map to place"
                          onClick={() => { setSettingPositionFor(placingThis ? null : p.id); setSettingMeetup(false); }}
                        >
                          📍
                        </button>
                      </div>
                    ) : (
                      <span className="person-addr">{p.address}</span>
                    )}
                  </div>
                  <button
                    className={`driver-toggle ${p.isDriver ? 'on' : ''}`}
                    onClick={() => toggleDriver(p.id)}
                    title={p.isDriver ? 'Remove driver' : 'Mark as driver'}
                  >
                    🚗
                  </button>
                </div>
              );
            })}
          </div>
        </div>

        {error && <div className="alert alert-error" style={{ margin: '0 12px' }}>{error}</div>}

        <div className="sidebar-actions">
          <button className="btn btn-outline" onClick={() => setPhase('config')}>← Settings</button>
          <button
            className="btn btn-primary"
            disabled={drivers.length === 0 || !localMeetup.lat || optimizing}
            onClick={handleOptimize}
          >
            {optimizing ? 'Calculating…' : 'Optimize Routes →'}
          </button>
        </div>
      </div>

      <div className="setup-map">
        {mapClickActive && (
          <div className="map-overlay-hint">
            {settingPositionFor !== null
              ? `Click to place ${localPeople.find(p => p.id === settingPositionFor)?.name}`
              : 'Click anywhere on the map to set the meetup point'
            }
          </div>
        )}
        <MapContainer center={mapCenter} zoom={12} style={{ height: '100%', width: '100%' }}>
          <TileLayer
            attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          />
          <BoundsFitter people={localPeople} meetup={localMeetup} />
          <MapClickHandler active={mapClickActive} onMapClick={handleMapClick} />

          {localPeople.filter(p => p.lat && p.lng).map(p => {
            const driverIdx = drivers.indexOf(p);
            const color = p.isDriver ? ROUTE_COLORS[driverIdx % ROUTE_COLORS.length] : '#64748b';
            const symbol = p.isDriver ? '🚗' : p.name[0].toUpperCase();
            return (
              <Marker
                key={p.id}
                position={[p.lat, p.lng]}
                icon={makePin(color, symbol)}
                draggable
                eventHandlers={{
                  dragend(e) {
                    const { lat, lng } = e.target.getLatLng();
                    updatePosition(p.id, lat, lng);
                  },
                }}
              >
                <Popup>
                  <strong>{p.name}</strong><br />
                  {p.address}<br />
                  <button onClick={() => toggleDriver(p.id)} style={{ marginTop: 4, cursor: 'pointer' }}>
                    {p.isDriver ? '✓ Driver — click to remove' : 'Mark as driver'}
                  </button>
                </Popup>
              </Marker>
            );
          })}

          {localMeetup.lat && (
            <Marker position={[localMeetup.lat, localMeetup.lng]} icon={makePin('#ef4444', '★', 36)}>
              <Popup><strong>Meetup Point</strong><br />{localMeetup.name}</Popup>
            </Marker>
          )}
        </MapContainer>
      </div>
    </div>
  );
}
