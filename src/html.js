class Raw {
  constructor(value) { this.value = value; }
  toString() { return this.value; }
}
const ENTITIES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const render = (v) => {
  if (v === null || v === undefined || v === false) return '';
  if (Array.isArray(v)) return v.map(render).join('');
  if (v instanceof Raw) return v.value;
  return String(v).replace(/[&<>"']/g, (c) => ENTITIES[c]);
};
/** Template que escapa tudo por padrão. */
export const html = (strings, ...values) => new Raw(strings.reduce((out, s, i) => out + render(values[i - 1]) + s));
