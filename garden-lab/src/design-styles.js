// Garden concepts use stable IDs in saved settings and share links. Finishes and
// ornamental modules have no authority over site measurements, planting or prices.
import {getExteriorSurfaceSpec} from './exterior-recipes.js?v=1.45.0';
import {completeStyleFinishes,customizeStyle} from './style-finishes.js?v=1.45.0';
import {ADDITIONAL_STYLE_DEFINITIONS} from './additional-style-definitions.js?v=1.45.0';
export const DEFAULT_DESIGN_STYLE = 'current';

// House finishes are applied to the owner's facade only.
const exterior = {
  current: ['#f2f0e8', '#555d58', '#454c47'],
  'organic-modern': ['#d7cbb6', '#73685c', '#65543e'],
  'hidden-bali': ['#cfbda0', '#665342', '#554032'],
  'mediterranean-villa': ['#e6d4b5', '#b36e51', '#626746'],
  'modern-minimal': ['#e4e2db', '#656865', '#393f3f'],
  scandinavian: ['#ded9c9', '#747772', '#707a72'],
  japandi: ['#d5ccbc', '#605b52', '#54483b'],
  'organic-scandinavian': ['#dcd6bf', '#727869', '#8d8066'],
  'organic-japandi': ['#c6bda8', '#655e53', '#635342'],
  'space-age': ['#e2e7e4', '#88959b', '#687a83'],
  'party-club': ['#aa9e9a', '#504a50', '#4a424b'],
  'baltic-dune': ['#d5cec0', '#7b7e73', '#73827b'],
  'beach-house': ['#e6dfd0', '#8b918b', '#bda989'],
  coastal: ['#e6e9e2', '#77858b', '#f6f3e9'],
  'gdansk-brick': ['#b28772', '#795c4d', '#4d5146'],
  'danish-midcentury': ['#cebda3', '#71675b', '#866445'],
  'finnish-sauna': ['#a79984', '#59584e', '#70533d'],
  'riviera-deco': ['#e7d4c5', '#9f8e84', '#71968d'],
  'arts-and-crafts': ['#d3c3a6', '#796354', '#605a41'],
  'palm-springs': ['#e9dfca', '#a49a8c', '#809d98'],
  'desert-modern': ['#cda88d', '#8a6c57', '#685342'],
  'alpine-lodge': ['#cdbca6', '#5e5549', '#795e43'],
  'industrial-loft': ['#a6a49c', '#5e6562', '#495352'],
  ...Object.fromEntries(ADDITIONAL_STYLE_DEFINITIONS.map(style=>[style.id,style.exterior])),
};

