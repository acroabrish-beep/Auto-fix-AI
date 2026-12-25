# Vitz XP130 3D Workshop Notes

## Vehicle target

The locked training specification is a **Toyota Vitz XP130 (2010–2014) with the
1NR-FE 1.3L engine**. The 4WD trim is the **NSP135** chassis code (not the
2WD NSP130 or a similarly named Yaris). The app consistently uses that Vitz
identity in the workshop, component catalogue, diagnostics and bilingual
material.

## Model source and accuracy

- **No licensed XP130/NSP135 GLB/GLTF asset is installed.** No exact,
  commercially usable, complete model passed source, license and geometry
  verification, and no unverified third-party asset was downloaded or
  committed.
- The vehicle is a **procedural Three.js training model**: an extruded rounded
  hatchback shell, glazed cabin, separate hood/doors/hatch, wheels with brake
  assemblies, a detailed DOHC engine assembly, wiring harness, and an
  XP130-inspired exterior-detail layer (`scene/vitzDetails.ts`).
- `VITZ_TRAINING_MODEL` in `workshopData.ts` records the model identity,
  accuracy note and `licensedAsset: null`. No claim of OEM CAD, manufacturer
  accuracy, NSP135 4WD drivetrain accuracy or photorealism is made.
- Component placement, dimensions, torque values and fluid capacities are
  educational approximations or omitted. Always use Toyota service data for
  real work.

## Free-model / license research log (2026-12-24)

Search target: exact **Toyota Vitz XP130, NSP135 4WD, 2010–2014, 1NR-FE**.
A candidate could only be accepted if its original source, author, license
(including commercial use and adaptation), attribution terms, GLB/GLTF
format, real separate component meshes, engine bay/complete engine geometry
and mesh hierarchy were all verifiable. Yaris badges, older NPC91 Vitz
models, exterior-only shells and unverified uploads were rejected.

- **Sketchfab public API** exact searches (`downloadable=true`) for
  `toyota vitz xp130`, `vitz xp130`, `xp130`, `nsp135`, `1nr-fe`,
  `1nr fe engine`, `toyota yaris xp130` and `toyota vitz 2011/2012/2014`
  returned **0** results. Queries for `toyota vitz` returned older-generation
  or generic Vitz models (for example `2008 Toyota Vitz RS CVT [NPC91]` and
  `Toyota Vitz RS 1.5 2007`) with no verified XP130/NSP135 identity, engine
  bay or separate 1NR-FE drivetrain geometry.
