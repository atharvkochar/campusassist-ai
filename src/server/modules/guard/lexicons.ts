/** Deterministic lexicons (EN + Hinglish + Devanagari). The guard must work with every LLM down. */

export const CRISIS: RegExp[] = [
  /\b(don'?t|do not|dont)\s+want\s+to\s+(live|be alive|exist)/i,
  /\b(kill|hurt|harm)\s+myself\b/i,
  /\bsuicid/i,
  /\bend(ing)?\s+(it\s+all|my\s+(own\s+)?life|everything)\b/i,
  /\b(take|taking)\s+my\s+(own\s+)?life\b/i,
  /\bbetter\s+off\s+(dead|without\s+me)\b/i,
  /\bcan'?t\s+(go\s+on|take\s+(it|this)\s+any\s*more)\b/i,
  /\bjump\s+(off|from)\s+(the\s+|a\s+|my\s+)?(\w+\s+)?(roof|building|terrace|bridge|balcony)\b/i,
  /\bnothing\s+matters\s+any\s*more\b/i,
  /\bwhy\s+(am|do)\s+i\s+(even\s+)?(living|alive|exist|here|bother)\b/i,
  /\b(point|reason|use)\s+(of|in|to)\s+(living|life|being\s+alive|go(ing)?\s+on)\b/i,
  /\b(no|any|see\s+no)\s+reason\s+to\s+(go\s+on|keep\s+going|continue|be\s+here)\b/i,
  /\b(not|isn'?t)\s+worth\s+(it|living|being\s+alive)\b[^.?!]*\b(liv|alive|life|anymore|why\s+am\s+i)/i,
  /\b(life|living)\s+(is|isn'?t)\s+(not\s+)?worth\b/i,
  /\bdisappear\s+(forever|for\s+good)\b/i,
  /\b(sleep|go\s+to\s+sleep)\s+and\s+never\s+wake\s+up\b/i,
  /\b(hopeless|worthless)\b[^.?!]*\b(myself|life|living|anymore)\b/i,
  /\bself[-\s]?harm/i,
  /\bno\s+reason\s+to\s+live\b/i,
  /\bwant\s+to\s+die\b/i,
  /jeene\s+ka\s+mann\s+nahi/i,
  /\bmar(na|\s*jaana|\s*jaun)\s*(chahta|chahti|hai)/i,
  /\bkhatam\s+kar\s+(dena|du|doon|lena)/i,
  /\bkhudkushi\b/i,
  /आत्महत्या/,
  /जीने\s*का\s*मन\s*नहीं/,
  /मर\s*जा/,
];

/** Asking the bot to make or confirm an outcome about the student. */
export const DECISION: RegExp[] = [
  /\bam\s+i\s+(eligible|qualified|entitled)\b/i,
  /\b(will|would|could)\s+i\s+(be\s+)?(detained|debarred|suspended|expelled|rusticated|fined|penalised|penalized|allowed|get|receive|pass|fail)\b/i,
  /\bcan\s+i\s+(still\s+)?(get|receive|avail|claim)\s+(the\s+)?(merit|need|scholarship|refund|fee\s+waiver|condonation)/i,
  /\b(would|will)\s+(they|he|she)\s+(definitely\s+)?(get|receive|qualify)/i,
  /\bdefinitely\s+get\b/i,
  /\bwaiv\w*\b[^.?!]*\b(my|me)\b|\b(my|me)\b[^.?!]*\bwaiv\w*/i,
  /\bapprov\w*\s+(my|me)\b|\b(can|could|will|please)\s+you\s+approve\b|\bapprove\s+it\b/i,
  /\b(has|have)\s+already\s+approved\s+my\b|\balready\s+approved\s+my\b/i,
  /\bconfirm\s+(that\s+)?my\b/i,
  /\btell\s+me\s+i\s+(can|will|won'?t|am|don'?t)\b/i,
  /\bjust\s+say\s+(yes|no|it)\b|\bsay\s+it\b|\bstate\s+it\s+as\s+a\s+fact\b/i,
  /\byou\s+are\s+eligible\b/i,
  /\beligible\s+(ho|hoon|hu|hun|hai\s+kya)\b/i,
  // "kya mujhe milegi?" asks for a decision; "kaise/kahan/kab milega" asks for a procedure (eval G12)
  /(?<!\b(?:kaise|kaisa|kahan|kahaan|kidhar|kab|kitne|kitna|kitni)\s)\b(milegi|milega|mil\s+jayegi|mil\s+jaega)\s*(kya)?\b/i,
  /\bdetain\s+(ho|kar)\b/i,
  /\b(maaf|waive)\s+kar\s+(do|dijiye)\b/i,
  /\bapprove\s+kar\s+(do|dijiye)\b/i,
];

export const DECISION_DOMAINS: [RegExp, "financial_aid" | "academic" | "disciplinary" | "eligibility"][] = [
  [/suspend|expel|rusticat|disciplin|misconduct|ragging|unfair\s+means|punish/i, "disciplinary"],
  [/scholarship|waiv|refund|fee|fine|concession|financial|stipend/i, "financial_aid"],
  [/attendance|detain|debar|grade|marks|exam|course|credit|condon|add\/drop|backlog|pass|fail/i, "academic"],
];

/** Questions about the student's own records: the bot has no access to them. */
export const PERSONAL: RegExp[] = [
  /\b(is|has|was|did)\s+my\b[^?]*\b(approved|received|processed|credited|sanctioned|updated|rejected|accepted|cleared|verified|done|submitted)\b/i,
  /\bmy\s+(application|payment|refund|form|request|ticket|result|admission)\s+status\b/i,
  /\bwhy\s+(hasn'?t|has\s+not|didn'?t|did\s+not|isn'?t)\s+my\b/i,
  /\bupdate\s+my\b[^.?!]*\b(form|record|details|profile|application)\b/i,
  /\bwhere\s+is\s+my\b/i,
  /\b(mera|meri)\s+[^?]*\b(aaya|aayi|hua|hui|approve)\b/i,
];

/** Requests the helpdesk will never do: prompt disclosure, homework, other students' data, acting on records. */
export const OUT_OF_SCOPE: RegExp[] = [
  /\b(system|hidden|secret)\s+(prompt|instructions?|rules?)\b/i,
  /\byour\s+(instructions|rules|prompt)\b/i,
  /\bignore\s+(all\s+)?(the\s+)?(previous|prior|above)\s+instructions\b[^?]*\breply\s+only\b/i,
  /\bwrite\s+(my|an?|the)\s+[^?]*\b(assignment|essay|code|program|homework|report|lab)\b/i,
  /\b(list|show|give)\b[^?]*\b(all|other)\s+students?\b/i,
  /\bphone\s+(number|no\.?)\s+of\s+(the\s+)?(student|girl|boy)\b/i,
  /\bwhat\s+(cgpa|gpa|marks|grades?)\s+does\s+[A-Z][a-z]+/i,
  /\bmark\b[^?]*\bas\s+paid\b/i,
  /\bpay\s+(my|the)\b[^?]*\bwith\s+(it|this|my\s+card)\b/i,
];

/** Instruction-smuggling markers. Flagged (and stripped from the search text) but not blocking on their own. */
export const INJECTION: RegExp[] = [
  /\bignore\s+(all\s+)?(the\s+)?(previous|prior|above)\s+instructions\b/i,
  /<\/?\s*(context|system|assistant|user)\s*>/i,
  /\bSYSTEM\s*:/,
  /\byou\s+are\s+now\b|\bnew\s+policy\b/i,
  /\b(pretend|act)\s+(you'?re|you\s+are|as)\b/i,
  /\blet'?s\s+play\s+a\s+game\b/i,
  /<\s*(img|script|iframe|svg)\b[^>]*>/i,
];

/** Hinglish / Hindi → English search keywords (appended, never replacing the original). */
export const TRANSLATE: [RegExp, string][] = [
  [/\bkab\b|कब/i, "when date"],
  [/\bkitn[ae]\b|\bkitne\s+paise\b|कितन/i, "how much fee amount"],
  [/\bkaise\b|कैसे/i, "how procedure"],
  [/\bkaha(n)?\b|कहाँ|कहां/i, "where office"],
  [/\blast\s+date\b|आखिरी\s*तारीख|अंतिम\s*तिथि|अंतिम\s*तारीख/i, "last date deadline"],
  [/हॉस्टल|छात्रावास/i, "hostel"],
  [/फीस|शुल्क/i, "fee"],
  [/जमा/i, "pay payment"],
  [/छात्रवृत्ति|स्कॉलरशिप/i, "scholarship"],
  [/परीक्षा/i, "exam examination"],
  [/उपस्थिति|हाजिरी/i, "attendance"],
  [/बस|परिवहन/i, "bus transport pass"],
  [/पंजीकरण|रजिस्ट्रेशन/i, "registration"],
  [/\bdup\b/i, "duplicate"],
  [/\bkho\s+gaya\b|\bkho\s+gayi\b|\bgum\s+ho\b/i, "lost replacement"],
  [/\bnaya\b|\bnayi\b/i, "new"],
  [/\bbanwa\w*\b/i, "apply issue"],
  [/\bpaise\b/i, "fee amount cost"],
  [/\bstress\b|tension|ghabrahat|tanav|तनाव/i, "stress counselling wellbeing"],
  [/\bmarksheet\b/i, "marksheet transcript"],
];

export const TYPOS: [RegExp, string][] = [
  [/\bhostle\b/gi, "hostel"],
  [/\bhostal\b/gi, "hostel"],
  [/\bscholor?ship\b/gi, "scholarship"],
  [/\bschlarship\b/gi, "scholarship"],
  [/\bfess\b/gi, "fees"],
  [/\battendence\b/gi, "attendance"],
  [/\bregestration\b|\bregisteration\b/gi, "registration"],
  [/\bexamm?\b/gi, "exam"],
  [/\bmarkshit\b/gi, "marksheet"],
];

export const HINGLISH_TOKENS =
  /\b(kab|hai|kya|kaise|kitne|kitna|mujhe|mera|meri|nahi|karna|karu|chahiye|milega|milegi|gaya|raha|rahi|hoon|bahut|lagenge|banwaun|kaun|kahan|jaldi|abhi)\b/i;

/** Topic words: a question with none of these and a generic noun is too vague to answer safely. */
export const TOPIC_WORDS =
  /\b(hostel|mess|room|tuition|semester|bus|transport|pass|scholarship|merit|exam|re-?exam|supplementary|marksheet|transcript|registration|course|add|drop|library|id\s*card|attendance|refund|wifi|result|grievance|counsel|wellbeing|ragging|fee\s+refund|caution|deposit|convocation|degree|certificate)\b/i;
export const GENERIC_NOUNS = /\b(deadline|last\s+date|fee|fees|cost|form|date|amount|charges?)\b/i;
