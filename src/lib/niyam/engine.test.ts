import { describe, expect, it } from "vitest";
import {
  captureFields,
  classify,
  demos,
  freshSession,
  normalizeAmount,
  normalizeField,
  parseYesNo,
  physicalThreat,
  sessionReducer,
  severity,
  type Session,
} from "./engine";
import { copy, reportSummary } from "./copy";

describe("Local safety classification", () => {
  it("classifies CBI digital arrest into the fixed fake-officer category", () =>
    expect(classify("CBI digital arrest")).toBe("digital_arrest_or_fake_officer"));
  it("classifies SBI KYC OTP as bank fraud", () =>
    expect(classify("SBI KYC OTP expired")).toBe("bank_kyc_or_otp"));
  it("classifies a FedEx parcel as courier fraud", () =>
    expect(classify("FedEx parcel customs fee")).toBe("parcel_or_courier"));
  it("never invents categories for an unknown situation", () =>
    expect(classify("Someone sent a message about a prize")).toBe("other_or_unsure"));
  it("uses first-person user transcripts for all 3 demo samples and classifies each accurately", () => {
    expect(copy.en.samples).toBe("DEMO: TEST AS A USER");
    expect(demos).toEqual([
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
    ]);
    for (const demo of demos) {
      expect(classify(demo.text)).toBe(demo.category);
      const next = sessionReducer(freshSession(), { type: "input", text: demo.text });
      expect(next.heard).toBe(demo.text);
      expect(next.category).toBe(demo.category);
      expect(next.step).toBe("verify");
      expect(next.question).toBe(0);
    }
  });
  it.each([
    "outside my house",
    "They will kill me",
    "hurt",
    "ghar ke bahar",
    "champesta",
    "घर के बाहर",
    "చంపేస్తా",
  ])("overrides physical threat %s immediately", (text) => {
    const state = sessionReducer({ ...freshSession(), step: "confirm" }, { type: "input", text });
    expect(state.step).toBe("safety");
    expect(physicalThreat(text)).toBe(true);
  });
  it("does not let category tapping dismiss a physical threat", () => {
    const state = sessionReducer(
      { ...freshSession(), step: "safety" },
      { type: "category", category: "bank_kyc_or_otp", label: "Bank / UPI / OTP" },
    );
    expect(state.step).toBe("safety");
  });
});

describe("Verification, step navigation, and severity", () => {
  it.each(["yes", "haan", "हाँ", "avunu", "అవును"])("accepts affirmative %s", (value) =>
    expect(parseYesNo(value)).toBe(true),
  );
  it.each(["no", "nahi", "नहीं", "ledu", "లేదు", "galat hai"])("accepts negative %s", (value) =>
    expect(parseYesNo(value)).toBe(false),
  );
  it("does not infer an answer from unclear speech", () => expect(parseYesNo("maybe")).toBeNull());
  it("asks exactly three verification questions, one at a time", () => {
    let state = sessionReducer(freshSession(), { type: "input", text: "CBI digital arrest" });
    expect(state.question).toBe(0);
    expect(state.step).toBe("verify");
    state = sessionReducer(state, { type: "answer", value: true });
    expect(state.question).toBe(1);
    expect(state.step).toBe("verify");
    state = sessionReducer(state, { type: "answer", value: false });
    expect(state.question).toBe(2);
    expect(state.step).toBe("verify");
    state = sessionReducer(state, { type: "answer", value: false });
    expect(state.step).toBe("guidance");
    expect(state.answers).toEqual([true, false, false]);
  });
  it("supports top step navigation across Assess, Action, Alert, and Report while preserving answers", () => {
    let state = sessionReducer(freshSession(), {
      type: "input",
      text: demos[0]!.text,
    });
    state = sessionReducer(state, { type: "answer", value: true });
    state = sessionReducer(state, { type: "answer", value: false });
    state = sessionReducer(state, { type: "answer", value: false });
    expect(state.step).toBe("guidance");

    // Navigate to 3. Alert
    state = sessionReducer(state, { type: "navigate", tab: 2 });
    expect(state.step).toBe("family");

    // Navigate to 4. Report
    state = sessionReducer(state, { type: "navigate", tab: 3 });
    expect(state.step).toBe("capture");

    // Navigate back to 1. Assess to review earlier answers
    state = sessionReducer(state, { type: "navigate", tab: 0 });
    expect(state.step).toBe("verify");
    expect(state.question).toBe(0);
    expect(state.answers).toEqual([true, false, false]);

    // Navigate back to 2. Action
    state = sessionReducer(state, { type: "navigate", tab: 1 });
    expect(state.step).toBe("guidance");
    expect(state.answers).toEqual([true, false, false]);
  });
  it("is critical whenever money was sent", () =>
    expect(severity({ category: "other_or_unsure", answers: [false, true, false] })).toBe(
      "critical",
    ));
  it("is critical whenever an app was installed or screen shared", () =>
    expect(severity({ category: "bank_kyc_or_otp", answers: [false, false, true] })).toBe(
      "critical",
    ));
  it("is protected for a known scam with no money or app exposure", () =>
    expect(
      severity({ category: "digital_arrest_or_fake_officer", answers: [true, false, false] }),
    ).toBe("protected"));
  it("never labels an unknown situation as protected", () =>
    expect(severity({ category: "other_or_unsure", answers: [false, false, false] })).toBe(
      "unsure",
    ));
});

