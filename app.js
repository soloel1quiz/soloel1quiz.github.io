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
const LETRAS = "ABCDEF";

let RETOS = [];                // publicados, del más antiguo al más reciente
let partida = null;
let reloj = null;

/* ---------------------------------------------------------------- utilidades */
function el(tag, attrs, ...hijos) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k === "class") n.className = v;
    else if (k.startsWith("on")) n.addEventListener(k.slice(2), v);
    else n.setAttribute(k, v === true ? "" : v);
  }
  for (const h of hijos.flat()) if (h != null && h !== false) n.append(h.nodeType ? h : String(h));
  return n;
}
const $app = () => document.getElementById("app");
function pinta(...nodos) {
  pararReloj();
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
  return e;
}
function diaClave(d = new Date()) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
function ayerClave() { const d = new Date(); d.setDate(d.getDate() - 1); return diaClave(d); }
function inicioHoy() { const d = new Date(); d.setHours(0, 0, 0, 0); return d.getTime(); }
function fechaCorta(iso) { return new Date(iso).toLocaleDateString("es", { day: "numeric", month: "short" }); }
function hash(s) { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; }
function mezcla(arr) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}
function urlReto(n) { return `${location.origin}${location.pathname}#/reto/${n}`; }
function urlShort(r) { return r.youtube ? `https://www.youtube.com/shorts/${r.youtube}` : CANAL.youtube; }
function estilo(nombre) { document.body.classList.toggle("desafio", nombre === "desafio"); }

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
  const e = estado(), hoy = retoDeHoy(), k = diaClave(), hecho = e.diario.dias[k];
  const racha = e.diario.ultimo === k || e.diario.ultimo === ayerClave() ? e.diario.racha : 0;
  const tarjetaHoy = el("section", { class: "tarjeta hoy" },
    el("p", { class: "etiqueta" }, "Reto de hoy"),
    el("h2", {}, `Reto #${hoy.n}`),
    el("p", {}, `${hoy.titulo} · ${hoy.preguntas.length} preguntas`),
    hecho
      ? [el("p", { style: "margin-top:12px;color:var(--blanco)" }, `${hecho.rejilla}  ${hecho.aciertos}/${hecho.total}`),
         el("p", {}, "Siguiente reto en ", el("span", { class: "cuenta", id: "cuenta" }, "…")),
         el("div", { class: "fila" },
           el("button", { class: "boton", onclick: () => compartir(textoCompartir("diario", hoy, hecho.aciertos, hecho.total, hecho.rejilla, racha)) }, "Compartir"),
           el("a", { class: "boton secundario", href: urlShort(hoy), target: "_blank", rel: "noopener" }, "Ver el Short"))]
      : el("div", { class: "fila" }, el("button", { class: "boton", onclick: () => empezar("diario", hoy) }, "Jugar el reto de hoy")),
  );
  const nuevos = RETOS.filter(r => !e.jugados[r.id]).length;
  pinta(
    el("h1", { class: "logo" }, el("span", { class: "solo" }, "SOLO EL"), el("span", { class: "uno" }, "1%")),
    el("p", { class: "lema" }, "Retos diarios de cultura general · ¿Eres del 1 %?"),
    el("div", { class: "racha" },
      el("span", { class: "chip", title: "Días seguidos jugando el reto de hoy" }, `🔥 Racha: ${racha}`),
      e.diario.mejor ? el("span", { class: "chip" }, `🏆 Mejor: ${e.diario.mejor}`) : null),
    tarjetaHoy,
    el("div", { class: "menu" },
      el("a", { class: "boton secundario", href: "#/archivo" }, "📚 Archivo", el("small", {}, `${RETOS.length} retos · ${nuevos} sin jugar`)),
      el("a", { class: "boton secundario", href: "#/uno" }, "💀 Modo 1 %", el("small", {}, e.uno.mejor ? `Tu mejor: ${e.uno.mejor}/${UNO_N}` : "Solo preguntas finales"))),
    el("div", { class: "redes" },
      el("a", { class: "boton secundario", href: CANAL.youtube, target: "_blank", rel: "noopener" }, "▶ YouTube"),
      el("a", { class: "boton secundario", href: CANAL.tiktok, target: "_blank", rel: "noopener" }, "♪ TikTok")),
    el("p", { style: "text-align:center" }, el("a", { class: "enlace", href: "#/acerca" }, "Cómo funciona · licencias")),
  );
  if (hecho) cuentaAtras();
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
  const items = RETOS.slice().reverse().map(r => {
    const j = e.jugados[r.id];
    return el("li", {}, el("button", { onclick: () => empezar("reto", r) },
      el("span", { class: `num ${r.estilo === "desafio" ? "desafio" : ""}` }, `#${r.n}`),
      el("span", { class: "txt" }, el("b", {}, r.titulo), el("small", {}, `${fechaCorta(r.fecha)} · ${r.preguntas.length} preguntas${r.estilo === "desafio" ? " · desafío" : ""}`)),
      el("span", { class: `estado ${j ? "hecho" : ""}` }, j ? `✓ ${j.aciertos}/${j.total}` : "Jugar")));
  });
  pinta(barra("Archivo de retos"), el("ul", { class: "lista" }, items));
}
function barra(titulo) {
  return el("div", { class: "barra" }, el("a", { class: "volver", href: "#/", "aria-label": "Volver al inicio" }, "←"), el("h1", {}, titulo));
}

