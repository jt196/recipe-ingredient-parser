import {resultQuantityCaptured} from './quantity';
import {getUnitSystem} from './parser-helpers';
import {joinLeadingDescriptors} from './normalize';

// "or" alternatives are split off before the rest of the parse, so that each
// side is parsed on its own: the primary can no longer pick up the
// alternative's unit or quantity, and the alternative keeps its own amount
// so that it scales. English only: other languages keep the older handling.

const FRACTION_CHARS = '¼½¾⅐⅑⅒⅓⅔⅕⅖⅗⅘⅙⅚⅛⅜⅝⅞';
const WORD_NUMBERS =
  'one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|half';

/** Starts with an amount: "2 cups", "½ tsp", "two slices". */
const QTY_START = new RegExp(
  `^(?:\\d|[${FRACTION_CHARS}]|(?:${WORD_NUMBERS})\\b)`,
  'i',
);

/** A bare amount, with nothing after it: "1", "1/2", "two". */
const BARE_QTY = new RegExp(
  `^(?:\\d+(?:[.,/]\\d+)?|\\d*[${FRACTION_CHARS}]|${WORD_NUMBERS})$`,
  'i',
);

/** Phrases after "or" that are not another ingredient: "or to taste". */
const NOT_ALT_START =
  /^(?:to taste|more|less|as needed|as desired|as required|so|to serve|whatever|similar|the like|until|if|when|depending|omit|skip|leave)\b/i;

/** After ", or", these start a note, not an ingredient: ", or any other jelly". */
const NOTE_START = /^(?:any|other|a|an|the|your|some|whichever)\b/i;

/** "or sub(stitute)/use X" introduces X. */
const SUB_PREFIX = /^(?:sub(?:stitute)?|use|try)\s+/i;

/** Words in front of a head noun that only describe it: "coconut" oil. */
const SHARED_HEAD_MODIFIERS = new Set(
  [
    // colour, taste, texture, grade
    'white',
    'yellow',
    'red',
    'green',
    'black',
    'brown',
    'golden',
    'dark',
    'light',
    'sweet',
    'hot',
    'mild',
    'smoked',
    'sour',
    'heavy',
    'double',
    'single',
    'coarse',
    'fine',
    'kosher',
    'sea',
    'table',
    'pickling',
    'cooking',
    'whole',
    'low-fat',
    'lowfat',
    'full-fat',
    'nonfat',
    'skim',
    'plain',
    'natural',
    'regular',
    'organic',
    'free-range',
    'homemade',
    'store-bought',
    'stone-ground',
    'instant',
    'rapid-rise',
    'active',
    'creamy',
    'crunchy',
    'smooth',
    'semisweet',
    'semi-sweet',
    'bittersweet',
    'curly',
    'lacinato',
    'tuscan',
    'flat-leaf',
    'paste',
    // origin
    'italian',
    'mexican',
    'turkish',
    'hungarian',
    'spanish',
    'california',
    'japanese',
    'korean',
    'chinese',
    'thai',
    'vietnamese',
    'indian',
    'french',
    'greek',
    'english',
    // kind of pepper, bean, tomato, potato
    'serrano',
    'jalapeño',
    'jalapeno',
    'plum',
    'cherry',
    'grape',
    'pinto',
    'navy',
    'kidney',
    'cannellini',
    'borlotti',
    'yukon',
    'gold',
    'russet',
    // what an oil, sugar, stock, butter or seed is made from
    'coconut',
    'olive',
    'sunflower',
    'vegetable',
    'canola',
    'peanut',
    'avocado',
    'sesame',
    'rapeseed',
    'grapeseed',
    'corn',
    'palm',
    'cane',
    'demerara',
    'chicken',
    'beef',
    'turkey',
    'duck',
    'fish',
    'shea',
    'mango',
    'pumpkin',
    'squash',
    'orange',
    'lemon',
    'lime',
    'grilling',
    'goose',
  ].map(word => word.toLowerCase()),
);

/** Two-word heads to keep whole: "red or green bell pepper". */
const COMPOUND_HEADS = new Set([
  'bell pepper',
  'bell peppers',
  'bay leaf',
  'bay leaves',
  'soy sauce',
  'fish sauce',
  'peanut butter',
  'cream cheese',
  'seasoning mix',
  'chocolate chips',
  'chocolate chunks',
  'chili powder',
  'chilli powder',
  'sesame paste',
  'curry paste',
  'tomato paste',
  'miso paste',
  'rice vinegar',
  'wine vinegar',
  'cider vinegar',
  'coconut milk',
  'soy sauce',
]);

