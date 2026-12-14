import { Camera, Object3D, Vector3 } from 'three';
import { CSS2DObject } from 'three/addons/renderers/CSS2DRenderer.js';

/** Labels are drawn a bit larger than on screen since the exported image is bigger. */
const FONT_SCALE = 1.5;
const PADDING_X = 6;
const PADDING_Y = 3;
const TRANSPARENT = 'rgba(0, 0, 0, 0)';

/** Draws the CSS2D labels of the scene onto a 2D canvas, using their computed CSS style. */
export function paintLabels(ctx: CanvasRenderingContext2D, root: Object3D, camera: Camera): void {
  const { width, height } = ctx.canvas;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  root.traverseVisible((object) => {
    if (!(object instanceof CSS2DObject)) return;
    const element = object.element;
    const raw = element.querySelector('input')?.value ?? element.textContent ?? '';
    if (!raw) return;
    const style = getComputedStyle(element);
    const text = style.textTransform === 'uppercase' ? raw.toUpperCase() : raw;
    const fontSize = parseFloat(style.fontSize) * FONT_SCALE;
    const ndc = object.getWorldPosition(new Vector3()).project(camera);
    const x = ((ndc.x + 1) / 2) * width;
    const y = ((1 - ndc.y) / 2) * height;
    ctx.font = `${style.fontWeight} ${fontSize}px ${style.fontFamily}`;
    if (style.backgroundColor !== TRANSPARENT) {
      const textWidth = ctx.measureText(text).width;
      const boxHeight = fontSize + PADDING_Y * 2;
      ctx.fillStyle = style.backgroundColor;
      ctx.beginPath();
      ctx.roundRect(
        x - textWidth / 2 - PADDING_X,
        y - boxHeight / 2,
        textWidth + PADDING_X * 2,
        boxHeight,
        4,
      );
      ctx.fill();
    }
    ctx.fillStyle = style.color;
    ctx.fillText(text, x, y);
  });
}
