import { Navigate, Outlet, useLocation } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import Navbar from "./Navbar";
import Footer from "./Footer";
import HelpDesk from "./HelpDesk";

const Layout = () => {
  const location = useLocation();
  const { user, loading } = useAuth();

  if (loading) return <p role="status" className="p-10 text-center">Loading workspace...</p>;
  if (user?.isAdmin && !user.isSuperAdmin) {
    return <Navigate to={location.pathname === "/food-management" ? "/seller/menu" : "/seller"} replace />;
  }

  const noPaddingRoutes = ["/", "/book-table", "/reservations"];
  const isNoPadding = noPaddingRoutes.includes(location.pathname) || location.pathname.startsWith("/food/");

  return (
    <div className="min-h-screen w-full max-w-full overflow-x-hidden bg-[#fdfbf7] text-text-light dark:bg-[#09090d] dark:text-text-dark transition-colors duration-200">
      <Navbar isDrawerMode={false} onNavigate={() => { }} />

      <main
        className={`w-full max-w-full overflow-x-hidden ${isNoPadding ? "pt-0" : "pt-16 px-4 pb-4"}`}
      >
        <Outlet />
      </main>

      <Footer />
      {!user?.isAdmin && <HelpDesk key={user?._id || "guest"} />}
    </div>
  );
};

export default Layout;
