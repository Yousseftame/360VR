/**
 * SITE LAYOUT — Birla Industrial & Technological Museum (BITM)
 * ---------------------------------------------------------------------------
 * 13 connected real-life 360° gallery rooms inside ONE museum building
 * (photography from Wikimedia Commons, CC BY 3.0).
 *
 * Units: meters (x = east, y = north).
 * `floorplan` defines the exact architectural rooms, cutaway walls, doorways,
 * columns, staircases, and display plinths rendered in the 3D cutaway mini-map!
 */

export const SITE = {
  title: 'Science & Tech Museum',
  subtitle: '13-Gallery 360° Virtual Tour',
  origin: [88.3639, 22.5396], // BITM Kolkata
  cameraHeight: 1.6,
  startNodeId: '1',

  nodes: [
    {
      id: '1',
      name: 'Main Entrance Lobby',
      file: 'museum-1',
      x: -2,
      y: -13,
      links: ['2', '5', '9'],
      description: 'Welcome to the Ground Floor Lobby — explore the galleries in every wing.',
    },
    {
      id: '2',
      name: 'Light Exhibition Reception',
      file: 'museum-2',
      x: 14,
      y: -13,
      links: ['1', '3', '4'],
      description: 'Entrance foyer to the special "Light Matters" optics exhibition.',
    },
    {
      id: '3',
      name: 'Light Matters Hall',
      file: 'museum-3',
      x: 26,
      y: -6,
      links: ['2', '12'],
      description: 'Interactive displays exploring prisms, optics, lasers, and vision.',
    },
    {
      id: '4',
      name: 'Museum Cafeteria',
      file: 'museum-4',
      x: 26,
      y: -17,
      links: ['2'],
      description: 'Sunlit refreshment hall on the southeast corner of the museum.',
    },
    {
      id: '5',
      name: 'Transport Gallery',
      file: 'museum-5',
      x: -20,
      y: -12,
      links: ['1', '6'],
      description: 'Evolution of mobility — from early wheels and carriages to locomotives.',
    },
    {
      id: '6',
      name: 'Motive Power Gallery',
      file: 'museum-6',
      x: -20,
      y: 3,
      links: ['5', '7', '9'],
      description: 'Working cutaways of steam engines, turbines, and internal combustion.',
    },
    {
      id: '7',
      name: 'Fascinating Physics',
      file: 'museum-7',
      x: -18,
      y: 16,
      links: ['6', '8', '9'],
      description: 'Hands-on experiments in sound, magnetism, gravity, and motion.',
    },
    {
      id: '8',
      name: 'Electricity Gallery',
      file: 'museum-8',
      x: -4,
      y: 17,
      links: ['7', '10'],
      description: 'Historic dynamos, high-voltage coils, and the story of electric power.',
    },
    {
      id: '9',
      name: 'Grand Atrium',
      file: 'museum-9',
      x: -2,
      y: 2,
      links: ['1', '6', '7', '10', '13'],
      description: 'Central columned hall connecting all major exhibition wings.',
    },
    {
      id: '10',
      name: 'Mathematics Gallery',
      file: 'museum-10',
      x: 10,
      y: 17,
      links: ['8', '9', '11'],
      description: 'Visualizing geometry, symmetry, probability, and mathematical models.',
    },
    {
      id: '11',
      name: 'Metals Gallery',
      file: 'museum-11',
      x: 24,
      y: 15,
      links: ['10', '12'],
      description: 'From ancient bronze casting to modern aerospace alloys.',
    },
    {
      id: '12',
      name: 'Television & Media Gallery',
      file: 'museum-12',
      x: 24,
      y: 4,
      links: ['3', '11', '13'],
      description: 'Vintage broadcast cameras, studio sets, and cinema projection history.',
    },
    {
      id: '13',
      name: 'Biotechnology Gallery',
      file: 'museum-13',
      x: 12,
      y: 3,
      links: ['9', '12'],
      description: 'DNA models, microbiology, and modern life-science breakthroughs.',
    },
  ],

  /**
   * Architectural Cutaway Floor Plan (exact rooms, doorways, columns & stairs)
   * Floor styles: 'stone' (warm travertine), 'carpet' (deep museum crimson),
   * 'wood' (warm gallery parquet), 'slate' (cool exhibition tile)
   */
  floorplan: {
    rooms: [
      // Central Lobby & Grand Atrium (stone)
      { id: 'r-lobby',   x: -2,  y: -13, w: 18, d: 13, floor: 'stone' },
      { id: 'r-atrium',  x: -2,  y: 2,   w: 18, d: 17, floor: 'stone' },
      // West Wing (slate / stone)
      { id: 'r-trans',   x: -20, y: -12, w: 16, d: 14, floor: 'slate' },
      { id: 'r-motive',  x: -20, y: 3,   w: 16, d: 14, floor: 'slate' },
      { id: 'r-physics', x: -18, y: 16,  w: 16, d: 11, floor: 'wood' },
      // North Wing (warm gallery wood)
      { id: 'r-elec',    x: -4,  y: 17,  w: 12, d: 11, floor: 'wood' },
      { id: 'r-math',    x: 10,  y: 17,  w: 14, d: 11, floor: 'wood' },
      { id: 'r-metals',  x: 24,  y: 15,  w: 13, d: 13, floor: 'stone' },
      // East Exhibition Wing (rich museum crimson carpet — like the reference image!)
      { id: 'r-recep',   x: 14,  y: -13, w: 13, d: 13, floor: 'stone' },
      { id: 'r-cafe',    x: 26,  y: -17, w: 11, d: 9,  floor: 'wood' },
      { id: 'r-light',   x: 26,  y: -6,  w: 12, d: 12, floor: 'carpet' },
      { id: 'r-tv',      x: 24,  y: 4,   w: 14, d: 10, floor: 'carpet' },
      { id: 'r-bio',     x: 13.5, y: 2.2, w: 13, d: 17.5, floor: 'stone' },
    ],

    // Outer & interior cutaway walls [x1, y1, x2, y2, thickness]
    // Gaps between segments create crisp architectural doorways!
    walls: [
      // South perimeter (with main entrance doorway at x = -2)
      [-28, -19.5, -5.5, -19.5, 1.3],
      [1.5, -19.5, 20.5, -19.5, 1.3],
      [20.5, -21.5, 31.5, -21.5, 1.3],
      [20.5, -19.5, 20.5, -21.5, 1.3],

      // West perimeter
      [-28, -19.5, -28, 10, 1.3],
      [-28, 10, -26, 10, 1.3],
      [-26, 10, -26, 21.5, 1.3],

      // North perimeter
      [-26, 21.5, 30.5, 21.5, 1.3],

      // East perimeter
      [30.5, 21.5, 30.5, 9, 1.3],
      [30.5, 9, 32, 9, 1.3],
      [32, 9, 32, -12, 1.3],
      [32, -12, 31.5, -12, 1.3],
      [31.5, -12, 31.5, -21.5, 1.3],

      // Interior wall: West Wing <-> Central Lobby/Atrium (doorways at y=-12, y=3)
      [-11.5, -19.5, -11.5, -14.5, 1.0],
      [-11.5, -9.5, -11.5, 0.5, 1.0],
      [-11.5, 5.5, -11.5, 10.5, 1.0],

      // Interior wall: Transport <-> Motive Power (doorway at x=-20)
      [-28, -4.5, -22.5, -4.5, 0.9],
      [-17.5, -4.5, -11.5, -4.5, 0.9],

      // Interior wall: Motive Power <-> Physics (doorway at x=-20)
      [-26, 10.5, -22.5, 10.5, 0.9],
      [-17.5, 10.5, -10.5, 10.5, 0.9],

      // Interior wall: Central Lobby <-> Grand Atrium (wide arch at x=-2)
      [-11.5, -6.5, -6, -6.5, 0.9],
      [2, -6.5, 7, -6.5, 0.9],

      // Interior wall: Atrium <-> North Wing (doorways at x=-10, x=6)
      [-10.5, 11, -6.5, 11, 0.9],
      [-1.5, 11, 7.5, 11, 0.9],
      [12.5, 11, 17.5, 11, 0.9],

      // North Wing dividers (Physics | Electricity | Math | Metals)
      [-10.2, 11, -10.2, 14.5, 0.9],
      [-10.2, 19, -10.2, 21.5, 0.9],
      [2.5, 11, 2.5, 14.5, 0.9],
      [2.5, 19, 2.5, 21.5, 0.9],
      [17.5, 11, 17.5, 13.5, 0.9],
      [17.5, 18, 17.5, 21.5, 0.9],

      // Central <-> East Wing dividers (doorways at y=-13, y=3)
      [7.2, -19.5, 7.2, -15.5, 1.0],
      [7.2, -10.5, 7.2, 0.5, 1.0],
      [7.2, 5.5, 7.2, 11, 1.0],

      // East Wing internal walls (Reception | Bio | Light | TV | Cafe)
      [7.2, -6.5, 20, -6.5, 0.9],
      [20, -19.5, 20, -15, 0.9],
      [20, -10.5, 20, -8.5, 0.9],
      [20, -3.5, 20, 1.5, 0.9],
      [20, 6.5, 20, 11, 0.9],
      [20, -12, 24, -12, 0.9],
      [28.5, -12, 31.5, -12, 0.9],
      [20, -0.5, 23.5, -0.5, 0.9],
      [27.5, -0.5, 32, -0.5, 0.9],
      [17.5, 9.5, 22, 9.5, 0.9],
      [26.5, 9.5, 30.5, 9.5, 0.9],
    ],

    // Architectural columns in the Grand Atrium & Main Lobby
    columns: [
      [-6.5, -10.5], [2.5, -10.5],
      [-6.5, -2.5],  [2.5, -2.5],
      [-6.5, 5.5],   [2.5, 5.5],
    ],

    // Grand entrance steps & exhibition display plinths
    stairs: [
      { x: -2, y: -20.5, w: 7, d: 2.2, steps: 4 },
    ],
    plinths: [
      { x: -20, y: -16, w: 6, d: 2, color: 0x8b5a2b },
      { x: -20, y: 7,   w: 5, d: 2, color: 0x64748b },
      { x: 26,  y: -6,  w: 3.5, d: 3.5, color: 0xd97706 }, // Light Matters centerpiece
      { x: 25,  y: 4,   w: 4.5, d: 2.2, color: 0xd97706 }, // TV Studio desk
    ],
  },

  /** Featured Exhibit Info Hotspots (black "i" badges on the floor plan & 360 view) */
  pois: [
    {
      id: 'poi-light',
      name: 'Laser & Prism Pavilion',
      x: 28,
      y: -3,
      z: 2.0,
      description: `
        <h2>Light Matters Exhibition</h2>
        <p>Explore how lenses, prisms, and lasers bend light to power modern medicine,
        fiber-optic communication, and astronomy.</p>`,
    },
    {
      id: 'poi-steam',
      name: 'Historic Steam Engine',
      x: -23,
      y: 0,
      z: 2.0,
      description: `
        <h2>Motive Power — Steam & Turbines</h2>
        <p>Full-scale sectioned engines demonstrating how thermal energy drove the
        Industrial Revolution.</p>`,
    },
    {
      id: 'poi-dna',
      name: 'Double-Helix DNA Model',
      x: 13,
      y: 6.5,
      z: 2.2,
      description: `
        <h2>Biotechnology & Genetics</h2>
        <p>Interactive molecular models illustrating DNA replication, vaccines, and
        sustainable bio-engineering.</p>`,
    },
    {
      id: 'poi-atrium',
      name: 'Central Atrium Rotunda',
      x: -2,
      y: 6.5,
      z: 2.4,
      description: `
        <h2>Grand Atrium</h2>
        <p>The architectural heart of the museum connecting the Engineering, Science,
        and Light &amp; Media wings.</p>`,
    },
    {
      id: 'poi-math',
      name: 'Geometry & Golden Ratio',
      x: 10,
      y: 19.5,
      z: 2.0,
      description: `
        <h2>Mathematics Gallery</h2>
        <p>Hands-on geometric puzzles, probability boards, and polyhedra sculptures.</p>`,
    },
  ],
};
