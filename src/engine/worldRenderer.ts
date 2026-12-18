import { PALETTE, paletteRgba } from "./palette";
import type {
  CatNpc,
  CoatStyle,
  DogNpc,
  HumanNpc,
  InteriorZone,
  NpcConversation,
  Platform,
  SwipableObstacle,
} from "./types";

function hashString(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function roundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const radius = Math.max(0, Math.min(r, w * 0.5, h * 0.5));
  if (typeof ctx.roundRect === "function") {
    ctx.roundRect(x, y, w, h, radius);
    return;
  }
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

function drawMonochromeHeart(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  size: number,
  fill: string,
  stroke: string,
): void {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.beginPath();
  ctx.moveTo(0, size * 0.35);
  ctx.bezierCurveTo(-size * 0.7, -size * 0.2, -size * 0.55, -size * 0.85, 0, -size * 0.35);
  ctx.bezierCurveTo(size * 0.55, -size * 0.85, size * 0.7, -size * 0.2, 0, size * 0.35);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.strokeStyle = stroke;
  ctx.lineWidth = 1.1;
  ctx.stroke();
  ctx.restore();
}

function drawSpeechBubble(
  ctx: CanvasRenderingContext2D,
  anchorX: number,
  anchorY: number,
  text: string,
  speakerName?: string,
  maxWidth = 220,
): void {
  ctx.save();
  ctx.font = '600 11px "Inter", "Segoe UI", system-ui, sans-serif';
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let current = "";

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (ctx.measureText(candidate).width > maxWidth - 20 && current) {
      lines.push(current);
      current = word;
    } else {
      current = candidate;
    }
  }
  if (current) lines.push(current);

  const lineHeight = 14;
  const hasSpeaker = Boolean(speakerName);
  let textW = 48;
  for (const line of lines) {
    textW = Math.max(textW, ctx.measureText(line).width);
  }
  if (speakerName) {
    ctx.font = '700 9.5px "Inter", "Segoe UI", system-ui, sans-serif';
    textW = Math.max(textW, ctx.measureText(speakerName.toUpperCase()).width);
  }

  const padX = 10;
  const padY = 7;
  const bubbleW = Math.min(maxWidth, textW + padX * 2);
  const bubbleH = lines.length * lineHeight + padY * 2 + (hasSpeaker ? 12 : 0);
  const bx = anchorX - bubbleW * 0.5;
  const by = anchorY - bubbleH - 10;

  // Soft ink shadow
  ctx.fillStyle = paletteRgba("ink", 0.14);
  ctx.beginPath();
  roundedRectPath(ctx, bx + 2, by + 2, bubbleW, bubbleH, 7);
  ctx.fill();

  // Warm cream bubble card
  ctx.fillStyle = PALETTE.cream;
  ctx.strokeStyle = PALETTE.ink;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  roundedRectPath(ctx, bx, by, bubbleW, bubbleH, 7);
  ctx.fill();
  ctx.stroke();

  // Speech pointer tail
  ctx.beginPath();
  ctx.moveTo(anchorX - 5, by + bubbleH - 0.5);
  ctx.lineTo(anchorX, by + bubbleH + 7);
  ctx.lineTo(anchorX + 5, by + bubbleH - 0.5);
  ctx.closePath();
  ctx.fillStyle = PALETTE.cream;
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(anchorX - 5, by + bubbleH);
  ctx.lineTo(anchorX, by + bubbleH + 7);
  ctx.lineTo(anchorX + 5, by + bubbleH);
  ctx.strokeStyle = PALETTE.ink;
  ctx.lineWidth = 1.5;
  ctx.stroke();

  // Text
  ctx.textAlign = "left";
  ctx.textBaseline = "top";
  let ty = by + padY;
  if (speakerName) {
    ctx.font = '700 9.5px "Inter", "Segoe UI", system-ui, sans-serif';
    ctx.fillStyle = PALETTE.slate;
    ctx.fillText(speakerName.toUpperCase(), bx + padX, ty);
    ty += 12;
  }

  ctx.font = '600 11px "Inter", "Segoe UI", system-ui, sans-serif';
  ctx.fillStyle = PALETTE.ink;
  for (const line of lines) {
    ctx.fillText(line, bx + padX, ty);
    ty += lineHeight;
  }

  ctx.restore();
}

// ---------------------------------------------------------------------------
// 1. Cutaway Building Interiors (drawn behind platforms & actors)
// ---------------------------------------------------------------------------

function drawPendulumLamp(
  ctx: CanvasRenderingContext2D,
  x: number,
  topY: number,
  roomHeight: number,
  time: number,
  seed: number,
): void {
  const sway = Math.sin(time * 1.15 + seed) * 2.2;
  const cordLen = Math.min(44, Math.max(20, roomHeight * 0.22));
  const lampX = x + sway;
  const lampY = topY + cordLen;

  // Soft warm glow cone
  const pulse = 0.88 + Math.sin(time * 2.4 + seed) * 0.12;
  const coneH = Math.min(roomHeight - cordLen - 8, 130);
  const grad = ctx.createLinearGradient(lampX, lampY, lampX, lampY + coneH);
  grad.addColorStop(0, paletteRgba("cream", 0.42 * pulse));
  grad.addColorStop(0.55, paletteRgba("cream", 0.14 * pulse));
  grad.addColorStop(1, paletteRgba("cream", 0));

  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(lampX - 10, lampY + 4);
  ctx.lineTo(lampX + 10, lampY + 4);
  ctx.lineTo(lampX + 54, lampY + coneH);
  ctx.lineTo(lampX - 54, lampY + coneH);
  ctx.closePath();
  ctx.fill();

  // Cord
  ctx.strokeStyle = PALETTE.ink;
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(x, topY);
  ctx.lineTo(lampX, lampY);
  ctx.stroke();

  // Bauhaus dome shade
  ctx.fillStyle = PALETTE.ink;
  ctx.beginPath();
  ctx.arc(lampX, lampY + 3, 10, Math.PI, 0);
  ctx.closePath();
  ctx.fill();

  // Bulb dot
  ctx.fillStyle = PALETTE.cream;
  ctx.beginPath();
  ctx.arc(lampX, lampY + 4, 3, 0, Math.PI * 2);
  ctx.fill();
}