/* ---------------------------------------------------------------- acerca */
function vistaAcerca() {
  estilo("clasico");
  pinta(barra("Cómo funciona"), el("div", { class: "texto" },
    el("p", {}, "Cada día hay un reto nuevo, el mismo para todo el mundo, sacado de los retos que ya salieron en el canal ",
      el("a", { href: CANAL.youtube, target: "_blank", rel: "noopener" }, "Solo el 1 %"), ". Si lo juegas varios días seguidos, sube tu racha."),
    el("h2", {}, "Modo 1 %"),
    el("p", {}, `${UNO_N} preguntas finales de distintos retos: son las que preparamos para ser las más difíciles de cada vídeo. No es un porcentaje medido: es el nivel con el que las diseñamos.`),
    el("h2", {}, "Los datos"),
    el("p", {}, "Cada dato se comprobó con fuentes el día en que se publicó su reto. Algunos (récords, títulos, palmarés) pueden haber cambiado desde entonces: junto a cada reto ves su fecha."),
    el("h2", {}, "Privacidad"),
    el("p", {}, "No hay cuentas, cookies ni analítica. Tu racha y tus resultados se guardan solo en este dispositivo."),
    el("h2", {}, "Licencias"),
    el("p", {}, "Tipografía Poppins (SIL Open Font License 1.1). Banderas de flag-icons (licencia MIT). Mapas dibujados con datos de Natural Earth (dominio público), con fronteras neutrales. Ilustraciones y monumentos dibujados por código para el canal."),
    el("p", {}, el("a", { href: "fuentes/OFL-Poppins.txt", target: "_blank" }, "Licencia de Poppins"), " · ",
      el("a", { href: "img/banderas/LICENSE-flag-icons.txt", target: "_blank" }, "Licencia de flag-icons")),
  ));
}

/* ---------------------------------------------------------------- partida */
function empezar(modo, reto) {
  let preguntas;
  if (modo === "uno") {
    preguntas = mezcla(RETOS).slice(0, UNO_N).map(r => ({ ...r.preguntas[r.preguntas.length - 1], reto: r }));
  } else {
    preguntas = reto.preguntas.map(q => ({ ...q, reto }));
  }
  partida = { modo, reto, preguntas, i: 0, res: [] };
  if (location.hash !== "#/jugando") history.pushState(null, "", "#/jugando");
  estilo(modo === "uno" ? "desafio" : reto.estilo);
  vistaPregunta();
}

