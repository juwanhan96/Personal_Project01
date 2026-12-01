// 복사 · 링크 보내기 (초대 코드, 다시 초대 코드, 열쇠 코드가 함께 쓴다)

// 복사에 성공하면 true. 복사할 수 없는 환경이면 직접 복사할 수 있게 창을 띄운다.
export async function copyText(text, promptLabel = '복사해 주세요') {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    window.prompt(promptLabel, text)
    return false
  }
}

// 휴대폰 공유 창(가능하면) → 안 되면 글과 주소를 함께 복사. 복사했으면 true.
export async function shareLink({ text, url }) {
  if (navigator.share) {
    try {
      await navigator.share({ title: '사이', text, url })
    } catch {
      // 공유 창을 닫은 경우
    }
    return false
  }
  return copyText(`${text}\n${url}`, '링크를 복사해 주세요')
}

export const appLink = (query) => `${window.location.origin}${window.location.pathname}?${query}`

// 보기 쉽게 4자리씩 끊어 보여 준다(입력할 때는 하이픈·공백을 무시한다)
export const groupCode = (code) => code.match(/.{1,4}/g).join('-')
