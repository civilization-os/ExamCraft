import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { motion, AnimatePresence } from 'motion/react';
import { getThemePreference, resolveEffectiveTheme, subscribeThemeChange } from '../../utils/theme';
import { inferPaperSubject } from '../../utils/paperSubject';
import { playPaperSlideSound } from '../../utils/tactileSound';

const SUBJECT_PALETTES = {
  高等数学: { spine: '#3730a3', accent: '#c7d2fe', label: '高数' },
  考研数学: { spine: '#312e81', accent: '#a5b4fc', label: '数一/二/三' },
  线性代数: { spine: '#1d4ed8', accent: '#bfdbfe', label: '线代' },
  概率论与数理统计: { spine: '#0f766e', accent: '#99f6e4', label: '概率论' },
  考研英语: { spine: '#065f46', accent: '#a7f3d0', label: '英语' },
  考研政治: { spine: '#9f1239', accent: '#fecdd3', label: '政治' },
  计算机: { spine: '#92400e', accent: '#fde68a', label: '408/CS' },
  数据结构: { spine: '#b45309', accent: '#fed7aa', label: '数据结构' },
  专业课: { spine: '#6d28d9', accent: '#ddd6fe', label: '专业课' },
  未分类: { spine: '#475569', accent: '#cbd5e1', label: '综合' }
};

function getPaletteForSubject(subject) {
  if (!subject) return SUBJECT_PALETTES['未分类'];
  if (SUBJECT_PALETTES[subject]) return SUBJECT_PALETTES[subject];
  if (subject.includes('数') || subject.includes('微积分')) return SUBJECT_PALETTES['高等数学'];
  if (subject.includes('英')) return SUBJECT_PALETTES['考研英语'];
  if (subject.includes('政')) return SUBJECT_PALETTES['考研政治'];
  if (subject.includes('计') || subject.includes('算') || subject.includes('408')) return SUBJECT_PALETTES['计算机'];
  // Deterministic fallback hue from string hash
  let hash = 0;
  for (let i = 0; i < subject.length; i += 1) {
    hash = subject.charCodeAt(i) + ((hash << 5) - hash);
  }
  const palettePool = [
    { spine: '#4338ca', accent: '#c7d2fe', label: subject.slice(0, 4) },
    { spine: '#0f766e', accent: '#99f6e4', label: subject.slice(0, 4) },
    { spine: '#9a3412', accent: '#fed7aa', label: subject.slice(0, 4) },
    { spine: '#7e22ce', accent: '#e9d5ff', label: subject.slice(0, 4) }
  ];
  return palettePool[Math.abs(hash) % palettePool.length];
}

