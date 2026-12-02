import { useRef, useState } from 'react'
import { FORM_ERRORS, HEART_COPY } from '../lib/messages'
import FieldError from './FieldError'
import { heartDraftKey } from '../lib/session'

// 쓰던 글은 기기에 남겨 둔다(상대가 먼저 다음 카드를 열어도 사라지지 않게). 사이마다 따로(heartDraftKey)
const NOTE_MAX = 200

function readDraft(DRAFT_KEY) {
  try {
    return JSON.parse(localStorage.getItem(DRAFT_KEY)) ?? { open: false, text: '' }
  } catch {
    return { open: false, text: '' }
  }
}
function writeDraft(DRAFT_KEY, d) {
  try {
    if (!d.open && !d.text) localStorage.removeItem(DRAFT_KEY)
    else localStorage.setItem(DRAFT_KEY, JSON.stringify(d))
  } catch {
    // 무시
  }
}

// "다음 대화에 남기기" / "지금은 건너뛰기" (카드 규칙 6)
// - myNote가 있으면: 남긴 글 + [고치기] [지우기] (카드로 열리기 전까지)
// - 쓰는 중: 글 입력. 쓰던 글은 기기에 저장되어 화면이 다음 카드로 바뀌어도 남는다
// - 건너뛰기: 이 카드에서는 접어 둔다(작은 글자 버튼으로 다시 열 수 있음)
export default function HeartNoteBox({ spaceId, myNote, onSave, onUpdate, onDelete, busy, skipped, onSkip }) {
  const [draft, setDraftState] = useState(() => readDraft(heartDraftKey(spaceId)))
  const [empty, setEmpty] = useState(false) // 빈 채로 [남기기]를 눌렀을 때 칸 아래 안내(devlog 20)
  const textRef = useRef(null)
  const setDraft = (d) => {
    setDraftState(d)
    writeDraft(heartDraftKey(spaceId), d)
    setEmpty(false)
  }

  async function submit(e) {
    e.preventDefault()
    if (busy) return
    const text = draft.text.trim()
    if (!text) {
      setEmpty(true)
      textRef.current?.focus()
      return
    }
    const ok = draft.editingId ? await onUpdate(draft.editingId, text) : await onSave(text)
    if (ok) setDraft({ open: false, text: '' })
  }

  // 쓰는 중(새로 쓰기 또는 고치기)
  if (draft.open) {
    return (
      <form className="heart-box" onSubmit={submit}>
        <label className="field">
          <span className="field-label">{HEART_COPY.leave}</span>
          <textarea
            rows={3}
            maxLength={NOTE_MAX}
            value={draft.text}
            onChange={(e) => setDraft({ ...draft, text: e.target.value })}
            placeholder={HEART_COPY.placeholder}
            autoFocus
            ref={textRef}
            aria-invalid={empty || undefined}
            aria-describedby={empty ? 'heart-error' : undefined}
          />
          <span className="count">
            {draft.text.length}/{NOTE_MAX}
          </span>
          <FieldError id="heart-error">{empty && FORM_ERRORS.heartText}</FieldError>
        </label>
        <div className="heart-actions">
          <button type="button" className="btn btn-small" onClick={() => setDraft({ open: false, text: '' })}>
            {HEART_COPY.cancel}
          </button>
          <button type="submit" className="btn btn-small btn-primary" aria-busy={busy || undefined}>
            {busy ? HEART_COPY.saving : draft.editingId ? HEART_COPY.saveEdit : HEART_COPY.save}
          </button>
        </div>
      </form>
    )
  }

  // 이미 남긴 글
  if (myNote) {
    return (
      <div className="heart-box heart-pending">
        <p className="heart-title">♡ {HEART_COPY.pendingTitle}</p>
        <p className="heart-text">“{myNote.text}”</p>
        <p className="hint">{HEART_COPY.pendingHelp}</p>
        <div className="heart-actions">
          <button
            type="button"
            className="btn btn-small"
            disabled={busy}
            onClick={() => setDraft({ open: true, text: myNote.text, editingId: myNote.id })}
          >
            {HEART_COPY.edit}
          </button>
          <button
            type="button"
            className="btn btn-small"
            disabled={busy}
            onClick={() => window.confirm(HEART_COPY.removeConfirm) && onDelete(myNote.id)}
          >
            {HEART_COPY.remove}
          </button>
        </div>
      </div>
    )
  }

  if (skipped) {
    return (
      <button type="button" className="link-back heart-reopen" onClick={() => setDraft({ open: true, text: '' })}>
        ♡ {HEART_COPY.leave}
      </button>
    )
  }

  return (
    <div className="heart-box">
      <p className="heart-title">{HEART_COPY.prompt}</p>
      <div className="heart-actions">
        <button type="button" className="btn btn-small" onClick={onSkip}>
          {HEART_COPY.skip}
        </button>
        <button type="button" className="btn btn-small btn-primary" onClick={() => setDraft({ open: true, text: '' })}>
          ♡ {HEART_COPY.leave}
        </button>
      </div>
    </div>
  )
}
