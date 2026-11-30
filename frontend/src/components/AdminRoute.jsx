import { Navigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";

const AdminRoute = ({ children }) => {
  const { user, loading } = useAuth();
  if (loading) return <p role="status" className="p-10">Checking access...</p>;

  return user && user.isAdmin ? children : <Navigate to="/" />;
};

export default AdminRoute;
