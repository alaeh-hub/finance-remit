import { useCallback, useEffect, useState } from "react";
import { api, peso, when, Remit, RemitDetail, TokenInfo } from "./api";

/* The open remit and the search live in the address bar, so a reload or the back button lands where you were. */
const param = (key: string) => new URLSearchParams(window.location.search).get(key);
function setParam(key: string, value: string | null, push = false) {
  const url = new URL(window.location.href);
  if (value) url.searchParams.set(key, value);
  else url.searchParams.delete(key);
  (push ? window.history.pushState : window.history.replaceState).call(window.history, null, "", url);
}

export default function App() {
  const [selected, setSelected] = useState<string | null>(() => param("remit"));

  const open = useCallback((id: string | null) => {
    setParam("remit", id, true);
    setSelected(id);
  }, []);

  useEffect(() => {
    const sync = () => setSelected(param("remit"));
    window.addEventListener("popstate", sync);
    return () => window.removeEventListener("popstate", sync);
  }, []);

  return (
    <div className="app">
      <PressFilter />
      <header className="top">
        <div className="container top__in">
          <h1>Remit receipts</h1>
          <p>Find the OR slip, then attach the receipt photo from your phone.</p>
        </div>
      </header>
      <main className="container bench" data-view={selected ? "record" : "index"}>
        <List selected={selected} onOpen={open} />
        {selected ? (
          <Detail key={selected} id={selected} onBack={() => open(null)} />
        ) : (
          <aside className="desk desk--idle">
            <div className="void">
              <p>Pick an OR number from the list to see its receipt photos here.</p>
            </div>
          </aside>
        )}
      </main>
    </div>
  );
}

/* Ink that takes unevenly on the stock: the pressed "Filed" mark. */
function PressFilter() {
  return (
    <svg className="visually-hidden" width="0" height="0" aria-hidden="true" focusable="false">
      <filter id="press" x="-8%" y="-15%" width="116%" height="130%">
        <feTurbulence type="fractalNoise" baseFrequency="0.85" numOctaves="2" seed="5" result="noise" />
        <feColorMatrix in="noise" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 -2.4 2.3" result="mask" />
        <feComposite in="SourceGraphic" in2="mask" operator="in" />
      </filter>
    </svg>
  );
}

