import { useCallback, useEffect, useRef, useState } from 'react'
import { apiFetch } from '../lib/api'
import { CATEGORY_LABELS } from '../lib/labels'
import { HEART_COPY, NEXT_COPY, RECORD_COPY, formatDate } from '../lib/messages'
import AnswerView from '../components/AnswerView'
import LoginButtons from '../components/LoginButtons'
import { startLink, takePendingSave } from '../lib/account'
import { ACCOUNT_COPY } from '../lib/messages'

// 답변 기록 (10단계). 무엇을 보여 줄지는 서버가 정한다(공개 규칙·30일 삭제 모두 서버 검사).
// - 한 명이라도 답하지 않은 카드: 내 답만
// - 둘 다 답한 카드: 서로의 답 전부(아직 열어보지 않았으면 [서로의 답 열어보기])
// - 삭제 하루 전(D-1) 카드에만 "내일 사라져요 · 남기려면 저장하세요"
// - [내 계정에 저장하기](12단계): 로그인(계정 연결)한 사람만. 저장한 카드는 30일 삭제에서 빠진다.
//   로그인 전이면 먼저 로그인하러 가고, 돌아오면 누른 카드를 저장한다.
export default function RecordsScreen({ token, onBack }) {
  const [data, setData] = useState(null)
  const [error, setError] = useState(null)
  const [busyId, setBusyId] = useState(null)
  const [picking, setPicking] = useState(null) // 로그인 방법을 고르는 중인 카드 id ('top' = 상단 안내)

  const load = useCallback(async () => {
    try {
      setData(await apiFetch('/api/records', { token }))
      setError(null)
    } catch (e) {
      setError(e.message)
    }
  }, [token])

  useEffect(() => {
    let alive = true
    apiFetch('/api/records', { token })
      .then((d) => alive && setData(d))
      .catch((e) => alive && setError(e.message))
    return () => {
      alive = false
    }
  }, [token])

  // 로그인하러 가기 전에 누른 [내 계정에 저장하기]가 있으면, 계정이 연결된 것을 확인한 뒤 한 번만 이어서 저장
  const pendingDone = useRef(false)
  const linked = Boolean(data?.account?.linked)
  useEffect(() => {
    if (!linked || pendingDone.current) return
    pendingDone.current = true
    const pending = takePendingSave()
    if (!pending) return
    apiFetch(`/api/records/${pending}/save`, { method: 'POST', token })
      .then(load)
      .catch((e) => setError(e.message))
  }, [linked, token, load])

  async function toggleSave(r) {
    if (!data.account?.linked) {
      setPicking(r.id) // 로그인 방법 고르기
      return
    }
    setBusyId(r.id)
    try {
      await apiFetch(`/api/records/${r.id}/save`, { method: r.saved ? 'DELETE' : 'POST', token })
      await load()
    } catch (e) {
      setError(e.message)
    } finally {
      setBusyId(null)
    }
  }

  async function login(provider, cardId) {
    try {
      await startLink(token, provider, cardId)
    } catch (e) {
      setError(e.message)
    }
  }

  async function open(id) {
    setBusyId(id)
    try {
      await apiFetch(`/api/cards/${id}/open`, { method: 'POST', token })
      await load()
    } catch (e) {
      setError(e.message)
    } finally {
      setBusyId(null)
    }
  }

  const them = data?.partnerName

  return (
    <div className="records">
      <button type="button" className="link-back" onClick={onBack}>
        {RECORD_COPY.back}
      </button>
      <h1 className="form-title">{RECORD_COPY.title}</h1>
      <div className="record-notice">
        <p>{RECORD_COPY.notice}</p>
        <p>{RECORD_COPY.notice2}</p>
      </div>
      {data && <p className="story-count">♥ {RECORD_COPY.storyCount(data.storyCount)}</p>}
      {data && (
        <div className="account-box">
          {data.account?.linked ? (
            <p className="account-linked">✓ {ACCOUNT_COPY.linkedAs(data.account.provider, data.account.name)}</p>
          ) : (
            <>
              <p className="account-guest">{ACCOUNT_COPY.guestNotice}</p>
              <LoginButtons onPick={(p) => login(p)} />
            </>
          )}
        </div>
      )}
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      {!data && !error && <p className="empty">불러오는 중이에요…</p>}
      {data?.items.length === 0 && <p className="empty">{RECORD_COPY.empty}</p>}

      <ul className="record-list">
        {data?.items.map((r) => {
          const both = r.status === 'answered'
          const isHeart = r.category === 'heart'
          return (
            <li key={r.id} className={`record cat-${r.category}`}>
              <div className="record-head">
                <span className="record-date">{formatDate(r.arrivedAt)}</span>
                <span className="chip chip-cat">{isHeart ? `♡ ${CATEGORY_LABELS.heart}` : CATEGORY_LABELS[r.category]}</span>
                {r.bonus && <span className="chip chip-bonus">{NEXT_COPY.bonusChip}</span>}
                {isHeart && HEART_COPY.author(r.question) && <span className="chip chip-author">{HEART_COPY.author(r.question)}</span>}
              </div>
              {r.dMinus1 && <p className="record-dminus1">{RECORD_COPY.dMinus1}</p>}
              <p className="record-question">{r.question.text}</p>

              {r.me.answer ? (
                <AnswerView question={r.question} answer={r.me.answer} title={RECORD_COPY.mine} purged={r.purged} />
              ) : (
                <p className="record-meta">{r.status === 'closed' ? RECORD_COPY.meMissing : RECORD_COPY.inProgress}</p>
              )}

              {r.partner.answer && (
                <AnswerView question={r.question} answer={r.partner.answer} title={RECORD_COPY.theirs(them)} tone="them" purged={r.purged} />
              )}
              {r.partner.canOpen && (
                <button type="button" className="btn btn-small btn-primary" disabled={busyId === r.id} onClick={() => open(r.id)}>
                  {RECORD_COPY.open}
                </button>
              )}
              {!both && r.me.answer && (
                <p className="record-meta">{r.status === 'closed' ? RECORD_COPY.partnerMissing(them) : RECORD_COPY.inProgress}</p>
              )}
              <div className="record-actions">
                <button
                  type="button"
                  className={`btn btn-small${r.saved ? ' is-saved' : ''}`}
                  disabled={busyId === r.id}
                  onClick={() => toggleSave(r)}
                  title={r.saved ? ACCOUNT_COPY.unsave : undefined}
                >
                  {r.saved ? ACCOUNT_COPY.saved : ACCOUNT_COPY.save}
                </button>
                <span className="record-save-help">{ACCOUNT_COPY.saveHelp}</span>
              </div>
              {picking === r.id && (
                <div className="record-login">
                  <p className="hint">{ACCOUNT_COPY.guestNotice}</p>
                  <LoginButtons onPick={(p) => login(p, r.id)} />
                </div>
              )}
            </li>
          )
        })}
      </ul>
    </div>
  )
}
