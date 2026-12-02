// Append new concepts after the established 1.42 order. Finish pigments and
// fabrication seeds of existing presets must not shift when the list grows.
import {MINIMAL_STYLE_DEFINITIONS} from './minimal-style-definitions.js?v=1.45.0';
import {PREMIUM_STYLE_DEFINITIONS} from './premium-style-definitions.js?v=1.45.0';
export const ADDITIONAL_STYLE_DEFINITIONS=Object.freeze([...MINIMAL_STYLE_DEFINITIONS,...PREMIUM_STYLE_DEFINITIONS]);
