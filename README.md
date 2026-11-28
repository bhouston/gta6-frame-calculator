# GTA VI Frame Calculator

[Open the calculator](https://gta6-frame-calculator.ben3d.ca/)

A local fork of [Three.js AAA Calculator](https://github.com/bhouston/three-aaa-calculator) for exploring GTA VI's likely console frame budget. Select a console to edit its assumptions. The four comparisons update together, and each console keeps its edits while you switch between them.

```sh
pnpm install --frozen-lockfile
pnpm dev
```

Requires the Node version specified in `.nvmrc` and pnpm. Run `pnpm test` for the model and UI checks and `pnpm build` for the static build.

## What it estimates

- **Memory** adds resident textures, meshes, the BVH, other scene pools, and an illustrative allowance for non-rendering game memory. The frame contribution uses the greatest amount of live data at any modeled stage. The details also show the total when each frame resource has its own allocation.
- **Bandwidth** sums traffic per stage and converts bytes per frame to decimal GB/s at 30 fps. Most terms use a pixel, sample, or froxel count times an editable coefficient. Ray traffic adds the estimated number of rays times one editable off-chip byte cost per ray. Shadow depth writes and selected fixed costs are added separately.
- **Budget** is inferred. The memory comparison uses an editable title budget, distinct from installed RAM. The bandwidth comparison uses an editable sustainable fraction of official peak. On Xbox, traffic can be assigned to two memory pools. The model sums each pool's traffic divided by its sustainable bandwidth as a simplified shared-interface service cost.

For a sensitivity check, raise the glossy trace scale from 50% to 100%. This quadruples the glossy sample count, its modeled buffers, and its traffic at the same work per sample. Set mean scene rays per sample to zero to model a screen-space or environment-map scenario while keeping the glossy buffers. The presets have the same ray cost per ray by default, so changing just the BVH allocation has no direct effect on ray traffic. Adjust build traffic or off-chip bytes per ray separately to model that effect.

The estimates are illustrative. Rockstar's resolutions, frame-rate target, and reported rendering features inform the presets. Buffer formats, lifetimes, resident asset sizes, and traffic coefficients are modeling choices. Alignment, compression, caching, asynchronous overlap, shader execution time, and full allocator behavior are outside the model. Passing both budgets can establish headroom for an assumed scene. Measured timings and allocation traces would be needed to establish how the game actually fits.

Source links and modeling details are available in the calculator.

## Deployment

GitHub Actions runs the checks and deploys green `main` builds to GitHub Pages. The Pages custom domain is `gta6-frame-calculator.ben3d.ca`, with a Cloudflare-proxied CNAME pointing to `bhouston.github.io`. Cloudflare serves public HTTPS with GitHub Pages as the origin.
