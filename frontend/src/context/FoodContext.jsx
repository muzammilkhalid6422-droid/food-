import {
  createContext,
  useContext,
  useEffect,
  useState,
  useCallback,
  useRef,
} from "react";
import { useLocation } from "react-router-dom";

import axios from "../utils/axiosInstance";
import { useAuth } from "./AuthContext";

const FoodContext = createContext();

export const FoodProvider = ({ children }) => {
  const { user, loading: authLoading } = useAuth();
  const { pathname } = useLocation();

  const [foodItems, setFoodItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const fetchVersion = useRef(0);

  /* ================= FETCH FOOD ================= */

  const fetchFoodItems = useCallback(async () => {
    const version = ++fetchVersion.current;
    try {
      setLoading(true);
      setError(null);
      setFoodItems([]);

      const endpoint = user?.isSuperAdmin ? "/admin/products" : user?.isAdmin ? "/admin/seller-products" : "/food";
      const { data } = await axios.get(endpoint);
      if (version !== fetchVersion.current) return;
      if (!Array.isArray(data)) {
        throw new Error("Invalid food response. Check the backend URL.");
      }
      setFoodItems(data);
    } catch (err) {
      if (version === fetchVersion.current) setError(err.response?.data?.message || err.message || "Failed to fetch food items");
    } finally {
      if (version === fetchVersion.current) setLoading(false);
    }
  }, [user?.isAdmin, user?.isSuperAdmin, user?._id]);

  /* ================= ADD FOOD ================= */

const addFoodItem = useCallback(
  async (formData) => {
    if (!user?.isAdmin)
      throw new Error("Only admins can add food items");

    try {
      setLoading(true);

      const { data } = await axios.post("/food", formData);

      // optimistic update
      setFoodItems((prev) => [...prev, data.foodItem]);

      return data.message;
    } catch (err) {
      throw new Error(
        err.response?.data?.message || "Failed to add food item"
      );
    } finally {
      setLoading(false);
    }
  },
  [user]
);

  /* ================= UPDATE FOOD ================= */

 const updateFoodItem = useCallback(
  async (id, formData) => {
    if (!user?.isAdmin)
      throw new Error("Only admins can update food items");

    try {
      setLoading(true);

      const { data } = await axios.put(`/food/${id}`, formData);

      setFoodItems((prev) =>
        prev.map((item) =>
          item._id === id ? data.foodItem : item
        )
      );

      return data.message;
    } catch (err) {
      throw new Error(
        err.response?.data?.message || "Failed to update food item"
      );
    } finally {
      setLoading(false);
    }
  },
  [user]
);

  const updateFoodAvailability = useCallback(async (id, changes) => {
    const { data } = await axios.patch(`/food/${id}/availability`, changes);
    setFoodItems(current => current.map(food => food._id === id ? data.foodItem : food));
  }, []);

  /* ================= DELETE FOOD ================= */

  const deleteFoodItem = useCallback(
    async (id) => {
      if (!user?.isAdmin)
        throw new Error("Only admins can delete food items");

      try {
        setLoading(true);

        await axios.delete(`/food/${id}`);

        setFoodItems((prev) =>
          prev.filter((item) => item._id !== id)
        );
      } catch (err) {
        throw new Error(
          err.response?.data?.message || "Failed to delete food item"
        );
      } finally {
        setLoading(false);
      }
    },
    [user]
  );

  /* ================= INITIAL LOAD ================= */

  useEffect(() => {
    if (!authLoading) fetchFoodItems();
    return () => { fetchVersion.current += 1; };
  }, [fetchFoodItems, authLoading]);

  useEffect(() => {
    if (authLoading || user?.isAdmin || !["/", "/menu"].includes(pathname) && !pathname.startsWith("/food/")) return;
    const refresh = () => fetchFoodItems();
    window.addEventListener("focus", refresh);
    return () => window.removeEventListener("focus", refresh);
  }, [authLoading, fetchFoodItems, pathname, user?.isAdmin]);

  /* ================= PROVIDER ================= */

  return (
    <FoodContext.Provider
      value={{
        foodItems,
        loading,
        error,
        fetchFoodItems,
        addFoodItem,
        updateFoodItem,
        updateFoodAvailability,
        deleteFoodItem,
      }}
    >
      {children}
    </FoodContext.Provider>
  );
};

export const useFood = () => useContext(FoodContext);
