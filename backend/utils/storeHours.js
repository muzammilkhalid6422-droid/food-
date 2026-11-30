export const storeTimeZone = "Asia/Karachi";

const storeClock = new Intl.DateTimeFormat("en-US", {
  timeZone: storeTimeZone, weekday: "short", hour: "2-digit", minute: "2-digit", hourCycle: "h23",
});
const weekdays = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const timePattern = /^([01]\d|2[0-3]):[0-5]\d$/;

export function validStoreHours(hours) {
  return hours === null || (Array.isArray(hours) && hours.length === 7 && hours.every(day =>
    day === null || (day && timePattern.test(day.open) && timePattern.test(day.close) && day.open !== day.close)
  ));
}

export function storeStatus(store, now = new Date()) {
  if (!store || store.status === "Blocked") return { acceptingOrders: false, statusLabel: "Restaurant unavailable" };
  if (store.ordersPaused) return { acceptingOrders: false, statusLabel: "Orders paused" };
  if (store.storeHours?.length === 7) {
    const clock = Object.fromEntries(storeClock.formatToParts(now).map(({ type, value }) => [type, value]));
    const today = weekdays.indexOf(clock.weekday);
    const time = `${clock.hour}:${clock.minute}`;
    const day = store.storeHours[today];
    const previous = store.storeHours[(today + 6) % 7];
    const openToday = day && time >= day.open && (day.close < day.open || time < day.close);
    const openOvernight = previous && previous.close < previous.open && time < previous.close;
    if (!openToday && !openOvernight) return { acceptingOrders: false, statusLabel: "Outside opening hours" };
  }
  return { acceptingOrders: true, statusLabel: "Accepting orders" };
}
