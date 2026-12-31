// credit: veyzzdev
window.DC = {
  send: (name, payload) => window.callEvent?.(name, JSON.stringify(payload ?? {})),
  on: (name, work) => window.addEventListener(name, (event) => work(event.detail ?? {})),
  el(tag, props = {}, ...children) {
    const node = document.createElement(tag);
    for (const [key, value] of Object.entries(props)) {
      if (key === "class") node.className = value;
      else if (key === "style") Object.assign(node.style, value);
      else if (key.startsWith("on")) node.addEventListener(key.slice(2), value);
      else if (key in node) node[key] = value;
      else node.setAttribute(key, value);
    }
    node.append(...children.flat(Infinity).filter((child) => child !== null && child !== undefined && child !== false));
    return node;
  },
  icon(name) {
    const holder = document.createElement("span");
    holder.className = "dc-icon";
    holder.setAttribute("aria-hidden", "true");
    holder.innerHTML = `<svg viewBox="0 0 24 24">${DC.icons[name] ?? DC.icons.star}</svg>`;
    return holder;
  },
  toast(text) {
    document.querySelector(".dc-toast")?.remove();
    const node = DC.el("div", { class: "dc-toast", role: "status" }, String(text));
    document.body.append(node);
    setTimeout(() => node.remove(), 3500);
  },
  ask(question, actionLabel, work, refused) {
    const close = () => veil.remove();
    const cancel = () => { close(); refused?.(); };
    const yes = DC.el("button", { class: "dc-button danger", onclick: () => { close(); work(); } }, actionLabel);
    const veil = DC.el("div", { class: "dc-veil", role: "dialog", "aria-label": question },
      DC.el("div", { class: "dc-ask" }, DC.el("p", {}, question),
        DC.el("div", { class: "dc-row" }, DC.el("button", { class: "dc-button", onclick: cancel }, "Cancel"), yes)));
    document.body.append(veil);
    yes.focus();
  },
  icons: {
    star: '<path d="M12 3l2.6 6.2 6.4.5-4.9 4.2 1.5 6.4L12 16.9l-5.6 3.4 1.5-6.4L3 9.7l6.4-.5z"/>',
    body: '<circle cx="12" cy="6" r="3"/><path d="M5 21c0-6 3-9 7-9s7 3 7 9"/>',
    face: '<path d="M6 10c0-4 2.5-6 6-6s6 2 6 6c0 6-3 10-6 10s-6-4-6-10z"/><path d="M9.5 10v.5M14.5 10v.5M10 15c1.2 1 2.8 1 4 0"/>',
    eye: '<path d="M2.5 12C5 7.5 8.5 6 12 6s7 1.5 9.5 6c-2.5 4.5-6 6-9.5 6s-7-1.5-9.5-6z"/><circle cx="12" cy="12" r="2.5"/>',
    hair: '<path d="M5 20c-1-9 1-16 7-16s8 7 7 16"/><path d="M8 20c0-6-.5-8 2-11 2 2 5 2 6 4 .6 2 .2 4 .2 7"/>',
    skin: '<path d="M12 3c4 5 6 8 6 11a6 6 0 0 1-12 0c0-3 2-6 6-11z"/>',
    robe: '<path d="M9 3l3 3 3-3 4 4-2 4v10H7V11L5 7z"/><path d="M12 6v15"/>',
    book: '<path d="M4 5c3-1.5 6-1 8 1 2-2 5-2.5 8-1v14c-3-1.5-6-1-8 1-2-2-5-2.5-8-1z"/><path d="M12 6v14"/>',
    people: '<circle cx="9" cy="8" r="3"/><path d="M3 20c0-5 2.5-7 6-7s6 2 6 7M15 5.5a3 3 0 0 1 0 5M17.5 13.5c2.3 1 3.5 3 3.5 6.5"/>',
    dice: '<path d="M12 2.5l8.5 5v9L12 21.5l-8.5-5v-9z"/><path d="M3.5 7.5L12 12l8.5-4.5M12 12v9.5"/>',
    undo: '<path d="M8 5L4 9l4 4"/><path d="M4 9h9a6 6 0 0 1 0 12h-3"/>',
    voice: '<path d="M4 10v4h3l5 4V6L7 10z"/><path d="M15.5 9c1.5 2 1.5 4 0 6M18 6.5c3 3.5 3 7.5 0 11"/>',
    fire: '<path d="M12 3c1 4 5 6 5 11a5 5 0 0 1-10 0c0-2 1-3 2-4 .5 1.5 1 2 2 2.5C12 9.5 10.5 7 12 3z"/>',
    force: '<path d="M4 7h10a3 3 0 1 0-3-3M4 12h14a3 3 0 1 1-3 3M4 17h7a2.5 2.5 0 1 1-2.5 2.5"/>',
    control: '<path d="M12 3v18M4.2 7.5l15.6 9M19.8 7.5l-15.6 9"/>',
    utility: '<circle cx="12" cy="12" r="4"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M5 19l2-2M17 7l2-2"/>',
    dark: '<path d="M6 11a6 6 0 0 1 12 0c0 3-1.5 4-2 5v3H8v-3c-.5-1-2-2-2-5z"/><circle cx="9.8" cy="11.5" r="1.2"/><circle cx="14.2" cy="11.5" r="1.2"/>',
    shield: '<path d="M12 3l7 3v5c0 5-3 8-7 10-4-2-7-5-7-10V6z"/>',
    cup: '<path d="M7 4h10v5a5 5 0 0 1-10 0zM7 6H4c0 3 1 5 3.5 5M17 6h3c0 3-1 5-3.5 5M12 14v4M8 21h8M9.5 18h5"/>',
    lock: '<path d="M6 11h12v9H6zM8.5 11V8a3.5 3.5 0 0 1 7 0v3"/>',
  },
};
