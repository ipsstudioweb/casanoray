// ============================================================
//  RESERVAS: guarda los datos y decide si hay sitio.
//
//  De momento todo se guarda en ESTE navegador (localStorage):
//  si reservas desde otro móvil, el panel no lo verá.
//  En el paso 2 cambiaremos solo leer() y guardar() por Supabase
//  y el resto de la web seguirá igual. Por eso las funciones de
//  abajo ya son "async": con internet de por medio hay que esperar.
// ============================================================

// ---------- Fechas y horas ----------

const dos = n => String(n).padStart(2, "0");

// Fecha a texto "2026-12-29", en hora local.
const aTexto = d => `${d.getFullYear()}-${dos(d.getMonth() + 1)}-${dos(d.getDate())}`;

// Texto "2026-12-29" a fecha. Ponemos mediodía para evitar líos con el cambio de hora.
const aFecha = t => { const [a, m, d] = t.split("-").map(Number); return new Date(a, m - 1, d, 12); };

const sumarDias = (t, n) => { const d = aFecha(t); d.setDate(d.getDate() + n); return aTexto(d); };
const hoy = () => aTexto(new Date());

// "13:30" <-> 810 minutos. Con números es fácil comparar horas.
const aMin = h => { const [a, b] = h.split(":").map(Number); return a * 60 + b; };
const aHora = m => `${dos(Math.floor(m / 60))}:${dos(m % 60)}`;

const enBonito = (t, op = { weekday: "long", day: "numeric", month: "long" }) =>
  aFecha(t).toLocaleDateString("es-ES", op);

// Deja un teléfono solo en cifras y sin el prefijo de España, para que
// "600 000 000", "600000000" y "+34 600 000 000" cuenten como el mismo.
const soloCifras = t => t.replace(/\D/g, "").replace(/^(00)?34(?=\d{9}$)/, "");

// Convierte texto escrito por la gente en texto seguro para la página.
// Sin esto, alguien podría escribir código en el campo "nombre".
const seguro = t => String(t ?? "").replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);

// ---------- Guardar y leer ----------

const CLAVE = "casa-noray-v1";
let memoria = null; // Plan B por si el navegador no deja guardar.

function leer() {
  if (memoria) return memoria;
  try { memoria = JSON.parse(localStorage.getItem(CLAVE)); } catch { /* sin permiso */ }
  if (!memoria) { memoria = { reservas: ejemplos(), bloqueos: [] }; guardar(); }
  return memoria;
}

function guardar() {
  try { localStorage.setItem(CLAVE, JSON.stringify(memoria)); } catch { /* sin permiso */ }
}

// Si hay otra pestaña abierta con la web, nos enteramos de sus cambios.
addEventListener("storage", e => {
  if (e.key === CLAVE) { memoria = null; dispatchEvent(new Event("reservas")); }
});

const avisar = () => { guardar(); dispatchEvent(new Event("reservas")); };

// ---------- Horario ----------

const turnosDe = fecha => CONFIG.semana[aFecha(fecha).getDay()];

function horasDe(turno) {
  const { desde, hasta } = CONFIG.turnos[turno], lista = [];
  for (let m = aMin(desde); m <= aMin(hasta); m += CONFIG.cada) lista.push(aHora(m));
  return lista;
}

// ---------- Aforo: la parte importante ----------

// Personas sentadas en un momento concreto del día.
function sentadasEn(fecha, minuto) {
  return leer().reservas
    .filter(r => r.fecha === fecha && r.estado !== "cancelada" && r.estado !== "no vino")
    .filter(r => aMin(r.hora) <= minuto && minuto < aMin(r.hora) + CONFIG.duracion)
    .reduce((total, r) => total + r.personas, 0);
}

// Sitios libres si alguien se sienta a esa hora. Miramos toda su estancia,
// no solo el momento de llegar, y nos quedamos con el peor momento.
function libres(fecha, hora) {
  let peor = CONFIG.aforo;
  for (let m = aMin(hora); m < aMin(hora) + CONFIG.duracion; m += CONFIG.cada)
    peor = Math.min(peor, CONFIG.aforo - sentadasEn(fecha, m));
  return Math.max(0, peor);
}

const estaBloqueada = (fecha, hora) =>
  leer().bloqueos.some(b => b.fecha === fecha && b.hora === hora);

function yaPaso(fecha, hora, margen = CONFIG.antelacion) {
  const ahora = new Date();
  if (fecha !== hoy()) return fecha < hoy();
  return aMin(hora) < ahora.getHours() * 60 + ahora.getMinutes() + margen;
}

// ---------- Lo que usan la web y el panel ----------

