import test from "node:test";
import { build } from "esbuild";
import { createRequire } from "node:module";
import assert from "node:assert/strict";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { StaticRouter } from "react-router-dom";
import { fileURLToPath } from "node:url";
import { buildSellerOverview } from "../../backend/utils/sellerOverview.js";

// Render the actual portal components with isolated sessions and inventory.
const result = await build({
  stdin: {
    contents: 'export { default as SellerLayout } from "./src/components/SellerLayout.jsx"; export { default as FoodAvailability } from "./src/components/FoodAvailability.jsx"; export { default as CustomerLayout } from "./src/components/Layout.jsx"; export { default as SellerLogin } from "./src/pages/SellerLogin.jsx"; export { default as SellerDashboard, SellerDashboardView } from "./src/pages/SellerDashboard.jsx";',
    resolveDir: fileURLToPath(new URL("../", import.meta.url)),
    loader: "jsx",
  },
  bundle: true,
  write: false,
  platform: "node",
  format: "cjs",
  packages: "external",
  jsx: "automatic",
  plugins: [{ name: "session-fixtures", setup(builder) {
    builder.onLoad({ filter: /utils[\\/]axiosInstance\.js$/ }, () => ({ contents: 'export default { get() { throw new Error("Unexpected network request during render"); } };', loader: "js" }));
    builder.onLoad({ filter: /context[\\/]AuthContext\.jsx$/ }, () => ({ contents: "export const useAuth = () => globalThis.portalAuth;", loader: "js" }));
    builder.onLoad({ filter: /context[\\/]FoodContext\.jsx$/ }, () => ({ contents: "export const useFood = () => globalThis.portalFood;", loader: "js" }));
    builder.onLoad({ filter: /components[\\/](Navbar|Footer)\.jsx$/ }, () => ({ contents: 'export default function CustomerChrome(){ throw new Error("Customer interface rendered for seller"); }', loader: "js" }));
  } }],
});
const testModule = { exports: {} };
new Function("require", "module", "exports", result.outputFiles[0].text)(createRequire(import.meta.url), testModule, testModule.exports);
const { SellerLayout, FoodAvailability, CustomerLayout, SellerLogin, SellerDashboard, SellerDashboardView } = testModule.exports;
const render = (Component, props) => renderToStaticMarkup(React.createElement(StaticRouter, { location: "/seller" }, React.createElement(Component, props)));

test("quick menu controls render zero stock and allow a hidden dish to be shown again", () => {
  const html = render(FoodAvailability, { item: { _id: "dish", name: "Biryani", stock: 0, isHidden: true }, onSave() {} });
  assert.match(html, /aria-label="Stock for Biryani"/);
  assert.match(html, /value="0"/);
  assert.match(html, /Show dish/);
  assert.match(html, /Hidden from menu/);
});

test("seller interface isolates customer pages, navigation and another store's inventory", () => {
  globalThis.portalAuth = { user: { _id: "seller-a", name: "Seller A", email: "seller@test.com", isAdmin: true, isSuperAdmin: false }, loading: false, logout() {} };
  globalThis.portalFood = { foodItems: [{ seller: "seller-a", stock: 7 }, { seller: "seller-b", stock: 100 }], loading: false };
  try {
    const portal = render(SellerLayout);
    assert.match(portal, /Seller navigation/);
    assert.match(portal, /Seller A/);
    assert.match(portal, /href="\/seller\/menu"/);
    assert.match(portal, /href="\/seller\/settings"/);
    assert.match(portal, /Order alerts/);
    assert.doesNotMatch(portal, /href="\/cart"|href="\/wishlist"|href="\/menu"/);
    // The customer navbar/footer stubs throw if the route guard renders them.
    assert.equal(render(CustomerLayout), "");
    assert.match(render(SellerDashboard), /Loading sales, orders and inventory/);
    const data = buildSellerOverview({ products: [
      { _id: "my-food", seller: "seller-a", name: "My dish", category: "Pizza", price: 100, stock: 7 },
      { _id: "other-food", seller: "seller-b", name: "Other store dish", category: "Pizza", price: 900, stock: 100 },
    ], orders: [{ _id: "order-1", user: "customer-1", createdAt: "2026-11-06T08:00:00Z", paymentStatus: "Paid", orderStatus: "Confirmed", discount: 100, items: [
      { foodId: "my-food", seller: "seller-a", name: "My dish", price: 100, quantity: 1 },
      { foodId: "other-food", seller: "seller-b", name: "Other store dish", price: 900, quantity: 1 },
    ] }], sellerId: "seller-a", now: new Date("2026-11-06T09:00:00Z") });
    const dashboard = render(SellerDashboardView, { user: globalThis.portalAuth.user, data });
    assert.match(dashboard, /Available units/);
    assert.match(dashboard, />7<\/p>/);
    assert.doesNotMatch(dashboard, />107<\/p>/);
    assert.match(dashboard, /PKR 90/);
    assert.match(dashboard, /Daily sales trend/);
    assert.match(dashboard, /Sales period/);
    assert.match(dashboard, /Top-selling dishes/);
    assert.doesNotMatch(dashboard, /Other store dish/);
  } finally {
    delete globalThis.portalAuth;
    delete globalThis.portalFood;
  }
});

test("empty dashboard renders useful empty states without fabricated sales", () => {
  const data = buildSellerOverview({ products: [], orders: [], sellerId: "new-seller", now: new Date("2026-11-06T09:00:00Z") });
  const dashboard = render(SellerDashboardView, { user: { name: "New seller" }, data });
  assert.match(dashboard, /PKR 0/);
  assert.match(dashboard, /Add your first dish/);
  assert.match(dashboard, /No orders yet/);
  assert.match(dashboard, /No sales in the displayed dates/);
  assert.doesNotMatch(dashboard, /NaN|Infinity/);
});

test("guest and customer sessions cannot render the seller store", () => {
  globalThis.portalAuth = { user: null, loading: false, login() {} };
  try {
    assert.equal(render(SellerLayout), "");
    assert.match(render(SellerLogin), /Sign in to your store/);
    globalThis.portalAuth.user = { isAdmin: false, name: "Customer" };
    assert.equal(render(SellerLayout), "");
    assert.match(render(SellerLogin), /does not have seller access/);
    globalThis.portalAuth.user = { isAdmin: true, isSuperAdmin: true, name: "Owner" };
    assert.equal(render(SellerLayout), "");
  } finally { delete globalThis.portalAuth; }
});
