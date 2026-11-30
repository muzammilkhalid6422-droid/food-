import User from "../models/User.js";

export const localAdminEmail = "admin@localhost";
export const localAdminEnabled = () =>
  process.env.npm_lifecycle_event === "dev" && process.env.NODE_ENV !== "production";

export async function ensureLocalAdmin() {
  if (!localAdminEnabled()) return;
  const existing = await User.findOne({ email: localAdminEmail });
  if (existing) return;
  await User.create({
    name: "Local Super Admin",
    email: localAdminEmail,
    password: "admin",
    isAdmin: true,
    isSuperAdmin: true,
    isLocalAdmin: true,
  });
  console.log("Local Super Admin available at /admin (development only).");
}
