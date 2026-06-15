const CACHE_KEY = 'geocode_cache_v1';

function loadCache() {
  try {
    return JSON.parse(localStorage.getItem(CACHE_KEY) || '{}');
  } catch {
    return {};
  }
}

function saveCache(cache) {
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify(cache));
  } catch {
    // storage full — silently continue
  }
}

function cacheKey(address) {
  return address.trim().toLowerCase();
}

// Serial queue — ensures requests fire one at a time with a gap between them
let queue = Promise.resolve();

function enqueue(fn) {
  queue = queue.then(() => fn()).catch(() => {});
  return queue;
}

function delay(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

export async function geocodeAddress(address) {
  const key = cacheKey(address);
  const cache = loadCache();
  if (cache[key]) return cache[key];

  return new Promise((resolve, reject) => {
    enqueue(async () => {
      // Re-check cache in case a concurrent call already populated it
      const freshCache = loadCache();
      if (freshCache[key]) { resolve(freshCache[key]); return; }

      try {
        const params = new URLSearchParams({ q: address, format: 'json', limit: 1 });
        const res = await fetch(`https://nominatim.openstreetmap.org/search?${params}`, {
          headers: { 'User-Agent': 'CarpoolPlannerApp/1.0' },
        });

        if (!res.ok) throw new Error(`HTTP ${res.status}`);

        const results = await res.json();
        if (results.length === 0) throw new Error('Address not found');

        const coords = {
          lat: parseFloat(results[0].lat),
          lng: parseFloat(results[0].lon),
          displayName: results[0].display_name,
        };

        freshCache[key] = coords;
        saveCache(freshCache);
        resolve(coords);
      } catch (e) {
        reject(e);
      } finally {
        // Rate limit: wait 1.1s before next request
        await delay(1100);
      }
    });
  });
}

export async function geocodeAll(people, regionSuffix, onProgress) {
  const toGeocode = people.filter(p => p.geocodeStatus === 'pending' && p.address);
  const results = people.map(p => ({ ...p }));
  let done = 0;

  for (const person of toGeocode) {
    const idx = results.findIndex(r => r.id === person.id);
    const baseAddress = results[idx].address;
    const fullAddress = regionSuffix
      ? `${baseAddress}, ${regionSuffix}`
      : baseAddress;

    onProgress({ index: done, total: toGeocode.length, address: fullAddress, people: [...results] });

    try {
      const coords = await geocodeAddress(fullAddress);
      results[idx] = { ...results[idx], lat: coords.lat, lng: coords.lng, geocodeStatus: 'done' };
    } catch {
      results[idx] = { ...results[idx], geocodeStatus: 'error' };
    }

    done++;
  }

  onProgress({ index: done, total: toGeocode.length, address: null, people: [...results] });
  return results;
}
