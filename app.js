/* Solo el 1 % · reto diario (web/PWA sin servidor).
   Datos: datos/retos.json (lo genera app/construir_banco.py desde las specs ya publicadas).
   Progreso: solo en este dispositivo (localStorage). Sin cuentas, sin cookies, sin analítica. */
"use strict";

const CANAL = {
  youtube: "https://www.youtube.com/@soloel1quiz",
  tiktok: "https://www.tiktok.com/@soloel1quiz",
};
const CLAVE = "soloel1.v1";
const TIEMPO = { texto: 15, imagen: 15, comparar: 12, ordenar: 20, error: 20, pistas: 20 };
const PISTA_CADA = 5;          // segundos entre pistas
const UNO_N = 10;              // preguntas del modo «Solo el 1 %»
const TEMA_N = 10;             // preguntas de una ronda por temas
const LETRAS = "ABCDEF";
const RAPIDA = 3;              // segundos para el logro «Rayo»
const TEMAS = {
  geografia: { icono: "🌎", nombre: "Geografía", color: "#19e3a1" },
  deporte: { icono: "⚽", nombre: "Deporte y fútbol", color: "#ffd23f" },
  ciencia: { icono: "🔬", nombre: "Ciencia y naturaleza", color: "#5cc8ff" },
  historia: { icono: "🏛️", nombre: "Historia", color: "#ff9f5c" },
  mixto: { icono: "🧠", nombre: "Cultura general", color: "#b18cff" },
};
const LOGROS = [
  { id: "primero", icono: "🎯", nombre: "Primer reto", desc: "Termina tu primer reto", ok: e => e.stats.partidas >= 1 },
  { id: "pleno", icono: "💯", nombre: "Pleno", desc: "Acierta todas las preguntas de un reto", ok: e => e.stats.plenos >= 1 },
  { id: "rayo", icono: "⚡", nombre: "Rayo", desc: `Acierta una pregunta en menos de ${RAPIDA} segundos`, ok: e => e.stats.rapidas >= 1 },
  { id: "racha3", icono: "🔥", nombre: "En racha", desc: "Juega el reto de hoy 3 días seguidos", ok: e => e.diario.mejor >= 3 },
  { id: "racha7", icono: "📅", nombre: "Semana completa", desc: "7 días seguidos con el reto de hoy", ok: e => e.diario.mejor >= 7 },
  { id: "racha30", icono: "👑", nombre: "Un mes entero", desc: "30 días seguidos con el reto de hoy", ok: e => e.diario.mejor >= 30 },
  { id: "retos10", icono: "📚", nombre: "Coleccionista", desc: "Juega 10 retos distintos del archivo", ok: e => Object.keys(e.jugados).length >= 10 },
  { id: "retos25", icono: "🗂️", nombre: "Archivero", desc: "Juega 25 retos distintos del archivo", ok: e => Object.keys(e.jugados).length >= 25 },
  { id: "temas", icono: "🌈", nombre: "Todoterreno", desc: "Juega una ronda de cada tema", ok: e => Object.keys(TEMAS).every(t => e.stats.temas[t]) },
  { id: "uno5", icono: "💀", nombre: "Valiente", desc: `5 aciertos en el modo 1 % (de ${UNO_N})`, ok: e => e.uno.mejor >= 5 },
  { id: "uno8", icono: "🧠", nombre: "Eres del 1 %", desc: `8 aciertos en el modo 1 % (de ${UNO_N})`, ok: e => e.uno.mejor >= 8 },
  { id: "puntos", icono: "💎", nombre: "10.000 puntos", desc: "Suma 10.000 puntos entre todas tus partidas", ok: e => e.stats.puntos >= 10000 },
];

let RETOS = [];                // publicados, del más antiguo al más reciente
let partida = null;
let reloj = null;
let espera = null;             // pausa de la cortinilla «Pregunta final»
let filtroArchivo = "todos";

/* ---------------------------------------------------------------- utilidades */
function el(tag, attrs, ...hijos) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k === "class") n.className = v;
    else if (k === "style" && typeof v === "object") for (const [p, x] of Object.entries(v)) p.startsWith("--") ? n.style.setProperty(p, x) : (n.style[p] = x);
    else if (k.startsWith("on")) n.addEventListener(k.slice(2), v);
    else n.setAttribute(k, v === true ? "" : v);
  }
  for (const h of hijos.flat()) if (h != null && h !== false) n.append(h.nodeType ? h : String(h));
  return n;
}
const $app = () => document.getElementById("app");
function pinta(...nodos) {
  pararReloj();
  document.querySelector(".cortina")?.remove();
  const a = $app(); a.replaceChildren(...nodos); window.scrollTo(0, 0);
}
function aviso(txt) {
  const a = document.getElementById("aviso"); a.textContent = txt; a.hidden = false;
  clearTimeout(aviso.t); aviso.t = setTimeout(() => (a.hidden = true), 2600);
}
function cargar() { try { return JSON.parse(localStorage.getItem(CLAVE)) || {}; } catch { return {}; } }
function guardar(e) { try { localStorage.setItem(CLAVE, JSON.stringify(e)); } catch { /* modo privado */ } }
function estado() {
  const e = cargar();
  e.jugados ??= {}; e.diario ??= { racha: 0, mejor: 0, ultimo: null, dias: {} }; e.uno ??= { mejor: 0 };
  e.ajustes ??= { sonido: true }; e.logros ??= {}; e.temas ??= {};
  if (!e.stats) {   // quien ya jugaba antes de las estadísticas: se cuentan sus retos terminados
    const j = Object.values(e.jugados);
    e.stats = { partidas: j.length, preguntas: j.reduce((s, x) => s + x.total, 0), aciertos: j.reduce((s, x) => s + x.aciertos, 0),
      plenos: j.filter(x => x.aciertos === x.total).length, puntos: 0, rapidas: 0, temas: {} };
  }
  e.stats.temas ??= {};
  return e;
}
function diaClave(d = new Date()) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
function ayerClave() { const d = new Date(); d.setDate(d.getDate() - 1); return diaClave(d); }
function inicioHoy() { const d = new Date(); d.setHours(0, 0, 0, 0); return d.getTime(); }
function fechaCorta(iso) { return new Date(iso).toLocaleDateString("es", { day: "numeric", month: "short" }); }
function miles(n) { return n.toLocaleString("es-ES", { useGrouping: "always" }); }
function hash(s) { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; }
function mezcla(arr) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}
function urlBase() { return `${location.origin}${location.pathname}`; }
function urlReto(n) { return `${urlBase()}#/reto/${n}`; }
function urlShort(r) { return r.youtube ? `https://www.youtube.com/shorts/${r.youtube}` : CANAL.youtube; }
function estilo(nombre) { document.body.classList.toggle("desafio", nombre === "desafio"); }
function rachaActual(e) { const k = diaClave(); return e.diario.ultimo === k || e.diario.ultimo === ayerClave() ? e.diario.racha : 0; }
const menosMovimiento = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

