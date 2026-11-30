import { Navigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";

export default function SuperAdminRoute({ children }) {
  const { user, loading } = useAuth();
  if (loading) return <p role="status" className="p-10">Checking access...</p>;
  return user?.isSuperAdmin ? children : <Navigate to="/admin-dashboard" replace />;
}
