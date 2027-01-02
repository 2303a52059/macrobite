import { useEffect, useState } from "react";

const API_URL = "https://macrobite.onrender.com";

const CATEGORIES = [
  { id: "All", label: "All", icon: "🥗" },
  { id: "High Protein", label: "High Protein", icon: "💪" },
  { id: "Low Calorie", label: "Low Calorie", icon: "🔥" },
  { id: "Bulking", label: "Bulking", icon: "🍱" },
  { id: "Vegan", label: "Vegan", icon: "🥦" },
  { id: "Keto", label: "Keto", icon: "🥑" },
];

const ORDER_STATUSES = [
  "Order Placed",
  "Preparing",
  "Out for Delivery",
  "Delivered",
  "Cancelled",
];

const EMPTY_MEAL = {
  name: "",
  category: "High Protein",
  description: "",
  price: "",
  calories: "",
  protein: "",
  carbs: "",
  fats: "",
  image_emoji: "🥗",
};

export default function App() {
  const [user, setUser] = useState(null);
  const [authMode, setAuthMode] = useState("login"); // login | register
  const [authForm, setAuthForm] = useState({ name: "", email: "", phone: "", password: "" });
  const [authError, setAuthError] = useState("");

  const [meals, setMeals] = useState([]);
  const [selectedCategory, setSelectedCategory] = useState("All");
  const [cart, setCart] = useState([]);
  const [orders, setOrders] = useState([]);
  const [adminOrders, setAdminOrders] = useState([]);
  const [adminStats, setAdminStats] = useState({
    total_revenue: 0,
    total_orders: 0,
    active_orders: 0,
    total_meals: 0,
  });
  const [orderFilter, setOrderFilter] = useState("All");
  const [editingMealId, setEditingMealId] = useState(null);
  const [view, setView] = useState("menu"); // menu | orders | admin
  const [address, setAddress] = useState("");
  const [message, setMessage] = useState("");
  const [newMeal, setNewMeal] = useState(EMPTY_MEAL);

  // Load meals whenever category changes
  useEffect(() => {
    fetchMeals();
  }, [selectedCategory]);

  const fetchMeals = () => {
    const url =
      selectedCategory === "All"
        ? `${API_URL}/meals`
        : `${API_URL}/meals?category=${encodeURIComponent(selectedCategory)}`;
    fetch(url)
      .then((res) => res.json())
      .then((data) => setMeals(Array.isArray(data) ? data : []))
      .catch(() => setMessage("Could not load meals. Make sure backend is running."));
  };

  // Load user orders or admin dashboard when switching views
  useEffect(() => {
    if (!user) return;
    if (view === "orders") fetchOrders();
    if (view === "admin") fetchAdminOrders();
  }, [user, view]);

  const fetchOrders = async () => {
    try {
      const res = await fetch(`${API_URL}/orders/${encodeURIComponent(user.email)}`);
      const data = await res.json();
      setOrders(Array.isArray(data) ? data : []);
    } catch {
      setMessage("Could not load orders.");
    }
  };

  const fetchAdminOrders = async () => {
    try {
      const [ordersRes, statsRes] = await Promise.all([
        fetch(`${API_URL}/admin/orders`),
        fetch(`${API_URL}/admin/stats`),
      ]);
      const ordersData = await ordersRes.json();
      const statsData = await statsRes.json();
      setAdminOrders(Array.isArray(ordersData) ? ordersData : []);
      if (statsData && typeof statsData.total_revenue === "number") {
        setAdminStats(statsData);
      }
    } catch {
      setMessage("Could not load admin dashboard.");
    }
  };

  // --- AUTH ---
  const handleAuthSubmit = async (e) => {
    e.preventDefault();
    setAuthError("");
    const endpoint = authMode === "login" ? "/login" : "/register";
    const payload =
      authMode === "login"
        ? { email: authForm.email, password: authForm.password }
        : authForm;

    try {
      const res = await fetch(`${API_URL}${endpoint}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        setAuthError(data.detail || "Something went wrong.");
        return;
      }
      if (authMode === "register") {
        setAuthMode("login");
        setMessage("Account created! Please log in.");
      } else {
        setUser(data);
        setMessage("");
      }
    } catch {
      setAuthError("Cannot connect to backend server.");
    }
  };

  // --- CART ---
  const addToCart = (meal) => {
    if (meal.is_available === 0) return;
    setCart((prev) => {
      const existing = prev.find((item) => item.id === meal.id);
      if (existing) {
        return prev.map((item) =>
          item.id === meal.id ? { ...item, qty: item.qty + 1 } : item
        );
      }
      return [...prev, { ...meal, qty: 1 }];
    });
  };

  const updateQty = (id, delta) => {
    setCart((prev) =>
      prev
        .map((item) => (item.id === id ? { ...item, qty: item.qty + delta } : item))
        .filter((item) => item.qty > 0)
    );
  };

  const totalPrice = cart.reduce((sum, item) => sum + item.price * item.qty, 0);
  const totalCalories = cart.reduce((sum, item) => sum + item.calories * item.qty, 0);
  const totalProtein = cart.reduce((sum, item) => sum + item.protein * item.qty, 0);

  const placeOrder = async () => {
    if (cart.length === 0) return;
    if (!address.trim()) {
      alert("Please enter your delivery address.");
      return;
    }

    const items_summary = cart.map((i) => `${i.qty}x ${i.name}`).join(", ");
    const res = await fetch(`${API_URL}/orders`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        user_email: user.email,
        items_summary,
        total_price: totalPrice,
        total_calories: totalCalories,
        total_protein: totalProtein,
        address,
      }),
    });

    if (res.ok) {
      setCart([]);
      setAddress("");
      setView("orders");
      setMessage("Order placed! Your healthy meal is on the way.");
    }
  };

  // --- ADMIN ACTIONS ---
  const updateOrderStatus = async (orderId, newStatus) => {
    const res = await fetch(`${API_URL}/orders/${orderId}/status`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: newStatus }),
    });
    if (res.ok) {
      setMessage(`Order #${orderId} updated to "${newStatus}"`);
      fetchAdminOrders();
    }
  };

  const handleAddOrUpdateMeal = async (e) => {
    e.preventDefault();
    const payload = {
      ...newMeal,
      price: Number(newMeal.price),
      calories: Number(newMeal.calories),
      protein: Number(newMeal.protein),
      carbs: Number(newMeal.carbs),
      fats: Number(newMeal.fats),
    };
    const url = editingMealId
      ? `${API_URL}/admin/meals/${editingMealId}`
      : `${API_URL}/admin/meals`;
    const method = editingMealId ? "PATCH" : "POST";

    const res = await fetch(url, {
      method,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    if (res.ok) {
      setMessage(
        editingMealId
          ? `Updated "${newMeal.name}"!`
          : `Added "${newMeal.name}" to the menu!`
      );
      setEditingMealId(null);
      setNewMeal(EMPTY_MEAL);
      fetchMeals();
      fetchAdminOrders();
    }
  };

  const handleToggleAvailability = async (meal) => {
    const nextVal = meal.is_available === 0 ? 1 : 0;
    const res = await fetch(`${API_URL}/admin/meals/${meal.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ is_available: nextVal }),
    });
    if (res.ok) {
      setMessage(`"${meal.name}" marked as ${nextVal ? "In Stock" : "Sold Out"}.`);
      fetchMeals();
    }
  };

  const handleDeleteMeal = async (meal) => {
    if (!window.confirm(`Delete "${meal.name}" from the menu?`)) return;
    const res = await fetch(`${API_URL}/admin/meals/${meal.id}`, { method: "DELETE" });
    if (res.ok) {
      setMessage(`Deleted "${meal.name}".`);
      fetchMeals();
      fetchAdminOrders();
    }
  };

  const startEditMeal = (meal) => {
    setEditingMealId(meal.id);
    setNewMeal({
      name: meal.name,
      category: meal.category,
      description: meal.description,
      price: meal.price,
      calories: meal.calories,
      protein: meal.protein,
      carbs: meal.carbs,
      fats: meal.fats,
      image_emoji: meal.image_emoji,
    });
  };

  // --- LOGIN / REGISTER SCREEN ---
  if (!user) {
    return (
      <div style={{ display: "flex", minHeight: "100vh", flexWrap: "wrap" }}>
        {/* Left Brand Panel */}
        <div
          style={{
            flex: "1 1 380px",
            background: "linear-gradient(145deg, #064e3b 0%, #059669 60%, #10b981 100%)",
            color: "#ffffff",
            padding: "48px 42px",
            display: "flex",
            flexDirection: "column",
            justifyContent: "space-between",
          }}
        >
          <div style={{ fontSize: "24px", fontWeight: "800", letterSpacing: "-0.02em" }}>
            🥗 MACROBITE
          </div>
          <div style={{ maxWidth: "420px", margin: "24px 0" }}>
            <img
              src="/login-hero.png"
              alt="MacroBite Healthy Meals"
              style={{
                width: "100%",
                maxHeight: "300px",
                objectFit: "contain",
                borderRadius: "16px",
                marginBottom: "20px",
                display: "block",
              }}
            />
            <h1 style={{ fontSize: "34px", lineHeight: 1.15, fontWeight: "800", margin: "0 0 12px" }}>
              Fuel your fitness, delivered fresh.
            </h1>
            <p style={{ fontSize: "14px", lineHeight: 1.6, color: "rgba(255,255,255,0.88)", margin: 0 }}>
              Order macro-tracked, high-protein, gym-friendly meals tailored to your
              goal—no junk food, just clean fuel.
            </p>
            <div style={{ display: "flex", gap: "18px", marginTop: "20px", fontSize: "13px", color: "#d1fae5" }}>
              <span>✓ Exact Macros</span>
              <span>✓ High Protein</span>
              <span>✓ Fast Delivery</span>
            </div>
          </div>
          <div style={{ fontSize: "12px", color: "rgba(255,255,255,0.7)" }}>
            MacroBite © 2026
          </div>
        </div>

        {/* Right Form Panel */}
        <div
          style={{
            flex: "1 1 380px",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: "40px 24px",
            background: "#ffffff",
          }}
        >
          <div style={{ width: "100%", maxWidth: "380px" }}>
            <h2 style={{ fontSize: "26px", fontWeight: "800", margin: "0 0 6px" }}>
              {authMode === "login" ? "Welcome back" : "Create account"}
            </h2>
            <p style={{ color: "#64748b", fontSize: "14px", margin: "0 0 24px" }}>
              {authMode === "login"
                ? "Sign in to order your daily macros."
                : "Join MacroBite and hit your protein goals."}
            </p>

            {authError && (
              <div style={{ background: "#fee2e2", color: "#b91c1c", padding: "10px 12px", borderRadius: "8px", fontSize: "13px", marginBottom: "16px" }}>
                {authError}
              </div>
            )}
            {message && (
              <div style={{ background: "#d1fae5", color: "#065f46", padding: "10px 12px", borderRadius: "8px", fontSize: "13px", marginBottom: "16px" }}>
                {message}
              </div>
            )}

            <form onSubmit={handleAuthSubmit} style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
              {authMode === "register" && (
                <>
                  <input
                    required
                    placeholder="Full Name"
                    value={authForm.name}
                    onChange={(e) => setAuthForm({ ...authForm, name: e.target.value })}
                    style={inputStyle}
                  />
                  <input
                    required
                    placeholder="Phone Number"
                    value={authForm.phone}
                    onChange={(e) => setAuthForm({ ...authForm, phone: e.target.value })}
                    style={inputStyle}
                  />
                </>
              )}
              <input
                required
                type="email"
                placeholder="Email Address"
                value={authForm.email}
                onChange={(e) => setAuthForm({ ...authForm, email: e.target.value })}
                style={inputStyle}
              />
              <input
                required
                type="password"
                placeholder="Password"
                value={authForm.password}
                onChange={(e) => setAuthForm({ ...authForm, password: e.target.value })}
                style={inputStyle}
              />
              <button type="submit" style={primaryBtnStyle}>
                {authMode === "login" ? "Sign In" : "Create Account"}
              </button>
            </form>

            <p style={{ textAlign: "center", fontSize: "13px", color: "#64748b", marginTop: "20px" }}>
              {authMode === "login" ? "New to MacroBite?" : "Already have an account?"}{" "}
              <span
                onClick={() => {
                  setAuthMode(authMode === "login" ? "register" : "login");
                  setAuthError("");
                  setMessage("");
                }}
                style={{ color: "#059669", fontWeight: "700", cursor: "pointer" }}
              >
                {authMode === "login" ? "Sign up" : "Log in"}
              </span>
            </p>
          </div>
        </div>
      </div>
    );
  }

  // --- MAIN APP ---
  return (
    <div style={{ minHeight: "100vh", background: "#f8fafc" }}>
      {/* Navbar */}
      <header
        style={{
          background: "#ffffff",
          borderBottom: "1px solid #e2e8f0",
          padding: "14px 28px",
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          position: "sticky",
          top: 0,
          zIndex: 10,
          flexWrap: "wrap",
          gap: "12px",
        }}
      >
        <div style={{ fontSize: "20px", fontWeight: "800", color: "#065f46" }}>
          🥗 MACROBITE
        </div>
        <div style={{ display: "flex", gap: "8px", alignItems: "center", flexWrap: "wrap" }}>
          <button
            onClick={() => setView("menu")}
            style={view === "menu" ? navActiveBtn : navBtn}
          >
            Menu
          </button>
          <button
            onClick={() => setView("orders")}
            style={view === "orders" ? navActiveBtn : navBtn}
          >
            My Orders
          </button>
          <button
            onClick={() => setView("admin")}
            style={view === "admin" ? navActiveBtn : navBtn}
          >
            Kitchen Admin
          </button>
          <span style={{ fontSize: "13px", color: "#475569", marginLeft: "8px" }}>
            Hi, <b>{user.name}</b>
          </span>
          <button
            onClick={() => {
              setUser(null);
              setCart([]);
              setView("menu");
            }}
            style={{
              background: "#f1f5f9",
              border: "none",
              padding: "8px 14px",
              borderRadius: "8px",
              fontSize: "13px",
              fontWeight: "600",
              color: "#334155",
            }}
          >
            Logout
          </button>
        </div>
      </header>

      <main style={{ maxWidth: "1200px", margin: "0 auto", padding: "28px 20px" }}>
        {message && (
          <div style={{ background: "#d1fae5", color: "#065f46", padding: "12px 16px", borderRadius: "10px", marginBottom: "20px", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <span>{message}</span>
            <button onClick={() => setMessage("")} style={{ background: "none", border: "none", fontWeight: "700", color: "#065f46" }}>✕</button>
          </div>
        )}

        {view === "menu" && (
          <div style={{ display: "grid", gridTemplateColumns: "1fr 340px", gap: "24px", alignItems: "start" }}>
            {/* Left: Categories + Meal Cards */}
            <div>
              <h1 style={{ fontSize: "26px", fontWeight: "800", margin: "0 0 6px" }}>
                Healthy Menu
              </h1>
              <p style={{ color: "#64748b", fontSize: "14px", margin: "0 0 18px" }}>
                Filter meals by your fitness goal and track your macros automatically.
              </p>

              {/* Category Icon Tab Bar */}
              <div
                style={{
                  display: "flex",
                  gap: "28px",
                  overflowX: "auto",
                  borderBottom: "1px solid #e2e8f0",
                  marginBottom: "24px",
                  background: "#ffffff",
                  padding: "0 16px",
                  borderRadius: "12px 12px 0 0",
                }}
              >
                {CATEGORIES.map((cat) => {
                  const isActive = selectedCategory === cat.id;
                  return (
                    <button
                      key={cat.id}
                      onClick={() => setSelectedCategory(cat.id)}
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: "8px",
                        padding: "14px 4px",
                        background: "none",
                        border: "none",
                        borderBottom: isActive ? "3px solid #059669" : "3px solid transparent",
                        color: isActive ? "#059669" : "#475569",
                        fontSize: "15px",
                        fontWeight: isActive ? "700" : "500",
                        whiteSpace: "nowrap",
                        transition: "all 0.2s ease",
                      }}
                    >
                      <span style={{ fontSize: "18px" }}>{cat.icon}</span>
                      <span>{cat.label}</span>
                    </button>
                  );
                })}
              </div>

              {/* Meals Grid */}
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(260px, 1fr))", gap: "18px" }}>
                {meals.map((meal) => {
                  const soldOut = meal.is_available === 0;
                  return (
                    <div
                      key={meal.id}
                      style={{
                        background: "#ffffff",
                        borderRadius: "16px",
                        padding: "18px",
                        border: "1px solid #e2e8f0",
                        display: "flex",
                        flexDirection: "column",
                        justifyContent: "space-between",
                        opacity: soldOut ? 0.65 : 1,
                      }}
                    >
                      <div>
                        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "10px" }}>
                          <span style={{ fontSize: "34px" }}>{meal.image_emoji}</span>
                          <span style={{ background: soldOut ? "#fee2e2" : "#ecfdf5", color: soldOut ? "#b91c1c" : "#059669", fontSize: "11px", fontWeight: "700", padding: "4px 10px", borderRadius: "999px" }}>
                            {soldOut ? "Sold Out" : meal.category}
                          </span>
                        </div>
                        <h3 style={{ fontSize: "16px", fontWeight: "700", margin: "0 0 6px" }}>{meal.name}</h3>
                        <p style={{ fontSize: "13px", color: "#64748b", margin: "0 0 14px", lineHeight: 1.45 }}>
                          {meal.description}
                        </p>

                        {/* Macro Badges */}
                        <div style={{ display: "flex", gap: "6px", flexWrap: "wrap", marginBottom: "16px" }}>
                          <span style={macroBadge}>{meal.calories} kcal</span>
                          <span style={{ ...macroBadge, background: "#dbeafe", color: "#1d4ed8" }}>P: {meal.protein}g</span>
                          <span style={macroBadge}>C: {meal.carbs}g</span>
                          <span style={macroBadge}>F: {meal.fats}g</span>
                        </div>
                      </div>

                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", borderTop: "1px solid #f1f5f9", paddingTop: "12px" }}>
                        <span style={{ fontSize: "18px", fontWeight: "800" }}>₹{meal.price}</span>
                        <button
                          disabled={soldOut}
                          onClick={() => addToCart(meal)}
                          style={{
                            background: soldOut ? "#cbd5e1" : "#0f172a",
                            color: "#ffffff",
                            border: "none",
                            padding: "8px 16px",
                            borderRadius: "8px",
                            fontSize: "13px",
                            fontWeight: "600",
                            cursor: soldOut ? "not-allowed" : "pointer",
                          }}
                        >
                          {soldOut ? "Sold Out" : "+ Add"}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Right: Cart & Live Macro Tracker */}
            <div
              style={{
                background: "#ffffff",
                borderRadius: "16px",
                padding: "20px",
                border: "1px solid #e2e8f0",
                position: "sticky",
                top: "80px",
              }}
            >
              <h2 style={{ fontSize: "18px", fontWeight: "800", margin: "0 0 14px" }}>
                Your Macro Cart ({cart.reduce((s, i) => s + i.qty, 0)})
              </h2>

              {cart.length === 0 ? (
                <p style={{ color: "#64748b", fontSize: "13px", margin: "20px 0" }}>
                  Add healthy meals to calculate your total protein and calories.
                </p>
              ) : (
                <>
                  <div style={{ display: "flex", flexDirection: "column", gap: "12px", marginBottom: "16px" }}>
                    {cart.map((item) => (
                      <div key={item.id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: "13px" }}>
                        <div>
                          <div style={{ fontWeight: "600" }}>{item.name}</div>
                          <div style={{ color: "#64748b", fontSize: "12px" }}>
                            ₹{item.price * item.qty} • {item.protein * item.qty}g protein
                          </div>
                        </div>
                        <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                          <button onClick={() => updateQty(item.id, -1)} style={qtyBtn}>-</button>
                          <span style={{ fontWeight: "700" }}>{item.qty}</span>
                          <button onClick={() => updateQty(item.id, 1)} style={qtyBtn}>+</button>
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* Live Macro Summary */}
                  <div style={{ background: "#ecfdf5", borderRadius: "12px", padding: "12px", marginBottom: "16px" }}>
                    <div style={{ fontSize: "12px", fontWeight: "700", color: "#065f46", marginBottom: "6px" }}>
                      TOTAL ORDER MACROS
                    </div>
                    <div style={{ display: "flex", justifyContent: "space-between", fontSize: "14px", fontWeight: "800", color: "#047857" }}>
                      <span>🔥 {totalCalories} kcal</span>
                      <span>💪 {totalProtein}g Protein</span>
                    </div>
                  </div>

                  <textarea
                    placeholder="Enter delivery address..."
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                    rows={2}
                    style={{ ...inputStyle, width: "100%", marginBottom: "12px", resize: "none" }}
                  />

                  <div style={{ display: "flex", justifyContent: "space-between", fontSize: "16px", fontWeight: "800", marginBottom: "12px" }}>
                    <span>Total</span>
                    <span>₹{totalPrice}</span>
                  </div>

                  <button onClick={placeOrder} style={{ ...primaryBtnStyle, width: "100%" }}>
                    Place Order
                  </button>
                </>
              )}
            </div>
          </div>
        )}

        {view === "orders" && (
          <div>
            <h1 style={{ fontSize: "26px", fontWeight: "800", margin: "0 0 18px" }}>
              My Orders
            </h1>
            {orders.length === 0 ? (
              <p style={{ color: "#64748b" }}>You haven't placed any orders yet.</p>
            ) : (
              <div style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
                {orders.map((order) => (
                  <div
                    key={order.id}
                    style={{
                      background: "#ffffff",
                      border: "1px solid #e2e8f0",
                      borderRadius: "14px",
                      padding: "18px 20px",
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      flexWrap: "wrap",
                      gap: "12px",
                    }}
                  >
                    <div>
                      <div style={{ fontSize: "15px", fontWeight: "700", marginBottom: "4px" }}>
                        Order #{order.id} — {order.items_summary}
                      </div>
                      <div style={{ fontSize: "13px", color: "#64748b" }}>
                        📍 {order.address} • 🔥 {order.total_calories} kcal • 💪 {order.total_protein}g protein
                      </div>
                    </div>
                    <div style={{ textAlign: "right" }}>
                      <div style={{ fontSize: "16px", fontWeight: "800", marginBottom: "4px" }}>
                        ₹{order.total_price}
                      </div>
                      <span style={{ background: "#d1fae5", color: "#065f46", padding: "4px 12px", borderRadius: "999px", fontSize: "12px", fontWeight: "700" }}>
                        {order.status}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {view === "admin" && (
          <div>
            {/* Stats Cards */}
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: "14px", marginBottom: "24px" }}>
              {[
                { label: "Total Revenue", value: `₹${adminStats.total_revenue}` },
                { label: "Active Orders", value: adminStats.active_orders },
                { label: "Total Orders", value: adminStats.total_orders },
                { label: "Menu Items", value: adminStats.total_meals },
              ].map((stat) => (
                <div key={stat.label} style={{ background: "#ffffff", border: "1px solid #e2e8f0", borderRadius: "14px", padding: "16px 18px" }}>
                  <div style={{ fontSize: "12px", color: "#64748b", fontWeight: "600" }}>{stat.label}</div>
                  <div style={{ fontSize: "24px", fontWeight: "800", color: "#065f46", marginTop: "4px" }}>{stat.value}</div>
                </div>
              ))}
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "1fr 360px", gap: "24px", alignItems: "start" }}>
              {/* Left: Orders + Menu Management */}
              <div style={{ display: "flex", flexDirection: "column", gap: "28px" }}>
                {/* Orders Section */}
                <div>
                  <h1 style={{ fontSize: "24px", fontWeight: "800", margin: "0 0 10px" }}>
                    Kitchen Orders ({adminOrders.length})
                  </h1>
                  <div style={{ display: "flex", gap: "8px", flexWrap: "wrap", marginBottom: "14px" }}>
                    {["All", ...ORDER_STATUSES].map((st) => (
                      <button
                        key={st}
                        onClick={() => setOrderFilter(st)}
                        style={{
                          padding: "6px 12px",
                          borderRadius: "999px",
                          border: orderFilter === st ? "none" : "1px solid #cbd5e1",
                          background: orderFilter === st ? "#059669" : "#ffffff",
                          color: orderFilter === st ? "#ffffff" : "#334155",
                          fontSize: "12px",
                          fontWeight: "600",
                        }}
                      >
                        {st}
                      </button>
                    ))}
                  </div>

                  {adminOrders.filter((o) => orderFilter === "All" || o.status === orderFilter).length === 0 ? (
                    <p style={{ color: "#64748b", fontSize: "14px" }}>No orders in this status.</p>
                  ) : (
                    <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
                      {adminOrders
                        .filter((o) => orderFilter === "All" || o.status === orderFilter)
                        .map((order) => (
                          <div
                            key={order.id}
                            style={{
                              background: "#ffffff",
                              border: "1px solid #e2e8f0",
                              borderRadius: "14px",
                              padding: "16px 18px",
                              display: "flex",
                              justifyContent: "space-between",
                              alignItems: "center",
                              flexWrap: "wrap",
                              gap: "12px",
                            }}
                          >
                            <div>
                              <div style={{ fontSize: "15px", fontWeight: "700" }}>
                                #{order.id} — {order.items_summary}
                              </div>
                              <div style={{ fontSize: "12px", color: "#64748b", marginTop: "4px" }}>
                                👤 {order.user_email} • 📍 {order.address} • ₹{order.total_price}
                              </div>
                            </div>
                            <select
                              value={order.status}
                              onChange={(e) => updateOrderStatus(order.id, e.target.value)}
                              style={{
                                padding: "8px 12px",
                                borderRadius: "8px",
                                border: "1px solid #cbd5e1",
                                fontSize: "13px",
                                fontWeight: "600",
                                background: "#f8fafc",
                              }}
                            >
                              {ORDER_STATUSES.map((st) => (
                                <option key={st} value={st}>{st}</option>
                              ))}
                            </select>
                          </div>
                        ))}
                    </div>
                  )}
                </div>

                {/* Manage Existing Meals */}
                <div>
                  <h2 style={{ fontSize: "20px", fontWeight: "800", margin: "0 0 12px" }}>
                    Manage Menu ({meals.length})
                  </h2>
                  <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
                    {meals.map((meal) => {
                      const inStock = meal.is_available !== 0;
                      return (
                        <div
                          key={meal.id}
                          style={{
                            background: "#ffffff",
                            border: "1px solid #e2e8f0",
                            borderRadius: "12px",
                            padding: "12px 16px",
                            display: "flex",
                            justifyContent: "space-between",
                            alignItems: "center",
                            flexWrap: "wrap",
                            gap: "10px",
                            opacity: inStock ? 1 : 0.65,
                          }}
                        >
                          <div>
                            <div style={{ fontSize: "14px", fontWeight: "700" }}>
                              {meal.image_emoji} {meal.name} — ₹{meal.price}
                            </div>
                            <div style={{ fontSize: "12px", color: "#64748b" }}>
                              {meal.category} • {meal.calories} kcal • {meal.protein}g P
                            </div>
                          </div>
                          <div style={{ display: "flex", gap: "6px" }}>
                            <button
                              onClick={() => handleToggleAvailability(meal)}
                              style={{
                                background: inStock ? "#ecfdf5" : "#fee2e2",
                                color: inStock ? "#059669" : "#b91c1c",
                                border: "none",
                                padding: "6px 10px",
                                borderRadius: "6px",
                                fontSize: "12px",
                                fontWeight: "700",
                              }}
                            >
                              {inStock ? "In Stock" : "Sold Out"}
                            </button>
                            <button
                              onClick={() => startEditMeal(meal)}
                              style={{ background: "#f1f5f9", border: "none", padding: "6px 10px", borderRadius: "6px", fontSize: "12px", fontWeight: "600" }}
                            >
                              Edit
                            </button>
                            <button
                              onClick={() => handleDeleteMeal(meal)}
                              style={{ background: "#fee2e2", color: "#b91c1c", border: "none", padding: "6px 10px", borderRadius: "6px", fontSize: "12px", fontWeight: "600" }}
                            >
                              Delete
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Right: Add / Edit Meal Form */}
              <div style={{ background: "#ffffff", borderRadius: "16px", padding: "20px", border: "1px solid #e2e8f0", position: "sticky", top: "80px" }}>
                <h2 style={{ fontSize: "18px", fontWeight: "800", margin: "0 0 14px" }}>
                  {editingMealId ? "Edit Meal" : "Add New Healthy Meal"}
                </h2>
                <form onSubmit={handleAddOrUpdateMeal} style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
                  <input required placeholder="Meal Name" value={newMeal.name} onChange={(e) => setNewMeal({ ...newMeal, name: e.target.value })} style={inputStyle} />
                  <select value={newMeal.category} onChange={(e) => setNewMeal({ ...newMeal, category: e.target.value })} style={inputStyle}>
                    {CATEGORIES.filter((c) => c.id !== "All").map((cat) => (
                      <option key={cat.id} value={cat.id}>{cat.label}</option>
                    ))}
                  </select>
                  <textarea required placeholder="Short description..." value={newMeal.description} onChange={(e) => setNewMeal({ ...newMeal, description: e.target.value })} rows={2} style={{ ...inputStyle, resize: "none" }} />
                  <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "10px" }}>
                    <input required type="number" placeholder="Price (₹)" value={newMeal.price} onChange={(e) => setNewMeal({ ...newMeal, price: e.target.value })} style={inputStyle} />
                    <input placeholder="Emoji (e.g. 🐟)" value={newMeal.image_emoji} onChange={(e) => setNewMeal({ ...newMeal, image_emoji: e.target.value })} style={inputStyle} />
                  </div>
                  <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "10px" }}>
                    <input required type="number" placeholder="Calories" value={newMeal.calories} onChange={(e) => setNewMeal({ ...newMeal, calories: e.target.value })} style={inputStyle} />
                    <input required type="number" placeholder="Protein (g)" value={newMeal.protein} onChange={(e) => setNewMeal({ ...newMeal, protein: e.target.value })} style={inputStyle} />
                    <input required type="number" placeholder="Carbs (g)" value={newMeal.carbs} onChange={(e) => setNewMeal({ ...newMeal, carbs: e.target.value })} style={inputStyle} />
                    <input required type="number" placeholder="Fats (g)" value={newMeal.fats} onChange={(e) => setNewMeal({ ...newMeal, fats: e.target.value })} style={inputStyle} />
                  </div>
                  <button type="submit" style={{ ...primaryBtnStyle, marginTop: "6px" }}>
                    {editingMealId ? "Save Changes" : "+ Add Meal to Menu"}
                  </button>
                  {editingMealId && (
                    <button
                      type="button"
                      onClick={() => {
                        setEditingMealId(null);
                        setNewMeal(EMPTY_MEAL);
                      }}
                      style={{ background: "#f1f5f9", border: "none", padding: "10px", borderRadius: "10px", fontSize: "13px", fontWeight: "600" }}
                    >
                      Cancel Edit
                    </button>
                  )}
                </form>
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}

// --- Styles ---
const inputStyle = {
  padding: "11px 14px",
  borderRadius: "10px",
  border: "1px solid #cbd5e1",
  fontSize: "14px",
  outline: "none",
};

const primaryBtnStyle = {
  background: "#059669",
  color: "#ffffff",
  border: "none",
  padding: "12px 18px",
  borderRadius: "10px",
  fontSize: "14px",
  fontWeight: "700",
};

const navBtn = {
  background: "none",
  border: "none",
  padding: "8px 14px",
  borderRadius: "8px",
  fontSize: "14px",
  fontWeight: "600",
  color: "#475569",
};

const navActiveBtn = {
  ...navBtn,
  background: "#ecfdf5",
  color: "#059669",
};

const macroBadge = {
  background: "#f1f5f9",
  color: "#334155",
  fontSize: "11px",
  fontWeight: "600",
  padding: "4px 8px",
  borderRadius: "6px",
};

const qtyBtn = {
  width: "24px",
  height: "24px",
  borderRadius: "6px",
  border: "1px solid #cbd5e1",
  background: "#ffffff",
  fontWeight: "700",
};