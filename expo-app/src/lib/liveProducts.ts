/** A product as listed on a store's official website. */
export type LiveProduct = {
  name: string;
  price: string;
  wasPrice?: string;
  imageUrl?: string;
  size?: string;
  /** Text shown before the price, such as "Buy Any 2 for". */
  priceLabel?: string;
  /** Promotion badge, such as "Save R 11.00". */
  badge?: string;
};

export function toLiveProduct(raw: unknown): LiveProduct | null {
  if (!raw || typeof raw !== 'object') return null;
  const data = raw as Record<string, unknown>;
  const text = (key: string) => {
    const value = data[key];
    return typeof value === 'string' && value.trim() ? value.trim() : undefined;
  };
  const name = text('name');
  const price = text('price');
  if (!name || !price) return null;
  const imageUrl = text('imageUrl');
  return {
    name,
    price,
    wasPrice: text('wasPrice'),
    imageUrl: imageUrl?.startsWith('https://') ? imageUrl : undefined,
    size: text('size'),
    priceLabel: text('priceLabel'),
    badge: text('badge'),
  };
}

/** Extracts the first product tile on a Shoprite search results page. */
export const shopriteScript = `(() => {
  const tile = document.querySelector('[class*="product-card_container"]');
  if (!tile) return null;
  const text = (selector) => {
    const el = tile.querySelector(selector);
    return el ? el.textContent.replace(/\\s+/g, '').trim() : null;
  };
  const img = tile.querySelector('img');
  const name = tile.querySelector('[class*="product-card_product-name"]');
  return {
    name: name ? name.textContent.trim() : (img ? img.alt.trim() : ''),
    price: text('[class*="product-card_product-price"]'),
    wasPrice: text('[class*="product-card_discounted-price"]'),
    imageUrl: img ? (img.currentSrc || img.src) : null,
  };
})()`;

/** Extracts every special on SPAR's national specials page. */
export const sparScript = `(() => {
  const cards = [...document.querySelectorAll('a[class*="_card_"]')]
    .filter((card) => card.querySelector('[class*="_priceSection_"]'));
  if (!cards.length) return null;
  const text = (card, selector) => {
    const el = card.querySelector(selector);
    return el ? el.textContent.replace(/\\s+/g, ' ').trim() : null;
  };
  return cards.map((card) => {
    const img = card.querySelector('figure img') || card.querySelector('img');
    return {
      name: text(card, '[class*="_title_"]') || (img ? img.alt.trim() : ''),
      size: text(card, '[class*="_bodyCopy_"]:not([class*="Wrapper"]):not([class*="Row"])'),
      priceLabel: text(card, '[class*="_priceLabel_"]'),
      price: text(card, '[class*="_price_"]:not([class*="Label"]):not([class*="Section"])'),
      badge: text(card, '[class*="_label_"]'),
      imageUrl: img ? (img.currentSrc || img.src) : null,
    };
  });
})()`;

/**
 * Polls an extraction script until the page has rendered its products, then
 * posts them to the app. Both sites render a few seconds after loading.
 */
export const pollingScript = (key: string, script: string) => `
(() => {
  let tries = 0;
  const timer = setInterval(() => {
    let data = null;
    try { data = ${script}; } catch (e) {}
    const ready = Array.isArray(data) ? data.length > 0 : !!(data && data.name && data.price);
    if (ready || ++tries >= 20) {
      clearInterval(timer);
      window.ReactNativeWebView.postMessage(
        JSON.stringify({ key: ${JSON.stringify(key)}, data: ready ? data : null }));
    }
  }, 1000);
})();
true;`;
