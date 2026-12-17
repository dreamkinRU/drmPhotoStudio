# D9 Zero Neural Engine — experimental candidate
Standalone: open v4/index.html in a modern browser. No models, CDN, inference runtimes, network or installation. CSP denies connections; file processing runs in a dedicated worker. v3.0 remains unchanged.

Algorithm: downsampled RGB border/foreground color clustering, edge-aware probability relaxation, connected components, nearest core samples and linear-light alpha projection. RGB lock defaults on; optional foreground-color reconstruction. Output preserves input dimensions, limited to 12 MP.

Limitations: border and color assumptions are not semantic recognition. Subject touching boundaries, similar colors, multiple objects and fine hair remain difficult. No claim of parity with D8.0. This is JavaScript, not WASM. Canvas export may round RGB at nonopaque pixels. Synthetic test and real-photo offline browser checks do not constitute visual acceptance. No private photos included. Do not tag v4.0 until real PNG quality is approved.
