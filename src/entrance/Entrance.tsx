import { useCallback, useEffect, useRef, useState } from 'react';
import { usePrivate, PUBLIC_DEFAULTS } from '../private/content';
import { useSettings, prefersReducedMotion } from '../app/settings';
import { drawSeal } from '../render2d/card';
import { sfx } from '../audio/sfx';
import { TITLE } from '../app/constants';
import './entrance.css';

/**
 * The entrance: an envelope beside a softly burning candle. Touching the seal makes the paper's
 * edges glow; the envelope then dissolves along a noisy burning edge (a WebGL threshold shader),
 * embers drift up, and the title is revealed behind it. Skippable at any moment; reduced-motion
 * users get a quiet cross-fade instead.
 */

const VERT = `attribute vec2 p; varying vec2 uv; void main(){ uv = p*0.5+0.5; uv.y = 1.0-uv.y; gl_Position = vec4(p,0.,1.); }`;
const FRAG = `precision mediump float;
uniform sampler2D tex; uniform float t; uniform float pre; uniform vec2 origin; uniform vec2 res; uniform vec4 rect; varying vec2 uv;
float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5453); }
float noise(vec2 p){ vec2 i=floor(p), f=fract(p); vec2 u=f*f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+vec2(1.,0.)),u.x), mix(hash(i+vec2(0.,1.)),hash(i+vec2(1.,1.)),u.x), u.y); }
float fbm(vec2 p){ float v=0., a=.5; for(int i=0;i<5;i++){ v+=a*noise(p); p*=2.03; a*=.5; } return v; }
void main(){
  vec4 c = texture2D(tex, uv);
  if (c.a < 0.003) discard;
  float aspect = res.x/res.y;
  vec2 q = vec2(uv.x*aspect, uv.y);
  float d = distance(q, vec2(origin.x*aspect, origin.y));
  float n = fbm(uv*vec2(7.0, 7.0/aspect*aspect)) * 0.42;
  float edge = d + n - t;
  if (edge < 0.0) discard;
  float glow = 1.0 - smoothstep(0.0, 0.028, edge);
  float charred = 1.0 - smoothstep(0.028, 0.10, edge);
  vec3 col = c.rgb;
  // before the burn: the paper's edges warm and glow
  vec2 e = min(uv - rect.xy, rect.zw - uv);
  float border = 1.0 - smoothstep(0.0, 0.035, min(e.x*aspect, e.y));
  float flick = 0.75 + 0.25*sin(t*40.0 + uv.x*30.0);
  col = mix(col, vec3(1.0, 0.62, 0.25), border * pre * 0.55 * flick);
  col = mix(col, vec3(0.16, 0.09, 0.05), charred * 0.88 * step(0.001, t));
  col = mix(col, vec3(1.0, 0.5, 0.12), glow * step(0.001, t));
  col += vec3(1.0, 0.78, 0.35) * glow * glow * 0.9 * step(0.001, t);
  gl_FragColor = vec4(col * c.a, c.a);
}`;