/* ---------------------------------------------------------------- sonido y vibración
   Efectos propios del canal (recursos/sfx, creados por código). Se pueden apagar en la portada o en la partida. */
const SON = {};
let sonidoActivo = true;
function sonar(nombre, vol = 0.7) {
  if (!sonidoActivo) return;
  try {
    const a = (SON[nombre] ??= new Audio(`sonidos/${nombre}.mp3`));
    a.volume = vol; a.currentTime = 0; a.play().catch(() => {});
  } catch { /* sin audio */ }
}
function vibrar(ms) { try { navigator.vibrate?.(ms); } catch { /* nada */ } }
function botonSonido() {
  const b = el("button", { class: "sonido", "aria-label": "Sonido", "aria-pressed": String(sonidoActivo), onclick: () => {
    const e = estado(); sonidoActivo = e.ajustes.sonido = !sonidoActivo; guardar(e);
    b.textContent = sonidoActivo ? "🔊" : "🔇"; b.setAttribute("aria-pressed", String(sonidoActivo));
    if (sonidoActivo) sonar("acierto", 0.4);
  } }, sonidoActivo ? "🔊" : "🔇");
  return b;
}

/* ---------------------------------------------------------------- reto del día
   El mismo para todos en la misma fecha: se elige entre los retos publicados antes de hoy,
   en un orden fijo (hash del id) que recorre el archivo entero antes de repetir. */
function retoDeHoy() {
  const pool = RETOS.filter(r => Date.parse(r.fecha) < inicioHoy());
  const lista = (pool.length ? pool : RETOS).slice().sort((a, b) => hash(a.id) - hash(b.id));
  const d = new Date();
  const dia = Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 864e5);
  return lista[dia % lista.length];
}

/* ---------------------------------------------------------------- portada */
function vistaInicio() {
  estilo("clasico");
  const e = estado(), k = diaClave(), hecho = e.diario.dias[k];
  // si ya se jugó hoy, se enseña ese reto aunque el banco haya cambiado durante el día
  const hoy = (hecho && RETOS.find(r => r.id === hecho.id)) || retoDeHoy();
  const racha = rachaActual(e);
  const tema = TEMAS[hoy.tema] || TEMAS.mixto;
  const tarjetaHoy = el("section", { class: "tarjeta hoy" },
    el("div", { class: "hoy-cab" },
      el("p", { class: "etiqueta" }, "Reto de hoy"),
      el("span", { class: "tema-chip", style: { "--c": tema.color } }, `${tema.icono} ${tema.nombre}`)),
    el("h2", {}, `Reto #${hoy.n}`),
    el("p", {}, `${hoy.titulo} · ${hoy.preguntas.length} ${hoy.preguntas.length === 1 ? "pregunta" : "preguntas"}`),
    hecho
      ? [el("div", { class: "hecho" },
           el("span", { class: "hecho-rejilla" }, hecho.rejilla), el("b", {}, `${hecho.aciertos}/${hecho.total}`),
           hecho.puntos ? el("span", { class: "hecho-puntos" }, `${miles(hecho.puntos)} pts`) : null),
         el("p", {}, "Siguiente reto en ", el("span", { class: "cuenta", id: "cuenta" }, "…")),
         el("div", { class: "fila" },
           el("button", { class: "boton", onclick: () => compartirResultado(datosCompartir("diario", hoy, hecho.res || null, hecho.aciertos, hecho.total, hecho.puntos || 0, racha, hecho.rejilla)) }, "Compartir"),
           el("a", { class: "boton secundario", href: urlShort(hoy), target: "_blank", rel: "noopener" }, "▶ Ver Short"))]
      : el("div", { class: "fila" }, el("button", { class: "boton grande", onclick: () => empezar("diario", hoy) }, "▶ Jugar el reto de hoy")),
  );
  const nuevos = RETOS.filter(r => !e.jugados[r.id]).length;
  const nLogros = LOGROS.filter(l => e.logros[l.id]).length;
  const ultimo = RETOS[RETOS.length - 1];
  const pct = e.stats.preguntas ? Math.round(100 * e.stats.aciertos / e.stats.preguntas) : null;
  pinta(
    el("div", { class: "arriba" }, botonSonido()),
    el("h1", { class: "logo" }, el("span", { class: "solo" }, "SOLO EL"), el("span", { class: "uno" }, "1%")),
    el("p", { class: "lema" }, "Retos diarios de cultura general · ¿Eres del 1 %?"),
    el("div", { class: "racha" },
      el("span", { class: `chip ${racha ? "fuego" : ""}`, title: "Días seguidos jugando el reto de hoy" }, `🔥 Racha: ${racha}`),
      e.diario.mejor ? el("span", { class: "chip" }, `🏆 Mejor: ${e.diario.mejor}`) : null,
      e.stats.puntos ? el("span", { class: "chip" }, `💎 ${miles(e.stats.puntos)}`) : null),
    semana(e),
    tarjetaHoy,
    el("div", { class: "menu" },
      el("a", { class: "boton secundario", href: "#/archivo" }, el("span", { class: "ico" }, "📚"), "Archivo", el("small", {}, `${RETOS.length} retos · ${nuevos} sin jugar`)),
      el("a", { class: "boton secundario rojo", href: "#/uno" }, el("span", { class: "ico" }, "💀"), "Modo 1 %", el("small", {}, e.uno.mejor ? `Tu mejor: ${e.uno.mejor}/${UNO_N}` : "Solo preguntas finales")),
      el("a", { class: "boton secundario", href: "#/temas" }, el("span", { class: "ico" }, "🎲"), "Por temas", el("small", {}, `Rondas de ${TEMA_N} preguntas`)),
      el("a", { class: "boton secundario", href: "#/logros" }, el("span", { class: "ico" }, "🏅"), "Logros", el("small", {}, `${nLogros} de ${LOGROS.length}`))),
    e.stats.partidas ? el("div", { class: "stats" },
      dato(e.stats.partidas, e.stats.partidas === 1 ? "partida" : "partidas"),
      dato(pct != null ? `${pct} %` : "–", "aciertos"),
      dato(e.stats.plenos, e.stats.plenos === 1 ? "pleno" : "plenos")) : null,
    ultimo?.youtube ? el("a", { class: "tarjeta ultimo", href: urlShort(ultimo), target: "_blank", rel: "noopener" },
      el("span", { class: "play" }, "▶"),
      el("span", {}, el("small", {}, "Último Short en YouTube"), el("b", {}, `Reto #${ultimo.n} · ${ultimo.titulo}`))) : null,
    el("div", { class: "redes" },
      el("a", { class: "boton secundario", href: CANAL.youtube, target: "_blank", rel: "noopener" }, "▶ YouTube"),
      el("a", { class: "boton secundario", href: CANAL.tiktok, target: "_blank", rel: "noopener" }, "♪ TikTok")),
    el("p", { style: "text-align:center" }, el("a", { class: "enlace", href: "#/acerca" }, "Cómo funciona · licencias")),
  );
  if (hecho) cuentaAtras();
}
function dato(valor, texto) { return el("div", {}, el("b", {}, typeof valor === "number" ? miles(valor) : valor), el("small", {}, texto)); }
function semana(e) {
  const dias = [];
  for (let i = 6; i >= 0; i--) {
    const d = new Date(); d.setDate(d.getDate() - i);
    const k = diaClave(d), j = e.diario.dias[k], esHoy = i === 0;
    const letra = "DLMXJVS"[d.getDay()];
    dias.push(el("div", { class: `dia ${j ? (j.aciertos === j.total ? "pleno" : "jugado") : esHoy ? "hoy" : ""}`,
      title: j ? `${d.toLocaleDateString("es", { weekday: "long" })}: ${j.aciertos}/${j.total}` : "" },
      el("span", {}, letra), el("i", {}, j ? (j.aciertos === j.total ? "★" : `${j.aciertos}`) : esHoy ? "?" : "")));
  }
  return el("div", { class: "semana", "aria-label": "Tus últimos 7 días" }, dias);
}
function cuentaAtras() {
  const tick = () => {
    const n = document.getElementById("cuenta"); if (!n) return clearInterval(cuentaAtras.t);
    const fin = inicioHoy() + 864e5, s = Math.max(0, Math.floor((fin - Date.now()) / 1000));
    if (s === 0) return route();
    n.textContent = [s / 3600, (s % 3600) / 60, s % 60].map(x => String(Math.floor(x)).padStart(2, "0")).join(":");
  };
  clearInterval(cuentaAtras.t); tick(); cuentaAtras.t = setInterval(tick, 1000);
}

