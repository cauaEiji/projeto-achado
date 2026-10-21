import crypto from 'node:crypto';
import axios from 'axios';
import { sleep } from '../lib/time.js';

export const SHOPEE_ENDPOINT = 'https://open-api.affiliate.shopee.com.br/graphql';
const SORT_BY_SALES = 2;

export function buildAuthorization({ appId, secret, payload, timestamp }) {
  const signature = crypto.createHash('sha256').update(`${appId}${timestamp}${payload}${secret}`).digest('hex');
  return `SHA256 Credential=${appId}, Timestamp=${timestamp}, Signature=${signature}`;
}

export function buildOffersQuery({ keyword, page, limit }) {
  return `{ productOfferV2(keyword: ${JSON.stringify(keyword)}, sortType: ${SORT_BY_SALES}, page: ${page}, limit: ${limit}) {`
    + ' nodes { itemId productName offerLink imageUrl priceMin priceMax } pageInfo { hasNextPage } } }';
}

// Converte um item da API no formato comum das fontes; descarta itens incompletos.
export function normalizeNode(node) {
  const price = Math.round(Number(node.priceMin) * 100) / 100;
  if (!node.itemId || !node.productName || !node.offerLink || !(price > 0)) return null;
  return {
    source: 'shopee',
    externalId: String(node.itemId),
    title: node.productName.slice(0, 500),
    url: node.offerLink,
    imageUrl: node.imageUrl || null,
    price,
    // Variações com preços diferentes: o preço é o da mais barata ("a partir de").
    priceIsMinimum: Number(node.priceMax) > price
  };
}

export function createShopeeSource({ appId, secret, keywords, pagesPerKeyword = 1, pageLimit = 50, delayMs = 500, http = axios }) {
  async function request(query) {
    const payload = JSON.stringify({ query });
    const timestamp = Math.floor(Date.now() / 1000);
    let data;
    try {
      ({ data } = await http.post(SHOPEE_ENDPOINT, payload, {
        timeout: 15000,
        headers: { 'Content-Type': 'application/json', Authorization: buildAuthorization({ appId, secret, payload, timestamp }) }
      }));
    } catch (err) {
      // O erro do axios carrega os headers da requisição: não propagar o objeto original.
      throw new Error(`Shopee falhou (${err.response?.status ?? err.code ?? 'sem resposta'})`);
    }
    if (data.errors?.length) {
      const [{ message, extensions }] = data.errors;
      throw new Error(`Shopee recusou a consulta (${extensions?.code ?? 'sem código'}): ${message}`);
    }
    return data.data.productOfferV2;
  }

  return {
    name: 'shopee',
    async fetchOffers() {
      const offers = [];
      for (const keyword of keywords) {
        for (let page = 1; page <= pagesPerKeyword; page++) {
          const result = await request(buildOffersQuery({ keyword, page, limit: pageLimit }));
          offers.push(...result.nodes.map(normalizeNode).filter(Boolean));
          await sleep(delayMs);
          if (!result.pageInfo?.hasNextPage) break;
        }
      }
      return offers;
    }
  };
}
