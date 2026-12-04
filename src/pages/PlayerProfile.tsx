import { useState } from 'react'
import { Check, Clock, Copy, Flag, Gauge, Globe, Layers, Lock, Package, Play, Shirt, ShieldCheck, Star } from 'lucide-react'
import type { Profile, PublicAccount } from '@shared/types'
import { Btn } from '../components/N'
import { Banner } from '../components/Banner'
import { Coin } from '../components/Coin'
import { CosmeticArt } from '../components/CosmeticArt'
import { NModel } from '../components/NModel'
import type { Page } from '../components/TitleBar'
import { bannerSpec } from '../lib/banners'
import { CATS, COSMETICS, RARITY, byId } from '../lib/cosmetics'
import { useStore } from '../lib/loadout'
import { useIdentity } from '../lib/identity'
import { openSignInDialog } from '../lib/pvauth'
import { MAX_DAY, fmtWait, rewardStatus, useNow, useRewards } from '../lib/rewards'
import { ago, averageMs, fmtMs, fmtPlay, useStats } from '../lib/stats'
import { useNocturne } from '../lib/prefs'
import { toast } from '../lib/toast'
import { useSkin } from './Home'

/** 32 hex digits as a dashed UUID (offline ids that are not 32 digits are shown as they are). */
const dashed = (u: string) => /^[0-9a-f]{32}$/i.test(u) ? `${u.slice(0, 8)}-${u.slice(8, 12)}-${u.slice(12, 16)}-${u.slice(16, 20)}-${u.slice(20)}` : u

function Stat({ icon, label, value, sub }: { icon: React.ReactNode; label: string; value: string; sub: string }) {
  return (
    <div className="pp-stat">
      <span className="pp-sico">{icon}</span>
      <div><small>{label}</small><b>{value}</b><em>{sub}</em></div>
    </div>)
}

