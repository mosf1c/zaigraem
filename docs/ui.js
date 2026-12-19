export function escapeHtml(value = '') {
  return String(value ?? '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
}

export function icon(name) {
  return `<svg class="icon" aria-hidden="true"><use href="./method-icons.svg#${name}"></use></svg>`;
}

export const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
export const transition = { duration: 230, easing: 'cubic-bezier(.2,.7,.25,1)' };

export function reveal(element, offset = 8) {
  if (reducedMotion()) return;
  element.getAnimations().filter(a => a.id === 'reveal').forEach(a => a.cancel());
  element.animate([
    { opacity: .48, transform: `translateY(${offset}px)` },
    { opacity: 1, transform: 'none' },
  ], { ...transition, id: 'reveal' });
}
