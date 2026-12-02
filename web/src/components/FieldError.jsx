// 입력 칸 바로 아래 안내. 버튼은 비활성으로 두지 않고, 누를 때 빠진 칸에만 띄운다(devlog 19).
export default function FieldError({ id, children }) {
  if (!children) return null
  return (
    <p id={id} className="field-error" role="alert">
      {children}
    </p>
  )
}