function paintEnvelope(c: HTMLCanvasElement, w: number, h: number, name: string) {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  c.width = w * dpr;
  c.height = h * dpr;
  const x = c.getContext('2d')!;
  x.scale(dpr, dpr);
  const ew = Math.min(w * 0.78, 600),
    eh = ew / 1.55;
  const ex = (w - ew) / 2,
    ey = (h - eh) / 2 - h * 0.03;
  // soft shadow on the table
  x.save();
  x.shadowColor = 'rgba(0,0,0,0.55)';
  x.shadowBlur = 40;
  x.shadowOffsetY = 18;
  x.fillStyle = '#efe4cf';
  x.fillRect(ex, ey, ew, eh);
  x.restore();
  // paper with warm candle-side light and fibres
  const g = x.createLinearGradient(ex + ew, ey, ex, ey + eh);
  g.addColorStop(0, '#f6ead0');
  g.addColorStop(0.55, '#eadcbf');
  g.addColorStop(1, '#d9c7a6');
  x.fillStyle = g;
  x.fillRect(ex, ey, ew, eh);
  x.globalAlpha = 0.18;
  x.strokeStyle = '#a88c60';
  x.lineWidth = 0.6;
  for (let i = 0; i < 260; i++) {
    const fx = ex + Math.random() * ew,
      fy = ey + Math.random() * eh,
      a = Math.random() * Math.PI;
    x.beginPath();
    x.moveTo(fx, fy);
    x.lineTo(fx + Math.cos(a) * 10, fy + Math.sin(a) * 10);
    x.stroke();
  }
  x.globalAlpha = 1;
  // flap
  x.strokeStyle = 'rgba(120,96,60,0.35)';
  x.lineWidth = 1;
  x.beginPath();
  x.moveTo(ex + 2, ey + 2);
  x.lineTo(ex + ew / 2, ey + eh * 0.56);
  x.lineTo(ex + ew - 2, ey + 2);
  x.stroke();
  const fg = x.createLinearGradient(0, ey, 0, ey + eh * 0.56);
  fg.addColorStop(0, 'rgba(255,248,230,0.35)');
  fg.addColorStop(1, 'rgba(160,130,90,0.12)');
  x.fillStyle = fg;
  x.beginPath();
  x.moveTo(ex, ey);
  x.lineTo(ex + ew / 2, ey + eh * 0.56);
  x.lineTo(ex + ew, ey);
  x.fill();
  x.beginPath();
  x.moveTo(ex, ey + eh);
  x.lineTo(ex + ew * 0.42, ey + eh * 0.5);
  x.moveTo(ex + ew, ey + eh);
  x.lineTo(ex + ew * 0.58, ey + eh * 0.5);
  x.strokeStyle = 'rgba(120,96,60,0.2)';
  x.stroke();
  // a little constellation stamp in the corner
  const sx = ex + ew - 74,
    sy = ey + 18;
  x.strokeStyle = 'rgba(30,42,68,0.55)';
  x.setLineDash([3, 3]);
  x.strokeRect(sx, sy, 56, 66);
  x.setLineDash([]);
  x.fillStyle = 'rgba(30,42,68,0.85)';
  x.fillRect(sx + 4, sy + 4, 48, 58);
  const pts = [
    [0.15, 0.3],
    [0.32, 0.22],
    [0.5, 0.35],
    [0.66, 0.28],
    [0.78, 0.55],
    [0.62, 0.74],
  ];
  x.strokeStyle = 'rgba(232,213,160,0.7)';
  x.beginPath();
  pts.forEach(([px, py], i) => (i ? x.lineTo(sx + 4 + px * 48, sy + 4 + py * 58) : x.moveTo(sx + 4 + px * 48, sy + 4 + py * 58)));
  x.stroke();
  x.fillStyle = '#f4ead0';
  pts.forEach(([px, py]) => {
    x.beginPath();
    x.arc(sx + 4 + px * 48, sy + 4 + py * 58, 1.6, 0, Math.PI * 2);
    x.fill();
  });
  // address
  x.fillStyle = '#3a2e22';
  x.font = `${Math.round(ew * 0.085)}px 'Mrs Saint Delafield', cursive`;
  x.textAlign = 'center';
  x.fillText(name, ex + ew / 2, ey + eh * 0.83);
  // wax seal
  const seal = { x: ex + ew / 2, y: ey + eh * 0.56 };
  drawSeal(x, seal.x, seal.y, ew * 0.07, 'sunflower');
  return { seal: { x: seal.x / w, y: seal.y / h }, rect: [ex / w, ey / h, (ex + ew) / w, (ey + eh) / h] as [number, number, number, number], sealR: ew * 0.07 };
}

