/**
 * GST on a workshop quote. The claim check needs the bill the owner actually
 * faces, so GST is spread over the items in proportion to their price.
 */

/** Highest GST rate believed; anything above it means the document was misread. */
const MAX_RATE = 0.4;

/** GST as a share of the item prices, or null when the figures don't make sense. */
export function gstRate(itemsTotal: number, gst: number | null | undefined): number | null {
  if (!gst || gst <= 0 || itemsTotal <= 0) return null;
  const rate = gst / itemsTotal;
  return rate <= MAX_RATE ? rate : null;
}

/** Item prices with GST added, in whole rupees, adding up exactly to the rounded bill. */
export function withGst<T extends { cost: number }>(items: T[], rate: number): T[] {
  let exact = 0;
  let used = 0;
  return items.map((item) => {
    exact += item.cost * (1 + rate);
    const cost = Math.round(exact) - used;
    used += cost;
    return { ...item, cost };
  });
}
