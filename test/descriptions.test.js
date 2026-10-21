import test from 'node:test';
import assert from 'node:assert/strict';
import { describeProduct, detectCategory, extractSpecs } from '../src/domain/descriptions.js';

const GPU = 'Placa de Vídeo PNY RTX 5050 STD 8GB GDDR6 SingleFan NVIDIA GeForce';
const NOTEBOOK = 'Notebook Acer Nitro V15 Intel Core i5-13420H 8GB RAM 512GB SSD RTX 3050 15.6" Full HD';
const SSD = 'SSD Kingston NV3 1TB M.2 NVMe PCIe 4.0 Leitura 6000MB/s';
const MONITOR = 'Monitor Gamer LG UltraGear 27" QHD IPS 165Hz';
const MOUSE = 'Mouse Gamer Sem Fio Logitech G305 Lightspeed 12000 DPI';

test('detecta a categoria pelo título', () => {
  assert.equal(detectCategory(GPU), 'gpu');
  assert.equal(detectCategory(NOTEBOOK), 'notebook');
  assert.equal(detectCategory(SSD), 'ssd');
  assert.equal(detectCategory(MONITOR), 'monitor');
  assert.equal(detectCategory(MOUSE), 'peripheral');
  assert.equal(detectCategory('Cadeira Gamer Reclinável'), null);
});

test('extrai só as especificações presentes no título', () => {
  assert.deepEqual(extractSpecs(GPU), { chip: 'RTX 5050', memoryType: 'GDDR6', vram: '8GB' });
  const notebook = extractSpecs(NOTEBOOK);
  assert.equal(notebook.cpu, 'Core i5-13420H');
  assert.equal(notebook.ram, '8GB');
  assert.equal(notebook.storage, '512GB');
  assert.equal(notebook.screen, '15,6');
  assert.equal(notebook.chip, 'RTX 3050');
  assert.equal(extractSpecs('Placa de Vídeo rtx4060ti 8GB').chip, 'RTX 4060 Ti');
  assert.equal(extractSpecs(SSD).interface, 'M.2 NVMe PCIe 4.0');
});

test('monta 2 a 3 frases a partir dos dados', () => {
  const random = () => 0;
  assert.equal(describeProduct({ title: GPU }, { random }), 'Placa de vídeo RTX 5050 de 8GB GDDR6. Confira as especificações completas no link.');
  assert.equal(describeProduct({ title: NOTEBOOK }, { random }),
    'Notebook com processador Core i5-13420H. Vem com 8GB de RAM, 512GB de armazenamento, tela de 15,6 polegadas e placa de vídeo RTX 3050. Confira as especificações completas no link.');
  assert.equal(describeProduct({ title: SSD }, { random }),
    'SSD de 1TB M.2 NVMe PCIe 4.0. Leitura de até 6000 MB/s, segundo o anúncio. Confira as especificações completas no link.');
  assert.equal(describeProduct({ title: MONITOR }, { random }),
    'Monitor de 27 polegadas com resolução QHD. Painel IPS com taxa de atualização de 165 Hz. Confira as especificações completas no link.');
  assert.equal(describeProduct({ title: MOUSE }, { random }), 'Mouse sem fio. Sensor de até 12000 DPI. Confira as especificações completas no link.');
});

test('não inventa números: todo número da descrição aparece no título', () => {
  for (const title of [GPU, NOTEBOOK, SSD, MONITOR, MOUSE]) {
    for (const random of [() => 0, () => 0.5, () => 0.99]) {
      const numbers = describeProduct({ title }, { random }).match(/\d+/g) ?? [];
      for (const number of numbers) assert.ok(title.includes(number), `${number} não está em "${title}"`);
    }
  }
});

test('varia a frase conforme o sorteio', () => {
  assert.notEqual(describeProduct({ title: GPU }, { random: () => 0 }), describeProduct({ title: GPU }, { random: () => 0.99 }));
});

test('sem categoria ou sem dados suficientes, não há descrição', () => {
  assert.equal(describeProduct({ title: 'Cadeira Gamer Reclinável' }), null);
  assert.equal(describeProduct({ title: 'Monitor Gamer' }), null);
  assert.equal(describeProduct({ title: 'Mouse Gamer' }), null);
});

test('categoria e especificações vindas do feed têm prioridade sobre o título', () => {
  assert.equal(describeProduct({ title: 'Produto X', category: 'ssd', specs: { capacity: '2TB' } }, { random: () => 0 }),
    'SSD de 2TB. Confira as especificações completas no link.');
});
