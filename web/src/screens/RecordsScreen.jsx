import { useCallback, useEffect, useState } from 'react'
import { apiFetch } from '../lib/api'
import { CATEGORY_LABELS } from '../lib/labels'
import { HEART_COPY, NEXT_COPY, RECORD_COPY, formatDate } from '../lib/messages'
import AnswerView from '../components/AnswerView'

// 답변 기록 (10단계). 무엇을 보여 줄지는 서버가 정한다(공개 규칙·30일 삭제 모두 서버 검사).
// - 한 명이라도 답하지 않은 카드: 내 답만
// - 둘 다 답한 카드: 서로의 답 전부(아직 열어보지 않았으면 [서로의 답 열어보기])
// - 삭제 하루 전(D-1) 카드에만 "내일 사라져요 · 남기려면 저장하세요"
// - 저장 버튼과 로그인은 12단계에서 이 자리(record-actions)에 붙인다
export default function RecordsScreen({ token, onBack }) {
  const [data, setData] = useState(null)
  const [error, setError] = useState(null)
  const [busyId, setBusyId] = useState(null)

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
              {/* 12단계: 여기에 [내 계정에 저장하기]와 "저장하면 서로 공개된 상대의 답도 함께 보관돼요." */}
            </li>
          )
        })}
      </ul>
    </div>
  )
}
