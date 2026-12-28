# Cartelera del local

## Publicarla (una sola vez)

1. Descomprimí el zip. En GitHub creá un repositorio **nuevo** y privado, `cartelera-ggav`, y subí todos los archivos de la carpeta.
2. En Railway: New Project, Deploy from GitHub repo, y elegí `cartelera-ggav`.
3. En el servicio, pestaña Variables, agregá `ADMIN_PASSWORD` con la clave que quieras para el panel.
4. Clic derecho en el proyecto, Volume, conectalo al servicio con la ruta `/data`. Ahí se guardan las fotos. Sin esto se borran con cada actualización.
5. En Settings, Networking, tocá Generate Domain. Si querés una dirección propia, agregá ahí `pantallas.grupoaltovalle.com.ar` y cargá en Netlify los registros DNS que te muestre Railway.

## Conectar cada televisor o tablet

1. Abrí el navegador del equipo y entrá a `tu-direccion/tv`. En Android TV o Google TV, si no trae navegador, instalá uno desde Play Store (por ejemplo TV Bro).
2. Aparece un número de 4 cifras. En el panel (`tu-direccion/admin`), Pantallas, Agregar pantalla, escribilo.
3. Apretá OK en el control, o tocá la pantalla, para verla completa.
4. En los ajustes del equipo, desactivá el protector de pantalla y el apagado automático.
5. Guardá la página como inicio o favorito del navegador.

## Para tener en cuenta

- Videos: MP4 (H.264), hasta 300 MB. Se reproducen sin sonido.
- Las pantallas toman los cambios en unos 15 segundos.
- Si se corta internet siguen con lo último que tenían, siempre que el navegador del equipo permita guardar copias.
- La hora es la de Argentina. Se cambia con la variable `ZONA_HORARIA`.
