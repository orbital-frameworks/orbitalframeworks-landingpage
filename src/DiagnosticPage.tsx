import { useEffect, useRef, useState, type FormEvent } from 'react'
import orbitalLogo from './assets/Orbital Frameworks (1).png'
import ContactCapturePanel from './ContactCapturePanel'
import { getDiagnostic, questions } from './diagnosticData'
import { trackDiagnosticEvent } from './analytics'
import './ServicePage.css'
import './DiagnosticPage.css'

export default function DiagnosticPage() {
  const [answers, setAnswers] = useState<number[]>(Array(questions.length).fill(-1))
  const [completed, setCompleted] = useState(false)
  const result = getDiagnostic(answers)
  const showResult = completed && result
  const resultHeading = useRef<HTMLHeadingElement>(null)
  useEffect(() => {
    if (completed) resultHeading.current?.focus()
  }, [completed])

  function finish(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!result) return
    setCompleted(true)
    trackDiagnosticEvent('diagnostic_complete')
  }

  return (
    <div className="servicePage diagnosticPage">
      <header className="serviceNav">
        <a href="/" className="serviceBrand" aria-label="Inicio de Orbital Frameworks"><img src={orbitalLogo} alt="Orbital Frameworks" width={200} height={20} /></a>
        <a className="diagnosticLink" href="/empresas/">Soluciones para empresas</a>
      </header>
      <main className="diagnosticMain">
        <div className="diagnosticIntro">
          <p className="diagnosticKicker">Diagnóstico operativo · 5 preguntas</p>
          <h1>¿Qué proceso conviene mejorar primero?</h1>
          <p>Identifica un siguiente paso para ordenar, digitalizar o integrar la operación. El resultado es inmediato y no requiere dejar datos de contacto.</p>
        </div>
        {!showResult ? (
          <form className="diagnosticQuiz" onSubmit={finish}>
            <p className="diagnosticProgress" aria-live="polite">{answers.filter(a => a >= 0).length} de {questions.length} respondidas</p>
            {questions.map((q, i) => (
              <fieldset key={q.label}>
                <legend>{i + 1}. {q.label}</legend>
                <div className="diagnosticOptions">
                  {q.options.map((option, j) => (
                    <label key={option} className={answers[i] === j ? 'diagnosticOption selected' : 'diagnosticOption'}>
                      <input type="radio" name={`question-${i}`} required checked={answers[i] === j} onChange={() => setAnswers(old => old.map((a, k) => k === i ? j : a))} />
                      <span>{option}</span>
                    </label>
                  ))}
                </div>
              </fieldset>
            ))}
            <button className="btn btnPrimary" type="submit" disabled={!result}>Ver mi diagnóstico</button>
          </form>
        ) : (
          <section className="diagnosticResult" aria-labelledby="diagnostic-result-title">
            <p className="diagnosticKicker">Orientación inicial</p>
            <h2 ref={resultHeading} id="diagnostic-result-title" tabIndex={-1}>{result.direction}</h2>
            <h3>Primer paso recomendado</h3><p>{result.action}</p>
            <h3>Prioridad y alcance</h3><p>{result.priority} {result.next}</p>
            <p className="diagnosticNote">Resultado orientativo basado en las respuestas; no sustituye una evaluación técnica del proceso.</p>
            <button type="button" className="btn btnGhost" onClick={() => setCompleted(false)}>Cambiar respuestas</button>
            <ContactCapturePanel initialLane="b2b_ops" sourcePage="/diagnostico/" headline="¿Quieres revisar el proceso con nosotros?" subheadline="Comparte el resultado y un medio de contacto. La consulta es voluntaria." diagnosticSummary={result.summary} />
          </section>
        )}
        <footer className="diagnosticFooter"><a href="/privacy">Privacidad</a><span>Orbital Frameworks</span></footer>
      </main>
    </div>
  )
}
