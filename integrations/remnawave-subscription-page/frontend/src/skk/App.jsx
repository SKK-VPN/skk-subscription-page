import React, { useEffect, useRef, useState } from 'react'
import {
  ArrowUpRight, ChevronDown, Copy, Download, Laptop, Monitor, Plus,
  QrCode, Smartphone, SmartphoneNfc, Tv, UserRound, X
} from 'lucide-react'
import QR from './Qr'
import './style.css'
import Earth from './Earth'
import logo from './logo.svg'
import { detect } from './detect.js'
import { PLATFORM_GUIDES } from '../../../../../apps/web/src/features/subscription/clientApps'
import { copySubscriptionUrl, getSubscriptionImportLink } from './subscription-actions.js'

const account = 'https://app.skkvpn.my'
const support = 'https://t.me/skk_manager'
const source = 'https://github.com/SKK-VPN/skk-subscription-page'
const guides = Object.fromEntries(PLATFORM_GUIDES.map(guide => [guide.key, guide]))
const devices = [
  ['ios', 'iPhone', Smartphone, 'UXWay', 'App Store', ['INCY', 'Happ'], 'Разрешите добавить конфигурацию VPN и нажмите кнопку подключения в UXWay.'],
  ['android', 'Android', SmartphoneNfc, 'UXWay', 'Google Play', ['INCY', 'Happ', 'Prizrak Box'], 'Выберите локацию и нажмите кнопку подключения в UXWay.'],
  ['macos', 'Mac', Laptop, 'Prizrak Box', 'GitHub', ['Flowvy', 'Happ'], 'Откройте Prizrak Box, выберите локацию и включите подключение.', 'Для macOS 12 и новее. Выберите macos-arm64.dmg для Apple Silicon или macos-amd64.dmg для Intel.'],
  ['windows', 'Windows', Monitor, 'Prizrak Box', 'GitHub', ['Flowvy', 'Happ'], 'Выберите локацию и включите подключение в Prizrak Box.', 'Скачайте и запустите windows-amd64.msi.'],
  ['tv', 'ТВ', Tv, 'Happ TV', 'Инструкция', [], 'После привязки VPN включится на телевизоре автоматически.', 'На телевизоре откройте Google Play и найдите Happ.']
]
const storeFor = id => id === 'tv' ? 'https://www.happ.su/main/faq/android-tv' : guides[id]?.downloadUrl
const importFor = (id, url) => guides[id]?.importLink?.(url)

function readPageData() {
  try {
    const encoded = document.getElementById('sbpg')?.dataset.panel
    if (!encoded) return null
    const parsed = JSON.parse(atob(encoded))
    if (!['active', 'expired', 'unavailable'].includes(parsed.status)) return null
    if (parsed.status !== 'unavailable') {
      const date = new Date(parsed.expiresAt)
      if (!Number.isFinite(date.getTime())) return null
      if (parsed.status === 'active') {
        const url = new URL(parsed.subscriptionUrl)
        if (url.protocol !== 'https:' || url.hostname !== 'info.netroute.cc' || url.search || url.hash || url.username || url.password) return null
      }
    }
    return parsed
  } catch {
    return null
  }
}

function Link({ path = '', children, className = '' }) {
  return <a className={className} href={account + path} target="_blank" rel="noreferrer">{children}<ArrowUpRight size={17}/></a>
}
function Step({ title, children }) {
  return <li><h3>{title}</h3>{children}</li>
}
function Setup({ notify, move, initial, subscriptionUrl }) {
  const [index, setIndex] = useState(initial)
  const [id, label, , app, store, alts, end, install] = devices[index]
  const tv = id === 'tv'
  function select(i) { if (i === index) return; move(i > index ? 1 : -1); setIndex(i) }
  async function copy() {
    try { await copySubscriptionUrl(subscriptionUrl); notify('Ссылка скопирована.') }
    catch { notify('Не удалось скопировать. Откройте ссылку вручную ниже.') }
  }
  const importLink = getSubscriptionImportLink(id, subscriptionUrl)
  return <section className="setup">
    <h2>Подключить устройство</h2>
    <div className="switch" role="group" aria-label="Устройство" style={{'--index': index}}>
      {devices.map(([key, name, Icon], i) => <button key={key} aria-pressed={index === i} onClick={() => select(i)} onKeyDown={e => {
        if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) return
        e.preventDefault()
        const next = e.key === 'Home' ? 0 : e.key === 'End' ? 4 : (i + (e.key === 'ArrowLeft' ? 4 : 1)) % 5
        select(next); e.currentTarget.parentElement.querySelectorAll('button')[next].focus()
      }}><Icon size={20} strokeWidth={1.7}/>{name}</button>)}
    </div>
    <div key={id} className="guide" aria-live="polite" aria-label={label}>
      <ol>
        <Step title={'Установите ' + app + (tv ? ' на ТВ' : '')}>
          {install && <p>{install}</p>}
          <a className="btn secondary" href={storeFor(id)} target="_blank" rel="noreferrer"><Download size={17}/>{tv ? 'Инструкция для Android TV' : ('Скачать ' + (store === 'GitHub' ? 'с ' : 'из ') + store)}<ArrowUpRight size={17}/></a>
        </Step>
        {tv ? <Step title="Свяжите телевизор">
          <p>Войдите в личный кабинет и в разделе «Устройства» введите пятизначный код с экрана ТВ.</p>
          <Link path="/devices" className="btn primary">Открыть устройства</Link>
        </Step> : <Step title="Добавьте подписку">
          <p>Подтвердите импорт в {app} или скопируйте ссылку вручную.</p>
          {importLink && <a className="btn primary" href={importLink}><Plus size={18}/>Импортировать в {app}</a>}
          <div className="actions"><button className="copy" onClick={copy}><Copy size={16}/>Скопировать ссылку</button><QR subscriptionUrl={subscriptionUrl}/></div>
          <details className="manual-link"><summary>Ссылка вручную<ChevronDown size={18}/></summary><input aria-label="Ссылка подписки" readOnly value={subscriptionUrl} onFocus={e => e.currentTarget.select()}/></details>
        </Step>}
        <Step title={tv ? 'Дождитесь подключения' : 'Включите VPN'}><p>{end}</p></Step>
      </ol>
      {alts.length > 0 && <details>
        <summary>Другие приложения<ChevronDown size={18}/></summary>
        <p>Для {label} также подойдут {alts.length > 1 ? alts.slice(0, -1).join(', ') + ' и ' + alts.at(-1) : alts[0]}. Скопируйте ссылку и вставьте её в приложении при добавлении подписки.</p>
        <button className="copy" onClick={copy}><Copy size={16}/>Скопировать ссылку</button>
      </details>}
    </div>
  </section>
}

