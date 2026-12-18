// For the tests only: just enough of a page for Preact to draw a game and for a test to press its keys (the project has
// no DOM package, and the typed games are worth playing from end to end for every item of the content).
//
//   const page = openPage();            installs window and document
//   page.find('typing-key')             the elements with this class
//   page.html()                         the page as text: tags, attributes, words
//   page.words()                        what a child or a screen reader can get from it: the words (letters that stand in
//                                       separate spans are put together), labels and data- attributes
//   fire(el, 'pointerdown')             runs its handlers (they do not bubble)
//   page.key('Enter')                   a key of a real keyboard
//   page.close()
class Node {
  constructor(type, name) {
    Object.assign(this, { nodeType: type, nodeName: name, localName: name, childNodes: [], parentNode: null, ownerDocument: globalThis.document, listeners: {} });
  }
  get firstChild() { return this.childNodes[0] ?? null; }
  get nextSibling() { return this.parentNode?.childNodes[this.parentNode.childNodes.indexOf(this) + 1] ?? null; }
  insertBefore(el, before) {
    el.remove();
    const at = before ? this.childNodes.indexOf(before) : -1;
    this.childNodes.splice(at < 0 ? this.childNodes.length : at, 0, el);
    el.parentNode = this;
    return el;
  }
  appendChild(el) { return this.insertBefore(el, null); }
  removeChild(el) { el.remove(); return el; }
  remove() {
    if (this.parentNode) this.parentNode.childNodes.splice(this.parentNode.childNodes.indexOf(this), 1);
    this.parentNode = null;
  }
  contains(el) { return el === this || this.childNodes.some((c) => c.contains(el)); }
  addEventListener(type, fn) { this.listeners[type] = fn; }
  removeEventListener(type) { delete this.listeners[type]; }
}

class Element extends Node {
  constructor(name) {
    super(1, name);
    Object.assign(this, { attrs: {}, dataset: {}, style: { setProperty() {} }, namespaceURI: 'http://www.w3.org/1999/xhtml' });
  }
  get attributes() { return Object.entries(this.attrs).map(([name, value]) => ({ name, value })); }
  setAttribute(k, v) { this.attrs[k] = String(v); }
  removeAttribute(k) { delete this.attrs[k]; }
  getAttribute(k) { return this.attrs[k] ?? null; }
  getBoundingClientRect() { return { left: 0, top: 0, width: 10, height: 10 }; }
}

const walk = (el, visit) => { visit(el); el.childNodes.forEach((c) => walk(c, visit)); };
const print = (el) => (el.nodeType === 3 ? el.data
  : `<${el.localName}${Object.entries(el.attrs).map(([k, v]) => ` ${k}="${v}"`).join('')}>${el.childNodes.map(print).join('')}</${el.localName}>`);

const LETTER = /^(b|i)$|^(typing-slot|reading-l)\b/; // one letter of a word: no space after it
const readOut = (el) => {
  if (el.nodeType === 3) return el.data;
  const attrs = Object.entries(el.attrs).filter(([k]) => /^(aria-label|alt|title|data-.*)$/.test(k)).map(([, v]) => ` ${v} `).join('');
  const gap = LETTER.test(el.localName) || LETTER.test(el.attrs.class ?? '') ? '' : ' ';
  return `${gap}${attrs}${el.childNodes.map(readOut).join('')}${gap}`;
};

export function fire(el, type, init = {}) {
  el.listeners[type.toLowerCase()]?.call(el, { type, currentTarget: el, target: el, button: 0, detail: 1, preventDefault() {}, ...init });
}

export function openPage() {
  const before = { window: globalThis.window, document: globalThis.document };
  const win = new Node(0, 'window');
  win.innerHeight = 800;
  const text = (data) => Object.assign(new Node(3, '#text'), { data });
  globalThis.window = win;
  globalThis.document = { createElement: (n) => new Element(n), createElementNS: (_, n) => new Element(n), createTextNode: text };
  const root = new Element('main');
  const page = {
    root,
    all(test) {
      const out = [];
      walk(root, (el) => el.nodeType === 1 && test(el) && out.push(el));
      return out;
    },
    find(cls) { return this.all((el) => ` ${el.attrs.class ?? ''} `.includes(` ${cls} `)); },
    html: () => print(root),
    words: (skip) => {
      const cut = skip ? page.find(skip) : [];
      const at = cut.map((el) => el.childNodes.splice(0));
      const out = readOut(root);
      cut.forEach((el, i) => { el.childNodes = at[i]; });
      return out;
    },
    key: (key, init = {}) => fire(win, 'keydown', { key, ...init }),
    close() { Object.assign(globalThis, before); },
  };
  return page;
}