/* ---------------------------------------------------------------- archivo */
function vistaArchivo() {
  estilo("clasico");
  const e = estado();
  const filtros = [["todos", "Todos"], ["nuevos", "Sin jugar"], ...Object.entries(TEMAS).map(([k, t]) => [k, `${t.icono} ${t.nombre}`])];
  const lista = el("ul", { class: "lista" });
  const pintaLista = () => {
    const vis = RETOS.slice().reverse().filter(r => filtroArchivo === "todos" || (filtroArchivo === "nuevos" ? !e.jugados[r.id] : r.tema === filtroArchivo));
    lista.replaceChildren(...(vis.length ? vis.map(r => {
      const j = e.jugados[r.id], t = TEMAS[r.tema] || TEMAS.mixto;
      return el("li", {}, el("button", { onclick: () => empezar("reto", r) },
        el("span", { class: `num ${r.estilo === "desafio" ? "desafio" : ""}` }, `#${r.n}`),
        el("span", { class: "txt" }, el("b", {}, r.titulo), el("small", {}, `${t.icono} ${fechaCorta(r.fecha)} · ${r.preguntas.length} preguntas${r.estilo === "desafio" ? " · desafío" : ""}`)),
        el("span", { class: `estado ${j ? "hecho" : ""}` }, j ? `${j.aciertos === j.total ? "★" : "✓"} ${j.aciertos}/${j.total}` : "Jugar")));
    }) : [el("li", { class: "vacio" }, "¡Ya los has jugado todos! 🎉")]));
    chips.querySelectorAll("button").forEach(b => b.setAttribute("aria-pressed", String(b.dataset.f === filtroArchivo)));
  };
  const chips = el("div", { class: "filtros", role: "toolbar", "aria-label": "Filtrar retos" },
    filtros.map(([k, txt]) => el("button", { "data-f": k, onclick: () => { filtroArchivo = k; pintaLista(); } }, txt)));
  pintaLista();
  pinta(barra("Archivo de retos"), chips, lista);
}
function barra(titulo) {
  return el("div", { class: "barra" }, el("a", { class: "volver", href: "#/", "aria-label": "Volver al inicio" }, "←"), el("h1", {}, titulo));
}

/* ---------------------------------------------------------------- temas */
function vistaTemas() {
  estilo("clasico");
  const e = estado();
  const tarjetas = Object.entries(TEMAS).map(([k, t]) => {
    const retos = RETOS.filter(r => r.tema === k), n = retos.reduce((s, r) => s + r.preguntas.length, 0);
    if (!n) return null;
    const mejor = e.temas[k]?.mejor;
    return el("a", { class: "tema", href: `#/tema/${k}`, style: { "--c": t.color } },
      el("span", { class: "tema-ico" }, t.icono),
      el("span", { class: "txt" }, el("b", {}, t.nombre), el("small", {}, `${retos.length} retos · ${n} preguntas`)),
      el("span", { class: "tema-mejor" }, mejor != null ? `${mejor}/${Math.min(TEMA_N, n)}` : "Jugar"));
  });
  pinta(barra("Juega por temas"),
    el("p", { class: "intro" }, `Rondas de ${TEMA_N} preguntas al azar de los retos del canal. Cada ronda es distinta.`),
    el("div", { class: "temas" }, tarjetas));
}

