import { aggregateStatus, itemStatus } from "./orderFulfillment.js";

export const STORE_TIME_ZONE = "Asia/Karachi";
const dayFormatter = new Intl.DateTimeFormat("en-CA", { timeZone: STORE_TIME_ZONE, year: "numeric", month: "2-digit", day: "2-digit" });
const dayKey = date => dayFormatter.format(new Date(date));
const shiftDay = (day, offset) => new Date(Date.parse(`${day}T00:00:00Z`) + offset * 86400000).toISOString().slice(0, 10);
const cents = value => Math.max(0, Math.round(Number(value || 0) * 100));
const amount = value => Math.round(value) / 100;

// Allocate a shared coupon to line items in whole paisa; every share adds up exactly.
export function itemDiscounts(order) {
  const totals = order.items.map(item => cents(item.price * item.quantity));
  const total = totals.reduce((sum, value) => sum + value, 0);
  const discount = Math.min(cents(order.discount), total);
  if (!total || !discount) return totals.map(() => 0);
  const shares = totals.map(value => Math.floor(discount * value / total));
  let remainder = discount - shares.reduce((sum, value) => sum + value, 0);
  const ranked = totals.map((value, index) => ({ index, remainder: discount * value % total })).sort((a, b) => b.remainder - a.remainder || a.index - b.index);
  for (const entry of ranked) {
    if (!remainder) break;
    shares[entry.index] += 1;
    remainder -= 1;
  }
  return shares;
}

export function buildSellerOverview({ products, orders, sellerId, period = "30", now = new Date() }) {
  const today = dayKey(now);
  const fromDay = period === "all" ? null : shiftDay(today, 1 - Number(period));
  const chartDays = period === "all" ? 14 : Number(period);
  const daily = Array.from({ length: chartDays }, (_, index) => ({ date: shiftDay(today, index + 1 - chartDays), orders: 0, netSales: 0, paidSales: 0 }));
  const dailyMap = new Map(daily.map(day => [day.date, day]));
  const counts = { Confirmed: 0, Preparing: 0, "Out for Delivery": 0, Delivered: 0, Cancelled: 0 };
  const summary = { totalOrders: 0, activeOrders: 0, deliveredOrders: 0, cancelledOrders: 0, failedPaymentOrders: 0, unitsSold: 0, grossSales: 0, discounts: 0, netSales: 0, paidSales: 0, pendingCod: 0, pendingCard: 0, averageOrderValue: 0, customers: 0 };
  const todaySummary = { orders: 0, netSales: 0 };
  const customers = new Set(), popular = new Map();
  const recentOrders = [];
  let salesOrders = 0;

  for (const order of orders) {
    const ownItems = order.items.filter(item => String(item.seller) === String(sellerId));
    if (!ownItems.length) continue;
    const status = order.orderStatus === "Cancelled" ? "Cancelled" : aggregateStatus(ownItems, order.orderStatus);
    counts[status] = (counts[status] || 0) + 1;
    const discounts = itemDiscounts(order);
    let gross = 0, discount = 0, units = 0;
    for (const [index, item] of order.items.entries()) {
      if (String(item.seller) !== String(sellerId) || itemStatus(item, order) === "Cancelled" || status === "Cancelled") continue;
      gross += cents(item.price * item.quantity);
      discount += discounts[index];
      units += item.quantity;
    }
    const net = gross - discount;
    const eligible = status !== "Cancelled" && order.paymentStatus !== "Failed";
    const placed = new Date(order.createdAt);
    if (!Number.isFinite(placed.getTime())) continue;
    const day = dayKey(placed);
    if (day === today) {
      todaySummary.orders += 1;
      if (eligible) todaySummary.netSales += net;
    }
    recentOrders.push({ _id: order._id, createdAt: order.createdAt, customerName: order.deliveryAddress?.fullName || "Customer", orderStatus: status, paymentMethod: order.paymentMethod || "card", paymentStatus: order.paymentStatus, itemsCount: ownItems.reduce((sum, item) => sum + item.quantity, 0), netAmount: amount(net) });
    if (day > today || (fromDay && day < fromDay)) continue;
    summary.totalOrders += 1;
    if (status === "Cancelled") summary.cancelledOrders += 1;
    else if (status === "Delivered") summary.deliveredOrders += 1;
    else summary.activeOrders += 1;
    if (order.paymentStatus === "Failed") summary.failedPaymentOrders += 1;
    if (!eligible) continue;
    salesOrders += 1;
    if (order.user) customers.add(String(order.user));
    summary.unitsSold += units;
    summary.grossSales += gross;
    summary.discounts += discount;
    summary.netSales += net;
    if (order.paymentStatus === "Paid") summary.paidSales += net;
    else if (order.paymentMethod === "cod") summary.pendingCod += net;
    else summary.pendingCard += net;
    const bucket = dailyMap.get(day);
    if (bucket) {
      bucket.orders += 1;
      bucket.netSales += net;
      if (order.paymentStatus === "Paid") bucket.paidSales += net;
    }
    for (const item of ownItems) {
      if (itemStatus(item, order) === "Cancelled") continue;
      const key = String(item.foodId);
      const product = popular.get(key) || { foodId: item.foodId, name: item.name, quantity: 0, grossSales: 0 };
      product.quantity += item.quantity;
      product.grossSales += cents(item.price * item.quantity);
      popular.set(key, product);
    }
  }

  summary.customers = customers.size;
  summary.averageOrderValue = salesOrders ? amount(summary.netSales / salesOrders) : 0;
  for (const key of ["grossSales", "discounts", "netSales", "paidSales", "pendingCod", "pendingCard"]) summary[key] = amount(summary[key]);
  const ownedProducts = products.filter(product => String(product.seller) === String(sellerId));
  const inventory = { dishes: ownedProducts.length, availableDishes: 0, availableUnits: 0, lowStock: 0, outOfStock: 0, retailValue: 0, categories: new Set(ownedProducts.map(product => product.category)).size };
  const stockAlerts = [];
  for (const product of ownedProducts) {
    const stock = Math.max(0, Number(product.stock ?? 10));
    inventory.availableUnits += stock;
    inventory.retailValue += cents(stock * product.price);
    if (stock > 0) inventory.availableDishes += 1;
    if (!stock) inventory.outOfStock += 1;
    else if (stock <= 5) inventory.lowStock += 1;
    if (stock <= 5) stockAlerts.push({ _id: product._id, name: product.name, stock, category: product.category });
  }
  inventory.retailValue = amount(inventory.retailValue);
  stockAlerts.sort((a, b) => a.stock - b.stock || a.name.localeCompare(b.name));
  recentOrders.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  return {
    period, fromDay, toDay: today, timeZone: STORE_TIME_ZONE, generatedAt: now.toISOString(),
    summary, inventory, stockAlerts: stockAlerts.slice(0, 8),
    operations: { ...counts, activeOrders: counts.Confirmed + counts.Preparing + counts["Out for Delivery"] },
    today: { orders: todaySummary.orders, netSales: amount(todaySummary.netSales) },
    dailySales: daily.map(day => ({ ...day, netSales: amount(day.netSales), paidSales: amount(day.paidSales) })),
    topProducts: [...popular.values()].sort((a, b) => b.quantity - a.quantity || b.grossSales - a.grossSales).slice(0, 5).map(product => ({ ...product, grossSales: amount(product.grossSales) })),
    recentOrders: recentOrders.slice(0, 6),
  };
}
