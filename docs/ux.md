# Fase 1 — Diseño y prototipado

Proyecto: 14H — Ecuador a oscuras. Referente visual: [Leo Burnett](https://leoburnett.com/). Identidad propia de carácter documental, sobrio y editorial.

- [Wireframes V02 aprobados](https://www.figma.com/design/FFagvn9kxkeXvnx0oNPZxh?node-id=10-32)
- [Interfaces de alta fidelidad y sistema visual](https://www.figma.com/design/FFagvn9kxkeXvnx0oNPZxh?node-id=16-99)
- [Wireframes V01, evidencia de iteración](https://www.figma.com/design/FFagvn9kxkeXvnx0oNPZxh?node-id=4-14)

## Arquitectura

Inicio / Sentir (#impacto) → Entender (#analisis) → Actuar (#futuro) → inicio. Menú persistente, acceso directo a los capítulos, scroll dentro de cada vista. Cada capítulo tiene gancho, contexto, exploración y cierre.

| Vista | Acción | Respuesta | Feedback | Objetivo UX |
|---|---|---|---|---|
| 01 | I01: seleccionar hito con slider | Carga fecha, horas y fuente; actualiza las luces de los 24 edificios | Barra de 24 horas, porcentaje, cambio de luminosidad | Experimentar la magnitud |
| 01 | I02: pasar el cursor, tocar un edificio o usar las flechas del teclado | Revela unidad de tiempo y contexto | Tooltip, resaltado | Comprender lo representado |
| 02 | I03: alternar demanda y variación | Cambia series y escala | Leyenda, gráfico y cifras | Descubrir patrones |
| 02 | I04: elegir dos meses en gráfico o selectores accesibles | Actualiza la comparación | Meses A y B destacados, cifras y diferencia | Comparar sin sobrecarga |
| 03 | I05: cambiar disponibilidad hidroeléctrica | Recalcula suministro | Red, porcentaje, interpretación | Comprender dependencia |
| 03 | I06: elegir aporte alternativo | Recalcula el escenario | Estado activo y red dinámica | Explorar compensación |

## Sistema visual

Negro #101110, blanco cálido #F5F4EE, amarillo eléctrico #DFEF39, gris #B6B9AE. Space Grotesk (titulares y texto), IBM Plex Mono (datos y etiquetas), con alternativas locales. Márgenes desktop 64 px, móvil 20 px; retículas de 12, 8 y 4 columnas. Controles de 44 px o más, foco visible, alternativas accesibles al lienzo y respeto a movimiento reducido. Amarillo sobre negro o negro sobre amarillo; en fondo claro, texto oscuro.

La implementación mantiene tres vistas, no tres dashboards. Las cifras históricas se distinguen de las hipótesis. La navegación y las alternativas de teclado no cuentan como interacciones adicionales de la rúbrica.

## V3: evolución creativa

La metáfora de luz, flujo y conexión sustituye la retícula y el gráfico radial de las versiones anteriores, conservando la arquitectura aprobada. I01 e I02 actúan sobre una ciudad de 24 unidades temporales; I03 e I04 sobre ondas de demanda o variación; I05 e I06 sobre la red de distribución simbólica. Las cuatro corrientes de la matriz son una visualización contextual adicional, no una pantalla adicional ni una interacción obligatoria. Ver README para las equivalencias y límites de representación.

### V4: exploración complementaria — Entender

| Acción | Respuesta | Feedback |
| --- | --- | --- |
| Variar disponibilidad hidroeléctrica | Recalcular el aporte del agua y el total respecto a la base fija de 2024 | Corriente más delgada o ancha, porcentaje y déficit actualizados |
| Seleccionar una fuente | Resaltar su flujo, atenuar visualmente los demás | Estado seleccionado, descripción y aporte exacto |
| Recuperar referencia | Restablecer disponibilidad al 100% y limpiar selección | Etiqueta «Referencia histórica / 2024» y composición original |

El ejemplo inicial es hipotético (75% de disponibilidad hidroeléctrica). No altera el dataset ni sustituye la comparación mensual y los controles de simulación originales.


## V5 — Dirección editorial e implementación

El negro, el blanco cálido y el amarillo eléctrico vuelven a articular el recorrido. La portada conserva el titular a la izquierda y la visualización a la derecha en escritorio. En móvil, el titular, la ciudad y el control cronológico aparecen en orden de lectura. Los capítulos oscuros enmarcan la entrada y el cierre, y el capítulo de análisis usa el fondo claro aprobado. Se mantuvo la navegación de capítulos visible en móvil y se añadió acceso a Fuentes en la cabecera.

Los wireframes y la alta fidelidad aportan la jerarquía, la paleta y la retícula. La evolución generativa de V3–V4 se mantiene en el código: la matriz abstracta de puntos se traduce en una ciudad, y la comparación mensual usa ondas con eje vertical. El capítulo de análisis incorpora además la exploración de corrientes de V4. Las fotografías en blanco y negro y sus pies acompañan el cambio de ritmo entre los bloques de datos y los cierres narrativos.

La ciudad atenúa cada conjunto de ventanas, las corrientes muestran el tramo pendiente respecto a una escala fija y la red conecta dos entradas con cinco ramificaciones. En movimiento reducido, los cambios visuales son inmediatos. La tabla mensual, los selectores, los cálculos textuales y las fuentes permiten acceder a las cifras sin depender de leer los lienzos.

## Relato visual continuo

Sentir, Entender y Actuar son tres secciones consecutivas. La cabecera marca el capítulo a medida que se lee, y cada enlace sigue llevando a un punto concreto. La cronología enlaza con la causa hidroeléctrica, y de ahí se pasa a la capacidad de respuesta de la red.

Las entradas de los tres capítulos usan los videos aportados. La cámara avanza al bajar el cursor sobre la escena y retrocede al subirlo. La lente de refracción sigue al mouse sobre el fotograma y el contenido permanece fijo. Al cambiar el desplazamiento de página, la cámara retoma su trayecto desde el punto de lectura. En el cierre, las luces de la subestación ganan intensidad a medida que aparece el contenido. En movimiento reducido se usan las imágenes fijas.

En Entender, la corriente hidroeléctrica nace junto a las turbinas de la recreación y converge con las otras tres fuentes en un medidor anclado a la base de 2024. Se puede destacar su recorrido desde **Turbinas** o desde la leyenda. El control de disponibilidad altera la generación que llega al medidor.

El recorrido empieza en silencio. El botón **Sonido** activa o silencia el ambiente, los clics y las notas de las ventanas. El aire del barrio, el oleaje del embalse y el zumbido de la subestación se mezclan gradualmente. Con el sonido activo, las ventanas responden al toque con notas breves. **Intro** o **Espacio** activa la nota del edificio que se explora con el teclado. El ambiente baja de intensidad mientras cambian los datos.
