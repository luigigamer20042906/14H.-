/* Una sola escena para el sitio y el render de la maqueta de 14H. */
import * as T from "../../vendor/three/three.module.min.js";

const scene = new T.Scene();
scene.fog = new T.FogExp2("#303f52", 0.0063);
const camera = new T.PerspectiveCamera(49, 1, 0.15, 480);
const renderer = new T.WebGLRenderer({ antialias: true });
renderer.outputColorSpace = T.SRGBColorSpace;
renderer.toneMapping = T.ACESFilmicToneMapping;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = T.PCFShadowMap;
export const canvas = renderer.domElement;

const sky = new T.Mesh(
  new T.SphereGeometry(390, 32, 16),
  new T.ShaderMaterial({
    side: T.BackSide,
    depthWrite: false,
    vertexShader: `
      varying vec3 skyRay;
      void main() {
        skyRay = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      varying vec3 skyRay;
      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
      }
      float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 w = f*f*(3.0-2.0*f);
        return mix(mix(hash(i),hash(i+vec2(1.,0.)),w.x),
                   mix(hash(i+vec2(0.,1.)),hash(i+vec2(1.,1.)),w.x),w.y);
      }
      void main() {
        vec3 ray = normalize(skyRay);
        float horizon = exp(-max(ray.y,0.)*5.4);
        vec3 low = vec3(.080,.114,.158);
        vec3 high = vec3(.008,.015,.038);
        vec3 skyColor = mix(high, low, horizon);
        vec2 p = vec2(ray.x / max(.55, abs(ray.z)), ray.y * 2.7);
        p *= vec2(1.15, 1.9);
        float fields = noise(p*5. + vec2(8.,0.))*0.54
          + noise(p*10. + vec2(3.,8.))*0.26 + noise(p*22.)*.14 + noise(p*40.)*.06;
        float clouds = smoothstep(.39,.65,fields) * smoothstep(.015,.14,ray.y);
        float rim = max(0., clouds - smoothstep(.39,.65, fields - .052));
        float moonlight = pow(max(0.,dot(ray,normalize(vec3(-.43,.21,-.87)))),14.);
        skyColor += vec3(.17,.174,.162)*moonlight*(.27+rim*1.8);
        skyColor = mix(skyColor, skyColor * .39, clouds*.71);
        gl_FragColor = vec4(skyColor,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  }),
);
scene.add(sky);
const lightProbeScene = new T.Scene();
lightProbeScene.add(sky.clone());
const convolution = new T.PMREMGenerator(renderer);
const skyEnvironment = convolution.fromScene(lightProbeScene, 0.018, 0.1, 600);
convolution.dispose();

scene.add(new T.HemisphereLight("#d5e8ff", "#394533", 1.19));
const moonlight = new T.DirectionalLight("#bcd3f4", 2.65);
moonlight.shadow.mapSize.set(768, 768);
Object.assign(moonlight.shadow.camera, {
  left: -42,
  right: 42,
  top: 42,
  bottom: -42,
  near: 1,
  far: 135,
});
moonlight.shadow.camera.updateProjectionMatrix();
moonlight.shadow.normalBias = 0.06;
moonlight.shadow.bias = -0.0002;
moonlight.shadow.intensity = 0.65;
moonlight.castShadow = true;
scene.add(moonlight, moonlight.target);
const bounce = new T.DirectionalLight("#c9c8a5", 0.4);
bounce.position.set(38, 12, 24);
scene.add(bounce);

const palette = {
  soil: "#2b302a",
  asphalt: "#2d322e",
  asphaltDark: "#1d211e",
  line: "#72796f",
  stone: "#414842",
  dark: "#252a25",
  concrete: "#858e83",
  concreteDark: "#626f63",
  rail: "#6e766a",
  steel: "#424b44",
  paper: "#f5f4ee",
  accent: "#dfef39",
};

let seed = 14024;
function random() {
  seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
  return seed / 4294967296;
}
const range = (min, max) => min + (max - min) * random();
const tint = (base, value) => new T.Color(base).multiplyScalar(value);
const pick = (array) => array[Math.floor(random() * array.length)];
const meshes = new Map();
const object = new T.Object3D();
const material = (color, options = {}) =>
  new T.MeshStandardMaterial({
    color,
    roughness: 0.82,
    ...options,
  });
const loader = new T.TextureLoader();
async function texture(name) {
  const map = await loader.loadAsync(new URL(`./texturas/${name}.webp`, import.meta.url).href);
  map.wrapS = map.wrapT = T.RepeatWrapping;
  map.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy());
  return map;
}
const [concreteMap, asphaltMap, hillMap] = await Promise.all([
  texture("concreto"),
  texture("asfalto"),
  texture("roca"),
]);

function textured(mat, map, scale, contrast, ground = false, pavement = false) {
  mat.customProgramCacheKey = () => (pavement ? "asfalto" : String(ground));
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.surfaceMap = { value: map };
    shader.uniforms.surfaceScale = { value: scale };
    shader.uniforms.surfaceContrast = { value: contrast };
    const varying = "varying vec3 grainPosition; varying vec3 grainNormal;\n";
    shader.vertexShader = varying + shader.vertexShader;
    shader.vertexShader = shader.vertexShader.replace(
      "#include <begin_vertex>",
      `#include <begin_vertex>
        vec4 grainVertex = vec4(position, 1.0);
        vec3 materialNormal = normal;
        #ifdef USE_INSTANCING
          grainVertex = instanceMatrix * grainVertex;
          materialNormal = mat3(instanceMatrix) * materialNormal;
        #endif
        grainPosition = (modelMatrix * grainVertex).xyz;
        grainNormal = mat3(modelMatrix) * materialNormal;`,
    );
    shader.fragmentShader =
      varying +
      "uniform sampler2D surfaceMap; uniform float surfaceScale; uniform float surfaceContrast;\n" +
      shader.fragmentShader;
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <color_fragment>",
        `#include <color_fragment>
        vec3 coords = grainPosition * surfaceScale;
        ${
          ground
            ? "vec3 materialSample = texture2D(surfaceMap,coords.xz).rgb;"
            : `
          vec3 weights = abs(grainNormal);
          vec2 projection = weights.y > max(weights.x, weights.z) ? coords.xz
            : (weights.x > weights.z ? coords.zy : coords.xy);
          vec3 materialSample = texture2D(surfaceMap,projection).rgb;
        `
        }
        float detail = .98 + (materialSample.r - .54) * surfaceContrast;
        float patina = .95 + .08 * cos(grainPosition.x*.47 + sin(grainPosition.z*.33))
          * sin(grainPosition.y*.26 + grainPosition.z*.21);
        ${pavement ? `
          vec2 road = grainPosition.xz;
          vec2 warp = vec2(sin(road.y*2.1), cos(road.x*3.3))*.078;
          float faults = abs(sin((road.x + warp.x)*1.36 + (road.y + warp.y)*.71 + sin(road.y*.78)*.31));
          float broken = smoothstep(.40,.77,texture2D(surfaceMap,road*.047).r);
          float joins = 1. - smoothstep(.009,.048,faults);
          float repair = smoothstep(.43,.7,texture2D(surfaceMap,road*.093).r);
          patina *= (.88 + repair*.24) * (1. - broken*joins*.54);
        ` : `
          float rain = texture2D(surfaceMap, vec2(grainPosition.x + grainPosition.z, grainPosition.y*.18)*.19).r;
          patina *= .85 + rain*.23;
        `}
        diffuseColor.rgb *= detail * patina;`,
      )
      .replace(
        "#include <roughnessmap_fragment>",
        `#include <roughnessmap_fragment>
        roughnessFactor = mix(roughnessFactor, materialSample.g, .48);`,
      );
  };
  return mat;
}
const matte = textured(material("#fff"), concreteMap, 0.22, 0.43);
const reflective = { envMap: skyEnvironment.texture, envMapIntensity: 0.53 };
const road = textured(
  material("#fff", { roughness: 0.37, metalness: 0.14, ...reflective }),
  asphaltMap,
  0.27,
  0.76,
  true,
  true,
);
const glass = material("#fff", {
  roughness: 0.22,
  metalness: 0.41,
  ...reflective,
});
const rock = textured(
  material("#fff", {
    vertexColors: true,
    side: T.DoubleSide,
    roughness: 1,
  }),
  hillMap,
  0.087,
  0.93,
  true,
);

const halfFloat = renderer.extensions.has("EXT_color_buffer_float");
const targetOptions = { type: halfFloat ? T.HalfFloatType : T.UnsignedByteType };
const reflection = new T.WebGLRenderTarget(1, 1, targetOptions);
const reflectionCamera = camera.clone();
const reflectionMatrix = new T.Matrix4();
const clippingPlane = new T.Plane(new T.Vector3(0, 1, 0), 2.3);
const cameraDirection = new T.Vector3();
const mirrorFocus = new T.Vector3();

const refraction = new T.WebGLRenderTarget(1, 1, { ...targetOptions, samples: 2 });
const lens = new T.ShaderMaterial({
  uniforms: {
    image: { value: refraction.texture },
    pointer: { value: new T.Vector2() },
    size: { value: new T.Vector2(1, 1) },
  },
  vertexShader: `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = vec4(position.xy, 0., 1.);
    }
  `,
  fragmentShader: `
    varying vec2 vUv;
    uniform sampler2D image;
    uniform vec2 pointer;
    uniform vec2 size;
    void main() {
      vec2 offset = (vUv - pointer) * size;
      float radius = clamp(size.x * .12, 86., 155.);
      float dist = length(offset) / radius;
      float amount = pow(max(0., 1. - dist * dist), 2.);
      vec2 ripple = vec2(sin(dist * 14. + offset.y * .024), cos(dist * 14. + offset.x * .024));
      vec2 refracted = vUv + amount * (offset * .40 + ripple * 6.) / size;
      gl_FragColor = texture2D(image, refracted);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }
  `,
});
const lensScene = new T.Scene();
const lensQuad = new T.Mesh(new T.PlaneGeometry(2, 2), lens);
lensQuad.frustumCulled = false;
lensScene.add(lensQuad);
const lensCamera = new T.Camera();
const look = new T.Vector3();

export function resize(width, height, pixelRatio = 1, fullResolution = false) {
  const scale = fullResolution ? 1 : Math.min(pixelRatio, 1.5, 1350 / width, 925 / height);
  const w = Math.max(1, Math.round(width * scale));
  const h = Math.max(1, Math.round(height * scale));
  renderer.setSize(w, h, false);
  refraction.setSize(w, h);
  reflection.setSize(Math.max(1, w >> 1), Math.max(1, h >> 1));
  lens.uniforms.size.value.set(width, height);
  camera.aspect = reflectionCamera.aspect = width / height;
  // En vertical, abre el encuadre para que las fachadas y compuertas sigan a la vista.
  camera.fov = reflectionCamera.fov = T.MathUtils.lerp(63, 49,
    T.MathUtils.smoothstep(camera.aspect, 0.5, 1.5));
  camera.updateProjectionMatrix();
  reflectionCamera.updateProjectionMatrix();
}

const glowCanvas = document.createElement("canvas");
glowCanvas.width = glowCanvas.height = 96;
const glowContext = glowCanvas.getContext("2d");
const glowGradient = glowContext.createRadialGradient(48, 48, 0, 48, 48, 48);
glowGradient.addColorStop(0, "rgba(255,241,201,.76)");
glowGradient.addColorStop(0.3, "rgba(248,215,155,.42)");
glowGradient.addColorStop(1, "rgba(218,167,105,0)");
glowContext.fillStyle = glowGradient;
glowContext.fillRect(0, 0, 96, 96);
const glowTexture = new T.CanvasTexture(glowCanvas);
glowTexture.colorSpace = T.SRGBColorSpace;
const glow = new T.MeshBasicMaterial({
  map: glowTexture,
  transparent: true,
  opacity: 0.33,
  depthWrite: false,
  polygonOffset: true,
  polygonOffsetFactor: -2,
  blending: T.AdditiveBlending,
});
const softGround = new T.PlaneGeometry();
function lightPool(x, y, z, w, d, color = "#f2dfa9", mat = glow) {
  part(softGround, mat, color, x, y, z, w, d, 1, -Math.PI / 2);
}
const luminous = new T.MeshBasicMaterial({ color: "#fff" });
const bulb = material("#ffffff", {
  emissive: "#ffda99",
  emissiveIntensity: 0.46,
  roughness: 0.47,
});
const gridGlow = glow.clone();
const lampHalo = new T.SpriteMaterial({
  map: glowTexture,
  color: "#ffdfb0",
  transparent: true,
  opacity: 0,
  depthWrite: false,
  blending: T.AdditiveBlending,
});
const glassCurtain = material("#fff", { roughness: 0.9 });
const boxGeometry = new T.BoxGeometry();
const cylinderGeometry = new T.CylinderGeometry(0.5, 0.5, 1, 14);
const fenceTile = document.createElement("canvas");
fenceTile.width = fenceTile.height = 64;
const fenceInk = fenceTile.getContext("2d");
fenceInk.strokeStyle = "#aab3ad";
fenceInk.lineWidth = 3.5;
fenceInk.beginPath();
for (const y of [-64, 0, 64]) {
  fenceInk.moveTo(0, y);
  fenceInk.lineTo(64, y + 64);
  fenceInk.moveTo(0, y + 64);
  fenceInk.lineTo(64, y);
}
fenceInk.stroke();
const wireMesh = new T.CanvasTexture(fenceTile);
wireMesh.colorSpace = T.SRGBColorSpace;
wireMesh.wrapS = wireMesh.wrapT = T.RepeatWrapping;
wireMesh.repeat.set(12, 8);
const fenceMaterial = material("#879491", {
  map: wireMesh, alphaTest: 0.38, side: T.DoubleSide, metalness: 0.32,
});
const bodyOutline = new T.Shape();
bodyOutline.moveTo(-0.49, -1.76);
bodyOutline.bezierCurveTo(-0.75, -1.72, -0.83, -1.49, -0.83, -0.91);
bodyOutline.lineTo(-0.83, 1.04);
bodyOutline.quadraticCurveTo(-0.8, 1.68, -0.43, 1.79);
bodyOutline.quadraticCurveTo(0, 1.86, 0.43, 1.79);
bodyOutline.quadraticCurveTo(0.8, 1.68, 0.83, 1.04);
bodyOutline.lineTo(0.83, -0.91);
bodyOutline.bezierCurveTo(0.83, -1.49, 0.75, -1.72, 0.49, -1.76);
bodyOutline.quadraticCurveTo(0, -1.81, -0.49, -1.76);
const carBody = new T.ExtrudeGeometry(bodyOutline, {
  depth: 0.52,
  steps: 1,
  bevelEnabled: true,
  bevelSegments: 2,
  bevelThickness: 0.095,
  bevelSize: 0.064,
  curveSegments: 5,
})
  .rotateX(-Math.PI / 2)
  .translate(0, -0.25, 0);
const carPaint = material("#fff", {
  roughness: 0.32,
  metalness: 0.32,
  ...reflective,
});
const canopyGeometry = new T.IcosahedronGeometry(0.5, 2);
const foliageVertices = canopyGeometry.attributes.position;
for (let i = 0; i < foliageVertices.count; i++) {
  const x = foliageVertices.getX(i);
  const y = foliageVertices.getY(i);
  const z = foliageVertices.getZ(i);
  const shape =
    1 + 0.115 * Math.sin(x * 24 + z * 13) * Math.cos(y * 31 - z * 11);
  foliageVertices.setXYZ(i, x * shape, y * shape, z * shape);
}
canopyGeometry.computeVertexNormals();
const group = (geometry, mat) => {
  const key = geometry.uuid + mat.uuid;
  if (!meshes.has(key)) meshes.set(key, { geometry, mat, objects: [] });
  return meshes.get(key);
};
function part(
  geometry,
  mat,
  color,
  x,
  y,
  z,
  sx,
  sy,
  sz,
  ax = 0,
  ay = 0,
  az = 0,
) {
  object.position.set(x, y, z);
  object.scale.set(sx, sy, sz);
  object.rotation.set(ax, ay, az);
  object.updateMatrix();
  group(geometry, mat).objects.push([
    object.matrix.clone(),
    new T.Color(color),
  ]);
}
function box(x, y, z, w, h, d, color, mat = matte, ax = 0, ay = 0, az = 0) {
  part(boxGeometry, mat, color, x, y, z, w, h, d, ax, ay, az);
}
function barrel(x, y, z, d, h, color, mat = matte) {
  part(cylinderGeometry, mat, color, x, y, z, d, h, d);
}
function segment([ax, ay, az], [bx, by, bz], width, color, mat = matte) {
  const a = new T.Vector3(ax, ay, az);
  const b = new T.Vector3(bx, by, bz);
  const delta = b.clone().sub(a);
  object.position.copy(a.addScaledVector(delta, 0.5));
  object.quaternion.setFromUnitVectors(
    new T.Vector3(0, 1, 0),
    delta.clone().normalize(),
  );
  object.scale.set(width, delta.length(), width);
  object.updateMatrix();
  group(boxGeometry, mat).objects.push([
    object.matrix.clone(),
    new T.Color(color),
  ]);
}

function landBand(
  zStart,
  zEnd,
  left,
  right,
  height,
  steps,
  base,
  columns = 11,
) {
  const positions = [];
  const colors = [];
  const indices = [];
  for (let iz = 0; iz <= steps; iz++) {
    const z = T.MathUtils.lerp(zStart, zEnd, iz / steps);
    const l = left(z);
    const r = right(z);
    for (let ix = 0; ix <= columns; ix++) {
      const u = ix / columns;
      const x = T.MathUtils.lerp(l, r, u);
      const y = height(x, z, u);
      positions.push(x, y, z);
      const organic = terrainNoise(x * 0.115, z * 0.115);
      const shade = tint(base, 0.68 + organic * 0.48 + Math.min(y, 23) * 0.006);
      colors.push(shade.r, shade.g, shade.b);
      if (iz < steps && ix < columns) {
        const n = iz * (columns + 1) + ix;
        indices.push(
          n,
          n + 1,
          n + columns + 1,
          n + 1,
          n + columns + 2,
          n + columns + 1,
        );
      }
    }
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute("position", new T.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("color", new T.Float32BufferAttribute(colors, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  const ridge = new T.Mesh(geometry, rock);
  ridge.receiveShadow = true;
  scene.add(ridge);
}

function terrainNoise(x, z) {
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  const u = T.MathUtils.smoothstep(x - ix, 0, 1);
  const v = T.MathUtils.smoothstep(z - iz, 0, 1);
  const hash = (i, j) => {
    const n = Math.sin(i * 127.1 + j * 311.7) * 43758.5453;
    return n - Math.floor(n);
  };
  return T.MathUtils.lerp(
    T.MathUtils.lerp(hash(ix, iz), hash(ix + 1, iz), u),
    T.MathUtils.lerp(hash(ix, iz + 1), hash(ix + 1, iz + 1), u),
    v,
  );
}

function ridges() {
  for (const side of [-1, 1]) {
    const slope = (x, z, u) => {
      const a = Math.abs(x);
      const meander = terrainNoise(z * 0.009, side * 8.7);
      const ridge = Math.exp(-Math.pow((a - 57 - 42 * meander) / 26, 2));
      const background = Math.exp(-Math.pow((a - 128 + 11 * meander) / 32, 2));
      const relief = terrainNoise(x * 0.062, z * 0.037);
      const erosion = terrainNoise(x * 0.18 + relief, z * 0.12);
      const foot = T.MathUtils.smoothstep(u, 0, 0.245);
      return (
        -3.7 +
        foot *
          (ridge * (25 + 31 * meander + 20 * relief) +
            background * (42 + 24 * terrainNoise(z * 0.016, side * 9.2)) +
            10 * relief +
            3 * erosion)
      );
    };
    landBand(
      63,
      -485,
      (z) => side * (20.8 + 8 * terrainNoise(z * 0.034, side * 14)),
      (z) => side * (174 + 10 * terrainNoise(z * 0.013, side * 28)),
      slope,
      168,
      side < 0 ? "#465046" : "#52564a",
      45,
    );
  }
  landBand(
    -332,
    -485,
    () => -165,
    () => 158,
    (x, z) => {
      const distance = T.MathUtils.smoothstep(-z, 333, 423);
      const peaks = terrainNoise(x * 0.023, z * 0.016);
      const cuts = terrainNoise(x * 0.054, z * 0.031);
      return -2.5 + distance * (10 + peaks * 51 + cuts * 13);
    },
    74,
    "#435253",
    54,
  );
}

function neighborhood() {
  box(0, -0.42, -25, 62, 0.78, 118, palette.soil);
  box(0, 0.005, -24, 8, 0.08, 117, palette.asphalt, road);
  for (const side of [-1, 1]) {
    box(side * 4.76, 0.11, -24, 1.8, 0.25, 116, palette.stone);
    box(side * 3.96, 0.085, -24, 0.12, 0.24, 116, "#747971");
  }
  for (let z = 27; z > -80; z -= 5.5) {
    box(0.12, 0.053, z, 0.09, 0.009, 2.1, "#858d88");
    for (const side of [-1, 1]) {
      box(side * 4.72, 0.239, z, 1.76, 0.015, 0.035, "#343b38");
      box(side * 3.45, 0.055, z + 0.4, 0.17, 0.02, 2.7, "#575f59");
    }
  }
  for (let z = 26; z > -74; z -= 10.4) {
    for (const side of [-1, 1]) {
      for (let row = 0; row < 2; row++) {
        const w = range(5.1, 8.0);
        const d = range(5, 9.6);
        const stories = 2 + Math.floor(range(0, row === 0 ? 4.4 : 6));
        const h = stories * 2.62 + 0.4;
        const x = side * (5.8 + w / 2 + row * 10.0 + range(0, 1.8));
        const front = z + range(-2.7, 2.7);
        const body = pick([
          "#525b51",
          "#414940",
          "#566059",
          "#363e38",
          "#636965",
        ]);
        box(x, h / 2, front, w, h, d, body);
        box(x, h + 0.12, front, w + 0.45, 0.29, d + 0.43, palette.stone);
        box(x, 0.27, front, w + 0.08, 0.43, d + 0.1, palette.concreteDark);
        const towardRoad = x - side * (w / 2 + 0.025);
        for (let floor = 1; floor < stories; floor++) {
          if (floor % 2 === 0 || row === 0)
            box(
              towardRoad - side * 0.06,
              floor * 2.62,
              front,
              0.21,
              0.19,
              d - 0.17,
              "#717a70",
            );
        }
        box(
          towardRoad - side * 0.055,
          h - 0.24,
          front,
          0.33,
          0.32,
          d + 0.38,
          tint(body, 1.24),
        );
        for (const edge of [-1, 1]) {
          box(
            towardRoad - side * 0.07,
            h / 2,
            front + edge * (d / 2 - 0.32),
            0.21,
            h,
            0.27,
            tint(body, 0.84),
          );
        }
        if (row === 0) {
          const shutter = front + (side === 1 ? 0.65 : -0.5);
          box(
            towardRoad - side * 0.07,
            1.09,
            shutter,
            0.15,
            2.12,
            1.96,
            "#343c38",
            glass,
          );
          for (let l = 0; l < 8; l++)
            box(
              towardRoad - side * 0.16,
              0.31 + l * 0.24,
              shutter,
              0.042,
              0.028,
              1.97,
              "#69706a",
            );
          box(
            towardRoad - side * 0.35,
            2.38,
            shutter,
            0.76,
            0.13,
            2.77,
            "#535e53",
          );
          if (side === 1 && z > 15) {
            box(
              towardRoad - side * 0.13,
              2.72,
              shutter,
              0.1,
              0.2,
              2.11,
              "#c4cdb5",
              luminous,
            );
            lightPool(towardRoad - side * 0.78, 0.253, shutter, 4.6, 4.1);
          }
          const balconyZ = front - d * 0.27;
          box(
            towardRoad - side * 0.61,
            5.37,
            balconyZ,
            1.26,
            0.18,
            2.13,
            "#626e66",
          );
          box(
            towardRoad - side * 1.19,
            6.22,
            balconyZ,
            0.035,
            0.045,
            2.1,
            palette.rail,
          );
          for (let rail = 0; rail < 7; rail++)
            box(
              towardRoad - side * 1.19,
              5.84,
              balconyZ - 0.9 + rail * 0.3,
              0.035,
              0.77,
              0.037,
              palette.rail,
            );
        }
        const windowCount = Math.floor(d / 1.38);
        for (let floor = 0; floor < stories; floor++) {
          for (let win = 0; win < windowCount; win++) {
            const windowZ =
              front -
              d * 0.38 +
              (win * d * 0.76) / Math.max(1, windowCount - 1);
            const y = 1.38 + floor * 2.62;
            const on = random() < (z > -16 ? 0.15 : 0.27);
            box(towardRoad, y, windowZ, 0.06, 1.15, 0.89, "#1b211d");
            if (on) {
              box(
                towardRoad - 0.045 * side,
                y + 0.04,
                windowZ,
                0.08,
                0.92,
                0.64,
                pick(["#e5be8b", "#f4dfb5", "#f2d6a7", "#bac5c2"]),
                luminous,
              );
              box(towardRoad - 0.09 * side, y + 0.07, windowZ + 0.18,
                0.024, 0.86, 0.14, "#9c7050", glassCurtain);
            } else {
              box(
                towardRoad - 0.025 * side,
                y - 0.02,
                windowZ,
                0.045,
                0.94,
                0.68,
                pick(["#333e36", "#27322d", "#303a34"]),
              );
            }
            box(
              towardRoad - side * 0.064,
              y,
              windowZ,
              0.035,
              0.91,
              0.045,
              "#535d52",
            );
            box(
              towardRoad - side * 0.067,
              y - 0.12,
              windowZ,
              0.038,
              0.045,
              0.69,
              "#536054",
            );
            box(
              towardRoad - 0.03 * side,
              y - 0.62,
              windowZ,
              0.18,
              0.1,
              1.02,
              "#5d655b",
            );
          }
          for (const win of [-1, 0, 1]) {
            const y = 1.38 + floor * 2.62;
            const on = random() < 0.14;
            box(
              x + win * w * 0.3,
              y,
              front + d / 2 + 0.035,
              0.83,
              1.13,
              0.079,
              "#1b201d",
            );
            if (on)
              box(
                x + win * w * 0.3,
                y,
                front + d / 2 + 0.07,
                0.66,
                0.92,
                0.085,
                "#aab383",
                luminous,
              );
          }
        }
        if (random() > 0.42) {
          box(
            x + w * 0.19,
            h + 0.68,
            front - d * 0.19,
            w * 0.39,
            1.2,
            d * 0.36,
            palette.stone,
          );
          barrel(x - w * 0.23, h + 0.6, front + d * 0.23, 0.76, 1.0, "#333d35");
        }
      }
      const x = side * 4.23;
      if (z > -16 && z < 20) {
        cable([-4.3, 4.94, z + 1.47], [4.3, 5.33, z + 2.1], 0.03, "#343936");
      }
      const stake = z + 2.3;
      barrel(x, 2.81, stake, 0.17, 5.62, palette.steel);
      segment(
        [x, 5.49, stake],
        [x - side * 1.14, 5.62, stake],
        0.095,
        palette.steel,
      );
      box(x - side * 1.22, 5.56, stake, 0.47, 0.13, 0.25, palette.steel);
      if (z < -49 || (side === 1 && z > 15)) {
        lightPool(x - side * 1.46, 0.058, stake, 4.5, 6.4);
        box(
          x - side * 1.25,
          5.49,
          stake,
          0.36,
          0.055,
          0.2,
          "#d9dfa8",
          luminous,
        );
      }
    }
  }
  for (let k = 0; k < 10; k++) {
    const side = k % 2 === 0 ? -1 : 1;
    const x = side * 3.03;
    const z = 23 - k * 9.9 + range(-2, 1);
    const color = pick(["#626b61", "#898e84", "#353e37", "#474f48"]);
    part(carBody, carPaint, color, x, 0.66, z, 1, 1, 1);
    box(x, 1.19, z - 0.15, 1.25, 0.51, 1.43, "#3f4947", glass);
    box(x, 1.43, z - 0.22, 1.23, 0.07, 1.44, tint(color, 0.91));
    box(x, 1.17, z + 0.61, 1.18, 0.48, 0.043, "#464e4e", glass, -0.55);
    box(x, 1.18, z - 0.9, 1.15, 0.47, 0.043, "#373f40", glass, 0.46);
    for (const dx of [-0.58, 0.58]) {
      box(x + dx, 0.75, z + 1.77, 0.16, 0.11, 0.07, "#b0b5ac");
      box(x + dx, 0.72, z - 1.77, 0.17, 0.1, 0.07, "#788178");
    }
    box(x, 0.39, z + 1.81, 1.46, 0.12, 0.095, "#343b3a");
    box(x, 0.72, z + 1.8, 1.48, 0.22, 0.1, "#394038");
    for (const dx of [-0.72, 0.72]) {
      for (const dz of [-1, 1]) {
        part(
          cylinderGeometry,
          matte,
          "#202421",
          x + dx,
          0.45,
          z + dz * 1.02,
          0.57,
          0.19,
          0.57,
          0,
          0,
          Math.PI / 2,
        );
      }
    }
  }
}

function reservoir() {
  const water = new T.Mesh(
    new T.PlaneGeometry(107, 97, 1, 1),
    new T.ShaderMaterial({
      uniforms: {
        clock: { value: 0 },
        reflectionMap: { value: reflection.texture },
        reflectionMatrix: { value: reflectionMatrix },
        reflectionStrength: { value: 0 },
      },
      vertexShader:
        "varying vec3 v; void main(){ v=(modelMatrix*vec4(position,1.0)).xyz; gl_Position=projectionMatrix*viewMatrix*vec4(v,1.0); }",
      fragmentShader: `
        varying vec3 v;
        uniform float clock;
        uniform sampler2D reflectionMap;
        uniform mat4 reflectionMatrix;
        uniform float reflectionStrength;
        void main(){
          vec3 viewRay = normalize(cameraPosition - v);
          float d = length(cameraPosition - v);
          float wave1 = v.z*2.8 + sin(v.x*.41 + v.z*.23)*2.4 + sin(v.x*.79 - v.z*.32)*.87 + clock*.36;
          float wave2 = v.z*4.9 + v.x*2.27 + sin(v.x*1.62 + v.z*.25)*1.34 - clock*.48;
          float grain = sin(v.x*6.8 + v.z*7.6 + clock*1.5);
          vec3 normal = normalize(vec3(cos(wave2)*.030 + sin(wave1)*.021, 1., cos(wave1)*.035 + grain*.013));
          vec3 reflected = reflect(-viewRay, normal);
          float fresnel = pow(1.-clamp(dot(viewRay,normal),0.,1.),4.5);
          float shine = pow(max(dot(reflected,normalize(vec3(-.43,.27,-.87))),0.),42.);
          float skyValue = exp(-max(reflected.y,0.)*4.5);
          vec3 base = mix(vec3(.010,.033,.031), vec3(.041,.073,.082), .26+skyValue*.63);
          vec3 water = base + fresnel*vec3(.037,.055,.068) + shine*vec3(.105,.149,.174);
          vec4 projected = reflectionMatrix * vec4(v, 1.);
          vec2 uv = (projected.xy / projected.w) * .5 + .5;
          vec2 ripple = normal.xz * vec2(.21,.14);
          float edge = smoothstep(0., .075, min(uv.x, 1.-uv.x)) * smoothstep(0., .09, min(uv.y, 1.-uv.y));
          vec3 mirror = texture2D(reflectionMap, uv + ripple).rgb;
          water = mix(water, mirror * vec3(.72,.86,.9), edge * reflectionStrength * (.28+fresnel*.59));
          vec3 haze = vec3(.037,.064,.074);
          gl_FragColor = vec4(mix(water,haze,1.-exp(-d*d*.000079)),1.);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }
      `,
    }),
  );
  water.name = "water";
  water.rotation.x = -Math.PI / 2;
  water.position.set(0, -2.3, -118.5);
  scene.add(water);
  for (const side of [-1, 1]) {
    landBand(
      -67,
      -170,
      (z) => side * (15 + 1.4 * Math.sin(z * 0.16 + side)),
      (z) => side * (29 + 0.65 * Math.cos(z * 0.16 + side)),
      (_x, z, u) =>
        -3.1 + 6.9 * u ** 0.78 + Math.sin(z * 0.21 + side) * u * 1.81,
      72,
      "#4b5148",
    );
    for (let n = 0; n < 68; n++) {
      const absoluteX = range(21, 28.9);
      const x = side * absoluteX;
      const z = range(-161, -77);
      const u = (absoluteX - 15) / 14;
      const ground =
        -3.1 + 6.9 * u ** 0.78 + Math.sin(z * 0.21 + side) * u * 1.81;
      const h = range(0.7, 2.7);
      barrel(x, ground + h * 0.48, z, 0.12, h, "#383e35");
      for (let l = 0; l < 3; l++) {
        part(
          canopyGeometry,
          matte,
          pick(["#475746", "#3b4b3c", "#535f4e"]),
          x + (l - 1) * h * 0.18,
          ground + h * (0.79 + l * 0.18),
          z + (l - 1) * h * 0.24,
          h * 0.63,
          h * 0.85,
          h * 0.68,
          0,
          l * 0.76,
          0.12,
        );
      }
    }
    landBand(
      -72,
      -160,
      (z) => side * (15.5 + 1.4 * Math.sin(z * 0.16 + side)),
      (z) => side * (17.25 + 1.1 * Math.sin(z * 0.17 + side)),
      (_x, z, u) => -2.66 + 1.32 * u + Math.sin(z * 0.18) * 0.2,
      56,
      "#5d6054",
    );
  }

  // Cuerpo de hormigón. Los módulos centrales forman la coronación y el vertedero.
  for (let i = -7; i <= 7; i++) {
    const x = i * 4.55;
    const z = -161.4 + Math.abs(i) * 0.54;
    const tone = tint("#778179", range(0.78, 1.09));
    box(x, 3.2, z, 4.6, 15.8, 6.25, tone, matte, -0.105);
    box(x, 10.91, z, 4.6, 0.85, 8.6, "#818b82");
    box(x, 11.35, z, 4.6, 0.16, 7.9, "#4a534c");
    box(x + 1.8, 11.9, z + 4.13, 0.16, 1.12, 0.13, palette.rail);
    box(x, 11.73, z + 4.13, 4.55, 0.065, 0.065, palette.rail);
    box(x, 10.48, z + 4.34, 4.57, 0.16, 0.22, "#a1a99e");
    for (let ledge = 0; ledge < 3; ledge++)
      box(
        x,
        1.91 + ledge * 2.11,
        z + 3.27 + ledge * 0.2,
        4.51,
        0.1,
        0.15,
        "#58635a",
      );
    for (let joint = 0; joint < 3; joint++)
      box(x + (joint - 1) * 1.36, 2.89, z + 3.19, 0.035, 5.8, 0.04, "#4b564d");

    // Luminarias de mantenimiento junto a las compuertas y en la coronación.
    if (Math.abs(i) < 5) {
      box(x + 1.64, 9.75, z + 4.63, 0.34, 0.12, 0.13, "#e0dfb5", luminous);
      part(softGround, glow, "#d8dea0", x + 1.64, 9.05, z + 4.7, 1.7, 3.2, 1);
    }

    box(x, 12.42, z + 4.13, 4.55, 0.13, 0.13, palette.rail);
    if (Math.abs(i) <= 3) {
      box(x, 5.65, z + 2.95, 2.69, 6.24, 0.48, "#343e38");
      box(x, 7.69, z + 3.26, 2.75, 0.16, 0.4, "#566456");
      box(x + 1.91, 8.2, z + 3.85, 0.43, 7.27, 2.81, "#7d897e");
      box(x, 9.25, z + 3.61, 2.45, 0.44, 0.25, "#97a096");
      for (let panel = 0; panel < 7; panel++)
        box(x, 2.81 + panel * 0.57, z + 3.26, 2.71, 0.075, 0.22, "#6b786d");
      box(x, 8.75, z + 4.45, 3.38, 0.16, 0.55, "#7c8a7f");
      box(x, 9.5, z + 4.68, 3.4, 0.08, 0.08, "#aaa99a");
    }
    if (i % 2 === 1)
      box(x, 11.91, z + 4.16, 0.27, 0.13, 0.145, "#d7df94", luminous);
  }
  box(-23, 13.14, -156, 9.2, 4.22, 5.5, "#7d877e");
  box(-23, 15.35, -156, 9.5, 0.31, 5.9, "#555f57");
  for (let i = 0; i < 4; i++)
    box(-26 + i * 1.74, 13.62, -153.17, 1.15, 1, 0.15, "#96a59c", glass);
  for (let g = 0; g < 5; g++) {
    const x = -23.8 + g * 11.9;
    box(x, -0.05, -178, 3.48, 1.48, 22, "#5c6b61");
    box(x - 1.5, 1.14, -180, 0.29, 2.41, 22, "#3b4b42");
  }
  for (let i = 0; i < 11; i++) {
    const x = -31.5 + i * 6.3;
    barrel(x, 12.48, -156, 0.1, 2.25, "#647369");
    if (i % 2 === 0)
      box(x, 13.55, -155.92, 0.29, 0.1, 0.28, "#e9edbf", luminous);
  }
  box(0, -2.74, -167.2, 61, 1, 19, "#43504a");
  return water;
}

function pylon(x, z, height) {
  const colors = "#5c6b60";
  const half = height * 0.139;
  const links = [];
  for (const dx of [-1, 1]) {
    for (const dz of [-1, 1]) {
      segment(
        [x + dx * half, 0.1, z + dz * half],
        [x + dx * 0.37, height, z + dz * 0.37],
        0.115,
        colors,
      );
    }
  }
  for (let level = 0; level < 6; level++) {
    const y = level * height * 0.145 + 0.7;
    const next = y + height * 0.145;
    const width = T.MathUtils.lerp(half, 0.4, y / height);
    const top = T.MathUtils.lerp(half, 0.4, next / height);
    for (const side of [-1, 1]) {
      segment(
        [x - width, y, z + side * width],
        [x + width, y, z + side * width],
        0.078,
        colors,
      );
      segment(
        [x - width, y, z + side * width],
        [x + top, next, z + side * top],
        0.068,
        colors,
      );
      segment(
        [x + width, y, z + side * width],
        [x - top, next, z + side * top],
        0.068,
        colors,
      );
    }
  }
  for (const [heightRatio, reach] of [
    [0.96, 0.234],
    [0.78, 0.28],
    [0.60, 0.24],
  ]) {
    const y = height * heightRatio;
    for (const side of [-1, 1]) {
      const tip = x + side * height * reach;
      segment([x, y, z], [tip, y, z], 0.12, colors);
      segment([x, y - 2.1, z], [tip, y, z], 0.079, colors);
      barrel(tip, y - 0.52, z, 0.19, 1, "#a4b195");
      links.push([tip, y - 1.1, z]);
    }
  }
  return links;
}

function cable(a, b, weight, color, mat = matte) {
  const [ax, ay, az] = a;
  const [bx, by, bz] = b;
  let prev = a;
  for (let i = 1; i <= 10; i++) {
    const t = i / 10;
    const point = [
      T.MathUtils.lerp(ax, bx, t),
      T.MathUtils.lerp(ay, by, t) - Math.sin(t * Math.PI) * 1.57,
      T.MathUtils.lerp(az, bz, t),
    ];
    segment(prev, point, weight, color, mat);
    prev = point;
  }
}

function grid() {
  box(0, -0.53, -255, 86, 1, 162, palette.soil);
  box(0, -0.7, -384, 96, 1.05, 121, "#343e36");
  box(0, 0.012, -252, 7.2, 0.07, 155, palette.asphalt, road);
  for (const side of [-1, 1])
    box(side * 3.71, 0.067, -252, 0.11, 0.18, 154, palette.rail);
  let prev;
  for (let i = 0; i < 6; i++) {
    const z = -195 - i * 20;
    const links = pylon(13.2 + Math.sin(i * 0.76) * 2.4, z, 16 + (i % 3) * 1.9);
    if (prev)
      for (let j = 0; j < links.length; j++)
        cable(prev[j], links[j], 0.046, "#8d9c81");
    prev = links;
  }
  for (const side of [-1, 1]) {
    const fence = side * 6.65;
    for (let z = -245; z >= -302; z -= 3.15) {
      barrel(fence, 0.99, z, 0.09, 1.98, "#6f7b72");
      part(softGround, fenceMaterial, "#abb2aa", fence, 1.01, z - 1.575,
        3.15, 1.76, 1, 0, Math.PI / 2);
    }
    box(fence, 0.18, -275, 0.043, 0.04, 57, "#6f7b72");
    box(fence, 1.87, -275, 0.043, 0.038, 57, "#818b7c");
  }
  for (let i = 0; i < 6; i++) {
    const z = -244 - i * 10.45;
    for (const side of [-1, 1]) {
      const x = side * 9.35;
      const height = 2.62;
      box(x, 0.41, z, 5.5, 0.63, 4, "#4f5b51");
      box(x, 1.72, z, 3.9, 2.8, 2.63, "#657267");
      box(x, 3.19, z, 4, 0.24, 2.7, "#6e7e6f");
      box(x, 2.13, z + 1.42, 1.53, 0.8, 0.19, "#474f45");
      box(x, 2.18, z + 1.54, 0.88, 0.36, 0.045, "#a5ac8e");
      for (let g = -5; g <= 5; g++) {
        box(x + g * 0.265, 1.62, z + 1.48, 0.125, 2.22, 0.33, "#879187");
        box(x - side * 2.05, 1.63, z + g * 0.20, 0.32, 2.19, 0.105, "#778179");
      }
      part(cylinderGeometry, matte, "#8f9487", x, 3.56, z - 0.57,
        0.52, 3.76, 0.52, 0, 0, Math.PI / 2);
      for (const offset of [-1, 0, 1]) {
        const wx = x + offset * 0.86;
        barrel(wx, height + 1.0, z + 0.37, 0.28, 1.54, "#635f52");
        for (let k = 0; k < 4; k++)
          barrel(wx, 3.22 + k * 0.27, z + 0.37, 0.55, 0.10, "#726858");
        barrel(wx, 4.36, z + 0.37, 0.37, 0.14, "#969a92");
        if (i < 5)
          cable([wx, 4.4, z + 0.37], [wx, 4.4, z - 10.08], 0.026, "#9ba794");
      }
      const lightX = side * 5.05;
      barrel(lightX, 2.4, z + 3.6, 0.14, 4.8, palette.steel);
      box(lightX, 4.77, z + 3.6, 0.49, 0.19, 0.33, "#e3ed9a", bulb);
      lightPool(lightX, 0.076, z + 3.9, 8, 9.7, "#f2d7a2", gridGlow);
      const halo = new T.Sprite(lampHalo);
      halo.position.set(lightX, 4.78, z + 3.85);
      halo.scale.set(2.1, 2.1, 1);
      scene.add(halo);
    }
  }
  box(0, 4.97, -313, 13.5, 0.24, 0.4, "#647167");
  for (const side of [-1, 1]) {
    segment(
      [side * 6.55, 4.75, -313],
      [side * 3.64, 5.68, -313],
      0.08,
      "#7a887c",
    );
    barrel(side * 6.55, 2.38, -313, 0.15, 4.76, "#667367");
    box(side * 6.2, 4.61, -312.76, 0.63, 0.16, 0.33, "#e7eb9e", bulb);
    lightPool(side * 6.2, 0.07, -312.4, 8.1, 10.2, "#f2d7a2", gridGlow);
  }
  box(16, 2.6, -311, 11.4, 5.1, 9.5, "#6d7b70");
  box(16, 5.24, -311, 12, 0.35, 10, "#4e5b52");
  for (let i = 0; i < 5; i++) {
    const x = 12.2 + i * 1.72;
    box(x, 3.7, -306.21, 0.93, 1.13, 0.08, "#53645b", glass);
    if (i % 2 === 0)
      box(x, 3.7, -306.14, 0.78, 0.91, 0.06, "#cad491", luminous);
  }
  box(0, 4.5, -304, 10, 0.3, 0.45, "#383f37");
  for (const x of [-4.8, 4.8]) {
    box(x, 2.25, -304, 0.29, 4.53, 0.31, "#4d584d");
    box(x, 4.63, -304, 0.65, 0.2, 0.39, "#e5c985", bulb);
  }
  box(0, 0.07, -270.4, 2.6, 0.02, 3.52, "#626f5b");
  for (let i = 0; i < 7; i++) {
    const z = -246 - i * 10.5;
    for (const side of [-1, 1])
      box(side * 3.45, 0.12, z, 0.16, 0.082, 0.86, "#948972");
  }
}

ridges();
neighborhood();
const water = reservoir();
grid();
const practicalLights = [
  [2.8, 4.92, 17.5, 67, 12, 0.05, 0.15],
  [-11.2, 11.8, -155, 121, 24, 0.43, 0.16],
  [10.9, 10.1, -156, 132, 23, 0.44, 0.16],
  [4.9, 4.35, -255, 125, 18, 0.88, 0.26],
  [-5.05, 4.8, -278, 135, 23, 0.96, 0.24],
  [5.05, 4.77, -288, 166, 25, 0.97, 0.24],
].map(([x, y, z, power, reach, center, spread]) => {
  const lamp = new T.PointLight("#ffe3b6", power, reach);
  lamp.position.set(x, y, z);
  scene.add(lamp);
  return { lamp, power, center, spread };
});
for (const { geometry, mat, objects } of meshes.values()) {
  const batch = new T.InstancedMesh(geometry, mat, objects.length);
  objects.forEach(([matrix, color], i) => {
    batch.setMatrixAt(i, matrix);
    batch.setColorAt(i, color);
  });
  batch.castShadow = mat !== luminous && mat !== glow && mat !== gridGlow && mat !== fenceMaterial;
  batch.receiveShadow = batch.castShadow;
  scene.add(batch);
}

const flight = new T.CatmullRomCurve3([
  new T.Vector3(-0.8, 3.65, 25),
  new T.Vector3(-1.4, 4.14, -24),
  new T.Vector3(-1.98, 7.9, -71),
  new T.Vector3(-3.7, 9.45, -114),
  new T.Vector3(-2.6, 15.9, -161),
  new T.Vector3(-0.67, 12.6, -204),
  new T.Vector3(-1.65, 7.2, -249),
  new T.Vector3(-0.65, 5.4, -272),
  new T.Vector3(-0.35, 4.95, -278),
]);

function reflectWater() {
  const waterY = water.position.y;
  reflectionCamera.position.copy(camera.position);
  reflectionCamera.position.y = 2 * waterY - camera.position.y;
  camera.getWorldDirection(cameraDirection);
  cameraDirection.y *= -1;
  reflectionCamera.lookAt(
    mirrorFocus.copy(reflectionCamera.position).add(cameraDirection),
  );
  reflectionCamera.updateMatrixWorld();
  reflectionMatrix.multiplyMatrices(
    reflectionCamera.projectionMatrix,
    reflectionCamera.matrixWorldInverse,
  );

  water.visible = false;
  sky.position.copy(reflectionCamera.position);
  renderer.clippingPlanes = [clippingPlane];
  renderer.setRenderTarget(reflection);
  renderer.render(scene, reflectionCamera);
  renderer.setRenderTarget(null);
  renderer.clippingPlanes = [];
  sky.position.copy(camera.position);
  water.visible = true;
}

let lastShadowProgress = -1;
export function render(progress, pointer = null, restored = 0) {
  const p = T.MathUtils.clamp(progress, 0, 1);
  const lightReturns = T.MathUtils.smoothstep(p, 0.69, 1);
  renderer.toneMappingExposure = 1.05 + 0.13 * lightReturns + 0.16 * restored;
  gridGlow.opacity = 0.22 + 0.19 * lightReturns + 0.23 * restored;
  lampHalo.opacity = 0.57 * restored;
  bulb.emissiveIntensity = 0.32 + 0.64 * lightReturns + 0.95 * restored;
  camera.position.copy(flight.getPointAt(p));
  if (pointer) {
    camera.position.x += (pointer.x - 0.5) * 1.14;
    camera.position.y -= (pointer.y - 0.5) * 0.46;
  }
  const { x, y, z } = camera.position;
  for (const { lamp, power, center, spread } of practicalLights) {
    const presence = 1 - T.MathUtils.smoothstep(Math.abs(p - center), 0.06, spread);
    lamp.intensity = power * presence * (1 + restored * 0.45);
  }
  const towardDam = Math.exp(-Math.pow((z + 124) / 44, 2));
  const towardGrid = Math.exp(-Math.pow((z + 255) / 39, 2));
  const alongStreet = Math.exp(-Math.pow((z - 6) / 35, 2));
  look.set(
    x + 1.85 + towardDam * 1.8 + towardGrid * 1.9 - alongStreet * 2.22,
    y - 1.35 - towardDam * 1.74 - towardGrid * 0.45,
    z - (19 + towardDam * 11.0),
  );
  camera.lookAt(look);
  sky.position.copy(camera.position);
  moonlight.target.position.set(x * 0.24, 0, z - 20);
  moonlight.position.set(x - 38, 33, z - 9);
  water.material.uniforms.clock.value = p * 19 + (pointer?.x ?? 0.5) * 0.75;
  const visibility =
    T.MathUtils.smoothstep(p, 0.23, 0.32) *
    (1 - T.MathUtils.smoothstep(p, 0.54, 0.64));
  water.material.uniforms.reflectionStrength.value = visibility;
  const refreshShadows = Math.abs(lastShadowProgress - p) >= 0.012;
  renderer.shadowMap.autoUpdate = refreshShadows;
  if (visibility > 0) reflectWater();
  renderer.shadowMap.autoUpdate = refreshShadows && visibility === 0;
  if (pointer) renderer.setRenderTarget(refraction);
  renderer.render(scene, camera);
  if (pointer) {
    renderer.setRenderTarget(null);
    lens.uniforms.pointer.value.set(pointer.x, 1 - pointer.y);
    renderer.render(lensScene, lensCamera);
  }
  if (refreshShadows) lastShadowProgress = p;
}
