# 14H — Ecuador a oscuras

Documental digital interactivo sobre la crisis eléctrica de Ecuador en 2024. Proyecto final de Diseño Gráfico en la Universidad del Azuay. La energía funciona como lenguaje visual. El recorrido pasa por **Sentir**, **Entender** y **Actuar**.

## Abrir el proyecto

La carpeta contiene una web estática. Para servirla en tu computador, abre una terminal en la carpeta que contiene `index.html` y ejecuta:

```sh
python3 -m http.server 3000
```

Abre [http://localhost:3000/](http://localhost:3000/). Sirve el proyecto por HTTP si vas a evaluar la carga de `data/datos.json`. También puedes extraer el ZIP y abrir `index.html` en Chromium. En ese caso, el proyecto toma los datos de `data/fallback.js` y carga la cámara 3D desde un script local. Las fotografías, las tipografías y p5.js se incluyen en el proyecto.

En el pie **Fuentes, metodología y créditos** puedes consultar las referencias, abrir el dataset y comprobar el estado del motor. El mensaje **Motor activo · p5.js 1.11.3 · cuatro lienzos** se muestra cuando las cuatro instancias han inicializado correctamente.

## Recorrido y código

| Capítulo | Interacciones principales | Representación |
| --- | --- | --- |
| [Sentir](#sentir) | Cambiar de hito y explorar los edificios con cursor, toque o teclado | Ciudad de 24 unidades simbólicas. Se iluminan 24 menos las horas del hito. |
| [Entender](#entender) | Alternar GWh y variación interanual, y comparar dos meses | Ondas de demanda. Cada línea central pasa por los valores de CENACE. |
| [Actuar](#actuar) | Cambiar la disponibilidad hidroeléctrica y elegir Base, +10% o +20% | Red con 100 nodos simbólicos que responden al porcentaje de suministro. |

Los tres capítulos ocupan una sola página. Al desplazarte, el menú marca el capítulo actual. Los enlaces `#impacto`, `#analisis` y `#futuro` llevan directamente a sus encabezados. La introducción se puede saltar y se omite con movimiento reducido o al entrar por un enlace a otro punto del relato.

### Sentir

El hito inicial es el 25 de octubre. Las 14 horas representan un máximo programado. Los edificios tienen alturas ilustrativas y todos representan la misma unidad temporal. La cronología reúne seis hitos de distinto alcance geográfico y temporal.

### Entender

El 64,9% resume la participación hidroeléctrica en el suministro neto contabilizado por CENACE. En la represa interactiva, el cauce de energía de las turbinas se une al de las otras tres fuentes. El ancho de cada corriente en el medidor equivale a su aporte respecto al suministro neto de 2024. Reducir la disponibilidad hidroeléctrica del 100% al 75% deja un suministro de 83,7825% de la base. **Turbinas** destaca la corriente hidroeléctrica y sincroniza su selección con la leyenda. El botón de referencia restaura el 100% histórico y limpia la selección. Los datos de los doce meses también están disponibles en una tabla HTML.

### Actuar

El modelo educativo calcula `S = 64,87 × H / 100 + 35,13 × (1 + A / 100)`. `H` es la disponibilidad hidroeléctrica respecto a la generación de referencia de 2024 y `A` el incremento relativo del conjunto de otras fuentes e importaciones. `S` se expresa como porcentaje del suministro de referencia. A 100% de disponibilidad y +20% de aporte alternativo, el resultado es 107,026%. La red enciende sus 100 nodos y la cifra conserva el excedente. El modelo explora un balance educativo anual. No estima horas de apagón, capacidad, costos ni demanda futura.

### Recorrido 3D

El recorrido enlaza el barrio, la represa y dos encuadres de la subestación. Usa las cuatro imágenes aportadas al proyecto, optimizadas para web. El desplazamiento controla la cámara, y los accesos a la cronología, a la represa y a la simulación permiten ir directo a los datos.

Los tres videos aportados se escalaron de 720p a 1080p para el sitio. Mueve el mouse hacia abajo para avanzar por los fotogramas y hacia arriba para retroceder. Al usar la rueda o salir de la escena, el desplazamiento de página vuelve a controlar el trayecto. La lente distorsiona el fotograma visible alrededor del cursor, incluso durante la búsqueda del siguiente cuadro, y también actúa sobre las fotografías. Si un video falla, se recupera la versión 3D de su imagen. La escena final de la subestación utiliza esa misma técnica y aumenta sus luces al llegar al cierre.

Los mapas de profundidad se calcularon con Depth Anything V2 Small y se incluyen como imágenes WebP. La descarga incorpora las texturas y el render en `foto-3d-local.js` para abrir `index.html` directamente. Si cambias el render, los fondos o los mapas, actualiza ese paquete con `node docs/maqueta/empaquetar-local.mjs`. [Depth Anything V2 Small](https://huggingface.co/depth-anything/Depth-Anything-V2-Small)

El recorrido empieza en silencio. El botón **Sonido** activa o silencia el ambiente, los clics, los toques sobre las escenas y las notas de las ventanas. Un toque breve confirma la activación. Los archivos de video no llevan pistas de audio. Web Audio mezcla tres ambientes tenues que evocan el aire del barrio, el agua del embalse y el zumbido de la subestación. Con el sonido activo, cada ventana responde con una nota breve al tocarla. **Intro** o **Espacio** reproduce la nota del edificio seleccionado con el teclado. El ambiente se atenúa al ajustar los datos y vuelve de forma gradual.

En móvil, las ventanas admiten toques cerca de la fachada y las notas usan un registro más claro para el altavoz del teléfono. Si el navegador suspende el audio, el siguiente toque sonoro puede reactivarlo. En navegadores compatibles, **Sonido** activa la sesión de reproducción y restaura el modo anterior al silenciar.

### Archivos principales

- `index.html` y `styles.css` contienen los capítulos, el contenido y la retícula de 12, 8 y 4 columnas.
- `experiencia.js` dibuja la lente y sintetiza el sonido. `experiencia.css` presenta la represa con la misma identidad del documental.
- `capitulos.js` sincroniza el desplazamiento con la cámara. `capitulos.css` compone los fondos y las fotografías. `assets/recorrido/foto-3d.js` define la profundidad, el recorrido y el efecto del cursor en las imágenes.
- `app.js` enlaza los controles, presenta los datos y maneja las rutas. `sketches.js` contiene los cuatro dibujos y su ciclo de vida. Cada lienzo usa `setup`, `draw` y `resizeCanvas` de p5.js en modo instancia. Los lienzos pausados se reactivan al volver a entrar en pantalla.
- `data/datos.json` contiene la cronología, matriz, demanda, racionamiento, estimaciones económicas y fuentes. La copia `data/fallback.js` permite abrir el archivo localmente.
- `assets/` contiene fotografías, Space Grotesk e IBM Plex Mono. Las licencias OFL acompañan las fuentes. `vendor/` reúne p5.js 1.11.3 (LGPL) y Three.js 0.183.2 (MIT).
- [Documentación UX](docs/ux.md) y [créditos fotográficos](docs/fotografias.md) completan el material del examen.

## Datos y referencias

El [Informe anual de CENACE 2024](https://www.cenace.gob.ec/wp-content/uploads/downloads/2025/04/Informe-Anual-CENACE-2024-vf-1-88_c.pdf) documenta la matriz (p. 45), la demanda (p. 51, tabla 1.8) y la energía racionada (p. 87). Los [Apuntes de Economía n.º 77 del BCE](https://contenido.bce.fin.ec/documentos/PublicacionesNotas/Catalogo/Apuntes/ae77.pdf) documentan la cronología y las pérdidas estimadas para las empresas encuestadas. [El Universo](https://www.eluniverso.com/noticias/economia/apagones-cortes-de-luz-ecuador-nuevos-horarios-septiembre-2024-nota/) complementa el hito de septiembre. La demanda registrada y la energía racionada son indicadores distintos. Cada fotografía está fechada y se presenta como contexto anterior a la crisis.

## Pruebas de esta versión

Se probó el sitio servido por HTTP en Chromium 156, en 320, 390, 768, 1024 y 1440 px, y en orientación horizontal de 844 × 390 px. En los tres capítulos se comprobó el ancho de página y el alto de los controles principales. Se verificaron los cuatro `canvas.p5Canvas` con dibujo real, los cambios de estado, los límites del modelo, la selección y restablecimiento de corrientes, la navegación por hash, la entrada por enlace directo y el historial del navegador.

Se probaron el cursor, el teclado, el toque emulado, el salto de introducción y la preferencia de movimiento reducido. La auditoría automatizada con axe-core 4.11.1 no registró infracciones en los criterios WCAG A/AA revisados en Chromium. Se verificaron las reservas al bloquear fotos, JSON y p5.js, así como la carga de recursos bajo un subdirectorio equivalente al de Pages.

El recorrido avanza en ambos sentidos de desplazamiento. Con movimiento reducido se ven los cuatro fondos fijos.

La revisión WebGL verificó un solo lienzo para los tres capítulos y el cierre en Chromium a 1440 × 960 y 390 × 844 px. La misma revisión comprobó que el sonido inicia apagado, que siguen activos los cuatro lienzos de p5.js y que el comparador empieza en marzo y octubre.

## Publicar en GitHub Pages

### Desde el ZIP

1. Extrae el ZIP de 14H. Abre la carpeta extraída y comprueba que ves `index.html`, `assets/`, `data/` y `vendor/` al mismo nivel.
2. Crea un repositorio público en GitHub. Usa el nombre que prefieras. Si creas uno vacío, la pantalla inicial ofrece el enlace **uploading an existing file**. En un repositorio con archivos, usa **Add file → Upload files**.
3. Sube el contenido de la carpeta extraída directamente a la raíz de `main`. Incluye los subdirectorios y `.nojekyll`. Si el selector de archivos oculta `.nojekyll`, puedes crearlo vacío en la raíz con **Add file → Create new file**.
4. En **Settings → Pages → Build and deployment**, elige **Deploy from a branch**, selecciona `main` y **/ (root)**, y guarda. GitHub Pages sirve el sitio estático sin paso de compilación.
5. Abre la URL que aparezca en **Settings → Pages**. Revisa los tres capítulos, las fotografías y el estado del motor en **Fuentes**.

### Con el historial de commits

Si necesitas conservar los commits del proyecto, descarga `14H-historial.bundle` por separado. Clónalo desde Terminal y dirige `origin` a un repositorio público vacío de tu cuenta. Sustituye el usuario y el nombre del repositorio por los tuyos.

```sh
git clone 14H-historial.bundle 14h-ecuador
cd 14h-ecuador
git remote set-url origin https://github.com/TU-USUARIO/14h-ecuador.git
git push -u origin main
```

Luego configura **Settings → Pages** con `main` y **/ (root)**.
