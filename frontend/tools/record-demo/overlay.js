(() => {
  const css = `
  #__cur{position:fixed;left:0;top:0;width:26px;height:26px;z-index:2147483647;pointer-events:none;transform:translate(-100px,-100px);transition:none;filter:drop-shadow(0 2px 3px rgba(0,0,0,.35))}
  #__rip{position:fixed;z-index:2147483646;pointer-events:none;width:14px;height:14px;border-radius:50%;border:2px solid #110fff;background:rgba(17,15,255,.18);transform:translate(-50%,-50%) scale(.4);opacity:0}
  #__rip.go{animation:__rip .55s ease-out}
  @keyframes __rip{0%{opacity:.95;transform:translate(-50%,-50%) scale(.4)}100%{opacity:0;transform:translate(-50%,-50%) scale(3.2)}}
  #__cap{position:fixed;left:50%;bottom:26px;transform:translateX(-50%) translateY(14px);z-index:2147483645;pointer-events:none;opacity:0;transition:opacity .35s ease,transform .35s ease;width:min(820px,calc(100vw - 60px));
    background:#0c1030;color:#fff;border-left:5px solid #110fff;border-radius:3px;padding:14px 20px 14px 18px;box-shadow:0 24px 50px -16px rgba(12,16,48,.6);font-family:"IBM Plex Sans",system-ui,sans-serif}
  #__cap.on{opacity:1;transform:translateX(-50%) translateY(0)}
  #__cap .n{font-family:"Libre Caslon Display",Georgia,serif;font-size:15px;color:#c9b27a;letter-spacing:.03em}
  #__cap .t{font-family:"Libre Caslon Display",Georgia,serif;font-size:27px;line-height:1.15;margin:2px 0 4px}
  #__cap .d{font-size:15px;line-height:1.45;color:#d7daf0}
  #__bar{position:fixed;left:0;top:0;height:4px;background:#110fff;z-index:2147483647;width:0;pointer-events:none}`;
  const st = document.createElement('style'); st.textContent = css;
  const mount = () => {
    document.head.appendChild(st);
    const cur = document.createElement('div'); cur.id = '__cur';
    cur.innerHTML = '<svg viewBox="0 0 24 24" width="26" height="26"><path d="M4 2l15 9-6.5 1.6L9.8 19z" fill="#0c1030" stroke="#fff" stroke-width="1.6" stroke-linejoin="round"/></svg>';
    const rip = document.createElement('div'); rip.id = '__rip';
    const cap = document.createElement('div'); cap.id = '__cap';
    document.body.append(cur, rip, cap);
    window.addEventListener('mousemove', (e) => { cur.style.transform = `translate(${e.clientX - 4}px,${e.clientY - 2}px)`; }, true);
    window.addEventListener('mousedown', (e) => { rip.style.left = e.clientX + 'px'; rip.style.top = e.clientY + 'px'; rip.classList.remove('go'); void rip.offsetWidth; rip.classList.add('go'); }, true);
    window.__caption = (n, t, d) => { cap.classList.remove('on'); setTimeout(() => { cap.innerHTML = `<div class="n">${n}</div><div class="t">${t}</div><div class="d">${d}</div>`; cap.classList.add('on'); }, 220); };
    window.__captionOff = () => cap.classList.remove('on');
  };
  if (document.body) mount(); else document.addEventListener('DOMContentLoaded', mount);
})();
