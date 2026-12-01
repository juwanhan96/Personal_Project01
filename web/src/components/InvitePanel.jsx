import { useState } from 'react'
import { INVITE_COPY } from '../lib/messages'

function inviteLink(code) {
  return `${window.location.origin}${window.location.pathname}?code=${code}`
}

// 초대 코드 보여 주기 + 복사 / 링크 보내기. big=true면 공간을 막 만든 직후의 큰 화면용.
export default function InvitePanel({ code, big = false }) {
  const [copied, setCopied] = useState(false)

  async function copy() {
    try {
      await navigator.clipboard.writeText(code)
      setCopied(true)
      setTimeout(() => setCopied(false), 1500)
    } catch {
      window.prompt('초대 코드를 복사해 주세요', code)
    }
  }

  async function share() {
    const data = { title: '우리 사이에', text: INVITE_COPY.shareText(code), url: inviteLink(code) }
    if (navigator.share) {
      try {
        await navigator.share(data)
      } catch {
        // 공유 창을 닫은 경우
      }
      return
    }
    try {
      await navigator.clipboard.writeText(`${data.text}\n${data.url}`)
      setCopied(true)
      setTimeout(() => setCopied(false), 1500)
    } catch {
      window.prompt('초대 링크를 복사해 주세요', data.url)
    }
  }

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
