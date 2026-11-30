const usage = new Map();
export function aiRateLimit(req, res, next) {
  const now = Date.now();
  for (const [key, value] of usage) if (value.until <= now) usage.delete(key);
  const key = String(req.user._id);
  const entry = usage.get(key) || { count: 0, until: now + 60000 };
  if (entry.count >= 10) return res.status(429).json({ message: "Please wait a minute before asking again" });
  entry.count += 1;
  usage.set(key, entry);
  next();
}
