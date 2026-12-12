import { useLayoutEffect, useRef } from "react";

const palettes = {
  light: {
    base: ["#eeeff2", "#f5f5f7", "#e5e6e9"],
    bands: [
      ["#e6e7ea", "#f4f4f6", "#e8e8ec"],
      ["#d9dbe0", "#e7e8eb", "#ebedf0"],
      ["#eff0f2", "#e1e2e7", "#e7e8ea"],
      ["#e7e8ec", "#eff0f1", "#e1e3e7"],
    ],
  },
  dark: {
    base: ["#191a1e", "#1a1b1f", "#131417"],
    bands: [
      ["#232429", "#2c2d32", "#24252a"],
      ["#202126", "#2a2b31", "#25262b"],
      ["#303137", "#232429", "#292a2f"],
      ["#222329", "#2b2d31", "#1d1e22"],
    ],
  },
};

function gradient(context, colors, x, y) {
  const fill = context.createLinearGradient(0, 0, x, y);
  colors.forEach((color, index) => fill.addColorStop(index / (colors.length - 1), color));
  return fill;
}

export function Backdrop({ theme }) {
  const canvas = useRef(null);
  useLayoutEffect(() => {
    const surface = canvas.current;
    const context = surface.getContext("2d");
    const { base, bands } = palettes[theme];

    function paint() {
      const { width, height } = surface.getBoundingClientRect();
      const density = Math.min(window.devicePixelRatio || 1, 2);
      surface.width = Math.round(width * density);
      surface.height = Math.round(height * density);
      context.setTransform(surface.width, 0, 0, surface.height, 0, 0);
      context.fillStyle = gradient(context, base, 0.9, 0.85);
      context.fillRect(0, 0, 1, 1);

      context.fillStyle = gradient(context, bands[0], 0.95, 0.42);
      context.beginPath();
      context.moveTo(0, 0);
      context.lineTo(1, 0);
      context.lineTo(1, 0.52);
      context.bezierCurveTo(0.61, 0.53, 0.43, 0.18, 0, 0.25);
      context.fill();

      context.fillStyle = gradient(context, bands[1], 0.98, 0.36);
      context.beginPath();
      context.moveTo(0, 0);
      context.bezierCurveTo(0.47, 0.07, 0.59, 0.32, 1, 0.31);
      context.lineTo(1, 0.09);
      context.bezierCurveTo(0.78, 0.15, 0.59, 0.02, 0.52, 0);
      context.fill();

      context.fillStyle = gradient(context, bands[2], 0.9, 0.45);
      context.beginPath();
      context.moveTo(0, 0.2);
      context.bezierCurveTo(0.45, 0.03, 0.67, 0.54, 1, 0.37);
      context.lineTo(1, 0.48);
      context.bezierCurveTo(0.65, 0.62, 0.4, 0.11, 0, 0.3);
      context.fill();

      context.fillStyle = gradient(context, bands[3], 0.95, 1);
      context.beginPath();
      context.moveTo(0, 0.54);
      context.bezierCurveTo(0.25, 0.44, 0.4, 0.75, 0.66, 0.74);
      context.bezierCurveTo(0.86, 0.73, 0.92, 0.6, 1, 0.57);
      context.lineTo(1, 1);
      context.lineTo(0, 1);
      context.fill();
    }

    paint();
    const observer = new ResizeObserver(paint);
    observer.observe(surface);
    return () => observer.disconnect();
  }, [theme]);

  return <canvas ref={canvas} className="wallpaper" data-glisse-backdrop="" aria-hidden="true" />;
}
