import * as THREE from "three";

export interface AssecCardOptions {
  memberName?: string;
  roleLabel?: string;
  orgLabel?: string;
}

export interface AssecCardModelResult {
  group: THREE.Group;
  dispose: () => void;
}

const CARD_WIDTH = 3.42;
const CARD_HEIGHT = 2.16;
const CARD_DEPTH = 0.06;
const CORNER_RADIUS = 0.14;

function createRoundedRectShape(width: number, height: number, radius: number): THREE.Shape {
  const shape = new THREE.Shape();
  const x = -width / 2;
  const y = -height / 2;

  shape.moveTo(x + radius, y);
  shape.lineTo(x + width - radius, y);
  shape.quadraticCurveTo(x + width, y, x + width, y + radius);
  shape.lineTo(x + width, y + height - radius);
  shape.quadraticCurveTo(x + width, y + height, x + width - radius, y + height);
  shape.lineTo(x + radius, y + height);
  shape.quadraticCurveTo(x, y + height, x, y + height - radius);
  shape.lineTo(x, y + radius);
  shape.quadraticCurveTo(x, y, x + radius, y);

  return shape;
}

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function drawFrontCanvas(
  canvas: HTMLCanvasElement,
  opts: Required<AssecCardOptions>,
  logoImg: HTMLImageElement | null
) {
  const w = canvas.width;
  const h = canvas.height;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  // Clip inteiro com cantos arredondados suaves
  ctx.clearRect(0, 0, w, h);
  drawRoundedRectPath(ctx, 0, 0, w, h, 38);
  ctx.clip();

  // Fundo azul-marinho institucional em gradiente
  const bg = ctx.createLinearGradient(0, 0, w, h);
  bg.addColorStop(0, "#051322");
  bg.addColorStop(0.55, "#071A2D");
  bg.addColorStop(1, "#0E2B47");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Halo sutil dourado atrás do topo direito
  const glow = ctx.createRadialGradient(w * 0.85, h * 0.18, 20, w * 0.85, h * 0.18, 360);
  glow.addColorStop(0, "rgba(212, 175, 55, 0.18)");
  glow.addColorStop(1, "rgba(212, 175, 55, 0)");
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, w, h);

  // Linhas diagonais sutis de segurança (guilhoche minimalista)
  ctx.strokeStyle = "rgba(212, 175, 55, 0.06)";
  ctx.lineWidth = 1.5;
  for (let i = -h; i < w + h; i += 34) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + h * 0.55, h);
    ctx.stroke();
  }

  // Filete dourado interno
  ctx.strokeStyle = "rgba(212, 175, 55, 0.45)";
  ctx.lineWidth = 3;
  drawRoundedRectPath(ctx, 22, 22, w - 44, h - 44, 24);
  ctx.stroke();

  // Logo ASSEC ou monograma fallback no topo esquerdo
  if (logoImg && logoImg.complete && logoImg.naturalWidth > 0) {
    ctx.drawImage(logoImg, 54, 46, 94, 94);
  } else {
    ctx.fillStyle = "rgba(212, 175, 55, 0.16)";
    drawRoundedRectPath(ctx, 54, 46, 94, 94, 18);
    ctx.fill();
    ctx.strokeStyle = "#D4AF37";
    ctx.lineWidth = 2.5;
    ctx.stroke();
    ctx.fillStyle = "#D4AF37";
    ctx.font = "bold 28px Georgia, serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("ASSEC", 101, 93);
    ctx.textAlign = "left";
    ctx.textBaseline = "alphabetic";
  }

  // Cabeçalho institucional
  ctx.fillStyle = "#FFFFFF";
  ctx.font = "bold 44px Georgia, serif";
  ctx.fillText("ASSEC", 170, 88);

  ctx.fillStyle = "#D4AF37";
  ctx.font = "bold 17px system-ui, -apple-system, sans-serif";
  ctx.fillText("ASSOCIAÇÃO DOS SERVIDORES DA SEGURANÇA DO CEARÁ", 170, 118);

  // Selo superior direito
  ctx.fillStyle = "rgba(212, 175, 55, 0.16)";
  drawRoundedRectPath(ctx, w - 335, 52, 278, 44, 22);
  ctx.fill();
  ctx.strokeStyle = "rgba(212, 175, 55, 0.5)";
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.fillStyle = "#F0C75E";
  ctx.font = "bold 14px system-ui, -apple-system, sans-serif";
  ctx.fillText("CARTEIRA FUNCIONAL DIGITAL", w - 310, 79);

  // Chip metálico EMV desenhado no canvas (complementa o relevo 3D)
  const chipX = 62;
  const chipY = 198;
  const chipW = 112;
  const chipH = 82;
  const chipGrad = ctx.createLinearGradient(chipX, chipY, chipX + chipW, chipY + chipH);
  chipGrad.addColorStop(0, "#F3D977");
  chipGrad.addColorStop(0.5, "#D4AF37");
  chipGrad.addColorStop(1, "#9E7C16");
  ctx.fillStyle = chipGrad;
  drawRoundedRectPath(ctx, chipX, chipY, chipW, chipH, 12);
  ctx.fill();
  ctx.strokeStyle = "rgba(7, 26, 45, 0.55)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(chipX + 36, chipY);
  ctx.lineTo(chipX + 36, chipY + chipH);
  ctx.moveTo(chipX + 76, chipY);
  ctx.lineTo(chipX + 76, chipY + chipH);
  ctx.moveTo(chipX, chipY + 28);
  ctx.lineTo(chipX + chipW, chipY + 28);
  ctx.moveTo(chipX, chipY + 54);
  ctx.lineTo(chipX + chipW, chipY + 54);
  ctx.stroke();

  // Símbolo de aproximação / contactless discreto ao lado do chip
  ctx.strokeStyle = "rgba(255, 255, 255, 0.45)";
  ctx.lineWidth = 3;
  for (let r = 10; r <= 26; r += 8) {
    ctx.beginPath();
    ctx.arc(chipX + chipW + 24, chipY + chipH / 2, r, -0.55, 0.55);
    ctx.stroke();
  }

  // Dados principais do associado
  ctx.fillStyle = "rgba(255, 255, 255, 0.62)";
  ctx.font = "bold 15px system-ui, -apple-system, sans-serif";
  ctx.fillText("TITULAR IDENTIFICADO", 62, 344);

  ctx.fillStyle = "#FFFFFF";
  ctx.font = "bold 36px system-ui, -apple-system, sans-serif";
  ctx.fillText(opts.memberName, 62, 388);

  ctx.fillStyle = "#D4AF37";
  ctx.font = "bold 20px system-ui, -apple-system, sans-serif";
  ctx.fillText(opts.roleLabel, 62, 424);

  ctx.fillStyle = "rgba(255, 255, 255, 0.72)";
  ctx.font = "600 17px system-ui, -apple-system, sans-serif";
  ctx.fillText(opts.orgLabel, 62, 460);

  // Barra de rodapé da frente
  ctx.strokeStyle = "rgba(255, 255, 255, 0.14)";
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(56, 514);
  ctx.lineTo(w - 56, 514);
  ctx.stroke();

  // Status Ativo
  ctx.fillStyle = "#34D399";
  ctx.beginPath();
  ctx.arc(70, 560, 7, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = "#A7F3D0";
  ctx.font = "bold 18px system-ui, -apple-system, sans-serif";
  ctx.fillText("SITUAÇÃO: ATIVO", 88, 566);

  // Plantão Jurídico 24h
  ctx.fillStyle = "#F0C75E";
  ctx.font = "bold 18px system-ui, -apple-system, sans-serif";
  ctx.textAlign = "right";
  ctx.fillText("PLANTÃO JURÍDICO 24H", w - 62, 566);
  ctx.textAlign = "left";
}

