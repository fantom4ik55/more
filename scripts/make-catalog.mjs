import { mkdirSync, writeFileSync } from 'node:fs';
import { products, planters, fertilizers } from '../src/data/products.js';
import { FREE_FROM, DELIVERY_PRICE, PROMOS } from '../src/lib/pricing.js';

const pick = (list) =>
  Object.fromEntries(list.map((p) => [String(p.id), { name: p.name, price: p.price }]));

mkdirSync('public', { recursive: true });
writeFileSync(
  'public/catalog.json',
  JSON.stringify(
    {
      items: { plant: pick(products), planter: pick(planters), care: pick(fertilizers) },
      freeFrom: FREE_FROM,
      delivery: DELIVERY_PRICE,
      promos: PROMOS,
    },
    null,
    2
  )
);
console.log('catalog.json готов');