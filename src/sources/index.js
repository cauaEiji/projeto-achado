import 'dotenv/config';
import { createShopeeSource } from './shopee.source.js';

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
