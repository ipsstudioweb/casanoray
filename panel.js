// ============================================================
//  PANEL: la parte que usa el restaurante.
//  Esconder el panel en la página no protege nada por sí solo:
//  lo que protege los datos es que la base de datos solo se los
//  da a quien ha entrado con contraseña y está en el equipo.
// ============================================================

let diaPanel = hoy();
const estaFuera = r => r.estado === "cancelada" || r.estado === "no vino" || caducada(r);

// ---------- Entrar y salir ----------

async function abrirPanel() {
  let dentro = false;
  try { dentro = await Sesion.esEquipo(); } catch (error) { $("e-error").textContent = error.message; }
  $("entrar").hidden = dentro;
  $("dentro").hidden = !dentro;
  $("salir").hidden = !dentro;
  if (dentro) { pintarPanel(); pintarVisitas(); }
}

$("entrar").addEventListener("submit", async e => {
  e.preventDefault();
  $("e-error").textContent = "";
  $("e-boton").disabled = true;
  try {
    await Sesion.entrar($("e-correo").value.trim(), $("e-clave").value);
    $("entrar").reset();
    await abrirPanel();
  } catch (error) { $("e-error").textContent = error.message; }
  $("e-boton").disabled = false;
});

$("salir").addEventListener("click", async () => {
  await Sesion.salir();
  // Fuera los datos de los clientes también de la pantalla.
  for (const id of ["p-lista", "p-pendientes", "p-ocupacion", "p-cifras", "p-mensaje"]) $(id).textContent = "";
  abrirPanel();
});

const panelAbierto = () => !$("panel").hidden && !$("dentro").hidden;

// Mira si hay reservas nuevas cada 20 segundos mientras el panel está a la vista.
setInterval(() => { if (panelAbierto() && !document.hidden) pintarPanel(); }, 20000);

// ---------- Dibujar el día ----------

// Personas sentadas en un momento del día.
const sentadasEn = (reservas, minuto) => reservas
  .filter(r => aMin(r.hora) <= minuto && minuto < aMin(r.hora) + CONFIG.duracion)
  .reduce((total, r) => total + r.personas, 0);

async function pintarPanel() {
  if (!panelAbierto()) return;
  const dia = diaPanel;
  let todas, cerradas, pendientes;
  try { [todas, cerradas, pendientes] = await Promise.all([Reservas.delDia(dia), Reservas.bloqueosDe(dia), Reservas.porConfirmar()]); }
  catch (error) { return decir(error.message); }
  if (dia !== diaPanel || !panelAbierto()) return; // han cambiado de día mientras tanto

  // Por confirmar, de cualquier día. Las que caducaron hace más de un día ya no salen.
  const recientes = pendientes.filter(r => Date.now() - new Date(r.vence) < 24 * 3600e3);
  $("p-pendientes").innerHTML = recientes.length ? `<h2>Por confirmar (${recientes.length})</h2>
    <p>Confirma solo si te ha escrito por WhatsApp desde el teléfono de la reserva.</p>${recientes.map(fichaPendiente).join("")}` : "";
  document.title = recientes.length ? `(${recientes.length}) Casa Noray` : "Casa Noray";

  todas = todas.filter(r => r.estado !== "pendiente" || !caducada(r));
  const activas = todas.filter(r => !estaFuera(r));
  const turnos = turnosDe(diaPanel);

  $("p-titulo").textContent = (diaPanel === hoy() ? "Hoy, " : "") + enBonito(diaPanel);
  $("p-fecha").value = diaPanel;
  $("p-cifras").innerHTML = turnos.length
    ? `<span><b>${activas.length}</b> reservas</span><span><b>${activas.reduce((s, r) => s + r.personas, 0)}</b> personas</span><span><b>${todas.length - activas.length}</b> anuladas</span>`
    : "Este día el restaurante cierra.";

  // Lista, separada por turnos
  const texto = $("p-buscar").value.trim().toLowerCase();
  const vistas = todas.filter(r => `${r.nombre} ${r.telefono} ${r.codigo}`.toLowerCase().includes(texto));
  $("p-lista").innerHTML = turnos.map(t => {
    const suyas = vistas.filter(r => horasDe(t).includes(r.hora));
    return `<h3>${CONFIG.turnos[t].nombre}</h3>${suyas.map(ficha).join("") || "<p>Sin reservas.</p>"}`;
  }).join("") || "<p>No hay reservas.</p>";

  // Ocupación hora a hora
  $("p-ocupacion").innerHTML = turnos.map(t => `<h3>${CONFIG.turnos[t].nombre}</h3>` + horasDe(t).map(h => {
    const n = sentadasEn(activas, aMin(h)), cerrada = cerradas.includes(h);
    return `<div class="fila ${cerrada ? "cerrada" : ""}" style="--w:${Math.min(100, n / CONFIG.aforo * 100)}%">
      <span>${h}</span><i></i><span>${n}/${CONFIG.aforo}</span>
      <button data-bloquear="${h}" data-cerrada="${cerrada ? 1 : ""}" aria-label="${cerrada ? "Abrir" : "Cerrar"} las ${h}">${cerrada ? "Abrir" : "Cerrar"}</button></div>`;
  }).join("")).join("");

  // Horas del formulario de teléfono, sin perder la que estaba elegida
  const antes = $("n-hora").value;
  $("n-hora").innerHTML = turnos.flatMap(horasDe).map(h => `<option>${h}</option>`).join("");
  if ([...$("n-hora").options].some(o => o.value === antes)) $("n-hora").value = antes;
}

