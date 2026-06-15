import { haversine } from './haversine.js';

function permutations(arr) {
  if (arr.length <= 1) return [arr.slice()];
  const result = [];
  for (let i = 0; i < arr.length; i++) {
    const rest = arr.filter((_, j) => j !== i);
    for (const perm of permutations(rest)) {
      result.push([arr[i], ...perm]);
    }
  }
  return result;
}

function routeDistance(start, waypoints, end, dist) {
  let d = 0;
  let prev = start;
  for (const wp of waypoints) {
    d += dist(prev, wp);
    prev = wp;
  }
  return d + dist(prev, end);
}

function bestRoute(driver, passengers, meetup, dist) {
  if (passengers.length === 0) {
    return { order: [], distance: dist(driver, meetup) };
  }
  let best = null;
  for (const perm of permutations(passengers)) {
    const d = routeDistance(driver, perm, meetup, dist);
    if (!best || d < best.distance) {
      best = { order: perm, distance: d };
    }
  }
  return best;
}

// distFn(a, b) → km. Defaults to haversine; pass a road-distance fn for better accuracy.
export function optimize(drivers, passengers, meetup, capacity = 3, distFn = haversine) {
  if (drivers.length === 0) return { routes: [], totalDirectDistance: 0, totalCarpoolDistance: 0, unassigned: passengers };

  const assignments = drivers.map(d => ({ driver: d, passengers: [] }));
  const remaining = [...passengers];

  while (remaining.length > 0) {
    let bestSaving = -Infinity;
    let bestPIdx = -1;
    let bestAIdx = -1;

    for (let pi = 0; pi < remaining.length; pi++) {
      for (let ai = 0; ai < assignments.length; ai++) {
        if (assignments[ai].passengers.length >= capacity) continue;

        const currentDist = bestRoute(assignments[ai].driver, assignments[ai].passengers, meetup, distFn).distance;
        const newDist = bestRoute(assignments[ai].driver, [...assignments[ai].passengers, remaining[pi]], meetup, distFn).distance;
        const saving = distFn(remaining[pi], meetup) - (newDist - currentDist);

        if (saving > bestSaving) {
          bestSaving = saving;
          bestPIdx = pi;
          bestAIdx = ai;
        }
      }
    }

    if (bestPIdx === -1) break;

    assignments[bestAIdx].passengers.push(remaining[bestPIdx]);
    remaining.splice(bestPIdx, 1);
  }

  const totalDirectDistance = [...drivers, ...passengers].reduce((sum, p) => sum + distFn(p, meetup), 0);

  const routes = assignments.map((a, i) => {
    const route = bestRoute(a.driver, a.passengers, meetup, distFn);
    return { driver: a.driver, passengers: route.order, totalDistance: route.distance, colorIndex: i };
  });

  const totalCarpoolDistance = routes.reduce((s, r) => s + r.totalDistance, 0);

  return { routes, totalDirectDistance, totalCarpoolDistance, unassigned: remaining };
}
