import { Check, Clock, Lock } from 'lucide-react'
import type { PublicAccount } from '@shared/types'
import { Btn } from '../components/N'
import { Banner } from '../components/Banner'
import { Coin } from '../components/Coin'
import { LinkGate } from '../components/LinkGate'
import { useStore } from '../lib/loadout'
import { useIdentity } from '../lib/identity'
import { toast } from '../lib/toast'
import { COOLDOWN_MS, MAX_DAY, MAX_REWARD, claimDaily, fmtWait, rewardFor, rewardStatus, useNow, useRewards } from '../lib/rewards'

/** Rewards: one daily reward on a 24-hour timer, with a streak that grows the amount until day 15. */
export function Rewards({ account }: { account: PublicAccount | null }) {
  const st = useStore()
  const rs = useRewards()
  const idn = useIdentity()
  const now = useNow(!rewardStatus(rs).ready)   // ticks only while the timer is counting down
  const info = rewardStatus(rs, Math.max(now, Date.now() - 1500))
  const waiting = !info.ready

  const take = () => { const c = claimDaily(); if (c) toast(`Daily reward: +${c} coins`) }

  if (idn.access === 'locked' || idn.access === 'none') {
    return (
      <div className="page questpg">
        <div className="qhead">
          <Banner mc="1.21.1" />
          <div className="qht"><h1 className="wtitle">Rewards</h1><p>A daily reward in coins for coming back.</p></div>
        </div>
        <LinkGate account={account} what="coins and the daily reward" />
      </div>)
  }

  const pct = info.ready ? 100 : Math.max(0, Math.min(100, (1 - info.waitMs / COOLDOWN_MS) * 100))
  const shownDay = info.ready ? info.day : info.streak   // while waiting, the day that was just taken
  return (
    <div className="page questpg rwpg">
      <div className="qhead">
        <Banner mc="1.21.1" />
        <div className="qht">
          <h1 className="wtitle">Rewards</h1>
          <p>Take your reward every 24 hours. It grows with your streak until day {MAX_DAY}, then stays at {MAX_REWARD} coins.</p>
        </div>
        <span className="coinpill"><Coin size={22} />{st.coins.toLocaleString()}</span>
      </div>

      <section className="rwcard" aria-label="Daily reward">
        <div className="rwmain">
          <span className="rwcoin"><Coin size={64} /></span>
          <div className="rwtxt">
            <small>{info.streak > 0 ? `Day ${info.streak} streak` : 'Start your streak'}</small>
            <h2>{info.ready ? `${info.coins} coins ready` : `Next reward in ${fmtWait(info.waitMs)}`}</h2>
            <p>{info.ready
              ? (info.streak > 0 ? `Day ${info.day} of your streak. Take it now to keep the streak going.` : 'Take your first reward now and come back in 24 hours.')
              : `You took day ${info.streak}. Come back when the timer ends, and within 24 hours after, to keep your streak.`}</p>
            <div className="rwbar" role="progressbar" aria-label="Time until the next reward" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(pct)}><i style={{ width: `${pct}%` }} /></div>
          </div>
          <Btn v="primary" className="big rwbtn" disabled={!info.ready} onClick={take}>
            {info.ready ? <>Claim {info.coins} coins</> : <><Clock size={15} /> {fmtWait(info.waitMs)}</>}
          </Btn>
        </div>

        <div className="rwdays" aria-label={`Reward for each streak day, up to day ${MAX_DAY}`}>
          {Array.from({ length: MAX_DAY }, (_, i) => i + 1).map(n => {
            const past = n <= shownDay && (n < info.day || !info.ready)
            const next = info.ready ? n === info.day : n === info.streak + 1
            return (
              <div key={n} className={`rwday${past ? ' past' : ''}${next ? ' next' : ''}${n === MAX_DAY ? ' max' : ''}`} title={`Day ${n}${n === MAX_DAY ? ' and every day after' : ''}: ${rewardFor(n)} coins`}>
                <small>{n === MAX_DAY ? `${n}+` : n}</small>
                <b>{rewardFor(n)}</b>
                {past && <span className="qtick"><Check size={10} strokeWidth={3} /></span>}
              </div>)
          })}
        </div>
        {waiting && <p className="rwnote">Tomorrow's reward: <b>{info.coins} coins</b></p>}
      </section>

      <p className="qnote"><Lock size={13} /> Coins belong to {idn.discord ? 'your linked Discord account' : 'your Microsoft account'} and stay on this device until PvpRac servers launch.</p>
    </div>
  )
}
