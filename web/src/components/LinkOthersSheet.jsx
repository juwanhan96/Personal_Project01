import { useEffect, useState } from 'react'
import { linkDevice } from '../lib/account'
import { loadMailbox } from '../lib/mailbox'
import { RELATIONS } from '../lib/labels'
import { LINK_OTHERS_COPY } from '../lib/messages'

// 로그인 직후 한 번: "이 기기의 다른 사이도 계정에 묶을까요?" (16단계)
// 자동으로 묶지 않는다(기기를 여럿이 같이 쓰는 경우 대비). 기본은 전부 체크, 확인한 것만 묶는다.
// 이 기기에 계정에 묶인 사이와 묶이지 않은 사이가 함께 있을 때만 보인다(아니면 바로 onClose).
export default function LinkOthersSheet({ onClose, onDone }) {
  const [state, setState] = useState(null) // { from, candidates }
  const [checked, setChecked] = useState({})
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)

  useEffect(() => {
    let alive = true
    loadMailbox()
      .then((list) => {
        if (!alive) return
        const from = list.find((x) => x.linked)
        const candidates = list.filter((x) => !x.linked)
        if (!from || candidates.length === 0) return onClose()
        setState({ from: from.token, candidates })
        setChecked(Object.fromEntries(candidates.map((x) => [x.token, true])))
      })
      .catch(() => alive && onClose())
    return () => {
      alive = false
    }
  }, [onClose])

  if (!state) return null
  const picked = state.candidates.filter((x) => checked[x.token]).map((x) => x.token)

  async function confirm() {
    if (busy) return
    // 아무것도 고르지 않았으면 오류 안내 없이 그대로 닫는다(버튼 글자도 [묶지 않고 계속], devlog 20)
    if (picked.length === 0) return onClose()
    setBusy(true)
    setError(null)
    try {
      const results = await linkDevice(state.from, picked)
      const linked = results.filter((r) => r.result === 'linked' || r.result === 'already').length
      const failed = results.length - linked
      onDone([linked ? LINK_OTHERS_COPY.done(linked) : null, failed ? LINK_OTHERS_COPY.failed(failed) : null].filter(Boolean).join(' '))
    } catch (e) {
      setError(e.message)
      setBusy(false)
    }
  }

  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <div className="sheet" role="dialog" aria-modal="true" aria-label={LINK_OTHERS_COPY.title} onClick={(e) => e.stopPropagation()}>
        <div className="sheet-head">
          <h2>{LINK_OTHERS_COPY.title}</h2>
          <button type="button" className="notice-close" aria-label="닫기" onClick={onClose}>
            ×
          </button>
        </div>
        <p className="field-help">{LINK_OTHERS_COPY.help}</p>
        <div className="choices">
          {state.candidates.map((x) => (
            <label key={x.token} className={`choice check${checked[x.token] ? ' is-selected' : ''}`}>
              <input
                type="checkbox"
                checked={Boolean(checked[x.token])}
                onChange={(e) => setChecked({ ...checked, [x.token]: e.target.checked })}
              />
              <span>{LINK_OTHERS_COPY.item(x.partnerName, RELATIONS[x.relation])}</span>
            </label>
          ))}
        </div>
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        <div className="stack">
          <button type="button" className="btn btn-primary" aria-busy={busy || undefined} onClick={confirm}>
            {busy ? LINK_OTHERS_COPY.linking : picked.length === 0 ? LINK_OTHERS_COPY.confirmNone : LINK_OTHERS_COPY.confirm}
          </button>
          <button type="button" className="btn btn-secondary" disabled={busy} onClick={onClose}>
            {LINK_OTHERS_COPY.skip}
          </button>
        </div>
      </div>
    </div>
  )
}