/* ---------------------------------------------------------------- logros */
function vistaLogros() {
  estilo("clasico");
  const e = estado();
  const n = LOGROS.filter(l => e.logros[l.id]).length;
  pinta(barra("Logros"),
    el("div", { class: "logros-cab" }, el("b", {}, `${n} de ${LOGROS.length}`),
      el("div", { class: "barra-logros" }, el("i", { style: { width: `${(100 * n) / LOGROS.length}%` } }))),
    el("ul", { class: "logros" }, LOGROS.map(l => {
      const f = e.logros[l.id];
      return el("li", { class: f ? "si" : "no" }, el("span", { class: "medalla" }, f ? l.icono : "🔒"),
        el("span", { class: "txt" }, el("b", {}, l.nombre), el("small", {}, f ? `${l.desc} · ${fechaCorta(f)}` : l.desc)));
    })));
}
function revisarLogros(e) {
  const nuevos = LOGROS.filter(l => !e.logros[l.id] && l.ok(e));
  for (const l of nuevos) e.logros[l.id] = new Date().toISOString();
  return nuevos;
}

/* ---------------------------------------------------------------- acerca */
function vistaAcerca() {
  estilo("clasico");
  pinta(barra("Cómo funciona"), el("div", { class: "texto" },
    el("p", {}, "Cada día hay un reto nuevo, el mismo para todo el mundo, sacado de los retos que ya salieron en el canal ",
      el("a", { href: CANAL.youtube, target: "_blank", rel: "noopener" }, "Solo el 1 %"), ". Si lo juegas varios días seguidos, sube tu racha."),
    el("h2", {}, "Puntos"),
    el("p", {}, "Cada acierto vale 100 puntos, más hasta 100 de bonus si contestas rápido. La pregunta final de cada reto vale el doble."),
    el("h2", {}, "Modo 1 %"),
    el("p", {}, `${UNO_N} preguntas finales de distintos retos: son las que preparamos para ser las más difíciles de cada vídeo. No es un porcentaje medido: es el nivel con el que las diseñamos.`),
    el("h2", {}, "Por temas"),
    el("p", {}, `Rondas de ${TEMA_N} preguntas al azar de un mismo tema: geografía, deporte, ciencia, historia o cultura general.`),
    el("h2", {}, "Los datos"),
    el("p", {}, "Cada dato se comprobó con fuentes el día en que se publicó su reto. Algunos (récords, títulos, palmarés) pueden haber cambiado desde entonces: junto a cada reto ves su fecha."),
    el("h2", {}, "Privacidad"),
    el("p", {}, "No hay cuentas, cookies ni analítica. Tu racha, tus puntos y tus logros se guardan solo en este dispositivo."),
    el("h2", {}, "Licencias"),
    el("p", {}, "Tipografía Poppins (SIL Open Font License 1.1). Banderas de flag-icons (licencia MIT). Mapas dibujados con datos de Natural Earth (dominio público), con fronteras neutrales. Ilustraciones, monumentos y efectos de sonido creados por código para el canal."),
    el("p", {}, el("a", { href: "fuentes/OFL-Poppins.txt", target: "_blank" }, "Licencia de Poppins"), " · ",
      el("a", { href: "img/banderas/LICENSE-flag-icons.txt", target: "_blank" }, "Licencia de flag-icons")),
  ));
}

/* ---------------------------------------------------------------- partida */
function empezar(modo, reto) {
  let preguntas;
  if (modo === "uno") {
    preguntas = mezcla(RETOS).slice(0, UNO_N).map(r => ({ ...r.preguntas[r.preguntas.length - 1], reto: r }));
  } else if (modo === "tema") {
    const pool = RETOS.filter(r => r.tema === reto).flatMap(r => r.preguntas.map(q => ({ ...q, reto: r })));
    preguntas = mezcla(pool).slice(0, TEMA_N);
  } else {
    preguntas = reto.preguntas.map(q => ({ ...q, reto }));
  }
  partida = { modo, reto, preguntas, i: 0, res: [], puntos: 0, rapidas: 0 };
  if (location.hash !== "#/jugando") history.pushState(null, "", "#/jugando");
  estilo(modo === "uno" ? "desafio" : modo === "tema" ? "clasico" : reto.estilo);
  vistaPregunta();
}
const conFinal = p => (p.modo === "diario" || p.modo === "reto") && p.preguntas.length > 1;