// Field dimensions and pitches are visual design choices in metres.
function renovation(field, pitch, trim, belt, description, relief=.094) {
  return Object.freeze({field, pitch, trim, belt, description, relief});
}
const houseRenovations = {
  'organic-modern': renovation('stone', .31, 'cap', 0, 'Broad travertine ground-floor wall volumes and upper piers meet limewash, projecting stone window caps and a standing-seam roof.', 0.13),
  'hidden-bali': renovation('battens', .12, 'timber', 0, 'Deep teak screens wrap the upper storey, gables and ground-floor piers; timber casings, slate roofing and woven resort furniture complete the scheme.', 0.14),
  'mediterranean-villa': renovation('brick', .22, 'shutters', 0, 'Textured limewash, terracotta roof and base courses, louvred olive shutters, stone sills and a round iron-framed dining setting.'),
  'modern-minimal': renovation('panels', .86, 'fine', 1, 'Large panel fields across both storeys, fine aluminium surrounds, porcelain paving, standing-seam roofing and six-seat sled-frame dining.', 0.038),
  'scandinavian': renovation('boards', .17, 'timber', 0, 'Weatherboard upper walls and lower piers, pale ash casings, standing-seam roofing and open six-seat timber dining.'),
  'japandi': renovation('paired', .24, 'fine', 0, 'Paired walnut screens wrap the upper storey and gables above quiet mineral ground walls, slim dark surrounds and low opposing dining benches.', 0.12),
  'organic-scandinavian': renovation('lap', .19, 'timber', 0, 'Horizontal upper-storey timber, limewash below, ash furniture with rounded cushions and an oval six-seat dining setting.'),
  'organic-japandi': renovation('paired', .32, 'cap', 0, 'Walnut paired piers, clay-plaster walls, travertine paving, slate roofing and softly rounded six-seat dining.', 0.125),
  'space-age': renovation('flutes', .15, 'stepped', 1, 'Fluted facade fields across both storeys, stepped chrome surrounds, zinc roofing, terrazzo and round pedestal dining.', 0.135),
  'party-club': renovation('flutes', .11, 'fine', 2, 'Charred upper walls and lower piers, close graphite fluting, twin facade bands, dark basalt paving and a U-shaped upholstered dining banquette.', 0.13),
  'baltic-dune': renovation('lap', .14, 'cap', 0, 'Silvered upper-storey boards, sandy mineral walls, zinc roofing, canvas sling furniture and an open six-seat dining table.', 0.08),
  'beach-house': renovation('lap', .30, 'timber', 0, 'Wide horizontal bleached-oak boards wrap the upper storey and gables above sand-coloured walls; deep oak casings and a quiet zinc roof frame the barefoot terrace.', 0.105),
  coastal: renovation('weatherboard', .185, 'coastal', 0, 'Painted lapped weatherboards across both storeys, white projecting casings and louvred shutters, a zinc roof, crossed verandah guards and pale-oak outdoor furniture.'),
  'gdansk-brick': renovation('brick', .12, 'soldier', 0, 'Clinker wall finishes, coursed base and masonry piers, soldier lintels, terracotta roofing and six-seat trestle dining.'),
  'danish-midcentury': renovation('battens', .18, 'timber', 1, 'Teak upper-storey fins and window casings, one horizontal belt, limestone paving and an oval table on tapered timber legs.', 0.11),
  'finnish-sauna': renovation('boards', .105, 'fine', 0, 'Cedar boarding across the upper storey and lower piers, charred wall finishes, charcoal surrounds and low slatted dining benches.'),
  'riviera-deco': renovation('panels', .59, 'stepped', 3, 'Chalk panel fields, stepped brass-trimmed heads, three facade bands, terrazzo paving and a stepped U-shaped dining banquette.'),
  'arts-and-crafts': renovation('boards', .28, 'crosshead', 0, 'Broad oak piers, sandy render, projecting window crossheads, slate roofing and six-seat timber trestle furniture.'),
  'palm-springs': renovation('flutes', .25, 'cap', 1, 'Broad facade fluting, ledged window caps, a coral band, terrazzo paving and round four-seat poolside dining.'),
  'desert-modern': renovation('stone', .43, 'fine', 1, 'Earthen render, wide sandstone base courses, bronze surrounds, zinc roofing and monolithic opposing dining benches.', 0.14),
  'alpine-lodge': renovation('lap', .26, 'crosshead', 0, 'Wide cedar upper cladding and lower piers, timber crossheads, slate roofing and six-seat cross-braced lodge furniture.'),
  'industrial-loft': renovation('panels', 1.12, 'steel', 0, 'Board-marked concrete panel fields across both storeys, steel channel lintels, standing-seam roofing and reclaimed-timber six-seat dining.', 0.045),
  ...Object.fromEntries(ADDITIONAL_STYLE_DEFINITIONS.map(style=>[style.id,renovation(...style.renovation)])),
};

function concept(id, label, family, description, colors, recipe, finishes, bespoke = '', aliases = []) {
  const [surface, edge, wood, frame, fabric, accent, light] = colors.split(' ');
  const [houseWall, houseRoof, houseFrame] = exterior[id];
  const [paving, width, depth, furniture, canopy, fixture] = recipe;
  return Object.freeze({
    id, label, family, description, bespoke, aliases: Object.freeze([...aliases]), renovation: houseRenovations[id] || null,
    construction: getExteriorSurfaceSpec(id),
    palette: Object.freeze({surface, edge, wood, frame, fabric, accent, light, houseWall, houseRoof, houseFrame}),
    swatches: Object.freeze([surface, wood, fabric, accent]),
    recipe: Object.freeze({paving, module: Object.freeze([width, depth]), furniture, canopy, fixture}),
    finishes: Object.freeze({surface: finishes[0], furniture: finishes[1], canopy: finishes[2], lighting: finishes[3]}),
  });
}

