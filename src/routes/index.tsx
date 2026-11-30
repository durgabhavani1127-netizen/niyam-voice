import { createFileRoute } from "@tanstack/react-router";
import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from "react";
import {
  ArrowRight,
  ArrowUp,
  AudioLines,
  BadgeCheck,
  BookOpen,
  Check,
  CheckCheck,
  ChevronDown,
  ChevronRight,
  Clipboard,
  FileText,
  LockKeyhole,
  MessageCircle,
  Mic,
  Phone,
  Play,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  Square,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { useNiyamVoice } from "@/hooks/use-niyam-voice";
import {
  captureFields,
  demos,
  freshSession,
  physicalThreat,
  sessionReducer,
  severity,
  type Language,
  type StepTab,
} from "@/lib/niyam/engine";
import { categoryOrder, copy, reportSummary } from "@/lib/niyam/copy";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "NiyamVoice — Calm help for scam calls" },
      {
        name: "description",
        content:
          "Voice-first scam-call safety guidance for India, in English, Hindi, and Telugu. Local safety checks, no login, and no saved incident details.",
      },
      { property: "og:title", content: "NiyamVoice — Calm help for scam calls" },
      {
        property: "og:description",
        content:
          "A calm next step: check your safety, reach 1930, and prepare your incident details. Nothing is saved.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: NiyamVoice,
});