/** Size words that are not an ingredient: "1 large or 2 small onions". */
/** Size words that name no ingredient: "1 large or 2 small onions". */
const SIZE_WORDS = new Set([
  'small',
  'medium',
  'large',
  'big',
  'smaller',
  'larger',
  'extra-large',
  'jumbo',
  'one',
  'ones',
  'two',
  'three',
  'four',
]);

const escapeRegex = text => text.replace(/[-/\\^$*+?.()|[\]{}]/g, '\\$&');
const wordsOf = text => (text || '').trim().split(/\s+/).filter(Boolean);
const lower = text => (text || '').toLowerCase();

/**
 * Returns the paren depth before each character of the text.
 *
 * @param {string} text
 * @returns {number[]}
 */
function depthMap(text) {
  const depths = [];
  let depth = 0;
  for (const ch of text) {
    depths.push(depth);
    if (ch === '(' || ch === '[') depth += 1;
    if ((ch === ')' || ch === ']') && depth > 0) depth -= 1;
  }
  return depths;
}

/**
 * Splits text on its commas outside parentheses.
 *
 * @param {string} text
 * @returns {string[]}
 */
function splitTopLevelCommas(text) {
  const depths = depthMap(text);
  const parts = [];
  let from = 0;
  for (let i = 0; i < text.length; i += 1) {
    if (text[i] === ',' && depths[i] === 0) {
      parts.push(text.slice(from, i));
      from = i + 1;
    }
  }
  parts.push(text.slice(from));
  return parts.map(part => part.trim());
}

const cleanSegment = text =>
  text
    .replace(/^[\s,;:–—-]+/, '')
    .replace(/[\s,;:–—*-]+$/, '')
    .trim();

/**
 * Whether a word only describes how an ingredient is prepared or its size.
 *
 * @param {string} word
 * @param {Set<string>} instructionSet
 * @returns {boolean}
 */
const isPrepWord = (word, instructionSet) => {
  const w = lower(word).replace(/[.,;:]+$/, '');
  return (
    instructionSet.has(w) ||
    SIZE_WORDS.has(w) ||
    /^(?:finely|roughly|coarsely|thinly|freshly|very|lightly|cut|tear|either)$/.test(
      w,
    )
  );
};

/**
 * Whether the items of a comma list name ingredients ("duck fat, goose fat
 * or butter") rather than describe one ("chicken, skinless, boneless").
 *
 * @param {string[]} items - The items after the first
 * @param {Set<string>} instructionSet
 * @param {boolean} strict - Also refuse items that start like a description
 * @returns {boolean}
 */
function isIngredientList(items, instructionSet, strict) {
  return items.every(item => {
    const words = wordsOf(item);
    if (!words.length || words.length > 3) return false;
    if (/[\d()]/.test(item)) return false;
    if (NOT_ALT_START.test(item) || NOTE_START.test(item)) return false;
    if (
      /^(?:such|like|e\.g|i\.e|plus|preferably|about|either|i|we|you|it|they)\b/i.test(
        item,
      )
    ) {
      return false;
    }
    if (
      words.every(
        word => isPrepWord(word, instructionSet) || /^(?:and|or)$/i.test(word),
      )
    ) {
      return false;
    }
    if (strict) {
      const first = lower(words[0]);
      if (isPrepWord(first, instructionSet) || /(?:ed|less|ly)$/.test(first)) {
        return false;
      }
    }
    return true;
  });
}

/**
 * Splits an English ingredient line on its top-level "or" alternatives.
 *
 * "1 jalapeño or 2 serrano chiles, chopped" gives core "1 jalapeño",
 * alternatives ["2 serrano chiles"] and tail "chopped": a note after the last
 * option applies to every option. "or" inside parentheses, or inside a comma
 * note ("garlic, grated or pounded"), is left alone; "or to taste" becomes a
 * note; "1 or 2 eggs" is a range, not an alternative.
 *
 * @param {string} line - The ingredient line, list markers removed
 * @param {string[]} [instructionWords] - The language's preparation words
 * @returns {null|{range: string}|{core: string, tail: string, alternatives: string[]}}
 *   null when the line has no "or" to handle
 */
