import { useState } from "react";
import { calculate, consoles, GiB, MiB } from "./model";
import type { Config, ConsoleId, FieldKey } from "./model";

const fmt = (n: number, digits = 1) => n.toLocaleString("en-US", { maximumFractionDigits: digits });
const mib = (bytes: number) => fmt(bytes / MiB);
const gib = (bytes: number) => fmt(bytes / GiB, 2);
const size = (dims: { width: number; height: number }) => `${fmt(dims.width, 0)} × ${fmt(dims.height, 0)}`;
const rate = (bytes: number) => fmt(bytes * 30 / 1e9);

type Field = [key: FieldKey, label: string, unit: string, min?: number, max?: number, step?: number];
const groups: { name: string; fields: Field[]; xboxOnly?: boolean }[] = [
  { name: "Console budgets & resolution", fields: [
    ["titleGiB", "Memory available to title", "GiB", 0.1, 32, 0.1],
    ["fastGBps", "Fast / unified memory peak", "GB/s", 1, 2000],
    ["sustainablePercent", "Sustainable share of peak", "%", 1, 100],
    ["sceneWidth", "Scene width", "px", 1, 8192], ["sceneHeight", "Scene height", "px", 1, 8192],
    ["outputWidth", "Output width", "px", 1, 8192], ["outputHeight", "Output height", "px", 1, 8192],
  ] },
  { name: "Xbox memory pools", xboxOnly: true, fields: [
    ["slowGBps", "Slow pool peak", "GB/s", 0, 1000], ["slowPercent", "Traffic assigned to slow pool", "%", 0, 100],
  ] },
  { name: "Resident scene & game memory", fields: [
    ["texturesGiB", "Textures & materials", "GiB", 0, 32, 0.01], ["meshesGiB", "Meshes & animation", "GiB", 0, 32, 0.01],
    ["streamingMiB", "Streaming / upload pool", "MiB", 0, 4096], ["otherGiB", "Other game memory", "GiB", 0, 32, 0.01],
    ["streamingTrafficMiB", "Streaming traffic per frame", "MiB", 0, 4096],
  ] },
  { name: "Camera & ray-tracing scene", fields: [
    ["gbufferBpp", "G-buffer allocation", "B/px", 0, 256], ["cameraTrafficBpp", "Camera pass traffic", "B/px", 0, 2048],
    ["bvhMiB", "Resident BVH", "MiB", 0, 4096], ["bvhScratchMiB", "BVH build scratch", "MiB", 0, 4096],
    ["bvhTrafficMiB", "BVH build traffic per frame", "MiB", 0, 4096], ["rayBytes", "Off-chip traffic per ray", "B/ray", 0, 8192],
  ] },
  { name: "Direct lighting & shadows", fields: [
    ["shadowSize", "Cascade edge", "px", 0, 8192], ["shadowCascades", "Cascade count", "", 0, 8],
    ["localAtlasSize", "Local atlas edge", "px", 0, 8192], ["directTrafficBpp", "Lighting and shadow reads", "B/scene px", 0, 2048],
    ["rtShadowScale", "RT shadow scale per axis", "%", 0, 100], ["rtShadowRays", "Shadow rays per sample", "", 0, 16, 0.25],
  ] },
  { name: "Diffuse bounce light", fields: [
    ["giScale", "Diffuse trace scale per axis", "%", 0, 100], ["giBpp", "Diffuse buffers", "B/sample", 0, 512],
    ["giCacheMiB", "Irradiance cache", "MiB", 0, 4096], ["giRays", "Mean rays per sample", "", 0, 16, 0.25],
    ["giTrafficBpp", "Trace and filter texture traffic", "B/sample", 0, 2048],
  ] },
  { name: "Glossy reflections", fields: [
    ["reflectionScale", "Glossy trace scale per axis", "%", 0, 100], ["reflectionBpp", "Glossy buffers", "B/sample", 0, 512],
    ["reflectionRays", "Mean scene rays per sample", "", 0, 16, 0.25],
    ["reflectionTrafficBpp", "Trace and filter texture traffic", "B/sample", 0, 2048],
    ["cubeRefreshMiB", "Cubemap refresh traffic per frame", "MiB", 0, 4096],
    ["cubeSize", "Environment cubemap face edge", "px", 0, 2048], ["cubeCount", "Resident cubemaps", "", 0, 128],
  ] },
  { name: "Sky, clouds & fog", fields: [
    ["froxelTile", "Fog tile edge", "scene px", 1, 128], ["froxelSlices", "Fog depth slices", "", 0, 256],
    ["volumeBpp", "Volume buffers", "B/cell", 0, 512], ["fogTrafficPerCell", "Fog traffic", "B/cell", 0, 2048],
    ["cloudScale", "Cloud buffer scale per axis", "%", 0, 100], ["cloudTrafficBpp", "Cloud traffic", "B/sample", 0, 2048],
  ] },
  { name: "Skin & hair", fields: [
    ["skinBpp", "Skin diffuse and blur targets", "B/scene px", 0, 256], ["hairBpp", "Hair visibility and color", "B/scene px", 0, 256],
    ["hairStrandsMiB", "Resident strand geometry", "MiB", 0, 4096], ["hairTrafficMiB", "Strand simulation and draw traffic", "MiB/frame", 0, 4096],
    ["characterTrafficBpp", "Skin blur and hair shading traffic", "B/scene px", 0, 2048],
  ] },
  { name: "Water & scene compositing", fields: [
    ["waterWidth", "Reflection target width", "px", 0, 4096], ["waterHeight", "Reflection target height", "px", 0, 4096],
    ["waterMirrorTrafficMiB", "Planar reflection redraw traffic", "MiB/frame", 0, 4096],
    ["waterSimMiB", "Water simulation state", "MiB", 0, 4096], ["waterTrafficBpp", "Water and compositing traffic", "B/scene px", 0, 2048],
  ] },
  { name: "Reconstruction & presentation", fields: [
    ["upscaleHistoryBpp", "Upscaler history buffers", "B/output px", 0, 512],
    ["upscaleScratchMiB", "Upscaler scratch", "MiB", 0, 4096],
    ["reconstructionTrafficBpp", "Reconstruction and output traffic", "B/output px", 0, 2048],
  ] },
];