function vistaPregunta() {
  const p = partida, q = p.preguntas[p.i], n = p.preguntas.length;
  const ultima = p.i === n - 1;
  const dur = TIEMPO[q.tipo] ?? 15;
  const progreso = el("div", { class: "progreso", "aria-hidden": "true" },
    p.preguntas.map((_, k) => el("i", { class: k < p.i ? (p.res[k] ? "bien" : "mal") : k === p.i ? "actual" : "" })));
  const origen = p.modo === "uno" ? `Reto #${q.reto.n} · ${fechaCorta(q.reto.fecha)}` : `Reto #${p.reto.n}`;
  const cabeza = el("div", { class: "cabeza" },
    el("span", {}, `${origen} · ${p.i + 1}/${n}`),
    p.modo === "uno" ? el("span", { class: "final" }, "PREGUNTA FINAL") : ultima && n > 1 ? el("span", { class: "final" }, "PREGUNTA FINAL") : null);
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
      el("button", { class: `opcion ${largo ? "largo" : ""}`, "data-k": k, onclick: () => responder(k) },
        el("span", { class: "letra" }, LETRAS[k]), el("span", {}, o))));
  }

  pinta(el("div", { class: "barra" }, el("a", { class: "volver", href: "#/", "aria-label": "Salir del reto" }, "✕"), progreso),
    cabeza, el("h2", { class: "pregunta" }, q.texto), barraT, ...medio, opciones, el("div", { id: "despues" }));

  // reloj: barra de tiempo, imagen que se aleja y pistas que se desbloquean
  const t0 = performance.now();
  if (visorImg) {
    visorImg.getBoundingClientRect();                 // fija el zoom inicial antes de animar
    visorImg.style.transition = `transform ${dur}s cubic-bezier(.3,.1,.4,1)`;
    visorImg.style.transform = "scale(1.35)";
  }
  const tick = () => {
    const s = (performance.now() - t0) / 1000, f = Math.max(0, 1 - s / dur);
    barraT.firstChild.style.transform = `scaleX(${f})`;
    barraT.classList.toggle("prisa", dur - s < 4);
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
}
function pararReloj() { if (reloj) cancelAnimationFrame(reloj); reloj = null; }

