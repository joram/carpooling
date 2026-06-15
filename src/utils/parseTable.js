export function parseTable(text) {
  const lines = text.trim().split('\n').filter(l => l.trim());
  if (lines.length < 2) return null;

  const tabCount = (lines[0].match(/\t/g) || []).length;
  const commaCount = (lines[0].match(/,/g) || []).length;
  const delimiter = tabCount >= commaCount ? '\t' : ',';

  const rows = lines.map(l => l.split(delimiter).map(cell => cell.trim().replace(/^"|"$/g, '')));
  if (rows[0].length < 2) return null;

  const headers = rows[0].map(h => h.toLowerCase());
  return { headers, rows: rows.slice(1), columnCount: rows[0].length, rawHeaders: rows[0] };
}

export function detectColumns(headers) {
  const nameIdx = headers.findIndex(h =>
    h.includes('name') || h.includes('person') || h.includes('who') || h.includes('prénom') || h.includes('nom')
  );
  const addrIdx = headers.findIndex(h =>
    h.includes('address') || h.includes('addr') || h.includes('location') ||
    h.includes('where') || h.includes('adresse') || h.includes('domicile')
  );
  const driverIdx = headers.findIndex(h =>
    h.includes('driver') || h.includes('drive') || h.includes('conduit') || h.includes('car')
  );

  return {
    nameIdx: nameIdx >= 0 ? nameIdx : 0,
    addrIdx: addrIdx >= 0 ? addrIdx : (nameIdx === 0 ? 1 : 0),
    driverIdx,
  };
}

function isDriverValue(val) {
  if (!val) return false;
  const v = val.trim().toLowerCase();
  return v === 'y' || v === 'yes' || v === 'oui' || v === 'x' || v === '1' || v === 'true';
}

export function extractPeople(rows, nameIdx, addrIdx, driverIdx = -1) {
  return rows
    .filter(row => row[nameIdx]?.trim())
    .map((row, i) => ({
      id: i,
      name: row[nameIdx].trim(),
      address: row[addrIdx]?.trim() || '',
      lat: null,
      lng: null,
      isDriver: driverIdx >= 0 ? isDriverValue(row[driverIdx]) : false,
      geocodeStatus: row[addrIdx]?.trim() ? 'pending' : 'no-address',
      geocodeError: null,
    }));
}