export function splitOrAlternatives(rawLine, instructionWords = []) {
  if (typeof rawLine !== 'string' || !/\bor\b/i.test(rawLine)) return null;
  // Mojibake for ½ that some exports carry
  const line = joinLeadingDescriptors(rawLine.replace(/¬Ω/g, '½'));
  const instructionSet = new Set(instructionWords.map(lower));

  const depths = depthMap(line);
  const sepRegex =
    /(\s*,)?(?:\s*\s[-–—]+\s*|\s+\*?)(?:and\/)?or(?:\s*[-–—]+)?(?=\s|$)/gi;
  const cuts = [];
  let noteFrom = -1;
  let segmentStart = 0;
  let match;
  while ((match = sepRegex.exec(line)) !== null) {
    const orIndex = match.index + match[0].search(/(?:and\/)?or/i);
    if (depths[orIndex] !== 0) continue;
    const directComma = Boolean(match[1]);
    const before = line.slice(segmentStart, match.index);
    const nextText = line.slice(match.index + match[0].length).trim();

    // A dangling "OR" at the end of the line, or "or (8 oz.)"
    if (!nextText || /^[([]/.test(nextText)) {
      if (!nextText) noteFrom = match.index;
      break;
    }
    if (NOT_ALT_START.test(nextText)) {
      // "or more as needed": a note, unless a comma already made it one
      if (!directComma) noteFrom = match.index;
      break;
    }
    if (directComma && !QTY_START.test(nextText) && NOTE_START.test(nextText)) {
      break;
    }
    const beforeItems = splitTopLevelCommas(before);
    if (
      !directComma &&
      beforeItems.length > 1 &&
      !/^(?:\d|[¼½¾⅐⅑⅒⅓⅔⅕⅖⅗⅘⅙⅚⅛⅜⅝⅞])/.test(nextText) &&
      !isIngredientList(
        [
          ...beforeItems.slice(1),
          splitTopLevelCommas(nextText)[0].split(/\s[-–—]+\s/)[0],
        ],
        instructionSet,
        true,
      )
    ) {
      // "tomatoes, fresh or canned": the "or" is inside a comma note
      break;
    }
    cuts.push({start: match.index, end: match.index + match[0].length});
    segmentStart = match.index + match[0].length;
  }

  const end = noteFrom === -1 ? line.length : noteFrom;
  const note =
    noteFrom === -1
      ? ''
      : cleanSegment(line.slice(noteFrom).replace(/^\s*[-–—]+\s*/, ''))
          .replace(/^or$/i, '')
          .trim();
  if (!cuts.length) {
    if (noteFrom === -1) return null;
    return {
      core: cleanSegment(line.slice(0, end)),
      tail: note,
      alternatives: [],
    };
  }

  const segments = [];
  let from = 0;
  cuts.forEach(cut => {
    segments.push(line.slice(from, cut.start));
    from = cut.end;
  });
  segments.push(line.slice(from, end));

  // Comma lists inside the options: "duck fat, goose fat or butter"
  const options = [];
  segments.forEach((segment, index) => {
    const isLast = index === segments.length - 1;
    const items = splitTopLevelCommas(segment);
    if (
      !isLast &&
      items.length > 1 &&
      isIngredientList(items.slice(1), instructionSet, false)
    ) {
      options.push(...items);
    } else {
      options.push(segment);
    }
  });

  const core = cleanSegment(options.shift());
  let alternatives = options.map(option =>
    cleanSegment(option).replace(SUB_PREFIX, '').trim(),
  );

  // A note after the last option belongs to all of them
  const tailParts = [];
  const last = alternatives[alternatives.length - 1] || '';
  const lastItems = splitTopLevelCommas(last);
  let lastCore = lastItems.shift();
  if (lastItems.length) tailParts.push(lastItems.join(', '));
  if (!QTY_START.test(lastCore)) {
    const trailingParen = lastCore.match(/\s*(\([^()]*\))\s*$/);
    if (trailingParen) {
      tailParts.unshift(trailingParen[1]);
      lastCore = lastCore.slice(0, trailingParen.index);
    }
  }
  if (alternatives.length) {
    alternatives[alternatives.length - 1] = cleanSegment(lastCore);
  }
  if (note) tailParts.push(note);
  alternatives = alternatives.filter(Boolean);
  const tail = tailParts.filter(Boolean).join(', ');
  if (!core) return null;

  // "1 or 2 eggs" is a range
  if (
    alternatives.length === 1 &&
    BARE_QTY.test(core) &&
    QTY_START.test(alternatives[0])
  ) {
    const range = `${core}-${alternatives[0]}`;
    return {range: tail ? `${range}, ${tail}` : range};
  }

  return {core, tail, alternatives};
}

/**
 * The noun an ingredient name ends in, without its describing words:
 * "olive oil" → "oil", "green bell pepper" → "bell pepper".
 *
 * @param {string} ingredient
 * @returns {string}
 */
function headOf(ingredient) {
  const words = wordsOf(ingredient);
  if (words.length >= 2) {
    const lastTwo = words.slice(-2).join(' ');
    if (COMPOUND_HEADS.has(lower(lastTwo))) return lastTwo;
  }
  return words.length ? words[words.length - 1] : '';
}

/**
 * Builds an alternatives entry from a parsed alternative.
 *
 * @param {Object} alt - Result of parsing the alternative on its own
 * @param {string} text - The alternative's text
 * @param {boolean} hasQty - Whether the text starts with an amount
 * @param {string} language
 * @param {boolean} includeUnitSystems
 * @returns {Object}
 */
function toAltEntry(alt, text, hasQty, language, includeUnitSystems) {
  const withQty =
    hasQty && resultQuantityCaptured(alt.quantity) && alt.quantity !== 0;
  const entry = {
    quantity: withQty ? alt.quantity : null,
    unit: withQty ? alt.unit : null,
    unitPlural: withQty ? alt.unitPlural : null,
    symbol: withQty ? alt.symbol : null,
    ingredient: alt.ingredient ? alt.ingredient.trim() || null : null,
    additional: alt.additional || null,
    minQty: withQty ? alt.minQty : null,
    maxQty: withQty ? alt.maxQty : null,
    originalString: text,
  };
  if (alt.instructions && alt.instructions.length) {
    entry.instructions = alt.instructions;
  }
  if (includeUnitSystems) {
    entry.unitSystem = withQty ? getUnitSystem(entry.unit, language) : null;
  }
  return entry;
}

/**
 * Parses a line that splitOrAlternatives split, and joins the parts into
 * one result: the primary's fields, with the other options as alternatives.
 *
 * @param {{range?: string, core?: string, tail?: string, alternatives?: string[]}} split
 * @param {string} originalString - The whole line, as given
 * @param {string} language
 * @param {Object} options - The parse options
 * @param {Function} parseFn - parse
 * @param {string[]} [instructionWords] - The language's preparation words
 * @returns {Object} The parse result
 */
export function parseSplitAlternatives(
  split,
  originalString,
  language,
  options,
  parseFn,
  instructionWords = [],
) {
  const includeUnitSystems = options.includeUnitSystems || false;
  const instructionSet = new Set(instructionWords.map(lower));
  const parseInner = text =>
    parseFn(text, language, {...options, skipOrSplit: true});

  if (split.range) {
    const ranged = parseInner(split.range);
    ranged.originalString = originalString;
    return ranged;
  }

  const alts = split.alternatives.map(text => {
    // "or ~2g": an amount, roughly
    const hasQty = QTY_START.test(text.replace(APPROX_PREFIX, ''));
    // "a mixture of…" is not an amount of one
    const toParse = hasQty ? text : text.replace(/^(?:a|an)\s+/i, '');
    return {
      text,
      hasQty,
      parsed: parseFn(toParse, language, {
        includeUnitSystems,
        includeAlternatives: false,
      }),
    };
  });

  // Decide whether the primary borrows words from an alternative
  const coreParsed = parseInner(split.core);
  const coreWords = wordsOf(
    (coreParsed.ingredient || '').replace(/\([^)]*\)/g, ' '),
  ).filter(word => /\p{L}/u.test(word));
  const unitNames = [coreParsed.unit, coreParsed.unitPlural, coreParsed.symbol]
    .filter(Boolean)
    .map(lower);
  const namesNothing = words =>
    words.every(
      word =>
        isPrepWord(word, instructionSet) ||
        unitNames.includes(lower(word).replace(/[.,;:]+$/, '')),
    );
  const onlyDescribes = words =>
    words.length > 0 &&
    words.every(
      word =>
        SHARED_HEAD_MODIFIERS.has(lower(word)) ||
        isPrepWord(word, instructionSet),
    );

  // The noun shared by "coconut or olive oil", "peanut, olive or vegetable
  // oil": that of the first option without an amount that has a describing
  // word in front of its noun
  const lastNamed = alts.find(
    ({parsed, hasQty}) =>
      !hasQty &&
      wordsOf(parsed.ingredient.replace(/\s+for\s+.*$/i, '')).length >= 2,
  );
  // "canola oil for cooking": the noun comes before a "for…" purpose
  const sharedHead = lastNamed
    ? headOf(lastNamed.parsed.ingredient.replace(/\s+for\s+.*$/i, ''))
    : '';
  const hasWord = (words, phrase) =>
    wordsOf(phrase).every(part => words.map(lower).includes(lower(part)));

  let addition = '';
  const donor = alts.find(
    ({parsed}) =>
      parsed.ingredient &&
      !namesNothing(
        wordsOf(parsed.ingredient).filter(word => /\p{L}/u.test(word)),
      ),
  );
  const first = alts[0];
  if (namesNothing(coreWords)) {
    // "1 large or 2 small onions", "1 stick - or - 8 tbsp butter",
    // "fresh or frozen peas"
    // without the donor's own size: "2 smaller parsnips" → "parsnips"
    if (donor) {
      const donorWords = wordsOf(donor.parsed.ingredient);
      while (donorWords.length > 1 && SIZE_WORDS.has(lower(donorWords[0]))) {
        donorWords.shift();
      }
      addition = donorWords.join(' ');
    }
  } else if (
    sharedHead &&
    onlyDescribes(coreWords) &&
    !hasWord(coreWords, sharedHead)
  ) {
    // "coconut or olive oil" → "coconut oil"
    addition = sharedHead;
  } else if (
    coreWords.length === 1 &&
    // A place word: "Turkish", "Japanese", "Italian"
    /^\p{Lu}\p{Ll}+(?:ish|ese|ian)$/u.test(coreWords[0]) &&
    first &&
    first.hasQty &&
    wordsOf(first.parsed.ingredient || '').length >= 2 &&
    !hasWord(coreWords, headOf(first.parsed.ingredient))
  ) {
    // "1 Turkish or 1/2 California bay leaf" → "Turkish bay leaf"
    addition = headOf(first.parsed.ingredient);
  } else if (
    first &&
    !first.hasQty &&
    first.parsed.unit &&
    (!coreParsed.unit || coreParsed.unit === 'inch') &&
    new RegExp(`\\b${escapeRegex(lower(first.parsed.unit))}s?$`).test(
      lower(first.text),
    )
  ) {
    // "3-inch cinnamon or cassia stick": the unit word is shared
    addition = wordsOf(first.text).slice(-1)[0];
  }
  // "…, you can use both" is a note to keep as it is, not to parse
  const tailParts = splitTopLevelCommas(split.tail || '');
  const isAside = part => /^(?:you|i|we|it|they|this|these)\b/i.test(part);
  const tail = tailParts.filter(part => part && !isAside(part)).join(', ');
  const asides = tailParts.filter(isAside);
  const joinTail = text =>
    !tail ? text : /^\(/.test(tail) ? `${text} ${tail}` : `${text}, ${tail}`;
  const result =
    addition || tail
      ? parseInner(
          joinTail(addition ? `${split.core} ${addition}` : split.core),
        )
      : coreParsed;

  if (asides.length) {
    result.additional = [result.additional, ...asides]
      .filter(Boolean)
      .join(', ');
  }
  const mainIngredient = lower(result.ingredient);
  const mainInstructions = (result.instructions || []).map(lower);
  const keptAlts = [];
  const headIndex = lastNamed ? alts.indexOf(lastNamed) : -1;
  alts.forEach(({text, hasQty, parsed}, index) => {
    const entry = toAltEntry(
      parsed,
      text,
      hasQty,
      language,
      includeUnitSystems,
    );
    const altWords = wordsOf(entry.ingredient);
    if (
      !altWords.length ||
      altWords.every(word => SIZE_WORDS.has(lower(word)))
    ) {
      // "or 3 small ones": the same ingredient
      entry.ingredient = entry.quantity !== null ? result.ingredient : null;
    } else if (altWords.every(word => isPrepWord(word, instructionSet))) {
      // "or ½ teaspoon dried" thyme
      entry.ingredient = `${entry.ingredient} ${result.ingredient}`.trim();
    } else if (
      sharedHead &&
      index < headIndex &&
      entry.quantity === null &&
      onlyDescribes(altWords) &&
      !hasWord(altWords, sharedHead)
    ) {
      // "peanut, olive or vegetable oil": "olive" → "olive oil"
      entry.ingredient = `${entry.ingredient} ${sharedHead}`;
    } else if (lower(entry.ingredient) === mainIngredient) {
      // "fresh or frozen udon noodles": keep what sets it apart
      const distinct = (entry.instructions || []).filter(
        word =>
          !mainInstructions.includes(lower(word)) &&
          !SIZE_WORDS.has(lower(word)),
      );
      if (distinct.length) {
        entry.ingredient = `${distinct.join(' ')} ${entry.ingredient}`;
      } else if (entry.quantity === null) {
        entry.ingredient = null;
      }
    }
    const altUnitNames = [entry.unit, entry.unitPlural, entry.symbol]
      .filter(Boolean)
      .map(lower);
    if (entry.ingredient && altUnitNames.includes(lower(entry.ingredient))) {
      entry.ingredient = null;
    }
    // A flag on any option ("… (optional)" at the end) is the line's
    ['optional', 'toServe', 'toTaste'].forEach(flag => {
      if (parsed[flag]) result[flag] = true;
    });
    if (entry.ingredient || entry.quantity !== null) keptAlts.push(entry);
  });

  if (keptAlts.length) {
    result.alternatives = [...(result.alternatives || []), ...keptAlts];
  }
  result.originalString = originalString;
  return result;
}

const APPROX_PREFIX =
  /^(?:(?:about|around|approx\.?|approximately|roughly|scant|heaping|~)\s*)+/i;

/**
 * Splits a note in parentheses or after a comma on its "or": "(or 1 lb)",
 * "(large green onion - or 2 green onions)", "(or spinach)".
 *
 * An option that starts with an amount is an alternative. An option without
 * one is an alternative only when the note starts with "or" and the option
 * is a short name ("or spinach"); everything else stays in the note.
 *
 * @param {string} part - The note, without its parentheses
 * @returns {null|{alternatives: Array<{text: string, hasQty: boolean}>, note: string}}
 *   null when the note has no "or" to split
 */
export function splitNoteAlternatives(part) {
  if (typeof part !== 'string' || !/\bor\b/i.test(part)) return null;
  const startsWithOr = /^\s*or\b/i.test(part);
  const pieces = part
    .split(/\s*,?\s*(?:[-–—]+\s*)?\bor\b\s*/i)
    .map(piece => cleanSegment(piece.replace(/^[\s(]+|[\s)]+$/g, '')));
  const alternatives = [];
  const kept = [];
  const extras = [];
  pieces.forEach((piece, index) => {
    if (!piece) return;
    const text = piece.replace(APPROX_PREFIX, '').replace(SUB_PREFIX, '');
    const words = wordsOf(text);
    const isNamedSwap =
      startsWithOr &&
      index === 1 &&
      pieces.length === 2 &&
      words.length > 0 &&
      words.length <= 4 &&
      !/[\d,;:!?]/.test(text) &&
      !NOT_ALT_START.test(text) &&
      !NOTE_START.test(text) &&
      !QTY_START.test(text) &&
      !/^(?:just|even|so|also|with|without|i|you|we|it|they)\b/i.test(text);
    const isAmountOption =
      /^(?:\d|[¼½¾⅐⅑⅒⅓⅔⅕⅖⅗⅘⅙⅚⅛⅜⅝⅞])/.test(text) &&
      !/[;:%]/.test(text) &&
      !/\b(?:if|when|note|page|see)\b/i.test(text) &&
      wordsOf(splitTopLevelCommas(text)[0]).length <= 10;
    if (isAmountOption) {
      // "2 cups canned tomatoes, cut up": the amount and name, not the note
      const [name, ...rest] = splitTopLevelCommas(text);
      alternatives.push({text: name, hasQty: true});
      if (rest.length) extras.push(rest.join(', '));
    } else if (isNamedSwap) {
      alternatives.push({text, hasQty: false});
    } else {
      kept.push(piece);
    }
  });
  if (!alternatives.length) return null;
  const note = [kept.join(' or '), ...extras].filter(Boolean).join(', ');
  return {alternatives, note};
}
