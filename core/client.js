// credit: veyzzdev
globalThis.DevCore = {
  mount(resource, page, handlers, options = {}) {
    let view = null;
    let ready = false;
    let shown = false;
    let queue = [];
    const url = `fw://resources/${resource}/ui/${page}`;
    const emit = (name, payload) => {
      if (ready) Web.emit(view, name, payload ?? {});
      else queue.push([name, payload ?? {}]);
    };
    const create = () => {
      if (view !== null) return;
      view = Web.createView(url, { visible: shown, focus: false, zIndex: options.zIndex ?? 10 });
      Web.on(view, "ready", () => {
        ready = true;
        const waiting = queue;
        queue = [];
        waiting.forEach(([name, payload]) => Web.emit(view, name, payload));
      });
      let reports = 0;
      Events.on("browserConsoleMessage", (event) => {
        if (event?.viewId !== view || event.severity !== "error" || ++reports > 5) return;
        Events.emitServer(`${resource}:pageError`, { text: `${event.source}:${event.line} ${event.message}`.slice(-600) });
      });
      Web.on(view, "close", () => (handlers.close ? handlers.close() : api.hide()));
      for (const [name, work] of Object.entries(handlers)) if (name !== "close") Web.on(view, name, (payload) => work(payload ?? {}));
    };
    const api = {
      emit,
      isShown: () => shown,
      show() {
        create();
        shown = true;
        Web.showView(view);
        if (options.passive) return;
        Web.focusView(view);
        Events.emit("devcore:window", { from: resource, open: true });
      },
      hide() {
        shown = false;
        if (view === null) return;
        Web.hideView(view);
        if (options.passive) return;
        Web.focusView(view, false);
        Events.emit("devcore:window", { from: resource, open: false });
      },
    };
    return api;
  },
  notices(resource, getPage) {
    Events.on(`${resource}:notify`, (notice) => {
      const { text } = notice;
      const page = getPage?.();
      if (Events.listenerCount?.("devcore:notice") > 0) Events.emit("devcore:notice", { ...notice, from: resource });
      else if (page?.isShown()) page.emit("notify", { text });
      else Game.notify(text);
    });
  },
};