function ShieldMark() {
  return (
    <svg className="brand-mark" viewBox="0 0 36 40" fill="none" aria-hidden="true">
      <path
        d="M18 3 31 8v10c0 9-6.5 14-13 18C11.5 32 5 27 5 18V8L18 3Z"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinejoin="round"
      />
      <path
        d="M11 17v5m4-9v13m4-10v7m4-13v17m4-11v6"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinecap="round"
      />
    </svg>
  );
}
function StepProgress({
  current,
  total,
  onSelect,
}: {
  current: number;
  total: number;
  onSelect?: (index: number) => void;
}) {
  return (
    <div className="flex items-center gap-1.5" aria-hidden={onSelect ? undefined : "true"}>
      {Array.from({ length: total }, (_, i) =>
        onSelect ? (
          <button
            key={i}
            type="button"
            onClick={() => onSelect(i)}
            aria-label={`Question ${i + 1}`}
            className={`h-1.5 w-6 rounded-full transition-colors ${
              i + 1 === current
                ? "bg-accent"
                : i + 1 < current
                  ? "bg-accent/55 hover:bg-accent"
                  : "bg-border hover:bg-muted-foreground/40"
            }`}
          />
        ) : (
          <span
            key={i}
            className={`h-1 w-5 rounded-full ${i < current ? "bg-accent" : "bg-border"}`}
          />
        ),
      )}
    </div>
  );
}
function NiyamVoice() {
  const [session, dispatch] = useReducer(sessionReducer, undefined, freshSession);
  const [language, setLanguage] = useState<Language>("en");
  const [silent, setSilent] = useState(false);
  const [textOpen, setTextOpen] = useState(false);
  const [sourcesOpen, setSourcesOpen] = useState(false);
  const [input, setInput] = useState("");
  const [, setFailures] = useState(0);
  const [error, setError] = useState("");
  const [familyDraft, setFamilyDraft] = useState(copy.en.familyDraft);
  const [isDemo, setIsDemo] = useState(false);
  const [copied, setCopied] = useState(false);
  const [copyError, setCopyError] = useState(false);
  const cardRef = useRef<HTMLElement>(null);
  const sourcesRef = useRef<HTMLElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const lastStep = useRef(session.step);
  const t = copy[language];
  const risk = severity(session);
  const fields = captureFields(session);
  const activeField = fields[session.field];
  const summary = useMemo(() => reportSummary(session, language), [session, language]);
  const activeTab: StepTab =
    session.step === "start" || session.step === "verify"
      ? 0
      : session.step === "guidance" || session.step === "safety"
        ? 1
        : session.step === "family"
          ? 2
          : 3;
  const onTranscript = useCallback(
    (text: string) => {
      setError("");
      setFailures(0);
      setInput("");
      if (session.step === "family" && !physicalThreat(text)) setFamilyDraft(text);
      dispatch({ type: "input", text });
    },
    [session.step],
  );
  const onFailure = useCallback(
    (kind: "unsupported" | "permission" | "recognition" | "audio") => {
      setError(
        kind === "permission"
          ? t.permissionError
          : kind === "unsupported"
            ? t.unsupported
            : kind === "audio"
              ? t.speakError
              : t.speechError,
      );
      if (kind !== "audio") {
        setFailures((previous) => {
          const next = previous + 1;
          if (next >= 2 || kind === "unsupported" || kind === "permission") setTextOpen(true);
          return next;
        });
      }
    },
    [t],
  );
  const voice = useNiyamVoice(language, silent, onTranscript, onFailure);
  const { speak, stopAll, stopSpeaking, stopListening } = voice;
  const guidance = useMemo(() => {
    if (risk === "critical")
      return [
        session.answers[0] ? t.hangUp : "",
        session.answers[2] ? t.disconnect : "",
        session.answers[1] ? t.bank : "",
        t.preserve,
        t.file,
      ].filter(Boolean);
    if (risk === "protected")
      return [t.safe, session.category === "digital_arrest_or_fake_officer" ? t.arrest : ""].filter(
        Boolean,
      );
    return [t.caution];
  }, [risk, session.answers, session.category, t]);
  const prompt =
    session.step === "start"
      ? t.greeting
      : session.step === "verify"
        ? (t.questions[session.question] ?? "")
        : session.step === "guidance"
          ? guidance.join(" ")
          : session.step === "safety"
            ? t.physicalText
            : session.step === "capture" && activeField
              ? t.fieldPrompts[activeField]
              : session.step === "confirm"
                ? `${activeField === "caller" ? session.candidate.split("").join(", ") : session.candidate}. ${t.correct}`
                : session.step === "summary"
                  ? t.reassurance
                  : "";
  useEffect(() => {
    if (prompt) speak(prompt);
  }, [prompt, speak]);
  useEffect(() => {
    if (error === t.speechError) speak(t.speechError);
  }, [error, t, speak]);
  useEffect(() => {
    document.documentElement.lang = language;
  }, [language]);
  useEffect(() => {
    // Only scroll when a changed step is outside the visible working area.
    if (lastStep.current !== session.step) {
      const bounds = cardRef.current?.getBoundingClientRect();
      if (bounds && (bounds.top < 0 || bounds.top > window.innerHeight * 0.55))
        cardRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
      lastStep.current = session.step;
    }
    setCopied(false);
    setCopyError(false);
  }, [session.step]);

  const clear = () => {
    stopAll();
    dispatch({ type: "reset" });
    setLanguage("en");
    setSilent(false);
    setTextOpen(false);
    setSourcesOpen(false);
    setInput("");
    setFailures(0);
    setError("");
    setFamilyDraft(copy.en.familyDraft);
    setIsDemo(false);
    setCopied(false);
    setCopyError(false);
  };
  const changeLanguage = (next: Language) => {
    stopAll();
    setLanguage(next);
    setError("");
    setInput("");
    if (familyDraft === copy[language].familyDraft) setFamilyDraft(copy[next].familyDraft);
  };
  const playSample = (index: number) => {
    const sample = demos[index];
    if (!sample) return;
    stopAll();
    setError("");
    setInput("");
    setIsDemo(true);
    dispatch({ type: "input", text: sample.text });
  };
  const navigateTab = (tab: StepTab) => {
    stopAll();
    setError("");
    setInput("");
    dispatch({ type: "navigate", tab });
  };
  const toggleSourcesFromHeader = () => {
    const next = !sourcesOpen;
    setSourcesOpen(next);
    if (next) {
      requestAnimationFrame(() => {
        sourcesRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
      });
    }
  };
  const answer = (value: boolean) => {
    stopAll();
    setError("");
    setInput("");
    dispatch({ type: "answer", value });
  };
  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    if (!input.trim()) return;
    stopAll();
    onTranscript(input);
  };
  const copySummary = async () => {
    setCopyError(false);
    try {
      await navigator.clipboard.writeText(summary);
      setCopied(true);
    } catch {
      setCopyError(true);
    }
  };
  const currentVerifyAnswer =
    session.step === "verify" ? session.answers[session.question] : undefined;
  const yesNo = (
    <div className="mt-7 grid grid-cols-2 gap-3">
      <Button
        variant="choice"
        size="accessible"
        aria-pressed={currentVerifyAnswer === true}
        className={currentVerifyAnswer === true ? "border-accent bg-secondary/70" : undefined}
        onClick={() => answer(true)}
      >
        <Check className="text-accent" />
        {t.yes}
      </Button>
      <Button
        variant="choice"
        size="accessible"
        aria-pressed={currentVerifyAnswer === false}
        className={currentVerifyAnswer === false ? "border-accent bg-secondary/70" : undefined}
        onClick={() => answer(false)}
      >
        <X className="text-muted-foreground" />
        {t.no}
      </Button>
    </div>
  );
  const portal = (url: string, label: string) => (
    <Button
      asChild
      variant="link"
      className="h-auto justify-start p-0 text-sm whitespace-normal text-left"
    >
      <a href={url} target="_blank" rel="noopener noreferrer">
        {label}
        <ArrowUp className="rotate-45" />
      </a>
    </Button>
  );

  return (
    <main className="niyam-shell">
      <header>
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <ShieldMark />
            <div>
              <h1 className="text-[23px] font-semibold leading-tight">NiyamVoice</h1>
              <p className="mt-1 text-[11px] text-muted-foreground">{t.tagline}</p>
            </div>
          </div>
          <div className="flex items-center gap-1">
            <Button
              variant="ghost"
              size="sm"
              onClick={toggleSourcesFromHeader}
              aria-expanded={sourcesOpen}
              aria-controls="official-sources-panel"
              className="h-8 gap-1.5 px-2.5 text-[11px] text-muted-foreground hover:bg-secondary"
            >
              <BookOpen className="size-3.5" />
              <span>{t.sourcesButton}</span>
            </Button>
            <Button
              variant="ghost"
              size="icon"
              onClick={clear}
              title={t.clear}
              aria-label={t.clear}
              className="text-muted-foreground hover:bg-secondary"
            >
              <RotateCcw className="size-4" />
            </Button>
          </div>
        </div>
        <p className="mt-4 text-[10px] leading-relaxed text-muted-foreground">
          {t.disclaimer} <span className="whitespace-nowrap">{t.nothingSaved}</span>
        </p>
        <div className="mt-4 flex items-center justify-between gap-2">
          <div
            className="inline-flex rounded-md border border-border bg-secondary p-1"
            role="group"
            aria-label="Language"
          >
            {(["en", "hi", "te"] as const).map((lang) => (
              <Button
                key={lang}
                variant="language"
                size="sm"
                className="h-7 min-w-10 px-2 text-[11px]"
                aria-pressed={language === lang}
                onClick={() => changeLanguage(lang)}
                aria-label={lang === "en" ? "English" : lang === "hi" ? "हिन्दी" : "తెలుగు"}
              >
                {lang.toUpperCase()}
              </Button>
            ))}
          </div>
          <Button
            variant="ghost"
            size="sm"
            className="gap-1.5 px-0 text-[11px] text-muted-foreground hover:bg-secondary"
            aria-pressed={silent}
            onClick={() => setSilent((value) => !value)}
          >
            {silent ? <VolumeX /> : <Volume2 />}
            {silent ? t.silent : t.sound}
          </Button>
        </div>
      </header>

      <section aria-label={t.cyberSub} className="mt-6">
        <Button asChild variant="emergency" size="accessible" className="w-full gap-3">
          <a href="tel:1930">
            <Phone className="size-[18px]" />
            <span className="font-semibold">{t.cyber}</span>
            <span className="text-xs opacity-85">{t.cyberSub}</span>
            <ArrowUp className="ml-auto rotate-45 opacity-75" />
          </a>
        </Button>
        <div className="mt-3 flex flex-wrap items-center justify-center gap-x-3 gap-y-2 text-[10px] text-muted-foreground">
          <a
            className="underline-offset-4 hover:underline"
            href="https://cybercrime.gov.in"
            target="_blank"
            rel="noopener noreferrer"
          >
            cybercrime.gov.in <span aria-hidden="true">↗</span>
          </a>
          <span aria-hidden="true" className="h-3 border-l border-border" />
          <a
            className="underline-offset-4 hover:underline"
            href="https://sancharsaathi.gov.in"
            target="_blank"
            rel="noopener noreferrer"
          >
            {t.reportAttempt} <span aria-hidden="true">↗</span>
          </a>
        </div>
        <a
          href="tel:112"
          className="mt-2.5 flex items-center justify-center gap-1.5 text-[10px] text-muted-foreground underline-offset-4 hover:underline"
        >
          <ShieldAlert className="size-3" />
          {t.danger}
          <ChevronRight className="size-3" />
        </a>
      </section>

      <nav className="category-scroll mt-6 mb-3" aria-label="Scam categories">
        {categoryOrder.map((category, index) => (
          <Button
            key={category}
            variant="category"
            size="sm"
            className="h-8 px-3 text-[10px]"
            disabled={session.step === "safety"}
            onClick={() => {
              stopAll();
              setIsDemo(false);
              setError("");
              setInput("");
              dispatch({ type: "category", category, label: t.categories[index] ?? "" });
            }}
          >
            {t.categories[index]}
          </Button>
        ))}
      </nav>

      <nav className="step-nav mb-3" aria-label="Step navigation">
        {t.stepTabs.map((label, index) => {
          const tab = index as StepTab;
          const isActive = activeTab === tab;
          return (
            <button
              key={label}
              type="button"
              className="step-tab"
              data-active={isActive}
              aria-current={isActive ? "step" : undefined}
              disabled={session.step === "safety"}
              onClick={() => navigateTab(tab)}
            >
              {label}
            </button>
          );
        })}
      </nav>

      <section ref={cardRef} className="guidance-card scroll-mt-5" aria-label="Current guidance">
        {isDemo && (
          <div className="status-banner safety-banner">
            <Play className="size-3" />
            {t.demoNotice}
          </div>
        )}
        <div className="heard-line flex items-start gap-2">
          <AudioLines className="mt-0.5 size-3.5 shrink-0" />
          <div>
            <span className="font-medium">{t.heard}: </span>
            {session.heard ? (
              <span className="text-foreground">{session.heard}</span>
            ) : (
              t.nothingHeard
            )}
          </div>
        </div>
        {session.step === "guidance" && (
          <div
            className={`status-banner ${risk === "protected" ? "protected-banner" : "safety-banner"}`}
          >
            {risk === "protected" ? (
              <ShieldCheck className="size-4 shrink-0" />
            ) : (
              <ShieldAlert className="size-4 shrink-0" />
            )}
            {risk === "critical" ? t.critical : risk === "protected" ? t.protected : t.unsure}
          </div>
        )}
        <div
          key={`${session.step}-${session.question}-${session.field}`}
          className="step-body step-enter"
          aria-live="polite"
        >
          {session.step === "start" && (
            <>
              <div className="calm-symbol">
                <AudioLines />
              </div>
              <h2 className="step-title whitespace-pre-line">{t.welcome}</h2>
              <p className="mt-3 text-[15px] leading-7 text-muted-foreground">{t.greeting}</p>
              <div className="mt-8 border-t border-border pt-5">
                <p className="mb-2 text-[9px] font-medium text-muted-foreground">{t.samples}</p>
                {demos.map((_, index) => (
                  <Button
                    key={index}
                    variant="sample"
                    className="sample-row gap-2 text-[12px]"
                    onClick={() => playSample(index)}
                  >
                    <span className="grid size-6 place-items-center rounded-full border border-border bg-background">
                      <Play className="size-2.5" />
                    </span>
                    <span>{t.sampleLabels[index]}</span>
                    <span className="ml-auto text-[9px] text-muted-foreground">
                      {t.sampleLanguages[index]}
                    </span>
                    <ChevronRight className="size-3 text-muted-foreground" />
                  </Button>
                ))}
              </div>
            </>
          )}
          {session.step === "verify" && (
            <>
              <div className="mb-6 flex items-center justify-between gap-2">
                <p className="text-[10px] font-medium text-muted-foreground">
                  {t.check} · {session.question + 1}/3
                </p>
                <StepProgress
                  current={session.question + 1}
                  total={3}
                  onSelect={(index) => {
                    stopAll();
                    setError("");
                    dispatch({ type: "question", index });
                  }}
                />
              </div>
              <div className="calm-symbol">
                <ShieldCheck />
              </div>
              <h2 className="step-title">{t.questions[session.question]}</h2>
              {session.invalid && (
                <p role="status" className="mt-3 text-sm text-caution-foreground">
                  {t.invalid}
                </p>
              )}
              {yesNo}
            </>
          )}
          {session.step === "guidance" && (
            <>
              <h2 className="step-title">
                {risk === "critical"
                  ? t.criticalTitle
                  : risk === "protected"
                    ? t.protectedTitle
                    : t.unsureTitle}
              </h2>
              <div className="mt-5 space-y-4">
                {guidance.map((line, i) => (
                  <p
                    key={i}
                    className={
                      line === t.preserve || line === t.file
                        ? "text-sm leading-6 text-muted-foreground"
                        : "guidance-text"
                    }
                  >
                    {line}
                  </p>
                ))}
              </div>
              <div className="mt-5">
                {risk === "protected"
                  ? portal("https://sancharsaathi.gov.in", t.chakshuLink)
                  : portal("https://cybercrime.gov.in", t.reportLink)}
              </div>
              <Button
                size="accessible"
                className="mt-7 w-full whitespace-normal"
                onClick={() => {
                  stopAll();
                  dispatch({ type: "report" });
                }}
              >
                <FileText />
                {t.prepare}
                <ArrowRight className="ml-auto" />
              </Button>
              <Button
                variant="ghost"
                className="mt-2 h-auto min-h-10 w-full whitespace-normal text-xs text-muted-foreground hover:bg-secondary"
                onClick={() => {
                  stopAll();
                  dispatch({ type: "family" });
                }}
              >
                <MessageCircle className="size-3.5" />
                {t.family}
              </Button>
            </>
          )}
          {session.step === "safety" && (
            <>
              <div className="calm-symbol">
                <ShieldAlert />
              </div>
              <h2 className="step-title">{t.physicalTitle}</h2>
              <p className="guidance-text mt-4">{t.physicalText}</p>
              <Button
                asChild
                variant="emergency"
                size="accessible"
                className="mt-7 w-full whitespace-normal"
              >
                <a href="tel:112">
                  <Phone />
                  {t.physicalCall}
                  <ArrowUp className="ml-auto rotate-45" />
                </a>
              </Button>
            </>
          )}
          {session.step === "family" && (
            <>
              <div className="calm-symbol">
                <MessageCircle />
              </div>
              <h2 className="step-title">{t.familyTitle}</h2>
              <label
                className="mt-5 block text-xs font-medium text-muted-foreground"
                htmlFor="family-draft"
              >
                {t.familyLabel}
              </label>
              <Textarea
                id="family-draft"
                className="mt-2 min-h-40 text-base leading-7"
                value={familyDraft}
                onChange={(event) => setFamilyDraft(event.target.value)}
              />
              <p className="mt-2 text-xs text-muted-foreground">{t.familyNote}</p>
              <Button
                asChild
                variant="choice"
                size="accessible"
                className="mt-5 w-full whitespace-normal"
              >
                <a
                  href={`https://wa.me/?text=${encodeURIComponent(familyDraft)}`}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  <MessageCircle />
                  {t.whatsapp}
                  <ArrowUp className="ml-auto rotate-45" />
                </a>
              </Button>
              <Button
                size="accessible"
                className="mt-4 w-full whitespace-normal"
                onClick={() => {
                  stopAll();
                  dispatch({ type: "report" });
                }}
              >
                {t.prepare}
                <ArrowRight className="ml-auto" />
              </Button>
            </>
          )}
          {session.step === "capture" && activeField && (
            <>
              <div className="mb-6 flex items-center justify-between gap-2">
                <p className="text-[10px] font-medium text-muted-foreground">
                  {t.captureLabel} · {session.field + 1}/{fields.length}
                </p>
                <StepProgress current={session.field + 1} total={fields.length} />
              </div>
              <div className="calm-symbol">
                <FileText />
              </div>
              <h2 className="step-title">{t.fieldPrompts[activeField]}</h2>
              <p className="mt-4 text-sm leading-6 text-muted-foreground">
                {t.fieldHints[activeField]}
              </p>
              <Button
                variant="link"
                className="mt-6 h-10 p-0 text-sm text-muted-foreground"
                onClick={() => {
                  stopAll();
                  setInput("");
                  dispatch({ type: "skip" });
                }}
              >
                {t.skip}
                <ChevronRight className="size-3" />
              </Button>
            </>
          )}
          {session.step === "confirm" && activeField && (
            <>
              <p className="mb-6 text-[10px] font-medium text-muted-foreground">{t.confirm}</p>
              <div className="calm-symbol">
                <CheckCheck />
              </div>
              <p className="text-xs text-muted-foreground">{t.fieldNames[activeField]}</p>
              <p className="mt-2 break-words text-xl leading-8 font-medium">{session.candidate}</p>
              <h2 className="step-title mt-6">{t.correct}</h2>
              {session.invalid && (
                <p role="status" className="mt-3 text-sm text-caution-foreground">
                  {t.invalid}
                </p>
              )}
              {yesNo}
            </>
          )}
          {session.step === "summary" && (
            <>
              <div className="calm-symbol">
                <BadgeCheck />
              </div>
              <h2 className="step-title">{t.summaryTitle}</h2>
              <p className="mt-3 text-sm leading-6 text-muted-foreground">{t.reportNote}</p>
              <div className="mt-5 border-y border-border py-4">
                <p className="report-text select-text" tabIndex={0}>
                  {summary}
                </p>
              </div>
              <div className="mt-5 flex flex-wrap gap-2">
                <Button
                  variant="choice"
                  size="accessible"
                  className="flex-1 whitespace-normal text-sm"
                  onClick={() => {
                    stopListening();
                    if (voice.speaking) stopSpeaking();
                    else speak(summary);
                  }}
                >
                  {voice.speaking ? <Square /> : <Volume2 />}
                  {t.read}
                </Button>
                <Button
                  size="accessible"
                  className="flex-1 whitespace-normal text-sm"
                  onClick={() => void copySummary()}
                >
                  {copied ? <Check /> : <Clipboard />}
                  {copied ? t.copied : t.copy}
                </Button>
              </div>
              {copyError && (
                <p role="status" className="mt-3 text-xs text-caution-foreground">
                  {t.copyFailed}
                </p>
              )}
              <p className="mt-6 text-[15px] leading-7 text-reassurance-foreground">
                {t.reassurance}
              </p>
              <div className="mt-4">
                {portal(
                  risk === "protected"
                    ? "https://sancharsaathi.gov.in"
                    : "https://cybercrime.gov.in",
                  risk === "protected" ? t.chakshuLink : t.reportLink,
                )}
              </div>
            </>
          )}
        </div>
      </section>

      <section ref={sourcesRef} className="sources-accordion mt-4" aria-label={t.sourcesTitle}>
        <button
          type="button"
          className="sources-trigger"
          aria-expanded={sourcesOpen}
          aria-controls="official-sources-panel"
          onClick={() => setSourcesOpen((prev) => !prev)}
        >
          <span>{t.sourcesTitle}</span>
          <ChevronDown
            className={`size-4 shrink-0 text-muted-foreground transition-transform duration-150 ${
              sourcesOpen ? "rotate-180" : ""
            }`}
          />
        </button>
        {sourcesOpen && (
          <div id="official-sources-panel" className="border-t border-border p-3.5 space-y-2.5">
            <p className="text-[11px] leading-5 text-muted-foreground">{t.sourcesRuleNote}</p>
            {t.sourcesCards.map((card) => (
              <div key={card.title} className="source-card">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="text-xs font-semibold text-foreground">{card.title}</h3>
                    <p className="mt-0.5 text-[10px] font-medium text-muted-foreground">
                      {card.authority}
                    </p>
                  </div>
                  <a
                    href={card.url}
                    target="_blank"
                    rel="noreferrer"
                    aria-label={card.cta}
                    className="inline-flex shrink-0 items-center gap-1 text-[11px] font-medium text-accent underline-offset-4 hover:underline"
                  >
                    <span>↗</span>
                  </a>
                </div>
                <p className="mt-1.5 text-[11px] leading-5 text-muted-foreground">
                  {card.summary}{" "}
                  {card.note && <span className="font-medium text-foreground">{card.note}</span>}
                </p>
                <div className="mt-2">
                  <a
                    href={card.url}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-[11px] font-medium text-foreground underline-offset-4 hover:underline"
                  >
                    {card.authority.split(" — ")[0]}
                    <span aria-hidden="true">↗</span>
                  </a>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      <footer className="voice-dock">
        {error && (
          <p role="status" className="mb-3 text-center text-xs leading-5 text-caution-foreground">
            {error}
          </p>
        )}
        {textOpen && (
          <form onSubmit={submit} className="mb-4 flex items-end gap-2">
            <label htmlFor="incident-input" className="sr-only">
              {t.inputLabel}
            </label>
            <Textarea
              ref={inputRef}
              id="incident-input"
              className="entry-textarea flex-1"
              placeholder={
                session.step === "capture" && activeField
                  ? t.fieldHints[activeField]
                  : t.textPlaceholder
              }
              value={input}
              onChange={(event) => setInput(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter" && !event.shiftKey) {
                  event.preventDefault();
                  if (input.trim()) {
                    stopAll();
                    onTranscript(input);
                  }
                }
              }}
            />
            <Button
              type="submit"
              size="accessible"
              className="w-13 shrink-0 px-0"
              aria-label={t.send}
              title={t.send}
              disabled={!input.trim()}
            >
              <ArrowUp className="size-5" />
            </Button>
          </form>
        )}
        <div
          className="level-meter"
          data-active={voice.listening}
          data-level={voice.level}
          aria-label={voice.listening ? t.listening : undefined}
        >
          {Array.from({ length: 27 }, (_, i) => (
            <span key={i} />
          ))}
        </div>
        <Button
          variant="voice"
          size="accessible"
          className="min-h-14 w-full gap-3 text-base"
          onClick={() => {
            setError("");
            if (voice.listening) voice.stopListening();
            else voice.startListening();
          }}
          aria-label={voice.listening ? t.stop : t.speak}
        >
          {voice.listening ? <Square className="size-4" /> : <Mic className="size-[19px]" />}
          {voice.listening ? t.listening : t.speak}
        </Button>
        <Button
          variant="ghost"
          className="mt-2 min-h-10 h-auto w-full gap-1.5 whitespace-normal text-[11px] text-muted-foreground hover:bg-secondary"
          onClick={() => {
            const next = !textOpen;
            setTextOpen(next);
            if (next) requestAnimationFrame(() => inputRef.current?.focus());
          }}
        >
          <MessageCircle className="size-3.5" />
          {textOpen ? t.textHide : t.textToggle}
        </Button>
        <div className="mt-1 flex items-center justify-center gap-1.5 text-[9px] text-muted-foreground">
          <span className="listening-dot" data-active={voice.listening} />
          {t.status}
          <LockKeyhole className="ml-1 size-2.5" />
        </div>
        <p className="mt-2 text-center text-[8px] leading-4 text-muted-foreground">
          {t.speechPrivacy}
        </p>
      </footer>
    </main>
  );
}
