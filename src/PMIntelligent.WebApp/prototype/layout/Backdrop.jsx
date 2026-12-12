import { useLayoutEffect, useRef } from "react";

export function Backdrop({ theme }) {
  const canvas = useRef(null);
  useLayoutEffect(() => {
    const surface = canvas.current;
    const context = surface.getContext("2d");

    function paint() {
      const style = getComputedStyle(surface);
      function gradient(layer, x, y) {
        const fill = context.createLinearGradient(0, 0, x, y);
        ["start", "middle", "end"].forEach((stop, index) => {
          fill.addColorStop(
            index / 2,
            style.getPropertyValue(`--wallpaper-${layer}-${stop}`).trim(),
          );
        });
        return fill;
      }

      const { width, height } = surface.getBoundingClientRect();
      const density = Math.min(window.devicePixelRatio || 1, 2);
      surface.width = Math.round(width * density);
      surface.height = Math.round(height * density);
      context.setTransform(surface.width, 0, 0, surface.height, 0, 0);
      context.fillStyle = gradient("base", 0.9, 0.85);
      context.fillRect(0, 0, 1, 1);

      context.fillStyle = gradient("band-1", 0.95, 0.42);
      context.beginPath();
      context.moveTo(0, 0);
      context.lineTo(1, 0);
      context.lineTo(1, 0.52);
      context.bezierCurveTo(0.61, 0.53, 0.43, 0.18, 0, 0.25);
      context.fill();

      context.fillStyle = gradient("band-2", 0.98, 0.36);
      context.beginPath();
      context.moveTo(0, 0);
      context.bezierCurveTo(0.47, 0.07, 0.59, 0.32, 1, 0.31);
      context.lineTo(1, 0.09);
      context.bezierCurveTo(0.78, 0.15, 0.59, 0.02, 0.52, 0);
      context.fill();

      context.fillStyle = gradient("band-3", 0.9, 0.45);
      context.beginPath();
      context.moveTo(0, 0.2);
      context.bezierCurveTo(0.45, 0.03, 0.67, 0.54, 1, 0.37);
      context.lineTo(1, 0.48);
      context.bezierCurveTo(0.65, 0.62, 0.4, 0.11, 0, 0.3);
      context.fill();

      context.fillStyle = gradient("band-4", 0.95, 1);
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

  return (
    <canvas
      ref={canvas}
      className="wallpaper"
      data-theme={theme}
      data-glisse-backdrop=""
      aria-hidden="true"
    />
  );
}
