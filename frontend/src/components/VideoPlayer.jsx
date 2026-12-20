import { useCallback, useEffect, useRef, useState } from "react";

const base = import.meta.env.BASE_URL;
const fmt = (s) => {
  s = Math.max(0, Math.floor(s || 0));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
};

/*
 * A small player built for random access: the MP4 is encoded with a keyframe every second and the moov atom up front,
 * so any second can be played immediately. Click or drag the bar, press a chapter, or use the keyboard.
 */
export default function VideoPlayer({ compact = false }) {
  const v = useRef(null);
  const seekRef = useRef(null);
  const [chapters, setChapters] = useState([]);
  const [cur, setCur] = useState(0);
  const [dur, setDur] = useState(0);
  const [buf, setBuf] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [started, setStarted] = useState(false);
  const [rate, setRate] = useState(1);
  const [muted, setMuted] = useState(false);
  const dragging = useRef(false);
  const wrap = useRef(null);

  useEffect(() => {
    fetch(`${base}demo/chapters.json`).then((r) => (r.ok ? r.json() : [])).then(setChapters).catch(() => {});
  }, []);

  const seekTo = useCallback((t, play = true) => {
    const el = v.current;
    if (!el) return;
    const d = el.duration || dur || 0;
    el.currentTime = Math.min(Math.max(0, t), d ? d - 0.05 : t);
    setCur(el.currentTime);
    setStarted(true);
    if (play) el.play().catch(() => {});
  }, [dur]);

  const toggle = useCallback(() => {
    const el = v.current;
    if (!el) return;
    setStarted(true);
    if (el.paused) el.play().catch(() => {}); else el.pause();
  }, []);

  const pointerSeek = (e) => {
    const r = seekRef.current.getBoundingClientRect();
    const x = Math.min(Math.max(0, e.clientX - r.left), r.width);
    seekTo((x / r.width) * (v.current?.duration || dur || 0), !v.current?.paused || !started ? true : false);
  };

  const onKey = (e) => {
    if (["INPUT", "SELECT", "TEXTAREA"].includes(e.target.tagName)) return;
    const el = v.current;
    if (!el) return;
    const k = e.key;
    if (k === " " || k === "k") { e.preventDefault(); toggle(); }
    else if (k === "ArrowRight") { e.preventDefault(); seekTo(el.currentTime + 5, !el.paused); }
    else if (k === "ArrowLeft") { e.preventDefault(); seekTo(el.currentTime - 5, !el.paused); }
    else if (k === "l") seekTo(el.currentTime + 10, !el.paused);
    else if (k === "j") seekTo(el.currentTime - 10, !el.paused);
    else if (k === "m") setMuted((m) => !m);
    else if (k === "f") fullscreen();
    else if (/^[0-9]$/.test(k) && el.duration) seekTo((Number(k) / 10) * el.duration, !el.paused);
  };

  const fullscreen = () => {
    const el = wrap.current;
    if (!document.fullscreenElement) el?.requestFullscreen?.(); else document.exitFullscreen?.();
  };

  const active = chapters.reduce((a, c, i) => (cur >= c.t ? i : a), -1);
  const pct = dur ? (cur / dur) * 100 : 0;

  return (
    <div>
      <div className="player" ref={wrap} tabIndex={0} onKeyDown={onKey} aria-label="Clearance video walkthrough">
        <video
          ref={v}
          preload="metadata"
          playsInline
          poster={`${base}demo/poster.jpg`}
          muted={muted}
          onClick={toggle}
          onLoadedMetadata={(e) => setDur(e.currentTarget.duration)}
          onDurationChange={(e) => setDur(e.currentTarget.duration)}
          onTimeUpdate={(e) => { if (!dragging.current) setCur(e.currentTarget.currentTime); }}
          onProgress={(e) => {
            const b = e.currentTarget.buffered;
            const t = e.currentTarget.currentTime;
            for (let i = 0; i < b.length; i++) if (b.start(i) <= t + 0.5 && b.end(i) >= t) setBuf(b.end(i));
          }}
          onPlay={() => setPlaying(true)}
          onPause={() => setPlaying(false)}
          onEnded={() => setPlaying(false)}
        >
          <source src={`${base}demo/clearance-demo.mp4`} type="video/mp4" />
        </video>
        {!started && !playing && (
          <button className="big" onClick={toggle} aria-label="Play the walkthrough"><span>▶</span></button>
        )}
        <div className="bar">
          <div
            className="seek"
            ref={seekRef}
            role="slider"
            aria-label="Seek"
            aria-valuemin={0}
            aria-valuemax={Math.round(dur)}
            aria-valuenow={Math.round(cur)}
            onPointerDown={(e) => { dragging.current = true; e.currentTarget.setPointerCapture(e.pointerId); pointerSeek(e); }}
            onPointerMove={(e) => { if (dragging.current) { const r = seekRef.current.getBoundingClientRect(); setCur((Math.min(Math.max(0, e.clientX - r.left), r.width) / r.width) * dur); } }}
            onPointerUp={(e) => { if (dragging.current) { dragging.current = false; pointerSeek(e); } }}
          >
            <div className="track">
              <div className="buf" style={{ width: `${dur ? (buf / dur) * 100 : 0}%` }} />
              <div className="fillbar" style={{ width: `${pct}%` }} />
              {dur > 0 && chapters.slice(1).map((c) => <span key={c.t} className="tick" style={{ left: `${(c.t / dur) * 100}%` }} />)}
              <span className="knob" style={{ left: `${pct}%` }} />
            </div>
          </div>
          <div className="ctl">
            <button onClick={toggle} aria-label={playing ? "Pause" : "Play"}>{playing ? "❚❚" : "▶"}</button>
            <button onClick={() => seekTo(cur - 10, playing)} aria-label="Back 10 seconds">⟲ 10</button>
            <button onClick={() => seekTo(cur + 10, playing)} aria-label="Forward 10 seconds">10 ⟳</button>
            <span>{fmt(cur)} / {fmt(dur)}</span>
            <span style={{ opacity: .75 }}>{active >= 0 ? chapters[active].title : ""}</span>
            <span style={{ marginLeft: "auto" }} />
            <select value={rate} onChange={(e) => { const r = Number(e.target.value); setRate(r); if (v.current) v.current.playbackRate = r; }} aria-label="Speed">
              {[0.75, 1, 1.25, 1.5, 2].map((r) => <option key={r} value={r}>{r}×</option>)}
            </select>
            <button onClick={() => setMuted((m) => !m)} aria-label="Mute">{muted ? "🔇" : "🔊"}</button>
            <button onClick={fullscreen} aria-label="Fullscreen">⛶</button>
          </div>
        </div>
      </div>
      {!!chapters.length && (
        <div className="chapters" role="list">
          {(compact ? chapters : chapters).map((c, i) => (
            <button key={c.t} role="listitem" className={i === active ? "on" : ""} onClick={() => { wrap.current?.scrollIntoView({ block: "nearest", behavior: "smooth" }); seekTo(c.t); }}>
              <span className="tm">{fmt(c.t)}</span>
              <span><b>{c.title}</b><span className="d">{c.text}</span></span>
              <span className="small muted">Play from here ▶</span>
            </button>
          ))}
        </div>
      )}
      <p className="small muted" style={{ marginTop: 12 }}>Keyboard: Space play/pause · ← → 5 s · J / L 10 s · 0–9 jump to 0–90% · F fullscreen · M mute.</p>
    </div>
  );
}
