import { useEffect, useState } from 'react';
import { browserStorage } from '../guide-import/draft';
import { buildGuideSection } from '../guide-import/guide-request';
import { PLAN_FORMAT_PROMPT } from '../plan-import/format-prompt';
import {
  buildTravelBrief,
  COMPANION_OPTIONS,
  INTEREST_OPTIONS,
  PACE_OPTIONS,
  STAY_PRIORITY_OPTIONS,
  STAY_TYPE_OPTIONS,
  TRANSPORT_OPTIONS,
  travelBriefProblem,
  VISIT_OPTIONS,
  type TravelAnswers,
} from '../plan-import/travel-brief';
import {
  applyLastAnswers,
  applyPreset,
  clearLastAnswers,
  loadLastAnswers,
  saveLastAnswers,
  STYLE_PRESETS,
  type LastAnswers,
} from '../plan-import/prep-helpers';
import { ActionMenu } from './ActionMenu';
import { autoPhotosEnabled, photoSearchAvailable, setAutoPhotos } from './photo-batch';
import { GuidePanel } from './GuidePanel';
import { PlanPastePanel, type CreatedTripStage, type ExistingTrip } from './PlanPaste';
import type { ContentRepository } from '../storage/content-repository';
import { readAiFlowStep, usePrepState, writeAiFlowStep, type AiFlowStep } from './prep-state';
import { HelpNote, Modal } from './ui';

type SingleProps = {
  label: string;
  options: readonly string[];
  value: string | undefined;
  onChange: (value: string | undefined) => void;
};

/** 단일 선택 칩. 기본으로 골라진 값은 없고, 다시 누르면 선택이 풀린다. */
function SingleChips({ label, options, value, onChange }: SingleProps) {
  return (
    <fieldset className="chip-group">
      <legend>{label}</legend>
      {options.map((option) => (
        <button
          type="button"
          key={option}
          aria-pressed={value === option}
          className={value === option ? 'primary' : undefined}
          onClick={() => onChange(value === option ? undefined : option)}
        >
          {option}
        </button>
      ))}
    </fieldset>
  );
}

type MultiProps = {
  label: string;
  options: readonly string[];
  value: string[];
  onChange: (value: string[]) => void;
};

function MultiChips({ label, options, value, onChange }: MultiProps) {
  function toggle(option: string) {
    onChange(value.includes(option) ? value.filter((item) => item !== option) : [...value, option]);
  }
  return (
    <fieldset className="chip-group">
      <legend>{label}</legend>
      {options.map((option) => (
        <button
          type="button"
          key={option}
          aria-pressed={value.includes(option)}
          className={value.includes(option) ? 'primary' : undefined}
          onClick={() => toggle(option)}
        >
          {option}
        </button>
      ))}
    </fieldset>
  );
}

async function copyText(text: string) {
  await navigator.clipboard.writeText(text);
}

