import { useCallback, useEffect, useState } from 'react'
import { apiFetch, appNow } from '../lib/api'
import { emptyDraft, toAnswer } from '../lib/answer'
import { NEXT_COPY, revealHint } from '../lib/messages'
import QuestionCard from '../components/QuestionCard'
import AnswerForm from '../components/AnswerForm'
import AnswerView from '../components/AnswerView'
import StatusBoard from '../components/StatusBoard'
import NextCard from '../components/NextCard'
import HeartNoteBox from '../components/HeartNoteBox'

// 화면은 서버가 준 카드 상태(view)를 그대로 그린다.
// - 상대 답은 view.partner.answer가 있을 때만 보인다(공개 조건은 서버가 판단)
// - 다음 카드를 열 수 있는지는 view.day.canOpenNext(하루 N장·지금 카드 상태는 서버가 판단)

const UI_KEY = 'uri-card-ui-v1' // 카드별 뒤집기·작성 중인 답 (기기에만 저장)
const POLL_WAITING_MS = 5000 // 내가 답하고 상대를 기다리는 동안
const POLL_IDLE_MS = 15000 // 그 밖에: 상대가 새 카드를 열었는지 등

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
  const [now, setNow] = useState(appNow)
  useEffect(() => {
    const t = setInterval(() => setNow(appNow()), intervalMs)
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

export default function CardScreen({ token, spaceId, partnerName }) {
  const [view, setView] = useState(null)
  const [viewingId, setViewingId] = useState(null) // null = 지금 카드, 아니면 아직 답할 수 있는 지난 카드
  const [reloadKey, setReloadKey] = useState(0) // '지금 카드'를 다시 불러올 때 올린다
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

  const path = viewingId ? `/api/cards/${viewingId}` : '/api/cards/current'

  useEffect(() => {
    let cancelled = false
    apiFetch(path, { token })
      .then((v) => !cancelled && setView(v))
      .catch((e) => !cancelled && setError(e.message))
    return () => {
      cancelled = true
    }
  }, [token, path, reloadKey])

  // 지금 보고 있는 카드를 주기적으로 다시 확인한다(화면을 다른 카드로 갑자기 바꾸지 않는다).
  // 상대가 다음 카드를 열면 이 카드의 follow가 'opened'로 바뀌어 같은 자리에 "OO님이 다음 카드를 열었어요"가 뜬다.
  const waiting = Boolean(view?.me.answer && !view.partner.submitted && view.card.status === 'open')
  const shownId = view?.card.id
  useEffect(() => {
    if (!shownId) return
    const t = setInterval(
      async () => {
        try {
          setView(await apiFetch(`/api/cards/${shownId}`, { token }))
        } catch {
          // 다음 차례에 다시 시도
        }
      },
      waiting ? POLL_WAITING_MS : POLL_IDLE_MS,
    )
    return () => clearInterval(t)
  }, [waiting, token, shownId])

  const act = (url, body) =>
    run(async () => {
      setView(await apiFetch(url, { method: 'POST', token, body }))
    })

  const submit = () => act(`/api/cards/${view.card.id}/answers`, toAnswer(view.card.question, cardUi.draft))
  const open = () => act(`/api/cards/${view.card.id}/open`)
  const chooseDepth = (choice) => act(`/api/cards/${view.card.id}/depth`, { choice })

  // 속마음 남기기·고치기·지우기. 성공하면 true(쓰던 글을 비운다). 지금 보고 있는 카드를 다시 받아 myNote를 갱신한다.
  const noteAction = async (method, url, body) => {
    setBusy(true)
    setError(null)
    try {
      await apiFetch(url, { method, token, body })
      setView(await apiFetch(`/api/cards/${view.card.id}`, { token }))
      return true
    } catch (e) {
      setError(e.message)
      return false
    } finally {
      setBusy(false)
    }
  }
  const saveNote = (text) => noteAction('POST', '/api/heart-notes', { text })
  const updateNote = (id, text) => noteAction('PATCH', `/api/heart-notes/${id}`, { text })
  const deleteNote = (id) => noteAction('DELETE', `/api/heart-notes/${id}`)
  // 누구나 누를 수 있다. 내 깊이 선택이 함께 가고, 상대가 먼저 열었으면 서버가 그 카드를 돌려준다.
  const openNext = () =>
    run(async () => {
      const body = { fromCardId: view.card.id }
      if (view.card.kind === 'service' && view.card.status === 'answered') body.depth = view.me.depth ?? 'same'
      const v = await apiFetch('/api/cards/next', { method: 'POST', token, body })
      setViewingId(null)
      setView(v)
    })

  // 보너스 카드: 오늘 카드를 다 쓴 뒤 [조금 더 이야기 나눠 볼까요?]
  const openBonus = () =>
    run(async () => {
      const v = await apiFetch('/api/cards/next', { method: 'POST', token, body: { fromCardId: view.card.id, bonus: true } })
      setViewingId(null)
      setView(v)
    })

  function showCard(id) {
    setError(null)
    setView(null)
    setViewingId(id)
  }

  // [보러 가기]: 지금 카드로
  function goCurrent() {
    showCard(null)
    setReloadKey((k) => k + 1)
  }

  const card = view?.card
  const mine = view?.me.answer
  const flipped = Boolean(mine) || cardUi.flipped
  const bothAnswered = card?.status === 'answered'
  const closed = card?.status === 'closed'
  const them = partnerName ? `${partnerName}님` : '상대'
  const themSubject = partnerName ? `${partnerName}님이` : '상대가'
  const revealed = Boolean(mine && view.me.opened && view.partner.answer)

  return (
    <>
      {viewingId && (
        <button type="button" className="link-back" onClick={goCurrent}>
          {NEXT_COPY.backToToday}
        </button>
      )}

      <div className="screen-head">
        <p className="screen-title">{viewingId ? '지난 카드' : '오늘의 카드'}</p>
        {card && !bothAnswered && (
          <p className="timer">{card.paused ? NEXT_COPY.pausedTimer : `⏳ ${formatRemaining(card.closesAt - now)}`}</p>
        )}
        {card && bothAnswered && view.day && <p className="timer">{NEXT_COPY.todayCount(view.day.count, view.day.limit)}</p>}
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
          <QuestionCard question={card.question} flipped={flipped} compact={revealed} bonus={card.bonus} />

          {!flipped && !closed && (
            <div className="stack">
              <button type="button" className="btn btn-primary" onClick={() => setCardUi({ flipped: true })}>
                카드 뒤집기
              </button>
              <p className="hint">{card.paused ? NEXT_COPY.pausedHint : '카드가 도착한 때부터 24시간 동안 답할 수 있어요.'}</p>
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

          {revealed && (
            <div className="stack reveal">
              <p className="reveal-title">서로의 답이 열렸어요</p>
              <AnswerView question={card.question} answer={mine} title="내 답" />
              <AnswerView question={card.question} answer={view.partner.answer} title={`${them}의 답`} tone="them" />
              <p className="hint">{revealHint(card.question, mine, view.partner.answer)}</p>
            </div>
          )}

          {/* 카드를 마친 뒤 '다음 카드' 자리: 서버의 follow 값 하나로 두 사람 화면을 똑같이 */}
          {(revealed || closed) && (
            <NextCard
              follow={view.follow}
              // 속마음 카드 뒤에도 깊이를 고른다(그 선택은 다음 서비스 질문 카드에 적용)
              showDepth={revealed && !card.bonus}
              depth={view.me.depth ?? 'same'}
              onDepth={chooseDepth}
              onOpen={openNext}
              onBonus={openBonus}
              onGo={goCurrent}
              busy={busy}
              note={closed ? NEXT_COPY.afterClosed : null}
              heartBox={
                revealed && (
                  <HeartNoteBox
                    spaceId={spaceId}
                    myNote={view.myNote}
                    onSave={saveNote}
                    onUpdate={updateNote}
                    onDelete={deleteNote}
                    busy={busy}
                    skipped={Boolean(cardUi.heartSkipped)}
                    onSkip={() => setCardUi({ heartSkipped: true })}
                  />
                )
              }
            />
          )}

          {!viewingId && view.pending?.length > 0 && (
            <div className="pending">
              <p className="field-label">{NEXT_COPY.pendingTitle}</p>
              {view.pending.map((p) => (
                <button key={p.id} type="button" className="pending-item" onClick={() => showCard(p.id)}>
                  <span className="pending-text">{p.text}</span>
                  <span className="pending-meta">
                    {p.answeredByMe ? '내 답 완료' : '답하기'} · {formatRemaining(p.closesAt - now)}
                  </span>
                </button>
              ))}
            </div>
          )}
        </>
      )}
    </>
  )
}
