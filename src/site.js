/**
 * SITE — New Town Hall (Neues Rathaus), Leipzig
 * ---------------------------------------------------------------------------
 * 17 connected REAL 360° photographs by Joachim Köhler (2025), Wikimedia Commons,
 * CC BY-SA 4.0. Two floors joined by the grand staircase.
 *
 * Plus one special VIDEO scene (node `debatingChamber`): a real 360° video in which a
 * guide presents the Debating Chamber of the Scottish Parliament (with a BSL
 * interpreter). It sits in a small "video annex" east of the City Council Chamber.
 * Published by The Scottish Parliament, CC BY 3.0 (see `video.credit` below).
 *
 * Units: meters. x = along the halls (west -> east), y = across (south -> north),
 * z = height. The layout was reconstructed from what the photographs show
 * (where each hall runs, which side the windows / arcades / doors are on).
 *
 * Per viewpoint:
 *  - x, y, z    where the camera stood (z = floor height of that spot)
 *  - pan        direction the CENTRE of the photo faces, in plan degrees
 *               (0 = +y "north", 90 = +x "east")
 *  - floor      which map floor it belongs to
 *  - links      viewpoints you can walk to
 */

const G = 0; // ground floor elevation
const U = 7.2; // main (upper) floor elevation

/** Desks on concentric arcs opening east toward (cx, cy), for the video annex floor plan */
const hemicycle = (cx, cy, radii, count) =>
  radii.flatMap((r) =>
    Array.from({ length: count }, (_, i) => {
      const a = (Math.PI * (0.62 + (0.76 * i) / (count - 1))); // west-facing arc
      const x = cx + Math.cos(a) * r;
      const y = cy + Math.sin(a) * r * 0.85;
      return [x - 0.7, y - 0.45, x + 0.7, y + 0.45, 0.75, 'wood'];
    })
  );

