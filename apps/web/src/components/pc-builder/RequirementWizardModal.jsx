import { useEffect, useRef, useState } from "react";
import { getAiBuilderQuestions } from "../../services/ai.service";

const SURVEY_VERSION = 11;

const POPULAR_PRESETS = [
  {
    id: "gaming",
    icon: "🎮",
    label: "Chơi game",
  },
  {
    id: "office",
    icon: "💼",
    label: "Học tập và văn phòng",
  },
  {
    id: "editing",
    icon: "🎬",
    label: "Chỉnh ảnh và dựng video",
  },
  {
    id: "ai",
    icon: "🤖",
    label: "Lập trình và chạy AI",
  }
];

const CUSTOM_EXAMPLES = [
  {
    chip: "🎮 Valorant + đồ họa nhẹ",
    prompt: "Chơi Valorant 144Hz và chỉnh ảnh Photoshop, làm đồ họa nhẹ"
  },
  {
    chip: "☕ Quán cà phê 2 màn hình",
    prompt: "Quản lý quán cà phê, dùng KiotViet và hai màn hình"
  },
  {
    chip: "🎬 Premiere 4K · 32GB DDR5",
    prompt: "Dựng video Premiere 4K, cần RAM DDR5 từ 32 GB, SSD 1 TB và để trống khe RAM"
  },
  {
    chip: "🤖 Code Docker + chạy AI",
    prompt: "Lập trình Docker, chạy mô hình AI cục bộ cần NVIDIA tối thiểu 16 GB VRAM"
  }
];

const TYPEWRITER_HINTS = [
  "Chơi Valorant 240Hz, thỉnh thoảng dựng video CapCut...",
  "Quản lý quán cà phê, dùng KiotViet và hai màn hình...",
  "Dựng Premiere 4K, cần RAM DDR5 32 GB và SSD 1 TB...",
  "Lập trình Docker, chạy AI cục bộ với GPU 16 GB VRAM..."
];

function getBudgetTierHint(value) {
  if (value <= 12000000) return "💼 Tối ưu cho văn phòng, học tập, quầy thu ngân & game nhẹ";
  if (value <= 22000000) return "🎮 Lý tưởng cho Esports 1080p mượt, đồ họa 2D & đa nhiệm";
  if (value <= 35000000) return "🚀 Mạnh mẽ cho Gaming 2K, dựng phim 4K & lập trình chuyên sâu";
  return "🔥 Cao cấp cho Workstation, Render 3D & chạy mô hình AI cục bộ";
}

function getPromptSignals(text) {
  const raw = String(text || "").toLowerCase();
  return {
    hasWorkload: /(game|valorant|cs2|lol|dota|gta|pubg|wukong|photoshop|premiere|blender|autocad|capcut|excel|word|kiotviet|quán|văn phòng|học|đồ họa|dựng|render|lập trình|code|docker|ai\b|kế toán|thu ngân)/i.test(raw),
    hasDisplay: /(1080p|1440p|2160p|2k|4k|full hd|màn hình|man hinh|hz|hdmi)/i.test(raw),
    hasHardware: /(ram|ddr4|ddr5|ssd|nvme|vram|gb|tb|khe|nvidia|rtx|ryzen|intel|core)/i.test(raw)
  };
}

const BUDGET_PRESETS = [
  { label: "10 Triệu", value: 10000000 },
  { label: "15 Triệu", value: 15000000 },
  { label: "20 Triệu", value: 20000000 },
  { label: "25 Triệu", value: 25000000 },
  { label: "35 Triệu", value: 35000000 },
  { label: "50 Triệu", value: 50000000 }
];

export function RequirementWizardModal({ isOpen, ...props }) {
  return isOpen ? <RequirementWizard {...props} /> : null;
}

function answerLabels(questions, answers) {
  return Object.fromEntries(questions.filter(q => {
    const val = answers[q.id];
    return Array.isArray(val) ? val.length > 0 : val != null;
  }).map(q => {
    const val = answers[q.id];
    if (Array.isArray(val)) {
      const labels = val.map(v => q.options?.find(opt => opt.value === v)?.label || v);
      return [q.label || q.id, labels.join(", ")];
    }
    return [q.label || q.id, q.options?.find(opt => opt.value === val)?.label || val];
  }));
}