function Expiry({ value }) {
  return new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'long', year: 'numeric' }).format(new Date(value))
}

export function App({ data = readPageData() }) {
  const valid = data && ['active', 'expired', 'unavailable'].includes(data.status) ? data : { status: 'unavailable' }
  const unavailable = valid.status === 'unavailable'
  const expired = valid.status === 'expired'
  const initial = detect()
  const [toast, setToast] = useState('')
  const timer = useRef()
  const pass = useRef()
  function move(dir) {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches || !pass.current) return
    const globe = pass.current.querySelector('.orbit')
    globe.getAnimations().forEach(a => a.cancel())
    globe.animate([{transform: 'rotate(0)'}, {transform: 'rotate(' + dir * 4 + 'deg) scale(1.018)', offset: .34}, {transform: 'rotate(0)'}], {duration: 810, easing: 'cubic-bezier(.25,.75,.35,1)'})
  }
  function notify(text) { clearTimeout(timer.current); setToast(text); timer.current = setTimeout(() => setToast(''), 3100) }
  useEffect(() => () => clearTimeout(timer.current), [])
  return <>
    <header><a className="brand" href={account + '/'} target="_blank" rel="noreferrer" aria-label="Сайт SKK VPN"><span><img src={logo} alt=""/></span>SKK <b>VPN</b></a><Link className="account"><UserRound size={17}/>Личный кабинет</Link></header>
    <div className={(expired ? 'layout expired' : 'layout') + (unavailable ? ' unavailable' : '')}>
      <section className="pass" ref={pass}>
        <Earth/>
        <div className="status" key={valid.status}>
          <h1><i/>{unavailable ? 'Ссылка недоступна' : expired ? 'Подписка истекла' : 'Подписка активна'}</h1>
          {!unavailable && <p>{expired ? 'Истекла ' : 'До '}{<Expiry value={valid.expiresAt}/>}</p>}
          {valid.status === 'active' && <Link className="renew" path="/billing">Продлить</Link>}
          {unavailable && <p>Откройте личный кабинет или напишите в поддержку.</p>}
        </div>
      </section>
      {unavailable ? <section className="setup restore"><h2>Нужна помощь?</h2><p>Проверьте ссылку или обратитесь в поддержку SKK VPN.</p><a className="btn primary" href={support} target="_blank" rel="noreferrer">Написать в поддержку<ArrowUpRight size={17}/></a></section>
        : expired ? <section className="setup restore"><h2>Продлите подписку</h2><p>Войдите в личный кабинет, откройте раздел оплаты и выберите тариф. После оплаты вернитесь на эту страницу и обновите её.</p><Link className="btn primary" path="/billing">Продлить в личном кабинете</Link></section>
          : <Setup notify={notify} move={move} initial={initial} subscriptionUrl={valid.subscriptionUrl}/>}
    </div>
    <footer>
      <a href={support} target="_blank" rel="noreferrer">Поддержка<ArrowUpRight size={15}/></a>
      <a href={source} target="_blank" rel="noreferrer">Исходный код и лицензии<ArrowUpRight size={15}/></a>
      <small>© 2025 Remnawave · AGPL-3.0-only · Без гарантий</small>
    </footer>
    <div className={'toast' + (toast ? ' visible' : '')} role="status">{toast}</div>
  </>
}
