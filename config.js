// ============================================================
//  CONFIG: lo que cambiarías para adaptar la web a otro local.
//  Empieza a tocar por aquí.
// ============================================================

const CONFIG = {
  // Contador de visitas. Crea una cuenta en goatcounter.com y escribe
  // aquí tu código. Ejemplo: si tu panel es noray.goatcounter.com,
  // pon "noray". Vacío = no cuenta nada y el panel enseña un ejemplo.
  goatcounter: "ipsstudioweb",

  // Base de datos (Supabase). Esta clave es la "publishable": puede estar a la
  // vista porque solo permite lo que autoriza base-de-datos.sql.
  // La "secret" NO se pone nunca aquí ni en ningún archivo de la web.
  supabase: {
    url: "https://egbnhmxpzkainjalmktb.supabase.co",
    clave: "sb_publishable_V-X6HijkmVC3nbr7mLRhnA_HYDI8k6N",
  },

  // WhatsApp del restaurante, con prefijo y sin espacios: "34600111222".
  // Vacío = WhatsApp pregunta a quién enviarlo (sirve para practicar).
  // Este archivo es público: no pongas aquí tu número personal.
  whatsapp: "",

  // OJO: estas normas están también en la base de datos (tablas "ajustes" y
  // "horario"), que es la que manda. Si cambias algo, cámbialo en los dos sitios.

  // Aforo: personas sentadas a la vez en todo el local.
  aforo: 30,

  // Cuánto ocupa la mesa una reserva, en minutos.
  duracion: 90,

  // Cada cuántos minutos se puede reservar.
  cada: 30,

  // Grupo máximo por la web. Los más grandes, por teléfono.
  grupoMaximo: 8,

  // Con cuántos días de antelación se puede reservar como mucho.
  diasMaximo: 60,

  // Minutos mínimos entre "ahora" y la hora reservada.
  antelacion: 60,

  // Turnos: primera y última hora a la que se puede reservar.
  turnos: {
    comida: { nombre: "Comida", desde: "13:00", hasta: "15:30" },
    cena:   { nombre: "Cena",   desde: "20:00", hasta: "22:30" },
  },

  // Qué turnos abre cada día. 0 = domingo, 1 = lunes... 6 = sábado.
  semana: {
    0: ["comida"],
    1: [],
    2: ["comida", "cena"],
    3: ["comida", "cena"],
    4: ["comida", "cena"],
    5: ["comida", "cena"],
    6: ["comida", "cena"],
  },
};

// La carta. Añade, quita o cambia platos aquí y la web se actualiza sola.
const CARTA = [
  { grupo: "Para compartir", platos: [
    ["Garbanzos aliñados", "Con pimentón, limón y perejil", 8.5, "Vegano"],
    ["Hummus de la casa", "Aceite de oliva y pan de pita tostado", 7.5, "Vegano"],
    ["Ensalada de hojas y encurtidos", "Aliño de mostaza y semillas", 9, "Vegetariano"],
    ["Croquetas de gamba", "Seis unidades", 11],
  ]},
  { grupo: "Del puerto", platos: [
    ["Pescado del día a la plancha", "Con patata y verduras de temporada", 19.5],
    ["Mejillones al vino blanco", "Ajo, laurel y un punto de guindilla", 13],
    ["Arroz meloso de sepia", "Mínimo dos personas, precio por persona", 17],
  ]},
  { grupo: "De la brasa", platos: [
    ["Pollo de corral al limón", "Medio pollo con patatas asadas", 16],
    ["Berenjena asada", "Yogur, granada y hierbabuena", 12, "Vegetariano"],
    ["Entrecot madurado", "300 gramos, con ensalada", 24],
  ]},
  { grupo: "Postres y café", platos: [
    ["Bollo relleno de queso crema", "Recién horneado", 5.5, "Vegetariano"],
    ["Fresas con nata", "Solo en temporada", 6, "Vegetariano"],
    ["Tarta de queso", "Con mermelada de frutos rojos", 6.5, "Vegetariano"],
    ["Café de especialidad", "Solo, cortado o con leche", 2],
  ]},
];
