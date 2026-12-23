import * as THREE from "three";

export interface PlanetTextureSet {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
}

function seededRandom(seed: number) {
  let value = seed >>> 0;

  return () => {
    value = (value * 1664525 + 1013904223) >>> 0;
    return value / 4294967296;
  };
}

export function createPlanetTextures(
  baseColor: string,
  seed: number,
): PlanetTextureSet {
  const width = 1024;
  const height = 512;

  const colorCanvas = document.createElement("canvas");
  const bumpCanvas = document.createElement("canvas");

  colorCanvas.width = bumpCanvas.width = width;
  colorCanvas.height = bumpCanvas.height = height;

  const colorContext = colorCanvas.getContext("2d");
  const bumpContext = bumpCanvas.getContext("2d");

  if (!colorContext || !bumpContext) {
    throw new Error("Unable to create planetary textures.");
  }

  const random = seededRandom(seed);

  // Base surface colour.
  const baseGradient = colorContext.createLinearGradient(0, 0, 0, height);
  baseGradient.addColorStop(0, "#27243B");
  baseGradient.addColorStop(0.5, baseColor);
  baseGradient.addColorStop(1, "#171526");

  colorContext.fillStyle = baseGradient;
  colorContext.fillRect(0, 0, width, height);

  // Neutral height map: mid-grey means no height difference.
  bumpContext.fillStyle = "#808080";
  bumpContext.fillRect(0, 0, width, height);

  // Atmospheric-looking geological bands.
  for (let i = 0; i < 32; i++) {
    const y = random() * height;
    const bandHeight = 3 + random() * 20;

    colorContext.fillStyle =
      random() > 0.5
        ? "rgba(255,255,255,0.055)"
        : "rgba(0,0,0,0.09)";

    colorContext.fillRect(0, y, width, bandHeight);
  }

  // Irregular terrain formations.
  for (let i = 0; i < 95; i++) {
    const x = random() * width;
    const y = random() * height;
    const radius = 8 + random() * 55;

    colorContext.beginPath();

    for (let point = 0; point <= 12; point++) {
      const angle = (point / 12) * Math.PI * 2;
      const variation = radius * (0.65 + random() * 0.7);
      const px = x + Math.cos(angle) * variation;
      const py = y + Math.sin(angle) * variation * 0.55;

      if (point === 0) colorContext.moveTo(px, py);
      else colorContext.lineTo(px, py);
    }

    colorContext.closePath();
    colorContext.fillStyle =
      random() > 0.5
        ? "rgba(255,255,255,0.10)"
        : "rgba(0,0,0,0.14)";
    colorContext.fill();
  }

  // Craters: shaded rims and darker centres.
  for (let i = 0; i < 240; i++) {
    const x = random() * width;
    const y = random() * height;
    const radius = 2 + random() * 15;

    const crater = colorContext.createRadialGradient(
      x - radius * 0.25,
      y - radius * 0.25,
      radius * 0.1,
      x,
      y,
      radius,
    );

    crater.addColorStop(0, "rgba(0,0,0,0.28)");
    crater.addColorStop(0.68, "rgba(0,0,0,0.12)");
    crater.addColorStop(0.86, "rgba(255,255,255,0.18)");
    crater.addColorStop(1, "rgba(0,0,0,0)");

    colorContext.fillStyle = crater;
    colorContext.beginPath();
    colorContext.arc(x, y, radius, 0, Math.PI * 2);
    colorContext.fill();

    const heightGradient = bumpContext.createRadialGradient(
      x - radius * 0.25,
      y - radius * 0.25,
      radius * 0.1,
      x,
      y,
      radius,
    );

    heightGradient.addColorStop(0, "#555555");
    heightGradient.addColorStop(0.7, "#707070");
    heightGradient.addColorStop(0.88, "#BDBDBD");
    heightGradient.addColorStop(1, "#808080");

    bumpContext.fillStyle = heightGradient;
    bumpContext.beginPath();
    bumpContext.arc(x, y, radius, 0, Math.PI * 2);
    bumpContext.fill();
  }

  // Fine surface grain.
  for (let i = 0; i < 5500; i++) {
    const x = random() * width;
    const y = random() * height;

    colorContext.fillStyle =
      random() > 0.5
        ? "rgba(255,255,255,0.045)"
        : "rgba(0,0,0,0.06)";

    colorContext.fillRect(x, y, 1 + random() * 2, 1 + random() * 2);

    const shade = Math.floor(105 + random() * 35);
    bumpContext.fillStyle = `rgb(${shade},${shade},${shade})`;
    bumpContext.fillRect(x, y, 1.5, 1.5);
  }

  const map = new THREE.CanvasTexture(colorCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.anisotropy = 8;

  return { map, bumpMap };
}