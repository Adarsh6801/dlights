'use client';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import LAMPS from './heroLamps';
import { createMixer } from './lightMixer';

const WARM = [1, 0.5, 0.16], RED = [0.8, 0.02, 0.01], GREEN = [0.02, 0.5, 0.07], BLUE = [0.04, 0.13, 1.1], WHITE = [0.8, 0.9, 1.05];
const COLOURS = { Warm: [WARM, WARM, WARM], Multicolour: [RED, GREEN, BLUE], Blue: [BLUE, BLUE, BLUE], White: [WHITE, WHITE, WHITE] };
const SWATCH = { Warm: '#ffb765', Multicolour: 'conic-gradient(#ff3b2a 0 33%,#23c25a 0 66%,#2c62ff 0)', Blue: '#2c62ff', White: '#eef4ff' };
const clamp = (x) => Math.max(0, Math.min(1, x));
const ease = (x) => { const t = clamp(x); return t * t * (3 - 2 * t); };
const wave = (x) => 0.5 + 0.5 * Math.sin(x);

/** How bright a bulb is `t` seconds after its switch: two tries that fail, then it catches. */
function strike(t) {
  if (t < 0) return 0;
  if (t < 0.22) return 0.32 * Math.sin((t / 0.22) * Math.PI);
  if (t < 0.6) return 0.02;
  if (t < 0.95) return 0.62 * Math.sin(((t - 0.6) / 0.35) * Math.PI);
  if (t < 1.25) return 0.04;
  return ease((t - 1.25) / 0.4) * (1 + 0.35 * Math.exp(-(t - 1.65) * (t - 1.65) * 14));
}
const ORDER = [0.32, 0.05, 0.48, 0.2, 0.6, 0.12, 0.4, 0, 0.54]; // seconds, so they do not start together
const CURTAIN = 2.2, NAME = 3.1;
let played = false; // coming back from another page plays a quicker start

