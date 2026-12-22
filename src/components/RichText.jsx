import { parseBlocks, inline } from '../lib/markup.jsx';

// Описание товара: «## Заголовок», «- пункт», пустая строка между абзацами
export default function RichText({ text }) {
  const blocks = parseBlocks(text);

  return (
    <div className="info__body">
      {blocks.map((b, i) => {
        if (b.type === 'h2') return <h2 key={i}>{b.text}</h2>;
        if (b.type === 'ul') {
          return (
            <ul key={i}>
              {b.items.map((t, j) => <li key={j}>{inline(t)}</li>)}
            </ul>
          );
        }
        return (
          <p key={i}>
            {b.lines.map((l, j) => (
              <span key={j}>
                {j > 0 && <br />}
                {inline(l)}
              </span>
            ))}
          </p>
        );
      })}
    </div>
  );
}