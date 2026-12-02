import * as THREE from "three";

export interface AssecShieldModelResult {
  group: THREE.Group;
  dispose: () => void;
}

/**
 * Builds the heraldic shield silhouette centered around (0, 0).
 */
function createHeraldicShieldShape(scale = 1): THREE.Shape {
  const s = scale;
  const shape = new THREE.Shape();

  // Topo em ponta suave -> ombros chanfrados -> laterais afunilando em ponta inferior
  shape.moveTo(0, 1.38 * s);
  shape.quadraticCurveTo(0.45 * s, 1.24 * s, 0.96 * s, 1.18 * s);
  shape.lineTo(1.12 * s, 0.98 * s);
  shape.quadraticCurveTo(1.12 * s, 0.12 * s, 0.96 * s, -0.42 * s);
  shape.quadraticCurveTo(0.74 * s, -1.04 * s, 0, -1.42 * s);
  shape.quadraticCurveTo(-0.74 * s, -1.04 * s, -0.96 * s, -0.42 * s);
  shape.quadraticCurveTo(-1.12 * s, 0.12 * s, -1.12 * s, 0.98 * s);
  shape.lineTo(-0.96 * s, 1.18 * s);
  shape.quadraticCurveTo(-0.45 * s, 1.24 * s, 0, 1.38 * s);

  return shape;
}

function drawBackShieldCanvas(canvas: HTMLCanvasElement) {
  const w = canvas.width;
  const h = canvas.height;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  ctx.clearRect(0, 0, w, h);

  // Fundo azul-marinho profundo
  const bg = ctx.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, "#040E1A");
  bg.addColorStop(0.5, "#061526");
  bg.addColorStop(1, "#0B223B");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Contorno heráldico dourado gravado no centro
  ctx.strokeStyle = "rgba(212, 175, 55, 0.6)";
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(w / 2, 56);
  ctx.quadraticCurveTo(w * 0.72, 86, w * 0.85, 98);
  ctx.lineTo(w * 0.88, 148);
  ctx.quadraticCurveTo(w * 0.87, h * 0.56, w * 0.8, h * 0.68);
  ctx.quadraticCurveTo(w * 0.72, h * 0.84, w / 2, h - 56);
  ctx.quadraticCurveTo(w * 0.28, h * 0.84, w * 0.2, h * 0.68);
  ctx.quadraticCurveTo(w * 0.13, h * 0.56, w * 0.12, 148);
  ctx.lineTo(w * 0.15, 98);
  ctx.quadraticCurveTo(w * 0.28, 86, w / 2, 56);
  ctx.closePath();
  ctx.stroke();

  // Estrela de destaque superior
  ctx.fillStyle = "#D4AF37";
  ctx.font = "bold 40px Georgia, serif";
  ctx.textAlign = "center";
  ctx.fillText("★", w / 2, 165);

  ctx.fillStyle = "#F0C75E";
  ctx.font = "bold 20px Georgia, serif";
  ctx.fillText("FORTITUDINE", w / 2, 220);

  // Filete divisor dourado
  ctx.strokeStyle = "rgba(212, 175, 55, 0.45)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(w * 0.3, 245);
  ctx.lineTo(w * 0.7, 245);
  ctx.stroke();

  ctx.fillStyle = "#FFFFFF";
  ctx.font = "bold 36px Georgia, serif";
  ctx.fillText("ASSEC CEARÁ", w / 2, 305);

  ctx.fillStyle = "rgba(255, 255, 255, 0.82)";
  ctx.font = "600 15px system-ui, -apple-system, sans-serif";
  ctx.fillText("ASSOCIAÇÃO DOS SERVIDORES", w / 2, 355);
  ctx.fillText("DA SEGURANÇA DO CEARÁ", w / 2, 380);

  ctx.strokeStyle = "rgba(255, 255, 255, 0.18)";
  ctx.beginPath();
  ctx.moveTo(w * 0.28, 420);
  ctx.lineTo(w * 0.72, 420);
  ctx.stroke();

  ctx.fillStyle = "#D4AF37";
  ctx.font = "italic 16px Georgia, serif";
  ctx.fillText("PROTEGENDO QUEM", w / 2, 466);
  ctx.fillText("PROTEGE A SOCIEDADE", w / 2, 492);
}

/**
 * Builds the procedural 3D metallic ASSEC shield without external 3D meshes.
 */
