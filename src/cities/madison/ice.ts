// Madison's lakes under ice (src/core/lakes.ts). The Wisconsin State Climatology Office calls Mendota, Monona and
// Wingra frozen or open each winter, and has kept the dates since 1855. The usual dates are the middle of the
// winters from 1996–97 to 2025–26 in its records, taking each winter's longest spell of ice.

import type { LakeIce } from '../../core/lakes';

export const ICE: { source: string; lakes: LakeIce[] } = {
  source: 'https://climatology.nelson.wisc.edu/are-madisons-lakes-frozen/',
  lakes: [
    { name: 'Lake Mendota', freeze: '01-03', thaw: '03-26' },
    { name: 'Lake Monona', freeze: '12-30', thaw: '03-22' },
    { name: 'Lake Wingra', freeze: '12-10', thaw: '03-20' },
    // Not called by the office. Smaller and shallower than Monona, so it closes earlier: about when Wingra does.
    { name: 'Lake Waubesa', like: 'Lake Wingra' },
  ],
};
