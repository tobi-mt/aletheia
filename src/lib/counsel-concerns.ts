import type { Mode } from "@/lib/mode-keys";

export type CounselConcern = "grief" | "forgiveness" | "anxiety" | "generosity" | "money" | "work" | "purpose" | "family" | "life" | "guidance";

/** Two broadly fitting passages per everyday concern; each has a curated explanation in every locale (counselLensAnchors.*). */
export const concernAnchors: Record<CounselConcern, readonly [string, string]> = {
  grief: ["Lamentations 3:22-24", "Psalm 23:1-6"],
  forgiveness: ["Matthew 18:15-17", "Ephesians 4:15"],
  anxiety: ["Philippians 4:6-7", "Isaiah 41:10"],
  generosity: ["2 Corinthians 8:12-14", "Galatians 6:2-5"],
  money: ["Proverbs 21:5", "Hebrews 13:5"],
  work: ["Colossians 3:23-24", "Proverbs 16:3"],
  purpose: ["Proverbs 3:5-6", "Romans 12:2"],
  family: ["Ephesians 4:15", "1 John 3:17-18"],
  life: ["Philippians 4:6-7", "Ephesians 4:15"],
  guidance: ["James 1:5", "Proverbs 11:14"],
};

export const concernForMode: Record<Mode, CounselConcern> = {
  Money: "money", Work: "work", Purpose: "purpose", Generosity: "generosity", Life: "life",
};