export function createAssecShieldModel(): AssecShieldModelResult {
  const group = new THREE.Group();
  group.name = "AssecShield3D";

  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const textures: THREE.Texture[] = [];

  // 1. Corpo heráldico em ouro escovado (faces em z = ±0.072)
  const outerShape = createHeraldicShieldShape(0.84);
  const shieldGeo = new THREE.ExtrudeGeometry(outerShape, {
    depth: 0.10,
    bevelEnabled: true,
    bevelThickness: 0.022,
    bevelSize: 0.022,
    bevelSegments: 4,
    curveSegments: 24,
  });
  shieldGeo.translate(0, 0, -0.05);
  geometries.push(shieldGeo);

  const goldMat = new THREE.MeshStandardMaterial({
    color: 0xd4af37,
    metalness: 0.86,
    roughness: 0.24,
  });
  materials.push(goldMat);

  const shieldBody = new THREE.Mesh(shieldGeo, goldMat);
  group.add(shieldBody);

  // 2. Placa frontal azul-marinho criando moldura dourada fina em relevo real
  const innerShape = createHeraldicShieldShape(0.79);
  const plateGeo = new THREE.ShapeGeometry(innerShape, 24);
  geometries.push(plateGeo);

  const navyMat = new THREE.MeshStandardMaterial({
    color: 0x071a2d,
    metalness: 0.25,
    roughness: 0.45,
  });
  materials.push(navyMat);

  const frontPlate = new THREE.Mesh(plateGeo, navyMat);
  frontPlate.position.z = 0.075;
  group.add(frontPlate);

  // 3. Brasão oficial centralizado na frente via TextureLoader
  const loader = new THREE.TextureLoader();
  const crestTexture = loader.load("/logo-transparent.webp");
  crestTexture.colorSpace = THREE.SRGBColorSpace;
  textures.push(crestTexture);

  const crestGeo = new THREE.PlaneGeometry(2.65, 2.65);
  geometries.push(crestGeo);

  const crestMat = new THREE.MeshStandardMaterial({
    map: crestTexture,
    transparent: true,
    alphaTest: 0.02,
    roughness: 0.35,
    metalness: 0.12,
  });
  materials.push(crestMat);

  const crestMesh = new THREE.Mesh(crestGeo, crestMat);
  crestMesh.position.set(0, -0.03, 0.086);
  group.add(crestMesh);

  // 4. Verso gravado em CanvasTexture (512x640)
  const backCanvas = document.createElement("canvas");
  backCanvas.width = 512;
  backCanvas.height = 640;
  drawBackShieldCanvas(backCanvas);

  const backTex = new THREE.CanvasTexture(backCanvas);
  backTex.colorSpace = THREE.SRGBColorSpace;
  backTex.anisotropy = 4;
  textures.push(backTex);

  // ShapeGeometry mapeado com UVs [0..1] normalizados para o verso heráldico (scale 0.79)
  const backPlateGeo = new THREE.ShapeGeometry(innerShape, 24);
  const posAttr = backPlateGeo.attributes.position;
  const uvs = new Float32Array(posAttr.count * 2);
  const widthSpan = 2.24 * 0.79;
  const heightSpan = 2.8 * 0.79;
  for (let i = 0; i < posAttr.count; i++) {
    const px = posAttr.getX(i);
    const py = posAttr.getY(i);
    uvs[i * 2] = (px + widthSpan / 2) / widthSpan;
    uvs[i * 2 + 1] = (py + 1.42 * 0.79) / heightSpan;
  }
  backPlateGeo.setAttribute("uv", new THREE.BufferAttribute(uvs, 2));
  geometries.push(backPlateGeo);

  const backMat = new THREE.MeshStandardMaterial({
    map: backTex,
    roughness: 0.42,
    metalness: 0.18,
  });
  materials.push(backMat);

  const backPlate = new THREE.Mesh(backPlateGeo, backMat);
  backPlate.position.z = -0.075;
  backPlate.rotation.y = Math.PI;
  group.add(backPlate);

  // 5. Anel orbital dourado finíssimo atrás do escudo para profundidade sutil
  const haloGeo = new THREE.TorusGeometry(1.38, 0.012, 16, 96);
  geometries.push(haloGeo);

  const haloMat = new THREE.MeshStandardMaterial({
    color: 0xd4af37,
    metalness: 0.88,
    roughness: 0.22,
    transparent: true,
    opacity: 0.35,
  });
  materials.push(haloMat);

  const haloRing = new THREE.Mesh(haloGeo, haloMat);
  haloRing.position.z = -0.18;
  haloRing.rotation.set(0.32, -0.18, 0);
  group.add(haloRing);

  group.userData.rig = {
    shieldPivot: group,
    haloRing,
  };

  return {
    group,
    dispose: () => {
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
      textures.forEach((t) => t.dispose());
    },
  };
}
