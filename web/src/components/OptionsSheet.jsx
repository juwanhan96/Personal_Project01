import ChoiceGroup from './ChoiceGroup'
import { AccountSection, KeySection, LeaveSection, RejoinSection } from './AccountPanels'
import { CHURCH_CHOICES, FAITH_CHOICES, KIDS_CHOICES, MAILBOX_COPY, NEXT_COPY, OPTION_COPY, weddingStatus } from '../lib/messages'

// 옵션: 내 계정 / 질문 방향(고르는 즉시 서버에 저장) / 하루 카드 수 / 다시 초대하기 / 열쇠 코드 / 나가기
// onNewSpace: 새 사이 만들기(시작 화면으로), onMailbox: 우편함(사이가 2개 이상일 때만)
export default function OptionsSheet({ me, token, onChange, onMe, onLogin, onLeft, onClose, onNewSpace, onMailbox, busy, error }) {
  const { options, relation, inviteCode } = me.space
  const wedding = weddingStatus(options, me.partner?.nickname)

  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <div className="sheet" role="dialog" aria-modal="true" aria-label="옵션" onClick={(e) => e.stopPropagation()}>
        <div className="sheet-head">
          <h2>옵션</h2>
          <button type="button" className="notice-close" aria-label="닫기" onClick={onClose}>
            ×
          </button>
        </div>
        <AccountSection account={me.account} onLogin={onLogin} />

        <h3 className="sheet-section">질문 방향</h3>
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

        <h3 className="sheet-section">쓰던 공간으로 돌아오기</h3>
        {/* 처음 초대 코드는 상대가 들어오기 전에만 보여 준다(다시 들어올 때 재사용하지 않음) */}
        {me.partner ? (
          <RejoinSection me={me} token={token} onMe={onMe} />
        ) : (
          <p className="field-help sheet-code">처음 초대 코드 {inviteCode}</p>
        )}
        <KeySection token={token} />
        <h3 className="sheet-section">{MAILBOX_COPY.optionsTitle}</h3>
        <p className="field-help">{MAILBOX_COPY.optionsHelp}</p>
        <div className="invite-actions">
          <button type="button" className="btn btn-small" onClick={onNewSpace}>
            {MAILBOX_COPY.newSpace}
          </button>
          {onMailbox && (
            <button type="button" className="btn btn-small" onClick={onMailbox}>
              {MAILBOX_COPY.optionsMailbox}
            </button>
          )}
        </div>
        <LeaveSection account={me.account} token={token} onLeft={onLeft} />
      </div>
    </div>
  )
}
