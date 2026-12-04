const { chromium } = require("playwright");
const { spawn } = require("node:child_process");
const { once } = require("node:events");
const path = require("node:path");
const { writeFile } = require("node:fs/promises");

async function render() {
  const w = Number(process.env.RECORRIDO_WIDTH || 1280);
  const h = Number(process.env.RECORRIDO_HEIGHT || 720);
  const frames = Number(process.env.RECORRIDO_FRAMES || 384);
  const fps = Number(process.env.RECORRIDO_FPS || 24);
  const quality = process.env.RECORRIDO_CRF || "21";
  const extension = process.env.RECORRIDO_OUTPUT || "recorrido-14h.mp4";
  const browser = await chromium.launch({
    executablePath: process.env.RECORRIDO_CHROMIUM || undefined,
    args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"],
  });
  try {
    const page = await browser.newPage({
      viewport: { width: w, height: h },
      deviceScaleFactor: 1,
    });
    page.on("pageerror", (error) => console.error(error));
    page.on("console", (message) => {
      if (message.type() === "error") console.error(message.text());
    });
    const root = path.resolve(__dirname, "../..");
    const origin = "http://maqueta-14h.local";
    await page.route(origin + "/**", async (route) => {
      const resource = new URL(route.request().url()).pathname;
      const file = path.resolve(root, "." + resource);
      if (!file.startsWith(root + path.sep)) return route.abort();
      await route.fulfill({ path: file });
    });
    await page.goto(origin + "/docs/maqueta/index.html", {
      waitUntil: "load",
    });
    await page.waitForFunction(
      () => typeof window.renderFrame === "function",
      null,
      { timeout: 10000 },
    );
    const capture = async (progress) => Buffer.from(
      await page.evaluate((p) => window.renderFrame(p, true), progress), "base64",
    );
    if (process.env.RECORRIDO_POSTERS === "true") {
      for (const [name, progress] of [
        ["barrio", 0],
        ["embalse", 0.34],
        ["red", 0.73],
        ["fin", 1],
      ]) {
        await writeFile(name + ".jpg", await capture(progress));
      }
      return;
    }
    const ffmpeg = spawn(
      "ffmpeg",
      [
        "-hide_banner",
        "-loglevel",
        "error",
        "-y",
        "-f",
        "image2pipe",
        "-framerate",
        String(fps),
        "-vcodec",
        "mjpeg",
        "-i",
        "-",
        "-an",
        "-c:v",
        "libx264",
        "-threads",
        "2",
        "-preset",
        "fast",
        "-crf",
        quality,
        "-r",
        "24",
        "-pix_fmt",
        "yuv420p",
        "-g",
        "8",
        "-keyint_min",
        "8",
        "-sc_threshold",
        "0",
        "-movflags",
        "+faststart",
        extension,
      ],
      { stdio: ["pipe", "inherit", "inherit"] },
    );
    const done = once(ffmpeg, "exit");
    for (let frame = 0; frame < frames; frame++) {
      const image = await capture(frame / (frames - 1));
      if (!ffmpeg.stdin.write(image)) await once(ffmpeg.stdin, "drain");
      if (frame % 48 === 0) console.log("Render", frame, "de", frames);
    }
    ffmpeg.stdin.end();
    const [code] = await done;
    if (code !== 0) throw new Error("Falló FFmpeg: " + code);
  } finally {
    await browser.close();
  }
}
render().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
