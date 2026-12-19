let pending = null;

export function requestFocus(target) {
  pending = target;
  window.dispatchEvent(new Event('greenery:focus'));
}

export function takePending(kind) {
  if (pending && pending.kind === kind) {
    const p = pending;
    pending = null;
    return p;
  }
  return null;
}

// Короткая подсветка карточки
export function pulse(el) {
  if (!el) return;
  el.classList.remove('is-hit');
  void el.offsetWidth;
  el.classList.add('is-hit');
  setTimeout(() => el.classList.remove('is-hit'), 2600);
}