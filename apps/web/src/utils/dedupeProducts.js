function getItemId(product) {
  return String(product?.product_id ?? product?.id ?? "");
}

function getItemNameKey(product) {
  return String(product?.product_name || product?.name || "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, " ");
}

function getItemPrice(product) {
  const variant =
    product?.primaryVariant ||
    product?.defaultVariant ||
    product?.variants?.[0] ||
    product?.skus?.[0] ||
    null;
  return Math.round(
    Number(
      product?.price ??
        variant?.price ??
        product?.pricing?.minPrice ??
        0
    )
  );
}

function getItemStock(product) {
  const variant =
    product?.primaryVariant ||
    product?.defaultVariant ||
    product?.variants?.[0] ||
    product?.skus?.[0] ||
    null;
  return Number(
    product?.stock ??
      product?.stock_quantity ??
      variant?.stock ??
      variant?.stock_quantity ??
      0
  );
}

function hasUsableImage(product) {
  const raw = String(
    product?.image_url ||
      product?.imageUrl ||
      product?.primaryVariant?.image_url ||
      product?.variants?.[0]?.image_url ||
      product?.skus?.[0]?.image_url ||
      ""
  ).trim();
  return raw.length > 0 && !raw.includes("placeholder");
}

function shouldReplaceCandidate(current, incoming, pinnedSet) {
  const currentId = getItemId(current);
  const incomingId = getItemId(incoming);

  const currentPinned = pinnedSet.has(currentId);
  const incomingPinned = pinnedSet.has(incomingId);
  if (incomingPinned !== currentPinned) return incomingPinned;

  const currentStock = getItemStock(current);
  const incomingStock = getItemStock(incoming);
  const currentInStock = currentStock > 0;
  const incomingInStock = incomingStock > 0;
  if (incomingInStock !== currentInStock) return incomingInStock;

  const currentImg = hasUsableImage(current);
  const incomingImg = hasUsableImage(incoming);
  if (incomingImg !== currentImg) return incomingImg;

  if (incomingStock !== currentStock) return incomingStock > currentStock;

  return false;
}

/**
 * Safely deduplicates legacy double-imported catalog rows at the display layer
 * (matching normalized product name + identical price) without touching DB records.
 */
export function dedupeDisplayProducts(items = [], { pinnedIds = [] } = {}) {
  if (!Array.isArray(items) || items.length <= 1) {
    return Array.isArray(items) ? items : [];
  }

  const pinnedSet = new Set(
    (Array.isArray(pinnedIds) ? pinnedIds : [pinnedIds])
      .filter((id) => id !== null && id !== undefined && String(id).trim() !== "")
      .map((id) => String(id))
  );

  const result = [];
  const keyToIndex = new Map();

  for (const item of items) {
    if (!item) continue;
    const nameKey = getItemNameKey(item);
    if (!nameKey) {
      result.push(item);
      continue;
    }

    const dedupeKey = `${nameKey}|${getItemPrice(item)}`;
    if (!keyToIndex.has(dedupeKey)) {
      keyToIndex.set(dedupeKey, result.length);
      result.push(item);
      continue;
    }

    const existingIdx = keyToIndex.get(dedupeKey);
    if (shouldReplaceCandidate(result[existingIdx], item, pinnedSet)) {
      result[existingIdx] = item;
    }
  }

  return result;
}