function drawQrMatrix(ctx: CanvasRenderingContext2D, x: number, y: number, size: number) {
  const cells = 21;
  const cell = size / cells;

  // Matriz determinística simulando um QR Code nítido e autêntico
  const isFinder = (r: number, c: number) => {
    const inTopLeft = r < 7 && c < 7;
    const inTopRight = r < 7 && c >= cells - 7;
    const inBottomLeft = r >= cells - 7 && c < 7;
    return inTopLeft || inTopRight || inBottomLeft;
  };

  const drawFinder = (fr: number, fc: number) => {
    ctx.fillStyle = "#071A2D";
    ctx.fillRect(x + fc * cell, y + fr * cell, 7 * cell, 7 * cell);
    ctx.fillStyle = "#FFFFFF";
    ctx.fillRect(x + (fc + 1) * cell, y + (fr + 1) * cell, 5 * cell, 5 * cell);
    ctx.fillStyle = "#071A2D";
    ctx.fillRect(x + (fc + 2) * cell, y + (fr + 2) * cell, 3 * cell, 3 * cell);
  };

  drawFinder(0, 0);
  drawFinder(0, cells - 7);
  drawFinder(cells - 7, 0);

  ctx.fillStyle = "#071A2D";
  for (let r = 0; r < cells; r++) {
    for (let c = 0; c < cells; c++) {
      if (isFinder(r, c)) continue;
      // Área central para micro brasão dourado
      if (r >= 8 && r <= 12 && c >= 8 && c <= 12) continue;
      const hash = (r * 37 + c * 17 + r * c * 13) % 11;
      if (hash < 5 || ((r === 6 || c === 6) && (r + c) % 2 === 0)) {
        ctx.fillRect(x + c * cell, y + r * cell, Math.ceil(cell), Math.ceil(cell));
      }
    }
  }

  // Centro dourado ASSEC no QR Code
  ctx.fillStyle = "#D4AF37";
  drawRoundedRectPath(ctx, x + 8.3 * cell, y + 8.3 * cell, 4.4 * cell, 4.4 * cell, 6);
  ctx.fill();
  ctx.fillStyle = "#071A2D";
  ctx.font = "bold 13px Georgia, serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("ASSEC", x + size / 2, y + size / 2 + 1);
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
}

