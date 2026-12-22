// Простая разметка для текстов страниц:
//   «## Заголовок»  → подзаголовок
//   «- пункт»       → список
//   пустая строка   → новый абзац
//   {{company}}     → подстановка из настроек (строка с пустым значением скрывается)

export function fillTokens(text, values) {
  return String(text ?? '')
    .split('\n')
    .map((line) => {
      let drop = false;
      const out = line.replace(/\{\{(\w+)\}\}/g, (_, k) => {
        const v = values[k];
        if (v === undefined || v === null || String(v).trim() === '') {
          drop = true;
          return '';
        }
        return String(v);
      });
      return drop ? null : out;
    })
    .filter((l) => l !== null)
    .join('\n');
}

export function parseBlocks(text) {
  const out = [];
  let para = [];
  let list = null;

  const flushPara = () => {
    if (para.length) out.push({ type: 'p', lines: para });
    para = [];
  };
  const flushList = () => {
    if (list) out.push({ type: 'ul', items: list });
    list = null;
  };

  String(text ?? '')
    .replace(/\r\n/g, '\n')
    .split('\n')
    .forEach((raw) => {
      const line = raw.trim();

      if (!line) {
        flushPara();
        flushList();
      } else if (line.startsWith('## ')) {
        flushPara();
        flushList();
        out.push({ type: 'h2', text: line.slice(3).trim() });
      } else if (line.startsWith('- ')) {
        flushPara();
        list = list || [];
        list.push(line.slice(2).trim());
      } else {
        flushList();
        para.push(line);
      }
    });

  flushPara();
  flushList();
  return out;
}

const LINKS = /(https?:\/\/[^\s<>"']+|[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,})/;

// E-mail и ссылки http(s) становятся кликабельными
export function inline(text) {
  return String(text)
    .split(LINKS)
    .map((p, i) => {
      if (i % 2 === 0) return p;

      if (!p.startsWith('http')) {
        return <a key={i} href={`mailto:${p}`}>{p}</a>;
      }

      const url = p.replace(/[.,;:!?)]+$/, '');
      return (
        <span key={i}>
          <a href={url} target="_blank" rel="noopener noreferrer">{url}</a>
          {p.slice(url.length)}
        </span>
      );
    });
}