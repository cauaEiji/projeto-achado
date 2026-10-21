// Descrições automáticas por categoria, sem IA: usam só dados do produto (título, ou categoria e especificações
// vindas do feed). Nada de desempenho, comparação ou compatibilidade que os dados não comprovem.

const strip = (text) => text.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

// A ordem importa: notebook com RTX é notebook, não placa de vídeo.
const CATEGORIES = [
  ['notebook', /\b(notebook|laptop|macbook|chromebook|ultrabook)\b/],
  ['monitor', /\bmonitor\b/],
  ['gpu', /\b(placa de video|geforce|radeon|rtx\s?\d{4}|gtx\s?\d{3,4}|rx\s?\d{4})\b/],
  ['ssd', /\b(ssd|nvme)\b/],
  ['peripheral', /\b(mouse|teclado|headset|fone|controle|gamepad|webcam|microfone)\b/]
];
export const CATEGORY_NAMES = CATEGORIES.map(([name]) => name);

export function detectCategory(title) {
  const text = strip(title);
  return CATEGORIES.find(([, pattern]) => pattern.test(text))?.[0] ?? null;
}

const PERIPHERALS = { mouse: 'Mouse', teclado: 'Teclado', headset: 'Headset', fone: 'Fone', controle: 'Controle', gamepad: 'Controle', webcam: 'Webcam', microfone: 'Microfone' };
const RESOLUTIONS = { 'full hd': 'Full HD', fhd: 'Full HD', '1080p': 'Full HD', 'quad hd': 'QHD', qhd: 'QHD', wqhd: 'QHD', '2k': 'QHD', '1440p': 'QHD', '4k': '4K', uhd: '4K', '2160p': '4K' };
const INTERFACES = { 'm.2': 'M.2', nvme: 'NVMe', sata: 'SATA' };

const match = (text, pattern, format = (m) => m[1]) => {
  const found = text.match(pattern);
  return found ? format(found) : undefined;
};
const size = (m) => `${m[1]}${m[2].toUpperCase()}`;
const CHIP_SUFFIXES = { ti: 'Ti', super: 'Super', xt: 'XT', xtx: 'XTX' };
// "rtx5050" vira "RTX 5050"; "4060ti" vira "4060 Ti".
const chipName = (chip) => chip
  .replace(/^(rtx|gtx|rx)\s?/i, (_, family) => `${family.toUpperCase()} `)
  .replace(/(\d)\s?(ti|super|xtx|xt)\b/gi, (_, digit, suffix) => `${digit} ${CHIP_SUFFIXES[suffix.toLowerCase()]}`);

