import assert from 'node:assert/strict';
import test from 'node:test';
import {
  computeAutoCropRect,
  computeContainZoom,
  computeInteractiveCropGeometry,
  FORKI_CROP_MAX_ZOOM,
  FORKI_CROP_MIN_ZOOM,
  FORKI_PHOTO_ASPECT,
  FORKI_PHOTO_FOCUS_Y,
  getDefaultInteractiveCropState,
} from './imageCompress.ts';

test('computeAutoCropRect centers wide landscape photos cleanly into 4:5 card frame', () => {
  const rect = computeAutoCropRect(1600, 900, FORKI_PHOTO_ASPECT, FORKI_PHOTO_FOCUS_Y);
  assert.deepEqual(rect, {
    sx: 440,
    sy: 0,
    sw: 720,
    sh: 900,
  });
});

test('computeAutoCropRect applies upper-center focus to tall portrait photos so faces stay framed', () => {
  const rect = computeAutoCropRect(800, 1600, FORKI_PHOTO_ASPECT, FORKI_PHOTO_FOCUS_Y);
  assert.deepEqual(rect, {
    sx: 0,
    sy: 132,
    sw: 800,
    sh: 1000,
  });
});

test('computeAutoCropRect handles exact 4:5 and square photos without distortion', () => {
  assert.deepEqual(computeAutoCropRect(416, 520, FORKI_PHOTO_ASPECT), {
    sx: 0,
    sy: 0,
    sw: 416,
    sh: 520,
  });
  assert.deepEqual(computeAutoCropRect(1000, 1000, FORKI_PHOTO_ASPECT), {
    sx: 100,
    sy: 0,
    sw: 800,
    sh: 1000,
  });
});

test('getDefaultInteractiveCropState uses upper-center portrait bias for faces', () => {
  const def = getDefaultInteractiveCropState(0.22);
  assert.equal(def.zoom, 1);
  assert.equal(def.offsetX, 0);
  assert.ok(Math.abs(def.offsetY - 0.56) < 1e-9);
  assert.equal(def.rotation, 0);
});

test('computeInteractiveCropGeometry supports free zoom (25%-500%) and free panning inside or overflowing frame', () => {
  // Zoom below min clamps to FORKI_CROP_MIN_ZOOM (0.25) and allows sliding shrunk photo inside frame
  const gMin = computeInteractiveCropGeometry(1600, 900, 264, 330, {
    zoom: 0.05,
    offsetX: 5, // clamps to 1
    offsetY: -5, // clamps to -1
    rotation: 0,
  });
  assert.equal(gMin.clampedOffsetX, 1);
  assert.equal(gMin.clampedOffsetY, -1);
  assert.ok(gMin.drawW < 264 && gMin.drawH < 330);
  assert.ok(gMin.maxShiftX > 0 && gMin.maxShiftY > 0);
  assert.ok(Math.abs(gMin.shiftX - (264 - gMin.drawW) / 2) < 1e-9);
  assert.ok(Math.abs(gMin.shiftY - -(330 - gMin.drawH) / 2) < 1e-9);
  assert.equal(FORKI_CROP_MIN_ZOOM, 0.25);
  assert.equal(FORKI_CROP_MAX_ZOOM, 5);

  // Zoom above max clamps to FORKI_CROP_MAX_ZOOM (5)
  const gPortrait = computeInteractiveCropGeometry(800, 1600, 264, 330, {
    zoom: 9,
    offsetX: 0,
    offsetY: 0.56,
    rotation: 0,
  });
  assert.equal(gPortrait.drawW, 264 * 5);
  assert.ok(gPortrait.maxShiftY > gPortrait.maxShiftX);
  assert.ok(Math.abs(gPortrait.shiftY - gPortrait.maxShiftY * 0.56) < 1e-9);
});

test('computeContainZoom computes exact zoom so entire image fits inside frame', () => {
  // 1600x900 inside 264x330: cover uses height (330/900), contain uses width (264/1600)
  const z = computeContainZoom(1600, 900, 264, 330, 0);
  const g = computeInteractiveCropGeometry(1600, 900, 264, 330, {
    zoom: z,
    offsetX: 0,
    offsetY: 0,
    rotation: 0,
  });
  assert.ok(Math.abs(g.drawW - 264) < 1e-6);
  assert.ok(g.drawH < 330);
});

test('computeInteractiveCropGeometry swaps width and height for 90 and 270 degree rotations', () => {
  const g90 = computeInteractiveCropGeometry(1600, 900, 264, 330, {
    zoom: 1,
    offsetX: 0,
    offsetY: 0,
    rotation: 90,
  });
  assert.equal(g90.rotatedW, 900);
  assert.equal(g90.rotatedH, 1600);
  assert.ok(g90.drawW >= 264 - 1e-9 && g90.drawH >= 330 - 1e-9);
  assert.ok(g90.maxShiftY > 0);

  const g270 = computeInteractiveCropGeometry(1600, 900, 264, 330, {
    zoom: 1,
    offsetX: 0,
    offsetY: 0,
    rotation: 270,
  });
  assert.equal(g270.rotatedW, 900);
  assert.equal(g270.rotatedH, 1600);
});

