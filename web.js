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
  if (esPanel && cambia) abrirPanel();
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
let vuelta = 0; // para quedarnos solo con la última consulta si se pulsa muy rápido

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
  const esta = ++vuelta;
  let turnos = [];
  try { if (fecha) turnos = await Reservas.horas(fecha, personas); }
  catch (error) {
    if (esta !== vuelta) return true;
    horaElegida = "";
    $("horas").innerHTML = `<p>${seguro(error.message)}</p>`;
    $("enviar").disabled = true;
    $("enviar").textContent = "Elige una hora";
    return true; // no seguimos probando días si no hay conexión
  }
  if (esta !== vuelta) return true;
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
  $("error").textContent = "";
  $("enviar").disabled = true; // evita mandar dos veces la misma
  $("enviar").textContent = "Reservando...";
  try {
    const r = await Reservas.crear({
      fecha: $("fecha").value, hora: horaElegida, personas: $("personas").value,
      nombre: $("nombre").value, telefono: $("telefono").value, notas: $("notas").value,
    });
    pintarSolicitud(r);
    seguir(r, $("telefono").value);
    $("formulario").reset();
    olvidarBorrador();
    horaElegida = "";
    $("formulario").hidden = true;
    $("confirmada").hidden = false;
    $("confirmada").focus();
  } catch (error) {
    $("error").textContent = error.message;
    pintarHoras();
  }
});

// ---------- Después de pedir mesa: confirmar por WhatsApp ----------

const mensajeCliente = r => `Hola, soy ${r.nombre}. Quiero confirmar mi mesa en Casa Noray: ${resumen(r)}. Código ${r.codigo}.`;
const botonWhatsApp = r => `<a class="boton" target="_blank" rel="noopener" href="${seguro(enlaceWhatsApp(CONFIG.whatsapp, mensajeCliente(r)))}">Confirmar por WhatsApp</a>`;

function pintarSolicitud(r) {
  const textos = {
    pendiente: ["Falta un paso", `${seguro(r.nombre)}, te guardamos la mesa hasta las ${horaDe(r.vence)}. Envíanos el WhatsApp ya escrito desde el teléfono de la reserva y te contestamos.`],
    confirmada: ["Mesa confirmada", `${seguro(r.nombre)}, os esperamos.`],
    cancelada: ["Reserva cancelada", "Esta reserva ya no está activa."],
    caducada: ["Se ha pasado el tiempo", "Ya no te guardamos la mesa. Si nos has escrito, espera nuestra respuesta. Si no, vuelve a pedirla."],
  };
  const [titulo, texto] = textos[r.estado || "pendiente"] || textos.confirmada;
  $("confirmada").innerHTML = `
    <h2>${titulo}</h2><p>${texto}</p><p>${resumen(r)}.</p>
    ${(r.estado || "pendiente") === "pendiente" ? botonWhatsApp(r) : ""}
    <p>Tu código, para consultarla o cancelarla:</p><p class="codigo">${r.codigo}</p>
    <button class="boton claro" id="otra">Hacer otra reserva</button>`;
  $("otra").onclick = () => {
    clearInterval(espera);
    $("confirmada").hidden = true;
    $("formulario").hidden = false;
    primerDia();
  };
}

// Mientras la pantalla siga abierta, pregunta cada 15 segundos si ya han contestado.
let espera;
function seguir(reserva, telefono) {
  let estado = "pendiente";
  clearInterval(espera);
  espera = setInterval(async () => {
    if (document.hidden) return;
    try {
      const r = await Reservas.buscar(reserva.codigo, telefono);
      if (!r || r.estado === estado) return;
      estado = r.estado;
      pintarSolicitud(r);
      if (estado !== "caducada") clearInterval(espera); // caducada aún se puede confirmar
    } catch { /* sin conexión: ya lo intentará en la siguiente */ }
  }, 15000);
}

// ---------- Buscar y cancelar una reserva ----------

$("buscar").addEventListener("submit", async e => {
  e.preventDefault();
  const codigo = $("b-codigo").value, telefono = $("b-telefono").value;
  const fallo = error => { $("encontrada").innerHTML = `<p>${seguro(error.message)}</p>`; };
  let r;
  try { r = await Reservas.buscar(codigo, telefono); } catch (error) { return fallo(error); }
  if (!r) { $("encontrada").innerHTML = "<p>No encontramos ninguna reserva con ese código y ese teléfono.</p>"; return; }
  $("encontrada").innerHTML = `<p>${resumen(r)}. Estado: ${r.estado === "pendiente" ? `pendiente, te guardamos la mesa hasta las ${horaDe(r.vence)}` : r.estado}.</p>
    ${r.estado === "pendiente" ? botonWhatsApp(r) : ""}
    ${r.cancelable ? `<button class="boton" id="cancelar">Cancelar esta reserva</button>` : ""}`;
  if (r.cancelable) $("cancelar").onclick = async () => {
    try { await Reservas.cancelar(codigo, telefono); } catch (error) { return fallo(error); }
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
