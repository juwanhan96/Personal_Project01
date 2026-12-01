import { useEffect } from 'react'

const SHOW_MS = 4000

// 화면 위에 한 줄 띠로 알림 하나. 몇 초 뒤 저절로 사라지고, 누르면 바로 닫힌다.
// 다음 알림은 App이 차례로 넘겨준다. 지난 알림은 머리글의 종 아이콘에서 다시 본다.
export default function NoticeToast({ notice, onDone }) {
  // 화면이 다시 그려져도 타이머가 처음부터 다시 시작되지 않도록 알림 id가 바뀔 때만 건다
  const id = notice?.id
  useEffect(() => {
    if (!id) return
    const t = setTimeout(() => onDone(id), SHOW_MS)
    return () => clearTimeout(t)
  }, [id, onDone])

  if (!notice) return null
  return (
    <div className="toast-wrap">
      <button type="button" key={notice.id} className="toast" role="status" aria-live="polite" onClick={() => onDone(notice.id)}>
        <span className="toast-dot" aria-hidden />
        <span className="toast-text">{notice.text}</span>
      </button>
    </div>
  )
}
