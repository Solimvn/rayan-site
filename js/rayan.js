/* Rayan — moteur de rendu des pages */
(function () {
  class DCLogic {
    constructor(props) { this.props = props || {}; this.state = {}; }
    setState(p) { const next = typeof p === 'function' ? p(this.state, this.props) : p; this.state = Object.assign({}, this.state, next); schedule(); }
    forceUpdate() { schedule(); }
  }
  window.DCLogic = DCLogic;

  const HOLE = /\{\{\s*([^}]*?)\s*\}\}/g;
  const WHOLE = /^\s*\{\{\s*([^}]*?)\s*\}\}\s*$/;
  function lookup(expr, scope) {
    if (expr === 'true') return true;
    if (expr === 'false') return false;
    if (expr === 'null') return null;
    if (/^-?\d+(\.\d+)?$/.test(expr)) return Number(expr);
    if (/^(['"]).*\1$/.test(expr)) return expr.slice(1, -1);
    const parts = expr.split('.');
    let v = scope;
    for (const p of parts) { if (v == null) return undefined; v = v[p]; }
    return v;
  }
  const str = (v) => (v == null || v === false ? '' : String(v));

  function renderKids(tpl, scope, out) {
    for (const node of tpl.childNodes) renderNode(node, scope, out);
    return out;
  }
  function renderNode(node, scope, out) {
    if (node.nodeType === 3) { out.push(document.createTextNode(node.nodeValue.replace(HOLE, (_, e) => str(lookup(e, scope))))); return; }
    if (node.nodeType !== 1) return;
    const tag = node.localName;
    if (tag === 'sc-if') {
      const m = WHOLE.exec(node.getAttribute('value') || '');
      if (m && lookup(m[1], scope)) renderKids(node, scope, out);
      return;
    }
    if (tag === 'sc-for') {
      const m = WHOLE.exec(node.getAttribute('list') || '');
      const list = m ? lookup(m[1], scope) : null;
      const as = node.getAttribute('as') || 'item';
      (list || []).forEach((it, i) => { const s = Object.create(scope); s[as] = it; s.$index = i; renderKids(node, s, out); });
      return;
    }
    if (tag === 'dc-import' || tag === 'helmet') return;
    const el = document.createElementNS(node.namespaceURI, node.localName);
    for (const a of node.attributes) {
      if (a.name.startsWith('hint-')) continue;
      const m = WHOLE.exec(a.value);
      if (a.name.startsWith('on')) { if (m) { const fn = lookup(m[1], scope); if (typeof fn === 'function') (el.__h || (el.__h = {}))[a.name.slice(2)] = fn; } continue; }
      if (m) { const v = lookup(m[1], scope); if (v === false || v == null) continue; el.setAttribute(a.name, v === true ? '' : String(v)); }
      else el.setAttribute(a.name, a.value.indexOf('{{') < 0 ? a.value : a.value.replace(HOLE, (_, e) => str(lookup(e, scope))));
    }
    renderKids(node.content || node, scope, []).forEach((k) => el.appendChild(k));
    out.push(el);
  }

  const LIVE = { value: 1, checked: 1, selected: 1 };
  function morph(oldParent, kids) {
    const old = Array.from(oldParent.childNodes);
    kids.forEach((n, i) => {
      const o = old[i];
      if (!o) { oldParent.appendChild(n); return; }
      if (o.nodeType !== n.nodeType || o.nodeName !== n.nodeName) { oldParent.replaceChild(n, o); return; }
      if (n.nodeType === 3) { if (o.nodeValue !== n.nodeValue) o.nodeValue = n.nodeValue; return; }
      for (const a of Array.from(o.attributes)) if (!n.hasAttribute(a.name) && !LIVE[a.name]) o.removeAttribute(a.name);
      for (const a of n.attributes) if (o.getAttribute(a.name) !== a.value && !(LIVE[a.name] && o.hasAttribute(a.name))) o.setAttribute(a.name, a.value);
      if (n.hasAttribute('value') && 'value' in o && o !== document.activeElement && o.value !== n.getAttribute('value')) o.value = n.getAttribute('value');
      o.__h = n.__h;
      morph(o, Array.from(n.childNodes));
    });
    for (let i = old.length - 1; i >= kids.length; i--) oldParent.removeChild(old[i]);
  }

  let comp, root, tpl, pending = false;
  function draw() { pending = false; morph(root, renderKids(tpl, comp.renderVals() || {}, [])); }
  function schedule() { if (!pending && root) { pending = true; requestAnimationFrame(draw); } }

  ['click', 'input', 'change', 'submit', 'focusout'].forEach((type) => {
    document.addEventListener(type, (e) => {
      for (let n = e.target; n && n !== document; n = n.parentNode) {
        const t0 = e.target || {};
        const fileLike = t0.type === 'file' || t0.type === 'checkbox' || t0.tagName === 'SELECT';
        const fn = n.__h && (type === 'change' ? (fileLike ? n.__h.change : null) : (n.__h[type] || (type === 'input' && !fileLike ? n.__h.change : null) || (type === 'focusout' ? n.__h.blur : null)));
        if (fn) { fn(e); break; }
      }
    });
  });

  window.addEventListener('DOMContentLoaded', () => {
    tpl = document.getElementById('page-template').content;
    root = document.getElementById('page');
    comp = new Component({});
    if (!comp.state) comp.state = {};
    draw();
    if (comp.componentDidMount) comp.componentDidMount();
    if (location.hash) { const t = document.getElementById(location.hash.slice(1)); if (t) setTimeout(() => t.scrollIntoView(), 50); }
  });
})();
