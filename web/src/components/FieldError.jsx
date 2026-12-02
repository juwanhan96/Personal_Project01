// 입력 칸 바로 아래 안내. 버튼은 비활성으로 두지 않고, 누를 때 빠진 칸에만 띄운다(devlog 19·20).
// tone="info": 잘못이 아닌 짧은 알림(예: "바뀐 내용이 없어요")은 보조 글자색, 느낌표 없이
export default function FieldError({ id, children, tone }) {
  if (!children) return null
  return (
    <p id={id} className={tone === 'info' ? 'field-note' : 'field-error'} role={tone === 'info' ? 'status' : 'alert'}>
      {children}
    </p>
  )
}