function drawBackCanvas(canvas: HTMLCanvasElement) {
  const w = canvas.width;
  const h = canvas.height;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  ctx.clearRect(0, 0, w, h);
  drawRoundedRectPath(ctx, 0, 0, w, h, 38);
  ctx.clip();

  // Fundo navy profundo
  const bg = ctx.createLinearGradient(0, 0, w, h);
  bg.addColorStop(0, "#040F1C");
  bg.addColorStop(0.5, "#061526");
  bg.addColorStop(1, "#0B223B");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Tarja superior institucional / magnética
  ctx.fillStyle = "#020912";
  ctx.fillRect(0, 48, w, 74);
  ctx.fillStyle = "rgba(212, 175, 55, 0.7)";
  ctx.fillRect(0, 48, w, 4);
  ctx.fillRect(0, 118, w, 4);

  // Moldura externa sutil
  ctx.strokeStyle = "rgba(212, 175, 55, 0.35)";
  ctx.lineWidth = 2.5;
  drawRoundedRectPath(ctx, 22, 22, w - 44, h - 44, 24);
  ctx.stroke();

  // QR Code à esquerda em moldura branca
  const qrBoxSize = 268;
  const qrBoxX = 68;
  const qrBoxY = 178;
  ctx.fillStyle = "#FFFFFF";
  drawRoundedRectPath(ctx, qrBoxX, qrBoxY, qrBoxSize, qrBoxSize, 22);
  ctx.fill();
  drawQrMatrix(ctx, qrBoxX + 24, qrBoxY + 24, qrBoxSize - 48);

  // Bloco informativo à direita
  const infoX = 384;
  ctx.fillStyle = "#D4AF37";
  ctx.font = "bold 20px system-ui, -apple-system, sans-serif";
  ctx.fillText("VALIDAÇÃO OFICIAL ONLINE", infoX, 214);

  ctx.fillStyle = "#FFFFFF";
  ctx.font = "bold 28px Georgia, serif";
  ctx.fillText("Autenticidade Instantânea", infoX, 260);

  ctx.fillStyle = "rgba(255, 255, 255, 0.78)";
  ctx.font = "20px system-ui, -apple-system, sans-serif";
  ctx.fillText("Aponte a câmera do celular para o QR Code", infoX, 308);
  ctx.fillText("ao lado para confirmar a validade e a situação", infoX, 338);
  ctx.fillText("cadastral do associado em tempo real.", infoX, 368);

  // Pill de URL de validação
  ctx.fillStyle = "rgba(212, 175, 55, 0.14)";
  drawRoundedRectPath(ctx, infoX, 400, 460, 48, 12);
  ctx.fill();
  ctx.strokeStyle = "rgba(212, 175, 55, 0.45)";
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.fillStyle = "#F0C75E";
  ctx.font = "bold 19px monospace";
  ctx.fillText("assecce.com.br/validar-carteira", infoX + 24, 431);

  // Rodapé legal LGPD
  ctx.strokeStyle = "rgba(255, 255, 255, 0.14)";
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(56, 514);
  ctx.lineTo(w - 56, 514);
  ctx.stroke();

  ctx.fillStyle = "rgba(255, 255, 255, 0.68)";
  ctx.font = "600 17px system-ui, -apple-system, sans-serif";
  ctx.fillText("Documento digital exclusivo para associados ativos • LGPD", 68, 564);

  ctx.fillStyle = "#D4AF37";
  ctx.font = "bold 16px system-ui, -apple-system, sans-serif";
  ctx.textAlign = "right";
  ctx.fillText("ASSEC CEARÁ", w - 68, 564);
  ctx.textAlign = "left";
}

