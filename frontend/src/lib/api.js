/** Same-origin REST client. The JWT lives in localStorage; the Gemini key never does. */
const TOKEN = "tt_token";

export const getToken = () => { try { return localStorage.getItem(TOKEN); } catch { return null; } };
export const setToken = (t) => { try { t ? localStorage.setItem(TOKEN, t) : localStorage.removeItem(TOKEN); } catch {} };

export async function api(path, { method, json, form } = {}) {
  const headers = {};
  const token = getToken();
  if (token) headers.Authorization = `Bearer ${token}`;
  if (json) headers["Content-Type"] = "application/json";
  const res = await fetch(`/api${path}`, {
    method: method || (json || form ? "POST" : "GET"),
    headers,
    body: json ? JSON.stringify(json) : form,
  });
  if (res.status === 204) return null;
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (res.status === 401 && token) { setToken(null); window.location.assign("/login"); }
    const error = new Error(data.detail || "Something went wrong. Please try again.");
    error.status = res.status;
    throw error;
  }
  return data;
}

export function formData(fields) {
  const form = new FormData();
  for (const [key, value] of Object.entries(fields)) {
    if (value instanceof Blob) form.append(key, value, "speech");
    else if (value) form.append(key, value);
  }
  return form;
}
