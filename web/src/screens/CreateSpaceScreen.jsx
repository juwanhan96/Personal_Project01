import { useRef, useState } from 'react'
import { apiFetch } from '../lib/api'
import { getTokens } from '../lib/session'
import ChoiceGroup from '../components/ChoiceGroup'
import FieldError from '../components/FieldError'
import { CHURCH_CHOICES, FAITH_CHOICES, FORM_ERRORS, KIDS_CHOICES, OPTION_COPY, RELATION_CHOICES, START_COPY } from '../lib/messages'

const NICKNAME_MAX = 12

export default function CreateSpaceScreen({ onDone, onBack, backLabel = '← 처음으로' }) {
  const [nickname, setNickname] = useState('')
  const [relation, setRelation] = useState(null)
  const [faith, setFaith] = useState('none') // 기본값: 신앙 질문 빼기
  const [diffChurch, setDiffChurch] = useState(false)
  const [kids, setKids] = useState(false)
  const [wedding, setWedding] = useState(false)
  const [adultChild, setAdultChild] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  const [missing, setMissing] = useState({}) // 누를 때 빠진 칸: { nickname, relation, adultChild }
  const nicknameRef = useRef(null)
  const relationRef = useRef(null)
  const adultRef = useRef(null)
  const clear = (key) => setMissing((m) => (m[key] ? { ...m, [key]: false } : m))

  async function submit(e) {
    e.preventDefault()
    if (busy) return
    // 버튼은 항상 누를 수 있다. 빠진 칸이 있으면 그 칸 아래 안내 + 첫 빠진 칸으로 포커스
    // 부모와 자녀는 '자녀가 만 19세 이상' 확인이 있어야 만들 수 있다(서버도 검사)
    const miss = {
      nickname: nickname.trim().length === 0,
      relation: !relation,
      adultChild: relation === 'parent_child' && !adultChild,
    }
    const firstRef = miss.nickname ? nicknameRef : miss.relation ? relationRef : miss.adultChild ? adultRef : null
    if (firstRef) {
      setMissing(miss)
      firstRef.current?.focus()
      return
    }
    setBusy(true)
    setError(null)
    try {
      const data = await apiFetch('/api/spaces', {
        method: 'POST',
        body: { nickname: nickname.trim(), relation, options: { faith, diffChurch, kids, wedding, adultChild }, deviceTokens: getTokens() },
      })
      onDone(data)
    } catch (err) {
      setError(err.message)
      setBusy(false)
    }
  }

  return (
    <form className="form-screen" onSubmit={submit}>
      <button type="button" className="link-back" onClick={onBack}>
        {backLabel}
      </button>
      <h1 className="form-title">{START_COPY.createTitle}</h1>

      <label className="field">
        <span className="field-label">내 닉네임</span>
        <input
          type="text"
          value={nickname}
          maxLength={NICKNAME_MAX}
          onChange={(e) => {
            setNickname(e.target.value)
            clear('nickname')
          }}
          placeholder="상대에게 보일 이름"
          autoFocus
          ref={nicknameRef}
          aria-invalid={missing.nickname || undefined}
          aria-describedby={missing.nickname ? 'nickname-error' : undefined}
        />
        <FieldError id="nickname-error">{missing.nickname && FORM_ERRORS.nickname}</FieldError>
      </label>

      <ChoiceGroup
        name="relation"
        legend="우리는 어떤 사이인가요?"
        options={RELATION_CHOICES}
        value={relation}
        onChange={(v) => {
          setRelation(v)
          clear('relation')
        }}
        error={missing.relation && FORM_ERRORS.relation}
        firstRef={relationRef}
      />

      {relation === 'parent_child' && (
        <div className="check-field">
          <label className={`choice check${adultChild ? ' is-selected' : ''}`}>
            <input
              type="checkbox"
              checked={adultChild}
              onChange={(e) => {
                setAdultChild(e.target.checked)
                clear('adultChild')
              }}
              ref={adultRef}
              aria-invalid={missing.adultChild || undefined}
              aria-describedby={missing.adultChild ? 'adult-error' : undefined}
            />
            <span>
              {OPTION_COPY.adultLabel} <em className="req">필수</em>
              <small className="choice-desc">{OPTION_COPY.adultHelp}</small>
            </span>
          </label>
          <FieldError id="adult-error">{missing.adultChild && FORM_ERRORS.adultChild}</FieldError>
        </div>
      )}

      {relation && (
        <>
          <ChoiceGroup
            name="faith"
            legend={OPTION_COPY.faithQuestion}
            help={OPTION_COPY.faithHelp}
            options={FAITH_CHOICES}
            value={faith}
            onChange={setFaith}
          />
          {faith === 'both' && (
            <ChoiceGroup name="church" legend={OPTION_COPY.churchQuestion} options={CHURCH_CHOICES} value={diffChurch} onChange={setDiffChurch} />
          )}
          {relation === 'married' && (
            <ChoiceGroup name="kids" legend={OPTION_COPY.kidsQuestion} options={KIDS_CHOICES} value={kids} onChange={setKids} />
          )}
          {relation === 'couple' && (
            <label className={`choice check${wedding ? ' is-selected' : ''}`}>
              <input type="checkbox" checked={wedding} onChange={(e) => setWedding(e.target.checked)} />
              <span>
                {OPTION_COPY.weddingLabel}
                <small className="choice-desc">{OPTION_COPY.weddingHelp}</small>
              </span>
            </label>
          )}
        </>
      )}

      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      <button type="submit" className="btn btn-primary" aria-busy={busy || undefined}>
        {busy ? '만드는 중…' : START_COPY.createSubmit}
      </button>
    </form>
  )
}
