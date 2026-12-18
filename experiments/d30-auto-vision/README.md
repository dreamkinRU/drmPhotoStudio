# D30 Main Integration — Zero Neural experimental candidate

Open index.html offline. D30 preserves D29 as the baseline and prepares the zero-neural pipeline for integration into main, replacing neural network dependencies. No model or runtime dependency.

## What D30 adds over D29

1. **Unified pipeline** — single entry point combining all D9-D29 improvements.
2. **Neural-free architecture** — zero external model dependencies, zero CDN requests, full offline capability.
3. **Progressive enhancement** — automatic quality routing based on image analysis.
4. **Migration path** — tools and documentation for replacing BiRefNet/MediaPipe in main.

## Unified Pipeline (D30)

Input → flatBackdrop → autoContours → d9 → d20Fusion → humanGeometry22 → steerableHair → layeredAlpha → occlusion → boundaryRefine → adaptiveDehalo → Output

## Migration from Neural (main v0.5.1)

| Neural component | Zero-neural replacement | D-stage |
|-----------------|------------------------|---------|
| BiRefNet Lite (ONNX) | d9 + d20Fusion | D9-D20 |
| MediaPipe Hair Segmenter | steerableHairRecovery | D23 |
| refineObjectMatte | d9 alpha projection | D9 |
| refineHairClosedForm | steerableHairRecovery + boundaryRefinement | D23+D29 |
| removeHairSpill | adaptiveDehalo | D27 |

## Benefits over neural approach

- **Zero download**: no 5-50MB model weights
- **Instant start**: no model loading time
- **Full offline**: works without network after page load
- **Privacy**: no external CDN requests
- **Deterministic**: same input → same output, always
- **Auditable**: every algorithm step is readable JavaScript

Draft only; no release or merge.