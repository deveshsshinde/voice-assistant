import { isDark } from '../lib/sun';
import { useState } from 'react';
import { SPACES } from '../data/spaces';
import { rankQuiz, type Need, type NoisePref, type QuizAnswers, type Task, type When } from '../lib/match';
import { useApp } from '../state';
import { EmptyState, SpaceCard } from '../ui/components';

const TASKS: [Task, string, string][] = [
  ['focus', 'Deep focus', 'Essays, problem sets, exam revision'],
  ['group', 'Group work', 'Projects, study groups, talking it through'],
  ['light', 'Light work', 'Reading, emails, catching up'],
  ['break', 'A break', 'Rest, reset, fresh air'],
];
const NOISES: [NoisePref, string, string][] = [
  ['silence', 'Total silence', 'Every page-turn is too loud'],
  ['soft', 'Hushed', 'Quiet, but a whisper is fine'],
  ['buzz', 'Some buzz', 'Background chatter helps me'],
];
const NEEDS: [Need, string][] = [
  ['power', 'Power socket'],
  ['pcs', 'A computer'],
  ['bookable', 'Something I can book'],
  ['sensory', 'Low-sensory space'],
  ['stepFree', 'Step-free access'],
  ['food', 'Can eat there'],
];
const WHENS: [When, string, string][] = [
  ['now', 'Right now', 'Only show what’s open'],
  ['late', 'Late this evening', 'After 22:00'],
  ['allnight', 'All-nighter', 'Somewhere open 24 hours'],
];

function Choice<T extends string>({
  name,
  options,
  value,
  onChange,
}: {
  name: string;
  options: [T, string, string][];
  value: T | null;
  onChange: (v: T) => void;
}) {
  return (
    <div className="choices" role="radiogroup" aria-label={name}>
      {options.map(([v, title, sub]) => (
        <button
          key={v}
          type="button"
          role="radio"
          aria-checked={value === v}
          className={`choice ${value === v ? 'on' : ''}`}
          onClick={() => onChange(v)}
        >
          <strong>{title}</strong>
          <span>{sub}</span>
        </button>
      ))}
    </div>
  );
}

export function MatchView() {
  const { statusOf, profile, now } = useApp();
  const [task, setTask] = useState<Task | null>(null);
  const [noise, setNoise] = useState<NoisePref | null>(null);
  const [needs, setNeeds] = useState<Need[]>([]);
  const [when, setWhen] = useState<When | null>(null);
  const ready = task && noise && when;
  const answers: QuizAnswers | null = ready ? { task, noise, needs, when } : null;
  const results = answers ? rankQuiz(SPACES, answers, statusOf, profile, 5, isDark(now)) : [];
  const reset = () => {
    setTask(null);
    setNoise(null);
    setNeeds([]);
    setWhen(null);
  };

  return (
    <div className="view">
      <div className="hero">
        <p className="eyebrow">Find my spot</p>
        <h1>Four questions, five places that suit you</h1>
      </div>

      <ol className="quiz">
        <li>
          <h2>What are you doing?</h2>
          <Choice name="Task" options={TASKS} value={task} onChange={setTask} />
        </li>
        <li>
          <h2>How quiet?</h2>
          <Choice name="Noise" options={NOISES} value={noise} onChange={setNoise} />
        </li>
        <li>
          <h2>Anything you need?</h2>
          <div className="choices multi" role="group" aria-label="Needs">
            {NEEDS.map(([n, label]) => (
              <button
                key={n}
                type="button"
                aria-pressed={needs.includes(n)}
                className={`choice small ${needs.includes(n) ? 'on' : ''}`}
                onClick={() => setNeeds((p) => (p.includes(n) ? p.filter((x) => x !== n) : [...p, n]))}
              >
                <strong>{label}</strong>
              </button>
            ))}
          </div>
        </li>
        <li>
          <h2>When?</h2>
          <Choice name="When" options={WHENS} value={when} onChange={setWhen} />
        </li>
      </ol>

      {answers && (
        <section className="results" aria-live="polite">
          <div className="section-head">
            <h2>Your best matches</h2>
            <button type="button" className="link-btn" onClick={reset}>
              Start over
            </button>
          </div>
          {results.length ? (
            <div className="cards">
              {results.map((r, i) => (
                <SpaceCard
                  key={r.space.id}
                  space={r.space}
                  extra={
                    <div className="why">
                      <span className="rank">#{i + 1}</span>
                      {r.reasons.map((x) => (
                        <span key={x} className="why-yes">✓ {x}</span>
                      ))}
                      {r.warnings.map((x) => (
                        <span key={x} className="why-warn">! {x}</span>
                      ))}
                    </div>
                  }
                />
              ))}
            </div>
          ) : (
            <EmptyState title="No space ticks every box">
              <p className="muted">Try dropping one of the needs, or pick a different time.</p>
            </EmptyState>
          )}
        </section>
      )}
    </div>
  );
}
