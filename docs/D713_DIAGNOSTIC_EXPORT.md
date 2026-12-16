# D7.13 — local Diagnostic Export

Select D7.4 (frozen reference) or D7.9, enable Diagnostic Export before running, then download the ZIP. No upload or additional inference is performed by export. Exact source File bytes are retained only in the page; the diagnostic option is opt-in. The archive is private and should not be committed or attached to public issues.

The manifest records processing dimensions, ROI, engine, settings, metrics, and entry sizes. The original file is copied byte-for-byte, source-processing.png is the decoded/resized processing canvas, and result-current.png is straight RGBA without compositing. Initial and available C+/D7.2/D7.4 references are included. Alpha, hair segmenter, six global and six regional semantic confidence maps are saved as lossless grayscale PNGs (0–255). Regional class codes: 0 unselected, 1 candidate, 2 protected. ROI maps use ROI dimensions and coordinates in the manifest, not full-frame dimensions. C+ or no-hair results can be incomplete, explicitly marked in the manifest.

The D7.4 implementation is unchanged. Diagnostics do not assert visual quality or promise full hair coverage by the semantic model. The archive includes private source imagery and may consume extra memory, particularly at 12 MP. No private input or output is included in this repository.