function vistaPregunta() {
  const p = partida, q = p.preguntas[p.i], n = p.preguntas.length;
  const ultima = p.i === n - 1, esFinal = ultima && conFinal(p);   // en el modo 1 % todas lo son: no se repite la etiqueta
  const dur = TIEMPO[q.tipo] ?? 15;
  const progreso = el("div", { class: "progreso", "aria-hidden": "true" },
    p.preguntas.map((_, k) => el("i", { class: k < p.i ? (p.res[k] ? "bien" : "mal") : k === p.i ? "actual" : "" })));
  const origen = p.modo === "uno" || p.modo === "tema" ? `Reto #${q.reto.n} · ${fechaCorta(q.reto.fecha)}` : `Reto #${p.reto.n}`;
  const segundos = el("span", { class: "segundos", "aria-hidden": "true" }, String(dur));
  const cabeza = el("div", { class: "cabeza" },
    el("span", {}, `${origen} · ${p.i + 1}/${n}`),
    esFinal ? el("span", { class: "final" }, "PREGUNTA FINAL") : null,
    el("span", { class: "marcador-mini" }, `💎 ${miles(p.puntos)}`));
  const barraT = el("div", { class: "tiempo", role: "timer", "aria-label": `${dur} segundos` }, el("i", {}));

  const medio = [];
  let visorImg = null, indicios = null;
  if (q.ilus) medio.push(el("img", { class: "ilus", src: q.ilus, alt: "Ilustración de la pregunta" }));
  if (q.imagen) {
    const im = q.imagen;
    visorImg = el("img", { src: im.src, alt: "Imagen ampliada: ¿qué es?", draggable: "false" });
    visorImg.style.transformOrigin = `${im.foco[0] * 100}% ${im.foco[1] * 100}%`;
    visorImg.style.transform = `scale(${im.zoom})`;
    medio.push(el("div", { class: `visor ${im.src.includes("banderas") ? "bandera" : ""}` }, visorImg, el("span", { class: "lupa" }, "🔍 se aleja")));
  }
  if (q.tipo === "pistas") {
    indicios = el("ol", { class: "indicios" }, q.indicios.map((t, k) =>
      el("li", { class: k ? "cerrado" : "" }, k ? `🔒 Pista ${k + 1} en ${k * PISTA_CADA} s` : `💡 ${t}`)));
    medio.push(indicios);
  }
  if (q.tipo === "ordenar") {
    medio.push(el("ol", { class: "elementos" }, q.elementos.map((t, k) => el("li", {}, el("b", {}, k + 1), t))));
  }

  let opciones;
  if (q.tipo === "comparar") {
    const bots = q.items.map((it, k) => el("button", { class: "opcion-duelo", "data-k": k, onclick: () => responder(k) },
      it.bandera ? el("img", { src: it.bandera, alt: "" }) : null, it.nombre));
    opciones = el("div", { class: "duelo" }, bots[0], el("span", { class: "vs" }, "VS"), bots[1]);
  } else {
    const largo = q.opciones.some(o => o.length > 34);
    opciones = el("div", { class: "opciones" }, q.opciones.map((o, k) =>
      el("button", { class: `opcion ${largo ? "largo" : ""}`, "data-k": k, onclick: () => responder(k), style: { animationDelay: `${0.05 + k * 0.06}s` } },
        el("span", { class: "letra" }, LETRAS[k]), el("span", {}, o))));
  }

  pinta(el("div", { class: "barra" }, el("a", { class: "volver", href: "#/", "aria-label": "Salir del reto" }, "✕"), progreso, segundos),
    cabeza, el("h2", { class: "pregunta" }, q.texto), barraT, ...medio, opciones, el("div", { id: "despues" }));

  // reloj: barra de tiempo, segundos, imagen que se aleja y pistas que se desbloquean
  const arrancar = () => {
    const t0 = p.t0 = performance.now();
    let ultimoSeg = dur;
    if (visorImg) {
      visorImg.getBoundingClientRect();                 // fija el zoom inicial antes de animar
      visorImg.style.transition = `transform ${dur}s cubic-bezier(.3,.1,.4,1)`;
      visorImg.style.transform = "scale(1.35)";
    }
    const tick = () => {
      const s = (performance.now() - t0) / 1000, f = Math.max(0, 1 - s / dur), quedan = Math.ceil(dur - s);
      barraT.firstChild.style.transform = `scaleX(${f})`;
      barraT.classList.toggle("prisa", dur - s < 4);
      if (quedan !== ultimoSeg && quedan >= 0) {
        ultimoSeg = quedan; segundos.textContent = String(quedan);
        segundos.classList.toggle("prisa", quedan <= 3);
        if (quedan <= 3 && quedan > 0) sonar("tic", 0.45);
      }
      if (indicios) [...indicios.children].forEach((li, k) => {
        if (k && li.classList.contains("cerrado")) {
          if (s >= k * PISTA_CADA) { li.className = ""; li.textContent = `💡 ${q.indicios[k]}`; }
          else li.textContent = `🔒 Pista ${k + 1} en ${Math.ceil(k * PISTA_CADA - s)} s`;
        }
      });
      if (s >= dur) return responder(null);
      reloj = requestAnimationFrame(tick);
    };
    reloj = requestAnimationFrame(tick);
  };
  // la última pregunta de un reto llega con cortinilla, como en los Shorts
  if (ultima && conFinal(p) && !menosMovimiento()) {
    p.bloqueada = true;
    document.body.append(el("div", { class: "cortina", "aria-hidden": "true" },
      el("p", { class: "c1" }, "PREGUNTA FINAL"), el("p", { class: "c2" }, "Solo el 1 % la acierta"), el("p", { class: "c3" }, "×2 puntos")));
    sonar("final", 0.5);
    espera = setTimeout(() => { document.querySelector(".cortina")?.remove(); p.bloqueada = false; espera = null; arrancar(); }, 1900);
  } else arrancar();
}
function pararReloj() {
  if (reloj) cancelAnimationFrame(reloj); reloj = null;
  if (espera) clearTimeout(espera); espera = null;
}