describe("Confirmed incident capture", () => {
  it("captures amount and payment mode only when money was sent", () => {
    expect(captureFields({ answers: [false, true, false] })).toEqual([
      "caller",
      "time",
      "claim",
      "amount",
      "payment",
    ]);
    expect(captureFields({ answers: [false, false, true] })).toEqual(["caller", "time", "claim"]);
  });
  it.each([
    "nine eight seven six five four three two one zero",
    "nau aath saat chhe paanch chaar teen do ek shunya",
    "నౌ",
  ])("normalizes speech where recognized (%s)", (text) => {
    if (text === "నౌ") expect(normalizeField("caller", text)).toBe("నౌ");
    else expect(normalizeField("caller", text)).toBe("9876543210");
  });
  it("converts Telugu spoken digits to phone digits", () =>
    expect(normalizeField("caller", "తొమ్మిది ఎనిమిది ఏడు ఆరు ఐదు నాలుగు మూడు రెండు ఒకటి సున్నా")).toBe(
      "9876543210",
    ));
  it("converts Devanagari and Telugu numerals to digits", () => {
    expect(normalizeField("caller", "९८७६५४३२१०")).toBe("9876543210");
    expect(normalizeField("caller", "౯౮౭౬౫౪౩౨౧౦")).toBe("9876543210");
  });
  it.each(["five thousand", "पांच हजार", "ఐదు వెయ్యి", "5,000"])(
    "normalizes an amount of 5000 from %s",
    (text) => expect(normalizeAmount(text)).toBe("5000"),
  );
  it("repeats the same field when the user says galat hai", () => {
    const state: Session = { ...freshSession(), step: "capture" };
    const captured = sessionReducer(state, {
      type: "input",
      text: "nine eight seven six five four three two one zero",
    });
    expect(captured.step).toBe("confirm");
    expect(captured.fields.caller).toBeUndefined();
    const rejected = sessionReducer(captured, { type: "input", text: "galat hai" });
    expect(rejected.step).toBe("capture");
    expect(rejected.field).toBe(0);
    expect(rejected.candidate).toBe("");
  });
  it("stores a field only after confirmation", () => {
    const state = sessionReducer(
      { ...freshSession(), step: "capture" },
      { type: "input", text: "9876543210" },
    );
    const confirmed = sessionReducer(state, { type: "answer", value: true });
    expect(confirmed.fields.caller).toBe("9876543210");
    expect(confirmed.field).toBe(1);
  });
  it("includes confirmed phone and UTR preservation in the report", () => {
    const text = reportSummary(
      {
        ...freshSession(),
        answers: [false, true, false],
        fields: { caller: "9876543210", amount: "5000", payment: "UPI" },
      },
      "en",
    );
    expect(text).toContain("Caller number: 9876543210");
    expect(text).toContain("Amount sent (₹): 5000");
    expect(text).toContain("(UTR)");
  });
  it("clearing immediately wipes every incident field and answer", () => {
    const state = sessionReducer(
      {
        ...freshSession(),
        step: "summary",
        heard: "private incident",
        answers: [true, true, true],
        fields: { caller: "9876543210", amount: "5000" },
        candidate: "UPI",
      },
      { type: "reset" },
    );
    expect(state).toEqual(freshSession());
  });
});
