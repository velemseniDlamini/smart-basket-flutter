import { cents, formatZar } from './basket.ts';
import { stores, type StoreId } from './data.ts';

export type Receipt = {
  id: string;
  created_at: string;
  store_name: string;
  items: ReceiptItem[];
  total: number;
};

export type ReceiptItem = {
  name: string;
  quantity: number;
  /** What was paid for one. */
  unit_price: number;
  line_total: number;
  /** Both prices of an item that is cheaper with a savings card. */
  normal_price?: number;
  card_price?: number;
};

/** What a savings card took off these items, and what it could have taken off. */
export function cardSavings(items: ReceiptItem[]) {
  let saved = 0;
  let missed = 0;
  for (const item of items) {
    saved += cents((item.normal_price ?? item.unit_price) - item.unit_price) * item.quantity;
    missed += cents(item.unit_price - (item.card_price ?? item.unit_price)) * item.quantity;
  }
  return { saved: saved / 100, missed: missed / 100 };
}

const escapeHtml = (text: string) =>
  text.replace(/[&<>"']/g, (char) => `&#${char.charCodeAt(0)};`);

const pad = (value: number) => String(value).padStart(2, '0');

/** Local date and time, such as "2027-01-01 18:44". */
export function formatDate(iso: string) {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return (
    `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ` +
    `${pad(date.getHours())}:${pad(date.getMinutes())}`
  );
}

export const SLIP_NOTICE =
  'Smart Basket shopping slip. Not a till receipt or proof of purchase.';

/** The store a receipt came from, or null if it is no longer in the app. */
export const receiptStore = (receipt: Receipt) =>
  stores.find((store) => store.name === receipt.store_name) ?? null;

/** File name for a saved slip, such as "SPAR-slip-2027-01-01-1844.pdf". */
export const slipFileName = (receipt: Receipt) =>
  `${receipt.store_name} slip ${formatDate(receipt.created_at)}`
    .replace(/:/g, '')
    .replace(/[^a-z0-9]+/gi, '-') + '.pdf';

/** The same logos as StoreLogo, as SVG so they also print in colour. */
const logoSvg: Record<StoreId, string> = {
  shoprite: `<svg width="114" height="99" viewBox="0 0 76 66">
    <rect x="11" width="54" height="48" rx="14" fill="#D20A0A"/>
    <g font-family="Georgia, serif" font-weight="900" text-anchor="middle">
      <text x="38" y="37" font-size="38" fill="#fff">S</text>
      <text x="38" y="62" font-size="12" fill="#D20A0A">SHOPRITE</text>
    </g></svg>`,
  spar: `<svg width="114" height="108" viewBox="0 0 76 72">
    <g transform="translate(12)"><circle cx="26" cy="26" r="24" stroke="#00843D" stroke-width="4" fill="none"/>
    <path d="M26 9L11.7 32H22.1L22.4 43H29.6L29.9 32H40.3Z" fill="#00843D"/></g>
    <rect x="5" y="55" width="66" height="17" fill="#D71920"/>
    <text x="38.75" y="68" font-family="Helvetica, sans-serif" font-size="12" font-weight="900"
      letter-spacing="1.5" text-anchor="middle" fill="#fff">SPAR</text></svg>`,
};

/** The slip shown in the app, which is also the PDF that is saved. */
export function receiptHtml(receipt: Receipt) {
  const store = receiptStore(receipt);
  const { saved, missed } = cardSavings(receipt.items);
  const row = (label: string, value: string) =>
    `<tr><td>${label}</td><td class="amount">${value}</td></tr>`;
  const rows = receipt.items
    .map(
      (item) =>
        `<tr><td>${escapeHtml(item.name)} x${item.quantity}<br><small>${formatZar(
          item.unit_price,
        )} each</small></td><td class="amount">${formatZar(item.line_total)}</td></tr>`,
    )
    .join('');
  return `<!DOCTYPE html><html><head><meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1"><style>
    body { font-family: -apple-system, Helvetica, sans-serif; max-width: 320px; margin: 24px auto; padding: 0 16px; }
    .logo { text-align: center; }
    h1 { font-size: 18px; text-align: center; }
    table { width: 100%; border-collapse: collapse; }
    td { padding: 6px 0; vertical-align: top; }
    small { color: #666; }
    .amount { text-align: right; white-space: nowrap; }
    .total td { border-top: 1px solid #000; font-weight: bold; }
  </style></head><body>
    ${store ? `<div class="logo">${logoSvg[store.id]}</div>` : ''}
    <h1>${escapeHtml(receipt.store_name)}</h1>
    <p>Receipt: ${escapeHtml(receipt.id)}<br>Date: ${escapeHtml(
      formatDate(receipt.created_at),
    )}</p>
    <table>${rows}${
      saved > 0
        ? row('Without card', formatZar(receipt.total + saved)) +
          row('Card savings', `-${formatZar(saved)}`)
        : ''
    }<tr class="total"><td>TOTAL</td><td class="amount">${formatZar(
      receipt.total,
    )}</td></tr>${
      missed > 0 ? row('With a savings card', formatZar(receipt.total - missed)) : ''
    }</table>
    <p style="text-align:center"><strong>${SLIP_NOTICE}</strong></p>
  </body></html>`;
}
