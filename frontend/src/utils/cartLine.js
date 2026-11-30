export function cartLineKey(foodId, variantId, addOnIds = []) {
  const extras = [...addOnIds].sort();
  return variantId || extras.length ? [foodId, variantId || "", extras.join(".")].join("~") : String(foodId);
}

export const cartLinePrice = item => Number(item.price ?? item.foodId?.price) || 0;
export const hasFoodOptions = food => Boolean(food?.variants?.length || food?.addOns?.length);
export const foodDisplayPrice = food => food?.variants?.length ? Math.min(...food.variants.map(option => option.price)) : food?.price;
