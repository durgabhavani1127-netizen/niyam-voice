export type Language = "en" | "hi" | "te";
export type Category =
  "digital_arrest_or_fake_officer" | "bank_kyc_or_otp" | "parcel_or_courier" | "other_or_unsure";
export type Step =
  "start" | "verify" | "guidance" | "safety" | "family" | "capture" | "confirm" | "summary";
export type Field = "caller" | "time" | "claim" | "amount" | "payment";
export type Severity = "critical" | "protected" | "unsure";
export interface Session {
  step: Step;
  category: Category;
  heard: string;
  answers: boolean[];
  question: number;
  fields: Partial<Record<Field, string>>;
  field: number;
  candidate: string;
  invalid: boolean;
}
export function freshSession(): Session {
  return {
    step: "start",
    category: "other_or_unsure",
    heard: "",
    answers: [],
    question: 0,
    fields: {},
    field: 0,
    candidate: "",
    invalid: false,
  };
}
export function physicalThreat(text: string): boolean {
  return /outside\s+(?:of\s+)?my\s+house|\bkill\b|\bhurt\b|ghar\s+ke\s+bahar|champesta|చంపేస్త|చంపుత|ఇంటి\s*బయట|घर\s*के\s*बाहर|मार\s*(?:दूँ|दूं|डाल|दे)|जान\s*से|चोट/.test(
    text.toLowerCase(),
  );
}
export function classify(text: string): Category {
  const t = text.toLowerCase();
  if (
    /digital\s*arrest|\bcbi\b|\bpolice\b|\bofficer\b|\bcourt\b|arrest|money\s*launder|पुलिस|सीबीआई|गिरफ्तार|अरेस्ट|పోలీస్|అరెస్ట్|సీబీఐ/.test(
      t,
    )
  )
    return "digital_arrest_or_fake_officer";
  if (
    /\botp\b|\bupi\b|\bkyc\b|\bbank\b|\bsbi\b|account|debit|credit|बैंक|ओटीपी|खाता|బ్యాంక్|ఓటీపీ|ఖాతా/.test(
      t,
    )
  )
    return "bank_kyc_or_otp";
  if (/parcel|courier|fedex|delivery|customs|పార్సిల్|కొరియర్|పార్సెల్|కస్టమ్స్|पार्सल|कूरियर|कस्टम/.test(t))
    return "parcel_or_courier";
  return "other_or_unsure";
}
export function parseYesNo(text: string): boolean | null {
  const t = text
    .toLowerCase()
    .trim()
    .replace(/[.!?,।]/g, "");
  if (/\b(no|nope|nahi|nahin|nah|ledu|kaadu|galat|wrong)\b|नहीं|नही|गलत|లేదు|కాదు/.test(t))
    return false;
  if (/\b(yes|yeah|yep|haan|han|ha|avunu|correct|right|sahi)\b|हाँ|हां|सही|అవును|సరే/.test(t))
    return true;
  return null;
}
const digits: Record<string, string> = {
  zero: "0",
  oh: "0",
  one: "1",
  two: "2",
  three: "3",
  four: "4",
  five: "5",
  six: "6",
  seven: "7",
  eight: "8",
  nine: "9",
  shunya: "0",
  ek: "1",
  do: "2",
  teen: "3",
  char: "4",
  chaar: "4",
  panch: "5",
  paanch: "5",
  chhe: "6",
  che: "6",
  saat: "7",
  aath: "8",
  nau: "9",
  sunna: "0",
  okati: "1",
  rendu: "2",
  moodu: "3",
  nalugu: "4",
  aidu: "5",
  aaru: "6",
  edu: "7",
  enimidi: "8",
  tommidi: "9",
  शून्य: "0",
  एक: "1",
  दो: "2",
  तीन: "3",
  चार: "4",
  पांच: "5",
  पाँच: "5",
  छह: "6",
  सात: "7",
  आठ: "8",
  नौ: "9",
  సున్నా: "0",
  ఒకటి: "1",
  రెండు: "2",
  మూడు: "3",
  నాలుగు: "4",
  ఐదు: "5",
  ఆరు: "6",
  ఏడు: "7",
  ఎనిమిది: "8",
  తొమ్మిది: "9",
};
export function normalizeNumbers(text: string): string {
  return text
    .toLowerCase()
    .replace(/[०-९]/g, (c) => String(c.charCodeAt(0) - 0x0966))
    .replace(/[౦-౯]/g, (c) => String(c.charCodeAt(0) - 0x0c66))
    .split(/\s+/)
    .map((word) => digits[word.replace(/[,.]/g, "")] ?? word)
    .join(" ");
}
const quantities: Record<string, number> = {
  ten: 10,
  eleven: 11,
  twelve: 12,
  twenty: 20,
  thirty: 30,
  forty: 40,
  fifty: 50,
  sixty: 60,
  seventy: 70,
  eighty: 80,
  ninety: 90,
  दस: 10,
  बीस: 20,
  तीस: 30,
  चालीस: 40,
  पचास: 50,
  दस्स: 10,
  das: 10,
  bees: 20,
  pachas: 50,
  పది: 10,
  ఇరవై: 20,
  ముప్పై: 30,
  నలభై: 40,
  యాభై: 50,
  padi: 10,
  iravai: 20,
  yabai: 50,
};
export function normalizeAmount(text: string): string {
  const t = normalizeNumbers(text).replace(/,/g, "");
  const scale: Record<string, number> = {
    hundred: 100,
    sau: 100,
    सौ: 100,
    వంద: 100,
    thousand: 1000,
    hazaar: 1000,
    hajar: 1000,
    हजार: 1000,
    हज़ार: 1000,
    వెయ్యి: 1000,
    veyyi: 1000,
    lakh: 100000,
    lakhs: 100000,
    लाख: 100000,
    లక్ష: 100000,
  };
  let sum = 0;
  let group = 0;
  let parsed = false;
  for (const word of t.split(/\s+/)) {
    const n = /^\d+(?:\.\d+)?$/.test(word) ? Number(word) : quantities[word];
    if (n !== undefined) {
      group += n;
      parsed = true;
    } else if (scale[word]) {
      const factor = scale[word] ?? 1;
      group = (group || 1) * factor;
      if (factor >= 1000) {
        sum += group;
        group = 0;
      }
      parsed = true;
    }
  }
  return parsed ? String(sum + group) : text.trim();
}
export function normalizeField(field: Field, text: string): string {
  if (field === "caller") {
    const normalized = normalizeNumbers(text);
    const result = normalized.replace(/[^\d+]/g, "");
    return result || text.trim();
  }
  if (field === "amount") return normalizeAmount(text);
  if (field === "time") return normalizeNumbers(text);
  return text.trim();
}
export function severity(session: Pick<Session, "answers" | "category">): Severity {
  if (session.answers[1] || session.answers[2]) return "critical";
  return session.category === "other_or_unsure" ? "unsure" : "protected";
}
export function captureFields(session: Pick<Session, "answers">): Field[] {
  return session.answers[1]
    ? ["caller", "time", "claim", "amount", "payment"]
    : ["caller", "time", "claim"];
}
export type StepTab = 0 | 1 | 2 | 3;
export type Action =
  | { type: "input"; text: string }
  | { type: "category"; category: Category; label: string }
  | { type: "answer"; value: boolean }
  | { type: "question"; index: number }
  | { type: "navigate"; tab: StepTab }
  | { type: "report" }
  | { type: "family" }
  | { type: "skip" }
  | { type: "reset" };
