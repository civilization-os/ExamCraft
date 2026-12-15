import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { getThemePreference, resolveEffectiveTheme, subscribeThemeChange } from '../../utils/theme';

function createDialTexture(isDark, stageColor) {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const cx = 256;
  const cy = 256;

  // Cream or slate dial face
  ctx.fillStyle = isDark ? '#141a29' : '#fcf8ee';
  ctx.beginPath();
  ctx.arc(cx, cy, 248, 0, Math.PI * 2);
  ctx.fill();

  // Outer minute ticks
  for (let i = 0; i < 60; i += 1) {
    const angle = (i / 60) * Math.PI * 2 - Math.PI / 2;
    const isMajor = i % 5 === 0;
    const rOuter = 232;
    const rInner = isMajor ? 204 : 218;
    ctx.strokeStyle = isMajor
      ? (isDark ? '#e2e8f0' : '#1e293b')
      : (isDark ? '#475569' : '#94a3b8');
    ctx.lineWidth = isMajor ? 5 : 2;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(angle) * rInner, cy + Math.sin(angle) * rInner);
    ctx.lineTo(cx + Math.cos(angle) * rOuter, cy + Math.sin(angle) * rOuter);
    ctx.stroke();
  }

  // Dial numbers 12, 3, 6, 9
  ctx.fillStyle = isDark ? '#cbd5e1' : '#334155';
  ctx.font = 'bold 34px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('60', cx, cy - 165);
  ctx.fillText('15', cx + 165, cy);
  ctx.fillText('30', cx, cy + 165);
  ctx.fillText('45', cx - 165, cy);

  // Inner brand & stage ring
  ctx.strokeStyle = stageColor;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(cx, cy, 118, 0, Math.PI * 2);
  ctx.stroke();

  ctx.fillStyle = isDark ? '#94a3b8' : '#64748b';
  ctx.font = 'bold 20px monospace';
  ctx.fillText('EXAMCRAFT', cx, cy - 52);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * 3D 考场机械黄铜计时器摆件（Three.js WebGL）
 * 指针随真实倒计时 secondsLeft 实时走动
 */
