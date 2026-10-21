import axios from 'axios';

export const AWIN_API = 'https://api.awin.com';
const PAGE_SIZE = 200;
const MAX_PAGES = 10;
// Identifica o canal no relatório Click References da Awin.
export const CLICKREF = 'telegram';

// A Awin orienta colocar o clickref antes da URL de destino (ued, ou p nos links antigos).
// Trabalha no texto da query para não recodificar o destino; um clickref já existente é substituído.
export function withClickRef(trackingUrl, clickref) {
  const start = trackingUrl.indexOf('?');
  if (start === -1) return `${trackingUrl}?clickref=${clickref}`;
  const params = trackingUrl.slice(start + 1).split('&').filter((param) => param && !param.startsWith('clickref='));
  const destination = params.findIndex((param) => param.startsWith('ued=') || param.startsWith('p='));
  params.splice(destination === -1 ? params.length : destination, 0, `clickref=${clickref}`);
  return `${trackingUrl.slice(0, start)}?${params.join('&')}`;
}

// Converte uma promoção da Offers API no formato comum de cupons; descarta itens incompletos.
export function normalizePromotion(promotion) {
  if (!promotion.promotionId || !promotion.title || !promotion.urlTracking) return null;
  return {
    source: 'awin',
    externalId: String(promotion.promotionId),
    title: promotion.title.slice(0, 500),
    code: promotion.voucher?.code || null,
    url: withClickRef(promotion.urlTracking, CLICKREF),
    landingUrl: promotion.url || null,
    startsAt: promotion.startDate ? new Date(promotion.startDate) : null,
    endsAt: promotion.endDate ? new Date(promotion.endDate) : null
  };
}

// Lê a imagem de compartilhamento (og:image) do HTML da página do produto.
export function extractOgImage(html) {
  for (const [tag] of html.matchAll(/<meta\b[^>]*>/gi)) {
    if (!/(?:property|name)=["']og:image["']/i.test(tag)) continue;
    const content = tag.match(/content=["']([^"']+)["']/i)?.[1]?.replace(/&amp;/g, '&');
    if (content?.startsWith('https://')) return upgradeImage(content);
  }
  return null;
}

// A KaBuM publica no og:image a foto média (_m); a grande (_gg) fica melhor no Telegram.
const upgradeImage = (url) => (url.startsWith('https://images.kabum.com.br/') ? url.replace(/_m\.(jpe?g|png|webp)$/i, '_gg.$1') : url);

export function createAwinSource({ token, publisherId, advertiserIds = [], http = axios }) {
  async function fetchPage(page) {
    const filters = { membership: 'joined', status: 'active', type: 'all', ...(advertiserIds.length ? { advertiserIds } : {}) };
    try {
      const { data } = await http.post(`${AWIN_API}/publisher/${publisherId}/promotions`,
        { filters, pagination: { page, pageSize: PAGE_SIZE } },
        { timeout: 15000, headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' } });
      return data;
    } catch (err) {
      // O erro do axios carrega os headers da requisição (com o token): não propagar o objeto original.
      throw new Error(`Awin falhou (${err.response?.status ?? err.code ?? 'sem resposta'})`);
    }
  }

  return {
    name: 'awin',
    async fetchCoupons() {
      const coupons = [];
      for (let page = 1; page <= MAX_PAGES; page++) {
        const { data = [], pagination } = await fetchPage(page);
        coupons.push(...data.map(normalizePromotion).filter(Boolean));
        if (data.length === 0 || page * PAGE_SIZE >= (pagination?.total ?? 0)) break;
      }
      return coupons;
    },
    // Foto do produto da página de destino; qualquer falha publica o cupom só com texto.
    async fetchImage(pageUrl) {
      if (!pageUrl?.startsWith('https://')) return null;
      try {
        const { data } = await http.get(pageUrl, {
          timeout: 10000, responseType: 'text', maxContentLength: 3 * 1024 * 1024, headers: { 'User-Agent': 'Mozilla/5.0' }
        });
        return typeof data === 'string' ? extractOgImage(data) : null;
      } catch {
        return null;
      }
    }
  };
}
