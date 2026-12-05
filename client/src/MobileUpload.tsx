import { useEffect, useRef, useState } from "react";
import { api } from "./api";

// Shrink big phone photos (often 4–8 MB) to ~1600px before sending.
async function shrink(file: File, max = 1600): Promise<Blob> {
  try {
    const bmp = await createImageBitmap(file);
    const scale = Math.min(1, max / Math.max(bmp.width, bmp.height));
    const c = document.createElement("canvas");
    c.width = Math.round(bmp.width * scale);
    c.height = Math.round(bmp.height * scale);
    c.getContext("2d")!.drawImage(bmp, 0, 0, c.width, c.height);
    return await new Promise((res, rej) =>
      c.toBlob((b) => (b ? res(b) : rej(new Error("toBlob failed"))), "image/jpeg", 0.85)
    );
  } catch {
    return file; // fall back to the original photo
  }
}

export default function MobileUpload({ token }: { token: string }) {
  const [info, setInfo] = useState<{ orNumber: string; borrower: string } | null>(null);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState<string[]>([]);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    api.tokenInfo(token).then(setInfo).catch((e) => setErr(e.message));
  }, [token]);

  const onPick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setBusy(true);
    setErr("");
    try {
      const blob = await shrink(file);
      const r = await api.uploadPhoto(token, blob);
      setSent((s) => [r.url, ...s]);
    } catch (ex) {
      setErr((ex as Error).message);
    } finally {
      setBusy(false);
    }
  };

  if (err && !info) {
    return (
      <main className="phone">
        <div className="phone__in">
          <div className="sheet stock sheet--col">
            <h1>Link not valid</h1>
            <p className="err" role="alert">{err}</p>
          </div>
        </div>
      </main>
    );
  }
  if (!info) {
    return (
      <main className="phone">
        <div className="phone__in">
          <div className="sheet stock sheet--col skeleton" aria-busy="true" aria-label="Loading"><i /><i /></div>
        </div>
      </main>
    );
  }

  return (
    <main className="phone">
      <div className="phone__in">
        <div className="sheet stock sheet--col">
          <p className="mlabel">Receipt for</p>
          <h1 className="or">{info.orNumber}</h1>
          <p className="borrower">{info.borrower}</p>
        </div>

        {/* capture="environment" opens the rear camera directly on most phones */}
        <input ref={input} type="file" accept="image/*" capture="environment" hidden onChange={onPick} />
        <button type="button" className="btn btn--ink shutter" disabled={busy} aria-busy={busy} onClick={() => input.current?.click()}>
          {busy ? "Sending…" : sent.length ? "Take another photo" : "Take photo"}
        </button>

        <p className="err" role="alert">{err}</p>
        {sent.length > 0 && <p className="ok" role="status">Sent {sent.length} photo{sent.length > 1 ? "s" : ""}. It now shows on the computer.</p>}
        <div className="thumbs">
          {sent.map((u) => (
            <figure key={u} className="slip stock">
              <img src={u} alt="Sent receipt" width={160} height={160} />
            </figure>
          ))}
        </div>
      </div>
    </main>
  );
}