export const SITE = {
  title: 'Leipzig New Town Hall',
  subtitle: '18-Point 360° Heritage Tour',
  startNodeId: 'porch',
  showCompass: false, // plan directions, not true geographic north

  model: {
    eyeHeight: 1.6,
    floors: [
      { id: 0, name: 'Ground floor', label: 'Ground', short: 'G', z: G },
      { id: 1, name: 'Main floor', label: 'Main', short: '1', z: U },
    ],
    // building outline used to frame the map camera
    bounds: { minX: -9, maxX: 104, minY: -17, maxY: 25 },
  },

  nodes: [
    // ------------------------------------------------------------ ground floor
    {
      id: 'porch', name: 'Entrance Porch', photo: 30, floor: 0,
      x: 4, y: -4, z: G, pan: 45,
      links: ['aisle'],
      description: 'The columned entrance porch facing the city ring road.',
    },
    {
      id: 'aisle', name: 'Lower Hall — Entrance', photo: 0, floor: 0,
      x: 8, y: 1.6, z: G, pan: 0,
      links: ['porch', 'lowerWest', 'lowerEast', 'stairFoot'],
      description: 'Through the arcade into the vaulted Lower Hall.',
    },
    {
      id: 'lowerWest', name: 'Lower Hall — West', photo: 29, floor: 0,
      x: 13, y: 8, z: G, pan: 90,
      links: ['aisle', 'lowerEast', 'stairFoot'],
      description: 'Terracotta floors, cross vaults and a gallery above the arcades.',
    },
    {
      id: 'lowerEast', name: 'Lower Hall — East', photo: 27, floor: 0,
      x: 40, y: 7, z: G, pan: -90,
      links: ['lowerWest', 'aisle'],
      description: 'The full length of the Lower Hall, lit by tall courtyard windows.',
    },
    {
      id: 'stairFoot', name: 'Grand Staircase', photo: 9, floor: 0,
      x: 9.5, y: 13.6, z: G, pan: 0,
      links: ['lowerWest', 'aisle', 'stairLanding'],
      description: 'The ceremonial staircase, modelled on Baroque palace stairs.',
    },
    // --------------------------------------------------------------- staircase
    {
      id: 'stairLanding', name: 'Staircase Landing', photo: 6, floor: 0,
      x: 9.5, y: 21.2, z: 3.6, mapZ: 1.6, pan: 180,
      links: ['stairFoot', 'stairWest'],
      description: 'Where the staircase divides into two sweeping flights.',
    },
    {
      id: 'stairWest', name: 'Staircase — West Flight', photo: 10, floor: 0,
      x: 5.8, y: 17.5, z: 5.4, mapZ: 2.2, pan: 90,
      links: ['stairLanding', 'stairTop'],
      description: 'Carved stone balustrades and sculpted putti on the newel posts.',
    },
    // -------------------------------------------------------------- main floor
    {
      id: 'stairTop', name: 'Top of the Staircase', photo: 8, floor: 1,
      x: 9.5, y: 13.2, z: U, pan: 0,
      links: ['stairWest', 'upperWest'],
      description: 'Looking down the stairwell beneath the sunburst stucco ceiling.',
    },
    {
      id: 'upperWest', name: 'Upper Hall — West', photo: 14, floor: 1,
      x: 8, y: 7, z: U, pan: 90,
      links: ['stairTop', 'council', 'upperEast'],
      description: 'The marble Upper Hall, gateway to the representative rooms.',
    },
    {
      id: 'upperEast', name: 'Upper Hall — East', photo: 11, floor: 1,
      x: 40, y: 7, z: U, pan: -90,
      links: ['upperWest', 'vestibule', 'banquet'],
      description: 'Art Nouveau stucco, chandeliers and polished red marble.',
    },
    {
      id: 'vestibule', name: 'East Vestibule', photo: 13, floor: 1,
      x: 58.5, y: 7, z: U, pan: -90,
      links: ['upperEast', 'cityCouncil'],
      description: 'Ante-room to the City Council Chamber.',
    },
    {
      id: 'council', name: 'Historic Council Chamber', photo: 16, floor: 1,
      x: 11, y: -1.8, z: U, pan: 180,
      links: ['upperWest', 'councilWest'],
      description: 'Gilded coffered ceiling, carved panelling and portrait paintings.',
    },
    {
      id: 'councilWest', name: 'Council Chamber — West', photo: 22, floor: 1,
      x: 4.6, y: -5.5, z: U, pan: 90,
      links: ['council'],
      description: 'Five tall leaded windows light the historic chamber.',
    },
    {
      id: 'banquet', name: 'Banquet Hall', photo: 5, floor: 1,
      x: 36.5, y: -1.8, z: U, pan: 180,
      links: ['upperEast', 'banquetEast', 'banquetStage'],
      description: 'The festival hall, rebuilt in 1968 on the site of the old council hall.',
    },
    {
      id: 'banquetEast', name: 'Banquet Hall — Gallery End', photo: 2, floor: 1,
      x: 45.5, y: -7.5, z: U, pan: -90,
      links: ['banquet', 'banquetStage'],
      description: 'Under the balcony, looking toward the stage.',
    },
    {
      id: 'banquetStage', name: 'Banquet Hall — Stage', photo: 3, floor: 1,
      x: 29, y: -7.5, z: U, pan: 90,
      links: ['banquet', 'banquetEast'],
      description: 'In front of the stage and its red velvet curtains.',
    },
    {
      id: 'cityCouncil', name: 'City Council Chamber', photo: 23, floor: 1,
      x: 61.5, y: -7, z: U, pan: 90,
      links: ['vestibule', 'debatingChamber'],
      description: 'Where Leipzig’s city council meets today.',
    },
    // ------------------------------------------------- special scene: 360° video
    {
      id: 'debatingChamber', name: 'Debating Chamber — 360° Video', floor: 1,
      x: 95.5, y: -7, z: U, pan: 90,
      links: ['cityCouncil'],
      description: 'Guest scene: a guide presents the Scottish Parliament’s Debating Chamber in a 360° video.',
      // the still panorama (public/panos/debatingChamber.jpg) shows until the video plays
      video: {
        src: '/video/debating-chamber-360.webm',
        layout: 'eac', // YouTube 3x2 equi-angular cubemap, converted on the GPU (src/video-scene.js)
        startAt: 7.3, // skip the white logo intro: the room and the guide's first words
        lookAt: { yaw: -30, pitch: -5 }, // between the guide and the interpreter (turned to on arrival)
        lookAtNarrow: { yaw: -56, pitch: -5 }, // the speaking guide, on narrow (portrait) screens
        title: 'Inside the Debating Chamber',
        credit: '360° video: The Scottish Parliament',
        license: 'CC BY 3.0',
        licenseUrl: 'https://creativecommons.org/licenses/by/3.0/',
        sourceUrl: 'https://commons.wikimedia.org/wiki/File:Immersive_Tour-_The_Debating_Chamber_at_the_Scottish_Parliament_(BSL).webm',
      },
    },
  ],

  /** Points of interest pinned to real features (x, y, z in meters) */
  pois: [
    {
      id: 'poi-stair', node: 'stairFoot', x: 9.5, y: 19, z: 2.4,
      name: 'The Ceremonial Staircase',
      description: `
        <h2>The Ceremonial Staircase</h2>
        <p>A single grand flight rises from the Lower Hall and divides at the landing
        into two curving flights, guarded by carved stone figures and topped by a
        sunburst stucco ceiling.</p>`,
    },
    {
      id: 'poi-statue', node: 'upperWest', x: 9.5, y: 12.4, z: U + 1.6,
      name: 'Sculpture at the Stairhead',
      description: `
        <h2>Sculpture at the Stairhead</h2>
        <p>A marble figure greets visitors arriving from the staircase at the
        threshold of the Upper Hall.</p>`,
    },
    {
      id: 'poi-ceiling', node: 'upperEast', x: 28, y: 7, z: U + 6.5,
      name: 'Art Nouveau Stucco Ceiling',
      description: `
        <h2>Stucco Ceiling</h2>
        <p>The barrel vault of the Upper Hall is covered in flowing Art Nouveau
        stucco ornament, lit by a row of chandeliers.</p>`,
    },
    {
      id: 'poi-coffers', node: 'council', x: 11, y: -6, z: U + 6.8,
      name: 'Gilded Coffered Ceiling',
      description: `
        <h2>Historic Council Chamber</h2>
        <p>About 18 m long and 11 m wide, the chamber sits directly above the main
        entrance. Its richly painted and gilded coffered ceiling is one of the
        building’s treasures.</p>`,
    },
    {
      id: 'poi-vaults', node: 'lowerEast', x: 28, y: 7, z: 5.5,
      name: 'Cross-Vaulted Lower Hall',
      description: `
        <h2>The Lower Hall</h2>
        <p>The vaulted ground-floor hall holds the information desk and changing
        exhibitions; galleries run above its arcades.</p>`,
    },
    {
      id: 'poi-stage', node: 'banquet', x: 25.5, y: -7.5, z: U + 3,
      name: 'The Stage',
      description: `
        <h2>Banquet Hall</h2>
        <p>Created in 1968 where the city councillors once met, the hall is used for
        receptions, concerts and ceremonies.</p>`,
    },
    {
      id: 'poi-presidium', node: 'cityCouncil', x: 80, y: -7, z: U + 1.5,
      name: 'Council Presidium',
      description: `
        <h2>City Council Chamber</h2>
        <p>The modern chamber of Leipzig’s city council, with public galleries
        along both sides.</p>`,
    },
    {
      id: 'poi-holyrood', node: 'debatingChamber', yaw: 24, pitch: 56, mapDistance: 4,
      name: 'The Debating Chamber',
      description: `
        <h2>The Debating Chamber</h2>
        <p>A guest scene from Edinburgh: in this 360° video a guide takes you onto the
        floor of the Scottish Parliament’s Debating Chamber, where its members debate
        and pass laws, with a British Sign Language interpreter beside him.</p>
        <p>The hemicycle of oak and sycamore desks sits under a roof of laminated oak
        beams held together by stainless-steel joints.</p>
        <p class="poi-credit">360° video: <a href="https://commons.wikimedia.org/wiki/File:Immersive_Tour-_The_Debating_Chamber_at_the_Scottish_Parliament_(BSL).webm" target="_blank" rel="noopener noreferrer">The Scottish Parliament</a>,
        <a href="https://creativecommons.org/licenses/by/3.0/" target="_blank" rel="noopener noreferrer">CC BY 3.0</a></p>`,
    },
  ],

  /**
   * 3D map layout (drawn by src/building.js). Each floor lists:
   *  slabs  [x1, y1, x2, y2, material]          floor areas
   *  walls  [x1, y1, x2, y2, thickness?]        segments (leave gaps for doors)
   *  windows[x1, y1, x2, y2]                    glazing drawn on a wall line
   *  piers  [x, y, size?]                       arcade piers / columns
   *  blocks [x1, y1, x2, y2, h, material, z?]   furniture, stages, steps
   */
  layout: {
    0: {
      slabs: [
        [0, -8, 24, 0, 'stone'],          // entrance porch
        [-8, 0, 56, 12, 'terracotta'],    // lower hall
        [4, 12, 15, 20, 'terracotta'],    // stair hall (ground)
      ],
      walls: [
        // porch
        [0, -8, 2, -8], [4.2, -8, 24, -8], [0, -8, 0, 0], [24, -8, 24, 0],
        // lower hall
        [-8, 0, 7, 0], [9, 0, 56, 0],
        [-8, 12, 7, 12], [12, 12, 56, 12],
        [-8, 0, -8, 12], [56, 0, 56, 5], [56, 7, 56, 12],
        // stair hall
        [4, 12, 4, 24], [15, 12, 15, 24], [4, 24, 15, 24],
      ],
      windows: [
        [6, -8, 10, -8], [13, -8, 17, -8], [19, -8, 23, -8],
        [-6, 12, -2, 12], [15, 12, 18, 12], [21, 12, 24, 12], [27, 12, 30, 12],
        [33, 12, 36, 12], [39, 12, 42, 12], [45, 12, 48, 12], [51, 12, 54, 12],
        [6.5, 24, 12.5, 24],
      ],
      piers: [
        [1.5, -6.5, 0.8], [1.5, -4.5, 0.8], [1.5, -2.5, 0.8],
        ...[-5, 0, 5, 14, 19, 24, 29, 34, 39, 44, 49, 54].map((x) => [x, 4, 1.0]),
      ],
      blocks: [
        [6, -2, 10, 0, 0.5, 'stone'],                 // steps up to the inner doors
        // staircase, drawn compressed in height so it fits the cut-away walls
        [7.6, 12, 11.4, 20, 1.6, 'stair', 0],         // lower flight
        [4, 20, 15, 24, 1.6, 'carpet', 0],            // landing
        [4.4, 13, 7.2, 20, 1.1, 'stairUp', 1.6],      // west upper flight
        [11.8, 13, 14.6, 20, 1.1, 'stairUp', 1.6],    // east upper flight
        [16, 11.2, 19, 11.7, 0.5, 'wood'], [22, 11.2, 25, 11.7, 0.5, 'wood'],
        [34, 11.2, 37, 11.7, 0.5, 'wood'], [46, 11.2, 49, 11.7, 0.5, 'wood'],
      ],
    },
    1: {
      slabs: [
        [-8, 0, 56, 12, 'marble'],        // upper hall
        [6, 12, 13, 14, 'marble'],        // stair gallery
        [56, 2, 62, 12, 'marble'],        // east vestibule
        [2, -11, 20, 0, 'parquet'],       // historic council chamber
        [24, -15, 50, 0, 'parquet'],      // banquet hall
        [57, -16, 83, 2, 'carpetGrey'],   // city council chamber
        [83, -8.2, 86, -5.8, 'marble'],   // passage to the video annex
        [86, -15, 103, 1, 'parquet'],     // video annex: Debating Chamber (360° video)
      ],
      walls: [
        // upper hall
        [-8, 0, 7.4, 0], [8.6, 0, 13.4, 0], [14.6, 0, 35.5, 0], [37.5, 0, 56, 0],
        [-8, 12, 6, 12], [13, 12, 56, 12],
        [-8, 0, -8, 12],
        [56, 0, 56, 4], [56, 10, 56, 12],
        // stair gallery
        [6, 12, 6, 14], [13, 12, 13, 14],
        // vestibule
        [56, 2, 59.4, 2], [61.4, 2, 62, 2], [62, 2, 62, 12], [56, 12, 62, 12],
        // historic council chamber
        [2, -11, 20, -11], [2, -11, 2, 0], [20, -11, 20, 0], [2, 0, 7.4, 0], [8.6, 0, 13.4, 0], [14.6, 0, 20, 0],
        // banquet hall
        [24, -15, 50, -15], [24, -15, 24, 0], [50, -15, 50, 0], [24, 0, 35.5, 0], [37.5, 0, 50, 0],
        // city council chamber
        [57, -16, 83, -16], [57, -16, 57, 2], [83, -16, 83, -8.2], [83, -5.8, 83, 2], [57, 2, 59.4, 2], [61.4, 2, 83, 2],
        // passage + video annex
        [83, -8.2, 86, -8.2, 0.4], [83, -5.8, 86, -5.8, 0.4],
        [86, -15, 103, -15], [86, 1, 103, 1], [103, -15, 103, 1], [86, -15, 86, -8.2], [86, -5.8, 86, 1],
      ],
      windows: [
        ...[16, 21, 26, 31, 36, 41, 46, 51].map((x) => [x, 12, x + 3, 12]),
        [3.5, -11, 6, -11], [7, -11, 9.5, -11], [10.5, -11, 13, -11], [14, -11, 16.5, -11], [17.5, -11, 19, -11],
        [30, -15, 33.5, -15], [36, -15, 39.5, -15], [42, -15, 45.5, -15],
        [83, -12, 83, -9], [83, -5, 83, -2],
        [89, -15, 93, -15], [96, -15, 100, -15], [89, 1, 93, 1], [96, 1, 100, 1],
      ],
      piers: [
        ...[-5, 0, 5, 14, 19, 24, 29, 34, 39, 44, 49, 54].map((x) => [x, 4, 0.9]),
      ],
      blocks: [
        // stair-head balustrade and statue
        [6, 13.8, 13, 14.1, 1.1, 'stoneDark'],
        [9.1, 12.2, 9.9, 12.9, 1.8, 'statue'],
        // historic council chamber: U-shaped table + fireplaces
        [5, -8.5, 17, -7.3, 0.75, 'wood'], [5, -7.3, 6.2, -2.5, 0.75, 'wood'], [15.8, -7.3, 17, -2.5, 0.75, 'wood'],
        [2, -6.5, 2.6, -4.5, 2.2, 'stoneDark'], [19.4, -6.5, 20, -4.5, 2.2, 'stoneDark'],
        // banquet hall: stage + curtains, balcony, table ring
        [24, -12, 27.5, -3, 1.0, 'wood'],
        [27.3, -12, 27.6, -10.5, 4.5, 'curtain'], [27.3, -4.5, 27.6, -3, 4.5, 'curtain'],
        [46.5, -15, 50, 0, 0.6, 'balcony'],
        [31, -10.5, 41, -9.6, 0.75, 'table'], [31, -5.4, 41, -4.5, 0.75, 'table'],
        [31, -9.6, 31.9, -5.4, 0.75, 'table'], [40.1, -9.6, 41, -5.4, 0.75, 'table'],
        // city council chamber: galleries, desks, presidium
        [57, -1.5, 83, 2, 0.6, 'balcony'],
        [57, -16, 83, -12.5, 0.6, 'balcony'],
        [78.5, -9, 80, -5, 1.1, 'wood'],
        ...[63, 67, 71, 75].flatMap((x) => [
          [x, -10.5, x + 2.4, -9.6, 0.75, 'wood'],
          [x, -4.4, x + 2.4, -3.5, 0.75, 'wood'],
        ]),
        // video annex: presiding desk to the east, a hemicycle of desks facing it
        [99.5, -9, 100.7, -5, 0.9, 'wood'],
        ...hemicycle(99.5, -7, [6.5, 9], 7),
      ],
    },
  },

  /** Shown in the corner of the tour (required by the CC BY-SA license). */
  credits: {
    text: '360° photos: Joachim Köhler / Wikimedia Commons',
    license: 'CC BY-SA 4.0',
    licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0/',
  },
};
