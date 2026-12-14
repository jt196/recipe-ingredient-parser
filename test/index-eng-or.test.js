import {expect} from 'chai';
import {parse} from '../src/index';

/* global it, describe */

// Real ingredient lines with "or" in them, taken from a recipe collection of
// about 1,000 recipes, and the shape each should parse to. The first option
// is the ingredient; the others are alternatives. An alternative with its own
// amount keeps it, so that it scales; one without an amount shares the
// primary's ("1 tbsp coconut or olive oil": 1 tbsp of either).
const CASES = [
  [
    '1 1/2 lbs boneless, skinless chicken thighs or chicken breasts',
    {
      quantity: 1.5,
      unit: 'pound',
      ingredient: 'boneless skinless chicken thighs',
      alternatives: [
        {quantity: null, unit: null, ingredient: 'chicken breasts'},
      ],
    },
  ],
  [
    '1 Turkish or 1/2 California bay leaf',
    {
      quantity: 1,
      unit: null,
      ingredient: 'Turkish bay leaf',
      alternatives: [
        {quantity: 0.5, unit: null, ingredient: 'California bay leaf'},
      ],
    },
  ],
  [
    '1 kg sugar or 1.2kg honey',
    {
      quantity: 1,
      unit: 'kilogram',
      ingredient: 'sugar',
      alternatives: [{quantity: 1.2, unit: 'kilogram', ingredient: 'honey'}],
    },
  ],
  [
    '1 Tbsp coconut or olive oil',
    {
      quantity: 1,
      unit: 'tablespoon',
      ingredient: 'coconut oil',
      alternatives: [{quantity: null, unit: null, ingredient: 'olive oil'}],
    },
  ],
  [
    '1/2 teaspoon black or white pepper',
    {
      quantity: 0.5,
      unit: 'teaspoon',
      ingredient: 'black pepper',
      alternatives: [{quantity: null, unit: null, ingredient: 'white pepper'}],
    },
  ],
  [
    '1 cup Kosher or pickling salt',
    {
      quantity: 1,
      unit: 'cup',
      ingredient: 'Kosher salt',
      alternatives: [{quantity: null, unit: null, ingredient: 'pickling salt'}],
    },
  ],
  [
    '1/2 red or green bell pepper , cored, seeded, and finely chopped',
    {
      quantity: 0.5,
      unit: null,
      ingredient: 'red bell pepper',
      alternatives: [
        {quantity: null, unit: null, ingredient: 'green bell pepper'},
      ],
    },
  ],
  [
    '3 tablespoons peanut, olive or vegetable oil',
    {
      quantity: 3,
      unit: 'tablespoon',
      ingredient: 'peanut oil',
      alternatives: [
        {quantity: null, unit: null, ingredient: 'olive oil'},
        {quantity: null, unit: null, ingredient: 'vegetable oil'},
      ],
    },
  ],
  [
    '1 cup avocado, vegetable, canola or peanut oil – divided',
    {
      quantity: 1,
      unit: 'cup',
      ingredient: 'avocado oil',
      alternatives: [
        {quantity: null, unit: null, ingredient: 'vegetable oil'},
        {quantity: null, unit: null, ingredient: 'canola oil'},
        {quantity: null, unit: null, ingredient: 'peanut oil'},
      ],
    },
  ],
  [
    '1 quart chicken or turkey broth',
    {
      quantity: 1,
      unit: 'quart',
      ingredient: 'chicken broth',
      alternatives: [{quantity: null, unit: null, ingredient: 'turkey broth'}],
    },
  ],
  [
    '1/2 pound dried pinto or black beans',
    {
      quantity: 0.5,
      unit: 'pound',
      ingredient: 'pinto beans',
      alternatives: [{quantity: null, unit: null, ingredient: 'black beans'}],
    },
  ],
  [
    '1 small white or yellow onion, thinly sliced',
    {
      quantity: 1,
      unit: null,
      ingredient: 'white onion',
      alternatives: [{quantity: null, unit: null, ingredient: 'yellow onion'}],
    },
  ],
  [
    '1 tablespoon ghee or oil or butter',
    {
      quantity: 1,
      unit: 'tablespoon',
      ingredient: 'ghee',
      alternatives: [
        {quantity: null, unit: null, ingredient: 'oil'},
        {quantity: null, unit: null, ingredient: 'butter'},
      ],
    },
  ],
  [
    '1 tbsp duck fat, goose fat or butter',
    {
      quantity: 1,
      unit: 'tablespoon',
      ingredient: 'duck fat',
      alternatives: [
        {quantity: null, unit: null, ingredient: 'goose fat'},
        {quantity: null, unit: null, ingredient: 'butter'},
      ],
    },
  ],
  [
    '1.5 lb chicken backs, bones, thighs, or wings',
    {
      quantity: 1.5,
      unit: 'pound',
      ingredient: 'chicken backs',
      alternatives: [
        {quantity: null, unit: null, ingredient: 'bones'},
        {quantity: null, unit: null, ingredient: 'thighs'},
        {quantity: null, unit: null, ingredient: 'wings'},
      ],
    },
  ],
  [
    '150 ml yoghurt, crème fraîche, or sour cream',
    {
      quantity: 150,
      unit: 'milliliter',
      ingredient: 'yoghurt',
      alternatives: [
        {quantity: null, unit: null, ingredient: 'crème fraîche'},
        {quantity: null, unit: null, ingredient: 'sour cream'},
      ],
    },
  ],
  [
    '1 tablespoon ghee or coconut oil',
    {
      quantity: 1,
      unit: 'tablespoon',
      ingredient: 'ghee',
      alternatives: [{quantity: null, unit: null, ingredient: 'coconut oil'}],
    },
  ],
  [
    '2 cups water or chicken broth',
    {
      quantity: 2,
      unit: 'cup',
      ingredient: 'water',
      alternatives: [{quantity: null, unit: null, ingredient: 'chicken broth'}],
    },
  ],
  [
    '1/2 cup cashews or other nuts',
    {
      quantity: 0.5,
      unit: 'cup',
      ingredient: 'cashews',
      alternatives: [{quantity: null, unit: null, ingredient: 'other nuts'}],
    },
  ],
  [
    '1 dried chilli, or 1/2 tsp chilli flakes',
    {
      quantity: 1,
      unit: null,
      ingredient: 'chilli',
      alternatives: [
        {quantity: 0.5, unit: 'teaspoon', ingredient: 'chilli flakes'},
      ],
    },
  ],
  [
    '1 whole stewing chicken or 3 lbs chicken bones',
    {
      quantity: 1,
      unit: null,
      ingredient: 'stewing chicken',
      alternatives: [{quantity: 3, unit: 'pound', ingredient: 'chicken bones'}],
    },
  ],
  [
    '5 fresh cherries, pitted, or 2 tablespoons cherry juice',
    {
      quantity: 5,
      unit: null,
      ingredient: 'cherries',
      alternatives: [
        {quantity: 2, unit: 'tablespoon', ingredient: 'cherry juice'},
      ],
    },
  ],
  [
    '1 chili negro or ancho chili, or 2-3 Tbs. chili powder',
    {
      quantity: 1,
      unit: null,
      ingredient: 'chili negro',
      alternatives: [
        {quantity: null, unit: null, ingredient: 'ancho chili'},
        {quantity: 2, unit: 'tablespoon', ingredient: 'chili powder'},
      ],
    },
  ],
  [
    '1 jalapeño or 2 serrano chiles, stemmed and roughly chopped',
    {
      quantity: 1,
      unit: null,
      ingredient: 'jalapeño',
      alternatives: [{quantity: 2, unit: null, ingredient: 'serrano chiles'}],
    },
  ],
  [
    '1 large or 2 smaller parsnips, diced',
    {
      quantity: 1,
      unit: null,
      ingredient: 'parsnips',
      alternatives: [{quantity: 2, unit: null, ingredient: 'smaller parsnips'}],
    },
  ],
  [
    '2 small or 1 large cucumber, peeled unless garden fresh, seeded, and diced',
    {
      quantity: 2,
      unit: null,
      ingredient: 'cucumber',
      alternatives: [{quantity: 1, unit: null, ingredient: 'cucumber'}],
    },
  ],
  [
    '1 stick - or - 8 Tablespoons - unsalted butter softened',
    {
      quantity: 1,
      unit: 'stick',
      ingredient: 'butter',
      alternatives: [
        {
          quantity: 8,
          unit: 'tablespoon',
          ingredient: 'unsalted softened butter',
        },
      ],
    },
  ],
  [
    '3 ounces or ½ cup sugar (100 grams)',
    {
      quantity: 3,
      unit: 'ounce',
      ingredient: 'sugar',
      alternatives: [{quantity: 0.5, unit: 'cup', ingredient: 'sugar'}],
    },
  ],
  [
    '1 English muffin or two slices bread of your choice',
    {
      quantity: 1,
      unit: null,
      ingredient: 'English muffin',
      alternatives: [
        {quantity: 2, unit: 'slice', ingredient: 'bread of your choice'},
      ],
    },
  ],
  [
    '1 tablespoon fresh thyme or 1 teaspoon dried thyme, chopped',
    {
      quantity: 1,
      unit: 'tablespoon',
      ingredient: 'thyme',
      alternatives: [
        {quantity: 1, unit: 'teaspoon', ingredient: 'dried thyme'},
      ],
    },
  ],
  [
    '1 teaspoon minced fresh thyme or ½ teaspoon dried',
    {
      quantity: 1,
      unit: 'teaspoon',
      ingredient: 'thyme',
      alternatives: [
        {quantity: 0.5, unit: 'teaspoon', ingredient: 'dried thyme'},
      ],
    },
  ],
  [
    '1 pound fresh or frozen udon noodles',
    {
      quantity: 1,
      unit: 'pound',
      ingredient: 'udon noodles',
      alternatives: [
        {quantity: null, unit: null, ingredient: 'frozen udon noodles'},
      ],
    },
  ],
  [
    '2 tsp freshly ground or whole black peppercorns',
    {
      quantity: 2,
      unit: 'teaspoon',
      ingredient: 'black peppercorns',
      alternatives: [
        {quantity: null, unit: null, ingredient: 'whole black peppercorns'},
      ],
    },
  ],
  [
    '1 or 2 whole pheasants, skin-on or skinless',
    {
      quantity: 1,
      unit: null,
      ingredient: 'pheasants',
      maxQty: 2,
      alternatives: [],
    },
  ],
  [
    '3 or 4 garlic cloves, unpeeled',
    {
      quantity: 3,
      unit: 'clove',
      ingredient: 'garlic',
      maxQty: 4,
      alternatives: [],
    },
  ],
  [
    '1 3-inch cinnamon or cassia stick',
    {
      quantity: 1,
      unit: 'stick',
      ingredient: 'cinnamon',
      alternatives: [{quantity: null, unit: null, ingredient: 'cassia'}],
    },
  ],
  [
    '1 cassia bark stick or cinnamon stick',
    {
      quantity: 1,
      unit: 'stick',
      ingredient: 'cassia bark',
      alternatives: [{quantity: null, unit: null, ingredient: 'cinnamon'}],
    },
  ],
  [
    '1 teaspoon coconut sugar or brown sugar, to taste',
    {
      quantity: 1,
      unit: 'teaspoon',
      ingredient: 'coconut sugar',
      alternatives: [{quantity: null, unit: null, ingredient: 'brown sugar'}],
    },
  ],
  [
    '1 clove minced garlic or roasted garlic cloves to taste',
    {
      quantity: 1,
      unit: 'clove',
      ingredient: 'garlic',
      alternatives: [
        {quantity: null, unit: null, ingredient: 'roasted garlic'},
      ],
    },
  ],
  [
    '1 tablespoon sugar, or more to taste',
    {quantity: 1, unit: 'tablespoon', ingredient: 'sugar', alternatives: []},
  ],
  [
    '2 1/4 cups ice-cold water -- or more as needed',
    {quantity: 2.25, unit: 'cup', ingredient: 'water', alternatives: []},
  ],
  [
    '2 tbs sugar or as required',
    {quantity: 2, unit: 'tablespoon', ingredient: 'sugar', alternatives: []},
  ],
  [
    '1 tablespoon bourbon OR',
    {quantity: 1, unit: 'tablespoon', ingredient: 'bourbon', alternatives: []},
  ],
  [
    '1.5 cup raw nuts and/or seeds',
    {
      quantity: 1.5,
      unit: 'cup',
      ingredient: 'nuts',
      alternatives: [{quantity: null, unit: null, ingredient: 'seeds'}],
    },
  ],
  [
    '1 tablespoon Rice Vinegar *OR Vinegar of your choice',
    {
      quantity: 1,
      unit: 'tablespoon',
      ingredient: 'Rice Vinegar',
      alternatives: [
        {quantity: null, unit: null, ingredient: 'Vinegar of your choice'},
      ],
    },
  ],
  [
    '1 ½ tsp Golden Mountain sauce, or sub Maggi Seasoning',
    {
      quantity: 1.5,
      unit: 'teaspoon',
      ingredient: 'Golden Mountain sauce',
      alternatives: [
        {quantity: null, unit: null, ingredient: 'Maggi Seasoning'},
      ],
    },
  ],
  [
    '1 teaspoon red currant jelly, or any other jelly of your choice',
    {
      quantity: 1,
      unit: 'teaspoon',
      ingredient: 'red currant jelly',
      alternatives: [],
    },
  ],
  [
    '1 bunch komatsuna (or spinach)',
    {
      quantity: 1,
      unit: 'bunch',
      ingredient: 'komatsuna',
      alternatives: [{quantity: null, unit: null, ingredient: 'spinach'}],
    },
  ],
  [
    '0.5 kg ground pork (or around 1 lb)',
    {
      quantity: 0.5,
      unit: 'kilogram',
      ingredient: 'pork',
      alternatives: [{quantity: 1, unit: 'pound', ingredient: null}],
    },
  ],
  [
    '1 medium dae-pa (large green onion - or 2 green onions, chopped)',
    {
      quantity: 1,
      unit: null,
      ingredient: 'dae-pa',
      alternatives: [{quantity: 2, unit: null, ingredient: 'green onions'}],
    },
  ],
  [
    '4 cups (or 1L) of chicken or vegetable broth',
    {
      quantity: 4,
      unit: 'cup',
      ingredient: 'chicken broth',
      alternatives: [
        {quantity: 1, unit: 'liter', ingredient: null},
        {quantity: null, unit: null, ingredient: 'vegetable broth'},
      ],
    },
  ],
  [
    '¾ lb thinly sliced beef (chuck or rib eye) (12 oz or 340 g)',
    {
      quantity: 0.75,
      unit: 'pound',
      ingredient: 'beef',
      alternatives: [
        {quantity: 12, unit: 'ounce', ingredient: null},
        {quantity: 340, unit: 'gram', ingredient: null},
      ],
    },
  ],
  [
    '1 cup chopped peeled tomatoes, fresh or canned',
    {quantity: 1, unit: 'cup', ingredient: 'tomatoes', alternatives: []},
  ],
  [
    '1 garlic clove, finely grated or pounded with a pinch of salt',
    {quantity: 1, unit: 'clove', ingredient: 'garlic', alternatives: []},
  ],
  [
    '1 cinnamon stick, broken into three or four pieces',
    {quantity: 1, unit: 'stick', ingredient: 'cinnamon', alternatives: []},
  ],
  [
    '1 pound carrots (scrubbed or peeled // chopped // 1 pound yields ~4 cups)',
    {quantity: 1, unit: 'pound', ingredient: 'carrots', alternatives: []},
  ],
  [
    '1/3 cup milk (2% or whole milk)',
    {quantity: 0.333, unit: 'cup', ingredient: 'milk', alternatives: []},
  ],
  [
    '1 tbsp kosher or cooking salt (NOT table salt) (Note 2)',
    {
      quantity: 1,
      unit: 'tablespoon',
      ingredient: 'kosher salt',
      alternatives: [{quantity: null, unit: null, ingredient: 'cooking salt'}],
    },
  ],
  [
    '1 teaspoon kosher salt (such as Diamond Crystal) or 1/2 teaspoon coarse kosher salt (such as Morton’s)',
    {
      quantity: 1,
      unit: 'teaspoon',
      ingredient: 'kosher salt',
      alternatives: [
        {quantity: 0.5, unit: 'teaspoon', ingredient: 'coarse kosher salt'},
      ],
    },
  ],
  [
    '1 store-bought rotisserie chicken, meat pulled and shredded lightly OR 2 generous cups shredded chicken meat',
    {
      quantity: 1,
      unit: null,
      ingredient: 'rotisserie chicken',
      alternatives: [
        {quantity: 2, unit: 'cup', ingredient: 'generous chicken meat'},
      ],
    },
  ],
  [
    '3 slices or ~2g sand ginger (沙姜)',
    {
      quantity: 3,
      unit: 'slice',
      ingredient: 'sand ginger',
      alternatives: [{quantity: 2, unit: 'gram', ingredient: 'sand ginger'}],
    },
  ],
  [
    '170 grams semisweet or bittersweet chocolate chunks or chips',
    {
      quantity: 170,
      unit: 'gram',
      ingredient: 'semisweet chocolate chunks',
      alternatives: [
        {
          quantity: null,
          unit: null,
          ingredient: 'bittersweet chocolate chunks',
        },
        {quantity: null, unit: null, ingredient: 'chips'},
      ],
    },
  ],
  [
    '2 cups (475 ml) dry white or red wine',
    {
      quantity: 2,
      unit: 'cup',
      ingredient: 'white wine',
      alternatives: [
        {quantity: 475, unit: 'milliliter', ingredient: null},
        {quantity: null, unit: null, ingredient: 'red wine'},
      ],
    },
  ],
];