function responder(k) {
  const p = partida; if (!p || p.bloqueada || p.respondida === p.i) return;
  p.respondida = p.i; pararReloj();
  const q = p.preguntas[p.i], bien = k === q.correcta, n = p.preguntas.length;
  const ultima = p.i === n - 1;
  const usados = (performance.now() - p.t0) / 1000, dur = TIEMPO[q.tipo] ?? 15;
  let pts = 0;
  if (bien) {
    pts = Math.round((100 + 100 * Math.max(0, 1 - usados / dur)) * (ultima && conFinal(p) ? 2 : 1));
    p.puntos += pts;
    if (usados < RAPIDA) p.rapidas++;
    sonar("acierto"); vibrar(30);
  } else { sonar("fallo", 0.8); vibrar([60, 40, 60]); }
  p.res.push(bien);
  document.querySelectorAll("[data-k]").forEach(b => {
    const j = Number(b.dataset.k); b.disabled = true;
    if (j === q.correcta) b.classList.add("correcta");
    else if (j === k) b.classList.add("fallo");
    else b.classList.add("apagada");
  });
  document.querySelector(".marcador-mini").textContent = `💎 ${miles(p.puntos)}`;
  document.querySelectorAll(".progreso i")[p.i].className = bien ? "bien" : "mal";
  if (q.tipo === "comparar") document.querySelectorAll(".opcion-duelo").forEach((b, j) => b.append(el("span", { class: "valor" }, q.items[j].valor)));
  if (q.tipo === "pistas") document.querySelectorAll(".indicios li").forEach((li, j) => { li.className = ""; li.textContent = `💡 ${q.indicios[j]}`; });
  const visor = document.querySelector(".visor");
  if (visor) {
    const img = visor.querySelector("img");
    img.style.transition = "transform .6s ease-out"; img.style.transform = "scale(1)";
    visor.querySelector(".lupa")?.remove();
    visor.append(el("span", { class: "nombre" }, q.imagen.nombre));
  }
  const elegido = k != null ? document.querySelector(`[data-k="${k}"]`) : null;
  if (bien && elegido) elegido.append(el("span", { class: "mas" }, `+${pts}`));
  const correcta = q.tipo === "comparar" ? q.items[q.correcta].nombre : q.opciones[q.correcta];
  const titulo = bien ? (usados < RAPIDA ? "⚡ ¡Rapidísimo!" : "¡Correcto!") : k === null ? "⏰ ¡Se acabó el tiempo!" : "¡Casi!";
  document.getElementById("despues").append(el("div", { class: `respuesta ${bien ? "ok" : "ko"}` },
    el("h3", { class: bien ? "bien" : "mal" }, titulo, bien ? el("span", { class: "pts" }, `+${pts} puntos`) : null),
    !bien ? (q.tipo === "error"
      ? el("p", {}, "La falsa es la ", el("strong", {}, LETRAS[q.correcta]), ".")
      : el("p", {}, q.tipo === "ordenar" ? "El orden es " : "La respuesta es ", el("strong", {}, q.tipo === "ordenar" ? q.solucion : correcta), ".")) : null,
    bien && q.tipo === "ordenar" ? el("p", {}, q.solucion) : null,
    q.explicacion ? el("p", {}, q.explicacion) : null,
    el("button", { class: "boton ancho", id: "siguiente", onclick: siguiente }, ultima ? "Ver resultado →" : "Siguiente pregunta →"),
  ));
  document.getElementById("siguiente").focus({ preventScroll: true });
  document.querySelector(".respuesta").scrollIntoView({ behavior: "smooth", block: "nearest" });
}
function siguiente() {
  const p = partida; p.i++;
  if (p.i < p.preguntas.length) vistaPregunta(); else terminar();
}

function terminar() {
  const p = partida, e = estado();
  const aciertos = p.res.filter(Boolean).length, total = p.res.length;
  const rejilla = p.res.map(b => (b ? "🟩" : "🟥")).join("");
  const pleno = aciertos === total;
  let racha = 0, record = false;
  e.stats.partidas++; e.stats.preguntas += total; e.stats.aciertos += aciertos; e.stats.puntos += p.puntos;
  e.stats.rapidas += p.rapidas; if (pleno && total > 1) e.stats.plenos++;
  if (p.modo === "uno") {
    record = aciertos > e.uno.mejor && e.uno.mejor > 0;
    e.uno.mejor = Math.max(e.uno.mejor, aciertos);
  } else if (p.modo === "tema") {
    const t = (e.temas[p.reto] ??= { mejor: 0, partidas: 0 });
    record = aciertos > t.mejor && t.partidas > 0;
    t.mejor = Math.max(t.mejor, aciertos); t.partidas++; e.stats.temas[p.reto] = true;
  } else {
    const prev = e.jugados[p.reto.id];
    record = prev && p.puntos > (prev.puntos || 0);
    e.jugados[p.reto.id] = { aciertos, total, rejilla, primera: prev?.primera ?? aciertos, puntos: Math.max(p.puntos, prev?.puntos || 0) };
    if (p.modo === "diario") {
      const k = diaClave();
      if (!e.diario.dias[k]) {
        e.diario.racha = e.diario.ultimo === ayerClave() ? e.diario.racha + 1 : 1;
        e.diario.ultimo = k; e.diario.mejor = Math.max(e.diario.mejor, e.diario.racha);
        e.diario.dias[k] = { id: p.reto.id, aciertos, total, rejilla, puntos: p.puntos, res: p.res };
      }
      racha = e.diario.racha;
    }
  }
  const nuevos = revisarLogros(e);
  guardar(e);
  const mensaje = pleno ? "¡Pleno! Esto es nivel «Solo el 1 %»."
    : total - aciertos === 1 ? "¡Te quedaste a una del pleno!"
    : aciertos / total >= 0.5 ? "¡Bien! El pleno está a tu alcance."
    : "La próxima sale mejor. ¿Te atreves con otro?";
  const datos = datosCompartir(p.modo, p.reto, p.res, aciertos, total, p.puntos, racha, rejilla);
  const etiqueta = p.modo === "uno" ? "Modo Solo el 1 %" : p.modo === "tema" ? `Por temas · ${TEMAS[p.reto].nombre}`
    : p.modo === "diario" ? `Reto de hoy · #${p.reto.n}` : `Reto #${p.reto.n}`;
  const puntosNodo = el("div", { class: "puntos" }, "0");
  const otra = p.modo === "uno" ? el("button", { class: "boton secundario", onclick: () => empezar("uno") }, "💀 Otra ronda")
    : p.modo === "tema" ? el("button", { class: "boton secundario", onclick: () => empezar("tema", p.reto) }, `${TEMAS[p.reto].icono} Otra ronda`)
    : el("a", { class: "boton secundario", href: "#/archivo" }, "📚 Jugar otro reto");
  const yt = p.modo === "diario" || p.modo === "reto"
    ? el("a", { class: "boton amarillo", href: urlShort(p.reto), target: "_blank", rel: "noopener" }, p.reto.youtube ? "▶ Ver este reto en YouTube" : "▶ Ver el canal en YouTube")
    : el("a", { class: "boton amarillo", href: CANAL.youtube, target: "_blank", rel: "noopener" }, "▶ Más retos en YouTube");
  pinta(el("section", { class: "resultado" },
    el("p", { class: "etiqueta" }, etiqueta),
    el("div", { class: "marcador" }, `${aciertos}/${total}`),
    el("div", { class: "cuadros", "aria-label": `${aciertos} aciertos de ${total}` },
      p.res.map((b, k) => el("i", { class: b ? "bien" : "mal", style: { animationDelay: `${0.15 + k * 0.12}s` } }, b ? "✓" : "✕"))),
    puntosNodo, el("p", { class: "puntos-txt" }, record ? "puntos · ¡nuevo récord!" : "puntos"),
    el("p", { class: "mensaje" }, mensaje),
    racha ? el("p", { class: "chip fuego", style: "margin:0 auto 16px" }, `🔥 Racha: ${racha} ${racha === 1 ? "día" : "días"}`) : null,
    nuevos.length ? el("div", { class: "nuevos-logros" }, nuevos.map(l => el("a", { class: "logro-nuevo", href: "#/logros" },
      el("span", {}, l.icono), el("span", {}, el("small", {}, "Nuevo logro"), el("b", {}, l.nombre))))) : null,
    el("div", { class: "pila" },
      el("button", { class: "boton", onclick: () => compartirResultado(datos) }, "📤 Compartir resultado"),
      el("button", { class: "boton secundario", onclick: () => guardarImagen(datos) }, "🖼️ Guardar imagen"),
      yt,
      otra,
      el("a", { class: "enlace", href: "#/" }, "Volver al inicio")),
  ));
  sonar("final", 0.6);
  contar(puntosNodo, p.puntos);
  if (pleno && total > 1) confeti();
  partida = null;
}
function contar(nodo, hasta) {
  if (menosMovimiento() || !hasta) { nodo.textContent = miles(hasta); return; }
  const t0 = performance.now(), dur = 900;
  const paso = t => { const f = Math.min(1, (t - t0) / dur); nodo.textContent = miles(Math.round(hasta * (1 - (1 - f) ** 3))); if (f < 1) requestAnimationFrame(paso); };
  requestAnimationFrame(paso);
}

