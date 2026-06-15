import { useState } from 'react';
import InputStep from './components/InputStep.jsx';
import SetupStep from './components/SetupStep.jsx';
import ResultStep from './components/ResultStep.jsx';

const STEPS = ['Paste Data', 'Map & Drivers', 'Routes'];

export default function App() {
  const [step, setStep] = useState(0);
  const [people, setPeople] = useState([]);
  const [meetup, setMeetup] = useState({ name: '', lat: null, lng: null });
  const [result, setResult] = useState(null);

  return (
    <div className="app">
      <header className="app-header">
        <div className="app-title">
          <span className="app-icon">🚗</span>
          <h1>Carpool Planner</h1>
        </div>
        <nav className="steps-nav">
          {STEPS.map((s, i) => (
            <div key={i} className={`step-indicator ${i === step ? 'active' : i < step ? 'done' : ''}`}>
              <span className="step-num">{i < step ? '✓' : i + 1}</span>
              <span className="step-label">{s}</span>
            </div>
          ))}
        </nav>
      </header>

      <main className="app-main">
        {step === 0 && (
          <InputStep
            initialPeople={people}
            onComplete={parsed => {
              setPeople(parsed);
              setStep(1);
            }}
          />
        )}
        {step === 1 && (
          <SetupStep
            people={people}
            meetup={meetup}
            onPeopleChange={setPeople}
            onMeetupChange={setMeetup}
            onBack={() => setStep(0)}
            onComplete={res => {
              setResult(res);
              setStep(2);
            }}
          />
        )}
        {step === 2 && (
          <ResultStep
            result={result}
            meetup={meetup}
            onBack={() => setStep(1)}
            onReset={() => {
              setPeople([]);
              setMeetup({ name: '', lat: null, lng: null });
              setResult(null);
              setStep(0);
            }}
          />
        )}
      </main>
    </div>
  );
}