function responder(k) {
  const p = partida; if (!p || p.respondida === p.i) return;
  p.respondida = p.i; pararReloj();
  const q = p.preguntas[p.i], bien = k === q.correcta;
  p.res.push(bien);
  document.querySelectorAll("[data-k]").forEach(b => {
    const j = Number(b.dataset.k); b.disabled = true;
    if (j === q.correcta) b.classList.add("correcta");
    else if (j === k) b.classList.add("fallo");
    else b.classList.add("apagada");
  });
  if (q.tipo === "comparar") document.querySelectorAll(".opcion-duelo").forEach((b, j) => b.append(el("span", { class: "valor" }, q.items[j].valor)));
  if (q.tipo === "pistas") document.querySelectorAll(".indicios li").forEach((li, j) => { li.className = ""; li.textContent = `💡 ${q.indicios[j]}`; });
  const visor = document.querySelector(".visor");
  if (visor) {
    const img = visor.querySelector("img");
    img.style.transition = "transform .6s ease-out"; img.style.transform = "scale(1)";
    visor.querySelector(".lupa")?.remove();
    visor.append(el("span", { class: "nombre" }, q.imagen.nombre));
  }
  const correcta = q.tipo === "comparar" ? q.items[q.correcta].nombre : q.opciones[q.correcta];
  const ultima = p.i === p.preguntas.length - 1;
  const titulo = bien ? "¡Correcto!" : k === null ? "¡Se acabó el tiempo!" : "¡Casi!";
  document.getElementById("despues").append(el("div", { class: "respuesta" },
    el("h3", { class: bien ? "bien" : "mal" }, titulo),
    !bien ? (q.tipo === "error"
      ? el("p", {}, "La falsa es la ", el("strong", {}, LETRAS[q.correcta]), ".")
      : el("p", {}, q.tipo === "ordenar" ? "El orden es " : "La respuesta es ", el("strong", {}, q.tipo === "ordenar" ? q.solucion : correcta), ".")) : null,
    bien && q.tipo === "ordenar" ? el("p", {}, q.solucion) : null,
    q.explicacion ? el("p", {}, q.explicacion) : null,
    el("button", { class: "boton ancho", id: "siguiente", onclick: siguiente }, ultima ? "Ver resultado" : "Siguiente pregunta"),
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
  let racha = 0;
  if (p.modo === "uno") {
    e.uno.mejor = Math.max(e.uno.mejor, aciertos);
  } else {
    const prev = e.jugados[p.reto.id];
    e.jugados[p.reto.id] = { aciertos, total, rejilla, primera: prev?.primera ?? aciertos };
    if (p.modo === "diario") {
      const k = diaClave();
      if (!e.diario.dias[k]) {
        e.diario.racha = e.diario.ultimo === ayerClave() ? e.diario.racha + 1 : 1;
        e.diario.ultimo = k; e.diario.mejor = Math.max(e.diario.mejor, e.diario.racha);
        e.diario.dias[k] = { id: p.reto.id, aciertos, total, rejilla };
      }
      racha = e.diario.racha;
    }
  }
  guardar(e);
  const pleno = aciertos === total;
  const mensaje = pleno ? "¡Pleno! Esto es nivel «Solo el 1 %»."
    : total - aciertos === 1 ? "¡Te quedaste a una del pleno!"
    : aciertos / total >= 0.5 ? "¡Bien! El pleno está a tu alcance."
    : "La próxima sale mejor. ¿Te atreves con otro?";
  const texto = textoCompartir(p.modo, p.reto, aciertos, total, rejilla, racha);
  pinta(el("section", { class: "resultado" },
    el("p", { class: "etiqueta" }, p.modo === "uno" ? "Modo Solo el 1 %" : p.modo === "diario" ? `Reto de hoy · #${p.reto.n}` : `Reto #${p.reto.n}`),
    el("div", { class: "marcador" }, `${aciertos}/${total}`),
    el("div", { class: "rejilla", "aria-label": `${aciertos} aciertos de ${total}` }, rejilla),
    el("p", { class: "mensaje" }, mensaje),
    racha ? el("p", { class: "chip", style: "margin:0 auto 16px" }, `🔥 Racha: ${racha} ${racha === 1 ? "día" : "días"}`) : null,
    el("div", { class: "pila" },
      el("button", { class: "boton", onclick: () => compartir(texto) }, "Compartir resultado"),
      p.modo !== "uno"
        ? el("a", { class: "boton amarillo", href: urlShort(p.reto), target: "_blank", rel: "noopener" }, p.reto.youtube ? "▶ Ver este reto en YouTube" : "▶ Ver el canal en YouTube")
        : el("a", { class: "boton amarillo", href: CANAL.youtube, target: "_blank", rel: "noopener" }, "▶ Más retos en YouTube"),
      el("a", { class: "boton secundario", href: CANAL.tiktok, target: "_blank", rel: "noopener" }, "♪ Síguenos en TikTok"),
      p.modo === "uno" ? el("button", { class: "boton secundario", onclick: () => empezar("uno") }, "Otra ronda") : el("a", { class: "boton secundario", href: "#/archivo" }, "Jugar otro reto"),
      el("a", { class: "enlace", href: "#/" }, "Volver al inicio")),
  ));
  partida = null;
}

function textoCompartir(modo, reto, aciertos, total, rejilla, racha) {
  const cab = modo === "uno" ? "Solo el 1 % · Modo 1 %" : modo === "diario" ? `Solo el 1 % · Reto de hoy (#${reto.n})` : `Solo el 1 % · Reto #${reto.n}`;
  const url = modo === "uno" ? `${location.origin}${location.pathname}#/uno` : urlReto(reto.n);
  return `${cab}\n${rejilla} ${aciertos}/${total}${racha ? `\n🔥 Racha: ${racha}` : ""}\n¿Lo superas? ${url}`;
}
async function compartir(texto) {
  try {
    if (navigator.share) { await navigator.share({ text: texto }); return; }
  } catch (err) { if (err && err.name === "AbortError") return; }
  try { await navigator.clipboard.writeText(texto); aviso("Resultado copiado: pégalo donde quieras"); }
  catch { prompt("Copia tu resultado:", texto); }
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
  if (h === "#/archivo") return vistaArchivo();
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
  try {
    const r = await fetch("datos/retos.json", { cache: "no-cache" });
    const d = await r.json();
    const ahora = Date.now();
    RETOS = d.retos.filter(x => Date.parse(x.fecha) <= ahora).sort((a, b) => Date.parse(a.fecha) - Date.parse(b.fecha));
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