const shapeOf = entry => ({
  quantity: entry.quantity ?? null,
  unit: entry.unit ?? null,
  ingredient: entry.ingredient ?? null,
});

describe('recipe parser eng: "or" alternatives from real recipes', () => {
  CASES.forEach(([line, expected]) => {
    it(line, () => {
      const result = parse(line, 'eng', {
        includeUnitSystems: true,
        includeAlternatives: true,
      });
      const {alternatives, maxQty, ...main} = expected;
      expect(shapeOf(result)).to.deep.equal(main);
      if (maxQty !== undefined) expect(result.maxQty).to.equal(maxQty);
      expect((result.alternatives || []).map(shapeOf)).to.deep.equal(
        alternatives,
      );
      expect(result.originalString).to.equal(line.trim());
    });
  });

  it("keeps an alternative's own range", () => {
    const result = parse('1 dried chilli, or 2-3 tsp chilli flakes', 'eng', {
      includeAlternatives: true,
    });
    expect(result.alternatives[0].minQty).to.equal(2);
    expect(result.alternatives[0].maxQty).to.equal(3);
  });

  it("carries an option's flag to the line", () => {
    const result = parse(
      '1 piece hot dried chile or 1 teaspoon red pepper flakes (optional)',
      'eng',
      {includeAlternatives: true},
    );
    expect(result.optional).to.equal(true);
  });

  it('leaves "or" alone when alternatives are not asked for', () => {
    const result = parse('1 kg sugar or 1.2kg honey', 'eng');
    expect(result.alternatives).to.equal(undefined);
  });

  it('keeps describing words in front of the noun together', () => {
    const front = parse('2 boneless, skinless chicken breasts', 'eng');
    expect(front.ingredient).to.equal('boneless skinless chicken breasts');
    expect(front.additional).to.equal(null);
    const after = parse('4 chicken breasts, boneless, skinless', 'eng');
    expect(after.ingredient).to.equal('chicken breasts');
    expect(after.additional).to.equal('boneless, skinless');
  });
});