/** The player's profile: skin, play time, launches, launch speed, versions, wardrobe, coins and account details. */
export function PlayerProfile({ account, profiles, onPage, onOpenProfile }: { account: PublicAccount | null; profiles: Profile[]; onPage: (p: Page) => void; onOpenProfile: (id: string) => void }) {
  const [n] = useNocturne()
  const st = useStore()
  const rewards = useRewards()
  const idn = useIdentity()
  const stats = useStats(account?.id ?? null)
  const skin = useSkin(account)
  const [yaw, setYaw] = useState(-18)

  if (!account) {
    return (
      <div className="page ppg">
        <div className="pp-empty"><Lock size={30} /><b>No account yet</b><small>Add a Microsoft or offline account from the account menu at the top right to see your profile.</small></div>
      </div>)
  }

  const open = idn.access === 'account'
  const total = profiles.reduce((a, x) => a + (x.playSeconds ?? 0), 0)
  const recent = [...profiles].filter(x => !!x.lastPlayed).sort((a, b) => (b.lastPlayed ?? '').localeCompare(a.lastPlayed ?? ''))[0]
  const top = [...profiles].filter(x => (x.playSeconds ?? 0) > 0).sort((a, b) => (b.playSeconds ?? 0) - (a.playSeconds ?? 0)).slice(0, 5)
  const topMax = Math.max(1, ...top.map(x => x.playSeconds ?? 0))
  const avg = averageMs(stats)
  const slowest = stats.launchMs.length ? Math.max(...stats.launchMs) : null
  const bars = stats.launchMs.slice(-14)
  const barMax = Math.max(1, ...bars)
  const equipped = CATS.map(c => st.equipped[c.id]).filter(Boolean).map(id => byId(id as string)).filter((x): x is NonNullable<typeof x> => !!x)
  const now = useNow(!rewardStatus(rewards).ready)
  const rw = rewardStatus(rewards, Math.max(now, Date.now() - 1500))
  const offline = account.type === 'offline'
  const copy = () => { void navigator.clipboard?.writeText(dashed(account.uuid)).then(() => toast('UUID copied'), () => toast('Could not copy')) }
  const holder = idn.access === 'account' ? `PvpRac account ${idn.pv?.name ?? ''}` : 'Nothing yet: sign in to PvpRac'

  return (
    <div className="page ppg">
      <section className="pp-hero" aria-label="Player">
        <Banner mc={recent?.mcVersion ?? '1.21.1'} />
        <div className="pp-stage" title="Drag to rotate">
          <NModel loadout={st.equipped} flat noAuto className="stand" skinUrl={skin?.dataUrl} slim={n.slim === 'auto' ? !!skin?.slim : n.slim === 'slim'} yaw={yaw} onYaw={setYaw} />
        </div>
        <div className="pp-id">
          <small>PLAYER PROFILE</small>
          <h1>{account.name}</h1>
          <div className="pp-badges">
            <span className="pp-b"><ShieldCheck size={14} />{offline ? 'Offline account' : 'Microsoft account'}</span>
            <span className={`pp-b${idn.pv ? ' ok' : ''}`}><Globe size={14} />{idn.pv ? `PvpRac: ${idn.pv.name}` : 'Not signed in to PvpRac'}</span>
            <span className="pp-b"><Clock size={14} />Using PvpRac since {new Date(stats.since).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' })}</span>
          </div>
          <div className="pp-uuid"><span>UUID</span><code>{dashed(account.uuid)}</code><button type="button" className="nb sqs" aria-label="Copy UUID" title="Copy UUID" onClick={copy}><Copy size={14} /></button></div>
          <div className="pp-actions">
            <Btn onClick={() => onPage('wardrobe')}><Shirt size={16} /> Wardrobe</Btn>
            <Btn onClick={() => onPage('store')}><Package size={16} /> Store</Btn>
            <Btn onClick={() => onPage('rewards')}><Star size={16} /> Rewards</Btn>
          </div>
        </div>
        <div className="pp-bal">
          {open
            ? <button type="button" className="coinpill" title="Open Rewards" aria-label={`${st.coins.toLocaleString()} coins, open Rewards`} onClick={() => onPage('rewards')}><Coin size={28} /><span>{st.coins.toLocaleString()}</span></button>
            : <button type="button" className="coinpill link" title="Open Rewards" onClick={() => onPage('rewards')}><Lock size={18} /><span>Sign in</span></button>}
        </div>
      </section>

      <section className="pp-stats" aria-label="Statistics">
        <Stat icon={<Clock size={20} />} label="Play time" value={fmtPlay(total)} sub={profiles.length === 1 ? 'Across 1 version' : `Across ${profiles.length} versions`} />
        <Stat icon={<Play size={20} />} label="Launches" value={String(stats.launches)} sub={stats.lastLaunch ? `Last ${ago(stats.lastLaunch)}` : 'None recorded yet'} />
        <Stat icon={<Gauge size={20} />} label="Average launch" value={fmtMs(avg)} sub={avg === null ? 'Play to start measuring' : `Over ${stats.launchMs.length} launch${stats.launchMs.length === 1 ? '' : 'es'}`} />
        <Stat icon={<Star size={20} />} label="Fastest launch" value={fmtMs(stats.fastest)} sub={slowest === null ? 'Play to start measuring' : `Slowest ${fmtMs(slowest)}`} />
        <Stat icon={<Layers size={20} />} label="Sessions" value={String(stats.sessions)} sub={stats.sessions ? `${fmtPlay(stats.sessionSec / stats.sessions)} on average` : 'None recorded yet'} />
        <Stat icon={<Flag size={20} />} label="Longest session" value={stats.longestSec ? fmtPlay(stats.longestSec) : 'No data'} sub={recent ? `Last played ${ago(recent.lastPlayed)}` : 'Not played yet'} />
      </section>

      <div className="pp-cols">
        <section className="pp-card" aria-label="Launch times">
          <header><h2>Launch times</h2><small>Press Play to the game opening</small></header>
          {bars.length === 0
            ? <div className="pp-none"><Gauge size={22} /><span>Your launch times will appear here after you play.</span></div>
            : <>
              <div className="pp-chart" role="img" aria-label={`Last ${bars.length} launch times, average ${fmtMs(avg)}`}>
                {bars.map((ms, i) => <i key={i} style={{ height: `${Math.max(8, (ms / barMax) * 100)}%` }} title={fmtMs(ms)} className={i === bars.length - 1 ? 'last' : ''} />)}
              </div>
              <div className="pp-legend"><span>Fastest <b>{fmtMs(stats.fastest)}</b></span><span>Average <b>{fmtMs(avg)}</b></span><span>Slowest <b>{fmtMs(slowest)}</b></span></div>
            </>}
        </section>

        <section className="pp-card" aria-label="Most played versions">
          <header><h2>Most played versions</h2><small>{top.length ? `${fmtPlay(total)} in total` : 'Nothing played yet'}</small></header>
          {top.length === 0
            ? <div className="pp-none"><Layers size={22} /><span>Versions you play will be listed here.</span></div>
            : <ul className="pp-vers">
              {top.map(v => (
                <li key={v.id}>
                  <button type="button" onClick={() => onOpenProfile(v.id)}>
                    <span className="pp-vth" style={bannerSpec(v.mcVersion).style} aria-hidden="true" />
                    <span className="pp-vt"><b>{v.name}</b><small>{v.loader === 'fabric' ? 'Fabric' : 'Vanilla'} · Minecraft {v.mcVersion}{stats.byVersion[v.mcVersion] ? ` · ${stats.byVersion[v.mcVersion]} launch${stats.byVersion[v.mcVersion] === 1 ? '' : 'es'}` : ''}</small><i><u style={{ width: `${((v.playSeconds ?? 0) / topMax) * 100}%` }} /></i></span>
                    <span className="pp-vtime">{fmtPlay(v.playSeconds ?? 0)}</span>
                  </button>
                </li>))}
            </ul>}
        </section>

        <section className="pp-card" aria-label="Wardrobe">
          <header><h2>Wardrobe</h2><small>{open ? `${st.owned.length} of ${COSMETICS.length} cosmetics owned` : 'Locked'}</small></header>
          {!open
            ? <div className="pp-none lock"><Lock size={22} /><span>{(idn.why === 'other-ign' || idn.why === 'unlinked') ? `${idn.boundName ? `Your PvpRac account is linked to ${idn.boundName}.` : 'Your PvpRac account is not linked to a Minecraft name.'} Transfer it to this name to use cosmetics here.` : 'Cosmetics are saved on your PvpRac account. Sign in to use them.'}</span><Btn v="primary" onClick={(idn.why === 'other-ign' || idn.why === 'unlinked') ? () => onPage('wardrobe') : openSignInDialog}>{(idn.why === 'other-ign' || idn.why === 'unlinked') ? 'Open Wardrobe' : 'Sign in'}</Btn></div>
            : <>
              <div className="pp-own"><i><u style={{ width: `${(st.owned.length / COSMETICS.length) * 100}%` }} /></i></div>
              {equipped.length === 0
                ? <div className="pp-none"><Shirt size={22} /><span>Nothing equipped. Pick something in the Wardrobe.</span></div>
                : <ul className="pp-worn">{equipped.map(it => (
                  <li key={it.id} style={{ ['--rc' as string]: RARITY[it.rarity].color }}><span><CosmeticArt item={it} size={44} still /></span><div><b>{it.name}</b><small>{CATS.find(c => c.id === it.cat)?.label} · {RARITY[it.rarity].label}</small></div></li>))}
                </ul>}
              <div className="pp-foot"><Btn onClick={() => onPage('wardrobe')}>Open Wardrobe</Btn></div>
            </>}
        </section>

        <section className="pp-card" aria-label="Coins and rewards">
          <header><h2>Coins &amp; rewards</h2><small>{open ? (rw.ready ? 'Reward ready' : `Next in ${fmtWait(rw.waitMs)}`) : 'Locked'}</small></header>
          {!open
            ? <div className="pp-none lock"><Lock size={22} /><span>{(idn.why === 'other-ign' || idn.why === 'unlinked') ? `${idn.boundName ? `Your PvpRac account is linked to ${idn.boundName}.` : 'Your PvpRac account is not linked to a Minecraft name.'} Transfer it to this name to use coins here.` : 'Coins and rewards are saved on your PvpRac account. Sign in to use them.'}</span><Btn v="primary" onClick={(idn.why === 'other-ign' || idn.why === 'unlinked') ? () => onPage('store') : openSignInDialog}>{(idn.why === 'other-ign' || idn.why === 'unlinked') ? 'Open Store' : 'Sign in'}</Btn></div>
            : <>
              <div className="pp-coins"><Coin size={34} /><b>{st.coins.toLocaleString()}</b><small>coins</small></div>
              <div className="pp-streak">
                <span><b>{rw.streak}</b> day streak</span>
                <div className="pp-dots" aria-label={`Streak day ${rw.streak} of ${MAX_DAY}`}>{Array.from({ length: 7 }, (_, i) => <i key={i} className={i < Math.min(7, rw.streak) ? 'on' : ''} />)}</div>
                <small>{rw.ready ? 'Your reward is waiting' : 'Reward taken, next one on the timer'}</small>
              </div>
              <div className="pp-foot"><Btn onClick={() => onPage('rewards')}><Star size={16} /> Open Rewards</Btn></div>
            </>}
        </section>

        <section className="pp-card wide" aria-label="Account">
          <header><h2>Account</h2><small>Where your coins and cosmetics are kept</small></header>
          <dl className="pp-dl">
            <div><dt>Account type</dt><dd>{offline ? 'Offline (cracked)' : 'Microsoft (premium)'}</dd></div>
            <div><dt>Player name</dt><dd>{account.name}</dd></div>
            <div><dt>Items and coins belong to</dt><dd>{holder}</dd></div>
            <div><dt>PvpRac account</dt>
              <dd>{idn.pv
                ? <span className="pp-dd">{idn.pv.name} <small>{idn.pv.email}</small>{idn.access !== 'account' && idn.why === 'other-ign' && <small> · linked to {idn.boundName}</small>}</span>
                : <span className="pp-dd">Not signed in <Btn className="pp-sm" onClick={openSignInDialog}>Sign in</Btn></span>}</dd></div>
          </dl>
          <p className="pp-note"><Lock size={13} /> {idn.pv
            ? 'Your coins, cosmetics and rewards are saved on your PvpRac account. It is linked to one Minecraft name at a time; use the PvpRac account button at the top to transfer it to another name.'
            : 'Sign in to PvpRac to keep coins, cosmetics and rewards. They are saved on the account, not on the Minecraft name.'}</p>
        </section>
      </div>
      <p className="pp-fine">Launch and session numbers count from when this account first used PvpRac 0.9.5 or newer. Play time comes from the launcher’s own per-version record. Everything is stored on this PC until PvpRac servers launch.</p>
    </div>
  )
}
