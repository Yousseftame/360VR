/**
 * GUIDE KNOWLEDGE — the words visitors may use for each place, plus ready answers.
 * ---------------------------------------------------------------------------
 * Everything here runs in the browser: no AI service, no key, no cost.
 * For a new building: replace the aliases (ids come from src/site.js) and the FAQ.
 *
 * aliases   phrases that point to a viewpoint (node id) or a feature (poi id).
 *           Lower-case. English, German and Arabic all work.
 * HIGHLIGHTS  the "surprise me / most impressive" route, in order.
 * FAQ       questions that have a fixed answer (keywords -> answer).
 */

export const ALIASES = {
  // ---------------------------------------------------------------- viewpoints
  porch: ['entrance', 'entry', 'front door', 'main door', 'porch', 'outside', 'beginning', 'start of the tour', 'eingang', 'مدخل', 'المدخل', 'الباب'],
  aisle: ['lower hall', 'lobby', 'foyer', 'arcade', 'ground floor', 'downstairs', 'untere halle', 'الطابق الارضي', 'الدور الارضي', 'تحت'],
  lowerWest: ['lower hall west', 'terracotta', 'terracotta floor'],
  lowerEast: ['lower hall east', 'exhibition', 'exhibitions', 'information desk', 'info desk', 'courtyard windows', 'ausstellung', 'معرض'],
  stairFoot: ['grand staircase', 'staircase', 'stairs', 'stair', 'steps', 'treppe', 'treppenhaus', 'درج', 'الدرج', 'سلم', 'السلم'],
  stairLanding: ['landing', 'staircase landing', 'where the stairs split'],
  stairWest: ['west flight', 'balustrade', 'balustrades', 'putti', 'cherubs', 'angels', 'newel posts'],
  stairTop: ['top of the stairs', 'top of the staircase', 'stairwell', 'sunburst', 'sunburst ceiling'],
  upperWest: ['upper hall', 'upstairs', 'main floor', 'first floor', 'upper floor', 'marble hall', 'obere halle', 'الطابق الاول', 'الدور الاول', 'فوق'],
  upperEast: ['upper hall east', 'chandeliers', 'chandelier', 'red marble', 'kronleuchter', 'ثريا', 'نجف'],
  vestibule: ['vestibule', 'east vestibule', 'anteroom', 'ante room'],
  council: ['historic council chamber', 'old council chamber', 'council chamber', 'historic chamber', 'portraits', 'portrait paintings', 'paintings', 'panelling', 'ratssaal', 'قاعة المجلس القديمة'],
  councilWest: ['leaded windows', 'tall windows', 'five windows', 'stained glass'],
  banquet: ['banquet hall', 'banquet', 'festival hall', 'ballroom', 'reception hall', 'party', 'festsaal', 'قاعة الحفلات', 'قاعة الاحتفالات'],
  banquetEast: ['gallery end', 'balcony', 'under the balcony', 'balkon', 'شرفة', 'بلكونة'],
  banquetStage: ['velvet curtains', 'curtains', 'concert', 'concerts', 'buhne', 'مسرح', 'المسرح'],
  debatingChamber: ['debating chamber', 'scottish parliament', 'holyrood', 'edinburgh', 'scotland', '360 video', '360° video', '360 degree video', 'presenter', 'sign language', 'bsl', 'special scene', 'guest scene', 'plenarsaal', 'فيديو', 'الفيديو', 'البرلمان الاسكتلندي'],
  cityCouncil: ['city council chamber', 'city council', 'council meets', 'where the council meets', 'councillors', 'parliament', 'ratsplenarsaal', 'stadtrat', 'مجلس المدينة', 'البلدية'],

  // ------------------------------------------------------------------ features
  'poi-stair': ['ceremonial staircase', 'baroque staircase', 'palace stairs'],
  'poi-statue': ['statue', 'sculpture', 'marble figure', 'marble statue', 'skulptur', 'statue at the stairhead', 'تمثال', 'التمثال'],
  'poi-ceiling': ['stucco ceiling', 'stucco', 'art nouveau', 'art nouveau ceiling', 'barrel vault', 'jugendstil', 'stuck'],
  'poi-coffers': ['coffered ceiling', 'gilded ceiling', 'golden ceiling', 'gold ceiling', 'ceiling', 'most beautiful ceiling', 'most impressive ceiling', 'kassettendecke', 'سقف', 'السقف'],
  'poi-vaults': ['vaults', 'vaulted', 'vaulted hall', 'cross vaults', 'arches', 'gewolbe', 'اقواس', 'الاقواس'],
  'poi-stage': ['stage', 'the stage'],
  'poi-holyrood': ['oak beams', 'oak roof', 'roof beams', 'hemicycle'],
  'poi-presidium': ['presidium', 'speaker', 'podium', 'lectern', 'where the mayor sits', 'mayor', 'oberburgermeister', 'المنصة'],
};

