export const fulfillmentStatuses = ["Confirmed", "Preparing", "Out for Delivery", "Delivered"];
export const placedOrders = { $or: [{ paymentIntentId: { $exists: false } }, { paymentStatus: "Paid" }] };

export function itemStatus(item, order) {
  return item.fulfillmentStatus || order.orderStatus || "Confirmed";
}

// A mixed-seller order advances only as far as its least advanced kitchen.
export function aggregateStatus(items, fallback = "Confirmed") {
  const statuses = items.map(item => item.fulfillmentStatus || fallback);
  if (statuses.length && statuses.every(status => status === "Cancelled")) return "Cancelled";
  const active = statuses.filter(status => status !== "Cancelled");
  return fulfillmentStatuses.find(status => active.includes(status)) || fallback;
}

export function sellerOrderView(order, sellerId) {
  const items = order.items.filter(item => String(item.seller) === String(sellerId));
  return {
    _id: order._id,
    createdAt: order.createdAt,
    items,
    itemsSubtotal: items.reduce((sum, item) => sum + item.price * item.quantity, 0),
    orderStatus: aggregateStatus(items, order.orderStatus),
    overallOrderStatus: order.orderStatus,
    paymentMethod: order.paymentMethod,
    paymentStatus: order.paymentStatus,
    deliveryAddress: order.deliveryAddress,
    deliveryPreferences: order.deliveryPreferences,
  };
}
