// ============================================================
//  PANEL: la parte que usa el restaurante.
//  OJO: ahora mismo lo puede abrir cualquiera. No es un fallo
//  mientras todo sea de mentira, pero nunca metas datos reales
//  hasta que tenga usuario y contraseña (paso 4).
// ============================================================

let diaPanel = hoy();
const estaFuera = r => r.estado === "cancelada" || r.estado === "no vino";

// ---------- Dibujar el día ----------

async function pintarPanel() {
  const todas = await Reservas.delDia(diaPanel);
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
    const n = sentadasEn(diaPanel, aMin(h)), cerrada = estaBloqueada(diaPanel, h);
    return `<div class="fila ${cerrada ? "cerrada" : ""}" style="--w:${Math.min(100, n / CONFIG.aforo * 100)}%">
      <span>${h}</span><i></i><span>${n}/${CONFIG.aforo}</span>
      <button data-bloquear="${h}" aria-label="${cerrada ? "Abrir" : "Cerrar"} las ${h}">${cerrada ? "Abrir" : "Cerrar"}</button></div>`;
  }).join("")).join("");

  // Horas del formulario de teléfono, sin perder la que estaba elegida
  const antes = $("n-hora").value;
  $("n-hora").innerHTML = turnos.flatMap(horasDe).map(h => `<option>${h}</option>`).join("");
  if ([...$("n-hora").options].some(o => o.value === antes)) $("n-hora").value = antes;
}

function ficha(r) {
  const botones = estaFuera(r) ? [["confirmada", "Recuperar"]]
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

function decir(texto, deshacer) {
  $("p-mensaje").textContent = texto;
  if (!deshacer) return;
  const b = document.createElement("button");
  b.className = "enlace";
  b.textContent = "Deshacer";
  b.onclick = async () => { try { await deshacer(); decir("Deshecho."); } catch (e) { decir(e.message); } };
  $("p-mensaje").append(b);
}

$("p-lista").addEventListener("click", async e => {
  const { codigo, estado } = e.target.dataset;
  if (!codigo) return;
  const r = (await Reservas.delDia(diaPanel)).find(r => r.codigo === codigo), antes = r.estado;
  try {
    await Reservas.cambiarEstado(codigo, estado);
    decir(`${r.nombre}: ${estado}.`, () => Reservas.cambiarEstado(codigo, antes));
  } catch (error) { decir(error.message); }
});

$("p-ocupacion").addEventListener("click", async e => {
  const h = e.target.dataset.bloquear;
  if (!h) return;
  await Reservas.alternarBloqueo(diaPanel, h);
  $("p-ocupacion").querySelector(`[data-bloquear="${h}"]`).focus();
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
$("p-reiniciar").onclick = async e => {
  // Dos toques para evitar borrados sin querer.
  if (!e.target.dataset.seguro) { e.target.dataset.seguro = 1; e.target.textContent = "Pulsa otra vez para borrarlo todo"; return; }
  delete e.target.dataset.seguro;
  e.target.textContent = "Borrar todo y volver a los datos de ejemplo";
  await Reservas.reiniciar();
  decir("Datos de ejemplo restaurados.");
};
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

pintarPanel();
pintarVisitas();
mostrarVista();