/**
 * Builds the procedural 3D ASSEC digital ID card (ISO 7810 ID-1 proportions)
 * without external mesh assets, exposing pivot rigging and full cleanup.
 */
export function createAssecCardModel(options: AssecCardOptions = {}): AssecCardModelResult {
  const resolved: Required<AssecCardOptions> = {
    memberName: options.memberName ?? "SERVIDOR ASSOCIADO",
    roleLabel: options.roleLabel ?? "SEGURANÇA PÚBLICA • CE",
    orgLabel: options.orgLabel ?? "PMCE / PCCE / PPCE / CBMCE / PEFOCE",
  };

  const group = new THREE.Group();
  group.name = "AssecDigitalCard";

  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const textures: THREE.Texture[] = [];

  // 1. Corpo / borda metálica dourada (ExtrudeGeometry com bevel fino)
  const cardShape = createRoundedRectShape(CARD_WIDTH, CARD_HEIGHT, CORNER_RADIUS);
  const bodyGeo = new THREE.ExtrudeGeometry(cardShape, {
    depth: CARD_DEPTH,
    bevelEnabled: true,
    bevelThickness: 0.015,
    bevelSize: 0.015,
    bevelSegments: 4,
    curveSegments: 16,
  });
  bodyGeo.translate(0, 0, -CARD_DEPTH / 2);
  geometries.push(bodyGeo);

  const goldEdgeMat = new THREE.MeshStandardMaterial({
    color: 0xd4af37,
    metalness: 0.82,
    roughness: 0.26,
  });
  materials.push(goldEdgeMat);

  const bodyMesh = new THREE.Mesh(bodyGeo, goldEdgeMat);
  group.add(bodyMesh);

  // 2. Face frontal (CanvasTexture 1024x648)
  const frontCanvas = document.createElement("canvas");
  frontCanvas.width = 1024;
  frontCanvas.height = 648;
  drawFrontCanvas(frontCanvas, resolved, null);

  const frontTex = new THREE.CanvasTexture(frontCanvas);
  frontTex.colorSpace = THREE.SRGBColorSpace;
  frontTex.anisotropy = 4;
  textures.push(frontTex);

  const faceShape = createRoundedRectShape(CARD_WIDTH - 0.02, CARD_HEIGHT - 0.02, CORNER_RADIUS - 0.01);
  const faceGeo = new THREE.ShapeGeometry(faceShape, 16);
  // Normaliza UVs de ShapeGeometry para [0..1]
  const posAttr = faceGeo.attributes.position;
  const uvs = new Float32Array(posAttr.count * 2);
  for (let i = 0; i < posAttr.count; i++) {
    const px = posAttr.getX(i);
    const py = posAttr.getY(i);
    uvs[i * 2] = (px + (CARD_WIDTH - 0.02) / 2) / (CARD_WIDTH - 0.02);
    uvs[i * 2 + 1] = (py + (CARD_HEIGHT - 0.02) / 2) / (CARD_HEIGHT - 0.02);
  }
  faceGeo.setAttribute("uv", new THREE.BufferAttribute(uvs, 2));
  geometries.push(faceGeo);

  const frontMat = new THREE.MeshStandardMaterial({
    map: frontTex,
    roughness: 0.38,
    metalness: 0.14,
  });
  materials.push(frontMat);

  const frontMesh = new THREE.Mesh(faceGeo, frontMat);
  frontMesh.position.z = 0.048;
  group.add(frontMesh);

  // Chip 3D metálico sutil em relevo sobre a frente
  const chipShape = createRoundedRectShape(0.37, 0.27, 0.04);
  const chipGeo = new THREE.ExtrudeGeometry(chipShape, {
    depth: 0.008,
    bevelEnabled: true,
    bevelThickness: 0.004,
    bevelSize: 0.004,
    bevelSegments: 2,
  });
  geometries.push(chipGeo);

  const chipMat = new THREE.MeshStandardMaterial({
    color: 0xe3c35a,
    metalness: 0.88,
    roughness: 0.22,
  });
  materials.push(chipMat);

  const chipMesh = new THREE.Mesh(chipGeo, chipMat);
  // Alinha sobre o retângulo desenhado no canvas frontal (x≈62..174 de 1024, y≈198..280 de 648)
  chipMesh.position.set(-1.31, 0.28, 0.047);
  group.add(chipMesh);

  // 3. Verso com QR Code de validação (CanvasTexture 1024x648)
  const backCanvas = document.createElement("canvas");
  backCanvas.width = 1024;
  backCanvas.height = 648;
  drawBackCanvas(backCanvas);

  const backTex = new THREE.CanvasTexture(backCanvas);
  backTex.colorSpace = THREE.SRGBColorSpace;
  backTex.anisotropy = 4;
  textures.push(backTex);

  const backMat = new THREE.MeshStandardMaterial({
    map: backTex,
    roughness: 0.42,
    metalness: 0.12,
  });
  materials.push(backMat);

  const backMesh = new THREE.Mesh(faceGeo, backMat);
  backMesh.position.z = -0.048;
  backMesh.rotation.y = Math.PI;
  group.add(backMesh);

  // Carrega o brasão oficial de forma assíncrona e atualiza a textura frontal
  let disposed = false;
  const logoImage = new window.Image();
  logoImage.src = "/logo-transparent.webp";
  logoImage.onload = () => {
    if (disposed) return;
    drawFrontCanvas(frontCanvas, resolved, logoImage);
    frontTex.needsUpdate = true;
  };

  group.userData.rig = {
    cardPivot: group,
  };

  return {
    group,
    dispose: () => {
      disposed = true;
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
      textures.forEach((t) => t.dispose());
    },
  };
}
