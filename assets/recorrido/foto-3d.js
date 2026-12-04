import * as Three from "../../vendor/three/three.module.min.js";

// Coordenadas normalizadas de las líneas de fuga de cada imagen.
const profiles = {
  barrio: { horizon: 0.49, center: 0.50, left: 0.25, right: 0.21, near: 3.3, travel: 1.48 },
  embalse: { horizon: 0.48, center: 0.48, left: 0.66, right: 0.60, near: 3.9, travel: 1.72 },
  red: { horizon: 0.51, center: 0.44, left: 0.43, right: 0.37, near: 3.5, travel: 1.52 },
  cierre: { horizon: 0.49, center: 0.33, left: 0.56, right: 0.38, near: 3.2, travel: 1.36 },
};
const focalDistance = 4.6;
const far = 13.5;
const { clamp, lerp, smoothstep } = Three.MathUtils;

function distanceFor(u, y, profile) {
  const ground = clamp((y - profile.horizon) / (1 - profile.horizon), 0, 1);
  const offset = u - profile.center;
  const width = offset < 0 ? profile.center : 1 - profile.center;
  const edge = Math.abs(offset) / width;
  const roof = lerp(profile.horizon, offset < 0 ? profile.left : profile.right, edge);
  const side = edge * smoothstep(y, roof - 0.06, roof + 0.16) * 0.92;
  return 1 / lerp(1 / far, 1 / profile.near, Math.max(ground, side));
}

function loadImage(url) {
  const image = new Image();
  image.src = url;
  return image.decode().then(() => image);
}

async function depthSampler(url) {
  try {
    const image = await loadImage(url);
    const bitmap = document.createElement("canvas");
    const width = bitmap.width = image.naturalWidth;
    const height = bitmap.height = image.naturalHeight;
    const context = bitmap.getContext("2d");
    context.drawImage(image, 0, 0);
    const { data } = context.getImageData(0, 0, width, height);
    return (u, y) => {
      const column = Math.round(u * (width - 1));
      const row = Math.round(y * (height - 1));
      return data[(row * width + column) * 4] / 255;
    };
  } catch {
    return null;
  }
}

function projectedMesh(image, profile, material, sampleDepth) {
  const aspect = image.naturalWidth / image.naturalHeight;
  const geometry = new Three.PlaneGeometry(2, 2, 144, 82);
  const positions = geometry.attributes.position;
  const uv = geometry.attributes.uv;
  for (let index = 0; index < positions.count; index++) {
    const u = uv.getX(index);
    const v = uv.getY(index);
    const depth = sampleDepth
      ? 1 / lerp(1 / far, 1 / profile.near, sampleDepth(u, 1 - v))
      : distanceFor(u, 1 - v, profile);
    const scale = depth / focalDistance;
    // Cada vértice queda en el mismo rayo de la fotografía base.
    positions.setXYZ(index, (2 * u - 1) * aspect * scale, (2 * v - 1) * scale, -depth);
  }
  const texture = new Three.Texture(image);
  texture.colorSpace = Three.SRGBColorSpace;
  texture.anisotropy = 2;
  texture.needsUpdate = true;
  const mesh = new Three.Mesh(geometry, material);
  mesh.frustumCulled = false;
  return { aspect, mesh, profile, texture };
}

export function createPhotoRenderer({ invalidate, assets } = {}) {
  const renderer = new Three.WebGLRenderer({ antialias: true });
  const camera = new Three.PerspectiveCamera(25, 1, 0.1, 35);
  const scene = new Three.Scene();
  scene.background = new Three.Color("#14191c");
  const images = new WeakMap();
  const viewport = { value: new Three.Vector2(1, 1) };
  const pointer = { value: new Three.Vector2(0.5, 0.5) };
  const strength = { value: 0 };
  const light = { value: 0 };
  const material = new Three.MeshBasicMaterial({ toneMapped: false });
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { viewport, pointer, strength, light });
    shader.vertexShader = `
      uniform vec2 viewport;
      uniform vec2 pointer;
      uniform float strength;
    ` + shader.vertexShader.replace("#include <project_vertex>", `
      #include <project_vertex>
      vec2 screen = gl_Position.xy / gl_Position.w * 0.5 + 0.5;
      vec2 delta = (screen - pointer) * viewport;
      float radius = clamp(viewport.x * .135, 95., 193.);
      float r = length(delta) / radius;
      float mask = pow(max(0., 1. - r*r), 2.);
      vec2 ripple = vec2(sin(r * 15. + delta.y * .032), cos(r * 15. + delta.x * .028));
      gl_Position.xy -= 2. * gl_Position.w * strength * mask * (delta * .43 + ripple * 10.) / viewport;
    `);
    shader.fragmentShader = "uniform float light;\n" + shader.fragmentShader.replace(
      "#include <map_fragment>", `
      #include <map_fragment>
      float highlights = smoothstep(.12, .58, dot(diffuseColor.rgb, vec3(.2126,.7152,.0722)));
      diffuseColor.rgb *= 1. + light * (.08 + .23 * highlights);
    `);
  };

  let current;

  function requestPhoto(image) {
    let entry = images.get(image);
    if (!entry) {
      entry = {};
      images.set(image, entry);
      const profile = profiles[image.dataset.scene];
      const local = assets?.[image.dataset.scene];
      const source = new URL(image.currentSrc || image.src);
      const depth = new URL(`profundidad/${source.pathname.split("/").pop()}`, source);
      Promise.all([
        local ? loadImage(local.image) : image,
        depthSampler(local?.depth || depth.href),
      ]).then(([texture, sample]) => {
        entry.photo = projectedMesh(texture, profile, material, sample);
      }).catch((error) => {
        entry.error = error;
      }).finally(() => invalidate?.());
    }
    if (entry.error) throw entry.error;
    return entry.photo;
  }

  function resize(width, height, pixelRatio) {
    const scale = Math.min(pixelRatio, 1.45, 1600 / width, 1040 / height);
    renderer.setSize(Math.max(1, Math.round(width * scale)), Math.max(1, Math.round(height * scale)), false);
    viewport.value.set(width, height);
    camera.aspect = width / height;
  }

  function render(image, progress, hotspot, restored) {
    const photo = requestPhoto(image);
    if (!photo) return false;
    if (current !== photo) {
      if (current) scene.remove(current.mesh);
      current = photo;
      if (!material.map) material.needsUpdate = true;
      material.map = photo.texture;
      scene.add(photo.mesh);
    }

    const { profile } = photo;
    const cover = Math.min(1, photo.aspect / camera.aspect);
    const halfAngle = Math.atan(cover * 0.955 / focalDistance);
    camera.fov = Three.MathUtils.radToDeg(2 * halfAngle);
    camera.updateProjectionMatrix();
    const travelled = smoothstep(progress, 0, 1) * profile.travel;
    // La cámara viaja hacia el punto de fuga con la misma lente y orientación.
    const directionX = (2 * profile.center - 1) * photo.aspect / focalDistance;
    const directionY = (1 - 2 * profile.horizon) / focalDistance;
    camera.position.set(
      travelled * directionX,
      travelled * directionY,
      -travelled,
    );
    if (hotspot) pointer.value.set(hotspot.x, 1 - hotspot.y);
    strength.value = hotspot ? 1 : 0;
    light.value = restored;
    renderer.render(scene, camera);
    return true;
  }

  return { canvas: renderer.domElement, resize, render };
}