export default function Entrance({ onDone }: { onDone: () => void }) {
  const pack = usePrivate((s) => s.pack);
  const motion = useSettings((s) => s.motion);
  const visits = useSettings((s) => s.visits);
  const reduced = prefersReducedMotion(motion);
  const glRef = useRef<HTMLCanvasElement>(null);
  const emberRef = useRef<HTMLCanvasElement>(null);
  const [phase, setPhase] = useState<'idle' | 'warming' | 'burning' | 'revealed' | 'leaving'>('idle');
  const [sealPos, setSealPos] = useState({ x: 0.5, y: 0.5, r: 30 });
  const start = useRef<() => void>(() => {});
  const lines = pack?.welcomeLines?.length ? pack.welcomeLines : PUBLIC_DEFAULTS.welcomeLines;
  const welcome = lines[visits % lines.length];
  const name = pack?.recipientName ? `for ${pack.recipientName}` : 'for you';

  const finish = useCallback(() => {
    setPhase('leaving');
    setTimeout(onDone, reduced ? 200 : 1100);
  }, [onDone, reduced]);

  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (e.key === 'Escape') finish();
      if ((e.key === 'Enter' || e.key === ' ') && phase === 'idle') {
        e.preventDefault();
        start.current();
      }
    };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [finish, phase]);

  useEffect(() => {
    const canvas = glRef.current!;
    const embers = emberRef.current!;
    const W = window.innerWidth,
      H = window.innerHeight;
    const tex = document.createElement('canvas');
    let raf = 0;
    let disposed = false;
    const setup = () => {
      const info = paintEnvelope(tex, W, H, name);
      setSealPos({ x: info.seal.x, y: info.seal.y, r: info.sealR });
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      canvas.width = W * dpr;
      canvas.height = H * dpr;
      embers.width = W * dpr;
      embers.height = H * dpr;
      const gl = canvas.getContext('webgl', { premultipliedAlpha: true, alpha: true, antialias: false });
      const ectx = embers.getContext('2d')!;
      ectx.scale(dpr, dpr);
      if (!gl) {
        // no WebGL: show the painted envelope, fade it on start
        const c2 = canvas.getContext('2d');
        c2?.drawImage(tex, 0, 0, canvas.width, canvas.height);
        start.current = () => {
          sfx('envelope');
          setPhase('burning');
          canvas.style.transition = 'opacity 1.4s';
          canvas.style.opacity = '0';
          setTimeout(() => setPhase('revealed'), 1400);
        };
        return;
      }
      const sh = (type: number, src: string) => {
        const s = gl.createShader(type)!;
        gl.shaderSource(s, src);
        gl.compileShader(s);
        return s;
      };
      const prog = gl.createProgram()!;
      gl.attachShader(prog, sh(gl.VERTEX_SHADER, VERT));
      gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FRAG));
      gl.linkProgram(prog);
      gl.useProgram(prog);
      const buf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
      const loc = gl.getAttribLocation(prog, 'p');
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
      const t = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, tex);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      const U = (n: string) => gl.getUniformLocation(prog, n);
      gl.uniform2f(U('origin'), info.seal.x, info.seal.y);
      gl.uniform2f(U('res'), W, H);
      gl.uniform4f(U('rect'), ...info.rect);
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      const draw = (tt: number, pre: number) => {
        gl.clearColor(0, 0, 0, 0);
        gl.clear(gl.COLOR_BUFFER_BIT);
        gl.uniform1f(U('t'), tt);
        gl.uniform1f(U('pre'), pre);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      };
      draw(0, 0);
      const parts: { x: number; y: number; vx: number; vy: number; life: number; max: number; s: number }[] = [];
      start.current = () => {
        if (disposed) return;
        sfx('envelope');
        setPhase('warming');
        const t0 = performance.now();
        const WARM = reduced ? 0 : 1100,
          BURN = reduced ? 0 : 3400;
        if (reduced) {
          canvas.style.transition = 'opacity .6s';
          canvas.style.opacity = '0';
          setPhase('revealed');
          return;
        }
        let lastEmberSfx = 0;
        const loop = (now: number) => {
          if (disposed) return;
          const e = now - t0;
          let tt = 0,
            pre = Math.min(1, e / WARM);
          if (e > WARM) {
            const k = Math.min(1, (e - WARM) / BURN);
            tt = Math.pow(k, 1.6) * 1.9;
            setPhase((ph) => (ph === 'warming' ? 'burning' : ph));
            // embers spawn along the burning front
            const aspect = W / H;
            for (let i = 0; i < 7; i++) {
              const a = Math.random() * Math.PI * 2;
              const rr = Math.max(0, tt - Math.random() * 0.3);
              const px = (info.seal.x + (Math.cos(a) * rr) / aspect) * W;
              const py = (info.seal.y + Math.sin(a) * rr) * H;
              if (px < info.rect[0] * W || px > info.rect[2] * W || py < info.rect[1] * H || py > info.rect[3] * H) continue;
              parts.push({ x: px, y: py, vx: (Math.random() - 0.5) * 0.6, vy: -0.6 - Math.random() * 1.4, life: 0, max: 50 + Math.random() * 70, s: 0.6 + Math.random() * 1.8 });
            }
            if (now - lastEmberSfx > 450) {
              sfx('ember');
              lastEmberSfx = now;
            }
          }
          draw(tt, pre);
          ectx.clearRect(0, 0, W, H);
          ectx.globalCompositeOperation = 'lighter';
          for (let i = parts.length - 1; i >= 0; i--) {
            const p = parts[i];
            p.life++;
            p.x += p.vx + Math.sin(p.life * 0.1) * 0.3;
            p.y += p.vy;
            p.vy *= 0.995;
            const a = 1 - p.life / p.max;
            if (a <= 0) {
              parts.splice(i, 1);
              continue;
            }
            const g = ectx.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.s * 4);
            g.addColorStop(0, `rgba(255,210,140,${a})`);
            g.addColorStop(0.4, `rgba(255,120,40,${a * 0.6})`);
            g.addColorStop(1, 'rgba(255,80,20,0)');
            ectx.fillStyle = g;
            ectx.fillRect(p.x - p.s * 4, p.y - p.s * 4, p.s * 8, p.s * 8);
          }
          ectx.globalCompositeOperation = 'source-over';
          if (e < WARM + BURN + 1800) raf = requestAnimationFrame(loop);
          else setPhase('revealed');
          if (e > WARM + BURN * 0.72) setPhase((ph) => (ph === 'burning' || ph === 'warming' ? 'revealed' : ph));
        };
        raf = requestAnimationFrame(loop);
      };
    };
    // wait for the script font so the address renders in calligraphy
    (document.fonts?.load ? document.fonts.load("40px 'Mrs Saint Delafield'") : Promise.resolve()).catch(() => {}).finally(() => !disposed && setup());
    return () => {
      disposed = true;
      cancelAnimationFrame(raf);
      // release the entrance's GL context right away so it never counts against the browser's limit
      (canvas.getContext('webgl') as WebGLRenderingContext | null)?.getExtension('WEBGL_lose_context')?.loseContext();
    };
  }, [name, reduced]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className={'entrance phase-' + phase} role="dialog" aria-modal="true" aria-label="A letter for you">
      <div className="entrance-room" aria-hidden="true" />
      <div className="entrance-reveal">
        <p className="eyebrow">a little world, made for you</p>
        <h1 className="display entrance-title">
          {TITLE.split(' ').map((w, i) => (
            <span key={i} style={{ animationDelay: `${0.25 + i * 0.12}s` }}>
              {w}
            </span>
          ))}
        </h1>
        <p className="entrance-welcome serif">{welcome}</p>
        <button className="btn gold entrance-enter" onClick={finish}>
          Open your flowers
        </button>
      </div>
      <canvas ref={glRef} className="entrance-gl" aria-hidden="true" />
      <canvas ref={emberRef} className="entrance-embers" aria-hidden="true" />
      <div className="candle" aria-hidden="true">
        <div className="candle-glow" />
        <div className="flame">
          <div className="flame-core" />
        </div>
        <div className="wick" />
        <div className="wax" />
        <div className="candle-dish" />
      </div>
      {phase === 'idle' && (
        <button className="seal-hit" style={{ left: `${sealPos.x * 100}%`, top: `${sealPos.y * 100}%`, width: sealPos.r * 2.6, height: sealPos.r * 2.6 }} onClick={() => start.current()} aria-label="Break the seal and open the letter">
          <span className="seal-ring" />
        </button>
      )}
      {phase === 'idle' && <p className="entrance-hint">Touch the seal</p>}
      <button className="btn small ghost entrance-skip" onClick={finish}>
        Skip
      </button>
    </div>
  );
}
