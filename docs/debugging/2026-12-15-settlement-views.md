# Keeping the opening settlement in frame

## Symptom

At 1920×1080 the opening town lost the ridge and flag at full zoom. At 2560×1440 the explored village occupied only the upper half of the screen.

## Expected vs actual

The camera should remember the town centre through a zoom. At 1.2 the edge of the map pushed the centre from iso Y 320 to 450. At 2.4 the camera still pointed at 450.

## Reproduction

Use `scripts/captureMapScreenshot.mjs` with the default seed, `SIZE=1920x1080` and `ZOOM=2.4`. Compare with the same view at `ZOOM=1.2`. Use `getCameraState` after H and a wheel zoom. A recorded world state alone cannot reproduce the window dimensions or the camera.

## Root cause

Clamping overwrote the requested point. The opening zoom was fixed independently of the available area.

## Fix

Keep each axis of the requested focus until panned. Compute the opening zoom and keyboard reset from both dimensions.

## Verification

Five assertions failed on the original camera and hotkeys. All 24 camera, projection, API and shortcut tests then passed. Real minimap, H, wheel, keyboard, drag and reset inputs returned Y 320 on zoom and reset the smaller viewport to 1.2. The maintained pixel comparison covered 14 views including a random seed and SwiftShader. The wide shot and four small-window controls were identical.