/* ---------------------------------------------------------------- confeti (sin librerías) */
function confeti() {
  if (menosMovimiento()) return;
  const c = el("canvas", { class: "confeti", "aria-hidden": "true" }); document.body.append(c);
  const W = c.width = innerWidth * devicePixelRatio, H = c.height = innerHeight * devicePixelRatio, g = c.getContext("2d");
  const colores = ["#19e3a1", "#ffd23f", "#ff5c5c", "#7846ff", "#ffffff", "#5cc8ff"];
  const ps = Array.from({ length: 140 }, () => ({
    x: W / 2 + (Math.random() - 0.5) * W * 0.3, y: H * 0.35, vx: (Math.random() - 0.5) * 22 * devicePixelRatio,
    vy: (-Math.random() * 22 - 8) * devicePixelRatio, r: (4 + Math.random() * 6) * devicePixelRatio, a: Math.random() * 6,
    va: (Math.random() - 0.5) * 0.3, col: colores[Math.floor(Math.random() * colores.length)],
  }));
  const t0 = performance.now();
  const paso = t => {
    g.clearRect(0, 0, W, H);
    for (const q of ps) {
      q.vy += 0.6 * devicePixelRatio; q.vx *= 0.99; q.x += q.vx; q.y += q.vy; q.a += q.va;
      g.save(); g.translate(q.x, q.y); g.rotate(q.a); g.fillStyle = q.col; g.fillRect(-q.r, -q.r / 2, q.r * 2, q.r); g.restore();
    }
    if (t - t0 < 3200) requestAnimationFrame(paso); else c.remove();
  };
  requestAnimationFrame(paso);
}

