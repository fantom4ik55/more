export const isSoldOut = (stock) => typeof stock === 'number' && stock < 1;

// Надпись поверх фото. hide: когда уже показана надпись про бронь
export function StockRibbon({ stock, hide = false }) {
  if (hide || !isSoldOut(stock)) return null;
  return <span className="rsv-ribbon">Нет в наличии</span>;
}

// «Осталось 2 шт.» для заканчивающихся товаров
export function StockNote({ stock }) {
  if (typeof stock !== 'number' || stock < 1 || stock > 3) return null;
  return <p className="stock-note">Осталось {stock} шт.</p>;
}