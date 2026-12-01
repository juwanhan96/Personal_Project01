import { useCallback, useEffect, useState } from 'react'
import { apiFetch } from '../lib/api'
import { emptyDraft, toAnswer } from '../lib/answer'
import { revealHint } from '../lib/messages'
import QuestionCard from '../components/QuestionCard'
import AnswerForm from '../components/AnswerForm'
import AnswerView from '../components/AnswerView'
import StatusBoard from '../components/StatusBoard'

// 화면은 서버가 준 카드 상태(view)를 그대로 그린다.
// 상대 답을 보여줄지는 서버가 정한다: view.partner.answer가 있을 때만 보인다.

const UI_KEY = 'uri-card-ui-v1' // 카드별 뒤집기·작성 중인 답 (기기에만 저장)
const POLL_MS = 5000

function readUi() {
  try {
    return JSON.parse(localStorage.getItem(UI_KEY)) ?? {}
  } catch {
    return {}
  }
}
function writeUi(value) {
  try {
    localStorage.setItem(UI_KEY, JSON.stringify(value))
  } catch {
    // 저장을 못 해도 화면은 동작한다
  }
}

function useNow(intervalMs = 30_000) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), intervalMs)
    return () => clearInterval(t)
  }, [intervalMs])
  return now
}

function formatRemaining(ms) {
  if (ms <= 0) return '답할 수 있는 시간이 지났어요'
  const h = Math.floor(ms / 3_600_000)
  const m = Math.floor((ms % 3_600_000) / 60_000)
  return h > 0 ? `${h}시간 ${m}분 남았어요` : `${m}분 남았어요`
}

export default function CardScreen({ token, partnerName }) {
  const [view, setView] = useState(null)
  const [ui, setUi] = useState(readUi)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  const now = useNow()

  const uiKey = view ? view.card.id : null
  const cardUi = (uiKey && ui[uiKey]) || { flipped: false, draft: emptyDraft() }
  const setCardUi = (patch) =>
    setUi((prev) => {
      const next = { ...prev, [uiKey]: { ...cardUi, ...patch } }
      writeUi(next)
      return next
    })

  const run = useCallback(async (fn) => {
    setBusy(true)
    setError(null)
    try {
      await fn()
    } catch (e) {
      setError(e.message)
    } finally {
      setBusy(false)
    }
  }, [])

  useEffect(() => {
    let cancelled = false
    apiFetch('/api/cards/current', { token })
      .then((v) => !cancelled && setView(v))
      .catch((e) => !cancelled && setError(e.message))
    return () => {
      cancelled = true
    }
  }, [token])

  // 내가 제출했고 상대를 기다리는 중이면 5초마다 확인한다
  const waiting = Boolean(view?.me.answer && !view.partner.submitted && view.card.status === 'open')
  const cardId = view?.card.id
  useEffect(() => {
    if (!waiting) return
    const t = setInterval(async () => {
      try {
        setView(await apiFetch(`/api/cards/${cardId}`, { token }))
      } catch {
        // 다음 차례에 다시 시도
      }
    }, POLL_MS)
    return () => clearInterval(t)
  }, [waiting, token, cardId])

  const submit = () =>
    run(async () => {
      const body = toAnswer(view.card.question, cardUi.draft)
      setView(await apiFetch(`/api/cards/${view.card.id}/answers`, { method: 'POST', token, body }))
    })

  const open = () =>
    run(async () => {
      setView(await apiFetch(`/api/cards/${view.card.id}/open`, { method: 'POST', token }))
    })

  const card = view?.card
  const mine = view?.me.answer
  const flipped = Boolean(mine) || cardUi.flipped
  const bothAnswered = card?.status === 'answered'
  const closed = card?.status === 'closed'
  const them = partnerName ? `${partnerName}님` : '상대'
  const themSubject = partnerName ? `${partnerName}님이` : '상대가'

  return (
    <>
      <div className="screen-head">
        <p className="screen-title">오늘의 카드</p>
        {card && !bothAnswered && <p className="timer">⏳ {formatRemaining(card.closesAt - now)}</p>}
      </div>

      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}

      {!card ? (
        <p className="empty">{error ? '카드를 불러오지 못했어요.' : '카드를 불러오는 중이에요…'}</p>
      ) : (
        <>
          <QuestionCard question={card.question} flipped={flipped} />

          {!flipped && !closed && (
            <div className="stack">
              <button type="button" className="btn btn-primary" onClick={() => setCardUi({ flipped: true })}>
                카드 뒤집기
              </button>
              <p className="hint">카드가 도착한 때부터 24시간 동안 답할 수 있어요.</p>
            </div>
          )}

          {flipped && !mine && !closed && (
            <AnswerForm
              question={card.question}
              draft={cardUi.draft}
              onChange={(draft) => setCardUi({ draft })}
              onSubmit={submit}
              submitting={busy}
            />
          )}

          {closed && !mine && (
            <div className="stack">
              <p className="notice">답할 수 있는 24시간이 지나 카드가 닫혔어요.</p>
            </div>
          )}

          {mine && !view.me.opened && (
            <div className="stack">
              <AnswerView question={card.question} answer={mine} title="내 답 · 지금은 나만 볼 수 있어요" />
              {closed ? (
                <p className="notice">{themSubject} 답하지 않아 카드가 닫혔어요. 내 답은 나만 다시 볼 수 있어요.</p>
              ) : (
                <>
                  <StatusBoard mine theirs={view.partner.submitted} partnerName={partnerName} />
                  <button type="button" className="btn btn-primary" disabled={!bothAnswered || busy} onClick={open}>
                    서로의 답 열어보기
                  </button>
                  <p className="hint">
                    {bothAnswered
                      ? '두 사람 모두 답했어요. 서로의 답을 열어 볼까요?'
                      : `${them}도 답을 제출하면 함께 열어볼 수 있어요.`}
                  </p>
                </>
              )}
            </div>
          )}

          {mine && view.me.opened && view.partner.answer && (
            <div className="stack reveal">
              <p className="reveal-title">서로의 답이 열렸어요</p>
              <AnswerView question={card.question} answer={mine} title="내 답" />
              <AnswerView question={card.question} answer={view.partner.answer} title={`${them}의 답`} tone="them" />
              <p className="hint">{revealHint(card.question, mine, view.partner.answer)}</p>
            </div>
          )}
        </>
      )}
    </>
  )
}
