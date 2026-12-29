# Casa Noray

Web de práctica de un restaurante inventado, con reservas y panel.

| Archivo | Qué hace |
|---|---|
| `config.js` | Horario, aforo, carta y código del contador de visitas. **Empieza por aquí.** |
| `index.html` | El contenido de la web y del panel |
| `estilos.css` | Colores, letras y diseño |
| `base-de-datos.sql` | Las tablas, las normas y los permisos. Se pega en Supabase, en SQL Editor |
| `reservas.js` | Habla con la base de datos |
| `web.js` | El formulario que usa el cliente |
| `panel.js` | El panel del restaurante (`#panel`) y las visitas por mes |

## Publicarla en GitHub Pages

1. Crea un repositorio público, por ejemplo `casa-noray`.
2. **Add file > Upload files** y sube todo, con la carpeta `img` incluida. `index.html` tiene que quedar en la raíz.
3. **Settings > Pages**, rama `main`, carpeta `/ (root)`, **Save**.

## Activar el contador de visitas

1. Crea una cuenta en goatcounter.com y elige un código.
2. Escríbelo en `config.js`, en `goatcounter: ""`.
3. En los ajustes de GoatCounter, activa **Allow adding visitor counts on your website** para que el panel pueda leer las visitas. Las cifras pueden tardar hasta 4 horas en actualizarse.

## Base de datos

1. En Supabase, **Authentication > Users > Add user**: tu correo y una contraseña, con **Auto Confirm User** marcado.
2. **SQL Editor**: pega `base-de-datos.sql` entero y pulsa **Run**. Al final sale tu correo.
3. En **Authentication**, desactiva que se puedan registrar usuarios nuevos.

La clave `publishable` puede estar en `config.js`. La `secret`, nunca.

## Cómo se confirma una reserva

1. El cliente pide mesa. La reserva queda **pendiente** y guarda el sitio 60 minutos (tabla `ajustes`, columna `espera`).
2. Pulsa **Confirmar por WhatsApp** y envía el mensaje ya escrito.
3. En el panel, **Confirmar y responder** marca la reserva y abre el chat con la respuesta escrita.

Confirma solo si el mensaje viene del mismo teléfono que la reserva.

## Lo que falta

- Que las confirmaciones salgan solas. Ahora las envía una persona con un clic, porque la API de WhatsApp es de pago.

## Fotos

Vienen de las plantillas de código abierto Tabler y Start Bootstrap. Para un restaurante real, usa fotos propias.
