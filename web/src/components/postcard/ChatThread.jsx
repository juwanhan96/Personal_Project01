import { AnswerBody } from '../AnswerView'
import HeartProfile from '../pixel/HeartProfile'
import { PixelArt } from '../pixel/Pixel'
import { sealHalf, sealRows } from '../../lib/pixels'
import { POSTCARD_COPY } from '../../lib/messages'

const PARTNER_SEAL = sealRows('s', 'd')
const SEAL_LEFT = sealHalf(PARTNER_SEAL, 'left')
const SEAL_RIGHT = sealHalf(PARTNER_SEAL, 'right')

// 상대 답장이 도착했지만 아직 열지 않았을 때: 흐릿하게 가린 '빈 막대'만 그린다.
// 상대 답 내용은 서버가 공개 전에는 보내지 않으므로 여기에도 없다(연출일 뿐).
function SealedBars() {
  return (
    <span className="sealed-bars" aria-hidden>
      <i style={{ width: '92%' }} />
      <i style={{ width: '70%' }} />
      <i style={{ width: '48%' }} />
    </span>
  )
}

// 답장은 말풍선 대화로: 상대는 왼쪽(엽서 종이색), 나는 오른쪽(연한 테라코타). 옆에는 각자의 하트 프로필.
// partner: { submitted, answer } / opened: 내가 [서로의 답장 열기]를 눌렀는지 / justOpened: 방금 눌러서 인장이 깨지는 연출을 보여 줄지
export default function ChatThread({ question, mine, partner, opened, justOpened, partnerName, closed }) {
  const them = partnerName ?? '상대'
  const revealed = Boolean(opened && partner.answer)
  return (
    <div className="chat">
      <div className="chat-row is-me anim-rise">
        <HeartProfile tone="me" />
        <div className="bubble">
          <AnswerBody question={question} answer={mine} />
          {!revealed && <p className="bubble-note">{POSTCARD_COPY.onlyMe}</p>}
        </div>
      </div>

      {revealed ? (
        <div className="chat-row anim-rise">
          <HeartProfile tone="partner" />
          <div className="bubble">
            <AnswerBody question={question} answer={partner.answer} />
            {justOpened && (
              <span className="bubble-seal is-breaking" aria-hidden>
                <span className="seal-half seal-left">
                  <PixelArt rows={SEAL_LEFT} scale={2} />
                </span>
                <span className="seal-half seal-right">
                  <PixelArt rows={SEAL_RIGHT} scale={2} />
                </span>
              </span>
            )}
          </div>
        </div>
      ) : partner.submitted ? (
        <div className="chat-row anim-rise">
          <HeartProfile tone="partner" />
          <div className="bubble is-sealed" role="img" aria-label={POSTCARD_COPY.sealedLabel(them)}>
            <SealedBars />
            <span className="bubble-seal anim-stamp" aria-hidden>
              <PixelArt rows={PARTNER_SEAL} scale={2} />
            </span>
          </div>
        </div>
      ) : (
        <div className="chat-row">
          <HeartProfile tone="partner" />
          <div className="bubble is-waiting">
            <p>{closed ? POSTCARD_COPY.partnerMissed(them) : POSTCARD_COPY.writing(them)}</p>
          </div>
        </div>
      )}
    </div>
  )
}