function fichaPendiente(r) {
  const plazo = caducada(r) ? "Se pasó el plazo: ya no guarda mesa, pero puedes confirmarla si queda sitio"
    : `Guarda la mesa hasta las ${horaDe(r.vence)}`;
  return `<article class="ficha"><time>${r.hora}</time><span class="quien">${seguro(r.nombre)}</span><span class="cuantos">${r.personas} pers.</span>
    <small><b>${enBonito(r.fecha)}</b>. ${seguro(r.telefono)}, código <b>${r.codigo}</b></small>
    <small>${plazo}.</small>${r.notas ? `<small><mark>${seguro(r.notas)}</mark></small>` : ""}
    <div><button class="si" data-codigo="${r.codigo}" data-estado="confirmada">Confirmar y responder</button>
    <button data-codigo="${r.codigo}" data-estado="cancelada">Rechazar</button></div></article>`;
}

function ficha(r) {
  const botones = r.estado === "pendiente" ? [["confirmada", "Confirmar"], ["cancelada", "Rechazar"]]
    : estaFuera(r) ? [["confirmada", "Recuperar"]]
    : r.estado === "sentada" ? [["confirmada", "Aún no ha llegado"]]
    : [["sentada", "Ha llegado"], ["no vino", "No vino"], ["cancelada", "Cancelar"]];
  return `<article class="ficha ${estaFuera(r) ? "fuera" : ""} ${r.estado === "sentada" ? "sentada" : ""}">
    <time>${r.hora}</time><span class="quien">${seguro(r.nombre)}</span><span class="cuantos">${r.personas} pers.</span>
    <small>${seguro(r.telefono)}, por ${r.origen}, código ${r.codigo}${r.estado !== "confirmada" ? `, <b>${r.estado}</b>` : ""}</small>
    ${r.notas ? `<small><mark>${seguro(r.notas)}</mark></small>` : ""}
    <div>${botones.map(([estado, texto]) => `<button data-codigo="${r.codigo}" data-estado="${estado}">${texto}</button>`).join("")}</div>
  </article>`;
}

// ---------- Botones ----------

function decir(texto, deshacer, whatsapp) {
  $("p-mensaje").textContent = texto;
  if (whatsapp) {
    const a = document.createElement("a");
    a.href = whatsapp; a.target = "_blank"; a.rel = "noopener";
    a.textContent = "Avisar por WhatsApp";
    $("p-mensaje").append(a);
  }
  if (!deshacer) return;
  const b = document.createElement("button");
  b.className = "enlace";
  b.textContent = "Deshacer";
  b.onclick = async () => { try { await deshacer(); decir("Deshecho."); } catch (e) { decir(e.message); } };
  $("p-mensaje").append(b);
}

const respuesta = (r, estado) => estado === "confirmada"
  ? `Hola, ${r.nombre}. Tu mesa en Casa Noray está confirmada: ${resumen(r)}. ¡Os esperamos!`
  : `Hola, ${r.nombre}. Sentimos decirte que no podemos mantener tu mesa en Casa Noray: ${resumen(r)}. Si quieres, buscamos otra hora.`;