const BASE_DESIGN_STYLES = Object.freeze([
  concept('current', 'Current design', 'Original', 'The original pale stone terrace, timber furniture and woven pendants.',
    '#d7c9b3 #e8dfcd #9c7957 #424944 #eee7d8 #ae9468 #ffce86',
    ['grid', 1.2, 1.2, 'original', 'original', 'woven'],
    ['Square stone joints', 'Timber frame and linen cushions', 'Timber-edged canopy', 'Warm woven shades']),
  concept('organic-modern', 'Organic Modern', 'Natural modern', 'Low stone plinths and softly rounded seats meet long, irregularly staggered paving courses.',
    '#c4ab8d #e1d3bd #94724f #625346 #eee3c9 #966747 #ffd6a3',
    ['ashlar', 1.24, .58, 'pebble', 'bands', 'saucer'],
    ['Sandstone-look ashlar', 'Pebble cushion on a stone plinth', 'Layered horizontal edge', 'Shallow warm saucers']),
  concept('hidden-bali', 'Luxury Hidden Bali Resort', 'Retreats', 'Dark, close-laid boards frame an ivory daybed with a woven apron and a closely battened soffit.',
    '#765140 #b4997d #654633 #382e29 #f2e5ce #ad7f4f #ffbf79',
    ['boards', 2.25, .145, 'weave', 'battens', 'woven'],
    ['Dark timber boardwalk', 'Woven daybed with ivory upholstery', 'Close timber battens', 'Amber basket lanterns'],
    'Custom woven daybeds and batten linings need a separate quote.'),
  concept('mediterranean-villa', 'Mediterranean Villa', 'Courtyards', 'A terracotta brick court, parchment upholstery and olive-toned metal evoke a shaded villa loggia.',
    '#ba7659 #e8d8b5 #9c7657 #536047 #f0dfc4 #556c80 #ffce89',
    ['basket', .50, .25, 'scroll', 'cornice', 'lantern'],
    ['Basketweave terracotta-look paving', 'Loop-arm ironwork silhouettes', 'Stepped cornice edge', 'Amber framed lanterns']),
  concept('modern-minimal', 'Contemporary Modern Minimalism', 'Natural modern', 'Broad pale panels, a narrow black edge and open sled frames keep the terrace lines continuous.',
    '#c7c5bf #e1e0db #938c81 #333b3b #e3e0da #51595a #ffe6c9',
    ['grid', 1.65, .85, 'sled', 'reveal', 'tube'],
    ['Large-format aligned slabs', 'Open graphite sled frames', 'Single recessed fascia line', 'Narrow cylindrical fittings']),
  concept('scandinavian', 'Scandinavian', 'Nordic & Japanese', 'Light boards, simple slatted frames and pale blue upholstery give the terrace a practical summer-house character.',
    '#ccba99 #e7deca #ba9d72 #6e7973 #e6eef0 #708d98 #ffdeb1',
    ['boards', 2.4, .165, 'slat', 'rafters', 'bell'],
    ['Pale straight-laid boards', 'Open timber slat seats', 'Widely spaced timber ribs', 'Soft bell-shaped shades']),
  concept('japandi', 'Japandi', 'Nordic & Japanese', 'A quiet two-to-one paving module meets low platform seats and paired dark battens.',
    '#b4a38c #d9cdb7 #987657 #403d37 #dfd4be #73705f #ffd19a',
    ['basket', 1.02, .51, 'platform', 'paired', 'lantern'],
    ['Alternating rectangular slab pairs', 'Low timber platform seating', 'Paired dark ceiling battens', 'Square framed lanterns']),
  concept('organic-scandinavian', 'Organic Scandinavian', 'Nordic & Japanese', 'Rounded cushions and bent-runner profiles soften a light, narrow-board terrace.',
    '#d1bc9c #e7dbc8 #b69b77 #687563 #e6deca #8c9e82 #ffdfb4',
    ['cross-boards', 1.86, .18, 'runner', 'bands', 'saucer'],
    ['Pale cross-laid boards', 'Curved timber runners', 'Layered blond timber trim', 'Shallow diffused shades']),
  concept('organic-japandi', 'Organic Japandi', 'Nordic & Japanese', 'Offset stone courses, pillowed low seats and walnut-toned double rails bring asymmetry into the terrace finish.',
    '#a49b87 #d1c3a9 #74604b #49483e #d9ceb5 #8e926e #ffcb92',
    ['ashlar', 1.05, .48, 'low-pebble', 'paired', 'oval'],
    ['Unequal stone courses', 'Low rounded platform and cushion', 'Paired timber rails', 'Oval ribbed lanterns']),
  concept('space-age', 'Space Age', 'Statement', 'Ovoid shells rise from drum pedestals above an inset diamond grid, beside a metallic canopy band.',
    '#bcc6c8 #e8eeec #99a3a2 #5b6d74 #f0f1e8 #e67436 #ffe9ce',
    ['diamond', .91, .91, 'shell', 'chrome', 'orb'],
    ['Diamond-set pale panels', 'Pedestal seats with curved shells', 'Metallic fascia bands', 'Opal orb forms'],
    'Moulded outdoor shells and metal fascia fabrication need a separate quote.'),
  concept('party-club', 'Luxury Contemporary Party Club', 'Statement', 'Channel-stitched banquettes, a dark modular floor and a plum trim line give the garden a club-lounge character.',
    '#555453 #908780 #674f50 #433c49 #94697d #cf829e #ffd0ad',
    ['banded', .62, .62, 'channel', 'stripe', 'tiered'],
    ['Dark banded modular paving', 'Channelled plum banquette cushions', 'Double coloured inlay', 'Tiered shades with a warm lens'],
    'Custom upholstery, inlays and controls need a separate quote.'),
  concept('baltic-dune', 'Baltic Dune House', 'Retreats', 'Silvered cross decking, canvas and sandy timber take their colours from the Polish coast.',
    '#aea799 #d4c8ad #a18e70 #626d66 #e9e2cb #748d91 #ffdfa9',
    ['cross-boards', 2.7, .15, 'sling', 'paired', 'bell'],
    ['Weathered cross-decking', 'Canvas sling on timber rails', 'Paired board soffit', 'Muted metal bell shades']),
  concept('coastal', 'Coastal', 'Retreats', 'A seaside house with white weatherboards, louvred shutters, pale oak, linen cushions and a cross-braced verandah.',
    '#d4c4a5 #f1eee3 #c3ae8b #f0eee4 #f5f0e4 #7094a4 #ffe0b5',
    ['boards', 2.65, .185, 'coastal-crossback', 'verandah', 'lantern'],
    ['Whitewashed oak boards', 'Cross-back chairs, plank dining table and linen daybed', 'Open rafters and crossed verandah frieze', 'White framed lanterns'],
    '', ['seaside', 'coastal house', 'Hamptons', 'New England', 'Cape Cod']),
  concept('beach-house', 'Beach House', 'Retreats', 'An easy barefoot retreat: a shared linen daybed, pale timber, sand-coloured stone and quiet sea-glass accents, softened by warm shaded light.',
    '#d9c9ae #f3ebdb #c1a880 #6d776c #f7f1e5 #8faea6 #ffdeb1',
    ['boards', 2.8, .24, 'beach-platform', 'beach-linen', 'linen'],
    ['Wide bleached timber boards', 'Low linen daybed and relaxed timber lounge', 'Pale rafters with soft linen bands', 'Shaded linen pendants and low warm lanterns'],
    'Outdoor fabrics and sheltered linen details need weather-rated specifications; fitted furniture is separately quoted.',
    ['beach house', 'barefoot', 'sea glass', 'seaglass', 'contemporary coastal']),
  concept('gdansk-brick', 'Gdańsk Brick Courtyard', 'Courtyards', 'Small red clinker courses and dark metal frames echo the material contrasts of the Gdańsk waterfront.',
    '#a3644d #b88b71 #80654e #464843 #dfd2b5 #687762 #ffcb85',
    ['running', .245, .12, 'trestle', 'girder', 'lantern'],
    ['Running-bond clinker paving', 'Trestle frame and board top', 'Dark riveted fascia', 'Framed courtyard lanterns']),
  concept('danish-midcentury', 'Danish Mid-century', 'Nordic & Japanese', 'Tapered legs, honey-toned timber and amber upholstery lift the furniture clear of a staggered pale floor.',
    '#bdb6a7 #d5c9b3 #a17448 #655947 #d3ad6b #637565 #ffdaa4',
    ['running', .9, .45, 'taper', 'rafters', 'saucer'],
    ['Staggered pale pavers', 'Tapered timber legs', 'Regular open-spaced ceiling ribs', 'Wide spun saucer shades']),
  concept('finnish-sauna', 'Finnish Sauna Terrace', 'Retreats', 'Narrow timber boards and amber slat benches form a warm resting deck beside charcoal-coloured trim.',
    '#9e7958 #ccaf8c #a4754f #49443e #c6bba5 #ab784b #ffc47f',
    ['boards', 1.8, .105, 'bench', 'battens', 'tube'],
    ['Close-set sauna-deck boards', 'Timber slatted bench base', 'Deep-toned batten lining', 'Amber cylindrical shades']),
  concept('riviera-deco', 'Riviera Art Deco', 'Statement', 'Stepped furniture bases and a three-line cornice pair shell pink, sea green and chalk.',
    '#c8b9aa #ece0c9 #9f7e63 #797468 #e5cbbb #80a69d #ffdbab',
    ['banded', .52, .52, 'deco', 'cornice', 'tiered'],
    ['Banded chalk-coloured paving', 'Stepped bases and rounded pads', 'Three-tier fascia', 'Layered disc shades']),
  concept('arts-and-crafts', 'Arts and Crafts Garden', 'Courtyards', 'A basket-laid brick terrace supports oak-toned trestles, deep green seating and visible timber detailing.',
    '#aa816b #d9c7ac #92714c #67583e #b7bd98 #546643 #ffd097',
    ['basket', .40, .20, 'trestle', 'pegs', 'lantern'],
    ['Small basketweave brickwork', 'Timber trestles and green canvas', 'Pegged timber fascia', 'Framed amber lanterns']),
  concept('palm-springs', 'Palm Springs Poolside', 'Statement', 'Wide white slabs, open sling chairs and a coral canopy stripe recall a mid-century pool patio.',
    '#ddd1b8 #ece2cb #a88968 #e6dacf #77aba9 #d9795c #ffdfa8',
    ['grid', 1.18, .59, 'sling', 'stripe', 'orb'],
    ['Wide sand-toned slabs', 'Aqua slings on a pale frame', 'Coral fascia inlay', 'Opal globe shades']),
  concept('desert-modern', 'Desert Modern', 'Natural modern', 'Earthen ashlar, deep-set square bases and a long shadow line give the terrace a low, sheltered profile.',
    '#b88e72 #d9c4a3 #8d6b4c #594d42 #d8be99 #a46145 #ffc78f',
    ['ashlar', 1.5, .7, 'block', 'reveal', 'bell'],
    ['Warm ochre ashlar', 'Monolithic low seating', 'Inset horizontal fascia line', 'Clay-coloured bell shades']),
  concept('alpine-lodge', 'Alpine Lodge', 'Retreats', 'Broad timber boards, braced furniture frames and dark iron accents recall an alpine verandah.',
    '#967350 #c1a484 #855f40 #474a45 #ded1b8 #7e4f42 #ffc181',
    ['boards', 2.9, .23, 'crossbuck', 'pegs', 'lantern'],
    ['Broad honey-toned boards', 'Cross-braced timber frames', 'Pegged beam details', 'Dark metal lanterns']),
  concept('industrial-loft', 'Industrial Loft Terrace', 'Courtyards', 'Long concrete-look panels, black sleds and a riveted edge bring workshop details outdoors.',
    '#92918b #b6b3a7 #896c55 #3c4544 #aaa395 #ac7350 #ffd39b',
    ['running', 1.45, .53, 'sled', 'girder', 'bell'],
    ['Long concrete-look panels', 'Black metal sled furniture', 'Riveted metal fascia', 'Spun workshop shades']),
  ...ADDITIONAL_STYLE_DEFINITIONS.map(style=>{
    const base=concept(style.id,...style.concept);
    return style.finishMaterials||style.finishTextures?Object.freeze({...base,finishMaterials:style.finishMaterials,finishTextures:style.finishTextures}):base;
  }),
]);

const usedFinishColors=new Set(),finishColorHistory=new Map();
export const DESIGN_STYLES=Object.freeze(BASE_DESIGN_STYLES.map((style,index)=>completeStyleFinishes(style,index,usedFinishColors,finishColorHistory)));
const byId = new Map(DESIGN_STYLES.map(style => [style.id, style]));
export function getDesignStyle(input){
  if(input?.materials&&input?.id)return input;
  const id=typeof input==='string'?input:input?.designStyle||input?.id;
  const style=byId.get(id)||byId.get(DEFAULT_DESIGN_STYLE);
  return input?.customStyleEnabled?customizeStyle(style,input.customMaterials):style;
}

// One pure search index for the catalogue, including familiar names that are
// not separate saved style IDs. A search never silently selects another style.
export const designStyleSearchText = style => [style.id, style.label, style.description, style.family,
  style.renovation?.description, ...(style.aliases || []), ...Object.values(style.finishes || {})]
  .filter(Boolean).join(' ').toLocaleLowerCase();