// Terms match at the start of a word ("debt" matches "debts"); a trailing space requires the whole word;
// a leading "*" matches anywhere (for scripts that attach prefixes, such as Arabic, or hyphenated forms).
// Order matters: the first concern with a match wins, so concrete life areas come before general fear or decision words.
const lexicon: ReadonlyArray<readonly [CounselConcern, readonly string[]]> = [
  ["grief", [
    "died", "death", "passed away", "grief", "griev", "mourn", "funeral", "bereave",
    ...["mother", "father", "mom ", "dad ", "wife", "husband", "son ", "daughter", "child", "baby", "brother", "sister", "friend", "grand"].map((who) => `lost my ${who}`),
    "murio", "muerte", "duelo", "fallec", "perdi a mi", "deuil", "decede", "mort ", "morte ", "perdu mon", "perdu ma",
    "gestorben", "verstorben", "trauer", "tod ", "morreu", "faleceu", "luto", "perdi meu", "perdi minha",
    "ti ku", "ofo", "nwuru", "iru uju", "mutu", "rasuwa", "bakin ciki", "namatay", "pumanaw", "dalamhati", "pagluluksa",
    "*توفي", "*توفيت", "*وفاة", "*مات ", "*ماتت", "*فقدت", "*الحزن", "*حزين", "मृत्यु", "निधन", "गुजर", "शोक", "खो दिया",
  ]],
  ["forgiveness", [
    "forgiv", "perdon", "pardonn", "pardon ", "vergeb", "verzeih", "perdoa", "perdao", "dari ji", "idariji", "gbaghara",
    "yafe", "gafara", "*patawad", "*سامح", "*مسامح", "*أغفر", "*الغفران", "माफ", "क्षमा",
  ]],
  ["generosity", [
    "generos", "donat", "tithe", "charity", "lend", "give to", "giving to", "give money", "how much should i give",
    "dar a los demas", "dar a otros", "dar a la iglesia", "donar", "diezmo", "ofrenda", "genereu", "donner", "dime ", "charite", "spende", "grosszug", "großzug", "zehnt",
    "doar", "dizimo", "oferta", "fi fun", "itore", "onyinye", "inye ", "sadaka", "kyauta", "bayarwa", "magbigay", "ibigay",
    "abuloy", "ikapu", "*تبرع", "*عطاء", "*صدقة", "*العشور", "दान", "उदार",
  ]],
  ["money", [
    "debt", "money", "budget", "saving", "loan", "mortgage", "rent", "buy a house", "financ", "salary", "invest",
    "deuda", "dinero", "presupuest", "ahorr", "hipoteca", "prestamo", "dette", "argent", "pret ", "epargn", "loyer",
    "schulden", "geld", "kredit", "sparen", "miete", "divida", "dinheiro", "orcamento", "emprestimo", "aluguel",
    "gbese", "owo ", "ugwo", "bashi", "kudi", "kuɗi", "utang", "pera", "ipon", "*ديون", "*دين ", "*قرض", "*المال",
    "*فلوس", "कर्ज", "क़र्ज़", "ऋण", "पैस", "बचत",
  ]],
  ["work", [
    "job", "work", "career", "boss", "coworker", "co-worker", "colleague", "business", "procrastinat", "promotion",
    "employ", "manager", "trabajo", "empleo", "jefe", "carrera", "negocio", "travail", "emploi", "patron", "carriere",
    "entreprise", "arbeit", "chef", "karriere", "beruf", "kundig", "firma", "emprego", "trabalho", "chefe", "carreira",
    "ise ", "ise mi", "oru ", "oru m", "aiki", "trabaho", "negosyo", "*عمل", "*وظيف", "*مدير", "नौकरी", "काम", "व्यापार",
  ]],
  ["family", [
    "husband", "wife", "marriage", "married", "son ", "daughter", "child", "kids", "teen", "parent", "father", "mother",
    "dad ", "mom ", "family", "brother", "sister", "in-law", "relationship", "boyfriend", "girlfriend",
    "esposo", "esposa", "marido", "hijo", "hija", "familia", "matrimonio", "padre", "madre", "novi", "mari ", "mariage",
    "enfant", "fils ", "fille", "famille", "frere", "soeur", "parents", "ehe ", "ehemann", "ehefrau", "sohn", "tochter",
    "kinder", "familie", "eltern", "vater", "mutter", "filho", "filha", "casamento", "pai ", "mae ", "irmao", "irma ",
    "oko mi", "iyawo", "omo mi", "ebi ", "igbeyawo", "di m ", "nwunye", "nwa m", "ezinulo", "alụmdi", "alumdi", "aure",
    "iyali", "miji", "mata ", "asawa", "anak", "pamilya", "kapatid", "*زوج", "*ابني", "*ابنتي", "*أولادي", "*عائل", "*أسرت",
    "पति", "पत्नी", "बेटा", "बेटी", "परिवार", "शादी", "विवाह", "माता", "पिता",
  ]],
  ["anxiety", [
    "anxi", "worr", "afraid", "fear", "scared", "panic", "nervous", "ansied", "ansios", "miedo", "preocup", "peur",
    "inquiet", "angoiss", "angst", "sorge", "ansiedade", "medo", "iberu", "eru ", "aniyan", "ujo", "nchegbu", "egwu",
    "tsoro", "damuwa", "*alala", "takot", "pangamba", "*قلق", "*خوف", "*خائف", "चिंता", "डर", "घबरा",
  ]],
  ["purpose", [
    "purpose", "meaning of my life", "calling", "proposito", "sentido de mi vida", "vocacion", "but de ma vie",
    "sens de ma vie", "vocation", "sinn meines", "sinn des", "lebenszweck", "berufung", "sentido da minha vida",
    "ete aye", "ebumnuche", "manufa", "layunin", "*هدف", "*معنى حياتي", "उद्देश्य", "मकसद",
  ]],
  ["life", [
    "lonel", "alone", "isolated", "me siento solo", "me siento sola", "seul ", "seule", "einsam", "sozinh", "da nikan", "danikan",
    "kadaici", "kaɗaici", "nag-iisa", "*وحيد", "*وحدة", "अकेल",
  ]],
  ["guidance", [
    "should i", "move to", "relocat", "decide", "decision", "choose", "debo ", "deberia", "decid", "dois-je", "devrais",
    "entscheid", "soll ich", "sollte ich", "devo ", "deveria", "se ki n", "se o ye", "o kwesiri", "kwesiri ka m", "shin in",
    "ya kamata", "dapat ba", "dapat ko", "*هل يجب", "*هل ينبغي", "*قرار", "चाहिए", "फैसला", "निर्णय",
  ]],
];

function normalize(text: string) {
  return ` ${text.normalize("NFKD").replace(/(\p{Script=Latin})\p{M}+/gu, "$1").toLocaleLowerCase()
    .replace(/[^\p{L}\p{M}\p{N}]+/gu, " ").trim()} `;
}

const compiled = lexicon.map(([concern, terms]) => [concern, terms.map((term) => term.startsWith("*")
  ? normalize(term.slice(1)).trim() + (term.endsWith(" ") ? " " : "")
  : ` ${normalize(term).trim()}${term.endsWith(" ") ? " " : ""}`)] as const);

/** The everyday concern the question's own wording names, in any supported language; null when none is named. */
export function detectCounselConcern(question: string): CounselConcern | null {
  const text = normalize(question);
  return compiled.find(([, terms]) => terms.some((term) => text.includes(term)))?.[0] ?? null;
}
