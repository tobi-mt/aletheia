export type AnswerNextAction = "wait" | "counsel" | "decision" | "reflection";

export type AnswerNextActionSignals = {
  mode?: string;
  safeTopic?: string;
};

// Intent is read from the user's question only. Counsel answers routinely use
// words like "today", "fear" or "pressure", so scanning the answer text made
// almost every recommendation collapse to "wait".
const HIGH_PRESSURE = /(?<!\p{L})(urgent|urgently|immediately|right now|tonight|by tomorrow|deadline|panic|panicking|afraid|scared|anxious|overwhelmed|pressured|rushed|desperate|urgente|urgencia|pánico|urgence|panique|dringend|sofort|panik|pânico|agora mesmo|kagyat|madalian|عاجل|ذعر|तुरंत|घबराहट)(?!\p{L})/iu;
const RELATIONAL = /(?<!\p{L})(spouse|husband|wife|partner|parents?|mother|father|mom|dad|family|friends?|mentor|pastor|relationship|marriage|boyfriend|girlfriend|children|kids|son|daughter|boss|coworkers?|colleagues?|conflict|esposa|esposo|marido|mujer|familia|amigos?|matrimonio|épouse|époux|mari|femme|famille|amis?|mariage|ehefrau|ehemann|familie|freund\w*|ehe|família|casamento|pamilya|asawa|kaibigan|أسرة|عائلة|زوج|زوجة|परिवार|पति|पत्नी|दोस्त)(?!\p{L})/iu;
const FORMATION = /(?<!\p{L})(habit|habits|healing|heal|forgive|forgiveness|temptation|addiction|recovery|rest|burnout|burned out|pray|prayer|faith|character|discipline|lonely|loneliness|grief|grieving|shame|guilt|perdón|perdonar|oración|soledad|pardon|pardonner|prière|solitude|vergebung|vergeben|gebet|einsamkeit|perdão|perdoar|oração|solidão|patawad|panalangin|مغفرة|صلاة|क्षमा|प्रार्थना)(?!\p{L})/iu;
const COMPLEX_DECISION = /(?<!\p{L})(decide|deciding|decision|choose|choice|whether|options?|offer|move|relocate|buy|sell|invest|job|career|business|debt|loan|give|giving|commit|quit|leave|start|accept|decidir|decisión|elegir|trabajo|décider|décision|choisir|emploi|entscheiden|entscheidung|wählen|stelle|decisão|escolher|emprego|desisyon|pumili|trabaho|قرار|أختار|وظيفة|निर्णय|चुनना|नौकरी)(?!\p{L})/iu;

export const answerNextActionReasonKeys: Record<AnswerNextAction, string> = {
  wait: "labels.nextStepReasonWait",
  counsel: "labels.nextStepReasonCounsel",
  decision: "labels.nextStepReasonDecision",
  reflection: "labels.nextStepReasonReflection",
};

export function recommendAnswerNextAction(question: string, signals: AnswerNextActionSignals = {}): AnswerNextAction {
  const context = question ?? "";
  if (HIGH_PRESSURE.test(context)) return "wait";
  if (RELATIONAL.test(context)) return "counsel";
  // Medical, legal and pastoral questions need a qualified human voice.
  if (signals.safeTopic === "medical" || signals.safeTopic === "legal" || signals.safeTopic === "pastoral") return "counsel";
  if (FORMATION.test(context)) return "reflection";
  if (COMPLEX_DECISION.test(context) || signals.safeTopic === "financial") return "decision";
  // Language-independent fallback: concrete lenses lean toward tracking a choice,
  // inner-life lenses toward reflection.
  if (signals.mode === "Money" || signals.mode === "Work" || signals.mode === "Generosity") return "decision";
  return "reflection";
}
