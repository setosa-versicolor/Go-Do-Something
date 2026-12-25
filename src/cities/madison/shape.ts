// The lay of the land for the 3D model. Shorelines, the river, the main roads
// and how thick the houses stand come from OpenStreetMap (© OpenStreetMap
// contributors, ODbL), simplified and stored in shape.json as miles from the
// Capitol (scripts/fetch-shape.ts). The landmarks stand at their coordinates
// on the same map; what they look like is by hand.

import { offsetMiles } from '../../core/geo';
import type { CityShape, Landmark } from '../../core/types';
import { epic } from './epic';
import data from './shape.json';

const CENTER = { lat: 43.0747, lng: -89.3841 };

const at = (name: string, kind: Landmark['kind'], lat: number, lng: number, extra: Partial<Landmark> = {}): Landmark => {
  const { east, north } = offsetMiles(CENTER, { lat, lng });
  return { name, kind, east: Math.round(east * 100) / 100, north: Math.round(north * 100) / 100, ...extra };
};

const lightsAt = (lat: number, lng: number) => offsetMiles(CENTER, { lat, lng });

export const shape: CityShape = {
  centerLabel: 'Wisconsin State Capitol',
  lakes: data.lakes,
  rivers: data.rivers,
  // Starkweather Creek, traced from the aerial photograph: up from Lake Monona, under Atwood Avenue and through Olbrich's
  // gardens (where it is drawn a little to the east, to leave them room), then north as far as the highway.
  creeks: [[2.57, 0.96, 2.6, 1.06, 2.635, 1.15, 2.655, 1.25, 2.663, 1.34, 2.655, 1.43, 2.64, 1.51, 2.6, 1.57, 2.594, 1.63, 2.641, 1.7, 2.681, 1.774, 2.741, 1.867, 2.781, 1.96, 2.794, 2.027, 2.874, 2.107, 2.967, 2.187]],
  roads: data.roads,
  airfield: data.airfield,
  town: data.town,
  gridTurn: Math.PI / 4,
  // The farmers' market rings the Capitol when this place is open.
  marketPlace: 'farmers-market',
  square: true,
  // State Street, from the Square's west corner to Library Mall. The Square is drawn well over life size and covers the
  // street's first blocks, so the whole street is moved along a little and its buildings with it: they come in their
  // real order and on their real sides, the Orpheum looking across at the Overture Center.
  promenade: {
    name: 'State Street', from: [-0.283, 0.006], to: [-0.655, 0.014], mall: 0.14,
    real: { from: [-0.107, 0.004], to: [-0.671, 0.015] },
    crossings: [0.178, 0.285],
    stops: [
      { name: 'Orpheum Theater', kind: 'theatre', x: 0.1, side: -1, w: 0.07, sign: 'ORPHEUM' },
      { name: 'Overture Center for the Arts', kind: 'arts', x: 0.108, side: 1, w: 0.112 },
      { name: 'Madison Museum of Contemporary Art', kind: 'gallery', x: 0.2115, side: 1, w: 0.044 },
      { name: 'State Street Brats', kind: 'tavern', x: 0.321, side: 1, w: 0.05 },
      { name: 'Memorial Library', kind: 'library', x: 0.378, side: -1, w: 0.066 },
      { name: 'The Red Gym', kind: 'castle', x: 0.377, side: -1, w: 0.052, back: 0.064 },
      { name: 'Pres House', kind: 'chapel', x: 0.42, side: 1, w: 0.034, back: 0.012 },
    ],
    colors: ['#e9c46a', '#d9694a', '#f1e3c6', '#6fa8a0', '#c9563f', '#5f8f8a', '#8fb0c9', '#f0b48a', '#b7c48a', '#d98a4a', '#c98aa0', '#e2a45a'],
  },
  // Addresses from OpenStreetMap. All are drawn from photographs but the Weary Traveler and the Co-op,
  // which are plain guesses still.
  mainStreets: [
    {
      name: 'Willy Street', from: [0.424, 0.103], to: [1.36, 1.02],
      colors: ['#c9563f', '#e9c46a', '#6f9fb5', '#8f4a3a', '#d8c494', '#7fa07a', '#a98bb5', '#d98a4a', '#efe3c8', '#5f8f8a'],
      stops: [
        // (A few doors along from its middle, to where there is shore enough behind it.)
        { name: 'Machinery Row', kind: 'row', ...lightsAt(43.0764, -89.3743), w: 0.1 },
        { name: 'Weary Traveler', kind: 'bar', ...lightsAt(43.0832, -89.364), w: 0.042, sign: 'WEARY TRAVELER', color: '#8f4a3a' },
        { name: 'Willy Street Co-op', kind: 'grocer', ...lightsAt(43.0835, -89.3628), w: 0.062, sign: 'WILLY ST CO-OP' },
        // (Two doors down from its corner on the river: drawn this big, it stood in the water there.)
        { name: "Mickey's Tavern", kind: 'turret', ...lightsAt(43.08748, -89.35914), w: 0.05, sign: "MICKEY'S" },
      ],
    },
    {
      name: 'Atwood Avenue', from: [1.41, 1.11], to: [2.1, 1.325],
      colors: ['#c6a57a', '#b86b4a', '#6fa8a0', '#efe3c8', '#8f4a3a', '#e2a45a', '#8fb0c9', '#d9785a', '#d8c494'],
      stops: [
        { name: 'Barrymore Theatre', kind: 'cinema', ...lightsAt(43.0931, -89.3523), w: 0.09, sign: 'BARRYMORE' },
        { name: "Monty's Blue Plate Diner", kind: 'diner', ...lightsAt(43.0924, -89.3519), w: 0.07, sign: 'Blue Plate' },
        { name: 'Harmony Bar', kind: 'tavern', ...lightsAt(43.0931, -89.3492), w: 0.062, sign: 'HARMONY', side: -1 },
      ],
    },
    {
      name: 'Monroe Street', from: [-1.5, -0.59], to: [-2.36, -1.3],
      colors: ['#a8623f', '#5f7180', '#c98f5a', '#8f4038', '#dcd6c8', '#4d5a58', '#c9a889', '#7d3f33', '#8fa3b3'],
      stops: [
        // (Across from the stadium, which is drawn larger than life: a few doors down from where it is.)
        { name: 'Mickies Dairy Bar', kind: 'dairy', ...lightsAt(43.0661, -89.4144), side: 1, w: 0.046, sign: 'Mickies DAIRY BAR' },
        { name: 'Pizza Brutta', kind: 'cottage', ...lightsAt(43.0651, -89.4164), w: 0.06 },
        { name: 'Bloom Bake Shop', kind: 'mural', ...lightsAt(43.0647, -89.4169), w: 0.042 },
        // The one with the bowed gable, a door or two past Bloom. It answers to the street's name.
        { name: 'Monroe Street', kind: 'arched', ...lightsAt(43.0646, -89.4172), w: 0.046 },
        { name: "Trader Joe's", kind: 'columns', ...lightsAt(43.0649, -89.4175), w: 0.07, sign: "TRADER JOE'S" },
      ],
    },
  ],
  quarters: [
    { name: 'Marquette and Willy Street', style: 'painted', line: [0.62, 0.2, 1.1, 0.52, 1.42, 0.84], reach: 0.19 },
    { name: 'Tenney-Lapham', style: 'painted', line: [0.42, 0.72, 1.0, 1.32], reach: 0.16 },
    { name: 'Atwood', style: 'painted', line: [1.6, 0.98, 2.2, 1.25, 2.75, 1.1], reach: 0.3 },
    { name: 'Vilas and Monroe Street', style: 'painted', line: [-1.55, -0.72, -2.3, -1.35], reach: 0.26 },
    { name: 'The university', style: 'campus', line: [-0.75, -0.02, -1.6, 0.12], reach: 0.36 },
    { name: 'East Washington Avenue', style: 'warehouse', line: [0.5, 0.52, 1.35, 1.41], reach: 0.16 },
  ],
  // Where the map has a prairie or a marsh worth the name; Pheasant Branch and Nine Springs are by eye.
  grounds: [
    { name: 'Curtis Prairie', kind: 'prairie', east: -2.336, north: -2.493, radius: 0.27 },
    { name: 'Greene Prairie', kind: 'prairie', east: -2.792, north: -3.285, radius: 0.2 },
    { name: 'North Mendota Prairie', kind: 'prairie', east: -3.17, north: 3.43, radius: 0.3 },
    { name: 'Pheasant Branch prairie', kind: 'prairie', east: -5.2, north: 2.98, radius: 0.27 },
    { name: 'Wingra Marsh', kind: 'marsh', east: -2.43, north: -1.8, radius: 0.2 },
    { name: 'Gardner Marsh', kind: 'marsh', east: -1.22, north: -1.68, radius: 0.22 },
    { name: 'Class of 1918 Marsh', kind: 'marsh', east: -2.365, north: 0.521, radius: 0.14 },
    { name: "Dunn's Marsh", kind: 'marsh', east: -3.477, north: -3.542, radius: 0.16 },
    { name: 'Nine Springs', kind: 'marsh', east: 1.2, north: -3.1, radius: 0.32 },
    { name: 'Cherokee Marsh', kind: 'marsh', east: 0.35, north: 5.45, radius: 0.5 },
  ],
  // The Driftless hills begin past Middleton and Verona, where the glacier stopped. By eye, and nearer than they are.
  // They are low: long green swells along the edge of the view, never a skyline.
  hills: [
    { east: -12.3, north: -1.3, radius: 1.7, height: 0.23 }, { east: -13.6, north: 1.5, radius: 2.1, height: 0.30 },
    { east: -14.9, north: -3.2, radius: 2.4, height: 0.35 }, { east: -12.7, north: -4.9, radius: 1.7, height: 0.25 },
    { east: -16.8, north: -0.6, radius: 2.7, height: 0.44 }, { east: -13.2, north: 4.3, radius: 1.8, height: 0.25 },
    { east: -15.9, north: 4.6, radius: 2.3, height: 0.33 }, { east: -11.7, north: 7.4, radius: 1.5, height: 0.19 },
    { east: -17.4, north: -6.2, radius: 2.7, height: 0.39 }, { east: -11.2, north: -8.2, radius: 1.5, height: 0.21 },
  ],
  // Local jokes and neighbours. The flamingos came to Bascom Hill in 1979; the winter before, the top of the Statue of
  // Liberty came up through the ice off the Union. Bozho is the serpent people said they saw in Mendota.
  secrets: [
    { kind: 'flamingos', name: 'Flamingos on Bascom Hill', east: -0.93, north: 0.0 },
    { kind: 'liberty', name: 'Lady Liberty, on the ice', east: -0.86, north: 0.36, turn: -0.5 },
    { kind: 'serpent', name: 'Bozho, the Mendota serpent', east: -1.15, north: 1.25, turn: 0.4 },
    { kind: 'cranes', name: 'Sandhill cranes', east: -3.2, north: 3.4, turn: 0.6 },
    { kind: 'cranes', name: 'Sandhill cranes', east: -2.8, north: -3.29, turn: 2.2 },
  ],
  // Holiday Fantasy in Lights, the drive-through display at Olin Park.
  holidayLights: [{ name: 'Holiday Fantasy in Lights', ...lightsAt(43.053, -89.378), radius: 0.2 }],
  urbanRadius: 5.2,
  flyover: [
    [
      { name: 'The Capitol', area: 'Across Lake Monona', seconds: 10, stand: [0.3, -1.3, 0.05], from: [346, -3, 1.1], to: [347, -3, 2.1], focus: 1.35 },
      { name: 'State Street', area: 'Downtown', from: [-0.46, 0.015, 92, 9, 0.22, 0.05], to: [-0.27, 0.008, 92, 6, 0.22, 0.06] },
      { name: '', area: '', follow: 'boat', from: [70, 12, 0.75, 0.05], to: [25, 14, 0.6, 0.05] },
      { name: 'Memorial Union Terrace', area: 'Campus', from: [-0.76, 0.215, 190, 10, 0.2, 0.03], to: [-0.71, 0.215, 170, 10, 0.2, 0.03] },
      { name: 'The view from Bascom Hill', area: 'Campus', stand: [-1.02, 0.05, 0.13], from: [92, 6, 1], to: [92, 3, 2.4] },
      { name: 'Camp Randall', area: 'Campus', from: [-1.45, -0.35, 15, 60, 0.85], to: [-1.42, -0.33, 74, 27, 0.7] },
      { name: 'Monroe Street', area: 'Near West', from: [-1.7, -0.738, 62, 9, 0.16, 0.035], to: [-1.56, -0.61, 62, 9, 0.16, 0.035] },
      { name: 'Henry Vilas Zoo', area: 'Vilas', from: [-1.33, -1.0, 330, 14, 0.3, 0.03], to: [-1.33, -1.0, 380, 18, 0.3, 0.03] },
      { name: 'Lake Mendota', area: 'From the air', follow: 'balloon', from: [-22, 6, 1.7, -0.2], to: [14, 9, 2.4, -0.3] },
    ],
    [
      { name: 'The Capitol', area: 'Downtown', seconds: 10, from: [0, 0, 20, 16, 1.0, 0.12], to: [0, 0, 70, 13, 0.8, 0.16] },
      { name: 'John Nolen Drive', area: 'Lake Monona', follow: 'train', from: [300, 8, 0.36, 0.04], to: [345, 11, 0.6, 0.04] },
      { name: 'Monona Terrace', area: 'Downtown', from: [0.26, -0.27, 322, 5, 0.36, 0.05], to: [0.21, -0.22, 318, 27, 0.66, 0.06] },
      { name: 'Willy Street', area: 'East Side', from: [0.667, 0.27, 47, 12, 0.24, 0.03], to: [0.927, 0.52, 47, 12, 0.24, 0.03] },
      { name: "Mickey's Tavern", area: 'On the Yahara', from: [1.294, 0.899, 298, 9, 0.35, 0.04], to: [1.241, 0.923, 294, 12, 0.22, 0.04] },
      { name: 'Atwood Avenue', area: 'East Side', from: [1.615, 1.262, 40, 6, 0.17, 0.06], to: [1.63, 1.25, 72, 34, 0.42, 0.03] },
      { name: 'Olbrich Gardens', area: 'East Side', seconds: 10, from: [2.69, 1.375, 34, 10, 0.17, 0.035], to: [2.56, 1.33, 46, 27, 0.5, 0.01] },
      { name: 'Dane County Regional Airport', area: 'North Side', seconds: 10, follow: 'plane', from: [25, 14, 0.85], to: [-20, 10, 0.7] },
      { name: 'National Mustard Museum', area: 'Middleton', from: [-6.42, 1.42, 312, 14, 0.8, 0.04], to: [-6.42, 1.41, 340, 9, 0.21, 0.045] },
      { name: 'Epic', area: 'Verona', from: [-9.0, -5.25, 350, 14, 0.25, 0.05], to: [-9.1, -5.2, 340, 27, 1.1] },
    ],
  ],
  // The skyline, as seen from across Lake Monona: broad slabs of nearly even
  // height in cream, brick and grey stone, none taller than the dome's base.
  // Positions are from each building's street address; sizes and colors are by
  // eye from photographs. (The Hub and The James are a few blocks off,
  // to leave State Street and Johnson Street room beside the outsized Square.)
  buildings: [
    { name: 'State Office Building', east: 0.118, north: -0.197, w: 0.13, d: 0.07, h: 0.17, color: '#b9b6ad', style: 'stepped' },
    { name: 'Hilton Monona Terrace', east: 0.153, north: -0.144, w: 0.1, d: 0.05, h: 0.165, color: '#e3ddd0' },
    { name: 'City-County Building', east: 0.081, north: -0.159, w: 0.12, d: 0.07, h: 0.11, color: '#c2bdb1' },
    { name: 'Anchor Bank Building', east: 0.028, north: -0.124, w: 0.09, d: 0.07, h: 0.15, color: '#d39a78', style: 'glass' },
    { name: 'Block 100', east: 0.108, north: -0.032, w: 0.09, d: 0.07, h: 0.13, color: '#7d3f33' },
    { name: 'US Bank Plaza', east: 0.081, north: 0.044, w: 0.1, d: 0.09, h: 0.14, color: '#7fb0b8', style: 'glass' },
    { name: 'GEF state offices', east: 0.152, north: 0.091, w: 0.12, d: 0.08, h: 0.13, color: '#c9b48f' },
    { name: 'Capitol Point', east: 0.018, north: 0.163, w: 0.08, d: 0.06, h: 0.16, color: '#d9cbb0' },
    { name: 'Lake Terrace', east: -0.081, north: 0.15, w: 0.08, d: 0.06, h: 0.15, color: '#8f4a3a' },
    { name: 'Madison Concourse Hotel', east: -0.119, north: 0.063, w: 0.11, d: 0.07, h: 0.15, color: '#cfc6b8' },
    { name: '100 Wisconsin Avenue', east: -0.081, north: 0.063, w: 0.08, d: 0.07, h: 0.14, color: '#8fa3b3', style: 'glass' },
    { name: 'Verex Plaza', east: -0.126, north: 0.382, w: 0.1, d: 0.06, h: 0.13, color: '#d9cbb0' },
    { name: 'The Edgewater', east: -0.283, north: 0.311, w: 0.11, d: 0.05, h: 0.13, color: '#e3ddd0', look: 'lakehotel' },
    { name: 'Blount Street power plant', east: 0.442, north: 0.306, w: 0.12, d: 0.08, h: 0.08, color: '#8f4a3a', style: 'stacks' },
    { name: 'The Constellation', east: 0.404, north: 0.451, w: 0.08, d: 0.07, h: 0.16, color: '#5f6f7d', style: 'glass' },
    { name: 'The Galaxie', east: 0.489, north: 0.512, w: 0.09, d: 0.07, h: 0.165, color: '#b9b6ad', style: 'glass' },
    { name: 'The Hub', east: -0.5, north: -0.31, w: 0.09, d: 0.08, h: 0.1, color: '#8d857c' },
    { name: 'The James', east: -0.375, north: -0.19, w: 0.075, d: 0.07, h: 0.09, color: '#b7a58c' },
    { name: 'Witte Hall', east: -0.654, north: -0.226, w: 0.1, d: 0.045, h: 0.12, color: '#c9b48f' },
    { name: 'Sellery Hall', east: -0.812, north: -0.214, w: 0.1, d: 0.045, h: 0.12, color: '#c9b48f' },
    { name: 'Ogg Hall', east: -0.801, north: -0.285, w: 0.1, d: 0.05, h: 0.11, color: '#a8553f' },
    // The tallest thing on campus, 19 floors to Witte's ten, but it must not dwarf Bascom Hall up the hill from it.
    // A slab end-on to the lake, with a low wing to the west.
    { name: 'Van Hise Hall', east: -1.155, north: 0.055, w: 0.045, d: 0.08, h: 0.185, color: '#b9ab98' },
    { name: 'Van Hise Hall', east: -1.2, north: 0.06, w: 0.045, d: 0.035, h: 0.04, color: '#b9ab98' },
    // (It stands under the stadium's south end; here a little west of that, as Monroe Street starts there.)
    { name: 'UW Field House', east: -1.605, north: -0.445, turn: 0, w: 0.06, d: 0.07, h: 0.05, color: '#b0664c', style: 'tiled' },
    { name: 'Engineering Hall', east: -1.323, north: -0.203, w: 0.14, d: 0.08, h: 0.07, color: '#a8553f' },
    { name: 'WARF Building', east: -2.121, north: 0.111, w: 0.07, d: 0.07, h: 0.15, color: '#c2bdb1' },
    { name: 'UW Hospital', east: -2.421, north: 0.116, w: 0.26, d: 0.2, h: 0.09, color: '#e3ddd0', style: 'stepped' },
    // (Across the rail trail from Olbrich's gardens, and moved back with them.)
    { name: 'Garver Feed Mill', east: 2.47, north: 1.545, turn: -0.35, w: 0.1, d: 0.05, h: 0.045, color: '#cf9a68', look: 'mill' },
    { name: 'American Family Insurance', east: 4.595, north: 5.769, w: 0.3, d: 0.12, h: 0.055, color: '#d8cbb2', style: 'stepped' },
    // (Its street of shops runs north and south, with the hotel and the towers to the west of it.)
    { name: 'Hilldale', east: -3.6, north: -0.195, turn: Math.PI / 2, w: 0.335, d: 0.275, h: 0.035, color: '#d9cbb0', look: 'openmall' },
  ],
  districts: [
    { name: 'Downtown Middleton', ...lightsAt(43.0958, -89.509), radius: 0.3, h: [0.02, 0.046], colors: ['#b86b4a', '#d9cbb0', '#c9a889', '#8f4a3a', '#cfc6b8', '#e3ddd0'] },
    { name: 'Middleton Business Park', ...lightsAt(43.1025, -89.532), radius: 0.36, h: [0.014, 0.026], lot: 0.15, colors: ['#d9d6cc', '#cfd4d6', '#c9c2b2', '#b9bfc2', '#e3ddd0'] },
    { name: 'Monona Drive', ...lightsAt(43.0665, -89.3245), radius: 0.16, h: [0.016, 0.034] },
    { name: 'Fitchburg City Center', ...lightsAt(43.0025, -89.4225), radius: 0.18, h: [0.022, 0.044], colors: ['#d8cbb2', '#c9b48f', '#8fa3b3', '#b86b4a', '#eceae2'] },
    { name: 'Downtown Verona', ...lightsAt(42.9905, -89.5335), radius: 0.16, h: [0.018, 0.036] },
    { name: 'Downtown Sun Prairie', ...lightsAt(43.1836, -89.2137), radius: 0.18, h: [0.018, 0.038] },
    { name: 'McFarland', ...lightsAt(43.013, -89.29), radius: 0.12, h: [0.016, 0.03] },
  ],
  landmarks: [
    at('Camp Randall Stadium', 'stadium', 43.0699, -89.4127),
    at('Kohl Center', 'arena', 43.0694, -89.3969),
    at('Alliant Energy Center', 'coliseum', 43.0455, -89.3806),
    at('Monona Terrace', 'terrace', 43.0714, -89.3797, { turn: -Math.PI / 4 }),
    at('Memorial Union Terrace', 'union', 43.0764, -89.3998, { turn: Math.PI / 2 }),
    at('Bascom Hill', 'hall', 43.0753, -89.4041),
    // (The middle of the gardens, a little back from where it is, or its glass would stand over Atwood Avenue.)
    at('Olbrich Gardens', 'glasshouse', 43.094, -89.334),
    at('Dane County Regional Airport', 'airport', 43.1399, -89.3375, { turn: 0.6 }),
    at('Henry Vilas Zoo', 'zoo', 43.0598, -89.4105),
    // (A few yards up the shore from its address, which the simplified lake would put in the water.)
    at('Wingra Boats', 'boathouse', 43.0556, -89.4269, { turn: 0.2 }),
    // (It points a little east of north, toward the lake.)
    at('First Unitarian Meeting House', 'prow', 43.0757, -89.4348, { turn: 1.35 }),
    at('Breese Stevens Field', 'ground', 43.084, -89.3739, { turn: Math.PI / 4 }),
    at('Warner Park Duck Pond', 'ballpark', 43.1297, -89.3662),
    at('West Towne Mall', 'mall', 43.0572, -89.507, { turn: Math.PI / 2 }),
    at('East Towne Mall', 'mall', 43.1252, -89.3052, { turn: 0.75 }),
    // Middleton.
    at('Greenway Station', 'shops', 43.0928, -89.5272, { turn: Math.PI / 2 }),
    at('National Mustard Museum', 'mustard', 43.0953, -89.5112),
    at('Capital Brewery', 'brewery', 43.0948, -89.5164),
    at('Middleton Airport, Morey Field', 'airstrip', 43.1149, -89.5339, { turn: -0.17 }),
    at('Pheasant Branch Conservancy', 'woods', 43.116, -89.4875, { radius: 0.42, trees: 0.5 }),
    at('Pheasant Branch Conservancy', 'woods', 43.107, -89.496, { radius: 0.2 }),
    // Verona.
    epic,
    // Fitchburg.
    at('Nevin State Fish Hatchery', 'hatchery', 43.0145, -89.4165),
    at('McKee Farms Park', 'playground', 43.0106, -89.4333),
    at('Promega', 'lab', 43.0063, -89.4158),
    at('Quarry Ridge', 'woods', 43.0058, -89.4787, { radius: 0.24 }),
    // Monona.
    at('Aldo Leopold Nature Center', 'lodge', 43.0545, -89.3209),
    at('Winnequah Park', 'playground', 43.0637, -89.3423),
    at('San Damiano Park', 'woods', 43.0775, -89.3267, { radius: 0.09 }),
    at('Turville Point', 'woods', 43.0545, -89.3705, { radius: 0.2 }),
    at('Capital Springs', 'woods', 43.029, -89.358, { radius: 0.5, trees: 0.35 }),
    at('Governor Nelson State Park', 'woods', 43.132, -89.4385, { radius: 0.35, trees: 0.7 }),
    at('Elver Park', 'woods', 43.0373, -89.5069, { radius: 0.36, trees: 0.6 }),
    at('Vilas Park', 'woods', 43.0592, -89.4175, { radius: 0.12 }),
    at('UW Arboretum', 'woods', 43.0413, -89.429, { radius: 0.85 }),
    at('Picnic Point', 'woods', 43.0868, -89.4215, { radius: 0.2 }),
    at('Picnic Point', 'woods', 43.0843, -89.4275, { radius: 0.22 }),
    at('Lakeshore Preserve', 'woods', 43.0815, -89.435, { radius: 0.3 }),
    at('Tenney Park', 'woods', 43.0925, -89.369, { radius: 0.18 }),
    at('Olin Park', 'woods', 43.053, -89.378, { radius: 0.2 }),
    at('Owen Conservation Park', 'woods', 43.0735, -89.487, { radius: 0.35 }),
    at('Cherokee Marsh', 'woods', 43.153, -89.365, { radius: 0.8 }),
    at('Warner Park', 'woods', 43.129, -89.372, { radius: 0.3 }),
    at('Hoyt Park', 'woods', 43.0712, -89.444, { radius: 0.22 }),
    at('Edna Taylor Conservation Park', 'woods', 43.0505, -89.3165, { radius: 0.26 }),
  ],
};