export default function Hero({ name }) {
  const wrap = useRef(null), canvas = useRef(null), sign = useRef(null), choice = useRef(null), touch = useRef(null);
  const [lit, setLit] = useState(false);
  const [ready, setReady] = useState(false);
  const [still, setStill] = useState('poster'); // 'full' has every light on, for when the live version cannot run
  const [picked, setPicked] = useState('Warm');
  const [tapped, setTapped] = useState(false);
  const [tallView, setTallView] = useState(false);

  useEffect(() => {
    const el = canvas.current, calm = matchMedia('(prefers-reduced-motion: reduce)'), tall = matchMedia('(max-aspect-ratio: 4/5)');
    let mixer, scene, buttons = [], levels, boost, dip, held;
    let frame = 0, dead = false, visible = true, last = 0, time = 0, age = 0, eased = 0, scrollY = window.scrollY, run = 0, placed = '', named = false, auto = 'Warm';
    const tint = COLOURS.Warm.map((c) => [...c]);
    const pace = played ? 2.4 : 1;
    const set = (i, k, c) => { for (let j = 0; j < 3; j++) levels[i * 3 + j] = c ? k * c[j] : k; };
    const showName = () => { if (!named) { named = true; played = true; setLit(true); } };

    // puts a real button over each bulb, wherever the picture is cropped or zoomed to
    const place = (zoom) => {
      const W = el.clientWidth, H = el.clientHeight, key = `${W} ${H} ${zoom.toFixed(4)}`;
      if (key === placed) return;
      placed = key;
      const r = W / H, vw = Math.min(1, r / scene.ratio) / zoom, vh = Math.min(1, scene.ratio / r) / zoom;
      scene.lamps.forEach((l, i) => {
        const b = buttons[i];
        if (!b) return;
        const h = ((l.end - l.top) / vh) * H, w = Math.max(44, h * 0.6), x = ((l.x - (1 - vw) / 2) / vw) * W, y = (l.top / vh) * H;
        b.style.width = `${w}px`; b.style.height = `${h}px`; b.style.transform = `translate(${x - w / 2}px,${y}px)`;
        b.disabled = x < 0 || x > W;
      });
    };

    const tick = (now) => {
      frame = 0;
      if (!mixer || dead) return;
      const quiet = calm.matches;
      if (now - last < 28 && !quiet) { frame = requestAnimationFrame(tick); return; } // 30 updates a second is enough for lamps
      const dt = Math.min(0.05, (now - last) / 1000 || 0.033); last = now;
      age = quiet ? 99 : age + dt * pace;
      const box = wrap.current.getBoundingClientRect(), room = box.height - window.innerHeight;
      const p = quiet ? 0 : room > 0 ? clamp(-box.top / room) : 0;
      eased += (p - eased) * Math.min(1, dt * 7);
      // scrolling pushes the chase along; the cap keeps it under three flashes a second
      time += dt + Math.min(0.018, Math.abs(window.scrollY - scrollY) * 0.0005); scrollY = window.scrollY;

      set(0, 1);
      const down = ease(eased / 0.45); // the bulbs soften as the light runs down the curtain
      let extra = 0;
      const n = scene.lamps.length;
      for (let i = 0; i < n; i++) {
        held[i] = Math.max(0, held[i] - dt); dip[i] = Math.max(0, dip[i] - dt / 0.2);
        if (!held[i]) boost[i] *= Math.exp(-dt / 2.5);
        const steady = quiet ? 1 : 0.9 + 0.1 * wave(time * 1.3 + i * 2.1);
        set(1 + i, strike(age - ORDER[i % ORDER.length]) * steady * (1 - 0.35 * down + boost[i]) * (1 - 0.8 * dip[i]) * 0.66);
        buttons[i]?.style.setProperty('--b', (Math.min(1, boost[i] / 2.6) * (1 - 0.8 * dip[i])).toFixed(2));
        extra += boost[i];
      }
      const next = eased < 0.5 ? 'Warm' : eased < 0.76 ? 'Multicolour' : 'Blue'; // scrolling changes the curtain until a colour is picked
      if (!choice.current && next !== auto) { auto = next; setPicked(next); }
      const goal = COLOURS[choice.current || auto];
      for (let g = 0; g < 3; g++) {
        for (let j = 0; j < 3; j++) tint[g][j] += (goal[g][j] - tint[g][j]) * Math.min(1, quiet ? 1 : dt * 5);
        const on = ease((age - CURTAIN - g * 0.22) / 0.45);
        set(1 + n + g, on * (quiet ? 0.8 : 0.3 - 0.18 * down + (0.85 + 0.25 * down) * Math.pow(wave(time * 4.4 - g * 2.094), 1.7)), tint[g]);
      }
      if (age > NAME) showName();
      sign.current.style.setProperty('--glow', Math.min(1, 0.45 + extra * 0.14).toFixed(3));
      const zoom = 1 + 0.1 * ease(eased);
      // the start-up lights the top of the curtain; scrolling carries the light down to the floor
      const top = scene.ratio > 1 ? 0.36 : 0.26, front = quiet ? 1.3 : top * ease((age - CURTAIN) / 0.9) + (1.2 - top) * clamp(eased / 0.45);
      mixer.draw(levels, zoom, [0.5, 0], quiet ? 0 : time % 10, front); place(zoom);
      if (visible && !quiet) frame = requestAnimationFrame(tick);
    };
    const redraw = () => { cancelAnimationFrame(frame); frame = 0; if (mixer) { last = 0; tick(performance.now()); } };
    const wake = () => { if (!frame && mixer) redraw(); };
    const start = async () => {
      const mine = ++run, wide = !tall.matches, data = wide ? LAMPS.wide : LAMPS.tall;
      setTallView(!wide);
      const names = ['amb', ...data.lamps.map((_, i) => `b${i}`), 's0', 's1', 's2'];
      const m = await createMixer(el, wide ? 'hero' : 'hero-p', names, () => dead || mine !== run).catch(() => null);
      if (dead || mine !== run) return;
      if (!m) { setStill('full'); showName(); return; }
      scene = data; levels = new Float32Array(names.length * 3); boost = data.lamps.map(() => 0); dip = data.lamps.map(() => 0); held = data.lamps.map(() => 0);
      buttons = [...wrap.current.querySelectorAll('.lamp')]; placed = '';
      mixer = m; mixer.size(); redraw(); // draw once before the canvas is revealed
      setReady(true);
    };
    touch.current = (i) => {
      if (!mixer) return;
      boost[i] = Math.min(2.6, boost[i] + 0.65); held[i] = 3; dip[i] = calm.matches ? 0 : 1;
      navigator.vibrate?.(8); setTapped(true); wake();
      if (calm.matches) { clearTimeout(rest); rest = setTimeout(() => { boost.fill(0); wake(); }, 4000); }
    };
    let rest;
    start();
    const late = setTimeout(showName, 7000); // never keep the name back on a very slow connection
    const again = () => { mixer = null; start(); };
    const lost = (e) => { e.preventDefault(); mixer = null; setReady(false); setStill('full'); };
    const size = new ResizeObserver(() => { if (mixer) { mixer.size(); redraw(); } }); size.observe(el);
    const seen = new IntersectionObserver(([e]) => { visible = e.isIntersecting; if (visible) wake(); }); seen.observe(wrap.current);
    tall.addEventListener('change', again); calm.addEventListener('change', wake); el.addEventListener('webglcontextlost', lost); el.addEventListener('webglcontextrestored', again); window.addEventListener('dl-colour', wake);
    return () => {
      dead = true; cancelAnimationFrame(frame); clearTimeout(late); clearTimeout(rest); size.disconnect(); seen.disconnect();
      tall.removeEventListener('change', again); calm.removeEventListener('change', wake); el.removeEventListener('webglcontextlost', lost); el.removeEventListener('webglcontextrestored', again); window.removeEventListener('dl-colour', wake);
    };
  }, []);

  const pick = (c) => { choice.current = c; setPicked(c); window.dispatchEvent(new Event('dl-colour')); };
  const lamps = (tallView ? LAMPS.tall : LAMPS.wide).lamps;
  return (
    <section className={`hero ${lit ? 'lit' : ''}`} ref={wrap}>
      <noscript><style>{'.sign h1,.sign p,.sign .row{opacity:1!important;visibility:visible!important}'}</style></noscript>
      <div className="stage">
        <picture><source media="(max-aspect-ratio: 4/5)" srcSet={`/renders/hero-p-${still}.webp`} /><img src={`/renders/hero-${still}.webp`} alt="" fetchPriority="high" /></picture>
        <canvas ref={canvas} className={ready ? 'on' : ''} aria-hidden="true" />
        {LAMPS.wide.lamps.map((_, i) => <button key={i} type="button" className={`lamp ${lamps[i]?.tint}`} hidden={!lamps[i] || !ready} aria-label={`Brighten the ${lamps[i]?.tint} bulb`} onClick={() => touch.current?.(i)} />)}
        <div className="sign" ref={sign}>
          <h1 data-name={name} style={{ '--n': Math.max(6, name.length) }}>{name}</h1>
          <p>Wedding and festival lights to rent or buy, and electricals for every day.</p>
          <div className="row">
            <Link className="btn" href="/shop?mode=rent">Rent lights</Link>
            <Link className="btn glassy" href="/shop?mode=buy">Shop to buy</Link>
          </div>
        </div>
        <div className="play" hidden={still === 'full' && !ready}>
          <p className={tapped ? 'gone' : ''}>Tap the bulbs, and scroll to run the lights</p>
          <div className="swatches" role="group" aria-label="Colour of the serial lights">
            {Object.keys(COLOURS).map((c) => <button key={c} type="button" title={c} aria-label={c} aria-pressed={picked === c} onClick={() => pick(c)} style={{ '--c': SWATCH[c] }} />)}
          </div>
        </div>
      </div>
    </section>
  );
}
