/**
 * Finds places of residence and addresses in free-text notes (French, English, Spanish).
 * Notes often mention relatives and witnesses, so these are only suggestions for the user to confirm.
 */
export interface Suggestion {
  kind: 'residence' | 'birth';
  sentence: string;
  place?: string;
  address?: string;
  year?: number;
}

const LIVED = /domicili|demeur|habit|résid|vécu|install|maison|commerce|magasin|boutique|lived|living|resid|home|shop|viv[ií]|domiciliad|tienda|casa/i;
const BORN = /(^|\s)(née?s?|born|nacid[oa])(\s|,)/i;

const WORD = String.raw`\p{Lu}[\p{L}'’]*(?:-[\p{L}'’]+)*`;
const LINK = String.raw`(?:[ -](?:(?:de|des|du|la|le|les|aux|en|sur|sous|y)[ -]|(?:de |)l['’]|d['’])*${WORD})*`;
const STREET = String.raw`(?:[Rr]ue|[Aa]venue|[Bb]oulevard|[Pp]lace|[Ff]aubourg|[Ii]mpasse|[Cc]hemin|[Qq]uai|[Cc]ours|[Rr]oute|[Hh]ameau|[Cc]alle|[Pp]laza)`;
const ADDRESS = new RegExp(
  String.raw`(?:\d+(?: ?bis| ?ter)?,? )?(?<!\p{L})${STREET} (?:(?:de la |de |des |du )|(?:de |)l['’]|d['’])*${WORD}${LINK}(?:,? \d+(?: ?bis)?(?![\p{L}\d]))?`,
  'u');
const TOWN = new RegExp(String.raw`(?<!\p{L})(?:à|au|in|at|en) (${WORD}${LINK}(?: \d{1,2}(?:er|e)(?!\p{L}))?)`, 'gu');
/** "né à X le 1er juin 1900": says where someone was born, not where they lived. */
const BIRTH_PHRASE = new RegExp(
  String.raw`(?<!\p{L})(?:[Nn]ée?s?|[Bb]orn|[Nn]acid[oa])(?: (?:à|in|en) ${WORD}${LINK}(?: \d{1,2}(?:er|e)(?!\p{L}))?)?(?: (?:le|on|el) \d{1,2}(?:er)? \p{L}+(?: \d{4})?| (?:en|in) \d{4})?`,
  'gu');
/** How far from an address a town name may be and still belong to it. */
const NEAR = 25;
const NOT_TOWNS = /^(la |le |l['’])?(mairie|h[oô]pital|domicile|acte|mention)/i;

const plain = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

export const splitSentences = (text: string) =>
  text.split(/\n+|(?<=[.!?])\s+(?=[\p{Lu}«-])/u).map((s) => s.replace(/^[-•\s]+/, '').trim()).filter(Boolean);

/** `known` are the place names of the file, used to reuse their full spelling. */
export function suggestPlaces(text: string, known: Iterable<string>, year?: number): Suggestion[] {
  const towns = new Map<string, string>();
  for (const place of known) {
    const town = plain(place.split(',')[0].trim());
    if (!towns.has(town)) towns.set(town, place);
  }
  const out: Suggestion[] = [];
  for (const sentence of splitSentences(text)) {
    const lived = LIVED.test(sentence);
    const born = BORN.test(sentence);
    if (!lived && !born) continue;
    const address = ADDRESS.exec(sentence)?.[0];
    // A birth sentence without an address adds nothing to the birth record.
    if (!lived && !address) continue;
    // For a residence, leave out what the sentence says about a birth.
    const text = lived ? sentence.replace(BIRTH_PHRASE, ' · ') : sentence;
    const at = address ? text.indexOf(address) : -1;
    const rest = at < 0 ? text : text.slice(0, at) + ' · ' + text.slice(at + address!.length);
    const names = [...rest.matchAll(TOWN)]
      .filter((m) => at < 0 || (m.index >= at - NEAR - m[0].length && m.index <= at + NEAR))
      .map((m) => m[1])
      .filter((n) => !NOT_TOWNS.test(n));
    // "4 rue Neuve (Paris 15e)"
    const bracket = at < 0 ? undefined : /^ · ?\s*\(([^),;]+)/.exec(rest.slice(at))?.[1].trim();
    if (bracket && towns.has(plain(bracket))) names.unshift(bracket);
    const name = names.find((n) => towns.has(plain(n))) ?? names[0];
    const place = name ? towns.get(plain(name)) ?? name : undefined;
    if (!place && !address) continue;
    const dated = /(?<![\d°])(1[6-9]\d\d|20\d\d)(?!\d)/.exec(text)?.[1];
    out.push({
      kind: born && !lived ? 'birth' : 'residence',
      sentence, place, address,
      year: dated ? Number(dated) : year,
    });
  }
  return out;
}
