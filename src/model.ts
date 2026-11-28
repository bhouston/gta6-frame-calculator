export const MiB = 2 ** 20;
export const GiB = 2 ** 30;

export const stages = [
  "Camera & ray-tracing scene",
  "Direct lighting & shadows",
  "Diffuse bounce light",
  "Glossy reflections",
  "Sky, clouds & fog",
  "Skin & hair",
  "Water & scene compositing",
  "Reconstruction & presentation",
] as const;

const common = {
  titleGiB: 12.5,
  fastGBps: 448, slowGBps: 0, slowPercent: 0, sustainablePercent: 60,
  cameraTrafficBpp: 100, bvhTrafficMiB: 48, directTrafficBpp: 140,
  rtShadowRays: 1, giRays: 2, reflectionRays: 1, rayBytes: 320,
  giTrafficBpp: 96, reflectionTrafficBpp: 112, fogTrafficPerCell: 32,
  cloudTrafficBpp: 96, waterTrafficBpp: 56, reconstructionTrafficBpp: 40,
  streamingTrafficMiB: 8, cubeRefreshMiB: 0, waterMirrorTrafficMiB: 0,
  sceneWidth: 2560, sceneHeight: 1440,
  outputWidth: 3840, outputHeight: 2160,
  texturesGiB: 3.5, meshesGiB: 1.2, streamingMiB: 256, otherGiB: 1.5,
  gbufferBpp: 16, bvhMiB: 512, bvhScratchMiB: 128,
  shadowSize: 2048, shadowCascades: 4, localAtlasSize: 4096, rtShadowScale: 0,
  giScale: 50, giBpp: 24, giCacheMiB: 64,
  reflectionScale: 50, reflectionBpp: 24, cubeSize: 256, cubeCount: 8,
  froxelTile: 12, froxelSlices: 64, volumeBpp: 20, cloudScale: 50,
  skinBpp: 8, hairBpp: 16, hairStrandsMiB: 192, characterTrafficBpp: 24, hairTrafficMiB: 24,
  waterWidth: 512, waterHeight: 256, waterSimMiB: 24,
  upscaleHistoryBpp: 16, upscaleScratchMiB: 32,
};

export type Config = typeof common;
export type FieldKey = keyof Config;
export const consoles = [
  { id: "ps5", name: "PS5", installed: "16 GB GDDR6", upscaler: "Rockstar TAA", config: common },
  { id: "pro", name: "PS5 Pro", installed: "16 GB GDDR6 + 2 GB DDR5", upscaler: "PSSR 2",
    config: { ...common, titleGiB: 13.7, fastGBps: 576, bvhMiB: 768, bvhScratchMiB: 192,
      rtShadowScale: 50, upscaleScratchMiB: 96 } },
  { id: "x", name: "Xbox Series X", installed: "16 GB GDDR6", upscaler: "Rockstar TAA",
    config: { ...common, titleGiB: 13, fastGBps: 560, slowGBps: 336, slowPercent: 10 } },
  { id: "s", name: "Xbox Series S", installed: "10 GB GDDR6", upscaler: "FSR Upscaling 4",
    config: { ...common, titleGiB: 7.8, fastGBps: 224, slowGBps: 56, slowPercent: 5, sceneWidth: 1280, sceneHeight: 720, outputWidth: 1920,
      outputHeight: 1080, texturesGiB: 2.25, meshesGiB: 0.75, streamingMiB: 128, otherGiB: 1.2,
      bvhMiB: 256, bvhScratchMiB: 64, shadowSize: 1024, localAtlasSize: 2048, giCacheMiB: 32,
      froxelTile: 16, hairStrandsMiB: 96, hairTrafficMiB: 12, waterSimMiB: 16, upscaleScratchMiB: 64 } },
] as const;
export type ConsoleId = (typeof consoles)[number]["id"];
export type Stage = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7;

export interface Resource {
  name: string;
  bytes: number;
  stage: Stage;
  last: Stage;
  detail: string;
  persistent: boolean;
}

