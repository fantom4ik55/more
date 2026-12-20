export const KIND_PATH = { plant: 'plant', planter: 'planter', care: 'fertilizer' };
export const KIND_LABEL_PL = { plant: 'Растения', planter: 'Кашпо', care: 'Уход' };
export const KIND_LABEL_ONE = { plant: 'Растение', planter: 'Кашпо', care: 'Уход' };

export const itemPath = (kind, id) => `/${KIND_PATH[kind]}/${id}`;

export const fmtPrice = (n) => {
  const v = Number(n);
  return `${Number.isInteger(v) ? v : v.toFixed(2).replace('.', ',')}\u00A0€`;
};

export const discount = (it) =>
  it.oldPrice && it.oldPrice > it.price ? Math.round((1 - it.price / it.oldPrice) * 100) : 0;

// «Свет: яркий рассеянный» → ['Свет', 'яркий рассеянный']
export function parseSpecs(text) {
  return String(text ?? '')
    .split('\n')
    .map((line) => {
      const i = line.indexOf(':');
      if (i < 1) return null;
      const k = line.slice(0, i).trim();
      const v = line.slice(i + 1).trim();
      return k && v ? [k, v] : null;
    })
    .filter(Boolean);
}

export function normalizeCatalog({ products = [], planters = [], fertilizers = [] }) {
  const out = [];

  const make = (kind, p, base) => {
    const images = [p.image, ...(Array.isArray(p.gallery) ? p.gallery : [])].filter(
      (x, i, a) => x && a.indexOf(x) === i
    );
    const specs = [...base.specs.filter(([, v]) => v), ...parseSpecs(p.specs)];

    out.push({
      kind,
      id: p.id,
      key: `${kind}-${p.id}`,
      path: itemPath(kind, p.id),
      name: p.name,
      sub: base.sub,
      group: base.group,
      price: Number(p.price),
      oldPrice: p.oldPrice ? Number(p.oldPrice) : null,
      badge: p.badge || '',
      tone: p.tone,
      color: p.color,
      variant: p.variant || 0,
      images,
      description: String(p.description || ''),
      specs,
      raw: p,
      thumb: { art: base.art, tone: p.tone, color: p.color, variant: p.variant || 0, image: images[0] || '', name: p.name },
    });
  };

  products.forEach((p) =>
    make('plant', p, {
      sub: p.latin || '',
      group: p.category || 'Растения',
      art: 'plant',
      specs: [['Латинское название', p.latin], ['Категория', p.category]],
    })
  );

  planters.forEach((p) =>
    make('planter', p, {
      sub: [p.material, p.size].filter(Boolean).join(' · '),
      group: p.material || 'Кашпо',
      art: 'planter',
      specs: [['Материал', p.material], ['Размер', p.size]],
    })
  );

  fertilizers.forEach((p) =>
    make('care', p, {
      sub: [p.note, p.volume].filter(Boolean).join(' · '),
      group: 'Уход',
      art: 'bottle',
      specs: [['Объём', p.volume], ['Назначение', p.note]],
    })
  );

  return out;
}