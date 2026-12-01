import { useEffect, useReducer, useState } from 'react'
import { apiFetch } from './lib/api'
import { emptyDraft, toAnswer } from './lib/answer'
import { findQuestion, pickQuestion } from './data/questions'
import QuestionCard from './components/QuestionCard'
import AnswerForm from './components/AnswerForm'
import AnswerView from './components/AnswerView'
import StatusBoard from './components/StatusBoard'
import DevBar from './components/DevBar'
import './App.css'

const STORAGE_KEY = 'uri-proto-card-v1'
const ANSWER_WINDOW_MS = 24 * 60 * 60 * 1000
const OTHER_OF = { me: 'partner', partner: 'me' }

function emptyPlayer() {
  return { flipped: false, draft: emptyDraft(), submitted: null, revealed: false }
}

function withNewCard(state) {
  const q =
    pickQuestion({ relation: state.relation, level: state.level, type: state.qtype, excludeId: state.questionId }) ??
    pickQuestion({ relation: state.relation, level: state.level, type: state.qtype })
  return {
    ...state,
    questionId: q?.id ?? null,
    arrivedAt: Date.now(),
    players: { me: emptyPlayer(), partner: emptyPlayer() },
  }
}

function initState() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY))
    if (saved && findQuestion(saved.questionId)) return saved
  } catch {
    // 저장된 값이 없거나 읽을 수 없으면 새로 시작한다.
  }
  return withNewCard({ relation: 'couple', level: 1, qtype: 'all', questionId: null, viewer: 'me' })
}

function updatePlayer(state, patch) {
  const id = state.viewer
  return { ...state, players: { ...state.players, [id]: { ...state.players[id], ...patch } } }
}

function reducer(state, action) {
  const me = state.players[state.viewer]
  const them = state.players[OTHER_OF[state.viewer]]
  switch (action.type) {
    case 'viewer':
      return { ...state, viewer: action.viewer }
    case 'config': {
      const { type: _type, ...patch } = action
      return withNewCard({ ...state, ...patch })
    }
    case 'newCard':
      return withNewCard(state)
    case 'flip':
      return updatePlayer(state, { flipped: true })
    case 'draft':
      return me.submitted ? state : updatePlayer(state, { draft: action.draft })
    case 'submit':
      return me.submitted ? state : updatePlayer(state, { submitted: action.answer })
    case 'reveal':
      // 공개 조건: 두 사람 모두 제출. 6단계에서 같은 검사를 서버로 옮긴다.
      return me.submitted && them.submitted ? updatePlayer(state, { revealed: true }) : state
    default:
      return state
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

export default function App() {
  const [state, dispatch] = useReducer(reducer, undefined, initState)
  const [health, setHealth] = useState('checking')
  const now = useNow()

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state))
    } catch {
      // 저장을 못 해도 화면은 그대로 동작한다.
    }
  }, [state])

  useEffect(() => {
    apiFetch('/api/health')
      .then((h) => setHealth(h.ok ? 'ok' : 'down'))
      .catch(() => setHealth('down'))
  }, [])

  const question = findQuestion(state.questionId)
  const me = state.players[state.viewer]
  const them = state.players[OTHER_OF[state.viewer]]
  const bothSubmitted = Boolean(me.submitted && them.submitted)

  return (
    <div className="app">
      <DevBar state={state} dispatch={dispatch} health={health} />

      <main className="screen">
        <div className="screen-body">
          <header className="screen-head">
            <p className="screen-title">오늘의 카드</p>
            <p className="timer">⏳ {formatRemaining(state.arrivedAt + ANSWER_WINDOW_MS - now)}</p>
          </header>

          {!question ? (
            <p className="empty">조건에 맞는 질문이 없어요. 테스트 설정을 바꿔 주세요.</p>
          ) : (
            <>
              <QuestionCard question={question} flipped={me.flipped} />

              {!me.flipped && (
                <div className="stack">
                  <button type="button" className="btn btn-primary" onClick={() => dispatch({ type: 'flip' })}>
                    카드 뒤집기
                  </button>
                  <p className="hint">카드가 도착한 때부터 24시간 동안 답할 수 있어요.</p>
                </div>
              )}

              {me.flipped && !me.submitted && (
                <AnswerForm
                  question={question}
                  draft={me.draft}
                  onChange={(draft) => dispatch({ type: 'draft', draft })}
                  onSubmit={() => dispatch({ type: 'submit', answer: toAnswer(question, me.draft) })}
                />
              )}

              {me.submitted && !me.revealed && (
                <div className="stack">
                  <AnswerView question={question} answer={me.submitted} title="내 답 · 지금은 나만 볼 수 있어요" />
                  <StatusBoard mine={Boolean(me.submitted)} theirs={Boolean(them.submitted)} />
                  <button
                    type="button"
                    className="btn btn-primary"
                    disabled={!bothSubmitted}
                    onClick={() => dispatch({ type: 'reveal' })}
                  >
                    서로의 답 열어보기
                  </button>
                  <p className="hint">
                    {bothSubmitted
                      ? '두 사람 모두 답했어요. 서로의 답을 열어 볼까요?'
                      : '상대도 답을 제출하면 함께 열어볼 수 있어요.'}
                  </p>
                </div>
              )}

              {me.revealed && (
                <div className="stack reveal">
                  <p className="reveal-title">서로의 답이 열렸어요</p>
                  <AnswerView question={question} answer={me.submitted} title="내 답" />
                  <AnswerView question={question} answer={them.submitted} title="상대의 답" tone="them" />
                  <p className="hint">답이 달라도 괜찮아요. 서로의 이야기를 조금 더 나눠 보세요.</p>
                </div>
              )}
            </>
          )}
        </div>
      </main>
    </div>
  )
}