function NumberField({ field, value, onChange }: { field: Field; value: number; onChange: (n: number) => void }) {
  const [, label, unit, min = 0, max = 8192, step = 1] = field;
  const [draft, setDraft] = useState<string | null>(null);
  function valid(raw: string) {
    const parsed = Number(raw);
    return raw !== "" && Number.isFinite(parsed) && parsed >= min && parsed <= max && (step !== 1 || Number.isInteger(parsed));
  }
  return (
    <label className="field">
      <span>{label}{unit && <small>{unit}</small>}</span>
      <input type="number" min={min} max={max} step={step} value={draft ?? value}
        onChange={(event) => {
          const raw = event.target.value;
          setDraft(raw);
          if (valid(raw)) onChange(Number(raw));
        }}
        onBlur={() => setDraft(null)} />
    </label>
  );
}

function Meter({ value, label }: { value: number; label: string }) {
  return <span className={`meter ${value > 1 ? "over" : ""}`} role="meter" aria-label={label}
    aria-valuemin={0} aria-valuemax={Math.max(100, Math.round(value * 100))}
    aria-valuenow={Math.round(value * 100)} aria-valuetext={`${fmt(value * 100)}% of budget`}>
    <span style={{ width: `${Math.min(100, value * 100)}%` }} />
  </span>;
}