function surveyContext(questions, answers) {
  return Object.fromEntries(questions.filter(q => {
    const val = answers[q.id];
    return Array.isArray(val) ? val.length > 0 : val != null;
  }).map(q => {
    const val = answers[q.id];
    if (Array.isArray(val)) {
      return [q.id, {
        topic: q.topic || q.id,
        question: q.label,
        value: val,
        answer: val.map(v => q.options?.find(option => option.value === v)?.label || v)
      }];
    }
    return [q.id, {
      topic: q.topic || q.id,
      question: q.label,
      value: val,
      answer: q.options?.find(option => option.value === val)?.label || val
    }];
  }));
}

function readResolution(...values) {
  for (const value of values) {
    const match = String(value || "").match(/\b(2160p|4k|1440p|2k|1080p|full hd)\b/i)?.[0].toLowerCase();
    if (match) return /2160p|4k/.test(match) ? "4k" : /1440p|2k/.test(match) ? "2k" : "1080p";
  }
  return "1080p";
}

function RequirementWizard({ suggestionForm, onClose, onSubmitProfile }) {
  const initialPurpose = suggestionForm?.customPrompt || suggestionForm?.purpose || "gaming";
  const preset = suggestionForm?.survey?.inputMode === "custom" ? null :
    POPULAR_PRESETS.find(item => [item.id, item.label].includes(initialPurpose) ||
      (suggestionForm?.survey && suggestionForm.purpose === item.id));
  const [presetId, setPresetId] = useState(preset?.id || "");
  const [custom, setCustom] = useState(preset ? "" : initialPurpose);
  const [budget, setBudget] = useState(Math.max(6000000, Math.min(80000000, Number(suggestionForm?.budget) || 20000000)));
  const [round, setRound] = useState(0);
  const [index, setIndex] = useState(0);
  const survey = suggestionForm?.survey?.version === SURVEY_VERSION ? suggestionForm.survey : null;
  const [questions, setQuestions] = useState(survey?.questions || [[], []]);
  const [answers, setAnswers] = useState(survey?.answers || [{}, {}]);
  const [sources, setSources] = useState(survey?.sources || []);
  const [domain, setDomain] = useState(survey?.domain);
  const [needProfile, setNeedProfile] = useState(survey?.needProfile || null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [hintIdx, setHintIdx] = useState(0);
  const [typedLen, setTypedLen] = useState(0);
  const [isDeletingHint, setIsDeletingHint] = useState(false);
  const [textareaFocused, setTextareaFocused] = useState(false);
  const dialog = useRef(null);
  const textareaRef = useRef(null);
  const mounted = useRef(false);
  const requestIdRef = useRef(0);
  const purpose = POPULAR_PRESETS.find(item => item.id === presetId)?.label || custom;
  const list = questions[round - 1] || [];
  const question = list[index];
  const signals = getPromptSignals(custom);

  // Hiệu ứng gõ chữ gợi ý động khi người dùng chọn "Tự mô tả nhu cầu" và ô đang trống
  useEffect(() => {
    if (round !== 0 || presetId || custom.trim()) return undefined;
    const currentText = TYPEWRITER_HINTS[hintIdx % TYPEWRITER_HINTS.length];
    let delay = isDeletingHint ? 22 : 42;
    if (!isDeletingHint && typedLen >= currentText.length) {
      delay = 1800;
    } else if (isDeletingHint && typedLen <= 0) {
      delay = 320;
    }
    const timer = window.setTimeout(() => {
      if (!isDeletingHint && typedLen >= currentText.length) {
        setIsDeletingHint(true);
      } else if (isDeletingHint && typedLen <= 0) {
        setIsDeletingHint(false);
        setHintIdx(prev => (prev + 1) % TYPEWRITER_HINTS.length);
      } else {
        setTypedLen(prev => prev + (isDeletingHint ? -1 : 1));
      }
    }, delay);
    return () => window.clearTimeout(timer);
  }, [round, presetId, custom, hintIdx, typedLen, isDeletingHint]);

  const animatedPlaceholder = `Ví dụ: ${TYPEWRITER_HINTS[hintIdx % TYPEWRITER_HINTS.length].slice(0, typedLen)}`;

  useEffect(() => {
    mounted.current = true;
    const element = dialog.current;
    element.showModal();
    return () => {
      mounted.current = false;
      requestIdRef.current += 1;
      element.close();
    };
  }, []);

  function stableAnswersKey(ansObj) {
    const entries = Object.keys(ansObj || {}).sort().map(k => [k, ansObj[k]]);
    return JSON.stringify(entries);
  }

  function finish() {
    const [first, second] = answers;
    const merged = { ...first, ...answerLabels(questions[0], first), ...second, ...answerLabels(questions[1], second) };
    const surveyAnswers = { ...surveyContext(questions[0], first), ...surveyContext(questions[1], second) };
    const displayAnswer = Object.values(surveyAnswers).find(answer => ["monitor_resolution", "target_resolution", "screen_resolution", "resolution"].includes(answer.topic));
    const style = String(merged.case_style || merged.dev_case || merged.editing_case || merged.general_case || merged.aesthetic || merged.aesthetic_style || "").toLowerCase();
    onClose();
    onSubmitProfile({
      purpose: presetId || purpose, customPrompt: purpose, budget,
      resolution: readResolution(purpose, displayAnswer?.answer),
      surveyAnswers, surveyDomain: domain, needProfile,
      aesthetic: /white|trắng/.test(style) ? "white" : /aquarium|bể cá|kính/.test(style) ? "fish_tank" : /black|đen/.test(style) ? "black" : "auto",
      surveyPreferences: Object.values({ ...answerLabels(questions[0], first), ...answerLabels(questions[1], second) }),
      engineType: "ai", preference: "value", step1Answers: first, step2Answers: second, answers: merged,
      survey: { version: SURVEY_VERSION, inputMode: presetId ? "preset" : "custom", questions, answers, sources, domain, needProfile, purpose, budget, secondKey }
    });
  }

  const [surveyKey, setSurveyKey] = useState(() => JSON.stringify([survey?.inputMode, survey?.purpose, survey?.budget]));
  const [secondKey, setSecondKey] = useState(() => survey?.secondKey || "");

  async function loadRound(nextRound) {
    setError("");
    const key = JSON.stringify([presetId ? "preset" : "custom", purpose, budget]);
    const firstKey = stableAnswersKey(answers[0]);
    if (key !== surveyKey && nextRound === 1) {
      setNeedProfile(null);
      setQuestions([[], []]);
      setAnswers([{}, {}]);
      setSources([]);
      setSecondKey("");
    }
    if ((presetId || nextRound === 2) && key === surveyKey && questions[nextRound - 1].length &&
        sources[nextRound - 1] === "llm" && (nextRound === 1 || secondKey === firstKey)) {
      setRound(nextRound);
      setIndex(0);
      return;
    }
    const reqId = ++requestIdRef.current;
    setBusy(true);
    try {
      const profileForCall = key === surveyKey ? needProfile : null;
      const response = await getAiBuilderQuestions(
        purpose,
        nextRound,
        budget,
        nextRound === 2 ? surveyContext(questions[0], answers[0]) : null,
        !presetId,
        nextRound === 2 ? domain : undefined,
        profileForCall
      );
      if (!mounted.current || requestIdRef.current !== reqId) return;
      const data = response?.data || response;
      if (data?.need_profile) {
        setNeedProfile(data.need_profile);
      }
      if (data?.is_valid === false) throw new Error(data.error || "Vui lòng mô tả lại nhu cầu sử dụng PC.");
      if (!data?.questions?.length) {
        throw new Error("Chưa có câu hỏi phù hợp. Hãy mô tả rõ hơn nhu cầu sử dụng.");
      }
      setSurveyKey(key);
      setDomain(data.domain);
      setSources(prev => nextRound === 1 ? [data.source] : [prev[0], data.source]);
      if (nextRound === 2) setSecondKey(firstKey);
      setQuestions(nextRound === 1 ? [data.questions, []] : [questions[0], data.questions]);
      setAnswers(nextRound === 1 ? [{}, {}] : [answers[0], {}]);
      setIndex(0);
      setRound(nextRound);
    } catch (err) {
      if (mounted.current && requestIdRef.current === reqId) {
        setError(["ECONNABORTED", "ETIMEDOUT"].includes(err.code)
          ? "AI phản hồi quá lâu. Bạn có thể thử lại vòng này."
          : err.response?.data?.message || err.message || "Chưa tải được câu hỏi. Vui lòng thử lại.");
      }
    } finally {
      if (mounted.current && requestIdRef.current === reqId) setBusy(false);
    }
  }

  function next() {
    if (!round) return loadRound(1);
    if (index + 1 < list.length) return setIndex(index + 1);
    if (round === 1) return loadRound(2);
    finish();
  }

  function previous() {
    setError("");
    if (index > 0) return setIndex(index - 1);
    setRound(round - 1);
    setIndex(round === 2 ? questions[0].length - 1 : 0);
  }

  return (
    <dialog className={round ? "builder-wizard" : "builder-wizard builder-wizard--intro"} ref={dialog} aria-labelledby="wizard-heading"
      onCancel={event => { event.preventDefault(); onClose(); }}>
      <header>
        <div>
          {round > 0 && <small>{round === 1 ? "Khảo sát nhu cầu" : "Thói quen sử dụng"}</small>}
          <h2 id="wizard-heading">{round ? `Vòng ${round} · Câu ${index + 1} / ${list.length}` : "Nhu cầu và ngân sách"}</h2>
        </div>
        <button type="button" aria-label="Đóng khảo sát" onClick={onClose}>×</button>
      </header>
      <div className="builder-wizard__body">
        {!round ? <>
          <fieldset disabled={busy}>
            <legend>Bạn dùng PC để làm gì?</legend>
            <div className="builder-wizard__choices">
              {POPULAR_PRESETS.map(item => <label key={item.id}>
                <input type="radio" name="wizard-purpose" value={item.id} checked={presetId === item.id} onChange={() => { setPresetId(item.id); setError(""); }} />
                <span className="builder-wizard__choice-icon" aria-hidden="true">{item.icon}</span>
                {item.label}
              </label>)}
              <label>
                <input type="radio" name="wizard-purpose" value="custom" checked={!presetId} onChange={() => { setPresetId(""); setError(""); window.setTimeout(() => textareaRef.current?.focus(), 40); }} />
                <span className="builder-wizard__choice-icon" aria-hidden="true">✨</span>
                Tự mô tả nhu cầu
              </label>
            </div>
            {!presetId && (
              <div className={`builder-wizard__custom-box${textareaFocused ? " is-focused" : ""}${error ? " has-error" : ""}`}>
                <div className="builder-wizard__guide-head">
                  <span className="builder-wizard__guide-badge">✨ Mẹo nhập để AI tư vấn sát nhất</span>
                  <div className="builder-wizard__signals" aria-hidden="true">
                    <span className={signals.hasWorkload ? "is-done" : ""}>{signals.hasWorkload ? "✓" : "•"} Game / Phần mềm</span>
                    <span className={signals.hasDisplay ? "is-done" : ""}>{signals.hasDisplay ? "✓" : "•"} Màn hình</span>
                    <span className={signals.hasHardware ? "is-done" : ""}>{signals.hasHardware ? "✓" : "•"} RAM / SSD</span>
                  </div>
                </div>
                <div className="builder-wizard__textarea-wrap">
                  <textarea
                    ref={textareaRef}
                    aria-label="Mô tả nhu cầu"
                    value={custom}
                    rows={3}
                    placeholder={animatedPlaceholder}
                    onFocus={() => setTextareaFocused(true)}
                    onBlur={() => setTextareaFocused(false)}
                    onChange={event => { setCustom(event.target.value); if (error) setError(""); }}
                  />
                  {custom.trim() && (
                    <button
                      type="button"
                      className="builder-wizard__clear-text"
                      aria-label="Xóa mô tả"
                      onClick={() => { setCustom(""); setError(""); textareaRef.current?.focus(); }}
                    >
                      ×
                    </button>
                  )}
                </div>
                <div className="builder-wizard__examples">
                  <span className="builder-wizard__examples-label">Gợi ý nhanh (bấm để điền thử):</span>
                  <div className="builder-wizard__example-chips">
                    {CUSTOM_EXAMPLES.map(sample => (
                      <button
                        key={sample.chip}
                        type="button"
                        className="builder-wizard__example-chip"
                        onClick={() => {
                          setCustom(sample.prompt);
                          setError("");
                          textareaRef.current?.focus();
                        }}
                      >
                        {sample.chip}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </fieldset>
          <div className="builder-wizard__budget"><fieldset disabled={busy}>
            <legend>Ngân sách dự kiến</legend>
            <output htmlFor="wizard-budget">{budget.toLocaleString("vi-VN")} ₫</output>
            <p className="builder-wizard__tier-hint">{getBudgetTierHint(budget)}</p>
            <input id="wizard-budget" aria-label="Ngân sách dự kiến" type="range" min={6000000} max={80000000} step={500000}
              value={budget} aria-valuetext={budget.toLocaleString("vi-VN") + " đồng"} onChange={event => setBudget(Number(event.target.value))} />
            <div className="builder-wizard__limits" aria-hidden="true"><span>6 triệu</span><span>80 triệu</span></div>
            <div className="builder-wizard__budgets">{BUDGET_PRESETS.map(item => <button key={item.value} type="button"
              aria-pressed={budget === item.value} onClick={() => setBudget(item.value)}>{item.label}</button>)}</div>
          </fieldset></div>
        </> : <fieldset disabled={busy}>
          <legend>{question?.label}</legend>
          {question?.type === "multi_select" && (
            <p className="builder-wizard__multi-hint" style={{ fontSize: "13px", color: "#475569", margin: "0 0 10px" }}>
              Có thể chọn nhiều đáp án
            </p>
          )}
          {question?.options?.map(option => {
            const isMulti = question.type === "multi_select";
            const currentVal = answers[round - 1]?.[question.id];
            const selectedArr = Array.isArray(currentVal) ? currentVal : [];
            const checked = isMulti ? selectedArr.includes(option.value) : currentVal === option.value;
            const exclusiveSet = new Set(question.exclusive_values || ["none", "unknown", "unsure"]);

            const handleOptionChange = () => {
              if (!isMulti) {
                setAnswers(prev => prev.map((entry, i) => i === round - 1 ? { ...entry, [question.id]: option.value } : entry));
                return;
              }
              const isExclusive = exclusiveSet.has(option.value);
              let nextArr;
              if (checked) {
                nextArr = selectedArr.filter(v => v !== option.value);
              } else if (isExclusive) {
                nextArr = [option.value];
              } else {
                nextArr = [...selectedArr.filter(v => !exclusiveSet.has(v)), option.value];
              }
              setAnswers(prev => prev.map((entry, i) => i === round - 1 ? { ...entry, [question.id]: nextArr } : entry));
            };

            return (
              <label className="builder-wizard__option" key={option.value}>
                <input
                  type={isMulti ? "checkbox" : "radio"}
                  name={isMulti ? `wizard-answer-${question.id}` : "wizard-answer"}
                  checked={checked}
                  onChange={handleOptionChange}
                />
                <span><strong>{option.label}</strong>{option.desc && <small>{option.desc}</small>}</span>
              </label>
            );
          })}
        </fieldset>}
        {error && <p role="alert" className="builder-wizard__alert">{error}</p>}
      </div>
      <footer>
        {round > 0 && <button type="button" disabled={busy} onClick={previous}>Quay lại</button>}
        <button
          type="button"
          className="builder-wizard__next"
          disabled={
            busy ||
            !purpose.trim() ||
            (question && question.required !== false && (
              question.type === "multi_select"
                ? !Array.isArray(answers[round - 1]?.[question.id]) || answers[round - 1][question.id].length === 0
                : answers[round - 1]?.[question.id] == null
            ))
          }
          onClick={next}
        >
          {busy ? "Đang chuẩn bị câu hỏi…" : !round ? "Tiếp tục làm rõ nhu cầu" : round === 2 && index + 1 === list.length ? "Tạo cấu hình đề xuất" : "Tiếp tục"}
        </button>
      </footer>
    </dialog>
  );
}

export default RequirementWizardModal;
