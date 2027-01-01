import { formatZar } from './basket.ts';

export type Receipt = {
  id: string;
  created_at: string;
  store_name: string;
  items: { name: string; quantity: number; unit_price: number; line_total: number }[];
  total: number;
};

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

export function receiptHtml(receipt: Receipt) {
  const rows = receipt.items
    .map(
      (item) =>
        `<tr><td>${escapeHtml(item.name)} x${item.quantity}<br><small>${formatZar(
          item.unit_price,
        )} each</small></td><td class="amount">${formatZar(item.line_total)}</td></tr>`,
    )
    .join('');
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><style>
    body { font-family: -apple-system, Helvetica, sans-serif; max-width: 320px; margin: 24px auto; }
    h1 { font-size: 18px; text-align: center; }
    table { width: 100%; border-collapse: collapse; }
    td { padding: 6px 0; vertical-align: top; }
    small { color: #666; }
    .amount { text-align: right; white-space: nowrap; }
    .total td { border-top: 1px solid #000; font-weight: bold; }
  </style></head><body>
    <h1>SMART BASKET</h1>
    <p>${escapeHtml(receipt.store_name)}<br>Receipt: ${escapeHtml(receipt.id)}<br>Date: ${escapeHtml(
      formatDate(receipt.created_at),
    )}</p>
    <table>${rows}<tr class="total"><td>TOTAL</td><td class="amount">${formatZar(
      receipt.total,
    )}</td></tr></table>
    <p style="text-align:center">Thank you for shopping</p>
  </body></html>`;
}
