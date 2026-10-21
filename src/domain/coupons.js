const HOUR_MS = 60 * 60 * 1000;
// Cupom que vence em menos de 1h não vale a publicação: o seguidor não teria tempo de usar.
export const MIN_REMAINING_MS = HOUR_MS;

export const couponKey = ({ source, externalId }) => `${source}:${externalId}`;

// Escolhe os cupons a publicar: já começaram, ainda têm tempo de uso e nunca foram publicados.
// Os que vencem primeiro vão antes; sem data de fim, por último.
export function selectCoupons(coupons, { now, publishedKeys, limit }) {
  if (limit <= 0) return [];
  const unique = [...new Map(coupons.map((coupon) => [couponKey(coupon), coupon])).values()];
  return unique
    .filter((c) => !publishedKeys.has(couponKey(c)))
    .filter((c) => !c.startsAt || c.startsAt <= now)
    .filter((c) => !c.endsAt || c.endsAt - now >= MIN_REMAINING_MS)
    .sort((a, b) => (a.endsAt ?? Infinity) - (b.endsAt ?? Infinity))
    .slice(0, limit);
}
