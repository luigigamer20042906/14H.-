# Maqueta geométrica de 14H

Esta maqueta corresponde al recorrido previo. [`escena.js`](../../assets/recorrido/escena.js) contiene sus modelos, materiales, iluminación y trayectoria. La web actual usa las imágenes aportadas en mallas de profundidad definidas en [`foto-3d.js`](../../assets/recorrido/foto-3d.js).

## Exportar imágenes y video de la maqueta

Con FFmpeg disponible, ejecuta estos comandos desde `docs/maqueta`.

```sh
npm install --no-save --no-package-lock playwright@1.58.2
npx playwright install chromium
RECORRIDO_WIDTH=1440 RECORRIDO_HEIGHT=810 RECORRIDO_POSTERS=true node render.cjs
RECORRIDO_WIDTH=960 RECORRIDO_HEIGHT=540 RECORRIDO_FRAMES=178 RECORRIDO_FPS=12 RECORRIDO_CRF=23 node render.cjs
```

El video maestro se exporta a 24 fps. Estos cortes corresponden al 34 y al 73 % de su trayectoria. Cada par de tramos comparte un fotograma.

```sh
ffmpeg -i recorrido-14h.mp4 -vf 'trim=end_frame=122,setpts=PTS-STARTPTS' -an -c:v libx264 -crf 24 -g 8 -bf 0 -movflags +faststart barrio.mp4
ffmpeg -i recorrido-14h.mp4 -vf 'trim=start_frame=121:end_frame=260,setpts=PTS-STARTPTS' -an -c:v libx264 -crf 24 -g 8 -bf 0 -movflags +faststart embalse.mp4
ffmpeg -i recorrido-14h.mp4 -vf 'trim=start_frame=259,setpts=PTS-STARTPTS' -an -c:v libx264 -crf 24 -g 8 -bf 0 -movflags +faststart red.mp4
```

Para cambiar la cámara de la maqueta, edita la trayectoria `flight` en `escena.js`.

## Texturas

Los materiales usan luminancia en el canal rojo y rugosidad en el verde. Las copias WebP de `assets/recorrido/texturas` se prepararon a 768 × 768. Los tres originales tienen licencia CC0.

- Hormigón de Poly Haven. [Concrete](https://polyhaven.com/a/concrete)
- Roca y vegetación de Rob Tuytel para Poly Haven. [Aerial Grass Rock](https://polyhaven.com/a/aerial_grass_rock)
- Pavimento de ambientCG. [Asphalt 030](https://ambientcg.com/view?id=Asphalt030)
