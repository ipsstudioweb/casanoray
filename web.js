// ============================================================
//  WEB: la parte que usa el cliente.
// ============================================================

const $ = id => document.getElementById(id);
const euros = n => n.toLocaleString("es-ES", { minimumFractionDigits: n % 1 ? 2 : 0 }) + " €";

// ---------- Cambiar entre la web y el panel ----------
// La dirección acaba en #panel cuando se pulsa "Acceso del restaurante".

function mostrarVista() {
  const esPanel = location.hash === "#panel";
  const cambia = $("panel").hidden === esPanel;
  $("web").hidden = esPanel;
  $("panel").hidden = !esPanel;
  if (!cambia) return;
  const destino = !esPanel && document.querySelector(location.hash || "#inicio");
  destino ? destino.scrollIntoView() : scrollTo(0, 0);
}
addEventListener("hashchange", mostrarVista);

// ---------- Carta y horario: se dibujan con los datos de config.js ----------

$("platos").innerHTML = CARTA.map(({ grupo, platos }) => `
  <section><h3>${grupo}</h3><ul>${platos.map(([nombre, detalle, precio, tipo]) => `
    <li><b>${nombre}</b><span>${euros(precio)}</span>
    <small>${detalle}${tipo ? `. <em>${tipo}</em>` : ""}</small></li>`).join("")}</ul></section>`).join("");

const DIAS = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"];
const tramo = t => `${CONFIG.turnos[t].desde} a ${CONFIG.turnos[t].hasta}`;

$("horario").tBodies[0].innerHTML = [1, 2, 3, 4, 5, 6, 0].map(d => `
  <tr class="${d === new Date().getDay() ? "hoy" : ""}"><th scope="row">${DIAS[d]}</th>
  <td>${CONFIG.semana[d].map(tramo).join("<br>") || "Cerrado"}</td></tr>`).join("");

// "Hoy abrimos..." en la portada.
{
  const abiertos = turnosDe(hoy());
  let proximo = hoy();
  while (!turnosDe(proximo).length) proximo = sumarDias(proximo, 1);
  $("abierto").textContent = abiertos.length
    ? `Hoy abrimos: ${abiertos.map(t => `${CONFIG.turnos[t].nombre.toLowerCase()} de ${tramo(t)}`).join(" y ")}.`
    : `Hoy cerramos. Volvemos el ${enBonito(proximo, { weekday: "long" })}.`;
}

// ---------- Formulario de reserva ----------

let horaElegida = "";

$("personas").innerHTML = Array.from({ length: CONFIG.grupoMaximo }, (_, i) =>
  `<option value="${i + 1}" ${i === 1 ? "selected" : ""}>${i + 1} ${i ? "personas" : "persona"}</option>`).join("");
$("fecha").min = hoy();
$("fecha").max = sumarDias(hoy(), CONFIG.diasMaximo);

// Tira con los próximos 14 días.
function pintarDias() {
  $("dias").innerHTML = Array.from({ length: 14 }, (_, i) => {
    const f = sumarDias(hoy(), i), d = aFecha(f);
    const abre = turnosDe(f).length > 0;
    return `<button type="button" data-f="${f}" aria-pressed="${f === $("fecha").value}" ${abre ? "" : "disabled"}
      aria-label="${enBonito(f)}${abre ? "" : ", cerrado"}">${i ? d.toLocaleDateString("es-ES", { weekday: "short" }) : "hoy"}<b>${d.getDate()}</b>${abre ? d.toLocaleDateString("es-ES", { month: "short" }) : "cierra"}</button>`;
  }).join("");
}

async function pintarHoras() {
  const fecha = $("fecha").value, personas = Number($("personas").value);
  const turnos = fecha ? await Reservas.horas(fecha, personas) : [];
  // Si la hora elegida ya no vale (otro día, más gente...), la soltamos.
  if (!turnos.some(t => t.horas.some(h => h.hora === horaElegida && h.libre))) horaElegida = "";
  const alguna = turnos.some(t => t.horas.some(h => h.libre));
  $("horas").innerHTML = !fecha ? "" : !turnos.length ? "<p>Ese día cerramos. Prueba con otro.</p>"
    : (alguna ? "" : "<p>No queda sitio ese día para ese grupo. Prueba con otro.</p>") + turnos.map(t => `
      <p class="turno">${t.turno}</p><div class="rejilla">${t.horas.map(h => `
        <button type="button" data-h="${h.hora}" aria-pressed="${h.hora === horaElegida}" ${h.libre ? "" : "disabled"}>${h.hora}</button>`).join("")}</div>`).join("");
  $("enviar").disabled = !horaElegida;
  $("enviar").textContent = horaElegida
    ? `Reservar para ${personas} el ${enBonito(fecha, { weekday: "long", day: "numeric" })} a las ${horaElegida}`
    : "Elige una hora";
  return alguna;
}

