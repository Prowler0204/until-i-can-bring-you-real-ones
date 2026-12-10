import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { FLOWERS } from '../catalog/flowers';
import { GREENERY } from '../catalog/greenery';
import { createFloraMaterials } from '../botany/build';
import { addLightRig, LIGHTING_BY_ID, studioEnvironment } from '../render3d/lighting';
import { headGroup, frameGroup } from '../render3d/headMesh';

/**
 * Botanical contact sheet: every catalog entry rendered with the real 3D builder in one
 * WebGL context (scissored tiles), then frozen into an image so no context stays alive.
 */
export default function ContactSheet() {
  const [src, setSrc] = useState<string | null>(null);
  const [stats, setStats] = useState('');
  const host = useRef<HTMLDivElement>(null);
  const q = new URLSearchParams(window.location.hash.split('?')[1] ?? '');
  const only = q.get('ids')?.split(',');
  const all = [...FLOWERS.map((f) => ({ def: f, name: f.name, latin: f.latin, color: f.colors[0].hex })), ...GREENERY.map((g) => ({ def: g, name: g.name, latin: g.latin ?? '', color: g.colors[0].hex }))];
  const items = only ? all.filter((it) => only.includes(it.def.id)) : all;
  const colsN = Number(q.get('cols') ?? 8);
  const tile = Number(q.get('tile') ?? 200);
  const bg = q.get('bg');

  useEffect(() => {
    const rows = Math.ceil(items.length / colsN);
    const W = colsN * tile,
      H = rows * tile;
    const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
    renderer.setPixelRatio(1);
    renderer.setSize(W, H, false);
    renderer.toneMapping = THREE.NeutralToneMapping;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.setScissorTest(true);
    const mats = createFloraMaterials();
    const scene = new THREE.Scene();
    scene.environment = studioEnvironment(renderer);
    scene.environmentIntensity = 0.5;
    addLightRig(scene, LIGHTING_BY_ID.get('atelier')!);
    const cam = new THREE.PerspectiveCamera(30, 1, 0.01, 10);
    let tris = 0;
    const t0 = performance.now();
    items.forEach((it, i) => {
      const x = (i % colsN) * tile;
      const y = H - (Math.floor(i / colsN) + 1) * tile;
      renderer.setViewport(x, y, tile, tile);
      renderer.setScissor(x, y, tile, tile);
      renderer.setClearColor(bg ? '#' + bg : i % 2 ? '#e4ddcf' : '#ebe5d9');
      const g = headGroup(it.def, it.color, mats, 1);
      g.traverse((o) => {
        const m = o as THREE.Mesh;
        if (m.isMesh) tris += (m.geometry.index?.count ?? 0) / 3;
      });
      scene.add(g);
      frameGroup(cam, g, 0.6, 0.3, 1.08);
      renderer.render(scene, cam);
      scene.remove(g);
    });
    const ms = performance.now() - t0;
    setStats(`${items.length} entries (${FLOWERS.length} flowers, ${GREENERY.length} greenery) · ${(tris / 1000).toFixed(0)}k triangles · built & rendered in ${(ms / 1000).toFixed(1)} s`);
    renderer.domElement.toBlob((b) => {
      if (b) setSrc(URL.createObjectURL(b));
      renderer.dispose();
      renderer.forceContextLoss();
    });
  }, []);

  return (
    <div className="contact-sheet" ref={host}>
      <header>
        <h1>Botanical contact sheet</h1>
        <p>{stats || 'Growing every flower…'}</p>
      </header>
      <div className="sheet" style={{ width: colsN * tile, position: 'relative' }}>
        {src && <img src={src} width={colsN * tile} alt="All catalog flowers rendered in 3D" />}
        <div className="labels" style={{ gridTemplateColumns: `repeat(${colsN}, ${tile}px)` }}>
          {items.map((it, i) => (
            <div key={i} style={{ height: tile }}>
              <span>
                {i + 1}. {it.name}
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