- A relevant-looking but rejected hit was
  [`Toyota Yaris MK3 2011-2020`](https://sketchfab.com/3d-models/toyota-yaris-mk3-2011-2020-a735fe6fe72049299c186e5db62a8d23)
  by `szymonpasterczyk` (CC Attribution 4.0; 78,436 faces, 21 materials,
  0 textures, empty description/tags). It is branded Yaris, not Vitz; its
  thumbnail is exterior-only evidence, and NSP135 4WD / 1NR-FE engine-bay
  geometry or separate engine meshes could not be verified. Another hit,
  [`2014 Toyota Yaris`](https://sketchfab.com/3d-models/2014-toyota-yaris-81ddb2ea34a04e9298f3dfa187006d63)
  by `teenlin3`, was tagged `aigenerated`/`hunyuan3d`, had 1,499,760 faces
  and was not an NSP135 Vitz; it was also rejected.
- **GitHub repository search** returned **0** results for `NSP135`,
  `"1NR-FE"`, `toyota vitz xp130`, `vitz xp130 glb` and
  `toyota vitz 3d model`. **Poly Pizza** Toyota search returned only generic
  low-poly vehicles, with no XP130/NSP135 match. Free3D and TurboSquid
  returned HTTP 403 in this environment and did not yield a verifiable
  candidate.
- **Decision:** retain the procedural model with `licensedAsset: null`. No
  attribution is required because no third-party model was installed. Do not
  substitute a Yaris, NSP130, older Vitz or exterior-only shell. Before a
  future replacement is accepted, record its source URL, author, license and
  attribution text, verify commercial reuse rights, inspect the actual file's
  separate exterior/engine/engine-bay meshes and confirm exact
  XP130/NSP135 4WD 2010–2014 1NR-FE identity.

## Camera and interaction

Nine view presets are defined in `CAMERA_VIEW_PRESETS`: exterior, front, rear,
side, top, engine bay, underbody, interior and brakes. The canvas supports:

- left-drag orbit,
- right-drag or Shift-drag pan,
- wheel/pinch zoom,
- click raycasting for registered parts,
- hover component outlining,
- selected component outline plus emissive highlight,
- isolate/reset visibility,
- keyboard (Tab, Arrow Up/Down, Home/End) component navigation,
- hood, door and hatch controls,
- exploded/ghost/cutaway/wire scene modes,
- reset camera and focus camera on the selected component.

## Training activities

`trainingTasks.ts` defines eight bilingual activities on the shared task state
machine, plus a guided engine-bay identification tour:

1. Engine oil & filter service
2. 12V battery inspection & voltage test
3. Charging system & alternator diagnosis
4. Starter circuit diagnosis
5. Fuse & relay inspection
6. Cooling system inspection
7. OBD-II fault-code interpretation
8. Brake & tyre inspection
9. Guided engine bay tour (14 identification steps with camera focus)

Each step declares a compatible tool, target part, prerequisites, a safety flag,
points/penalty, and English/Amharic instructions, hints, errors and success
feedback. `trainingStore.ts` persists progress under
`autofix.workshop-training.v1`. Unsafe shortcuts past an intervening safety step
are blocked and recorded as safety violations.

## Floating component labels

`scene/componentLabels.ts` uses Three.js `CSS2DRenderer` with labels anchored to
real component positions in the vehicle hierarchy. Each anchor is recomputed
from its component meshes' world-space bounding-box centre, so labels follow
orbit, pan, zoom, camera presets, component movement, animation and window
resizes. Controls provide All / Selected / Off modes and a system filter.

Visibility also considers camera distance, whether the hood is open, hidden or
removed components, and greedy screen-space overlap resolution. **Line-of-sight
occlusion uses a CPU Three.js `Raycaster` segment from the camera to each label
anchor**, tested against visible meshes under the vehicle (not CSS2D or a
depth-buffer test). Own-component meshes, invisible objects, `raycast` helpers,
`ignoreLabelOcclusion` helper/effect meshes, additive effects and faint
transparent effects are excluded; the nearest blocking mesh hides the label.
Raycasts are dirty-driven and throttled (`120 ms`), with a `150 ms` stability
delay to reduce boundary flicker; immediate measurement occurs on option/first
eligibility changes. When labels are Off or the hood is closed, anchors and
occluders are not scanned or raycast and engine/component labels remain hidden;
opening the hood re-enables eligible engine-bay labels. Labels remain
keyboard-focusable buttons that select their component.

## Performance

The workshop and campus routes are lazy-loaded at the router. Heavy workshop
panels (guided training and the Dzire simulator) and the 2D `LabEngine` WebGL
fallback are imported on demand, and the 3D scene is a separate chunk. Three.js
core is emitted once as a shared `three-core` chunk for the workshop and campus
scenes; `RectAreaLightUniformsLib` (about 241 KiB raw lookup data) is loaded
asynchronously only on hardware WebGL and skipped on software renderers.
Component labels only update/render the DOM when needed. Scene teardown now
disposes all scene geometries/materials plus their texture maps and guards late
softbox loading with a disposal flag.

Measured production build comparison (file bytes / gzip via .NET `GZipStream`;
baseline was measured before Stage 1 edits):

- Entry JS: `893,957 B` (`873.0 KiB`, `220.86 KiB` gzip) -> `604,465 B`
  (`590.3 KiB`, `165.32 KiB` gzip): **-289,492 B (-32.4% raw, -25.1% gzip)**.
- Landing initial JS+CSS: `975,552 B` -> `686,020 B` (**-29.7% raw**).
- `WorkshopScene` chunk: `312,720 B` -> `70,233 B` (**-77.5% raw**).
- `textures` shared chunk (`529,889 B`) is replaced by shared
  `three-core` (`519,751 B`) plus a small procedural `textures` chunk; there
  is one Three.js copy. `RectAreaLightUniformsLib` is a separate `247,280 B`
  lazy chunk, not part of the initial scene chunk.
- `WorkshopPage` remains about the same size (`370,234 B` -> `371,220 B`)
  because its bulk is inspection/workshop data; its 2D fallback moved to a
  separate lazy chunk.
- Total emitted JS: `2,423,825 B` -> `2,450,267 B` (+1.1%, 85 files) because
  route code is now split into many small chunks; total CSS is slightly smaller
  (`81,595 B` -> `81,555 B`). Final audit re-measurement with Node zlib level 9
  gives `723,982 B` gzip for the 85 JS files and `14,085 B` gzip for CSS.
- The previous ~870 KiB entry-chunk issue is resolved: the largest chunk is
  now the landing entry (`590.3 KiB` raw, `165.3 KiB` gzip), followed by the
  lazy Three.js core (`507.6 KiB` raw, `129.8 KiB` gzip); no ~870 KiB chunk
  remains. Vite still emits its generic `>500 kB` advisory for those two
  chunks. No duplicate Three.js dependency or external asset was added.

## Simulation disclaimer

All electrical values, DTCs, temperatures, pressures and engine responses are
simulated training data. They are not live OBD-II or vehicle measurements.