function answer(session: Session, value: boolean): Session {
  if (session.step === "confirm") {
    if (!value) return { ...session, step: "capture", candidate: "", invalid: false };
    const fields = captureFields(session);
    const field = fields[session.field];
    if (!field) return session;
    return {
      ...session,
      fields: { ...session.fields, [field]: session.candidate },
      field: session.field + 1,
      candidate: "",
      step: session.field + 1 >= fields.length ? "summary" : "capture",
      invalid: false,
    };
  }
  if (session.step !== "verify") return session;
  const answers = [...session.answers];
  answers[session.question] = value;
  const nextQuestion = session.question + 1;
  return {
    ...session,
    answers,
    question: nextQuestion,
    step: nextQuestion >= 3 ? "guidance" : "verify",
    invalid: false,
  };
}
export function sessionReducer(session: Session, action: Action): Session {
  if (action.type === "reset") return freshSession();
  if (action.type === "input") {
    const text = action.text.trim();
    if (!text) return session;
    const next = { ...session, heard: text, invalid: false };
    if (physicalThreat(text)) return { ...next, step: "safety" };
    if (session.step === "start")
      return { ...next, category: classify(text), step: "verify", question: 0 };
    if (session.step === "verify" || session.step === "confirm") {
      const value = parseYesNo(text);
      return value === null ? { ...next, invalid: true } : answer(next, value);
    }
    if (session.step === "capture") {
      const field = captureFields(session)[session.field];
      if (!field) return next;
      return { ...next, candidate: normalizeField(field, text), step: "confirm" };
    }
    return next;
  }
  if (action.type === "category") {
    if (session.step === "safety") return session;
    return { ...freshSession(), step: "verify", category: action.category, heard: action.label };
  }
  if (action.type === "question") {
    if (session.step === "safety") return session;
    const index = Math.max(0, Math.min(2, action.index));
    return { ...session, step: "verify", question: index, invalid: false };
  }
  if (action.type === "navigate") {
    if (session.step === "safety") return session;
    if (action.tab === 0) {
      if (session.step === "start") return session;
      if (session.step === "verify") {
        return session.question > 0
          ? { ...session, question: 0, invalid: false }
          : { ...session, step: "start", invalid: false };
      }
      return session.heard || session.answers.length > 0
        ? { ...session, step: "verify", question: 0, invalid: false }
        : { ...session, step: "start", invalid: false };
    }
    if (action.tab === 1) {
      return { ...session, step: "guidance", invalid: false };
    }
    if (action.tab === 2) {
      return { ...session, step: "family", invalid: false };
    }
    if (action.tab === 3) {
      if (session.step === "capture" || session.step === "confirm") {
        return { ...session, step: "summary", candidate: "", invalid: false };
      }
      if (session.step === "summary") {
        return { ...session, step: "capture", field: 0, candidate: "", invalid: false };
      }
      return { ...session, step: "capture", field: 0, candidate: "", invalid: false };
    }
    return session;
  }
  if (action.type === "answer") return answer(session, action.value);
  if (action.type === "family")
    return session.step === "guidance" ? { ...session, step: "family" } : session;
  if (action.type === "report")
    return ["guidance", "family"].includes(session.step)
      ? { ...session, step: "capture", field: 0 }
      : session;
  if (action.type === "skip" && session.step === "capture") {
    const field = session.field + 1;
    return {
      ...session,
      field,
      step: field >= captureFields(session).length ? "summary" : "capture",
      invalid: false,
    };
  }
  return session;
}
export const demos: { category: Category; text: string; locale: string }[] = [
  {
    category: "digital_arrest_or_fake_officer",
    text: "Koi khud ko CBI officer bol raha hai, digital arrest ki dhamki de raha hai aur paise maang raha hai.",
    locale: "hi-IN",
  },
  {
    category: "parcel_or_courier",
    text: "FedEx parcel lo drugs unnai ani evaro video call chesi money adugutunnaru.",
    locale: "te-IN",
  },
  {
    category: "bank_kyc_or_otp",
    text: "Someone called saying my SBI account will be blocked and asked me to share an OTP.",
    locale: "en-IN",
  },
];
