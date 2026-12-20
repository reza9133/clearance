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
  const [src, setSrc] = useState(null);      // object URL of the fully downloaded video
  const [loadPct, setLoadPct] = useState(0);
  const pending = useRef(null);              // seek/play requested before the video was ready
  const videoUrl = `${base}demo/clearance-demo.mp4`;

  // Many static hosts, CDNs and gateways do not answer HTTP Range requests, and then the browser cannot seek: every
  // jump restarts the video at 0:00. The file is small (about 6 MB), so download it whole and play it from memory.
  // Seeking then works the same on every host, including ones that ignore Range.
  useEffect(() => {
    let dead = false;
    let url = null;
    const ctl = new AbortController();
    (async () => {
      try {
        const r = await fetch(videoUrl, { signal: ctl.signal });
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        const total = Number(r.headers.get("content-length")) || 0;
        let blob;
        if (r.body && total) {
          const reader = r.body.getReader();
          const parts = [];
          let got = 0;
          for (;;) {
            const { done, value } = await reader.read();
            if (done) break;
            parts.push(value);
            got += value.length;
            if (!dead) setLoadPct(Math.min(100, Math.round((got / total) * 100)));
          }
          blob = new Blob(parts, { type: "video/mp4" });
        } else {
          blob = new Blob([await r.arrayBuffer()], { type: "video/mp4" });
        }
        if (dead) return;
        url = URL.createObjectURL(blob);
        setSrc(url);
      } catch (e) {
        if (!dead && e.name !== "AbortError") setSrc(videoUrl); // fall back to plain streaming
      }
    })();
    return () => { dead = true; ctl.abort(); if (url) URL.revokeObjectURL(url); };
  }, [videoUrl]);

  useEffect(() => {
    fetch(`${base}demo/chapters.json`).then((r) => (r.ok ? r.json() : [])).then(setChapters).catch(() => {});
  }, []);

  const seekTo = useCallback((t, play = true) => {
    const el = v.current;
    if (!el) return;
    setStarted(true);
    const d = el.duration;
    if (!src || !Number.isFinite(d) || d <= 0 || el.readyState < 1) {
      // Not ready yet: remember the request and apply it as soon as the metadata is there.
      pending.current = { t: Math.max(0, t), play };
      setCur(Math.max(0, t));
      return;
    }
    const target = Math.min(Math.max(0, t), d - 0.05);
    try { el.currentTime = target; } catch { pending.current = { t: target, play }; }
    setCur(target);
    if (play) el.play().catch(() => {});
  }, [src]);

  const applyPending = (el) => {
    const p = pending.current;
    if (!p) return;
    pending.current = null;
    const d = el.duration;
    try { el.currentTime = Math.min(p.t, Number.isFinite(d) && d > 0 ? d - 0.05 : p.t); } catch { /* ignore */ }
    setCur(el.currentTime);
    if (p.play) el.play().catch(() => {});
  };

  const toggle = useCallback(() => {
    const el = v.current;
    if (!el) return;
    setStarted(true);
    if (!src) { pending.current = { t: pending.current?.t ?? 0, play: true }; return; }
    if (el.paused) el.play().catch(() => {}); else el.pause();
  }, [src]);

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
          src={src || undefined}
          preload="auto"
          playsInline
          poster={`${base}demo/poster.jpg`}
          muted={muted}
          onClick={toggle}
          onLoadedMetadata={(e) => { setDur(e.currentTarget.duration); e.currentTarget.playbackRate = rate; applyPending(e.currentTarget); }}
          onCanPlay={(e) => applyPending(e.currentTarget)}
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
        />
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
            {!src && <span style={{ opacity: .75 }}>Loading video… {loadPct}%</span>}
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
