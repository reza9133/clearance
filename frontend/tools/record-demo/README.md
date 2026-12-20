# Re-recording the walkthrough video

The video on the Demo page is a real screen recording of this site running in **demo mode** (`?demo=1`, a simulated
chain, see `src/lib/demo.js`) with a fake EIP-6963 wallet injected by `fakewallet.js`. `overlay.js` adds the cursor and
the captions.

```bash
npm run build && npm run preview -- --port 4173 &      # serve the built site
pip install playwright && playwright install chromium
python tools/record-demo/record.py                      # writes ./out/*.webm and ./out/meta.json (chapter times)
ffmpeg -i out/page@*.webm -vf fps=20,scale=960:540 -c:v libx264 -crf 36 -pix_fmt yuv420p \
       -g 20 -keyint_min 20 -sc_threshold 0 -movflags +faststart -an public/demo/clearance-demo.mp4
```

`-g 20 -keyint_min 20` puts a keyframe every second and `+faststart` moves the index to the front of the file, so the
player can start from any second. Copy the chapter times from `out/meta.json` into `public/demo/chapters.json`.
