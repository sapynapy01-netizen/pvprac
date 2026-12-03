import { useState } from 'react'
import { Check, Clock, Globe, House, Layers, Lock, Package, Play, ShoppingBag, Shirt, Star, ArrowRight } from 'lucide-react'
import type { PublicAccount } from '@shared/types'
import { Btn } from '../components/N'
import { Banner } from '../components/Banner'
import { Coin } from '../components/Coin'
import { LinkGate } from '../components/LinkGate'
import type { Page } from '../components/TitleBar'
import { useStore } from '../lib/loadout'
import { useIdentity, linkDiscord } from '../lib/identity'
import { toast } from '../lib/toast'
import { QUESTS, STREAK, claim, claimDaily, isClaimed, isDone, progress, resetsIn, streakInfo, useQuests, type Quest } from '../lib/quests'

const ICONS: Record<Quest['icon'], React.ReactNode> = {
  play: <Play size={20} />, clock: <Clock size={20} />, mod: <Package size={20} />, version: <Layers size={20} />, shirt: <Shirt size={20} />,
  bag: <ShoppingBag size={20} />, home: <House size={20} />, discord: <Globe size={20} />, star: <Star size={20} />
}

/** Quests: a daily reward with a streak, and quests that finish by themselves when the player does the thing in the launcher. */
export function Quests({ account, onPage }: { account: PublicAccount | null; onPage: (p: Page) => void }) {
  const st = useStore()
  const q = useQuests()
  const idn = useIdentity()
  const linked = !!idn.discord
  const [busy, setBusy] = useState(false)
  const info = streakInfo(q)
  const left = resetsIn()
  const daily = QUESTS.filter(x => x.kind === 'daily')
  const starter = QUESTS.filter(x => x.kind === 'starter')
  const doneCount = QUESTS.filter(x => isClaimed(x, q)).length

  const takeDaily = () => { const c = claimDaily(); if (c) toast(`Daily reward: +${c} coins`) }
  const take = (x: Quest) => { const c = claim(x.id); if (c) toast(`${x.title}: +${c} coins`) }
  const link = async () => {
    if (!account) return
    setBusy(true)
    const r = await linkDiscord(account.id)
    setBusy(false)
    toast(r.ok ? `Discord linked: ${r.user.globalName ?? r.user.username}` : r.reason === 'closed' ? 'Open the Discord app on this PC, then try again' : 'Could not link that Discord account')
  }

  const action = (x: Quest) => {
    if (isClaimed(x, q)) return <Btn disabled className="qbtn"><Check size={15} /> Claimed</Btn>
    if (isDone(x, q, linked)) return <Btn v="primary" className="qbtn" onClick={() => take(x)}>Claim</Btn>
    if (x.id === 's-discord') return <Btn className="qbtn" disabled={busy} onClick={() => void link()}>{busy ? 'Looking…' : 'Connect'}</Btn>
    return x.go ? <Btn className="qbtn" onClick={() => onPage(x.go as Page)}>Go <ArrowRight size={14} /></Btn> : null
  }

  const card = (x: Quest) => {
    const p = progress(x, q, linked)
    const done = isDone(x, q, linked), got = isClaimed(x, q)
    return (
      <div key={x.id} className={`qcard${done ? ' done' : ''}${got ? ' got' : ''}`}>
        <span className="qico">{ICONS[x.icon]}</span>
        <div className="qtxt">
          <b>{x.title}</b>
          <small>{x.id === 's-discord' && idn.discord ? `Linked as ${idn.discord.globalName ?? idn.discord.username}` : x.desc}</small>
          <div className="qbar"><i style={{ width: `${(p / x.goal) * 100}%` }} /></div>
          <em>{p.toLocaleString()} / {x.goal.toLocaleString()}</em>
        </div>
        <div className="qside">
          <span className="qreward"><Coin size={20} />+{x.coins}</span>
          {action(x)}
        </div>
      </div>
    )
  }

  if (idn.access === 'locked' || idn.access === 'none') {
    return (
      <div className="page questpg">
        <div className="qhead">
          <Banner mc="1.21.1" />
          <div className="qht"><h1 className="wtitle">Quests</h1><p>Do things in the launcher and earn coins. Quests finish on their own.</p></div>
        </div>
        <LinkGate account={account} what="coins, quests and cosmetics" />
      </div>)
  }

  return (
    <div className="page questpg">
      <div className="qhead">
        <Banner mc="1.21.1" />
        <div className="qht">
          <h1 className="wtitle">Quests</h1>
          <p>Do things in the launcher and earn coins. Quests finish on their own.</p>
        </div>
        <span className="coinpill"><Coin size={22} />{st.coins.toLocaleString()}</span>
      </div>

      <section className="qdaily" aria-label="Daily reward">
        <div className="qdh">
          <div><h2>Daily reward</h2><small>{info.count > 0 ? `${info.count}-day streak` : 'Come back every day to build a streak'}. Miss a day and it starts over.</small></div>
          <Btn v="primary" className="big" disabled={info.taken} onClick={takeDaily}>{info.taken ? 'Come back tomorrow' : `Claim ${STREAK[info.next]} coins`}</Btn>
        </div>
        <div className="qdays">
          {STREAK.map((c, i) => {
            const past = info.taken ? i <= info.next : i < info.next
            const today = !info.taken && i === info.next
            return (
              <div key={i} className={`qday${past ? ' past' : ''}${today ? ' today' : ''}${i === STREAK.length - 1 ? ' big' : ''}`}>
                <small>Day {i + 1}</small>
                <Coin size={i === STREAK.length - 1 ? 34 : 28} />
                <b>+{c}</b>
                {past && <span className="qtick"><Check size={12} strokeWidth={3} /></span>}
              </div>)
          })}
        </div>
      </section>

      <div className="qsec"><h2>Daily quests</h2><small>Resets in {left.h}h {String(left.m).padStart(2, '0')}m</small></div>
      <div className="qgrid">{daily.map(card)}</div>

      <div className="qsec"><h2>Getting started</h2><small>{doneCount} of {QUESTS.length} quests claimed</small></div>
      <div className="qgrid">{starter.map(card)}</div>

            <p className="qnote"><Lock size={13} /> Coins and quest progress belong to {idn.access === 'premium' ? 'your Microsoft account' : 'the linked Discord account'} and stay on this device until PvpRac servers launch.</p>
    </div>
  )
}