function createWoodTexture(isDark) {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = isDark ? '#3a2719' : '#9c6b43';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  for (let i = 0; i < 90; i += 1) {
    const y = (i / 90) * canvas.height;
    ctx.strokeStyle = isDark
      ? `rgba(22, 13, 8, ${0.12 + (i % 5) * 0.04})`
      : `rgba(116, 72, 38, ${0.1 + (i % 4) * 0.04})`;
    ctx.lineWidth = 1 + (i % 3);
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.bezierCurveTo(160, y + ((i % 7) - 3) * 2, 340, y - ((i % 5) - 2) * 2, 512, y);
    ctx.stroke();
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function createSpineTexture(paper, palette) {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 768;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const isSealed = paper.status === '已封卷';
  const isExamining = paper.status === '考试中';
  const baseColor = paper.sourceType === 'clone' ? palette.spine : '#1e3a5f';

  // Spine base with subtle linen shading
  const grad = ctx.createLinearGradient(0, 0, 256, 0);
  grad.addColorStop(0, '#0f172a');
  grad.addColorStop(0.14, baseColor);
  grad.addColorStop(0.5, baseColor);
  grad.addColorStop(0.86, baseColor);
  grad.addColorStop(1, '#0b1020');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 768);

  // Top & bottom gold/brass foil bands
  ctx.fillStyle = 'rgba(251, 191, 36, 0.72)';
  ctx.fillRect(14, 42, 228, 8);
  ctx.fillRect(14, 718, 228, 8);

  // Subject pill at top
  ctx.fillStyle = 'rgba(255, 255, 255, 0.16)';
  ctx.fillRect(26, 74, 204, 46);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 26px "Segoe UI", "PingFang SC", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText((palette.label || '试卷').slice(0, 6), 128, 97);

  // Vertical title inside spine
  const title = (paper.title || '未命名试卷').replace(/\s+/g, '');
  const displayChars = title.slice(0, 14).split('');
  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 28px "Segoe UI", "PingFang SC", sans-serif';
  const startY = 175;
  const stepY = Math.min(34, 410 / Math.max(displayChars.length, 1));
  displayChars.forEach((ch, idx) => {
    ctx.fillText(ch, 128, startY + idx * stepY);
  });

  // Status badge at lower spine
  if (isSealed) {
    ctx.fillStyle = '#b91c1c';
    ctx.beginPath();
    ctx.arc(128, 632, 34, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#fca5a5';
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.fillStyle = '#fef2f2';
    ctx.font = 'bold 18px "Segoe UI", sans-serif';
    ctx.fillText('封卷', 128, 632);
  } else if (isExamining) {
    ctx.fillStyle = '#059669';
    ctx.fillRect(36, 608, 184, 44);
    ctx.fillStyle = '#ecfdf5';
    ctx.font = 'bold 21px "Segoe UI", sans-serif';
    ctx.fillText('作答中', 128, 630);
  } else {
    ctx.fillStyle = 'rgba(255, 255, 255, 0.18)';
    ctx.fillRect(42, 610, 172, 42);
    ctx.fillStyle = palette.accent;
    ctx.font = 'bold 22px monospace';
    ctx.fillText(`${paper.totalScore || 100}分`, 128, 631);
  }

  // Star marker at top corner
  if (paper.starred) {
    ctx.fillStyle = '#fbbf24';
    ctx.font = 'bold 34px sans-serif';
    ctx.fillText('★', 128, 686);
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

export default function PaperBookshelf3D({
  papers = [],
  selectedPaperId = null,
  onSelectPaper,
  onStartExam
}) {
  const mountRef = useRef(null);
  const onSelectRef = useRef(onSelectPaper);
  const onStartExamRef = useRef(onStartExam);
  onSelectRef.current = onSelectPaper;
  onStartExamRef.current = onStartExam;

  const [effectiveTheme, setEffectiveTheme] = useState(() => resolveEffectiveTheme(getThemePreference()));
  const [hoveredPaper, setHoveredPaper] = useState(null);
  const [webglFailed, setWebglFailed] = useState(false);

  useEffect(() => {
    return subscribeThemeChange(({ effective }) => setEffectiveTheme(effective));
  }, []);

  const shelfPapers = useMemo(() => papers.slice(0, 14), [papers]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container || shelfPapers.length === 0) return undefined;

    let renderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
    } catch {
      setWebglFailed(true);
      return undefined;
    }

    setWebglFailed(false);
    const width = Math.max(container.clientWidth, 320);
    const height = Math.max(container.clientHeight, 260);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const isDark = effectiveTheme === 'dark';
    const scene = new THREE.Scene();

    const camera = new THREE.PerspectiveCamera(34, width / height, 0.1, 50);
    camera.position.set(0, 1.35, 8.2);
    camera.lookAt(0, 0.6, 0);

    // Lighting: warm study lamp key + cool ambient fill
    const ambient = new THREE.AmbientLight(isDark ? 0xdbeafe : 0xfff8eb, isDark ? 0.85 : 1.15);
    scene.add(ambient);

    const keyLight = new THREE.DirectionalLight(isDark ? 0xffdfa8 : 0xfff7e6, isDark ? 2.1 : 1.85);
    keyLight.position.set(4.5, 6.2, 5.5);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.near = 1;
    keyLight.shadow.camera.far = 20;
    keyLight.shadow.camera.left = -6;
    keyLight.shadow.camera.right = 6;
    keyLight.shadow.camera.top = 4;
    keyLight.shadow.camera.bottom = -4;
    scene.add(keyLight);

    const rimLight = new THREE.PointLight(isDark ? 0x6366f1 : 0xfde68a, isDark ? 2.2 : 1.1, 16);
    rimLight.position.set(-4.2, 2.4, 3.2);
    scene.add(rimLight);

    // Root bookshelf group for subtle interactive orbit
    const shelfGroup = new THREE.Group();
    scene.add(shelfGroup);

    const disposables = [];
    const woodTex = createWoodTexture(isDark);
    if (woodTex) disposables.push(woodTex);

    const woodMat = new THREE.MeshStandardMaterial({
      map: woodTex,
      roughness: 0.62,
      metalness: 0.08
    });
    const backMat = new THREE.MeshStandardMaterial({
      color: isDark ? 0x161210 : 0x6f4729,
      roughness: 0.85
    });
    const brassMat = new THREE.MeshStandardMaterial({
      color: 0xd99b26,
      roughness: 0.28,
      metalness: 0.82
    });
    const paperEdgeMat = new THREE.MeshStandardMaterial({
      color: isDark ? 0xe7dfd1 : 0xfaf5e8,
      roughness: 0.9
    });
    disposables.push(woodMat, backMat, brassMat, paperEdgeMat);

    // Shelf board, back wall & side bookends
    const totalCount = shelfPapers.length;
    const shelfWidth = Math.max(6.8, totalCount * 0.56 + 2.2);

    const shelfBoardGeo = new THREE.BoxGeometry(shelfWidth, 0.24, 2.25);
    const shelfBoard = new THREE.Mesh(shelfBoardGeo, woodMat);
    shelfBoard.position.set(0, -0.12, 0);
    shelfBoard.receiveShadow = true;
    shelfBoard.castShadow = true;
    shelfGroup.add(shelfBoard);
    disposables.push(shelfBoardGeo);

    const backBoardGeo = new THREE.BoxGeometry(shelfWidth, 2.55, 0.14);
    const backBoard = new THREE.Mesh(backBoardGeo, backMat);
    backBoard.position.set(0, 1.15, -1.06);
    backBoard.receiveShadow = true;
    shelfGroup.add(backBoard);
    disposables.push(backBoardGeo);

    const sideWallGeo = new THREE.BoxGeometry(0.18, 2.55, 2.25);
    [-1, 1].forEach((dir) => {
      const side = new THREE.Mesh(sideWallGeo, woodMat);
      side.position.set(dir * (shelfWidth / 2 - 0.09), 1.15, 0);
      side.castShadow = true;
      side.receiveShadow = true;
      shelfGroup.add(side);
    });
    disposables.push(sideWallGeo);

    // Brass bookends
    const bookendGeo = new THREE.BoxGeometry(0.08, 1.25, 1.2);
    disposables.push(bookendGeo);

    // Build 3D standing exam archive folios
    const bookMeshes = [];
    const bookEntries = [];
    let cursorX = -((totalCount - 1) * 0.46) / 2;

    shelfPapers.forEach((paper, idx) => {
      const subject = inferPaperSubject(paper);
      const palette = getPaletteForSubject(subject);
      const qCount = Number(paper.questionCount || paper.questions?.length || 15);
      const thickness = Math.min(0.42, Math.max(0.24, 0.22 + qCount * 0.006));
      const bookHeight = 1.68 + ((idx % 3) * 0.08);
      const bookDepth = 1.46;

      const folioGroup = new THREE.Group();
      folioGroup.position.set(cursorX, bookHeight / 2, 0.06);

      const spineTex = createSpineTexture(paper, palette);
      if (spineTex) disposables.push(spineTex);

      const coverMat = new THREE.MeshStandardMaterial({
        color: paper.sourceType === 'clone' ? palette.spine : '#1e3a5f',
        roughness: 0.55,
        metalness: 0.06
      });
      const spineMat = new THREE.MeshStandardMaterial({
        map: spineTex,
        roughness: 0.48,
        metalness: 0.1
      });
      disposables.push(coverMat, spineMat);

      const folioGeo = new THREE.BoxGeometry(thickness, bookHeight, bookDepth);
      disposables.push(folioGeo);

      // Material order: +x, -x, +y (top paper), -y, +z (front spine), -z
      const materials = [coverMat, coverMat, paperEdgeMat, coverMat, spineMat, coverMat];
      const bookMesh = new THREE.Mesh(folioGeo, materials);
      bookMesh.castShadow = true;
      bookMesh.receiveShadow = true;
      bookMesh.userData = { paper, index: idx };
      folioGroup.add(bookMesh);

      // Bookmark ribbon if active exam or starred
      if (paper.status === '考试中' || paper.starred) {
        const ribbonGeo = new THREE.BoxGeometry(0.07, 0.28, 0.02);
        const ribbonMat = new THREE.MeshStandardMaterial({
          color: paper.status === '考试中' ? 0x10b981 : 0xf59e0b,
          emissive: paper.status === '考试中' ? 0x064e3b : 0x78350f,
          emissiveIntensity: 0.35,
          roughness: 0.4
        });
        const ribbon = new THREE.Mesh(ribbonGeo, ribbonMat);
        ribbon.position.set(0, bookHeight / 2 + 0.08, 0.42);
        ribbon.rotation.x = 0.25;
        folioGroup.add(ribbon);
        disposables.push(ribbonGeo, ribbonMat);
      }

      // Red wax seal protruding on sealed papers
      if (paper.status === '已封卷') {
        const sealGeo = new THREE.CylinderGeometry(0.075, 0.08, 0.04, 16);
        const sealMat = new THREE.MeshStandardMaterial({
          color: 0xb91c1c,
          roughness: 0.32,
          metalness: 0.18
        });
        const seal = new THREE.Mesh(sealGeo, sealMat);
        seal.rotation.x = Math.PI / 2;
        seal.position.set(0, -bookHeight * 0.28, bookDepth / 2 + 0.015);
        folioGroup.add(seal);
        disposables.push(sealGeo, sealMat);
      }

      shelfGroup.add(folioGroup);
      bookMeshes.push(bookMesh);
      bookEntries.push({
        paper,
        group: folioGroup,
        mesh: bookMesh,
        baseY: bookHeight / 2,
        baseZ: 0.06,
        currentPull: 0,
        currentTilt: 0
      });

      cursorX += 0.48;
    });

    // Place brass bookends flanking the books
    const leftEnd = new THREE.Mesh(bookendGeo, brassMat);
    leftEnd.position.set(-((totalCount - 1) * 0.48) / 2 - 0.34, 0.62, 0.06);
    leftEnd.castShadow = true;
    shelfGroup.add(leftEnd);

    const rightEnd = new THREE.Mesh(bookendGeo, brassMat);
    rightEnd.position.set(((totalCount - 1) * 0.48) / 2 + 0.34, 0.62, 0.06);
    rightEnd.castShadow = true;
    shelfGroup.add(rightEnd);

    // Adjust camera distance dynamically for many books
    camera.position.z = Math.max(7.2, Math.min(10.5, 5.6 + totalCount * 0.26));

    // Raycaster & pointer orbit state
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2(-99, -99);
    let targetYaw = 0;
    let targetPitch = 0.03;
    let isDragging = false;
    let dragDistance = 0;
    let lastX = 0;
    let lastY = 0;
    let hoveredIndex = -1;

    const handlePointerMove = (e) => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;

      if (isDragging) {
        const dx = e.clientX - lastX;
        const dy = e.clientY - lastY;
        dragDistance += Math.abs(dx) + Math.abs(dy);
        targetYaw = THREE.MathUtils.clamp(targetYaw + dx * 0.0055, -0.45, 0.45);
        targetPitch = THREE.MathUtils.clamp(targetPitch + dy * 0.003, -0.1, 0.18);
        lastX = e.clientX;
        lastY = e.clientY;
      } else {
        targetYaw = THREE.MathUtils.clamp(pointer.x * 0.14, -0.35, 0.35);
        targetPitch = THREE.MathUtils.clamp(0.03 - pointer.y * 0.05, -0.08, 0.14);
      }
    };

    const handlePointerDown = (e) => {
      isDragging = true;
      dragDistance = 0;
      lastX = e.clientX;
      lastY = e.clientY;
    };

    const handlePointerUp = () => {
      if (isDragging && dragDistance < 8 && hoveredIndex >= 0) {
        const entry = bookEntries[hoveredIndex];
        if (entry?.paper) {
          playPaperSlideSound();
          onSelectRef.current?.(entry.paper);
        }
      }
      isDragging = false;
    };

    const handlePointerLeave = () => {
      isDragging = false;
      pointer.set(-99, -99);
      hoveredIndex = -1;
      setHoveredPaper(null);
      targetYaw = 0;
      targetPitch = 0.03;
    };

    const handleDoubleClick = () => {
      if (hoveredIndex >= 0 && bookEntries[hoveredIndex]?.paper) {
        playPaperSlideSound();
        onStartExamRef.current?.(bookEntries[hoveredIndex].paper);
      }
    };

    const domEl = renderer.domElement;
    domEl.addEventListener('pointermove', handlePointerMove);
    domEl.addEventListener('pointerdown', handlePointerDown);
    window.addEventListener('pointerup', handlePointerUp);
    domEl.addEventListener('pointerleave', handlePointerLeave);
    domEl.addEventListener('dblclick', handleDoubleClick);

    const resizeObserver = new ResizeObserver(() => {
      if (!container) return;
      const w = Math.max(container.clientWidth, 320);
      const h = Math.max(container.clientHeight, 260);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    });
    resizeObserver.observe(container);

    let rafId = 0;
    const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const animate = () => {
      rafId = requestAnimationFrame(animate);

      // Raycast hover check
      raycaster.setFromCamera(pointer, camera);
      const intersects = raycaster.intersectObjects(bookMeshes, false);
      const nextHovered = intersects.length > 0 ? intersects[0].object.userData.index : -1;

      if (nextHovered !== hoveredIndex) {
        hoveredIndex = nextHovered;
        domEl.style.cursor = hoveredIndex >= 0 ? 'pointer' : isDragging ? 'grabbing' : 'grab';
        setHoveredPaper(hoveredIndex >= 0 ? bookEntries[hoveredIndex].paper : null);
      }

      const lerpFactor = prefersReduced ? 1 : 0.12;
      shelfGroup.rotation.y += (targetYaw - shelfGroup.rotation.y) * lerpFactor;
      shelfGroup.rotation.x += (targetPitch - shelfGroup.rotation.x) * lerpFactor;

      bookEntries.forEach((entry, idx) => {
        const isSelected = selectedPaperId && entry.paper.id === selectedPaperId;
        const isHovered = idx === hoveredIndex;
        const targetPull = isHovered ? 0.48 : isSelected ? 0.28 : 0;
        const targetTilt = isHovered ? -0.1 : isSelected ? -0.04 : 0;

        entry.currentPull += (targetPull - entry.currentPull) * lerpFactor;
        entry.currentTilt += (targetTilt - entry.currentTilt) * lerpFactor;

        entry.group.position.z = entry.baseZ + entry.currentPull;
        entry.group.position.y = entry.baseY + entry.currentPull * 0.08;
        entry.group.rotation.x = entry.currentTilt;
      });

      renderer.render(scene, camera);
    };

    animate();

    return () => {
      cancelAnimationFrame(rafId);
      resizeObserver.disconnect();
      domEl.removeEventListener('pointermove', handlePointerMove);
      domEl.removeEventListener('pointerdown', handlePointerDown);
      window.removeEventListener('pointerup', handlePointerUp);
      domEl.removeEventListener('pointerleave', handlePointerLeave);
      domEl.removeEventListener('dblclick', handleDoubleClick);
      disposables.forEach((item) => item?.dispose?.());
      renderer.dispose();
    };
  }, [shelfPapers, effectiveTheme, selectedPaperId]);

  if (shelfPapers.length === 0) return null;

  return (
    <div className="relative rounded-2xl overflow-hidden border border-amber-900/20 dark:border-amber-200/15 bg-gradient-to-b from-[#f5efe4] via-[#ebe0cd] to-[#dfd0b6] dark:from-[#161a28] dark:via-[#121622] dark:to-[#0d1019] shadow-md">
      {/* Top brass nameplate strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 border-b border-amber-900/15 dark:border-amber-200/10 bg-white/45 dark:bg-black/25 backdrop-blur-xs">
        <div className="flex items-center gap-2">
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-900/10 dark:bg-amber-400/15 text-amber-950 dark:text-amber-200 font-label-mono text-[11px] font-semibold">
            <span className="material-symbols-outlined text-[14px]">view_in_ar</span>
            <span>3D 实景档案书架</span>
          </span>
          <span className="text-body-sm text-amber-950/75 dark:text-slate-300 text-[12px]">
            拖拽旋转视角 · 悬停抽出卷宗 · 单击定位试卷袋 · 双击直接开考
          </span>
        </div>
        <span className="font-label-mono text-[11px] text-amber-900/70 dark:text-amber-200/70">
          展示前 {shelfPapers.length} 份卷宗
        </span>
      </div>

      {/* 3D Canvas Viewport or Fallback */}
      {webglFailed ? (
        <div className="p-6 flex items-center justify-center gap-3 overflow-x-auto">
          {shelfPapers.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => onSelectPaper?.(p)}
              className="w-12 h-40 rounded-md bg-primary-container text-on-primary shadow-md hover:-translate-y-2 transition-transform flex items-center justify-center p-1.5 writing-vertical-rl text-[11px] font-semibold cursor-pointer"
              title={p.title}
            >
              <span className="line-clamp-1">{p.title}</span>
            </button>
          ))}
        </div>
      ) : (
        <div className="relative h-[265px] sm:h-[300px] w-full select-none">
          <div ref={mountRef} className="w-full h-full" />

          {/* Floating Glass HUD for hovered 3D paper */}
          <AnimatePresence>
            {hoveredPaper && (
              <motion.div
                key={hoveredPaper.id}
                initial={{ opacity: 0, y: 8, scale: 0.96 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 6, scale: 0.96 }}
                transition={{ duration: 0.16 }}
                className="pointer-events-none absolute left-4 bottom-3 right-4 sm:right-auto sm:max-w-md bg-white/90 dark:bg-slate-900/90 backdrop-blur-md rounded-xl px-3.5 py-2.5 shadow-lg border border-amber-900/20 dark:border-amber-200/20 flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 text-[11px] font-label-mono text-amber-900 dark:text-amber-300">
                    <span>{inferPaperSubject(hoveredPaper)}</span>
                    <span>·</span>
                    <span>{hoveredPaper.totalScore || 100} 分</span>
                    <span>·</span>
                    <span>{hoveredPaper.questionCount || hoveredPaper.questions?.length || 0} 题</span>
                    {hoveredPaper.status && (
                      <>
                        <span>·</span>
                        <span className="font-semibold">{hoveredPaper.status}</span>
                      </>
                    )}
                  </div>
                  <p className="font-semibold text-[13px] text-on-surface truncate mt-0.5">
                    {hoveredPaper.title}
                  </p>
                </div>
                <span className="shrink-0 px-2 py-1 rounded-lg bg-amber-900/10 dark:bg-amber-400/15 text-[11px] font-semibold text-amber-950 dark:text-amber-200">
                  点击抽取 / 双击开考
                </span>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      )}
    </div>
  );
}
