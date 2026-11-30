# Food ownership and order fulfillment

## Dedicated seller portal

Seller accounts (`isAdmin` without `isSuperAdmin`) sign in at `/seller/login` and land at `/seller`. The portal has its own layout and navigation: store overview, `/seller/menu` and `/seller/orders`. It contains no customer navbar, footer, cart or wishlist. Existing seller sessions visiting customer routes are redirected to the store; `/food-management` redirects to `/seller/menu`. Signing out from the store returns to the seller login.

The seller login sends `sellerOnly: true` so a customer or Super Admin account cannot start a seller session there. Normal customer login also sends an authenticated seller directly to their store. Super Admin continues to use `/admin`.

The store menu uses `GET /api/admin/seller-products`, protected by authentication and the admin role, with a database filter for the authenticated seller. Public menu fetching remains available for customer browsing.

## Store analytics

`GET /api/admin/seller-overview?period=30` returns the authenticated seller's overview. Accepted periods are `1` (today), `7`, `30`, and `all`, using Pakistan calendar dates (`Asia/Karachi`). The dashboard refreshes every 30 seconds and includes:

- Selected-period gross sales, coupon share, net sales, recorded paid sales, pending COD/card amounts, average order value, units sold and unique customers.
- Selected-period order counts plus an all-time fulfillment queue so older active orders remain visible.
- Daily net sales (the latest 14 days for all-time reports), top five dishes by units, and latest six orders.
- Current inventory units, available dishes/categories, stock retail value, low-stock alerts (1–5 units) and empty-stock alerts. Inventory reflects stored menu stock and is independent of the sales period.

Sales use the owner's purchase-time item snapshots, including dishes later deleted from the menu. Delivery fees are excluded. Coupons are allocated proportionally to item gross value in whole paisa with deterministic remainder allocation, so seller shares sum to the discount. Cancelled items/orders and failed-payment orders do not contribute sales. Paid amounts follow the shared order's payment record; there is no seller payout, cost or profit ledger, so these metrics must not be presented as profit or withdrawable balances.

1. An admin adds a dish through `POST /api/food`. The API stores the authenticated admin as `FoodItem.seller`; the browser cannot choose another owner.
2. The customer submits `POST /api/orders`. The API reads food prices and owners from the database and snapshots each owner into `items.seller`. Items without an owner are rejected with a clear error.
3. Each admin's dashboard loads `GET /api/admin/seller-orders`, showing only that admin's items, item subtotal, delivery details and shared payment status. It refreshes every 15 seconds.
4. `PATCH /api/admin/seller-orders/:id` accepts `orderStatus`: Confirmed, Preparing, Out for Delivery or Delivered. Only the authenticated seller's items change. A seller cannot move fulfillment backwards or update a cancelled order.
5. The customer's overall status follows the least advanced kitchen. Every kitchen must finish before the order becomes Delivered. The tracking page refreshes every 15 seconds and shows each item's status.
6. Super Admin retains website-wide order and payment controls. A Super Admin status override updates every item to keep kitchen and customer views consistent. Concurrent writes use Mongoose version checks; stale updates require a refresh.

## Existing data

Seller dashboard loading recovers missing order-item ownership from existing food ownership. Recovery never overwrites an existing order snapshot, so deleting a dish after an order does not hide orders that already contain a seller snapshot.

For food created before ownership was recorded, open **Super Admin Dashboard > Products**, choose the admin who created that dish, and select **Assign seller**. This uses `PATCH /api/admin/products/:id/seller` with `sellerId`, restricted to Super Admin and dishes with no owner. The next seller dashboard refresh recovers related historical orders.

If both the original food and the order's seller snapshot are missing, ownership cannot be inferred. Those historical records remain available to Super Admin; restore ownership from a verified backup before routing them.

## Verification

Run `npm test` in `backend` for the routing, ownership, mixed-order status and access regression tests. Tests stub database operations; they do not modify a real database. Run `npm run build` in `frontend` to verify the production bundle.

For a live check, create dishes as two different admins, place a customer order containing both dishes, and confirm each dashboard shows only its own items. Deliver one seller's items and verify the customer order is still active; deliver the other seller's items and verify the customer sees Delivered.
