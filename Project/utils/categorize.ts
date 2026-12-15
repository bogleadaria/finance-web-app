import { matchCatalog, normalizeMerchant } from './merchantCatalog'

/** Keywords of Romanian and international merchants, by default category id. First match wins, so order matters. */
const RULES: { categoryId: string; keywords: string[] }[] = [
  { categoryId: 'food', keywords: ['PROFI', 'KAUFLAND', 'LIDL', 'CARREFOUR', 'MEGA IMAGE', 'PENNY', 'AUCHAN', 'SELGROS', 'CORA', 'METRO', 'NAPOCA', 'KFC', 'MCDONALD', 'BURGER KING', 'STARBUCKS', 'GLOVO', 'WOLT', 'TAZZ', 'BOLT FOOD', 'FOODPANDA', 'PIZZA', 'RESTAURANT', 'PIZZERIA', 'CAFE', 'CAFENEA', 'COFFEE', 'CAFFE', 'BRUTARIE', 'PANIFICATIE', 'COFETARIE', 'SUSHI', 'BURGER', 'KEBAB', 'SHAORMA', 'SUBWAY', 'TACO', 'BISTRO', 'PUB', 'BAR', 'CATERING', 'FRESH', 'MARKET', 'SUPERMARKET', 'ALIMENTARA', 'MINIMARKET', 'DELIVERY', 'MEGA'] },
  { categoryId: 'transport', keywords: ['BOLT', 'UBER', 'PETROM', 'OMV', 'MOL', 'ROMPETROL', 'LUKOIL', 'SOCAR', 'CFR', 'STB', 'METROREX', 'TARUS', 'FLIXBUS', 'BLABLACAR', 'PARKING', 'PARCARE', 'AUTOGARA', 'TAXI', 'WIZZ', 'RYANAIR', 'TAROM', 'BENZINARIE', 'CARBURANT', 'ROVINIETA', 'FREE NOW', 'LIME', 'TIER', 'RCA', 'ITP', 'ATU', 'AUTO'] },
  { categoryId: 'health', keywords: ['FARMACIA', 'FARMACIE', 'CATENA', 'HELP NET', 'SENSIBLU', 'DR MAX', 'DONA', 'CLINICA', 'MEDLIFE', 'REGINA MARIA', 'SANADOR', 'DENTIST', 'STOMATOLOG', 'SPITAL', 'ANALIZE', 'SYNEVO', 'MEDICAL', 'OPTICA', 'GYM', 'FITNESS'] },
  { categoryId: 'utilities', keywords: ['ENEL', 'EON', 'ENGIE', 'DIGI', 'ORANGE', 'VODAFONE', 'TELEKOM', 'APA NOVA', 'RETIM', 'GAZ', 'ELECTRICA', 'FACTURA', 'UPC', 'RCS', 'RDS', 'SALUBRIS', 'COMPANIA DE APA', 'COLTERM', 'TERMOFICARE', 'INTRETINERE', 'ASOCIATIA DE PROPRIETARI'] },
  { categoryId: 'housing', keywords: ['CHIRIE', 'IKEA', 'DEDEMAN', 'LEROY MERLIN', 'HORNBACH', 'MOBEXPERT', 'JYSK', 'ALTEX', 'FLANCO', 'BRICOSTORE', 'ARABESQUE', 'MATHAUS', 'PRAKTIKER', 'CAMIN', 'CAZARE', 'BOOKING', 'AIRBNB'] },
  { categoryId: 'education', keywords: ['UNIVERSITATE', 'UNIVERSITY', 'FACULTATEA', 'UBB', 'UPT', 'POLITEHNICA', 'CURS', 'CARTURESTI', 'LIBRARIE', 'UDEMY', 'COURSERA', 'TAXA', 'XEROX', 'COPY', 'PAPETARIE', 'EDITURA', 'SCOALA', 'GRADINITA'] },
  { categoryId: 'entertainment', keywords: ['CINEMA', 'CINEMACITY', 'CINEMA CITY', 'HBO', 'STEAM', 'EVENTIM', 'ILIKETICKETS', 'CLUB', 'TEATRU', 'FILARMONICA', 'MUZEU', 'BOWLING', 'ESCAPE', 'PLAYSTATION', 'XBOX', 'NINTENDO', 'LOTO', 'CASINO', 'CONCERT', 'FESTIVAL', 'UNTOLD', 'NEVERSEA', 'ELECTRIC CASTLE'] },
  { categoryId: 'insurance', keywords: ['ASIGURARE', 'ASIGURARI', 'ALLIANZ', 'GENERALI', 'UNIQA', 'OMNIASIG', 'ASIROM', 'GROUPAMA', 'CITY INSURANCE', 'EUROINS'] },
  { categoryId: 'shopping', keywords: ['EMAG', 'ALTEX', 'FLANCO', 'ZARA', 'HM', 'DECATHLON', 'PEPCO', 'LPP', 'RESERVED', 'KIK', 'TEMU', 'AMAZON', 'ALIEXPRESS', 'SHEIN', 'FASHION DAYS', 'ABOUT YOU', 'SEPHORA', 'DOUGLAS', 'NOTINO', 'DM', 'DRMAX', 'TEXTILE', 'IMBRACAMINTE', 'INCALTAMINTE', 'CCC', 'SINSAY', 'ORIFLAME', 'PANDORA', 'MALL', 'AUCHAN SHOP', 'SPORT'] },
]
const NORMALIZED = RULES.map((r) => ({ id: r.categoryId, keys: r.keywords.map(normalizeMerchant).filter(Boolean) }))

/**
 * Picks a category for a bank description. Known subscription services use their catalog category,
 * then the first keyword rule that matches a whole word. Everything else is "other" (the user can change it).
 */
export function categorizeMerchant(raw: string): string {
  const catalog = matchCatalog(raw)
  if (catalog) return catalog.defaultCategoryId
  const n = normalizeMerchant(raw)
  if (!n) return 'other'
  const padded = ` ${n} `
  for (const rule of NORMALIZED) {
    if (rule.keys.some((k) => padded.includes(` ${k} `) || (k.length >= 6 && n.split(' ').some((t) => t.startsWith(k) || t.endsWith(k))))) return rule.id
  }
  return 'other'
}