async function cambiarFecha(f) { $("fecha").value = f; pintarDias(); return pintarHoras(); }

$("dias").addEventListener("click", e => {
  const b = e.target.closest("button");
  if (b) cambiarFecha(b.dataset.f).then(() => $("dias").querySelector(`[data-f="${b.dataset.f}"]`).focus());
});
$("horas").addEventListener("click", async e => {
  const b = e.target.closest("button");
  if (!b) return;
  horaElegida = b.dataset.h;
  $("error").textContent = "";
  await pintarHoras();
  $("horas").querySelector(`[data-h="${horaElegida}"]`)?.focus();
});
$("fecha").addEventListener("change", () => cambiarFecha($("fecha").value));
$("personas").addEventListener("change", pintarHoras);
addEventListener("reservas", pintarHoras); // si cambia algo en el panel, se nota aquí

$("formulario").addEventListener("submit", async e => {
  e.preventDefault(); // que el navegador no recargue la página
  try {
    const r = await Reservas.crear({
      fecha: $("fecha").value, hora: horaElegida, personas: $("personas").value,
      nombre: $("nombre").value, telefono: $("telefono").value, notas: $("notas").value,
    });
    $("confirmada").innerHTML = `
      <h2>Mesa reservada</h2>
      <p>${seguro(r.nombre)}, os esperamos el ${enBonito(r.fecha)} a las ${r.hora}. Sois ${r.personas}.</p>
      <p>Tu código, por si tienes que cancelar:</p><p class="codigo">${r.codigo}</p>
      <button class="boton" id="otra">Hacer otra reserva</button>`;
    $("formulario").reset();
    olvidarBorrador();
    horaElegida = "";
    $("formulario").hidden = true;
    $("confirmada").hidden = false;
    $("confirmada").focus();
    $("otra").onclick = () => { $("confirmada").hidden = true; $("formulario").hidden = false; primerDia(); };
  } catch (error) {
    $("error").textContent = error.message;
    pintarHoras();
  }
});

// ---------- Buscar y cancelar una reserva ----------

$("buscar").addEventListener("submit", async e => {
  e.preventDefault();
  const r = await Reservas.buscar($("b-codigo").value, $("b-telefono").value);
  if (!r) { $("encontrada").innerHTML = "<p>No encontramos ninguna reserva con ese código y ese teléfono.</p>"; return; }
  const activa = r.estado === "confirmada" && !yaPaso(r.fecha, r.hora, 0);
  $("encontrada").innerHTML = `<p>${enBonito(r.fecha)}, ${r.hora}, ${r.personas} personas. Estado: ${r.estado}.</p>
    ${activa ? `<button class="boton" id="cancelar">Cancelar esta reserva</button>` : ""}`;
  if (activa) $("cancelar").onclick = async () => {
    await Reservas.cambiarEstado(r.codigo, "cancelada");
    $("encontrada").innerHTML = "<p>Reserva cancelada. Gracias por avisar.</p>";
  };
});

// ---------- Si se recarga la página, no se pierde lo escrito ----------

const CAMPOS = ["nombre", "telefono", "notas"];
$("formulario").addEventListener("input", () => {
  try { sessionStorage.setItem("borrador", JSON.stringify(CAMPOS.map(c => $(c).value))); } catch { /* sin permiso */ }
});
function olvidarBorrador() { try { sessionStorage.removeItem("borrador"); } catch { /* sin permiso */ } }
try { JSON.parse(sessionStorage.getItem("borrador"))?.forEach((v, i) => $(CAMPOS[i]).value = v); } catch { /* sin permiso */ }

// ---------- Contador de visitas (GoatCounter) ----------
// Solo se carga si has puesto tu código en config.js.

if (CONFIG.goatcounter) {
  const s = document.createElement("script");
  s.async = true;
  s.src = "https://gc.zgo.at/count.js";
  s.dataset.goatcounter = `https://${CONFIG.goatcounter}.goatcounter.com/count`;
  document.body.append(s);
}

// ---------- Arranque: abrir por el primer día con sitio ----------

async function primerDia() {
  for (let i = 0; i < 14; i++) if (await cambiarFecha(sumarDias(hoy(), i))) return;
}
primerDia();
