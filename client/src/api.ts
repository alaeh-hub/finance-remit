export interface Remit {
  id: string; orNumber: string; borrower: string; amount: number; createdAt: number;
  receiptCount?: number;
}
export interface Receipt { id: string; url: string; uploadedAt: number; size: number }
export interface RemitDetail extends Remit { receipts: Receipt[] }
export interface TokenInfo { url: string; qr: string; expiresAt: number }

async function req<T>(url: string, init?: RequestInit): Promise<T> {
  const r = await fetch(url, init);
  if (r.status === 204) return undefined as T;
  const body = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(body.error || `Request failed (${r.status})`);
  return body as T;
}

const json = (data: unknown): RequestInit => ({
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify(data),
});

export const api = {
  listRemits: (q: string) => req<Remit[]>(`/api/remits?q=${encodeURIComponent(q)}`),
  createRemit: (d: { orNumber: string; borrower: string; amount: number }) =>
    req<Remit>("/api/remits", json(d)),
  getRemit: (id: string) => req<RemitDetail>(`/api/remits/${id}`),
  deleteReceipt: (id: string) => req<void>(`/api/receipts/${id}`, { method: "DELETE" }),
  createToken: (id: string) =>
    req<TokenInfo>(`/api/remits/${id}/upload-token`, json({ origin: window.location.origin })),
  tokenInfo: (t: string) =>
    req<{ orNumber: string; borrower: string; expiresAt: number }>(`/api/upload/${t}`),
  uploadPhoto: (t: string, file: Blob) => {
    const fd = new FormData();
    fd.append("photo", file, "receipt.jpg");
    return req<Receipt>(`/api/upload/${t}`, { method: "POST", body: fd });
  },
};

export const peso = (n: number) =>
  new Intl.NumberFormat("en-PH", { style: "currency", currency: "PHP" }).format(n);
export const when = (ms: number) =>
  new Date(ms).toLocaleString("en-PH", { dateStyle: "medium", timeStyle: "short" });
