# Appart Planner

A small simulator for trying out a flat layout before carrying a single piece of furniture. You draw the rooms, cut in the doors and windows, drop the furniture, and the tool warns you when something doesn't fit: a bed blocking a door, a wardrobe sinking into a wall, a passage that's too tight.

<p>
  <img src="docs/screenshots/map-color.png" width="200" alt="Colour plan">
  <img src="docs/screenshots/map-architect.png" width="200" alt="Architect-style plan">
  <img src="docs/screenshots/view-40.png" width="200" alt="40° view">
  <img src="docs/screenshots/view-pov.png" width="200" alt="POV view">
</p>

## Getting started

You need Node 20.19 or later.

```bash
npm install
npm run dev      # http://localhost:5173
npm run build    # production build in dist/
```

A sample flat is loaded on first launch so you can play with it right away.

## How it works

Everything starts from the top-left corner:

- **Map / 40° / POV**: top view, perspective view or first-person view (`V` key). Editing only happens in the top view; the 40° view is there to get a feel for the volumes. Walls are cut at a third of their height so you can see inside.
- **POV**: walk around the flat with the arrow keys (forwards, backwards and sideways), click and drag to look around and turn. Walls, windows and furniture taller than 30 cm stop you; doors and wall-less openings let you through. Set your height in the right panel (1.2 to 2.2 m): your eyes are 20 cm below it.
- **Color / Architect**: colour plan, or a black and white architect-style plan.
- **Rooms / Furniture**: what you're editing.
- **Show dimensions**: every dimension at once.
- **Recenter** and **Shortcuts (?)**: frame the whole plan, list the shortcuts.

One colour rule applies everywhere: **blue** for what you're looking at (hover, dimensions, the room being edited), **red** for what is selected.

### Rooms

<img src="docs/screenshots/room-editing.png" width="200" alt="Editing a room" align="right">

The `+` button in the right panel adds a room. Clicking a room outlines it in blue and opens its settings: name, size, position.

Once a room is selected:

- click a wall to add a window, a door, a wall-less opening or an electrical outlet;
- click an opening or an outlet to resize it, delete it, or show its distances to the wall ends. A door can be single (left or right hinge) or double (two half-width leaves);
- drag an opening or an outlet along its wall, or onto another wall;
- drag the room itself, and its furniture comes along. Rooms snap to each other: two rooms side by side share the same wall, and a door cut into it goes through both sides.

Tick **Outdoor** next to Duplicate for a balcony or a terrace: its floor turns pale green (light hatching in the architect style) and its walls become ground markings.

For an L-shaped room, put two rooms together and join them with a wall-less opening.

### Furniture

<img src="docs/screenshots/furniture-dimensions.png" width="200" alt="Furniture dimensions" align="right">

The `+` button opens a catalogue of common sizes (beds, sofas, appliances…) or creates a custom piece. Size and colour are set in the panel.

To move a piece, select it, then drag it. It sticks to walls when it gets close. While you drag, the gap to the nearest obstacle shows up in all four directions. Click one of these values to type the distance you want, and the piece moves into place. `R` turns it a quarter turn.

Right-clicking a piece opens a menu: **Show dimensions** displays those same editable gaps, **Rotate** shows a ring around the piece that you drag to turn it in 1° steps; click the angle label to type a value. While the ring is shown, `R` snaps the piece to the nearest quarter turn.

Dragging on empty space moves the camera. You have to select something before you can move it, which avoids accidents.

### Issues

<img src="docs/screenshots/issues.png" width="200" alt="Issue console" align="right">

The console at the bottom left updates on every change. Clicking a line centres the camera and highlights the elements involved.

Errors:
- two pieces of furniture overlapping;
- furniture inside a wall or outside the rooms;
- furniture in a door's swing;
- two openings overlapping on the same wall.

Warnings:
- furniture taller than a window sill, standing in front of the window;
- a passage between 30 and 70 cm wide.

<br clear="right">

### Saving and exporting

The plan is saved automatically in the browser. At the bottom right:

- **Export / Import JSON** to keep a copy or move to another computer. An import can be undone with `Ctrl+Z`.
- **Export PNG** for a top-view image, including dimensions if they're shown.

## Shortcuts

| Key | Action |
| --- | --- |
| `V` | Top view → 40° view → POV view |
| Arrow keys (POV view) | Walk forwards, backwards and sideways |
| Click and drag (POV view) | Look around and turn |
| `R` | Rotate the selected piece of furniture |
| `Delete` | Delete the selected furniture, opening or outlet |
| `Esc` | Deselect, then leave the room |
| `Ctrl+Z` / `Ctrl+Y` | Undo / redo |
| Mouse wheel | Zoom |
| Middle- or right-click drag | Orbit the camera (40° view) |
| `?` | Help |

## Under the hood

Vite, TypeScript and Three.js, with [camera-controls](https://github.com/yomotsu/camera-controls) for the camera, [zod](https://zod.dev) to validate imported files and [mitt](https://github.com/developit/mitt) for events. No UI framework: the DOM is built by hand with a tiny helper.

```
src/
  model/        data, store (undo/redo), autosave, catalogue
  scene/        Three.js rendering, camera, mouse picking
  editing/      drags and context menus
  dimensions/   dimension computation
  validation/   issue detection
  ui/           panels, toolbar, console
  utils/        geometry, colours, snapping
```

All lengths are in centimetres.
