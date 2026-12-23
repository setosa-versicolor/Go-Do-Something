import type { Landmark } from '../../core/types';

// Epic's campus in Verona, building by building, as it stood in December 2026. Positions, lengths and angles are the
// real ones (OpenStreetMap footprints); x is miles east and z miles north of its
// middle. How each is dressed comes from photographs where there were any: Oz, Jules Verne, the Chocolate Factory,
// Grimm, Alice, the learning campus and the Prairie campus. The rest is by name and by eye.

const turned = (degrees: number) => (degrees * Math.PI) / 180;

export const epic: Landmark = {
  name: 'Epic', kind: 'campus', east: -9.17, north: -5.42,
  halls: [
    // Learning campus.
    { name: 'Voyager Hall', kind: 'learning', x: -0.138, z: 0.02, w: 0.13 },
    { name: 'Deep Space', kind: 'buried', x: -0.1, z: 0.166, w: 0.15, turn: turned(80) },
    // Prairie campus, the first.
    { name: 'Andromeda', kind: 'prairie', x: -0.045, z: -0.107, w: 0.068, turn: turned(174) },
    { name: 'Borealis', kind: 'prairie', x: -0.09, z: -0.166, w: 0.056, turn: turned(186), color: '#b98d6b' },
    { name: 'Cassiopeia', kind: 'prairie', x: -0.096, z: -0.206, w: 0.04, turn: turned(30), color: '#c9ab84' },
    { name: 'Deneb', kind: 'prairie', x: -0.062, z: -0.257, w: 0.065, turn: turned(58), color: '#bf9a72' },
    { name: 'Fomalhaut', kind: 'prairie', x: 0.018, z: -0.228, w: 0.066, turn: turned(158), color: '#b98d6b' },
    { name: 'Ganymede', kind: 'prairie', x: -0.008, z: -0.173, w: 0.07, turn: turned(105), color: '#c9ab84' },
    { name: 'Endor', kind: 'treehouse', x: 0.013, z: -0.287, w: 0.02 },
    // Farm campus.
    { name: 'Barn', kind: 'barn', x: -0.089, z: -0.353, w: 0.058, turn: turned(20) },
    { name: 'Shed', kind: 'stable', x: 0.012, z: -0.362, w: 0.078, turn: turned(9), color: '#c9b28c' },
    { name: 'Stable', kind: 'stable', x: -0.034, z: -0.438, w: 0.062, turn: turned(64) },
    // Central Park campus.
    { name: 'Heaven', kind: 'prairie', x: 0.012, z: -0.05, w: 0.065, turn: turned(141), color: '#e6e1d4', roof: '#8fa3b3' },
    { name: 'Isis', kind: 'moated', x: 0.054, z: 0.012, w: 0.062, turn: turned(177) },
    { name: 'Juno', kind: 'desert', x: 0.05, z: 0.095, w: 0.062, turn: turned(94) },
    { name: 'Kohoutek', kind: 'prairie', x: -0.004, z: 0.15, w: 0.072, turn: turned(66), color: '#b9a08a', roof: '#59636e' },
    // King's Cross, and the Wizards Academy round its court.
    { name: "King's Cross", kind: 'station', x: 0.037, z: 0.209, w: 0.036, turn: turned(21) },
    { name: 'Library', kind: 'castle', x: 0.001, z: 0.268, w: 0.062, turn: turned(146) },
    { name: 'Observatory', kind: 'dome', x: 0.043, z: 0.287, w: 0.07, turn: turned(70) },
    { name: 'Classroom', kind: 'castle', x: 0.003, z: 0.313, w: 0.05, turn: turned(238) },
    { name: 'Great Hall', kind: 'great', x: 0.018, z: 0.355, w: 0.072, turn: turned(146) },
    { name: 'Fortress', kind: 'keep', x: -0.037, z: 0.352, w: 0.056, turn: turned(63) },
    { name: 'Creatures', kind: 'castle', x: -0.066, z: 0.398, w: 0.066, turn: turned(48), roof: '#5a5f52' },
    { name: 'Guilds', kind: 'castle', x: 0.011, z: 0.411, w: 0.064, turn: turned(152), roof: '#5c4f5a' },
    // Storybook campus.
    { name: 'Grimm', kind: 'timber', x: 0.105, z: 0.122, w: 0.07, turn: turned(81) },
    { name: 'Alice', kind: 'cards', x: 0.117, z: 0.211, w: 0.07, turn: turned(56) },
    { name: 'Chocolate Factory', kind: 'factory', x: 0.175, z: 0.12, w: 0.071, turn: turned(190) },
    { name: 'Oz', kind: 'emerald', x: 0.178, z: 0.212, w: 0.068, turn: turned(263) },
    { name: 'Jules Verne', kind: 'onion', x: 0.24, z: 0.144, w: 0.074, turn: turned(303) },
    { name: 'Mystery', kind: 'castle', x: 0.287, z: 0.168, w: 0.068, turn: turned(279), roof: '#3f4a4f' },
    { name: 'Sci-Fi', kind: 'saucer', x: 0.286, z: 0.241, w: 0.062, turn: turned(32) },
    { name: 'Castaway', kind: 'island', x: 0.23, z: 0.308, w: 0.056, turn: turned(100) },
    // Other Worlds.
    { name: 'Azland', kind: 'prairie', x: -0.184, z: 0.39, w: 0.066, turn: turned(100), color: '#cdbfa2', roof: '#7a6a5a' },
    { name: 'Elvendell', kind: 'prairie', x: -0.271, z: 0.347, w: 0.078, turn: turned(171), color: '#e3dfcf', roof: '#5f8f7a' },
    { name: 'Underhill', kind: 'burrow', x: -0.205, z: 0.306, w: 0.062, turn: turned(-25) },
  ],
  links: [
    ['Azland', 'Creatures'], ['Creatures', 'Guilds'], ['Creatures', 'Great Hall'], ['Guilds', 'Great Hall'], ['Great Hall', 'Classroom'], ['Fortress', 'Classroom'], ['Classroom', 'Library'],
    ['Kohoutek', 'Juno'], ['Juno', 'Grimm'], ['Grimm', 'Alice'], ['Grimm', 'Chocolate Factory'], ['Chocolate Factory', 'Jules Verne'], ['Jules Verne', 'Mystery'], ['Mystery', 'Sci-Fi'],
    ['Heaven', 'Isis'], ['Andromeda', 'Ganymede'], ['Andromeda', 'Borealis'], ['Barn', 'Shed'],
  ],
  grounds: [
    // Lake Gandalf, and the ponds.
    { kind: 'water', line: [-0.325, 0.085, -0.302, 0.12, -0.284, 0.155, -0.268, 0.192], w: 0.044 },
    { kind: 'water', line: [-0.122, -0.232, -0.105, -0.243, -0.09, -0.24], w: 0.02 },
    { kind: 'water', line: [-0.125, -0.43, -0.112, -0.452, -0.1, -0.474], w: 0.028 },
    // Northern Lights, round the east side from the highway, Hubble and Milky Way round the west, Epic Lane along the south.
    { kind: 'road', line: [0.33, 0.45, 0.365, 0.38, 0.39, 0.283, 0.366, 0.188, 0.283, 0.088, 0.171, 0.064, 0.106, 0.004, 0.092, -0.135, 0.1, -0.324, 0.143, -0.391, 0.245, -0.419, 0.32, -0.476, 0.366, -0.61] },
    { kind: 'road', line: [0.33, 0.45, 0.2, 0.468, 0.06, 0.462, -0.08, 0.46, -0.13, 0.4, -0.135, 0.31, -0.185, 0.21, -0.232, 0.11, -0.24, -0.02, -0.205, -0.115, -0.118, -0.145, -0.135, -0.245, -0.118, -0.3, -0.18, -0.36, -0.205, -0.43, -0.13, -0.525, 0.04, -0.555, 0.2, -0.535, 0.32, -0.476] },
    { kind: 'path', line: [-0.02, 0.24, -0.02, 0.1, -0.03, 0.0, -0.05, -0.07] },
    { kind: 'path', line: [-0.055, -0.13, -0.045, -0.18, -0.03, -0.225, -0.07, -0.21] },
    { kind: 'path', line: [0.06, 0.18, 0.09, 0.172, 0.14, 0.168, 0.2, 0.17, 0.25, 0.2] },
    { kind: 'path', line: [-0.04, 0.32, -0.018, 0.335, 0.01, 0.33] },
    // The yellow brick road.
    { kind: 'path', line: [0.142, 0.17, 0.155, 0.182, 0.148, 0.196, 0.16, 0.205, 0.172, 0.206], color: '#f0c22e' },
    { kind: 'solar', line: [0.036, -0.196, 0.076, -0.118] },
    { kind: 'trees', line: [-0.044, -0.335, 0.068, -0.272] },
    { kind: 'trees', line: [-0.11, 0.425, -0.09, 0.45] },
    { kind: 'trees', line: [0.07, 0.385, 0.12, 0.44] },
    { kind: 'trees', line: [-0.05, -0.022, -0.03, 0.09] },
    { kind: 'trees', line: [0.13, 0.27, 0.14, 0.36] },
    { kind: 'trees', line: [-0.3, -0.09, -0.27, 0.02] },
    { kind: 'trees', line: [0.215, 0.18, 0.245, 0.215] },
  ],
};
