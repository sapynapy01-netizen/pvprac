import { useState } from 'react'
import { Check, Clock, Compass, Copy, Flag, Gauge, Globe, Layers, Lock, Package, Play, ScrollText, Shirt, ShieldCheck, Star } from 'lucide-react'
import type { Profile, PublicAccount } from '@shared/types'
import { Btn } from '../components/N'
import { Banner } from '../components/Banner'
import { Coin } from '../components/Coin'
import { CosmeticArt } from '../components/CosmeticArt'
import { ConfirmDialog } from '../components/ConfirmDialog'
import { LinkButton } from '../components/LinkGate'
import { NModel } from '../components/NModel'
import type { Page } from '../components/TitleBar'
import { bannerSpec } from '../lib/banners'
import { CATS, COSMETICS, RARITY, byId } from '../lib/cosmetics'
import { useStore } from '../lib/loadout'
import { unlinkDiscord, useIdentity } from '../lib/identity'
import { QUESTS, isClaimed, streakInfo, useQuests } from '../lib/quests'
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
  const q = useQuests()
  const idn = useIdentity()
  const stats = useStats(account?.id ?? null)
  const skin = useSkin(account)
  const [yaw, setYaw] = useState(-18)
  const [sure, setSure] = useState(false)

  if (!account) {
    return (
      <div className="page ppg">
        <div className="pp-empty"><Lock size={30} /><b>No account yet</b><small>Add a Microsoft or offline account from the account menu at the top right to see your profile.</small></div>
      </div>)
  }

  const open = idn.access === 'premium' || idn.access === 'linked'
  const total = profiles.reduce((a, x) => a + (x.playSeconds ?? 0), 0)
  const recent = [...profiles].filter(x => !!x.lastPlayed).sort((a, b) => (b.lastPlayed ?? '').localeCompare(a.lastPlayed ?? ''))[0]
  const top = [...profiles].filter(x => (x.playSeconds ?? 0) > 0).sort((a, b) => (b.playSeconds ?? 0) - (a.playSeconds ?? 0)).slice(0, 5)
  const topMax = Math.max(1, ...top.map(x => x.playSeconds ?? 0))
  const avg = averageMs(stats)
  const slowest = stats.launchMs.length ? Math.max(...stats.launchMs) : null
  const bars = stats.launchMs.slice(-14)
  const barMax = Math.max(1, ...bars)
  const equipped = CATS.map(c => st.equipped[c.id]).filter(Boolean).map(id => byId(id as string)).filter((x): x is NonNullable<typeof x> => !!x)
  const claimed = QUESTS.filter(x => isClaimed(x, q)).length
  const streak = streakInfo(q)
  const offline = account.type === 'offline'
  const copy = () => { void navigator.clipboard?.writeText(dashed(account.uuid)).then(() => toast('UUID copied'), () => toast('Could not copy')) }
  const holder = idn.access === 'premium' && !idn.discord ? 'Your Microsoft account' : idn.access === 'premium' ? `Discord account ${idn.discord?.globalName ?? idn.discord?.username ?? ''}` : idn.access === 'linked' ? `Discord account ${idn.discord?.globalName ?? idn.discord?.username ?? ''}` : 'Nothing: link Discord to unlock'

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
            <span className={`pp-b${idn.discord ? ' ok' : ''}`}><Globe size={14} />{idn.discord ? `Discord: ${idn.discord.globalName ?? idn.discord.username}` : 'Discord not linked'}</span>
            <span className="pp-b"><Clock size={14} />Using PvpRac since {new Date(stats.since).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' })}</span>
          </div>
          <div className="pp-uuid"><span>UUID</span><code>{dashed(account.uuid)}</code><button type="button" className="nb sqs" aria-label="Copy UUID" title="Copy UUID" onClick={copy}><Copy size={14} /></button></div>
          <div className="pp-actions">
            <Btn onClick={() => onPage('wardrobe')}><Shirt size={16} /> Wardrobe</Btn>
            <Btn onClick={() => onPage('store')}><Package size={16} /> Store</Btn>
            <Btn onClick={() => onPage('quests')}><ScrollText size={16} /> Quests</Btn>
          </div>
        </div>
        <div className="pp-bal">
          {open
            ? <button type="button" className="coinpill" title="Open Quests" aria-label={`${st.coins.toLocaleString()} coins, open Quests`} onClick={() => onPage('quests')}><Coin size={28} /><span>{st.coins.toLocaleString()}</span></button>
            : <button type="button" className="coinpill link" title="Open Quests" onClick={() => onPage('quests')}><Lock size={18} /><span>Link Discord</span></button>}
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
            ? <div className="pp-none lock"><Lock size={22} /><span>Offline accounts keep cosmetics on a linked Discord account.</span><LinkButton account={account} /></div>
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

        <section className="pp-card" aria-label="Coins and quests">
          <header><h2>Coins &amp; quests</h2><small>{open ? `${claimed} of ${QUESTS.length} quests claimed` : 'Locked'}</small></header>
          {!open
            ? <div className="pp-none lock"><Lock size={22} /><span>Coins and quests unlock when a Discord account is linked.</span><LinkButton account={account} /></div>
            : <>
              <div className="pp-coins"><Coin size={34} /><b>{st.coins.toLocaleString()}</b><small>coins</small></div>
              <div className="pp-streak">
                <span><b>{streak.count}</b> day streak</span>
                <div className="pp-dots" aria-label={`Day ${streak.taken ? streak.next + 1 : streak.next + 1} of 7`}>{Array.from({ length: 7 }, (_, i) => <i key={i} className={(streak.taken ? i <= streak.next : i < streak.next) ? 'on' : i === streak.next && !streak.taken ? 'now' : ''} />)}</div>
                <small>{streak.taken ? 'Today’s reward is claimed' : 'Today’s reward is waiting'}</small>
              </div>
              <div className="pp-own"><i><u style={{ width: `${(claimed / QUESTS.length) * 100}%` }} /></i></div>
              <div className="pp-foot"><Btn onClick={() => onPage('quests')}><Compass size={16} /> Open Quests</Btn></div>
            </>}
        </section>

        <section className="pp-card wide" aria-label="Account">
          <header><h2>Account</h2><small>Where your coins and cosmetics are kept</small></header>
          <dl className="pp-dl">
            <div><dt>Account type</dt><dd>{offline ? 'Offline (cracked)' : 'Microsoft (premium)'}</dd></div>
            <div><dt>Player name</dt><dd>{account.name}</dd></div>
            <div><dt>Items and coins belong to</dt><dd>{holder}</dd></div>
            <div><dt>Discord</dt>
              <dd>{idn.discord
                ? <span className="pp-dd">{idn.discord.globalName ?? idn.discord.username} <small>@{idn.discord.username}</small>
                  <Btn className="pp-sm" onClick={() => setSure(true)}>Unlink</Btn></span>
                : <span className="pp-dd">Not linked <LinkButton account={account} className="pp-sm" /></span>}</dd></div>
          </dl>
          <p className="pp-note"><Lock size={13} /> {offline
            ? (idn.discord ? 'Everything is saved by this Discord id. Unlinking takes the coins, cosmetics and quests off this account; they stay with the Discord account.' : 'This is an offline account, so coins and cosmetics stay locked until a Discord account is linked.')
            : (idn.discord ? 'Everything is saved by this Discord id. Unlinking takes the coins, cosmetics and quests off this account; they stay with the Discord account.' : 'Linking Discord moves this account’s coins, cosmetics and quests to your Discord id, so they follow that Discord account.')}</p>
        </section>
      </div>
      {sure && account && (
        <ConfirmDialog title="Are you sure you want to unlink?" icon={<Globe size={26} />} confirmLabel="Yes, unlink" cancelLabel="No, keep it" onCancel={() => setSure(false)}
          onConfirm={() => { unlinkDiscord(account.id); setSure(false); toast('Discord unlinked') }}
          subject={<><Globe size={16} /><b>{idn.discord?.globalName ?? idn.discord?.username}</b><small>@{idn.discord?.username}</small></>}>
          <p>{account.name} will lose its coins, cosmetics and quest progress. They stay saved under this Discord account and come back as soon as it is linked again.</p>
        </ConfirmDialog>)}
      <p className="pp-fine">Launch and session numbers count from when this account first used PvpRac 0.9.5 or newer. Play time comes from the launcher’s own per-version record. Everything is stored on this PC until PvpRac servers launch.</p>
    </div>
  )
}
