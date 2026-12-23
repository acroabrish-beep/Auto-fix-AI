# Vitz XP130 3D Workshop Notes

## Vehicle target

The locked training specification is a **Toyota Vitz XP130 (2010–2014) with the
1NR-FE 1.3L engine**. The app consistently uses that identity in the workshop,
component catalogue, diagnostics and bilingual material.

## Model source and accuracy

- **No licensed XP130 GLB/GLTF asset is installed.** A web-model search could
  not be completed in this environment, and no unverified third-party asset was
  downloaded or committed.
- The vehicle is a **procedural Three.js training model**: an extruded rounded
  hatchback shell, glazed cabin, separate hood/doors/hatch, wheels with brake
  assemblies, a detailed DOHC engine assembly, wiring harness, and an
  XP130-inspired exterior-detail layer (`scene/vitzDetails.ts`).
- `VITZ_TRAINING_MODEL` in `workshopData.ts` records the model identity,
  accuracy note and `licensedAsset: null`. No claim of OEM CAD, manufacturer
  accuracy or photorealism is made.
- Component placement, dimensions, torque values and fluid capacities are
  educational approximations or omitted. Always use Toyota service data for
  real work.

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
real component positions in the vehicle hierarchy. They follow orbit, pan, zoom,
camera presets and window resizes. Controls provide All / Selected / Off modes and
a system filter. Visibility also considers camera distance, whether the hood is
open, a practical far-side test and greedy screen-space overlap resolution.
Label buttons are keyboard-focusable and select their component.

## Performance

The workshop and campus routes are lazy-loaded at the router. Heavy workshop
panels (guided training and the Dzire simulator) are also imported on demand, and
the 3D scene is a separate chunk. Component labels only update the DOM when at
least one label is visible. No duplicate Three.js dependency or external asset
was added.

## Simulation disclaimer

All electrical values, DTCs, temperatures, pressures and engine responses are
simulated training data. They are not live OBD-II or vehicle measurements.