// Especificações que aparecem no título. Só entra o que foi reconhecido; o resto fica de fora.
export function extractSpecs(title) {
  const text = strip(title);
  const interfaces = [...new Set([...title.matchAll(/\b(M\.2|NVMe|SATA|PCIe\s?\d\.0)\b/gi)]
    .map(([found]) => INTERFACES[found.toLowerCase()] ?? found.replace(/pcie\s?/i, 'PCIe ')))];
  const specs = {
    chip: match(title, /\b((?:RTX|GTX)\s?\d{3,4}(?:\s?(?:Ti|Super))?|RX\s?\d{4}(?:\s?XTX?)?)\b/i, (m) => chipName(m[1])),
    memoryType: match(title, /\b(G?DDR\dX?)\b/i, (m) => m[1].toUpperCase()),
    vram: match(title, /\b(\d{1,2})\s?(GB)\b/i, size),
    capacity: match(title, /\b(\d+(?:[.,]\d+)?)\s?(TB)\b/i, size) ?? match(title, /\b(\d{3,4})\s?(GB)\b/i, size),
    interface: interfaces.length ? interfaces.join(' ') : undefined,
    readSpeed: match(title, /\b(\d{1,2}[.,]?\d{3})\s?MB\/s/i, (m) => `${m[1]} MB/s`),
    cpu: match(title, /\b(Core\s(?:Ultra\s)?[3579](?:[-\s]\d{3,5}[A-Z]{0,2})?|(?:Core\s)?i[3579](?:-\d{4,5}[A-Z]{0,2})?|Ryzen\s[3579](?:\s\d{4}[A-Z]{0,2})?|Apple\sM\d(?:\s(?:Pro|Max))?)\b/i),
    ram: match(text, /\b(\d{1,2})\s?(gb)\s*(?:de\s*)?(?:ram|memoria|ddr\d)\b/, size),
    storage: match(text, /\b(\d+)\s?(gb|tb)\s*(?:de\s*)?(?:ssd|hd|armazenamento)\b/, size) ?? match(text, /\bssd\s*(?:de\s*)?(\d+)\s?(gb|tb)\b/, size),
    screen: match(title, /\b(\d{2}(?:[.,]\d)?)\s?(?:"|''|”|pol\b|polegadas)/i, (m) => m[1].replace('.', ',')),
    refreshRate: match(title, /\b(\d{2,3})\s?Hz\b/i, (m) => `${m[1]} Hz`),
    resolution: match(text, /\b(full hd|fhd|1080p|quad hd|wqhd|qhd|2k|1440p|4k|uhd|2160p)\b/, (m) => RESOLUTIONS[m[1]]),
    panel: match(title, /\b(QD-OLED|OLED|IPS|VA|TN)\b/),
    peripheralType: match(text, /\b(mouse|teclado|headset|fone|controle|gamepad|webcam|microfone)\b/, (m) => PERIPHERALS[m[1]]),
    wireless: /\b(sem fio|wireless)\b/.test(text) || undefined,
    bluetooth: /\bbluetooth\b/.test(text) || undefined,
    mechanical: /\bmecanico\b/.test(text) || undefined,
    rgb: /\brgb\b/.test(text) || undefined,
    dpi: match(title, /\b(\d{1,3}(?:\.\d{3})+|\d{3,5})\s?DPI\b/i, (m) => `${m[1]} DPI`)
  };
  return Object.fromEntries(Object.entries(specs).filter(([, value]) => value !== undefined));
}

const list = (items) => (items.length <= 1 ? items.join('') : `${items.slice(0, -1).join(', ')} e ${items.at(-1)}`);
const memory = (s) => (s.vram ? ` de ${s.vram}${s.memoryType ? ` ${s.memoryType}` : ''}` : '');
const notebookParts = (s) => [
  s.ram && `${s.ram} de RAM`, s.storage && `${s.storage} de armazenamento`,
  s.screen && `tela de ${s.screen} polegadas`, s.chip && `placa de vídeo ${s.chip}`
].filter(Boolean);
const peripheralTraits = (s) => `${s.mechanical ? ' mecânico' : ''}${s.wireless ? ' sem fio' : ''}${s.bluetooth && !s.wireless ? ' Bluetooth' : ''}${s.rgb ? ' com iluminação RGB' : ''}`;

// Cada categoria é uma lista de etapas; cada etapa tem variações de frase. Variação sem os dados de que precisa
// devolve null e fica de fora; etapa sem nenhuma variação válida é pulada.
const TEMPLATES = {
  gpu: [[
    (s) => s.chip && `Placa de vídeo ${s.chip}${memory(s)}.`,
    (s) => s.chip && `Oportunidade para quem quer uma ${s.chip}${memory(s)} no PC.`,
    (s) => !s.chip && s.vram && `Placa de vídeo${memory(s)}.`
  ]],
  ssd: [[
    (s) => (s.capacity || s.interface) && `SSD${s.capacity ? ` de ${s.capacity}` : ''}${s.interface ? ` ${s.interface}` : ''}.`,
    (s) => s.capacity && `São ${s.capacity} de armazenamento em SSD${s.interface ? ` ${s.interface}` : ''}.`
  ], [
    (s) => s.readSpeed && `Leitura de até ${s.readSpeed}, segundo o anúncio.`,
    (s) => s.readSpeed && `O anúncio informa leitura de até ${s.readSpeed}.`
  ]],
  notebook: [[
    (s) => s.cpu && `Notebook com processador ${s.cpu}.`,
    (s) => s.cpu && `Notebook equipado com ${s.cpu}.`
  ], [
    (s) => notebookParts(s).length > 0 && `Vem com ${list(notebookParts(s))}.`,
    (s) => notebookParts(s).length > 0 && `A configuração traz ${list(notebookParts(s))}.`
  ]],
  monitor: [[
    (s) => (s.screen || s.resolution) && `Monitor${s.screen ? ` de ${s.screen} polegadas` : ''}${s.resolution ? ` com resolução ${s.resolution}` : ''}.`
  ], [
    (s) => s.panel && s.refreshRate && `Painel ${s.panel} com taxa de atualização de ${s.refreshRate}.`,
    (s) => !s.panel && s.refreshRate && `Taxa de atualização de ${s.refreshRate}.`,
    (s) => s.panel && !s.refreshRate && `Painel ${s.panel}.`
  ]],
  peripheral: [[
    (s) => s.peripheralType && peripheralTraits(s) && `${s.peripheralType}${peripheralTraits(s)}.`
  ], [
    (s) => s.dpi && `Sensor de até ${s.dpi}.`,
    (s) => s.wireless && s.bluetooth && 'Também conecta por Bluetooth.'
  ]]
};

const CLOSINGS = [
  'Confira as especificações completas no link.',
  'Os detalhes completos estão na página do produto.',
  'Vale conferir a ficha técnica completa antes de comprar.'
];

const pick = (options, random) => options[Math.min(Math.floor(random() * options.length), options.length - 1)];

// Descrição padrão (2 a 3 frases) ou null quando os dados não bastam. Pode ser trocada por outra função com a mesma
// assinatura (ex.: texto escrito à mão ou gerado por IA) na opção `describe` do template.
// product.category (um de CATEGORY_NAMES) e product.specs (mesmas chaves de extractSpecs) do feed têm prioridade.
export function describeProduct(product, { random = Math.random } = {}) {
  const title = product.title ?? '';
  const steps = TEMPLATES[product.category ?? detectCategory(title)];
  if (!steps) return null;
  const specs = { ...extractSpecs(title), ...product.specs };
  const sentences = steps
    .map((variations) => variations.map((variation) => variation(specs)).filter(Boolean))
    .filter((options) => options.length > 0)
    .map((options) => pick(options, random));
  if (sentences.length === 0) return null;
  return [...sentences, pick(CLOSINGS, random)].join(' ');
}
