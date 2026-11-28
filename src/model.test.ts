import { describe, expect, it } from "vitest";
import { calculate, consoles, GiB, MiB } from "./model";

const ps5 = consoles[0].config;
const seriesS = consoles[3].config;

describe("frame budget", () => {
  it("accounts for persistent resources in early stages and releases temporary scratch", () => {
    const result = calculate(ps5);
    const early = result.rows[0];
    expect(early.liveBytes).toBeGreaterThan(early.frameBytes);
    expect(result.peak.liveBytes).toBeLessThan(result.frameTotal);
    expect(result.total).toBeCloseTo(result.residentTotal + result.otherBytes + result.peak.liveBytes);
    expect(result.noReuseTotal).toBeCloseTo(result.total + result.frameTotal - result.peak.liveBytes);
  });

  it("scales reflection memory and traffic with the number of traced samples", () => {
    const half = calculate(ps5).rows[3];
    const full = calculate({ ...ps5, reflectionScale: 100 }).rows[3];
    expect(full.frameBytes).toBe(half.frameBytes * 4);
    expect(full.trafficBytes).toBe(half.trafficBytes * 4);
    expect(full.residentBytes).toBe(half.residentBytes);
  });

  it("changes reflection traffic for a screen-only scenario without changing allocations", () => {
    const base = calculate(ps5).rows[3];
    const screen = calculate({ ...ps5, reflectionRays: 0 }).rows[3];
    expect(screen.frameBytes).toBe(base.frameBytes);
    expect(base.trafficBytes - screen.trafficBytes).toBe(1280 * 720 * ps5.rayBytes);
  });

  it("accounts for 30 fps and both Xbox bandwidth pools without adding their peak rates", () => {
    const result = calculate(seriesS);
    const budget = seriesS.sustainablePercent / 100;
    expect(result.gbps).toBeCloseTo(result.trafficBytes * 30 / 1e9);
    expect(result.fastGBps + result.slowGBps).toBeCloseTo(result.gbps);
    expect(result.bandwidthLoad).toBeCloseTo(result.gbps * (0.95 / (224 * budget) + 0.05 / (56 * budget)));
    expect(result.bandwidthMs).toBeCloseTo(result.bandwidthLoad * (1000 / 30));
  });

  it("keeps the 512×256 water target separate from the main resolution and can remove it", () => {
    const base = calculate(seriesS).rows[6];
    const noTarget = calculate({ ...seriesS, waterWidth: 0 }).rows[6];
    expect(base.frameBytes - noTarget.frameBytes).toBe(MiB);
    expect(base.trafficBytes - noTarget.trafficBytes).toBe(2 * MiB);
  });

  it("sizes the skin and hair targets by scene resolution and keeps strand geometry resident", () => {
    const base = calculate(ps5).rows[5];
    const small = calculate(seriesS).rows[5];
    expect(base.name).toBe("Skin & hair");
    expect(base.frameBytes).toBe(2560 * 1440 * (ps5.skinBpp + ps5.hairBpp));
    expect(small.frameBytes * 4).toBe(base.frameBytes);
    expect(base.residentBytes).toBe(ps5.hairStrandsMiB * MiB);
  });

  it("reports a signed deficit when the title budget is exceeded", () => {
    const result = calculate({ ...ps5, titleGiB: 1 });
    expect(result.titleBytes).toBe(GiB);
    expect(result.headroom).toBeLessThan(0);
  });
});
