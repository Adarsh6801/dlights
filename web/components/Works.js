'use client';
import { useEffect, useRef, useState } from 'react';

const about = (w) => [w.title, w.place].filter(Boolean).join(', ');

/** Jobs as cards. Opening one shows all its photos full size, to swipe or step through. */
export default function Works({ works, heading: H = 'h2' }) {
  const [open, setOpen] = useState(null);
  return (
    <>
      <ul className="works">{works.map((w) => (
        <li key={w._id}><button type="button" className="work" aria-haspopup="dialog" onClick={() => setOpen(w)}>
          <span className="tile"><img className="art" src={w.photos[0]} alt="" loading="lazy" />{w.photos.length > 1 && <b>{w.photos.length} photos</b>}</span>
          <H>{w.title}</H>
          {w.place && <span className="place">{w.place}</span>}
        </button></li>
      ))}</ul>
      {open && <Viewer work={open} onClose={() => setOpen(null)} />}
    </>
  );
}

function Viewer({ work, onClose }) {
  const box = useRef(null), strip = useRef(null);
  const [at, setAt] = useState(0);
  const n = work.photos.length;
  useEffect(() => {
    const d = box.current;
    if (!d.open) d.showModal();
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = ''; };
  }, []);
  const seen = () => Math.round(strip.current.scrollLeft / strip.current.clientWidth);
  // jumps rather than glides, so quick taps add up and the number always matches the photo
  const go = (step) => { strip.current.scrollTo({ left: (seen() + step) * strip.current.clientWidth, behavior: 'instant' }); setAt(seen()); };
  const key = (e) => {
    const step = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
    if (step) { e.preventDefault(); go(step); }
  };
  return (
    <dialog ref={box} className="viewer" aria-label={about(work)} onClose={onClose} onKeyDown={key}>
      <div className="viewer-top"><p><b>{work.title}</b>{work.place && <span>{work.place}</span>}</p>
        <button type="button" aria-label="Close photos" onClick={() => box.current.close()}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 5l14 14M19 5L5 19" /></svg></button></div>
      <div className="strip" ref={strip} onScroll={() => setAt(seen())}>
        {work.photos.map((src, i) => <div key={src}><img src={src} alt={`${about(work)}, photo ${i + 1} of ${n}`} loading={i < 2 ? 'eager' : 'lazy'} /></div>)}
      </div>
      {n > 1 && <div className="viewer-nav">
        <button type="button" aria-label="Previous photo" disabled={at === 0} onClick={() => go(-1)}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7" /></svg></button>
        <span role="status">{at + 1} of {n}</span>
        <button type="button" aria-label="Next photo" disabled={at === n - 1} onClick={() => go(1)}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7" /></svg></button>
      </div>}
    </dialog>
  );
}
