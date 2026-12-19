import {measureMask} from './segmentation.mjs';

// Fixed review coordinates for ref2-sweater at its native 704 × 775 only.
// Left and right refer to the displayed image. Never use as segmentation priors.
export const ref2ReviewZones = {
  'crown-core':                {x: 330, y: 70,  w: 80,  h: 30},
  'crown-edge':                {x: 310, y: 42,  w: 120, h: 28},
  'temple-left':               {x: 276, y: 146, w: 20,  h: 44},
  'temple-right':              {x: 444, y: 135, w: 20,  h: 35},
  'ear-left':                  {x: 271, y: 220, w: 12,  h: 16},
  'ear-right':                 {x: 466, y: 198, w: 10,  h: 20},
  face:                        {x: 330, y: 170, w: 120, h: 110},
  chin:                        {x: 355, y: 316, w: 56,  h: 25},
  neck:                        {x: 342, y: 354, w: 74,  h: 20},
  'shoulder-left':             {x: 177, y: 386, w: 40,  h: 30},
  'shoulder-right':            {x: 564, y: 383, w: 42,  h: 30},
  'background-above-shoulder': {x: 565, y: 320, w: 10,  h: 16},
  'background-beside-sleeve':  {x: 686, y: 535, w: 8,   h: 30},
  'fabric-edge':               {x: 91,  y: 495, w: 40,  h: 60},
  'shadow-on-person':          {x: 285, y: 207, w: 16,  h: 24},
};

export function ref2MaskStats(pixels, width, height) {
  return {
    crown: measureMask(pixels, width, height, 'rgba', ref2ReviewZones['crown-core']),
    face: measureMask(pixels, width, height, 'rgba', ref2ReviewZones.face),
  };
}
