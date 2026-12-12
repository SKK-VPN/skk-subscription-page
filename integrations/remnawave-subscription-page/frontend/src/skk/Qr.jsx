import React, { useRef, useState } from 'react'
import { QrCode, X } from 'lucide-react'
import { createSubscriptionQrSvg } from './subscription-actions.js'

export default function QR({ subscriptionUrl }) {
  const dialog = useRef()
  const trigger = useRef()
  const [svg, setSvg] = useState('')
  function close() {
    const node = dialog.current
    if (!node.open) return
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) { node.close(); return }
    node.animate([{opacity: 1, transform: 'translateY(0)'}, {opacity: 0, transform: 'translateY(12px)'}], {duration: 155, easing: 'ease-out'}).onfinish = () => node.close()
  }
  function open() {
    setSvg(createSubscriptionQrSvg(subscriptionUrl))
    dialog.current.showModal()
  }
  function trap(e) {
    if (e.key !== 'Tab') return
    const elements = [...dialog.current.querySelectorAll('button')]
    if (e.shiftKey && document.activeElement === elements[0]) { e.preventDefault(); elements.at(-1).focus() }
    else if (!e.shiftKey && document.activeElement === elements.at(-1)) { e.preventDefault(); elements[0].focus() }
  }
  return <>
    <button className="qr-button" ref={trigger} aria-haspopup="dialog" onClick={open}><QrCode size={18}/>QR-код</button>
    <dialog ref={dialog} aria-labelledby="qr-heading" aria-describedby="qr-description" onKeyDown={trap} onCancel={e => {e.preventDefault(); close()}} onClick={e => {if (e.target === dialog.current) close()}} onClose={() => trigger.current.focus({preventScroll: true})}>
      <div className="qr-sheet">
        <div className="qr-head"><h2 id="qr-heading">QR-код подписки</h2><button aria-label="Закрыть" onClick={close}><X size={21}/></button></div>
        <p id="qr-description">В приложении VPN выберите сканирование QR-кода и наведите камеру на экран.</p>
        <div className="qr-paper"><img width="370" height="370" src={`data:image/svg+xml;utf8,${encodeURIComponent(svg)}`} alt="QR-код с вашей ссылкой подписки"/></div>
        <button className="qr-destination" onClick={close}>Закрыть</button>
      </div>
    </dialog>
  </>
}
