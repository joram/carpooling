import { useState } from 'react';
import { parseTable, detectColumns, extractPeople } from '../utils/parseTable.js';

const NO_COL = -1;

export default function InputStep({ initialPeople, onComplete }) {
  const [raw, setRaw] = useState('');
  const [parsed, setParsed] = useState(null);
  const [nameCol, setNameCol] = useState(0);
  const [addrCol, setAddrCol] = useState(1);
  const [driverCol, setDriverCol] = useState(NO_COL);
  const [error, setError] = useState('');

  function process(text) {
    if (!text.trim()) { setParsed(null); setError(''); return; }
    const result = parseTable(text);
    if (!result) {
      setError('Could not parse table. Paste directly from a Google Docs table (select the whole table, Ctrl+C, then paste here).');
      setParsed(null);
      return;
    }
    const { nameIdx, addrIdx, driverIdx } = detectColumns(result.headers);
    setNameCol(nameIdx);
    setAddrCol(addrIdx);
    setDriverCol(driverIdx);
    setParsed(result);
    setError('');
  }

  function handleChange(e) {
    setRaw(e.target.value);
    process(e.target.value);
  }

  const preview = parsed ? extractPeople(parsed.rows, nameCol, addrCol, driverCol) : [];
  const driversFound = preview.filter(p => p.isDriver).length;
  const noAddress = preview.filter(p => !p.address).length;

  function handleProceed() {
    if (!parsed || preview.length === 0) return;
    onComplete(preview);
  }

  const colOptions = parsed
    ? [{ label: '— none —', value: NO_COL }, ...parsed.rawHeaders.map((h, i) => ({ label: h || `Column ${i + 1}`, value: i }))]
    : [];

  return (
    <div className="step-container input-step">
      <div className="step-header">
        <h2>Paste your participant list</h2>
        <p>
          Select your Google Docs table (click inside, Ctrl+A), copy, and paste here.
          Needs at least a <strong>Name</strong> and <strong>Address</strong> column.
          An optional <strong>Driver</strong> column with "y" will pre-mark drivers.
        </p>
      </div>

      <div className="input-body">
        <textarea
          className="paste-area"
          placeholder={"Name\tDriver\tAddress\nAlice Smith\ty\t123 Main St\nBob Jones\t\t456 Oak Ave\n..."}
          value={raw}
          onChange={handleChange}
          spellCheck={false}
        />

        {error && <div className="alert alert-error">{error}</div>}

        {parsed && preview.length === 0 && (
          <div className="alert alert-warn">No valid rows found — adjust column mapping below.</div>
        )}

        {parsed && (
          <div className="mapping-panel">
            <div className="mapping-header">
              <h3>
                {preview.length} participant{preview.length !== 1 ? 's' : ''}
                {driversFound > 0 && <span className="badge-driver">{driversFound} driver{driversFound > 1 ? 's' : ''} detected</span>}
                {noAddress > 0 && <span className="badge-warn">{noAddress} without address</span>}
              </h3>
              <div className="col-selectors">
                <label>
                  Name
                  <select value={nameCol} onChange={e => setNameCol(Number(e.target.value))}>
                    {parsed.rawHeaders.map((h, i) => <option key={i} value={i}>{h || `Col ${i + 1}`}</option>)}
                  </select>
                </label>
                <label>
                  Address
                  <select value={addrCol} onChange={e => setAddrCol(Number(e.target.value))}>
                    {parsed.rawHeaders.map((h, i) => <option key={i} value={i}>{h || `Col ${i + 1}`}</option>)}
                  </select>
                </label>
                <label>
                  Driver flag
                  <select value={driverCol} onChange={e => setDriverCol(Number(e.target.value))}>
                    {colOptions.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
                  </select>
                </label>
              </div>
            </div>

            {preview.length > 0 && (
              <div className="preview-table-wrap">
                <table className="preview-table">
                  <thead>
                    <tr>
                      <th>#</th>
                      <th>Name</th>
                      <th>Driver</th>
                      <th>Address</th>
                    </tr>
                  </thead>
                  <tbody>
                    {preview.slice(0, 10).map((p, i) => (
                      <tr key={i} className={p.isDriver ? 'row-driver' : ''}>
                        <td className="row-num">{i + 1}</td>
                        <td>{p.name}</td>
                        <td className="col-driver">{p.isDriver ? '🚗' : ''}</td>
                        <td className={!p.address ? 'no-addr' : ''}>{p.address || '—'}</td>
                      </tr>
                    ))}
                    {preview.length > 10 && (
                      <tr className="more-rows"><td colSpan={4}>…and {preview.length - 10} more</td></tr>
                    )}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </div>

      <div className="step-footer">
        <button className="btn btn-primary" disabled={preview.length === 0} onClick={handleProceed}>
          Continue with {preview.length} people →
        </button>
      </div>
    </div>
  );
}