export default function App() {
  const [active, setActive] = useState<ConsoleId>("ps5");
  const [edits, setEdits] = useState<Partial<Record<ConsoleId, Config>>>({});
  const [resetVersion, setResetVersion] = useState(0);
  const comparison = consoles.map((device) => {
    const config = edits[device.id] ?? device.config;
    return { ...device, config, result: calculate(config) };
  });
  const current = comparison.find((device) => device.id === active)!;
  const { config, result } = current;
  const update = (key: FieldKey, value: number) => setEdits((previous) => ({
    ...previous, [active]: { ...(previous[active] ?? config), [key]: value },
  }));
  const reset = () => {
    setEdits((previous) => ({ ...previous, [active]: undefined }));
    setResetVersion((previous) => previous + 1);
  };

  return (
    <>
      <header className="topbar">
        <a className="brand" href="./">GTA VI <b>Frame Calculator</b></a>
        <a href="#method">Model & sources</a>
      </header>
      <main>
        <section className="intro">
          <h1>Console rendering budget</h1>
          <p>Estimate how much memory a GTA VI frame might occupy and how much data it could move at <strong>30 fps</strong>. The resolutions come from Rockstar. The allocation sizes, traffic coefficients, and memory budgets are editable modeling assumptions.</p>
        </section>
        <section className="console-grid" aria-label="Compare consoles">
          {comparison.map((device) => {
            const r = device.result;
            return <button type="button" key={device.id} className="console" aria-label={device.name} aria-describedby={`${device.id}-budget`} aria-pressed={active === device.id}
              onClick={() => setActive(device.id)}>
              <strong>{device.name}</strong>
              <span className="spec">{size(r.scene)} · {device.upscaler}</span>
              <span className="console-stat"><span>Title memory</span><b>{gib(r.total)} / {gib(r.titleBytes)} GiB</b></span>
              <Meter value={r.total / r.titleBytes} label="Title memory utilization" />
              <span className="console-stat" id={`${device.id}-budget`}><span>Bandwidth at 30 fps</span><b>{fmt(r.gbps)} GB/s · {fmt(r.bandwidthLoad * 100)}%</b></span>
              <Meter value={r.bandwidthLoad} label="Bandwidth utilization" />
            </button>;
          })}
        </section>

        <div className="workspace">
          <aside className="panel assumptions" aria-label={`${current.name} assumptions`}>
            <div className="panel-head"><h2>{current.name} assumptions</h2><button className="reset" onClick={reset}>Reset</button></div>
            {groups.filter((group) => !group.xboxOnly || active === "x" || active === "s").map((group, index) => (
              <details key={`${active}-${resetVersion}-${group.name}`} open={index === 0 ? true : undefined}>
                <summary>{group.name}</summary>
                <div className="fields">
                  {group.fields.map((field) => <NumberField key={field[0]} field={field} value={config[field[0]]}
                    onChange={(value) => update(field[0], value)} />)}
                </div>
              </details>
            ))}
          </aside>

          <section className="panel results" aria-label={`${current.name} stage breakdown`}>
            <div className="panel-head"><div><h2>{current.name} breakdown</h2>
              <p>{size(result.scene)} scene, {size(result.output)} output · {current.installed} installed</p></div></div>
            <div className="summary">
              <div><span>Frame buffers at peak</span><strong>{mib(result.peak.liveBytes)} MiB</strong></div>
              <div><span>Resident scene</span><strong>{gib(result.residentTotal)} GiB</strong></div>
              <div><span>Title headroom</span><strong className={result.headroom < 0 ? "negative" : undefined}>{gib(result.headroom)} GiB</strong></div>
              <div><span>Bandwidth at 30 fps</span><strong>{fmt(result.gbps)} GB/s</strong></div>
            </div>
            <div className="table-scroll">
              <table>
                <thead><tr><th scope="col">Frame stage</th><th scope="col">Frame buffers<br />MiB</th>
                  <th scope="col">Resident<br />MiB</th><th scope="col">Live buffers<br />MiB</th>
                  <th scope="col">Traffic<br />MiB/frame</th><th scope="col">At 30 fps<br />GB/s</th></tr></thead>
                <tbody>{result.rows.map((row) => (
                  <tr key={row.name} className={row === result.peak ? "peak" : undefined}>
                    <th scope="row"><a href={`#resources-${row.name.split(" ")[0].toLowerCase()}`}>{row.name}</a></th>
                    <td>{mib(row.frameBytes)}</td><td>{mib(row.residentBytes)}</td><td>{mib(row.liveBytes)}</td>
                    <td>{mib(row.trafficBytes)}</td><td>{rate(row.trafficBytes)}</td>
                  </tr>
                ))}</tbody>
                <tfoot><tr><th scope="row">Total / peak live</th><td>{mib(result.frameTotal)}</td>
                  <td>{mib(result.residentTotal)}</td><td>{mib(result.peak.liveBytes)}</td>
                  <td>{mib(result.trafficBytes)}</td><td>{fmt(result.gbps)}</td></tr></tfoot>
              </table>
            </div>
            <div className="notes">
              <p>Peak live buffers occur at <strong>{result.peak.name.toLowerCase()}</strong>. Including {gib(result.otherBytes)} GiB of other game memory, the modeled total is {gib(result.total)} GiB with ideal buffer reuse and {gib(result.noReuseTotal)} GiB if buffers have separate backing.</p>
              <p>The traffic model uses <strong>{fmt(result.bandwidthLoad * 100)}%</strong> of the assumed bandwidth budget, equivalent to {fmt(result.bandwidthMs)} ms of memory service per 33.3 ms frame. {fmt(result.fastGBps)} / {fmt(result.fastBudget)} GB/s {result.slowBudget ? `fast pool and ${fmt(result.slowGBps)} / ${fmt(result.slowBudget)} GB/s slow pool` : "unified pool"}.</p>
            </div>
            <div className="resources">
              <h3>What each stage allocates</h3>
              {result.rows.map((row) => <details key={row.name} id={`resources-${row.name.split(" ")[0].toLowerCase()}`}>
                <summary>{row.name}</summary>
                <ul>{row.allocations.map((item) => <li key={item.name}><b>{item.name}</b> · {mib(item.bytes)} MiB
                  <small>{item.detail}</small></li>)}
                  {row.sceneAllocations.map((item) => <li key={item.name}><b>{item.name}</b> · {mib(item.bytes)} MiB
                    <small>Resident scene data</small></li>)}</ul>
              </details>)}
            </div>
          </section>
        </div>

        <section className="panel method" id="method">
          <h2>Model & sources</h2>
          <p>Frame allocations multiply dimensions by bytes per sample. Persistent resources count throughout the frame. Live totals assume a serial schedule and ideal reuse of memory after a buffer's last modeled use. Parallel passes, work in flight, alignment, heap fragmentation, or additional buffers can raise the actual peak. Resident scene pools and other game memory are illustrative.</p>
          <p>Bandwidth estimates multiply reads and writes per sample by the sample count and add assumed off-chip bytes per ray. The 30 fps rate converts bytes per frame to decimal GB/s. The Xbox split sums the two pools' budget fractions as a shared-interface approximation. Cache behavior, compression, overlap, and compute can change what fits. Staying within both budgets leaves that scenario open. Compute and GPU timings still matter.</p>
          <ul>
            <li>Rockstar specifies the scene and output resolutions, reconstruction, 30 fps target, and Series S memory pressure. <a href="https://wccftech.com/grand-theft-auto-vi-amd-fsr-4-xbox-series-s-ray-tracing/amp/">Rockstar technical interview</a></li>
            <li>Peak bandwidth follows the hardware specifications. Title memory is editable, with approximate PS5 starting points and Xbox figures from a published Snowdrop example. <a href="https://blog.playstation.com/?p=222348">PS5 specs</a> · <a href="https://www.youtube.com/watch?v=lXMwXJsMfIQ&t=247s">PS5 Pro seminar</a> · <a href="https://www.xbox.com/en-us/consoles/xbox-series-x">Series X specs</a> · <a href="https://www.xbox.com/en-us/consoles/xbox-series-s">Series S specs</a> · <a href="https://media.gdcvault.com/gdc2024/Slides/GDC%2Bslide%2Bpresentations/Simmons_Joshua_Upgrading_the_Snowdrop.pdf">Snowdrop memory slides</a></li>
            <li>The rendering allocations and traffic are scenario estimates. The settings thread provides leads such as the water reflection target and relative BVH tiers. <a href="https://x.com/MadeByNik1/status/2125788937725628850">Settings screenshots</a> · <a href="https://www.gdcvault.com/play/1034763/">Snowdrop console lighting reference</a></li>
          </ul>
        </section>
      </main>
    </>
  );
}
