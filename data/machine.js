/* The bread machine this log is kept for. Everything the interface knows about the
   machine comes from here: program names, which loaf sizes and crust colours each
   program offers, and its total time in minutes (from the manual's Programs & Timing
   tables). `aka` lists names recipes commonly use for the same program. `dough` marks a
   program that stops before baking. `manual` marks the one whose time is set by hand each
   time it is used, which the log records as added time. `kneading` is a dough program's time
   without its rise: the log records the rise as proofing, so Dough's 90 minutes are 25 of
   kneading and a 65 minute proof in the machine (`proofMinutes`). `fast` and `wholeWheat` mark
   the programs two achievements look for. `emoji` is what pops out of a program when it is chosen. */
(function (root) {
  var LGT = root.LGT = root.LGT || {};
  LGT.machine = {
    model: 'Cuisinart CBK-110NAS',
    proofMinutes: 65,
    sizes: [
      { id: '1', label: '1 lb' },
      { id: '1.5', label: '1½ lb' },
      { id: '2', label: '2 lb' }
    ],
    crusts: [
      { id: 'light', label: 'Light' },
      { id: 'medium', label: 'Medium' },
      { id: 'dark', label: 'Dark' }
    ],
    programs: [
      { n: 1, name: 'White', emoji: '🍞', aka: ['Basic'], crust: true, minutes: { '1': 198, '1.5': 205, '2': 210 } },
      { n: 2, name: 'French', emoji: '🥖', aka: ['Italian'], crust: false, minutes: { '1': 245, '1.5': 255, '2': 260 } },
      { n: 3, name: 'Whole Wheat', emoji: '🌾', aka: ['Whole Grain', 'Wheat'], crust: true, minutes: { '1': 237, '1.5': 245, '2': 250 }, wholeWheat: true },
      { n: 4, name: 'Ultra-Fast', emoji: '⚡', aka: ['Rapid', 'Express'], crust: true, minutes: { '1': 113, '1.5': 123 }, fast: true },
      { n: 5, name: 'Sweet', emoji: '🍯', aka: [], crust: true, minutes: { '1': 195, '1.5': 200 } },
      { n: 6, name: 'Gluten-Free', emoji: '🌱', aka: [], crust: true, minutes: { '1.5': 135 } },
      { n: 7, name: 'Artisan Dough', emoji: '🫓', aka: [], crust: false, total: 305, dough: true },
      { n: 8, name: 'Dough', emoji: '🥣', aka: ['Pizza Dough'], crust: false, total: 90, dough: true, kneading: 25 },
      { n: 9, name: 'Jam', emoji: '🍓', aka: [], crust: false, total: 80 },
      { n: 10, name: 'Packaged Mix', emoji: '📦', aka: [], crust: true, total: 154 },
      { n: 11, name: 'Cake', emoji: '🍰', aka: ['Quick Bread'], crust: false, total: 112 },
      { n: 12, name: 'Bake', emoji: '🔥', aka: ['Bake Only'], crust: false, total: 100, manual: true }
    ]
  };
})(typeof window !== 'undefined' ? window : globalThis);