export function scaledSize(width: number, height: number, scale: number) {
  const w = Math.max(1, Math.ceil(width * scale));
  const h = Math.max(1, Math.ceil(height * scale));
  return { width: w, height: h, pixels: w * h };
}

export function calculate(c: Config) {
  const frame: Resource[] = [];
  function resource(name: string, bytes: number, stage: Stage, last: Stage, detail: string, persistent = false) {
    frame.push({ name, bytes, stage, last, detail, persistent });
  }
  const scene = scaledSize(c.sceneWidth, c.sceneHeight, 1);
  const output = scaledSize(c.outputWidth, c.outputHeight, 1);
  const effectPixels = (percent: number) => percent > 0
    ? scaledSize(c.sceneWidth, c.sceneHeight, percent / 100).pixels : 0;

  resource("G-buffer", scene.pixels * c.gbufferBpp, 0, 3, "Packed material targets");
  resource("Depth, motion & prior depth", scene.pixels * 12, 0, 7, "Three 4-byte surfaces");
  resource("Hierarchical depth", scene.pixels * 4 * (4 / 3), 0, 6, "4 B/px with an approximate mip chain");
  resource("BVH build scratch", c.bvhScratchMiB * MiB, 0, 0, "Temporary build and update buffers");

  resource("Directional depth maps", c.shadowSize ** 2 * c.shadowCascades * 2, 1, 5, "16-bit depth per cascade");
  resource("Local shadow atlas", c.localAtlasSize ** 2 * 2, 1, 5, "16-bit depth atlas");
  resource("Ray-traced shadow history", effectPixels(c.rtShadowScale) * 4, 1, 7, "4 B/px effect history across frames", true);
  resource("Ray-traced shadow scratch", effectPixels(c.rtShadowScale) * 8, 1, 1, "8 B/px samples and filtering");
  resource("HDR scene color", scene.pixels * 8, 1, 7, "Shared RGBA16F target");

  resource("Diffuse history", effectPixels(c.giScale) * c.giBpp / 2, 2, 7, "Half the modeled bytes per sample remain in history", true);
  resource("Diffuse trace & filter scratch", effectPixels(c.giScale) * c.giBpp / 2, 2, 2, "Other half of the diffuse allocation");

  resource("Glossy history", effectPixels(c.reflectionScale) * c.reflectionBpp / 2, 3, 7, "Half the modeled bytes per sample remain in history", true);
  resource("Glossy trace & filter scratch", effectPixels(c.reflectionScale) * c.reflectionBpp / 2, 3, 3, "Shared estimate for screen and scene traces");

  const cells = Math.ceil(c.sceneWidth / c.froxelTile) * Math.ceil(c.sceneHeight / c.froxelTile) * c.froxelSlices;
  resource("Fog lighting & integration volumes", cells * c.volumeBpp, 4, 6, "Froxel grid · density, lighting and integration");
  resource("Cloud buffers", effectPixels(c.cloudScale) * 16, 4, 6, "16 B/px across color, transmittance and scratch");

  resource("Skin diffuse & blur targets", scene.pixels * c.skinBpp, 5, 5, "Separated diffuse light and a blur ping-pong target");
  resource("Hair visibility & color", scene.pixels * c.hairBpp, 5, 5, "Strand IDs, hair depth, and lit hair color with coverage");

  resource("Water reflection target", c.waterWidth * c.waterHeight * 8, 6, 6, "RGBA16F · plausible planar or SSR target");
  resource("Scene color copy", scene.pixels * 8, 6, 6, "RGBA16F input for refraction or transparencies");

  resource("Reconstruction histories", output.pixels * c.upscaleHistoryBpp, 7, 7, "Output-sized history, guide or lock buffers", true);
  resource("Upscaler scratch", c.upscaleScratchMiB * MiB, 7, 7, "Editable platform-specific allowance");
  resource("Presentation images", output.pixels * 4 * 3, 7, 7, "Three 32-bit output images", true);

  const shadowPixels = c.shadowSize ** 2 * c.shadowCascades + c.localAtlasSize ** 2;
  const trafficByStage = [
    scene.pixels * c.cameraTrafficBpp + (c.bvhTrafficMiB + c.streamingTrafficMiB) * MiB,
    scene.pixels * c.directTrafficBpp + shadowPixels * 2
      + effectPixels(c.rtShadowScale) * (16 + c.rtShadowRays * c.rayBytes),
    effectPixels(c.giScale) * (c.giTrafficBpp + c.giRays * c.rayBytes),
    effectPixels(c.reflectionScale) * (c.reflectionTrafficBpp + c.reflectionRays * c.rayBytes) + c.cubeRefreshMiB * MiB,
    cells * c.fogTrafficPerCell + effectPixels(c.cloudScale) * c.cloudTrafficBpp,
    scene.pixels * c.characterTrafficBpp + c.hairTrafficMiB * MiB,
    scene.pixels * c.waterTrafficBpp + c.waterWidth * c.waterHeight * 16 + c.waterMirrorTrafficMiB * MiB,
    output.pixels * c.reconstructionTrafficBpp,
  ];
  const resident = [
    { name: "Textures & materials", stage: 0, bytes: c.texturesGiB * GiB },
    { name: "Meshes & animation data", stage: 0, bytes: c.meshesGiB * GiB },
    { name: "Streaming / upload pool", stage: 0, bytes: c.streamingMiB * MiB },
    { name: "Ray-tracing BVH", stage: 0, bytes: c.bvhMiB * MiB },
    { name: "Diffuse irradiance cache", stage: 2, bytes: c.giCacheMiB * MiB },
    { name: "Prefiltered environment cubemaps", stage: 3,
      bytes: c.cubeCount * c.cubeSize ** 2 * 6 * 8 * (4 / 3) },
    { name: "Hair strand geometry", stage: 5, bytes: c.hairStrandsMiB * MiB },
    { name: "Water simulation state", stage: 6, bytes: c.waterSimMiB * MiB },
  ];
  const sum = (resources: { bytes: number }[]) => resources.reduce((total, item) => total + item.bytes, 0);
  const rows = stages.map((name, index) => {
    const allocations = frame.filter((item) => item.stage === index);
    const sceneAllocations = resident.filter((item) => item.stage === index);
    const live = frame.filter((item) => item.persistent || (item.stage <= index && index <= item.last));
    return { name, allocations, sceneAllocations, frameBytes: sum(allocations),
      residentBytes: sum(sceneAllocations), liveBytes: sum(live), trafficBytes: trafficByStage[index] };
  });

  const peak = rows.reduce((largest, row) => row.liveBytes > largest.liveBytes ? row : largest);
  const frameTotal = sum(frame);
  const residentTotal = sum(resident);
  const titleBytes = c.titleGiB * GiB;
  const otherBytes = c.otherGiB * GiB;
  const total = residentTotal + otherBytes + peak.liveBytes;
  const trafficBytes = trafficByStage.reduce((sum, bytes) => sum + bytes, 0);
  const fps = 30;
  const gbps = trafficBytes * fps / 1e9;
  const slowShare = c.slowGBps > 0 ? c.slowPercent / 100 : 0;
  const fastGBps = gbps * (1 - slowShare);
  const slowGBps = gbps * slowShare;
  const fastBudget = c.fastGBps * c.sustainablePercent / 100;
  const slowBudget = c.slowGBps * c.sustainablePercent / 100;
  // Sum service-time fractions as an illustrative shared-interface model.
  const bandwidthLoad = fastGBps / fastBudget + (slowBudget > 0 ? slowGBps / slowBudget : 0);
  return { rows, peak, scene, output, frameTotal, residentTotal, titleBytes, otherBytes, total,
    headroom: titleBytes - total, noReuseTotal: residentTotal + otherBytes + frameTotal,
    trafficBytes, gbps, fastGBps, slowGBps, fastBudget, slowBudget, bandwidthLoad,
    bandwidthMs: bandwidthLoad * (1000 / fps) };
}