export default function ExamClock3D({
  secondsLeft = 5400,
  totalSeconds = 5400,
  isSealed = false,
  stageColorName = 'green'
}) {
  const mountRef = useRef(null);
  const secondsRef = useRef(secondsLeft);
  const totalRef = useRef(totalSeconds);
  const sealedRef = useRef(isSealed);
  secondsRef.current = secondsLeft;
  totalRef.current = totalSeconds;
  sealedRef.current = isSealed;

  const [effectiveTheme, setEffectiveTheme] = useState(() => resolveEffectiveTheme(getThemePreference()));
  const [webglFailed, setWebglFailed] = useState(false);

  useEffect(() => {
    return subscribeThemeChange(({ effective }) => setEffectiveTheme(effective));
  }, []);

  const stageHex = stageColorName === 'red' ? '#e11d48' : stageColorName === 'yellow' ? '#d97706' : '#059669';

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return undefined;

    let renderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    } catch {
      setWebglFailed(true);
      return undefined;
    }

    setWebglFailed(false);
    const width = Math.max(container.clientWidth, 180);
    const height = Math.max(container.clientHeight, 130);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const isDark = effectiveTheme === 'dark';
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(34, width / height, 0.1, 30);
    camera.position.set(0, 0.35, 4.1);
    camera.lookAt(0, 0, 0);

    const ambient = new THREE.AmbientLight(0xfff7e6, isDark ? 1.1 : 1.35);
    scene.add(ambient);

    const keyLight = new THREE.DirectionalLight(0xfff3d6, 2.0);
    keyLight.position.set(2.5, 3.8, 3.8);
    scene.add(keyLight);

    const clockGroup = new THREE.Group();
    scene.add(clockGroup);

    const disposables = [];
    const brassMat = new THREE.MeshStandardMaterial({
      color: 0xd49b35,
      metalness: 0.78,
      roughness: 0.25
    });
    const darkMetalMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      metalness: 0.55,
      roughness: 0.4
    });
    const dialTex = createDialTexture(isDark, stageHex);
    if (dialTex) disposables.push(dialTex);

    const dialMat = new THREE.MeshStandardMaterial({
      map: dialTex,
      roughness: 0.65
    });
    const secHandMat = new THREE.MeshStandardMaterial({
      color: stageColorName === 'red' ? 0xe11d48 : 0xdc2626,
      roughness: 0.35
    });
    const minHandMat = new THREE.MeshStandardMaterial({
      color: isDark ? 0xf8fafc : 0x0f172a,
      metalness: 0.3,
      roughness: 0.4
    });
    disposables.push(brassMat, darkMetalMat, dialMat, secHandMat, minHandMat);

    // Brass cylindrical watch casing
    const bodyGeo = new THREE.CylinderGeometry(1.06, 1.12, 0.42, 48);
    const body = new THREE.Mesh(bodyGeo, brassMat);
    body.rotation.x = Math.PI / 2;
    clockGroup.add(body);
    disposables.push(bodyGeo);

    // Top crown button
    const crownGeo = new THREE.CylinderGeometry(0.14, 0.14, 0.24, 20);
    const crown = new THREE.Mesh(crownGeo, brassMat);
    crown.position.set(0, 1.15, 0);
    clockGroup.add(crown);
    disposables.push(crownGeo);

    // Dial disc
    const dialGeo = new THREE.CircleGeometry(0.95, 48);
    const dial = new THREE.Mesh(dialGeo, dialMat);
    dial.position.z = 0.22;
    clockGroup.add(dial);
    disposables.push(dialGeo);

    // Hands pivot groups
    const minPivot = new THREE.Group();
    minPivot.position.z = 0.25;
    const minGeo = new THREE.BoxGeometry(0.055, 0.58, 0.02);
    const minMesh = new THREE.Mesh(minGeo, minHandMat);
    minMesh.position.y = 0.25;
    minPivot.add(minMesh);
    clockGroup.add(minPivot);

    const secPivot = new THREE.Group();
    secPivot.position.z = 0.27;
    const secGeo = new THREE.BoxGeometry(0.024, 0.78, 0.02);
    const secMesh = new THREE.Mesh(secGeo, secHandMat);
    secMesh.position.y = 0.32;
    secPivot.add(secMesh);
    clockGroup.add(secPivot);

    const pinGeo = new THREE.CylinderGeometry(0.06, 0.06, 0.06, 16);
    const pin = new THREE.Mesh(pinGeo, brassMat);
    pin.rotation.x = Math.PI / 2;
    pin.position.z = 0.28;
    clockGroup.add(pin);
    disposables.push(minGeo, secGeo, pinGeo);

    let targetRotX = -0.1;
    let targetRotY = 0;

    const handlePointerMove = (e) => {
      const rect = renderer.domElement.getBoundingClientRect();
      const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      const ny = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      targetRotY = nx * 0.28;
      targetRotX = -0.1 + ny * 0.16;
    };

    const handlePointerLeave = () => {
      targetRotX = -0.1;
      targetRotY = 0;
    };

    const domEl = renderer.domElement;
    domEl.addEventListener('pointermove', handlePointerMove);
    domEl.addEventListener('pointerleave', handlePointerLeave);

    let rafId = 0;
    const animate = () => {
      rafId = requestAnimationFrame(animate);
      const left = Math.max(0, secondsRef.current);
      const secInMin = left % 60;
      const minInHour = (left / 60) % 60;

      // Countdown sweep: rotates counter-clockwise or clockwise as seconds tick
      secPivot.rotation.z = (secInMin / 60) * Math.PI * 2;
      minPivot.rotation.z = (minInHour / 60) * Math.PI * 2;

      clockGroup.rotation.y += (targetRotY - clockGroup.rotation.y) * 0.1;
      clockGroup.rotation.x += (targetRotX - clockGroup.rotation.x) * 0.1;
      clockGroup.position.y = sealedRef.current ? 0 : Math.sin(Date.now() * 0.002) * 0.02;

      renderer.render(scene, camera);
    };
    animate();

    return () => {
      cancelAnimationFrame(rafId);
      domEl.removeEventListener('pointermove', handlePointerMove);
      domEl.removeEventListener('pointerleave', handlePointerLeave);
      disposables.forEach((d) => d?.dispose?.());
      renderer.dispose();
    };
  }, [effectiveTheme, stageHex, stageColorName]);

  if (webglFailed) {
    return (
      <div className="h-[130px] flex items-center justify-center rounded-xl bg-amber-50 dark:bg-slate-800 border border-amber-700/20">
        <span className="material-symbols-outlined text-[42px] text-amber-700 dark:text-amber-300">timer</span>
      </div>
    );
  }

  return (
    <div
      ref={mountRef}
      className="w-full h-[145px] rounded-xl bg-gradient-to-b from-amber-50/70 to-amber-100/40 dark:from-slate-800/80 dark:to-slate-900/90 border border-amber-900/15 dark:border-amber-200/15 overflow-hidden"
      title="3D 考场机械秒表（随鼠标微动，指针同步真实倒计时）"
    />
  );
}