/** "Surprise me" / "show me the best" route */
export const HIGHLIGHTS = [
  { node: 'council', feature: 'poi-coffers' },
  { node: 'stairFoot', feature: 'poi-stair' },
  { node: 'upperEast', feature: 'poi-ceiling' },
  { node: 'banquet', feature: 'poi-stage' },
  { node: 'cityCouncil', feature: 'poi-presidium' },
  { node: 'lowerEast', feature: 'poi-vaults' },
];

/**
 * Fixed answers. Please review the facts before going live.
 * `go` (optional) moves the visitor too.
 */
export const FAQ = [
  {
    keys: ['history', 'when was it built', 'when built', 'how old', 'architect', 'who designed', 'who built', 'designed by', 'built by', 'geschichte', 'تاريخ', 'متى بني', 'من صمم'],
    answer:
      'Leipzig’s New Town Hall (Neues Rathaus) was built between 1899 and 1905 to designs by the architect Hugo Licht, on the site of the old Pleissenburg castle. It has been the seat of the city’s government ever since.',
    suggestions: ['Show me the tower facts', 'Take me to the entrance'],
  },
  {
    keys: ['tower', 'how tall', 'height', 'tallest', 'turm', 'برج', 'البرج'],
    answer:
      'The town hall tower rises about 115 metres, making it one of the tallest town hall towers in Germany. It stands where the tower of the old Pleissenburg castle once stood.',
    suggestions: ['Give me a quick history', 'Surprise me'],
  },
  {
    keys: ['who made this tour', 'who created this', 'quip', 'who are you', 'what are you'],
    answer:
      'I’m the tour guide of this QUIP 360° virtual tour. Ask me about any room, or tell me where you want to go and I’ll walk you there.',
    suggestions: ['Surprise me', 'What can you do?'],
  },
  {
    keys: ['video scene', 'is there a video', 'any video', 'watch a video', 'real person', 'who is talking', 'who is speaking', 'video credit'],
    answer:
      'Yes — the Debating Chamber viewpoint is a real 360° video: a guide presents the Scottish Parliament’s Debating Chamber in Edinburgh, with a British Sign Language interpreter. You can look around while it plays. Video by The Scottish Parliament, CC BY 3.0.',
    go: { node: 'debatingChamber' },
    suggestions: ['Surprise me', 'Take me to the City Council Chamber'],
  },
  {
    keys: ['photos', 'photographer', 'credits', 'license', 'copyright'],
    answer: 'The 360° photos are by Joachim Köhler, published on Wikimedia Commons under the CC BY-SA 4.0 license.',
  },
  {
    keys: ['how do i move', 'how to move', 'how do i walk', 'controls', 'navigate', 'how does this work', 'how to use'],
    answer:
      'Drag (or swipe) to look around, scroll or pinch to zoom, and click the white rings on the floor to walk. You can also click any room on the floor plan — or just ask me to take you somewhere.',
    suggestions: ['Take me to the Banquet Hall', 'Surprise me'],
  },
  {
    keys: ['map', 'floor plan', 'plan', 'karte', 'خريطة', 'الخريطة'],
    answer:
      'The floor plan is in the top-left corner: it shows where you are and which way you are looking. Press M to enlarge it, and switch floors with the Ground / Main buttons.',
  },
];
