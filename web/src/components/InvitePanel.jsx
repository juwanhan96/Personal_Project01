import { useState } from 'react'
import { INVITE_COPY } from '../lib/messages'
import { appLink, copyText, shareLink } from '../lib/share'

// 초대 코드 보여 주기 + 복사 / 링크 보내기. big=true면 공간을 막 만든 직후의 큰 화면용.
export default function InvitePanel({ code, big = false }) {
  const [copied, setCopied] = useState(false)
  const flash = (ok) => {
    if (!ok) return
    setCopied(true)
    setTimeout(() => setCopied(false), 1500)
  }
  const copy = async () => flash(await copyText(code, '초대 코드를 복사해 주세요'))
  const share = async () => flash(await shareLink({ text: INVITE_COPY.shareText(code), url: appLink(`code=${code}`) }))

  // 카드 화면 위: 한 줄로 작게 (상대를 기다리는 동안만)
  if (!big) {
    return (
      <div className="invite invite-line">
        <span className="invite-title">{INVITE_COPY.waiting}</span>
        <span className="invite-code-small" aria-label={`초대 코드 ${code.split('').join(' ')}`}>
          {code}
        </span>
        <button type="button" className="btn btn-small" onClick={copy}>
          {copied ? INVITE_COPY.copied : '복사'}
        </button>
        <button type="button" className="btn btn-small" onClick={share}>
          보내기
        </button>
      </div>
    )
  }

  return (
    <div className="invite invite-big">
      <p className="invite-code" aria-label={`초대 코드 ${code.split('').join(' ')}`}>
        {code}
      </p>
      <div className="invite-actions">
        <button type="button" className="btn btn-small" onClick={copy}>
          {copied ? INVITE_COPY.copied : '코드 복사'}
        </button>
        <button type="button" className="btn btn-small" onClick={share}>
          초대 링크 보내기
        </button>
      </div>
    </div>
  )
}
