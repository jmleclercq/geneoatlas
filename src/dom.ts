type Child = Node | string | number | false | null | undefined;

/** Tiny element builder. Text is always inserted as text, so GEDCOM content cannot inject HTML. */
export function h<K extends keyof HTMLElementTagNameMap>(
  tag: K, props: Record<string, unknown> = {}, ...children: (Child | Child[])[]
): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v === undefined || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v as EventListener);
    else if (k === 'class') el.className = String(v);
    else el.setAttribute(k, v === true ? '' : String(v));
  }
  for (const c of children.flat()) {
    if (c !== false && c !== null && c !== undefined) el.append(c instanceof Node ? c : String(c));
  }
  return el;
}

export function fileButton(label: string, accept: string, onFile: (f: File) => void, cls = 'btn alt', camera = false) {
  const input = h('input', {
    type: 'file', accept, hidden: true, capture: camera ? 'environment' : undefined,
    onchange: () => { const f = input.files?.[0]; if (f) onFile(f); input.value = ''; },
  });
  const onkeydown = (e: KeyboardEvent) => { if (e.key === 'Enter') input.click(); };
  return h('label', { class: cls, tabindex: 0, onkeydown }, label, input);
}
