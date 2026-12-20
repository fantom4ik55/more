// Поиск по каталогу: по началу слов, без учёта регистра и ё/е

const EN2RU = {
  q: 'й', w: 'ц', e: 'у', r: 'к', t: 'е', y: 'н', u: 'г', i: 'ш', o: 'щ', p: 'з', '[': 'х', ']': 'ъ',
  a: 'ф', s: 'ы', d: 'в', f: 'а', g: 'п', h: 'р', j: 'о', k: 'л', l: 'д', ';': 'ж', "'": 'э',
  z: 'я', x: 'ч', c: 'с', v: 'м', b: 'и', n: 'т', m: 'ь', ',': 'б', '.': 'ю',
};

export const KIND_LABEL = { plant: 'Растение', planter: 'Кашпо', care: 'Уход' };
export const KIND_HASH = { plant: '#plants', planter: '#planters', care: '#fertilizers' };

export const norm = (s) =>
  String(s ?? '')
    .toLowerCase()
    .replace(/ё/g, 'е')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');

export const tokenize = (s) => norm(s).split(/[^\p{L}\p{N}]+/u).filter(Boolean);

// Набрано латиницей на русской раскладке: «vjycnthf» → «монстера»
export function fixLayout(raw) {
  const s = String(raw || '').toLowerCase();
  if (/[а-яё]/.test(s) || !/[a-z]/.test(s)) return '';
  const out = [...s].map((ch) => EN2RU[ch] ?? ch).join('');
  return out === s ? '' : out;
}

function make(kind, p, title, sub, fields, thumb) {
  const words = [];
  fields.forEach(([text, weight]) => {
    tokenize(text).forEach((w) => words.push({ w, weight }));
  });

  return {
    kind,
    id: p.id,
    key: `${kind}-${p.id}`,
    title,
    sub,
    price: p.price,
    raw: p,
    thumb: { ...thumb, name: title },
    words,
  };
}

export function buildIndex({ products = [], planters = [], fertilizers = [] }) {
  const items = [];

  products.forEach((p) =>
    items.push(
      make(
        'plant',
        p,
        p.name,
        [p.latin, p.category].filter(Boolean).join(' · '),
        [[p.name, 3], [p.latin, 2], [p.category, 1.5], ['растение цветок', 1]],
        { art: 'plant', tone: p.tone, color: p.color, variant: p.variant, image: p.image }
      )
    )
  );

  planters.forEach((p) =>
    items.push(
      make(
        'planter',
        p,
        p.name,
        [p.material, p.size].filter(Boolean).join(' · '),
        [[p.name, 3], ['кашпо горшок', 2], [p.material, 1.5], [p.size, 1]],
        { art: 'planter', tone: p.tone, color: p.color, variant: p.variant, image: p.image }
      )
    )
  );

  fertilizers.forEach((p) =>
    items.push(
      make(
        'care',
        p,
        p.name,
        [p.note, p.volume].filter(Boolean).join(' · '),
        [[p.name, 3], ['удобрение удобрения подкормка уход', 2], [p.note, 1.5], [p.volume, 1]],
        { art: 'bottle', tone: p.tone, color: p.color, variant: 0, image: p.image || '' }
      )
    )
  );

  return items;
}

// loose = мягкий режим: окончания («фикусы») и совпадение внутри слова
function scan(index, tokens, loose) {
  const out = [];

  index.forEach((it, order) => {
    let total = 0;

    for (const t of tokens) {
      const stem = loose && t.length >= 5 ? t.slice(0, t.length - 2) : t;
      let best = 0;

      for (const { w, weight } of it.words) {
        let s = 0;
        if (w === t) s = weight * 12;
        else if (w.startsWith(t)) s = weight * 10;
        else if (loose && stem !== t && w.startsWith(stem)) s = weight * 6;
        else if (loose && t.length >= 3 && w.includes(t)) s = weight * 3;
        if (s > best) best = s;
      }

      if (!best) return;
      total += best;
    }

    out.push({ it, score: total, order });
  });

  out.sort((a, b) => b.score - a.score || a.order - b.order);
  return out.map((x) => x.it);
}

export function search(index, query, limit = 12) {
  const tokens = tokenize(query);
  if (!tokens.length) return { items: [], tokens: [], fixed: '' };

  let items = scan(index, tokens, false);
  if (!items.length) items = scan(index, tokens, true);
  if (items.length) return { items: items.slice(0, limit), tokens, fixed: '' };

  const fixed = fixLayout(query);
  if (fixed) {
    const ft = tokenize(fixed);
    let alt = scan(index, ft, false);
    if (!alt.length) alt = scan(index, ft, true);
    if (alt.length) return { items: alt.slice(0, limit), tokens: ft, fixed };
  }

  return { items: [], tokens, fixed: '' };
}