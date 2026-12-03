import { Icon, Logo } from './Icon'
import { Head } from './Head'
import { PAGE_NAMES, type Page } from './TitleBar'

/** The top bar: brand, current page, notifications bell, account (with your skin's head) and window controls. */
export function TopBar({ page, accountName, skinUrl, unread, onAccount, onBell }: {
  page: Page; accountName: string; skinUrl?: string; unread?: boolean; onAccount: () => void; onBell: () => void
}) {
  return (
    <header data-tauri-drag-region className="top drag">
      <div data-tauri-drag-region className="brand"><Logo /><span>PvpRac <small>v{__APP_VERSION__}</small></span></div>
      <span data-tauri-drag-region className="tiny">{PAGE_NAMES[page]}</span>
      <div data-tauri-drag-region className="spacer" />
      <button type="button" className="nb ghost bell no-drag" aria-label="Notifications" title="Notifications" onClick={onBell}><Icon name="bell" size={18} />{unread && <i className="pip" />}</button>
      <button type="button" className="nb nflex acct no-drag" aria-label={accountName || 'No account'} onClick={onAccount}><Head skinUrl={skinUrl} size={32} /><span className="aname">{accountName || 'No account'}</span><span className="chev" aria-hidden="true">⌄</span></button>
      <div className="nflex no-drag" style={{ gap: 0, marginRight: -19 }}>
        <button type="button" className="nb winbtn" aria-label="Minimize" onClick={() => window.api.win.minimize()}><Icon name="min" size={14} /></button>
        <button type="button" className="nb winbtn" aria-label="Maximize" onClick={() => window.api.win.toggleMaximize()}><Icon name="max" size={13} /></button>
        <button type="button" className="nb winbtn close" aria-label="Close" onClick={() => window.api.win.close()}><Icon name="close" size={15} /></button>
      </div>
    </header>
  )
}
