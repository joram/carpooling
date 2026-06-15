const OSRM = 'https://router.project-osrm.org';
const CACHE_KEY = 'osrm_cache_v1';

function loadCache() {
  try { return JSON.parse(localStorage.getItem(CACHE_KEY) || '{}'); } catch { return {}; }
}
function saveCache(c) {
  try { localStorage.setItem(CACHE_KEY, JSON.stringify(c)); } catch {}
}

// Stable cache key from a list of {lat, lng} points
function pointsKey(prefix, points) {
  return prefix + ':' + points.map(p => `${p.lat.toFixed(5)},${p.lng.toFixed(5)}`).join(';');
}

// OSRM expects lon,lat order (opposite of Leaflet)
function coords(points) {
  return points.map(p => `${p.lng},${p.lat}`).join(';');
}

// Returns an n×n matrix of road distances in km.
// Falls back gracefully — callers should catch.
export async function getDistanceMatrix(points) {
  const key = pointsKey('matrix', points);
  const cache = loadCache();
  if (cache[key]) return cache[key];

  const url = `${OSRM}/table/v1/driving/${coords(points)}?annotations=distance`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`OSRM table ${res.status}`);
  const data = await res.json();
  if (data.code !== 'Ok') throw new Error(`OSRM: ${data.code}`);

  // distances are in metres → convert to km
  const matrix = data.distances.map(row => row.map(d => (d ?? 0) / 1000));
  cache[key] = matrix;
  saveCache(cache);
  return matrix;
}

// Returns [[lat, lng], ...] Leaflet coords following actual roads.
export async function getRouteGeometry(points) {
  if (points.length < 2) return points.map(p => [p.lat, p.lng]);
  const key = pointsKey('route', points);
  const cache = loadCache();
  if (cache[key]) return cache[key];

  const url = `${OSRM}/route/v1/driving/${coords(points)}?overview=full&geometries=geojson`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`OSRM route ${res.status}`);
  const data = await res.json();
  if (data.code !== 'Ok') throw new Error(`OSRM: ${data.code}`);

  // GeoJSON coords are [lon, lat] → flip for Leaflet
  const geometry = data.routes[0].geometry.coordinates.map(([lon, lat]) => [lat, lon]);
  cache[key] = geometry;
  saveCache(cache);
  return geometry;
}
