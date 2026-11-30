import { useEffect, useState } from "react";
import api from "../utils/axiosInstance";

const days = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const defaultDay = { open: "09:00", close: "22:00" };
const defaultHours = () => days.map(() => ({ ...defaultDay }));

export default function SellerSettings() {
  const [settings, setSettings] = useState(null);
  const [hours, setHours] = useState(defaultHours);
  const [restricted, setRestricted] = useState(false);
  const [paused, setPaused] = useState(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    api.get("/admin/seller-settings", { signal: controller.signal }).then(({ data }) => {
      setSettings(data);
      setPaused(data.ordersPaused);
      setRestricted(Boolean(data.storeHours));
      setHours(data.storeHours || defaultHours());
      setError("");
    }).catch(error => {
      if (!controller.signal.aborted) setError(error.response?.data?.message || "Unable to load restaurant settings.");
    });
    return () => controller.abort();
  }, [retry]);

  async function save(event) {
    event.preventDefault();
    setSaving(true);
    setError("");
    setMessage("");
    try {
      const { data } = await api.put("/admin/seller-settings", { ordersPaused: paused, storeHours: restricted ? hours : null });
      setSettings(data);
      setMessage("Restaurant settings saved.");
    } catch (error) {
      setError(error.response?.data?.message || "Unable to save restaurant settings.");
    } finally {
      setSaving(false);
    }
  }

  function changeDay(index, day) {
    setHours(current => current.map((value, i) => i === index ? day : value));
  }

  return (
    <section className="max-w-3xl space-y-5">
      <header>
        <h1 className="text-2xl font-bold">Restaurant settings</h1>
        {settings && <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">{settings.statusLabel}</p>}
      </header>
      {error && <p role="alert" className="text-sm text-red-600 dark:text-red-400">{error}{!settings && <button type="button" className="ml-3 underline" onClick={() => setRetry(value => value + 1)}>Retry</button>}</p>}
      {!settings && !error && <p role="status">Loading settings...</p>}
      {settings && (
        <form onSubmit={save} className="space-y-5 rounded-2xl border bg-white p-4 dark:border-slate-800 dark:bg-slate-900 sm:p-6">
          <fieldset disabled={saving} className="space-y-5">
            <label className="flex items-start gap-3">
              <input type="checkbox" className="mt-1 accent-orange-600" checked={paused} onChange={event => setPaused(event.target.checked)} />
              <span><span className="block font-semibold">Pause new orders</span><span className="text-sm text-slate-500 dark:text-slate-400">Continue preparing existing orders while the restaurant is paused.</span></span>
            </label>
            <label className="flex items-center gap-3 border-t pt-5 dark:border-slate-700">
              <input type="checkbox" className="accent-orange-600" checked={restricted} onChange={event => setRestricted(event.target.checked)} />
              <span className="font-semibold">Set weekly opening hours</span>
            </label>
            {restricted && (
              <div className="space-y-2">
                <p className="pb-2 text-sm text-slate-500 dark:text-slate-400">Pakistan time. A closing time earlier than opening continues into the next day.</p>
                {days.map((label, index) => {
                  const day = hours[index];
                  return (
                    <div key={label} className="flex flex-wrap items-center gap-3 rounded-lg bg-slate-50 p-2 dark:bg-slate-800">
                      <label className="flex w-32 items-center gap-2 text-sm font-medium">
                        <input aria-label={`Open on ${label}`} type="checkbox" className="accent-orange-600" checked={Boolean(day)}
                          onChange={event => changeDay(index, event.target.checked ? { ...defaultDay } : null)} />
                        {label}
                      </label>
                      {day ? (
                        <div className="flex flex-wrap items-center gap-2 text-sm">
                          <input required type="time" aria-label={`${label} opening time`} value={day.open}
                            onChange={event => changeDay(index, { ...day, open: event.target.value })} className="rounded-md border bg-transparent p-1.5" />
                          <span>to</span>
                          <input required type="time" aria-label={`${label} closing time`} value={day.close}
                            onChange={event => changeDay(index, { ...day, close: event.target.value })} className="rounded-md border bg-transparent p-1.5" />
                        </div>
                      ) : <span className="text-sm text-slate-500 dark:text-slate-400">Closed</span>}
                    </div>
                  );
                })}
              </div>
            )}
          </fieldset>
          <div className="flex flex-wrap items-center gap-3">
            <button type="submit" disabled={saving} className="rounded-xl bg-orange-600 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50">{saving ? "Saving..." : "Save settings"}</button>
            {message && <p role="status" className="text-sm text-emerald-700 dark:text-emerald-400">{message}</p>}
          </div>
        </form>
      )}
    </section>
  );
}
