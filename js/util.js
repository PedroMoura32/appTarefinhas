/* Utilitários gerais: datas locais (nunca UTC) e criação de elementos. */
const Util = (() => {
  'use strict';

  /** Data local no formato AAAA-MM-DD. */
  function todayISO(d = new Date()) {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }

  function parseISO(iso) {
    const [y, m, d] = iso.split('-').map(Number);
    return new Date(y, m - 1, d);
  }

  function addDays(iso, n) {
    const d = parseISO(iso);
    d.setDate(d.getDate() + n);
    return todayISO(d);
  }

  /** 0 = domingo ... 6 = sábado */
  function weekday(iso) {
    return parseISO(iso).getDay();
  }

  function formatLong(iso) {
    return parseISO(iso).toLocaleDateString('pt-BR', {
      weekday: 'long', day: 'numeric', month: 'long',
    });
  }

  function formatShort(iso) {
    return parseISO(iso).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
  }

  function uid() {
    return Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  }

  /**
   * Cria um elemento. Props: class, text, style, on<Evento>, demais viram atributos.
   * Filhos: strings viram texto (nunca HTML); null/false são ignorados.
   */
  function el(tag, props = {}, ...children) {
    const node = document.createElement(tag);
    for (const [key, value] of Object.entries(props)) {
      if (value === null || value === undefined || value === false) continue;
      if (key === 'class') node.className = value;
      else if (key === 'text') node.textContent = value;
      else if (key.startsWith('on') && typeof value === 'function') {
        node.addEventListener(key.slice(2).toLowerCase(), value);
      } else node.setAttribute(key, value === true ? '' : value);
    }
    for (const child of children.flat()) {
      if (child === null || child === undefined || child === false) continue;
      node.append(child instanceof Node ? child : document.createTextNode(String(child)));
    }
    return node;
  }

  /**
   * Troca o conteúdo de um elemento. Partes ausentes (null/false) são ignoradas —
   * replaceChildren puro escreveria o texto "null" na tela.
   */
  function fill(node, ...children) {
    node.replaceChildren(...children.flat().filter((c) => c !== null && c !== undefined && c !== false));
  }

  return { todayISO, parseISO, addDays, weekday, formatLong, formatShort, uid, el, fill };
})();