/* ---------------- search + list ---------------- */
function List({ selected, onOpen }: { selected: string | null; onOpen: (id: string) => void }) {
  const [q, setQ] = useState(() => param("q") ?? "");
  const [rows, setRows] = useState<Remit[] | null>(null);
  const [adding, setAdding] = useState(false);

  const refresh = useCallback(() => {
    api.listRemits(q).then(setRows).catch(() => setRows([]));
  }, [q]);
  useEffect(refresh, [refresh]);
  useEffect(() => setParam("q", q || null), [q]);

  return (
    <section className="index" aria-label="Remits">
      <div className="index__bar">
        <label className="field">
          <span>Search OR number or borrower</span>
          <input
            className="input" type="search" name="q" autoComplete="off" autoFocus={!selected}
            placeholder="e.g. OR-10001"
            value={q} onChange={(e) => setQ(e.target.value)}
          />
        </label>
        <button type="button" className="btn btn--card" aria-expanded={adding} onClick={() => setAdding(!adding)}>
          {adding ? "Close" : "New remit"}
        </button>
      </div>
      {adding && <NewRemit onSaved={() => { setAdding(false); refresh(); }} />}
      <table className="tbl">
        <thead>
          <tr><th>OR number</th><th>Borrower</th><th className="num">Amount</th><th className="num">Receipts</th></tr>
        </thead>
        <tbody>
          {rows === null && [0, 1, 2, 3, 4].map((i) => (
            <tr key={i} className="skeleton" aria-hidden="true">
              <td className="or"><i /></td><td className="bo"><i /></td><td className="num am"><i /></td><td className="num rc"><i /></td>
            </tr>
          ))}
          {rows?.map((r) => (
            <tr key={r.id} onClick={() => onOpen(r.id)} className={"click" + (r.id === selected ? " is-open" : "")}>
              <td className="or">
                <button type="button" className="rowlink" aria-current={r.id === selected ? "true" : undefined} onClick={(e) => { e.stopPropagation(); onOpen(r.id); }}>
                  {r.orNumber}
                </button>
              </td>
              <td className="bo">{r.borrower}</td>
              <td className="num am">{peso(r.amount)}</td>
              <td className="num rc" data-label="Receipts">{r.receiptCount ? r.receiptCount : <span className="missing">none</span>}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {rows?.length === 0 && (
        <p className="empty">
          {q ? <>No remit matches “{q}”. Check the OR number or add a new remit.</> : <>No remits yet. Add a new remit to begin.</>}
        </p>
      )}
    </section>
  );
}

function NewRemit({ onSaved }: { onSaved: () => void }) {
  const [orNumber, setOr] = useState("");
  const [borrower, setBorrower] = useState("");
  const [amount, setAmount] = useState("");
  const [err, setErr] = useState("");
  const [saving, setSaving] = useState(false);

  const save = async () => {
    setErr("");
    setSaving(true);
    try {
      await api.createRemit({ orNumber, borrower, amount: Number(amount) });
      onSaved();
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <form className="newremit" onSubmit={(e) => { e.preventDefault(); save(); }}>
      <label className="field">
        <span>OR number</span>
        <input className="input" name="orNumber" autoComplete="off" autoFocus value={orNumber} onChange={(e) => setOr(e.target.value)} />
      </label>
      <label className="field">
        <span>Borrower</span>
        <input className="input" name="borrower" autoComplete="off" value={borrower} onChange={(e) => setBorrower(e.target.value)} />
      </label>
      <label className="field">
        <span>Amount</span>
        <input className="input" name="amount" type="number" inputMode="decimal" step="0.01" min="0" autoComplete="off" value={amount} onChange={(e) => setAmount(e.target.value)} />
      </label>
      <button type="submit" className="btn btn--ink" disabled={saving} aria-busy={saving}>Save remit</button>
      <p className="err" role="alert">{err}</p>
    </form>
  );
}

/* ---------------- remit record ---------------- */
function Detail({ id, onBack }: { id: string; onBack: () => void }) {
  const [remit, setRemit] = useState<RemitDetail | null>(null);
  const [token, setToken] = useState<TokenInfo | null>(null);
  const [err, setErr] = useState("");
  const [zoom, setZoom] = useState<string | null>(null);
  const [making, setMaking] = useState(false);

  const load = useCallback(() => api.getRemit(id).then(setRemit).catch((e) => setErr(e.message)), [id]);
  useEffect(() => { load(); }, [load]);

  // While the QR is showing, check for new photos every 2.5 seconds.
  useEffect(() => {
    if (!token) return;
    const t = setInterval(load, 2500);
    return () => clearInterval(t);
  }, [token, load]);

  // Close the QR panel when it expires.
  useEffect(() => {
    if (!token) return;
    const ms = token.expiresAt - Date.now();
    const t = setTimeout(() => setToken(null), Math.max(ms, 0));
    return () => clearTimeout(t);
  }, [token]);

  // Escape closes the enlarged photo.
  useEffect(() => {
    if (!zoom) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setZoom(null); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [zoom]);

  const showQr = async () => {
    setErr("");
    setMaking(true);
    try { setToken(await api.createToken(id)); } catch (e) { setErr((e as Error).message); }
    setMaking(false);
  };

  const remove = async (rid: string) => {
    if (!confirm("Delete this receipt photo?")) return;
    await api.deleteReceipt(rid);
    load();
  };

  if (!remit) {
    return (
      <section className="desk" aria-live="polite">
        <button type="button" className="link back" onClick={onBack}>Back to search</button>
        {err ? (
          <div className="void"><p className="err">{err}</p></div>
        ) : (
          <div className="sheet stock skeleton" aria-busy="true"><i /><i /></div>
        )}
      </section>
    );
  }

  return (
    <section className="desk">
      <button type="button" className="link back" onClick={onBack}>Back to search</button>

      <div className="sheet stock">
        <div>
          <div className="or big">{remit.orNumber}</div>
          <div className="borrower">{remit.borrower}</div>
        </div>
        <div className="sheet__side">
          <div className="amt">{peso(remit.amount)}</div>
          {remit.receipts.length > 0 && <span className="pressed">Filed</span>}
        </div>
      </div>

      <div className="row">
        <h2>Receipt photos ({remit.receipts.length})</h2>
        {!token && (
          <button type="button" className="btn btn--ink" disabled={making} aria-busy={making} onClick={showQr}>
            Capture with phone
          </button>
        )}
      </div>
      {err && <p className="err" role="alert">{err}</p>}

      {token && (
        <div className="qrcard stock">
          <img src={token.qr} alt="QR code to open the phone camera page" width={200} height={200} />
          <div className="qrcard__text">
            <p><strong>Scan this with your phone camera.</strong></p>
            <p>The page opens ready to take a photo. Each photo you take appears below within a few seconds. You can take several.</p>
            <p className="hint">Your phone must be on the same Wi-Fi as this computer. Link works for 15 minutes.</p>
            <p className="hint url">{token.url}</p>
            <button type="button" className="btn btn--card" onClick={() => setToken(null)}>Done</button>
          </div>
        </div>
      )}

      {remit.receipts.length === 0 ? (
        <div className="void"><p>No receipt attached yet. Click “Capture with phone” to add one.</p></div>
      ) : (
        <div className="slips">
          {remit.receipts.map((r) => (
            <figure key={r.id} className="slip stock">
              <button type="button" className="slip__open" aria-label="Enlarge receipt photo" onClick={() => setZoom(r.url)}>
                <img src={r.url} alt="Receipt" width={240} height={320} loading="lazy" onClick={() => setZoom(r.url)} />
              </button>
              <figcaption>
                <span>{when(r.uploadedAt)}</span>
                <button type="button" className="link danger" onClick={() => remove(r.id)}>Delete</button>
              </figcaption>
            </figure>
          ))}
        </div>
      )}

      {zoom && (
        <div className="lightbox" role="dialog" aria-modal="true" aria-label="Receipt enlarged" onClick={() => setZoom(null)}>
          <img src={zoom} alt="Receipt enlarged" />
          <button type="button" className="btn btn--card lightbox__close" autoFocus onClick={() => setZoom(null)}>Close</button>
        </div>
      )}
    </section>
  );
}
