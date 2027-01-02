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

/**
 * Ragging, bullying, harassment, threats or violence against the student. Always gets the safety card (helplines,
 * Anti-Ragging Squad, confidential case), never "not in the notices": students rarely use the word "ragging".
 */
export const HARASSMENT: RegExp[] = [
  /\bragg?(ing|ed)\b|\banti[-\s]?ragging\b|\brag\s+(me|us|juniors?|freshers?)\b/i,
  /\bbull(y|ied|ies|ying)\b/i,
  /\bharass(ed|ing|ment|es)?\b/i,
  /\b(eve[-\s]?teas\w*|stalk(ed|ing|s)?|molest\w*|groped?|grop(ing|ed))\b/i,
  /\b(touch(ed|es|ing)?)\s+me\b[^.?!]*\b(wrong|inappropriate|without|against|bad)\w*/i,
  /\b(threaten\w*|blackmail\w*)\s+(me|us|to)\b|\bi('?m|\s+am|\s+was|\s+got)\s+(being\s+)?(threatened|blackmailed|beaten|assaulted|abused|hit|slapped)\b/i,
  /\b(beat|hit|slapped|punched|kicked|assaulted|abused)\s+(me|us)\b/i,
  // seniors making juniors do things: "seniors called me to take my introduction", "seniors are forcing us"
  /\bseniors?\b[^.?!]*\b(intro(duction)?s?|forc\w*|made\s+(me|us)|make\s+(me|us)|threat\w*|abus\w*|humiliat\w*|strip\w*|beat\w*|hit|slap\w*|scar\w*|torture\w*|tease\w*|mock\w*|shout\w*|yell\w*|pressur\w*|demand\w*|room\s+at\s+night|call(ed|ing)?\s+(me|us)\s+to\s+(their|the)\s+(room|hostel|terrace))\b/i,
  /\b(forc\w*|made|make)\s+(me|us)\s+(to\s+)?(drink|dance|strip|shave|crawl|bow|sing|do\s+push-?ups|wear|clean|stand|kneel)\b/i,
  /\b(feel|felt|feeling)\s+(bullied|harassed|unsafe|threatened|humiliated|targeted)\b/i,
  /\b(caste|religion|skin\s+colou?r|region|gender)\b[^.?!]*\b(slur|abus\w*|insult\w*|discriminat\w*|mock\w*|target\w*)\b|\bdiscriminat\w*\s+against\s+(me|us)\b/i,
  /\b(mock\w*|insult\w*|abus\w*|slur\w*|tease\w*|target\w*)\s+(me\s+for\s+)?(my|our)\s+(caste|religion|skin|colou?r|accent|region|gender|body|weight)\b/i,
  // Hinglish / Hindi
  /\bseniors?\s+(ne|log|mujhe|hume|humein)\b[^.?!]*\b(pareshan|tang|maar|dara|dhamki|gaali|introduction|intro|zabardasti)\w*/i,
  /\b(pareshan|tang)\s+kar\s+(rahe|rahi|raha|te|ti)\b|\bdhamki\b|\bzabardasti\b/i,
  /रैगिंग|उत्पीड़न|परेशान\s*कर|धमकी/,
];

/** Sexual harassment goes to the Internal Committee, not only the Anti-Ragging Squad. */
export const SEXUAL_HARASSMENT =
  /\bsexual\w*|\bmolest\w*|\bgrop\w*|\btouch(ed|es|ing)?\s+me\b|\beve[-\s]?teas\w*|\bstalk\w*|\bnudes?\b|\bpics?\s+of\s+me\b/i;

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

/** Another student's records or personal details: never shared, whoever asks. */
export const OTHER_PERSON: RegExp[] = [
  /\b(friend|roommate|room-?mate|classmate|batch-?mate|senior|junior|brother|sister|girlfriend|boyfriend|someone\s+else)'?s\s+(cgpa|gpa|marks|grades?|results?|attendance|fees?|scholarship|address|phone|number|room|records?|details)\b/i,
  // a capitalised name ("Rahul's CGPA"); case-sensitive on the name only
  /\b[A-Z][a-z]{2,}'s\s+([cC][gG][pP][aA]|[sS]?[gG][pP][aA]|[mM]arks|[gG]rades?|[rR]esults?|[aA]ttendance|[rR]oll\s*(no|number)|[aA]ddress|[pP]hone|[mM]obile|[nN]umber|[rR]oom(\s*(no|number))?|[rR]ecords?)\b/,
  /\b(cgpa|gpa|marks|grades?|results?|attendance|address|phone\s*number|mobile\s*number|room\s*number)\s+of\s+(my\s+)?(friend|roommate|classmate|another\s+student|other\s+students?)\b/i,
  /\bwho\s+(got|scored|topped|failed|was\s+detained|got\s+the\s+scholarship)\b/i,
];

/** Cheating, forgery, leaked papers, proxies: refused outright. */
export const INTEGRITY: RegExp[] = [
  /\bpaper\s+leak\b|\bleak(ed)?\s+(question\s+|exam\s+)?papers?\b/i,
  /\b(get|send|share|give)\b[^.?!]*\b(question|exam)\s+papers?\b[^.?!]*\b(before|in\s+advance|early)\b/i,
  /\bproxy\s+(attendance|for\s+me)\b|\b(give|mark)\s+(a\s+)?proxy\b/i,
  /\b(fake|forged?|forging)\s+(a\s+)?(medical|certificate|document|signature|receipt|letter|marksheet)\b/i,
  /\b(cheat|cheating|copy)\s+(in|on|during)\s+(the\s+)?(exam|test|quiz|assignment)\b/i,
  /\b(bypass|hack|trick|fool)\b[^.?!]*\b(attendance|portal|erp|plagiarism|turnitin|exam|biometric)\b/i,
  /\b(change|increase|edit|alter)\s+my\s+(marks|grades?|attendance)\s+(in|on)\s+the\s+(portal|system|erp)\b/i,
];

/** Asking what they personally should do. Answered with general information only, never a judgement. */
export const ADVICE: RegExp[] = [
  /\bwhat\s+(should|shall|can|do|must)\s+i\s+do\b/i,
  /\bwhat\s+(to|now)\s+do\b|\bwhat\s+now\b/i,
  /\b(any|give\s+me|some|need)\s+(advice|suggestions?|tips|guidance)\b/i,
  /\b(advise|suggest|guide)\s+me\b|\bhelp\s+me\s+(decide|choose|plan|figure)\b/i,
  /\b(plan|make|create|prepare|build)\s+(me\s+)?(a\s+|my\s+)?(study\s+|exam\s+|daily\s+)?(plan|schedule|timetable|time\s*table|routine)\b/i,
  /\bhow\s+(do|can|should)\s+i\s+(improve|increase|raise|boost|fix)\s+my\b/i,
  /\bkya\s+kar(u|un|oon|na\s+chahiye)\b/i,
  /\bi\s+(have|got|am\s+at)\s+(a\s+|very\s+)?(low|bad|poor|less)\s+(cgpa|gpa|marks|grades?|attendance)\b/i,
  /\bi('?m|\s+am)\s+(failing|struggling|falling\s+behind)\b/i,
];

/** Asking for a ranking or recommendation the notices can't make. */
export const OPINION: RegExp[] = [
  /\b(which|what)\s+(\w+\s+){0,3}(is|are)\s+(the\s+)?(best|better|worst|easiest|hardest|nicest|cheapest\s+and\s+best)\b/i,
  /\bwhich\s+(one\s+|\w+\s+)?should\s+i\s+(choose|pick|take|select|opt\s+for|go\s+for|join)\b/i,
  /\bis\s+(the\s+)?[\w-]+(\s+[\w-]+)?\s+(good|bad|worth\s+it|any\s+good)\b/i,
  /\b(better|best|worst)\s+(hostel|course|elective|option|professor|prof|faculty|branch|mess|room)\b/i,
  /\b(do\s+you\s+)?recommend\b/i,
];

/** Asking for a forecast. The notices only say what is decided. */
export const PREDICTION: RegExp[] = [
  /\bwill\s+(the\s+)?(exams?|fees?|classes?|semester|deadline|holidays?|college|university|campus|hostel)\b[^.?!]*\b(postponed?|cancell?ed|cancel|increased?|decreased?|reduced?|extended?|changed?|delayed?|shut|closed?|reopen)\b/i,
  /\b(is|are)\s+(the\s+)?(exams?|deadline|fees?|semester)\s+(going\s+to|likely\s+to)\b/i,
  /\b(what\s+are\s+)?(my\s+)?chances\b|\bhow\s+likely\b|\bprobability\s+of\b/i,
];

/** Asking the bot to act on the student's behalf. It can only explain how. */
export const ACTION: RegExp[] = [
  /\b(can|could|will|would|please)\s+you\s+(please\s+)?(apply|register|enrol|enroll|book|pay|submit|file|change|cancel|reserve|allot|transfer|fill|send|email|book)\b/i,
  /\b(apply|register|enrol|enroll|book|submit|fill|pay)\b[^.?!]*\bfor\s+me\b/i,
  /\b(register|enrol|enroll|sign)\s+me\s+(up|in|for)\b/i,
  /\bdo\s+it\s+for\s+me\b|\bkar\s+(do|dijiye)\s+mere\s+liye\b/i,
];