async function pulsarEstado(e) {
  const { codigo, estado } = e.target.dataset;
  if (!codigo) return;
  // Al confirmar abrimos ya la pestaña de WhatsApp: si esperásemos a la base de
  // datos, el navegador la bloquearía por no venir directamente de un clic.
  const confirmar = estado === "confirmada" && e.currentTarget.id === "p-pendientes";
  const pestana = confirmar ? window.open("", "_blank") : null;
  try {
    const r = [...await Reservas.porConfirmar(), ...await Reservas.delDia(diaPanel)].find(r => r.codigo === codigo);
    if (!r) throw new Error("Esa reserva ha cambiado. Mira la lista otra vez.");
    const antes = r.estado;
    await Reservas.cambiarEstado(codigo, estado);
    const avisa = estado === "cancelada" || (antes === "pendiente" && estado === "confirmada");
    const enlace = avisa ? enlaceWhatsApp(r.telefono, respuesta(r, estado)) : "";
    if (pestana) { pestana.opener = null; pestana.location.href = enlace; }
    decir(`${r.nombre}: ${estado}.`, () => Reservas.cambiarEstado(codigo, antes), enlace);
  } catch (error) { pestana?.close(); decir(error.message); }
}
$("p-lista").addEventListener("click", pulsarEstado);
$("p-pendientes").addEventListener("click", pulsarEstado);

$("p-ocupacion").addEventListener("click", async e => {
  const { bloquear: h, cerrada } = e.target.dataset;
  if (!h) return;
  try { await (cerrada ? Reservas.abrirHora(diaPanel, h) : Reservas.cerrarHora(diaPanel, h)); }
  catch (error) { decir(error.message); }
});

$("p-nueva").addEventListener("submit", async e => {
  e.preventDefault();
  try {
    const r = await Reservas.crear({
      fecha: diaPanel, hora: $("n-hora").value, personas: $("n-personas").value,
      nombre: $("n-nombre").value, telefono: $("n-telefono").value, notas: $("n-notas").value,
    }, true);
    $("p-nueva").reset();
    decir(`Apuntada: ${r.nombre}, ${r.personas} personas a las ${r.hora}. Código ${r.codigo}.`);
  } catch (error) { decir(error.message); }
  $("p-mensaje").scrollIntoView({ block: "center" });
});

function irAlDia(f) { if (f) { diaPanel = f; $("p-mensaje").textContent = ""; pintarPanel(); } }
$("p-antes").onclick = () => irAlDia(sumarDias(diaPanel, -1));
$("p-despues").onclick = () => irAlDia(sumarDias(diaPanel, 1));
$("p-fecha").onchange = e => irAlDia(e.target.value);
$("p-buscar").oninput = pintarPanel;
addEventListener("reservas", pintarPanel);

// ---------- Visitas por mes ----------

const nombreMes = (d, largo) => d.toLocaleDateString("es-ES", { month: largo ? "long" : "short" });

// Los últimos 6 meses, terminando en el actual.
function ultimosMeses() {
  const a = new Date();
  return Array.from({ length: 6 }, (_, i) => new Date(a.getFullYear(), a.getMonth() - 5 + i, 1));
}

// Pregunta a GoatCounter las visitas totales de un mes.
async function visitasDe(mes) {
  const fin = new Date(mes.getFullYear(), mes.getMonth() + 1, 0);
  const r = await fetch(`https://${CONFIG.goatcounter}.goatcounter.com/counter/TOTAL.json?start=${aTexto(mes)}&end=${aTexto(fin)}`);
  if (r.status === 404) return 0; // GoatCounter responde 404 si no hubo visitas
  if (!r.ok) throw new Error("GoatCounter no responde");
  return Number(String((await r.json()).count).replace(/\D/g, "")); // "1 234" -> 1234
}

async function pintarVisitas() {
  const meses = ultimosMeses();
  let datos = [180, 240, 310, 290, 420, 510], nota = "Datos de ejemplo. Pon tu código de GoatCounter en config.js y aquí saldrán tus visitas reales.";
  if (CONFIG.goatcounter) {
    try {
      datos = await Promise.all(meses.map(visitasDe));
      nota = "Datos de GoatCounter. El mes actual aún no ha terminado.";
    } catch {
      datos = null;
    }
  }
  if (!datos) {
    $("v-nota").textContent = "No se han podido cargar las visitas. Revisa el código en config.js y que en los ajustes de GoatCounter esté permitido mostrar el contador en tu web.";
    return;
  }
  const max = Math.max(...datos, 1);
  $("v-resumen").textContent = `${datos[5].toLocaleString("es-ES")} visitas en lo que va de ${nombreMes(meses[5], true)}. En ${nombreMes(meses[4], true)} fueron ${datos[4].toLocaleString("es-ES")}.`;
  $("v-barras").innerHTML = datos.map((n, i) => `<div class="mes"><b>${n.toLocaleString("es-ES")}</b><i style="--h:${n / max * 160}px"></i>${nombreMes(meses[i])}</div>`).join("");
  $("v-nota").textContent = nota;
}

// ---------- Arranque ----------

mostrarVista();
