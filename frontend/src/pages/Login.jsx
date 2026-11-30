import { useEffect } from "react";
import { Navigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";

const Login = () => {
  const { user, loading, openAuthModal } = useAuth();

  useEffect(() => {
    if (!loading && !user) openAuthModal("login");
  }, [openAuthModal, loading, user]);

  if (loading) return <p role="status" className="p-10">Checking session...</p>;
  if (user?.isAdmin) return <Navigate to={user.isSuperAdmin ? "/admin" : "/seller"} replace />;
  return <Navigate to="/" replace />;
};

export default Login;