/* ---------------------------------------------------------------- compartir: texto + imagen */
function datosCompartir(modo, reto, res, aciertos, total, puntos, racha, rejilla) {
  const cab = modo === "uno" ? "Modo Solo el 1 %" : modo === "tema" ? `Por temas · ${TEMAS[reto].nombre}`
    : modo === "diario" ? `Reto de hoy · #${reto.n}` : `Reto #${reto.n}`;
  const url = modo === "uno" ? `${urlBase()}#/uno` : modo === "tema" ? `${urlBase()}#/tema/${reto}` : urlReto(reto.n);
  const r = res || [...(rejilla || "")].filter(c => c === "🟩" || c === "🟥").map(c => c === "🟩");
  const texto = `Solo el 1 % · ${cab}\n${rejilla} ${aciertos}/${total}${puntos ? ` · ${miles(puntos)} pts` : ""}${racha ? `\n🔥 Racha: ${racha}` : ""}\n¿Lo superas? ${url}`;
  return { cab, url, res: r, aciertos, total, puntos, racha, texto };
}
async function compartirResultado(d) {
  try {
    const blob = await imagenResultado(d);
    const file = new File([blob], "solo-el-1.jpg", { type: "image/jpeg" });
    if (navigator.canShare?.({ files: [file] })) { await navigator.share({ files: [file], text: d.texto }); return; }
  } catch (err) { if (err?.name === "AbortError") return; }
  return compartir(d.texto);
}
async function guardarImagen(d) {
  const blob = await imagenResultado(d);
  const a = el("a", { href: URL.createObjectURL(blob), download: "solo-el-1.jpg" });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  aviso("Imagen guardada: súbela a tu historia");
}
async function compartir(texto) {
  try {
    if (navigator.share) { await navigator.share({ text: texto }); return; }
  } catch (err) { if (err && err.name === "AbortError") return; }
  try { await navigator.clipboard.writeText(texto); aviso("Resultado copiado: pégalo donde quieras"); }
  catch { prompt("Copia tu resultado:", texto); }
}
/* Tarjeta 1080×1350 con la identidad del canal (para historias, estados y grupos). */
async function imagenResultado(d) {
  try { await document.fonts.load("700 80px Poppins"); } catch { /* sin fuente: usa la del sistema */ }
  const W = 1080, H = 1350, c = document.createElement("canvas"); c.width = W; c.height = H;
  const g = c.getContext("2d"), F = s => `700 ${s}px Poppins, system-ui, sans-serif`;
  const fondo = g.createLinearGradient(0, 0, W * 0.6, H); fondo.addColorStop(0, "#140a33"); fondo.addColorStop(1, "#2b1170");
  g.fillStyle = fondo; g.fillRect(0, 0, W, H);
  const mancha = (x, y, r, col) => { const m = g.createRadialGradient(x, y, 0, x, y, r); m.addColorStop(0, col); m.addColorStop(1, "rgba(0,0,0,0)"); g.fillStyle = m; g.fillRect(0, 0, W, H); };
  mancha(120, 140, 620, "rgba(120,70,255,.55)"); mancha(W - 40, H - 80, 560, "rgba(25,227,161,.28)"); mancha(W, 520, 380, "rgba(255,210,63,.16)");
  const ajusta = (txt, max, tam) => { g.font = F(tam); while (g.measureText(txt).width > max && tam > 20) g.font = F(--tam); return tam; };
  const rr = (x, y, w, h, r) => { g.beginPath(); g.roundRect(x, y, w, h, r); };
  g.textAlign = "center"; g.textBaseline = "alphabetic";
  g.fillStyle = "#fff"; g.font = F(54); g.fillText("SOLO EL", W / 2, 150);
  g.save(); g.shadowColor = "rgba(25,227,161,.7)"; g.shadowBlur = 50; g.fillStyle = "#19e3a1"; g.font = F(200); g.fillText("1%", W / 2, 330); g.restore();
  g.fillStyle = "#ffd23f"; ajusta(d.cab.toUpperCase(), W - 160, 44); g.fillText(d.cab.toUpperCase(), W / 2, 420);
  // panel
  rr(90, 470, W - 180, 600, 48); g.fillStyle = "rgba(255,255,255,.08)"; g.fill(); g.lineWidth = 3; g.strokeStyle = "rgba(25,227,161,.8)"; g.stroke();
  g.fillStyle = "#19e3a1"; g.save(); g.shadowColor = "rgba(25,227,161,.5)"; g.shadowBlur = 30; g.font = F(210); g.fillText(`${d.aciertos}/${d.total}`, W / 2, 700); g.restore();
  const n = d.res.length, gap = n > 6 ? 14 : 22, lado = Math.min(110, (W - 280 - gap * (n - 1)) / n), x0 = (W - (lado * n + gap * (n - 1))) / 2;
  d.res.forEach((b, k) => {
    rr(x0 + k * (lado + gap), 750, lado, lado, lado * 0.22); g.fillStyle = b ? "#19e3a1" : "#ff5c5c"; g.fill();
    g.fillStyle = b ? "#140a33" : "#fff"; g.font = F(lado * 0.55); g.fillText(b ? "✓" : "✕", x0 + k * (lado + gap) + lado / 2, 750 + lado * 0.7);
  });
  g.fillStyle = "#fff"; g.font = F(60); g.fillText(d.puntos ? `${miles(d.puntos)} puntos` : `${d.aciertos} aciertos`, W / 2, 960);
  if (d.racha) { g.fillStyle = "#ffd23f"; g.font = F(44); g.fillText(`🔥 Racha de ${d.racha} ${d.racha === 1 ? "día" : "días"}`, W / 2, 1030); }
  g.fillStyle = "#fff"; g.font = F(66); g.fillText("¿Lo superas?", W / 2, 1170);
  const web = `${location.host}${location.pathname}`.replace(/\/$/, "");
  g.fillStyle = "#19e3a1"; ajusta(web, W - 160, 44); g.fillText(web, W / 2, 1240);
  g.fillStyle = "rgba(255,255,255,.7)"; g.font = F(34); g.fillText("@soloel1quiz en YouTube y TikTok", W / 2, 1300);
  return new Promise(ok => c.toBlob(ok, "image/jpeg", 0.9));
}

/* ---------------------------------------------------------------- rutas */
function route() {
  const h = location.hash || "#/";
  if (h === "#/jugando" && partida) return;           // seguir en la partida
  partida = null;
  const m = h.match(/^#\/reto\/(\d+)$/);
  if (m) {
    const r = RETOS.find(x => x.n === Number(m[1]));
    if (r) { history.replaceState(null, "", "#/"); return empezar("reto", r); }
    aviso("Ese reto aún no está disponible");
  }
  const t = h.match(/^#\/tema\/(\w+)$/);
  if (t && TEMAS[t[1]] && RETOS.some(r => r.tema === t[1])) { history.replaceState(null, "", "#/temas"); return empezar("tema", t[1]); }
  if (h === "#/archivo") return vistaArchivo();
  if (h === "#/temas") return vistaTemas();
  if (h === "#/logros") return vistaLogros();
  if (h === "#/acerca") return vistaAcerca();
  if (h === "#/uno") { history.replaceState(null, "", "#/"); return empezar("uno"); }
  vistaInicio();
}
document.addEventListener("keydown", ev => {
  if (!partida || ev.altKey || ev.ctrlKey || ev.metaKey) return;
  const k = "abc123".indexOf(ev.key.toLowerCase());
  if (k >= 0 && partida.respondida !== partida.i) {
    const n = k % 3, q = partida.preguntas[partida.i];
    if (n < (q.tipo === "comparar" ? q.items.length : q.opciones.length)) responder(n);
  }
});

async function iniciar() {
  sonidoActivo = estado().ajustes.sonido !== false;
  try {
    const r = await fetch("datos/retos.json", { cache: "no-cache" });
    const d = await r.json();
    const ahora = Date.now();
    RETOS = d.retos.filter(x => Date.parse(x.fecha) <= ahora).sort((a, b) => Date.parse(a.fecha) - Date.parse(b.fecha));
    for (const x of RETOS) x.tema = TEMAS[x.tema] ? x.tema : "mixto";
    if (!RETOS.length) throw new Error("sin retos");
  } catch (err) {
    $app().replaceChildren(el("p", { class: "cargando" }, "No se pudieron cargar los retos. Revisa la conexión y vuelve a intentarlo."));
    return;
  }
  window.addEventListener("hashchange", route);
  route();
  if ("serviceWorker" in navigator && location.protocol !== "file:") navigator.serviceWorker.register("sw.js").catch(() => {});
}
iniciar();