const Reservas = {
  // Horas de un día, con si se pueden reservar o no para ese grupo.
  async horas(fecha, personas) {
    return turnosDe(fecha).map(t => ({
      turno: CONFIG.turnos[t].nombre,
      horas: horasDe(t).map(hora => ({
        hora,
        libre: !yaPaso(fecha, hora) && !estaBloqueada(fecha, hora) && libres(fecha, hora) >= personas,
      })),
    }));
  },

  async crear(datos, desdePanel = false) {
    const personas = Number(datos.personas);
    // Volvemos a comprobarlo todo aquí: entre que viste la hora y pulsaste
    // "Reservar" ha podido entrar otra persona.
    const abierta = turnosDe(datos.fecha).some(t => horasDe(t).includes(datos.hora));
    if (!abierta) throw new Error("Ese día no abrimos a esa hora.");
    if (!(personas >= 1)) throw new Error("Indica cuántas personas sois.");
    if (!desdePanel) {
      if (personas > CONFIG.grupoMaximo) throw new Error("Para grupos grandes, llámanos.");
      if (datos.fecha > sumarDias(hoy(), CONFIG.diasMaximo)) throw new Error("Aún no aceptamos reservas para ese día.");
      if (yaPaso(datos.fecha, datos.hora)) throw new Error("Esa hora ya no se puede reservar por la web.");
      if (estaBloqueada(datos.fecha, datos.hora)) throw new Error("Esa hora acaba de cerrarse. Elige otra.");
      // Una reserva por teléfono y día, para que nadie llene el local él solo.
      // Las canceladas no cuentan. El restaurante sí puede apuntar más desde el panel.
      const repetida = leer().reservas.some(r => r.fecha === datos.fecha && r.estado !== "cancelada"
        && soloCifras(r.telefono) === soloCifras(datos.telefono));
      if (repetida) throw new Error("Ya hay una reserva con ese teléfono para ese día. Cancélala antes de hacer otra, o llámanos.");
    }
    if (libres(datos.fecha, datos.hora) < personas)
      throw new Error(`No queda sitio para ${personas} a las ${datos.hora}. Elige otra hora.`);

    const reserva = {
      codigo: codigoNuevo(), fecha: datos.fecha, hora: datos.hora, personas,
      nombre: datos.nombre.trim(), telefono: datos.telefono.trim(),
      notas: (datos.notas || "").trim(),
      estado: "confirmada", origen: desdePanel ? "teléfono" : "web",
    };
    leer().reservas.push(reserva);
    avisar();
    return reserva;
  },

  async delDia(fecha) {
    return leer().reservas.filter(r => r.fecha === fecha).sort((a, b) => a.hora.localeCompare(b.hora));
  },

  // Para cancelar piden código Y teléfono: así nadie cancela la de otro probando códigos.
  async buscar(codigo, telefono) {
    return leer().reservas.find(r =>
      r.codigo === codigo.trim().toUpperCase() && soloCifras(r.telefono) === soloCifras(telefono));
  },

  async cambiarEstado(codigo, estado) {
    const r = leer().reservas.find(r => r.codigo === codigo);
    // Recuperar una anulada solo si sigue habiendo sitio.
    const fuera = e => e === "cancelada" || e === "no vino";
    if (fuera(r.estado) && !fuera(estado) && libres(r.fecha, r.hora) < r.personas)
      throw new Error("Ya no queda sitio para recuperar esa reserva.");
    r.estado = estado;
    avisar();
  },

  async alternarBloqueo(fecha, hora) {
    const d = leer();
    if (estaBloqueada(fecha, hora)) d.bloqueos = d.bloqueos.filter(b => !(b.fecha === fecha && b.hora === hora));
    else d.bloqueos.push({ fecha, hora });
    avisar();
  },

  async reiniciar() {
    memoria = { reservas: ejemplos(), bloqueos: [] };
    avisar();
  },
};

// Código corto sin letras que se confundan (O y 0, I y 1).
function codigoNuevo() {
  const letras = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const azar = crypto.getRandomValues(new Uint8Array(6));
  return [...azar].map(n => letras[n % letras.length]).join("");
}

// ---------- Reservas inventadas para que el panel no salga vacío ----------

function ejemplos() {
  const nombres = ["Lucía M.", "Andreu P.", "Familia Roca", "Noa G.", "Iker S.", "Marta y Joan", "Greta W.", "Óscar T.", "Elena V.", "Pau C."];
  const notas = ["", "Trona para un bebé", "", "Alergia a los frutos secos", "", "Terraza si se puede", "", "", "Cumpleaños", ""];
  const plan = [["13:00", 4], ["13:30", 6], ["14:00", 8], ["14:00", 5], ["14:30", 5], ["20:30", 2], ["21:00", 8], ["21:00", 6], ["21:30", 8], ["21:30", 6]];
  const lista = [];
  for (let d = 0; d < 7; d++) {
    const fecha = sumarDias(aTexto(new Date()), d);
    const horas = turnosDe(fecha).flatMap(horasDe);
    plan.forEach(([hora, personas], i) => {
      if (!horas.includes(hora) || (d > 0 && (i + d) % 3 === 0)) return;
      const n = (i + d) % 10;
      lista.push({
        codigo: `EJ${d}${i}`, fecha, hora, personas, nombre: nombres[n], telefono: `000 555 1${d}${i}`,
        notas: notas[n], estado: "confirmada", origen: i % 4 === 1 ? "teléfono" : "web",
      });
    });
  }
  return lista;
}
