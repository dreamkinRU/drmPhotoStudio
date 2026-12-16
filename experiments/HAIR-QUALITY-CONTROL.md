# Hair Lab quality control — D7.4 / D7.9 / D7.10

D7.4 Auto is the frozen experimental quality reference. Keep D7.3, D7.4 and D7.9 unchanged; no stable promotion.

Unified workflow 49904074309 on d29c422e998437393cec9d9680460b3ebf4ad3ed: package, browser acceptance and deploy SUCCESS. Artifact 17049830228: 64 PNG, 12 JSON and four PASS status files. Earlier D7.3 failure on obama1 did not recur; its root cause is not established.

Full decoded PNG comparison to D7.2 from the unified run:
| Fixture | D7.4 Alpha changed | D7.9 Alpha changed | RGB changed (both) |
| --- | ---: | ---: | ---: |
| baseline | 1755 | 463 | 0 |
| johnsnow_test1 | 400 | 144 | 0 |
| kit_with_rose | 186 | 12 | 0 |
| obama1 | 398 | 69 | 0 |

D7.10 is a standalone post-processing experiment, not a deployed engine. It consumes existing D7.2, D7.4 Auto and D7.9 Auto RGBA buffers, retaining the D7.4 output outside supported consensus neighborhoods. No new hard-zero alpha; extra reduction capped at 16 and floor 9. Original CI evidence 17048405572 for first three fixtures, 17049830228 for fourth. Local Node execution changed an additional 40/11/0/0 pixels and removed 174/42/0/0 alpha units versus D7.4. RGB changes zero. Visual improvement insufficient; keep only for reproducibility, not part of Preview build. No new CI triggered by this research-only commit. No personal photographs included. No ground-truth strand mask: cannot certify complete strand preservation.
