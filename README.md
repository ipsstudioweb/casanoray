# Casa Noray

Web de práctica de un restaurante inventado, con reservas y panel.

| Archivo | Qué hace |
|---|---|
| `config.js` | Horario, aforo, carta y código del contador de visitas. **Empieza por aquí.** |
| `index.html` | El contenido de la web y del panel |
| `estilos.css` | Colores, letras y diseño |
| `reservas.js` | Guarda las reservas y calcula si hay sitio |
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

## Lo que falta

- Las reservas se guardan solo en el navegador de quien reserva. Falta conectarlas a una base de datos (Supabase).
- El panel no tiene contraseña. No metas datos reales hasta que la tenga.

## Fotos

Vienen de las plantillas de código abierto Tabler y Start Bootstrap. Para un restaurante real, usa fotos propias.