export function PlanBriefDialog({
  repo,
  existing = [],
  initialStep,
  onClose,
  onSaved,
}: {
  repo: ContentRepository;
  existing?: ExistingTrip[];
  initialStep?: 1 | 3;
  onClose: () => void;
  onSaved?: (tripId: string, resultText: string) => void;
}) {
  const { prep, setPrep, discard, saveFailed, discardedNotice } = usePrepState();
  const answers = prep.answers;
  const [step, setStep] = useState<AiFlowStep>(() => initialStep ?? readAiFlowStep(location.search));
  const [created, setCreated] = useState<CreatedTripStage | null>(null);
  const [status, setStatus] = useState('');
  const [fallbackText, setFallbackText] = useState('');
  const [lastAnswers, setLastAnswers] = useState<LastAnswers | undefined>(() => loadLastAnswers(browserStorage()));
  const [fillNote, setFillNote] = useState('');
  const problem = travelBriefProblem(answers);
  const [photoSearch, setPhotoSearch] = useState(false);
  const [autoPhotos, setAutoPhotosState] = useState(autoPhotosEnabled);
  useEffect(() => {
    void photoSearchAvailable().then(setPhotoSearch);
  }, []);
  const guideSection = prep.guide ? buildGuideSection(prep.guide.items, prep.selections) : '';
  const brief = buildTravelBrief(answers, { guideSection });

  function update(patch: Partial<TravelAnswers>) {
    setPrep({ ...prep, answers: { ...answers, ...patch } });
    setStatus('');
    setFallbackText('');
  }

  function fillWithPreset(preset: (typeof STYLE_PRESETS)[number]) {
    setPrep({ ...prep, answers: applyPreset(answers, preset) });
    setStatus('');
    setFallbackText('');
    setFillNote(
      `"${preset.label}"로 관심사·속도${preset.visit ? '·방문 경험' : ''}을 바꿨습니다. 그대로 고칠 수 있습니다.`,
    );
  }

  function loadLast() {
    if (!lastAnswers) {
      return;
    }
    setPrep({ ...prep, answers: applyLastAnswers(answers, lastAnswers) });
    setStatus('');
    setFallbackText('');
    setFillNote('지난번 답을 불러왔습니다(여행지·날짜는 그대로).');
  }

  function forgetLast() {
    clearLastAnswers(browserStorage());
    setLastAnswers(undefined);
    setFillNote('지난번 답을 지웠습니다.');
  }

  /** 요청서를 복사하거나 저장할 때, 여행마다 달라지지 않는 답을 "지난번 답"으로 남긴다. */
  function rememberAnswers() {
    if (saveLastAnswers(browserStorage(), answers)) {
      setLastAnswers(loadLastAnswers(browserStorage()));
    }
  }

  async function copy(text: string, doneMessage: string): Promise<boolean> {
    try {
      await copyText(text);
      setFallbackText('');
      setStatus(doneMessage);
      return true;
    } catch {
      setFallbackText(text);
      setStatus('자동 복사가 막혀 있습니다. 아래 글을 길게 눌러 직접 복사하세요.');
      return false;
    }
  }

  return (
    <Modal
      title={created ? '장소 단계' : 'AI로 계획 만들기'}
      onClose={() => (created && onSaved ? onSaved(created.tripId, created.resultText) : onClose())}
    >
      {!created ? (
        <nav className="ai-step-nav" aria-label="AI 계획 단계">
          <button type="button" aria-current={step === 1 ? 'step' : undefined} onClick={() => setStep(1)}>
            1 요청서
          </button>
          <button type="button" aria-current={step === 2 ? 'step' : undefined} onClick={() => setStep(2)}>
            2 챗봇
          </button>
          <button type="button" aria-current={step === 3 ? 'step' : undefined} onClick={() => setStep(3)}>
            3 붙여넣기
          </button>
          <button
            type="button"
            aria-current={step === 4 ? 'step' : undefined}
            disabled={step !== 4}
            onClick={() => setStep(4)}
          >
            4 미리보기
          </button>
        </nav>
      ) : null}
      {step === 1 ? (
        <>
          <div className="brief-notice-row">
            <div className="brief-notice">
              <p className="muted" data-testid="draft-notice">
                요청서는 복사만 합니다. 챗봇에 붙여 넣은 내용은 그 서비스로 보내집니다.
              </p>
              <HelpNote label="자세히">
                모두 선택 사항입니다. 답하지 않은 것은 요청서에 넣지 않습니다. 요청서를 복사해 챗봇에 붙여 넣고
                대화하세요. 준비 초안(답·가이드·고른 것)은 다른 기기로 옮겨지지 않습니다. 요청서를 복사하면
                관심사·속도·예산·동행·인원·이동·숙소 답을 &quot;지난번 답&quot;으로 이 기기에 남깁니다(여행지·날짜·방문
                경험·메모는 남기지 않음). 지난번 답도 백업에 들어가지 않습니다.
              </HelpNote>
            </div>
            <ActionMenu
              label="요청서 추가 도구"
              icon="more"
              actions={[
                {
                  label: '양식 안내문만 복사',
                  onSelect: () => {
                    void copy(PLAN_FORMAT_PROMPT, '양식 안내문만 복사했습니다.');
                  },
                },
                {
                  label: '준비 초안 지우기',
                  onSelect: () => {
                    discard();
                    writeAiFlowStep(location.search, 1);
                    setStatus('준비 초안을 지웠습니다.');
                  },
                },
              ]}
            />
          </div>
          {discardedNotice ? <p role="status">{discardedNotice}</p> : null}
          {saveFailed ? (
            <p role="alert" className="error">
              이 기기에 저장하지 못했습니다(용량 또는 차단). 이 화면을 닫으면 사라집니다.
            </p>
          ) : null}
          <label>
            여행지 (여러 곳은 쉼표로)
            <input
              value={answers.destination ?? ''}
              onChange={(event) => update({ destination: event.target.value })}
            />
          </label>
          <div className="preset-strip">
            <div className="button-row preset-row" role="group" aria-label="한 번에 채우기">
              <span className="muted">빠른 설정</span>
              {STYLE_PRESETS.map((preset) => (
                <button type="button" key={preset.id} onClick={() => fillWithPreset(preset)}>
                  {preset.label}
                </button>
              ))}
            </div>
            {lastAnswers ? (
              <div className="button-row preset-row">
                <button type="button" onClick={loadLast}>
                  지난번 답 불러오기
                </button>
                <button type="button" onClick={forgetLast}>
                  지난번 답 지우기
                </button>
              </div>
            ) : null}
          </div>
          {fillNote ? (
            <p role="status" data-testid="fill-note">
              {fillNote}
            </p>
          ) : null}
          <div className="date-row">
            <label>
              시작 날짜
              <input
                type="date"
                value={answers.startDate ?? ''}
                onChange={(event) => update({ startDate: event.target.value })}
              />
            </label>
            <label>
              종료 날짜
              <input
                type="date"
                value={answers.endDate ?? ''}
                onChange={(event) => update({ endDate: event.target.value })}
              />
            </label>
          </div>
          {problem ? (
            <p role="alert" className="error">
              {problem}
            </p>
          ) : null}
          <MultiChips
            label="중요한 것"
            options={INTEREST_OPTIONS}
            value={answers.interests ?? []}
            onChange={(interests) => update({ interests })}
          />
          <SingleChips label="속도" options={PACE_OPTIONS} value={answers.pace} onChange={(pace) => update({ pace })} />
          <label>
            예산
            <input value={answers.budget ?? ''} onChange={(event) => update({ budget: event.target.value })} />
          </label>
          <details>
            <summary>상세 설정</summary>
            <SingleChips
              label="동행"
              options={COMPANION_OPTIONS}
              value={answers.companion}
              onChange={(companion) => update({ companion })}
            />
            <label>
              인원
              <input
                type="number"
                min={1}
                value={answers.headcount ?? ''}
                onChange={(event) => update({ headcount: event.target.value ? Number(event.target.value) : undefined })}
              />
            </label>
            <SingleChips
              label="방문 경험"
              options={VISIT_OPTIONS}
              value={answers.visit}
              onChange={(visit) => update({ visit })}
            />
            <SingleChips
              label="이동"
              options={TRANSPORT_OPTIONS}
              value={answers.transport}
              onChange={(transport) => update({ transport })}
            />
            <MultiChips
              label="숙소 유형"
              options={STAY_TYPE_OPTIONS}
              value={answers.stayTypes ?? []}
              onChange={(stayTypes) => update({ stayTypes })}
            />
            <MultiChips
              label="숙소에서 중요한 것"
              options={STAY_PRIORITY_OPTIONS}
              value={answers.stayPriorities ?? []}
              onChange={(stayPriorities) => update({ stayPriorities })}
            />
            <label>
              꼭 고려할 것·바라는 점
              <textarea
                rows={3}
                value={answers.notes ?? ''}
                onChange={(event) => update({ notes: event.target.value })}
              />
            </label>
          </details>
          <GuidePanel
            repo={repo}
            prep={prep}
            onChange={setPrep}
            copy={copy}
            collapsedByDefault
            summaryLabel="선택: 목적지 가이드 받기"
          />
          <h3 id="brief-preview-heading" tabIndex={-1}>
            요청서 미리보기
          </h3>
          <textarea readOnly rows={10} aria-label="요청서 미리보기" value={brief} />
          <div className="dialog-footer">
            {status ? <p role="status">{status}</p> : null}
            {fallbackText ? <textarea readOnly rows={4} aria-label="복사할 글" value={fallbackText} /> : null}
            {photoSearch ? (
              <label className="check-row">
                <input
                  type="checkbox"
                  checked={autoPhotos}
                  onChange={(event) => {
                    setAutoPhotos(event.target.checked);
                    setAutoPhotosState(event.target.checked);
                  }}
                />
                계획을 저장한 뒤 장소 사진도 찾기
              </label>
            ) : null}
            <button
              type="button"
              className="primary"
              disabled={Boolean(problem)}
              onClick={() => {
                rememberAnswers();
                writeAiFlowStep(location.search, 3);
                void copy(brief, '요청서를 복사했습니다. 챗봇에 붙여 넣으세요.').then((ok) => {
                  if (ok) {
                    setStep(2);
                  }
                });
              }}
            >
              요청서 복사
            </button>
          </div>
        </>
      ) : null}
      {step === 2 ? (
        <div className="ai-chatbot-step">
          {status ? <p role="status">{status}</p> : null}
          <p>
            <strong>챗봇에 붙여 넣고 답을 복사해 오세요</strong>
          </p>
          <p className="muted">
            사용하는 챗봇에 요청서를 붙여 넣은 뒤, 챗봇이 돌려준 계획 코드 블록을 복사해 다음 단계에 붙여 넣으세요.
          </p>
          <div className="dialog-footer">
            <div className="footer-actions">
              <button type="button" onClick={() => setStep(1)}>
                1단계: 요청서로
              </button>
              <button
                type="button"
                className="primary"
                onClick={() => {
                  writeAiFlowStep(location.search, 3);
                  setStep(3);
                }}
              >
                3단계: 결과 붙여넣기
              </button>
            </div>
          </div>
        </div>
      ) : null}
      {step === 3 || step === 4 ? (
        <PlanPastePanel
          repo={repo}
          existing={existing}
          onStepChange={(next) => setStep(next)}
          onCreatedChange={setCreated}
          onSaved={(tripId, resultText) => {
            writeAiFlowStep(location.search, 1);
            if (onSaved) {
              onSaved(tripId, resultText);
            } else {
              onClose();
            }
          }}
        />
      ) : null}
    </Modal>
  );
}