function drawInteriorThemeProps(
  ctx: CanvasRenderingContext2D,
  z: InteriorZone,
  time: number,
  seed: number,
): void {
  const floorY = z.y + z.height;
  const innerX = z.x + 14;
  const innerW = Math.max(20, z.width - 28);

  // Optional window showing soft mist outside
  if (z.hasWindow !== false && innerW >= 120) {
    const winW = Math.min(54, innerW * 0.24);
    const winH = Math.min(56, z.height * 0.38);
    const winX = z.x + z.width * 0.68 - winW * 0.5;
    const winY = z.y + Math.max(22, z.height * 0.2);

    ctx.fillStyle = PALETTE.cream;
    ctx.fillRect(winX, winY, winW, winH);
    ctx.strokeStyle = PALETTE.graphite;
    ctx.lineWidth = 2;
    ctx.strokeRect(winX, winY, winW, winH);
    // Mullions
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(winX + winW * 0.5, winY);
    ctx.lineTo(winX + winW * 0.5, winY + winH);
    ctx.moveTo(winX, winY + winH * 0.5);
    ctx.lineTo(winX + winW, winY + winH * 0.5);
    ctx.stroke();
  }

  switch (z.theme) {
    case "apartment": {
      if (z.hasBookshelf !== false && innerW >= 110) {
        const shelfW = 54;
        const shelfH = Math.min(82, z.height * 0.58);
        const sx = innerX + 18;
        const sy = floorY - shelfH;
        ctx.fillStyle = PALETTE.taupe;
        ctx.strokeStyle = PALETTE.graphite;
        ctx.lineWidth = 1.5;
        ctx.fillRect(sx, sy, shelfW, shelfH);
        ctx.strokeRect(sx, sy, shelfW, shelfH);

        // Shelves & minimalist book spines
        for (let row = 1; row <= 3; row++) {
          const ry = sy + (shelfH / 4) * row;
          ctx.beginPath();
          ctx.moveTo(sx, ry);
          ctx.lineTo(sx + shelfW, ry);
          ctx.stroke();
          for (let b = 0; b < 5; b++) {
            const bw = 6 + ((seed + row + b) % 3);
            const bh = 10 + ((seed + b * 3) % 6);
            ctx.fillStyle = b % 2 === 0 ? PALETTE.graphite : PALETTE.slate;
            ctx.fillRect(sx + 5 + b * 9, ry - bh, bw, bh);
          }
        }
      }

      // Framed Bauhaus art on wall
      if (innerW >= 160) {
        const fx = z.x + z.width * 0.42;
        const fy = z.y + 30;
        ctx.fillStyle = PALETTE.cream;
        ctx.strokeStyle = PALETTE.ink;
        ctx.lineWidth = 1.6;
        ctx.fillRect(fx, fy, 32, 24);
        ctx.strokeRect(fx, fy, 32, 24);
        ctx.fillStyle = PALETTE.graphite;
        ctx.beginPath();
        ctx.arc(fx + 12, fy + 12, 6, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = PALETTE.taupe;
        ctx.fillRect(fx + 18, fy + 7, 8, 12);
      }
      break;
    }

    case "bakery": {
      // Arched brick oven silhouette
      const ovenW = Math.min(72, innerW * 0.34);
      const ovenH = Math.min(72, z.height * 0.52);
      const ox = innerX + 16;
      const oy = floorY - ovenH;
      ctx.fillStyle = PALETTE.graphite;
      ctx.beginPath();
      ctx.moveTo(ox, floorY);
      ctx.lineTo(ox, oy + ovenW * 0.45);
      ctx.arc(ox + ovenW * 0.5, oy + ovenW * 0.45, ovenW * 0.5, Math.PI, 0);
      ctx.lineTo(ox + ovenW, floorY);
      ctx.closePath();
      ctx.fill();

      // Glowing hearth opening
      const glow = 0.72 + Math.sin(time * 4.2 + seed) * 0.2;
      ctx.fillStyle = paletteRgba("cream", glow);
      ctx.beginPath();
      ctx.arc(ox + ovenW * 0.5, floorY - 14, ovenW * 0.24, Math.PI, 0);
      ctx.lineTo(ox + ovenW * 0.74, floorY - 6);
      ctx.lineTo(ox + ovenW * 0.26, floorY - 6);
      ctx.closePath();
      ctx.fill();

      // Bakery counter & bread loaves / simit
      if (innerW >= 150) {
        const cx = ox + ovenW + 24;
        const cw = Math.min(96, innerW - ovenW - 44);
        ctx.fillStyle = PALETTE.taupe;
        ctx.strokeStyle = PALETTE.graphite;
        ctx.lineWidth = 1.5;
        ctx.fillRect(cx, floorY - 30, cw, 30);
        ctx.strokeRect(cx, floorY - 30, cw, 30);
        // Loaves on counter
        ctx.fillStyle = PALETTE.slate;
        for (let i = 0; i < 3; i++) {
          ctx.beginPath();
          ctx.ellipse(cx + 18 + i * 24, floorY - 34, 9, 5, 0, Math.PI, 0);
          ctx.fill();
        }
      }
      break;
    }

    case "stairwell": {
      // Diagonal architectural staircase silhouette & handrail
      const steps = 6;
      const stairW = Math.min(130, innerW * 0.55);
      const stairH = Math.min(100, z.height * 0.68);
      const sx = innerX + 20;
      const stepW = stairW / steps;
      const stepH = stairH / steps;

      ctx.fillStyle = paletteRgba("taupe", 0.75);
      ctx.beginPath();
      ctx.moveTo(sx, floorY);
      for (let i = 0; i < steps; i++) {
        const px = sx + i * stepW;
        const py = floorY - (i + 1) * stepH;
        ctx.lineTo(px, py);
        ctx.lineTo(px + stepW, py);
      }
      ctx.lineTo(sx + stairW, floorY);
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = PALETTE.graphite;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(sx, floorY - 22);
      ctx.lineTo(sx + stairW, floorY - stairH - 22);
      ctx.stroke();

      // Balusters
      ctx.lineWidth = 1;
      for (let i = 0; i <= steps; i++) {
        const bx = sx + i * stepW;
        const by = floorY - i * stepH;
        ctx.beginPath();
        ctx.moveTo(bx, by);
        ctx.lineTo(bx, by - 22);
        ctx.stroke();
      }
      break;
    }

    case "greenhouse": {
      // Botanical glass mullions across back wall
      ctx.strokeStyle = paletteRgba("slate", 0.45);
      ctx.lineWidth = 1.2;
      for (let gx = innerX + 28; gx < z.x + z.width - 20; gx += 34) {
        ctx.beginPath();
        ctx.moveTo(gx, z.y + 10);
        ctx.lineTo(gx, floorY);
        ctx.stroke();
      }
      // Potted plants silhouettes along floor
      const potCount = Math.max(2, Math.min(5, Math.floor(innerW / 70)));
      for (let i = 0; i < potCount; i++) {
        const px = innerX + 28 + i * (innerW / potCount);
        // Pot
        ctx.fillStyle = PALETTE.graphite;
        ctx.beginPath();
        ctx.moveTo(px - 9, floorY - 16);
        ctx.lineTo(px + 9, floorY - 16);
        ctx.lineTo(px + 6, floorY);
        ctx.lineTo(px - 6, floorY);
        ctx.closePath();
        ctx.fill();
        // Leaves
        ctx.fillStyle = PALETTE.slate;
        for (let l = -1; l <= 1; l++) {
          ctx.beginPath();
          ctx.ellipse(px + l * 8, floorY - 24 - (1 - Math.abs(l)) * 6, 5, 11, l * 0.45, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      break;
    }

    case "workshop": {
      // Workbench + pinned lantern blueprint schematic
      const benchW = Math.min(110, innerW * 0.48);
      const bx = innerX + 20;
      ctx.fillStyle = PALETTE.graphite;
      ctx.fillRect(bx, floorY - 30, benchW, 6);
      ctx.fillRect(bx + 6, floorY - 24, 5, 24);
      ctx.fillRect(bx + benchW - 11, floorY - 24, 5, 24);

      // Pinned lantern blueprint on wall
      const bpX = bx + 14;
      const bpY = z.y + 24;
      ctx.fillStyle = PALETTE.graphite;
      ctx.fillRect(bpX, bpY, 54, 38);
      ctx.strokeStyle = PALETTE.cream;
      ctx.lineWidth = 1;
      ctx.strokeRect(bpX + 4, bpY + 4, 46, 30);
      // Tiny lantern schematic circle + crosshairs
      ctx.beginPath();
      ctx.arc(bpX + 27, bpY + 19, 8, 0, Math.PI * 2);
      ctx.moveTo(bpX + 16, bpY + 19);
      ctx.lineTo(bpX + 38, bpY + 19);
      ctx.moveTo(bpX + 27, bpY + 8);
      ctx.lineTo(bpX + 27, bpY + 30);
      ctx.stroke();
      break;
    }

    case "teahouse": {
      // Samovar (semaver) on counter + low tabure stools
      const cx = innerX + 22;
      ctx.fillStyle = PALETTE.taupe;
      ctx.strokeStyle = PALETTE.graphite;
      ctx.lineWidth = 1.4;
      ctx.fillRect(cx, floorY - 28, 62, 28);
      ctx.strokeRect(cx, floorY - 28, 62, 28);

      // Samovar body
      const sx = cx + 22;
      const sy = floorY - 52;
      ctx.fillStyle = PALETTE.ink;
      ctx.beginPath();
      roundedRectPath(ctx, sx, sy, 18, 22, 5);
      ctx.fill();
      ctx.fillRect(sx + 6, sy - 6, 6, 6);

      // Subtle rising tea steam
      ctx.strokeStyle = paletteRgba("slate", 0.55);
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      for (let t = 0; t <= 1; t += 0.2) {
        const wx = sx + 9 + Math.sin(time * 2.6 + t * 5) * 3;
        const wy = sy - 8 - t * 18;
        if (t === 0) ctx.moveTo(wx, wy);
        else ctx.lineTo(wx, wy);
      }
      ctx.stroke();

      // Low Turkish stools (tabure)
      for (let i = 0; i < 2; i++) {
        const tx = cx + 82 + i * 32;
        if (tx + 18 < z.x + z.width - 20) {
          ctx.fillStyle = PALETTE.graphite;
          ctx.fillRect(tx, floorY - 14, 18, 4);
          ctx.fillRect(tx + 2, floorY - 10, 3, 10);
          ctx.fillRect(tx + 13, floorY - 10, 3, 10);
        }
      }
      break;
    }
  }
}

export function drawInteriorZones(
  ctx: CanvasRenderingContext2D,
  interiors: readonly InteriorZone[],
  cameraX: number,
  vw: number,
  time: number,
): void {
  for (const z of interiors) {
    if (z.x + z.width < cameraX - 180 || z.x > cameraX + vw + 180) continue;

    const seed = hashString(z.id);
    ctx.save();

    // Recessed warm monochrome interior wall
    ctx.fillStyle = z.theme === "greenhouse" ? PALETTE.cream : PALETTE.mist;
    ctx.fillRect(z.x, z.y, z.width, z.height);

    // Subtle vertical wallpaper / plaster stripes
    ctx.fillStyle = paletteRgba("taupe", 0.22);
    for (let sx = z.x + 16; sx < z.x + z.width - 12; sx += 24) {
      ctx.fillRect(sx, z.y + 8, 6, z.height - 12);
    }

    // Wainscoting / dado rail along lower third
    const dadoY = z.y + z.height - Math.min(44, z.height * 0.28);
    ctx.fillStyle = paletteRgba("taupe", 0.35);
    ctx.fillRect(z.x + 8, dadoY, z.width - 16, z.y + z.height - dadoY);
    ctx.strokeStyle = paletteRgba("graphite", 0.35);
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(z.x + 8, dadoY);
    ctx.lineTo(z.x + z.width - 8, dadoY);
    ctx.stroke();

    // Theme furniture & architectural props
    drawInteriorThemeProps(ctx, z, time, seed);

    // Hanging pendulum lamp(s)
    if (z.hasLamp !== false) {
      const lampCount = z.width >= 380 ? 2 : 1;
      for (let i = 0; i < lampCount; i++) {
        const lx = z.x + ((i + 1) / (lampCount + 1)) * z.width;
        drawPendulumLamp(ctx, lx, z.y + 8, z.height, time, seed + i * 1.7);
      }
    }

    // Outer structural frame with open doorway archways on left & right walls
    const wallT = 9;
    const doorH = Math.min(64, z.height * 0.5);
    ctx.fillStyle = PALETTE.graphite;
    // Top roof beam
    ctx.fillRect(z.x - 4, z.y, z.width + 8, wallT);
    // Left wall above doorway
    if (z.height > doorH + wallT) {
      ctx.fillRect(z.x, z.y + wallT, wallT, z.height - doorH - wallT);
    }
    // Right wall above doorway
    if (z.height > doorH + wallT) {
      ctx.fillRect(z.x + z.width - wallT, z.y + wallT, wallT, z.height - doorH - wallT);
    }
    // Crisp dark architectural trim outline
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 1.5;
    ctx.strokeRect(z.x - 4, z.y, z.width + 8, wallT);

    // Subtle interior doorway lintel caps
    ctx.fillStyle = PALETTE.ink;
    ctx.fillRect(z.x - 1, z.y + z.height - doorH - 3, wallT + 2, 4);
    ctx.fillRect(z.x + z.width - wallT - 1, z.y + z.height - doorH - 3, wallT + 2, 4);

    // Room label plaque
    if (z.label) {
      ctx.font = '700 9.5px "Inter", "Segoe UI", system-ui, sans-serif';
      const labelW = ctx.measureText(z.label.toUpperCase()).width + 14;
      const lx = z.x + 16;
      const ly = z.y + 14;
      ctx.fillStyle = paletteRgba("cream", 0.9);
      ctx.strokeStyle = PALETTE.graphite;
      ctx.lineWidth = 1;
      ctx.beginPath();
      roundedRectPath(ctx, lx, ly, labelW, 17, 4);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = PALETTE.ink;
      ctx.textAlign = "left";
      ctx.textBaseline = "middle";
      ctx.fillText(z.label.toUpperCase(), lx + 7, ly + 8.5);
    }

    ctx.restore();
  }
}

// ---------------------------------------------------------------------------
// 2. Street & Interior Floor Platforms
// ---------------------------------------------------------------------------

export function drawStreetAndInteriorPlatform(
  ctx: CanvasRenderingContext2D,
  p: Platform,
  time: number,
): void {
  const seed = hashString(p.id);
  ctx.save();

  if (p.kind === "street") {
    // Deep street foundation
    const grad = ctx.createLinearGradient(p.x, p.y, p.x, p.y + p.height);
    grad.addColorStop(0, PALETTE.graphite);
    grad.addColorStop(0.25, PALETTE.graphite);
    grad.addColorStop(1, PALETTE.ink);
    ctx.fillStyle = grad;
    ctx.fillRect(p.x, p.y, p.width, p.height);

    // Stone curb top strip
    ctx.fillStyle = PALETTE.taupe;
    ctx.fillRect(p.x, p.y, p.width, 10);
    ctx.fillStyle = PALETTE.mist;
    ctx.fillRect(p.x, p.y, p.width, 3);

    // Istanbul Arnavut kaldırımı cobblestone arches
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 1.2;
    const cobbleStep = 22;
    for (let cx = p.x + 11; cx < p.x + p.width - 8; cx += cobbleStep) {
      ctx.beginPath();
      ctx.arc(cx, p.y + 10, 9, Math.PI, 0);
      ctx.stroke();
    }
    // Second staggered row of cobblestones below curb
    ctx.strokeStyle = paletteRgba("taupe", 0.28);
    for (let cx = p.x + 22; cx < p.x + p.width - 10; cx += cobbleStep) {
      ctx.beginPath();
      ctx.arc(cx, p.y + 22, 8, Math.PI, 0);
      ctx.stroke();
    }

    // Top crisp line
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(p.x, p.y);
    ctx.lineTo(p.x + p.width, p.y);
    ctx.stroke();

    // Wrought-iron streetlamp & simit/tea props on wider street segments
    if (p.width >= 220) {
      const lampCount = Math.min(3, Math.floor(p.width / 260) + 1);
      for (let i = 0; i < lampCount; i++) {
        const lx = p.x + 70 + (i * (p.width - 140)) / Math.max(1, lampCount - 1 || 1);
        if (lx > p.x + p.width - 30) continue;
        const poleH = 88;
        // Post
        ctx.strokeStyle = PALETTE.ink;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(lx, p.y);
        ctx.lineTo(lx, p.y - poleH);
        ctx.stroke();
        // Curved bracket
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.moveTo(lx, p.y - poleH + 6);
        ctx.quadraticCurveTo(lx + 10, p.y - poleH - 8, lx + 18, p.y - poleH + 4);
        ctx.stroke();
        // Lantern glow
        const pulse = 0.78 + Math.sin(time * 2.1 + seed + i) * 0.16;
        ctx.fillStyle = paletteRgba("cream", 0.24 * pulse);
        ctx.beginPath();
        ctx.arc(lx + 18, p.y - poleH + 10, 22, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = PALETTE.cream;
        ctx.strokeStyle = PALETTE.ink;
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.arc(lx + 18, p.y - poleH + 10, 5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
    }

    if (p.width >= 320 && seed % 2 === 0) {
      // Minimalist street tea-stool silhouette
      const sx = p.x + p.width * 0.5;
      ctx.fillStyle = PALETTE.graphite;
      ctx.fillRect(sx - 10, p.y - 14, 20, 4);
      ctx.fillRect(sx - 8, p.y - 10, 3, 10);
      ctx.fillRect(sx + 5, p.y - 10, 3, 10);
    }
  } else {
    // interior_floor: warm wooden floorboards / checkered tile with baseboard trim
    ctx.fillStyle = PALETTE.graphite;
    ctx.fillRect(p.x, p.y, p.width, p.height);

    const deckH = Math.min(12, p.height);
    ctx.fillStyle = PALETTE.taupe;
    ctx.fillRect(p.x, p.y, p.width, deckH);

    // Floorboard highlight & plank joints
    ctx.fillStyle = PALETTE.cream;
    ctx.fillRect(p.x, p.y, p.width, 2.5);

    ctx.strokeStyle = PALETTE.graphite;
    ctx.lineWidth = 1;
    for (let px = p.x + 26; px < p.x + p.width; px += 28) {
      ctx.beginPath();
      ctx.moveTo(px, p.y + 2);
      ctx.lineTo(px, p.y + deckH);
      ctx.stroke();
    }

    // Subtle timber joists below
    ctx.fillStyle = PALETTE.ink;
    ctx.fillRect(p.x, p.y + deckH, p.width, 2);
    if (p.height > deckH + 4) {
      ctx.fillStyle = paletteRgba("ink", 0.35);
      for (let jx = p.x + 12; jx < p.x + p.width - 12; jx += 44) {
        ctx.fillRect(jx, p.y + deckH + 4, 8, Math.min(10, p.height - deckH - 4));
      }
    }

    // Crisp outer border
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 1.6;
    ctx.strokeRect(p.x, p.y, p.width, p.height);
  }

  ctx.restore();
}

// ---------------------------------------------------------------------------
// 3. Paw-Swipeable Obstacles
// ---------------------------------------------------------------------------

export function drawObstacles(
  ctx: CanvasRenderingContext2D,
  obstacles: readonly SwipableObstacle[],
  cameraX: number,
  vw: number,
  time: number,
): void {
  for (const obs of obstacles) {
    if (obs.x + obs.width < cameraX - 120 || obs.x > cameraX + vw + 120) continue;

    if (obs.broken) {
      // Brief fading debris splinters immediately after breaking
      if ((obs.hitTimer ?? 0) > 0) {
        ctx.save();
        const alpha = Math.max(0, Math.min(1, (obs.hitTimer ?? 0) / 0.22));
        ctx.globalAlpha = alpha;
        ctx.fillStyle = PALETTE.graphite;
        for (let i = 0; i < 4; i++) {
          const dx = obs.x + (i + 0.5) * (obs.width / 4);
          const dy = obs.y + obs.height - 6 - (1 - alpha) * 14;
          ctx.fillRect(dx - 5, dy, 10, 4);
        }
        ctx.restore();
      }
      continue;
    }

    const hitRatio = Math.max(0, Math.min(1, (obs.hitTimer ?? 0) / 0.22));
    const shakeX = hitRatio > 0 ? Math.sin(time * 95) * 4 * hitRatio : 0;
    const x = obs.x + shakeX;
    const y = obs.y;
    const w = obs.width;
    const h = obs.height;

    ctx.save();

    switch (obs.kind) {
      case "crate": {
        ctx.fillStyle = PALETTE.taupe;
        ctx.strokeStyle = PALETTE.ink;
        ctx.lineWidth = 2;
        ctx.fillRect(x, y, w, h);
        ctx.strokeRect(x, y, w, h);

        // Inner wood slats & diagonal brace
        ctx.strokeStyle = PALETTE.graphite;
        ctx.lineWidth = 1.6;
        ctx.strokeRect(x + 5, y + 5, w - 10, h - 10);
        ctx.beginPath();
        ctx.moveTo(x + 5, y + 5);
        ctx.lineTo(x + w - 5, y + h - 5);
        ctx.moveTo(x + w - 5, y + 5);
        ctx.lineTo(x + 5, y + h - 5);
        ctx.stroke();
        break;
      }

      case "box": {
        ctx.fillStyle = PALETTE.mist;
        ctx.strokeStyle = PALETTE.ink;
        ctx.lineWidth = 1.8;
        ctx.fillRect(x, y, w, h);
        ctx.strokeRect(x, y, w, h);
        // Center tape seam
        ctx.fillStyle = PALETTE.taupe;
        ctx.fillRect(x + w * 0.5 - 4, y, 8, h * 0.45);
        ctx.strokeStyle = PALETTE.graphite;
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(x, y + 7);
        ctx.lineTo(x + w, y + 7);
        ctx.stroke();
        break;
      }

      case "shutter": {
        ctx.fillStyle = PALETTE.graphite;
        ctx.strokeStyle = PALETTE.ink;
        ctx.lineWidth = 2;
        ctx.fillRect(x, y, w, h);
        ctx.strokeRect(x, y, w, h);
        // Horizontal louvre slats
        ctx.strokeStyle = PALETTE.taupe;
        ctx.lineWidth = 1.4;
        for (let sy = y + 8; sy < y + h - 4; sy += 8) {
          ctx.beginPath();
          ctx.moveTo(x + 4, sy);
          ctx.lineTo(x + w - 4, sy);
          ctx.stroke();
        }
        break;
      }

      case "grate": {
        ctx.fillStyle = paletteRgba("ink", 0.25);
        ctx.fillRect(x, y, w, h);
        ctx.strokeStyle = PALETTE.ink;
        ctx.lineWidth = 2.2;
        ctx.strokeRect(x, y, w, h);
        for (let gx = x + 8; gx < x + w - 4; gx += 9) {
          ctx.beginPath();
          ctx.moveTo(gx, y);
          ctx.lineTo(gx, y + h);
          ctx.stroke();
        }
        // Horizontal crossbar
        ctx.beginPath();
        ctx.moveTo(x, y + h * 0.5);
        ctx.lineTo(x + w, y + h * 0.5);
        ctx.stroke();
        break;
      }

      case "trashbin": {
        ctx.fillStyle = PALETTE.slate;
        ctx.strokeStyle = PALETTE.ink;
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        roundedRectPath(ctx, x + 2, y + 6, w - 4, h - 6, 4);
        ctx.fill();
        ctx.stroke();
        // Lid
        ctx.fillStyle = PALETTE.graphite;
        ctx.fillRect(x - 1, y, w + 2, 7);
        ctx.strokeRect(x - 1, y, w + 2, 7);
        // Vertical ribs
        ctx.strokeStyle = PALETTE.ink;
        ctx.lineWidth = 1.2;
        for (let rx = x + 9; rx < x + w - 6; rx += 8) {
          ctx.beginPath();
          ctx.moveTo(rx, y + 11);
          ctx.lineTo(rx, y + h - 4);
          ctx.stroke();
        }
        break;
      }
    }

    // Damage cracks based on hp / maxHp
    const dmgRatio = 1 - Math.max(0, obs.hp) / Math.max(1, obs.maxHp);
    if (dmgRatio > 0.05) {
      ctx.strokeStyle = PALETTE.ink;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(x + w * 0.25, y + h * 0.2);
      ctx.lineTo(x + w * 0.48, y + h * 0.46);
      ctx.lineTo(x + w * 0.36, y + h * 0.72);
      if (dmgRatio > 0.45) {
        ctx.moveTo(x + w * 0.75, y + h * 0.25);
        ctx.lineTo(x + w * 0.52, y + h * 0.52);
        ctx.lineTo(x + w * 0.7, y + h * 0.8);
      }
      ctx.stroke();
    }

    // Subtle claw-hint icon above intact obstacle
    const hintBob = Math.sin(time * 3.2 + obs.x * 0.05) * 1.8;
    const hx = x + w * 0.5;
    const hy = y - 12 + hintBob;
    ctx.strokeStyle = paletteRgba("ink", 0.55);
    ctx.lineWidth = 1.5;
    ctx.lineCap = "round";
    for (let c = -1; c <= 1; c++) {
      ctx.beginPath();
      ctx.moveTo(hx + c * 4 - 2, hy - 3);
      ctx.lineTo(hx + c * 4 + 2, hy + 3);
      ctx.stroke();
    }

    // Tiny HP pips when maxHp > 1 and damaged or intact
    const pips = Math.max(1, Math.min(5, Math.ceil(obs.maxHp)));
    const filledPips = Math.ceil(Math.max(0, obs.hp));
    const pipSpan = (pips - 1) * 7;
    for (let i = 0; i < pips; i++) {
      ctx.fillStyle = i < filledPips ? PALETTE.ink : PALETTE.cream;
      ctx.strokeStyle = PALETTE.ink;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(hx - pipSpan * 0.5 + i * 7, y + h - 6, 2.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    ctx.restore();
  }
}

// ---------------------------------------------------------------------------
// 4. Living Entities (Humans, Neighborhood Cats, Street Dogs)
// ---------------------------------------------------------------------------

function drawHumanNpc(ctx: CanvasRenderingContext2D, human: HumanNpc, time: number): void {
  const seed = hashString(human.id);
  const x = human.x;
  const y = human.y;
  const dir = human.facing;

  const isRunning = human.state === "chasing_pet";
  const isWalking = human.state === "approaching";
  const isPetting = human.state === "petting";
  const isSmoking = human.state === "smoking" && !human.comforted;
  const isSteaming = human.state === "steaming" && !human.comforted;
  const isTired = human.state === "tired";
  const isComforted = Boolean(human.comforted) || human.state === "comforted";

  const stride = isRunning
    ? Math.sin(time * 14 + seed) * 9
    : isWalking
      ? Math.sin(time * 7 + seed) * 5
      : 0;
  const bob = isRunning ? Math.abs(Math.sin(time * 14 + seed)) * -3 : 0;
  const crouchOffset = isPetting ? 13 : isTired ? 7 : human.seated ? 10 : 0;

  ctx.save();
  ctx.translate(x, y);

  // Soft ground shadow
  ctx.fillStyle = paletteRgba("ink", 0.16);
  ctx.beginPath();
  ctx.ellipse(0, 0, 14, 4, 0, 0, Math.PI * 2);
  ctx.fill();

  // Optional railing silhouette behind sad leaning smoker
  if (isSmoking) {
    ctx.strokeStyle = paletteRgba("graphite", 0.5);
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-18 * dir, 0);
    ctx.lineTo(-18 * dir, -34);
    ctx.moveTo(-28 * dir, -34);
    ctx.lineTo(10 * dir, -34);
    ctx.stroke();
  }

  // Legs
  ctx.strokeStyle = PALETTE.ink;
  ctx.lineWidth = 3.2;
  ctx.lineCap = "round";
  const hipY = -20 + crouchOffset + bob;
  ctx.beginPath();
  ctx.moveTo(-4, hipY);
  ctx.lineTo(-4 - stride, 0);
  ctx.moveTo(4, hipY);
  ctx.lineTo(4 + stride, 0);
  ctx.stroke();

  // Bauhaus coat / torso silhouette
  const torsoTopY = -44 + crouchOffset + bob;
  const leanX = isPetting ? dir * 7 : isSmoking ? -dir * 3 : isTired ? dir * 5 : 0;
  ctx.fillStyle = seed % 2 === 0 ? PALETTE.graphite : PALETTE.ink;
  ctx.strokeStyle = PALETTE.ink;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(-9 + leanX * 0.5, torsoTopY);
  ctx.lineTo(9 + leanX * 0.5, torsoTopY);
  ctx.lineTo(12, hipY + 4);
  ctx.lineTo(-12, hipY + 4);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Contrasting scarf around neck
  ctx.fillStyle = PALETTE.cream;
  ctx.strokeStyle = PALETTE.ink;
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  roundedRectPath(ctx, -8 + leanX * 0.6, torsoTopY - 2, 16, 6, 3);
  ctx.fill();
  ctx.stroke();
  // Scarf tail flutter
  const scarfWave = Math.sin(time * 4 + seed) * 2;
  ctx.beginPath();
  ctx.moveTo(-dir * 4 + leanX * 0.6, torsoTopY + 3);
  ctx.lineTo(-dir * 10 + scarfWave, torsoTopY + 13);
  ctx.lineTo(-dir * 5 + scarfWave, torsoTopY + 14);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Arms by mood/state
  ctx.strokeStyle = PALETTE.ink;
  ctx.lineWidth = 2.8;
  const shoulderX = leanX * 0.6;
  const shoulderY = torsoTopY + 6;
  if (isPetting) {
    const petBob = Math.sin(time * 9) * 3;
    ctx.beginPath();
    ctx.moveTo(shoulderX + dir * 4, shoulderY);
    ctx.lineTo(shoulderX + dir * 20, shoulderY + 11 + petBob);
    ctx.stroke();
  } else if (isRunning) {
    // Outstretched petting hands while chasing cat
    ctx.beginPath();
    ctx.moveTo(shoulderX + dir * 4, shoulderY);
    ctx.lineTo(shoulderX + dir * 20, shoulderY + 2 + Math.sin(time * 14) * 3);
    ctx.stroke();
  } else if (isSmoking) {
    // Hand holding tiny cigarette + rising smoke ribbon
    const handX = shoulderX + dir * 14;
    const handY = shoulderY + 5;
    ctx.beginPath();
    ctx.moveTo(shoulderX + dir * 3, shoulderY);
    ctx.lineTo(handX, handY);
    ctx.stroke();

    // Tiny cigarette
    ctx.strokeStyle = PALETTE.cream;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(handX, handY);
    ctx.lineTo(handX + dir * 7, handY - 1);
    ctx.stroke();
    // Glowing ember tip
    ctx.fillStyle = PALETTE.cream;
    ctx.beginPath();
    ctx.arc(handX + dir * 7.5, handY - 1, 1.8, 0, Math.PI * 2);
    ctx.fill();

    // Delicate rising cigarette smoke ribbon
    ctx.strokeStyle = paletteRgba("slate", 0.58);
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    for (let s = 0; s <= 1; s += 0.14) {
      const sx = handX + dir * 7.5 + Math.sin(time * 2.4 + s * 6 + seed) * (2.5 + s * 4);
      const sy = handY - 3 - s * 28;
      if (s === 0) ctx.moveTo(sx, sy);
      else ctx.lineTo(sx, sy);
    }
    ctx.stroke();
  } else if (human.state === "chatting") {
    const gest = Math.sin(time * 5.2 + seed) * 4;
    ctx.beginPath();
    ctx.moveTo(shoulderX + dir * 4, shoulderY);
    ctx.lineTo(shoulderX + dir * 14, shoulderY + 4 + gest);
    ctx.stroke();
  }

  // Head
  const headX = leanX;
  const headY = torsoTopY - 11;
  ctx.fillStyle = PALETTE.cream;
  ctx.strokeStyle = PALETTE.ink;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.arc(headX, headY, 8.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Minimalist Bauhaus hair/cap silhouette
  ctx.fillStyle = PALETTE.ink;
  ctx.beginPath();
  ctx.arc(headX, headY - 2, 8.6, Math.PI * 1.05, Math.PI * 1.95);
  ctx.closePath();
  ctx.fill();

  // Expressive eyes/brows by mood
  const eyeX = headX + dir * 3.5;
  ctx.strokeStyle = PALETTE.ink;
  ctx.fillStyle = PALETTE.ink;
  ctx.lineWidth = 1.4;
  if (isSteaming) {
    // Furrowed angry eyebrow + eye dot
    ctx.beginPath();
    ctx.moveTo(eyeX - 3 * dir, headY - 3.5);
    ctx.lineTo(eyeX + 2.5 * dir, headY - 1.5);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(eyeX, headY, 1.3, 0, Math.PI * 2);
    ctx.fill();

    // Rising curvy monochrome steam wisps from head!
    ctx.strokeStyle = paletteRgba("graphite", 0.65);
    ctx.lineWidth = 1.5;
    for (let w = -1; w <= 1; w += 2) {
      ctx.beginPath();
      for (let t = 0; t <= 1; t += 0.2) {
        const phase = (time * 1.8 + (w > 0 ? 0.5 : 0) + t) % 1;
        const wx = headX + w * 4 + Math.sin(time * 6 + t * 6 + w) * 2.6;
        const wy = headY - 10 - phase * 22;
        if (t === 0) ctx.moveTo(wx, wy);
        else ctx.lineTo(wx, wy);
      }
      ctx.stroke();
    }
  } else if (isComforted || isPetting) {
    // Warm happy curved eye ^
    ctx.beginPath();
    ctx.arc(eyeX, headY + 0.5, 2.2, Math.PI * 1.1, Math.PI * 1.9);
    ctx.stroke();
  } else {
    ctx.beginPath();
    ctx.arc(eyeX, headY - 0.5, 1.3, 0, Math.PI * 2);
    ctx.fill();
  }

  // Warm monochrome hearts when petting or comforted
  if (isPetting || isComforted) {
    const floatY = -64 + crouchOffset - ((time * 16 + seed) % 16);
    drawMonochromeHeart(
      ctx,
      headX + dir * 10,
      floatY,
      6.5,
      PALETTE.cream,
      PALETTE.ink,
    );
  }

  ctx.restore();

  // Speech bubble above human
  if (human.speechText) {
    drawSpeechBubble(
      ctx,
      x,
      y - 68 + crouchOffset,
      human.speechText,
      human.name,
    );
  }
}

function drawCatNpc(ctx: CanvasRenderingContext2D, npc: CatNpc, time: number): void {
  const dir = npc.facing;
  const anim = npc.animTime ?? time;
  const breath = Math.sin(anim * 2.6) * 0.8;

  const baseColor: Record<CoatStyle, string> = {
    tuxedo: PALETTE.ink,
    "calico-mono": PALETTE.mist,
    tabby: PALETTE.taupe,
    van: PALETTE.cream,
  };

  ctx.save();
  ctx.translate(npc.x, npc.y);
  ctx.scale(dir, 1);

  // Ground shadow
  ctx.fillStyle = paletteRgba("ink", 0.16);
  ctx.beginPath();
  ctx.ellipse(0, 0, 15, 4, 0, 0, Math.PI * 2);
  ctx.fill();

  // Gently swaying curled tail
  ctx.strokeStyle = PALETTE.ink;
  ctx.lineWidth = 3.2;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(-10, -7);
  ctx.quadraticCurveTo(-22, -12 + Math.sin(anim * 2.4) * 3, -17, -23 + Math.cos(anim * 2.4) * 2);
  ctx.stroke();

  // Sitting/lounging body
  ctx.fillStyle = baseColor[npc.coatStyle];
  ctx.strokeStyle = PALETTE.ink;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  if (npc.resting) {
    ctx.ellipse(0, -8 + breath * 0.4, 15, 8.5, 0, 0, Math.PI * 2);
  } else {
    ctx.ellipse(-2, -11 + breath * 0.5, 11, 10.5, -0.1, 0, Math.PI * 2);
  }
  ctx.fill();
  ctx.stroke();

  // Tabby / calico markings
  if (npc.coatStyle === "tabby") {
    ctx.strokeStyle = PALETTE.graphite;
    ctx.lineWidth = 1.5;
    for (let s = -4; s <= 4; s += 4) {
      ctx.beginPath();
      ctx.moveTo(s - 3, -16);
      ctx.lineTo(s - 1, -10);
      ctx.stroke();
    }
  } else if (npc.coatStyle === "tuxedo") {
    ctx.fillStyle = PALETTE.cream;
    ctx.beginPath();
    ctx.ellipse(4, -8, 4.5, 6, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Front paws
  ctx.fillStyle = PALETTE.cream;
  ctx.strokeStyle = PALETTE.ink;
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.ellipse(7, -2.5, 4, 2.5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Head + pointed ears
  const hx = npc.resting ? 10 : 6;
  const hy = npc.resting ? -15 + breath * 0.4 : -22 + breath * 0.5;
  ctx.fillStyle = baseColor[npc.coatStyle];
  ctx.beginPath();
  ctx.arc(hx, hy, 8, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Pointed ears
  ctx.beginPath();
  ctx.moveTo(hx - 6, hy - 5);
  ctx.lineTo(hx - 8, hy - 14);
  ctx.lineTo(hx - 1, hy - 7);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(hx + 1, hy - 7);
  ctx.lineTo(hx + 6, hy - 14);
  ctx.lineTo(hx + 7, hy - 5);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Eyes (blinking or happy meow)
  const isBlinking = Math.sin(anim * 1.4) > 0.96;
  ctx.strokeStyle = npc.coatStyle === "tuxedo" ? PALETTE.cream : PALETTE.ink;
  ctx.fillStyle = npc.coatStyle === "tuxedo" ? PALETTE.cream : PALETTE.ink;
  ctx.lineWidth = 1.3;
  if (isBlinking || (npc.meowTimer ?? 0) > 0) {
    ctx.beginPath();
    ctx.arc(hx + 3, hy - 1, 2, Math.PI * 1.1, Math.PI * 1.9);
    ctx.stroke();
  } else {
    ctx.beginPath();
    ctx.arc(hx + 3, hy - 1, 1.4, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();

  if ((npc.meowTimer ?? 0) > 0 && npc.speechText) {
    drawSpeechBubble(ctx, npc.x, npc.y - 36, npc.speechText, npc.name, 175);
  }
}

function drawDogNpc(ctx: CanvasRenderingContext2D, dog: DogNpc, time: number): void {
  const dir = dog.facing;
  const isChasing = dog.state === "chasing";
  const isPatrol = dog.state === "patrol";
  const isBarkingBelow = dog.state === "barking_below";
  const isStunned = dog.state === "stunned";

  const speedPhase = isChasing ? time * 17 : isPatrol ? time * 8 : time * 4;
  const legSwing = isChasing ? 10 : isPatrol ? 6 : 0;
  const bodyHop = isChasing ? Math.abs(Math.sin(speedPhase)) * -4 : 0;

  ctx.save();
  ctx.translate(dog.x, dog.y);
  ctx.scale(dir, 1);

  // Ground shadow
  ctx.fillStyle = paletteRgba("ink", 0.2);
  ctx.beginPath();
  ctx.ellipse(0, 0, 22, 5, 0, 0, Math.PI * 2);
  ctx.fill();

  // 4-leg animated run / patrol / planted cycle
  ctx.strokeStyle = PALETTE.ink;
  ctx.lineWidth = 3.4;
  ctx.lineCap = "round";
  const frontSwing = Math.sin(speedPhase) * legSwing;
  const backSwing = Math.sin(speedPhase + Math.PI) * legSwing;
  const legTopY = -14 + bodyHop;

  // Back legs
  ctx.beginPath();
  ctx.moveTo(-12, legTopY);
  ctx.lineTo(-14 + backSwing, 0);
  ctx.moveTo(-8, legTopY);
  ctx.lineTo(-10 - backSwing * 0.7, 0);
  // Front legs
  ctx.moveTo(10, legTopY);
  ctx.lineTo(12 + frontSwing, 0);
  ctx.moveTo(14, legTopY);
  ctx.lineTo(15 - frontSwing * 0.7, 0);
  ctx.stroke();

  // Tail (tense upright when chasing/barking, wagging otherwise)
  const tailWag = Math.sin(time * (isChasing ? 18 : 7)) * 4;
  ctx.strokeStyle = PALETTE.ink;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(-17, -21 + bodyHop);
  ctx.quadraticCurveTo(-24, -29 + bodyHop, -22 + tailWag * 0.4, -34 + bodyHop);
  ctx.stroke();

  // Torso
  ctx.fillStyle = PALETTE.graphite;
  ctx.strokeStyle = PALETTE.ink;
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.ellipse(0, -19 + bodyHop, 18, 10, isBarkingBelow ? -0.25 : 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Contrasting chest patch
  ctx.fillStyle = PALETTE.taupe;
  ctx.beginPath();
  ctx.ellipse(10, -17 + bodyHop, 7, 6, 0.2, 0, Math.PI * 2);
  ctx.fill();

  // Head & muzzle (tilted upward when barking_below!)
  ctx.save();
  ctx.translate(17, -27 + bodyHop);
  if (isBarkingBelow) {
    ctx.rotate(-0.55);
  } else if (isStunned) {
    ctx.rotate(0.25);
  }

  // Cranium
  ctx.fillStyle = PALETTE.graphite;
  ctx.strokeStyle = PALETTE.ink;
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.arc(0, 0, 8.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Snout / muzzle
  ctx.fillStyle = PALETTE.taupe;
  ctx.beginPath();
  roundedRectPath(ctx, 4, -3, 11, 7, 3);
  ctx.fill();
  ctx.stroke();

  // Nose
  ctx.fillStyle = PALETTE.ink;
  ctx.beginPath();
  ctx.arc(14, -1, 2.2, 0, Math.PI * 2);
  ctx.fill();

  // Expressive floppy/alert ear
  ctx.fillStyle = PALETTE.ink;
  ctx.beginPath();
  if (isChasing || isBarkingBelow) {
    ctx.moveTo(-3, -6);
    ctx.lineTo(-7, -15);
    ctx.lineTo(2, -8);
  } else {
    ctx.moveTo(-4, -5);
    ctx.lineTo(-9, 3);
    ctx.lineTo(-1, 1);
  }
  ctx.closePath();
  ctx.fill();

  // Eye
  ctx.fillStyle = PALETTE.cream;
  ctx.beginPath();
  ctx.arc(3, -3, 1.8, 0, Math.PI * 2);
  ctx.fill();

  // Barking open mouth + sound arcs
  if (isChasing || isBarkingBelow || (dog.barkTimer ?? 0) > 0.25) {
    ctx.fillStyle = PALETTE.ink;
    ctx.beginPath();
    ctx.ellipse(10, 4, 4, 2.6, 0.2, 0, Math.PI * 2);
    ctx.fill();

    // Radiating monochrome bark arcs
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 1.5;
    for (let r = 0; r < 2; r++) {
      const rad = 8 + r * 6 + ((time * 24) % 4);
      ctx.beginPath();
      ctx.arc(15, 0, rad, -0.55, 0.55);
      ctx.stroke();
    }
  }

  ctx.restore();
  ctx.restore();

  // World-space overlays (not flipped by facing)
  if (isStunned) {
    // Orbiting monochrome dizzy stars ✦ above stunned dog
    ctx.save();
    ctx.fillStyle = PALETTE.ink;
    ctx.font = '700 11px "Inter", "Segoe UI", system-ui, sans-serif';
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    for (let i = 0; i < 3; i++) {
      const ang = time * 5 + (i * Math.PI * 2) / 3;
      const sx = dog.x + Math.cos(ang) * 14;
      const sy = dog.y - 44 + Math.sin(ang) * 4;
      ctx.fillText("✦", sx, sy);
    }
    ctx.restore();
  } else if (isBarkingBelow || isChasing) {
    // Crisp exclamation + HAV! callout
    ctx.save();
    ctx.font = '800 10.5px "Inter", "Segoe UI", system-ui, sans-serif';
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    const label = isBarkingBelow ? "! HAV! HAV!" : "! HAV!";
    const labelW = ctx.measureText(label).width + 12;
    const lx = dog.x + dir * 10 - labelW * 0.5;
    const ly = dog.y - 54 + Math.sin(time * 16) * 1.5;

    ctx.fillStyle = PALETTE.ink;
    ctx.beginPath();
    roundedRectPath(ctx, lx, ly, labelW, 18, 5);
    ctx.fill();
    ctx.fillStyle = PALETTE.cream;
    ctx.fillText(label, lx + labelW * 0.5, ly + 9);
    ctx.restore();
  }
}

export interface DrawLivingEntitiesParams {
  humans?: readonly HumanNpc[];
  dogs?: readonly DogNpc[];
  catNpcs?: readonly CatNpc[];
  conversations?: readonly NpcConversation[];
  cameraX: number;
  vw: number;
  time: number;
}

export function drawLivingEntities(
  ctx: CanvasRenderingContext2D,
  params: DrawLivingEntitiesParams,
): void {
  const { humans = [], dogs = [], catNpcs = [], conversations = [], cameraX, vw, time } = params;

  const humanMap = new Map<string, HumanNpc>();

  // 1. Humans
  for (const human of humans) {
    humanMap.set(human.id, human);
    if (human.x < cameraX - 180 || human.x > cameraX + vw + 180) continue;
    drawHumanNpc(ctx, human, time);
  }

  // Fallback overheard conversation bubble if speakerId is not attached to a visible HumanNpc
  for (const conv of conversations) {
    if (!conv.active || conv.completed) continue;
    const idx = conv.currentIndex ?? 0;
    const line = conv.lines[idx];
    if (!line) continue;
    if (line.speakerId && humanMap.has(line.speakerId)) continue;
    if (conv.triggerX < cameraX - 200 || conv.triggerX > cameraX + vw + 200) continue;
    drawSpeechBubble(
      ctx,
      conv.triggerX,
      (conv.triggerY ?? 460) - 66,
      line.text,
      line.speakerName,
      240,
    );
  }

  // 2. Neighborhood Cats
  for (const npc of catNpcs) {
    if (npc.x < cameraX - 120 || npc.x > cameraX + vw + 120) continue;
    drawCatNpc(ctx, npc, time);
  }

  // 3. Street Dogs
  for (const dog of dogs) {
    if (dog.x < cameraX - 160 || dog.x > cameraX + vw + 160) continue;
    drawDogNpc(ctx, dog, time);
  }
}
