import 'dotenv/config';
import { createShopeeSource } from './shopee.source.js';
import { createAwinSource } from './awin.source.js';

const list = (value) => (value ?? '').split(',').map((item) => item.trim()).filter(Boolean);

// Cada fonte expõe { name, fetchOffers() } e devolve ofertas no formato de normalizeNode.
export function enabledSources(env = process.env) {
  const sources = [];
  if (env.SHOPEE_APP_ID && env.SHOPEE_APP_SECRET) {
    sources.push(createShopeeSource({
      appId: env.SHOPEE_APP_ID,
      secret: env.SHOPEE_APP_SECRET,
      keywords: list(env.SHOPEE_KEYWORDS ?? 'fone bluetooth,air fryer,organizador'),
      pagesPerKeyword: Number(env.SHOPEE_PAGES_PER_KEYWORD ?? 1),
      pageLimit: Number(env.SHOPEE_PAGE_LIMIT ?? 50)
    }));
  }
  return sources;
}

// Cada fonte de cupons expõe { name, fetchCoupons(), fetchImage(url) } e devolve cupons no formato de normalizePromotion.
export function enabledCouponSources(env = process.env) {
  const sources = [];
  if (env.AWIN_API_TOKEN && env.AWIN_PUBLISHER_ID) {
    sources.push(createAwinSource({
      token: env.AWIN_API_TOKEN,
      publisherId: env.AWIN_PUBLISHER_ID,
      advertiserIds: list(env.AWIN_ADVERTISER_IDS).map(Number)
    }));
  }
  return sources;
}
