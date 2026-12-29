// ============================================================
//  RESERVAS: habla con la base de datos (Supabase).
//
//  Aquí no se decide nada. Las normas (aforo, una reserva por
//  teléfono y día, quién ve el panel...) están en base-de-datos.sql
//  y se comprueban en el servidor, porque este archivo lo puede
//  leer y cambiar cualquiera en su navegador.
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

// Convierte texto escrito por la gente en texto seguro para la página.
// Sin esto, alguien podría escribir código en el campo "nombre".
const seguro = t => String(t ?? "").replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);

// ---------- Horario ----------

const turnosDe = fecha => CONFIG.semana[aFecha(fecha).getDay()];

function horasDe(turno) {
  const { desde, hasta } = CONFIG.turnos[turno], lista = [];
  for (let m = aMin(desde); m <= aMin(hasta); m += CONFIG.cada) lista.push(aHora(m));
  return lista;
}

// ---------- WhatsApp ----------
// La web no envía nada: solo abre WhatsApp con el mensaje escrito y la persona
// decide si lo manda. Es gratis y no necesita permisos.

const enlaceWhatsApp = (numero, texto) => {
  let n = numero.replace(/\D/g, "").replace(/^00/, "");
  if (n.length === 9) n = "34" + n; // sin prefijo, suponemos España
  return `https://wa.me/${n}?text=${encodeURIComponent(texto)}`;
};

const gente = n => `${n} ${n === 1 ? "persona" : "personas"}`;
const resumen = r => `${gente(r.personas)}, ${enBonito(r.fecha)} a las ${r.hora}`;
const horaDe = momento => new Date(momento).toLocaleTimeString("es-ES", { hour: "2-digit", minute: "2-digit" });

// Una reserva pendiente ocupa sitio solo hasta su hora límite.
const caducada = r => r.estado === "pendiente" && new Date(r.vence) <= new Date();

// ---------- Conexión ----------

const bd = window.supabase?.createClient(CONFIG.supabase.url, CONFIG.supabase.clave);

// Hace una petición y devuelve los datos. Si algo va mal, lanza un error con
// un texto que se pueda enseñar.
async function pedir(preparar) {
  const { data, error } = bd ? await preparar(bd) : { error: {} };
  if (!error) return data;
  // P0001 son los avisos que escribimos nosotros en la base de datos.
  if (error.code === "P0001") throw new Error(error.message);
  console.error(error);
  throw new Error("No hemos podido conectar con las reservas. Prueba otra vez en un momento.");
}

const avisar = () => dispatchEvent(new Event("reservas"));

// ---------- Lo que usan la web y el panel ----------

const Reservas = {
  // Horas de un día, con si se pueden reservar o no para ese grupo.
  async horas(fecha, personas) {
    if (!turnosDe(fecha).length) return [];
    const lista = await pedir(b => b.rpc("disponibilidad", { p_fecha: fecha, p_personas: personas }));
    return turnosDe(fecha).map(t => ({
      turno: CONFIG.turnos[t].nombre,
      horas: lista.filter(h => horasDe(t).includes(h.hora)),
    }));
  },

  async crear(d, desdePanel = false) {
    const reserva = await pedir(b => b.rpc("reservar", {
      p_fecha: d.fecha, p_hora: d.hora, p_personas: Number(d.personas),
      p_nombre: d.nombre, p_telefono: d.telefono, p_notas: d.notas || "", p_panel: desdePanel,
    }));
    avisar();
    return reserva;
  },

  // Para cancelar piden código Y teléfono: así nadie cancela la de otro probando códigos.
  buscar: (codigo, telefono) => pedir(b => b.rpc("buscar_reserva", { p_codigo: codigo, p_telefono: telefono })),

  async cancelar(codigo, telefono) {
    await pedir(b => b.rpc("cancelar_reserva", { p_codigo: codigo, p_telefono: telefono }));
    avisar();
  },

  // ---------- Solo para el equipo ----------
  // Sin haber entrado con contraseña, la base de datos no devuelve nada.

  async delDia(fecha) {
    const lista = await pedir(b => b.from("reservas").select("*").eq("fecha", fecha).order("hora").order("creada"));
    return lista.map(r => ({ ...r, hora: r.hora.slice(0, 5) })); // "21:00:00" -> "21:00"
  },

  // Todas las que esperan respuesta, sean del día que sean.
  async porConfirmar() {
    const lista = await pedir(b => b.from("reservas").select("*").eq("estado", "pendiente").gte("fecha", hoy()).order("creada"));
    return lista.map(r => ({ ...r, hora: r.hora.slice(0, 5) }));
  },

  async bloqueosDe(fecha) {
    const lista = await pedir(b => b.from("bloqueos").select("hora").eq("fecha", fecha));
    return lista.map(b => b.hora.slice(0, 5));
  },

  async cambiarEstado(codigo, estado) {
    await pedir(b => b.rpc("cambiar_estado", { p_codigo: codigo, p_estado: estado }));
    avisar();
  },

  async cerrarHora(fecha, hora) {
    await pedir(b => b.from("bloqueos").upsert({ fecha, hora }, { ignoreDuplicates: true }));
    avisar();
  },

  async abrirHora(fecha, hora) {
    await pedir(b => b.from("bloqueos").delete().eq("fecha", fecha).eq("hora", hora));
    avisar();
  },
};

// ---------- Entrar y salir del panel ----------

const Sesion = {
  // ¿Hay alguien dentro y es del equipo?
  async esEquipo() {
    if (!bd) return false;
    const { data } = await bd.auth.getSession();
    return data.session ? pedir(b => b.rpc("es_equipo")) : false;
  },
  async entrar(email, password) {
    if (!bd) throw new Error("No hemos podido conectar. Recarga la página.");
    const { error } = await bd.auth.signInWithPassword({ email, password });
    if (error) throw new Error(error.status === 400 ? "Correo o contraseña incorrectos." : "No hemos podido entrar. Prueba otra vez en un momento.");
    if (!await Sesion.esEquipo()) { await Sesion.salir(); throw new Error("Esa cuenta no es del equipo del restaurante."); }
  },
  async salir() { await bd?.auth.signOut({ scope: "local" }); },
};
