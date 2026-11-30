import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import axios from "../utils/axiosInstance";
import { useAuth } from "./AuthContext";
import { useFood } from "./FoodContext";
import { showToast } from "../utils/showToast.jsx";
import { cartLinePrice, hasFoodOptions } from "../utils/cartLine";

const CartContext = createContext();

export const CartProvider = ({ children }) => {
  const { user, openAuthModal } = useAuth();
  const { foodItems } = useFood();
  const navigate = useNavigate();
  const [cartItems, setCartItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const currentUser = useRef(user?._id);
  const fetchVersion = useRef(0);
  const pending = useRef(Promise.resolve());
  currentUser.current = user?._id;

  const fetchCartItems = useCallback(async () => {
    const owner = currentUser.current;
    const version = ++fetchVersion.current;
    if (!owner) return;
    setLoading(true);
    try {
      const { data } = await axios.get("/cart");
      if (owner === currentUser.current && version === fetchVersion.current) setCartItems(data.cart || []);
    } catch (error) {
      if (owner === currentUser.current && version === fetchVersion.current) {
        showToast(error.response?.data?.message || "Failed to load cart", "error");
      }
    } finally {
      if (version === fetchVersion.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    setCartItems([]);
    if (user?._id) fetchCartItems();
    else setLoading(false);
    return () => { fetchVersion.current += 1; };
  }, [user?._id, fetchCartItems]);

  const mutateCart = useCallback((request, successMessage, fallbackMessage) => {
    const owner = currentUser.current;
    const task = pending.current.then(async () => {
      if (!owner || owner !== currentUser.current) return false;
      try {
        await request();
        if (owner !== currentUser.current) return false;
        await fetchCartItems();
        if (successMessage) showToast(successMessage, "success");
        return true;
      } catch (error) {
        if (owner === currentUser.current) {
          showToast(error.response?.data?.message || fallbackMessage, "error");
          await fetchCartItems();
        }
        return false;
      }
    });
    pending.current = task;
    return task;
  }, [fetchCartItems]);

  const addToCart = useCallback((food, showMessage = true, selection) => {
    const foodId = food._id || food.id;
    if (!foodId) return Promise.resolve(false);
    const dish = foodItems.find(item => String(item._id) === String(foodId)) || food;
    if (!selection && hasFoodOptions(dish)) {
      navigate(`/food/${foodId}`);
      return Promise.resolve(false);
    }
    if (!user?._id) {
      openAuthModal?.("login");
      showToast("Please sign in to add items to cart", "info");
      return Promise.resolve(false);
    }
    return mutateCart(
      () => axios.post("/cart", { foodId, ...selection }),
      showMessage ? `${food.name || "Item"} added to cart` : "",
      "Failed to add item",
    );
  }, [foodItems, mutateCart, navigate, openAuthModal, user?._id]);

  const removeFromCart = useCallback(line => mutateCart(
    () => axios.delete(`/cart/${encodeURIComponent(line)}`), "", "Remove failed",
  ), [mutateCart]);

  const updateItemQuantity = useCallback((line, quantity, showMessage = false) => mutateCart(
    () => axios.put(`/cart/${encodeURIComponent(line)}`, { quantity }), showMessage ? "Quantity updated" : "", "Update failed",
  ), [mutateCart]);

  const clearCart = useCallback(() => mutateCart(() => axios.delete("/cart"), "Cart cleared", "Failed to clear cart"), [mutateCart]);

  const value = useMemo(() => ({
    cartItems,
    cartCount: cartItems.reduce((total, item) => total + item.quantity, 0),
    totalPrice: cartItems.reduce((total, item) => total + cartLinePrice(item) * item.quantity, 0),
    loading, addToCart, removeFromCart, updateItemQuantity, clearCart, fetchCartItems,
  }), [cartItems, loading, addToCart, removeFromCart, updateItemQuantity, clearCart, fetchCartItems]);

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
};

export const useCart = () => useContext(CartContext);
