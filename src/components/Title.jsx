// lines: ['Обычная строка', { em: 'курсивная строка' }]
export default function Title({ as: Tag = 'h2', className = 'section__title', lines }) {
  return (
    <Tag className={`${className} js-title`}>
      {lines.map((l, i) => {
        const em = typeof l !== 'string';
        return (
          <span className="line" key={i}>
            <span className={`line__inner ${em ? 'is-em' : ''}`}>{em ? l.em : l}</span>
          </span>
        );
      })}
    </Tag>
  );
}