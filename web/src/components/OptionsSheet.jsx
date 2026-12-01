import ChoiceGroup from './ChoiceGroup'
import { CHURCH_CHOICES, FAITH_CHOICES, KIDS_CHOICES, NEXT_COPY, OPTION_COPY, weddingStatus } from '../lib/messages'

// 질문 방향 옵션. 고르는 즉시 서버에 저장된다.
export default function OptionsSheet({ me, onChange, onClose, busy, error }) {
  const { options, relation, inviteCode } = me.space
  const wedding = weddingStatus(options, me.partner?.nickname)

  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <div className="sheet" role="dialog" aria-modal="true" aria-label="옵션" onClick={(e) => e.stopPropagation()}>
        <div className="sheet-head">
          <h2>질문 방향 옵션</h2>
          <button type="button" className="notice-close" aria-label="닫기" onClick={onClose}>
            ×
          </button>
        </div>
        <p className="field-help">{OPTION_COPY.changedLater}</p>
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}

        <ChoiceGroup
          name="opt-faith"
          legend={OPTION_COPY.faithQuestion}
          options={FAITH_CHOICES}
          value={options.faith}
          onChange={(faith) => onChange({ faith })}
          disabled={busy}
        />
        {options.faith === 'both' && (
          <ChoiceGroup
            name="opt-church"
            legend={OPTION_COPY.churchQuestion}
            options={CHURCH_CHOICES}
            value={options.diffChurch}
            onChange={(diffChurch) => onChange({ diffChurch })}
            disabled={busy}
          />
        )}
        {relation === 'married' && (
          <ChoiceGroup
            name="opt-kids"
            legend={OPTION_COPY.kidsQuestion}
            options={KIDS_CHOICES}
            value={options.kids}
            onChange={(kids) => onChange({ kids })}
            disabled={busy}
          />
        )}
        {relation === 'couple' && (
          <div className="choices">
            <span className="field-label">결혼 이야기</span>
            <div className={`notice-card${options.wedding ? ' is-on' : ''}`}>
              <p>{wedding.text}</p>
              <div className="invite-actions">
                <button
                  type="button"
                  className={`btn btn-small${wedding.action === 'on' ? ' btn-primary' : ''}`}
                  disabled={busy}
                  onClick={() => onChange({ wedding: wedding.action === 'on' })}
                >
                  {wedding.button}
                </button>
                {wedding.second && (
                  <button type="button" className="btn btn-small" disabled={busy} onClick={() => onChange({ wedding: false })}>
                    {wedding.second}
                  </button>
                )}
              </div>
            </div>
          </div>
        )}

        <div className="choices">
          <span className="field-label">{NEXT_COPY.dailyLimitLabel}</span>
          <p className="field-help">
            {NEXT_COPY.dailyLimitHelp}
            {me.space.dailyLimitNext ? ` ${NEXT_COPY.dailyLimitPending(me.space.dailyLimitNext)}` : ''}
          </p>
          <div className="limit-options">
            {[1, 2, 3, 4, 5].map((n) => {
              const target = me.space.dailyLimitNext ?? me.space.dailyLimit
              return (
                <button
                  key={n}
                  type="button"
                  className={`depth-option${target === n ? ' is-selected' : ''}`}
                  aria-pressed={target === n}
                  disabled={busy}
                  onClick={() => onChange({ dailyLimit: n })}
                >
                  {n}장
                </button>
              )
            })}
          </div>
        </div>

        <p className="field-help sheet-code">초대 코드 {inviteCode}</p>
      </div>
    </div>
  )
}
