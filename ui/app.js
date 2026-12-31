// credit: veyzzdev
const { el, send, on } = DC;
const $ = (id) => document.getElementById(id);
let data = { online: [], away: [] };
function draw() {
  const wanted = $("search").value.trim().toLowerCase();
  const seen = (...names) => names.some((name) => name.toLowerCase().includes(wanted));
  const row = (name, note, action) => el("div", { class: "row" }, el("div", {}, el("h3", {}, name), el("p", { class: "dc-muted" }, note)), action);
  const online = data.online.filter(({ name, nickname }) => seen(name, nickname)).map(({ id, name, nickname, admin, allowed, flying }) => row(name, [name !== nickname && nickname, flying ? "In the air" : "Online"].filter(Boolean).join(", "),
    admin ? el("span", { class: "always" }, "Admin") : el("button", { class: `switch ${allowed ? "on" : ""}`, role: "switch", "aria-checked": String(allowed), "aria-label": `${name} can fly`, onclick: () => send("set", { player: id, on: !allowed }) }, el("i"))));
  const away = data.away.filter(({ name }) => seen(name)).map(({ id, name }) => row(name, "Offline", el("button", { class: "dc-button", onclick: () => send("take", { id }) }, "Take away")));
  $("list").replaceChildren(...(online.length + away.length ? [...online, ...away] : [el("p", { class: "dc-muted" }, "No player with that name.")]));
}
on("view", (detail) => { data = detail; draw(); });
on("notify", ({ text }) => DC.toast(text));
$("search").addEventListener("input", draw);
$("close").addEventListener("click", () => send("close"));
addEventListener("keydown", (event) => { if (event.key === "Escape") send("close"); });
send("ready");
