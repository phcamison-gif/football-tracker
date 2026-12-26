/* =========================================================
   icons.js — Iconos vectoriales (SVG) que heredan el color del texto
   ========================================================= */
const Icons = {
  PATHS: {
    estadio: '<ellipse cx="12" cy="8" rx="9" ry="4"/><path d="M3 8v8c0 2.2 4 4 9 4s9-1.8 9-4V8"/><path d="M8 12v7M16 12v7"/>',
    tv: '<rect x="2" y="7" width="20" height="13" rx="2"/><path d="m8 3 4 4 4-4"/>',
    multi: '<rect x="3" y="3" width="8" height="8" rx="1.5"/><rect x="13" y="3" width="8" height="8" rx="1.5"/><rect x="3" y="13" width="8" height="8" rx="1.5"/><rect x="13" y="13" width="8" height="8" rx="1.5"/>',
    diferido: '<path d="m11 6-8 6 8 6zM21 6l-8 6 8 6z"/>',
    resumen: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M7 4v16M17 4v16M3 9h4M3 15h4M17 9h4M17 15h4"/>',
    pendiente: '<path d="M6 3h12M6 21h12M7 3v3c0 3 5 4 5 6s-5 3-5 6v3M17 3v3c0 3-5 4-5 6s5 3 5 6v3"/>',
    balon: '<circle cx="12" cy="12" r="9"/><path d="m12 8 4 3-1.5 4.5h-5L8 11zM12 8V3M16 11l4.5-2M14.5 15.5l2.5 4M9.5 15.5l-2.5 4M8 11 3.500 9"/>',
    tarjeta: '<rect x="7" y="3" width="11" height="16" rx="2" transform="rotate(8 12 11)"/>',
    nota: '<path d="M5 3h10l4 4v14H5zM15 3v4h4M8 12h8M8 16h6"/>',
    estrella: '<path d="m12 3 2.8 5.7 6.2.9-4.5 4.4 1.1 6.2L12 17.3l-5.6 2.9 1.1-6.2L3 9.6l6.2-.9z"/>',
    camara: '<path d="M3 8h4l2-3h6l2 3h4v12H3z"/><circle cx="12" cy="13" r="3.5"/>',
    check: '<path d="m4 12 5 5L20 6"/>',
    cerrar: '<path d="M6 6l12 12M18 6 6 18"/>',
    izquierda: '<path d="m15 5-7 7 7 7"/>',
    derecha: '<path d="m9 5 7 7-7 7"/>'
  },
  get(name, cls = '') {
    return `<svg class="ico ${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${this.PATHS[name] || ''}</svg>`;
  }
};
