import { Home, LayoutGrid, Package, Server, Settings } from 'lucide-react'
import logo from '../assets/logo.png'
import type { Page } from './TitleBar'
import type { Settings as AppSettings } from '@shared/types'

const labels: Record<string, { home: string; profiles: string; servers: string; browse: string; settings: string }> = {
  en: { home: 'Home', profiles: 'Versions', servers: 'Servers', browse: 'Mods', settings: 'Settings' },
  ur: { home: 'ہوم', profiles: 'ورژنز', servers: 'سرورز', browse: 'موڈز', settings: 'ترتیبات' },
  es: { home: 'Inicio', profiles: 'Versiones', servers: 'Servidores', browse: 'Mods', settings: 'Ajustes' },
  fr: { home: 'Accueil', profiles: 'Versions', servers: 'Serveurs', browse: 'Mods', settings: 'Paramètres' },
  de: { home: 'Start', profiles: 'Versionen', servers: 'Server', browse: 'Mods', settings: 'Einstellungen' },
  'pt-BR': { home: 'Início', profiles: 'Versões', servers: 'Servidores', browse: 'Mods', settings: 'Configurações' },
  ru: { home: 'Главная', profiles: 'Версии', servers: 'Серверы', browse: 'Моды', settings: 'Настройки' },
  'zh-CN': { home: '主页', profiles: '版本', servers: '服务器', browse: '模组', settings: '设置' },
  ja: { home: 'ホーム', profiles: 'バージョン', servers: 'サーバー', browse: 'Mod', settings: '設定' },
  ko: { home: '홈', profiles: '버전', servers: '서버', browse: '모드', settings: '설정' },
  ar: { home: 'الرئيسية', profiles: 'الإصدارات', servers: 'الخوادم', browse: 'الإضافات', settings: 'الإعدادات' },
  hi: { home: 'होम', profiles: 'वर्ज़न', servers: 'सर्वर', browse: 'मॉड', settings: 'सेटिंग्स' },
  tr: { home: 'Ana Sayfa', profiles: 'Sürümler', servers: 'Sunucular', browse: 'Modlar', settings: 'Ayarlar' },
  id: { home: 'Beranda', profiles: 'Versi', servers: 'Server', browse: 'Mod', settings: 'Pengaturan' },
  it: { home: 'Home', profiles: 'Versioni', servers: 'Server', browse: 'Mod', settings: 'Impostazioni' },
  nl: { home: 'Start', profiles: 'Versies', servers: 'Servers', browse: 'Mods', settings: 'Instellingen' },
  pl: { home: 'Start', profiles: 'Wersje', servers: 'Serwery', browse: 'Mody', settings: 'Ustawienia' },
  bn: { home: 'হোম', profiles: 'ভার্সন', servers: 'সার্ভার', browse: 'মড', settings: 'সেটিংস' },
  fa: { home: 'خانه', profiles: 'نسخه‌ها', servers: 'سرورها', browse: 'مودها', settings: 'تنظیمات' },
  vi: { home: 'Trang chủ', profiles: 'Phiên bản', servers: 'Máy chủ', browse: 'Mod', settings: 'Cài đặt' }
}
const ITEMS: { id: Page; key: 'home' | 'profiles' | 'servers' | 'browse'; icon: typeof Home }[] = [
  { id: 'home', key: 'home', icon: Home }, { id: 'profiles', key: 'profiles', icon: LayoutGrid },
  { id: 'servers', key: 'servers', icon: Server }, { id: 'browse', key: 'browse', icon: Package }
]

export function Rail({ page, language = 'en', onPage, onSettings }: { page: Page; language?: AppSettings['language']; onPage: (p: Page) => void; onSettings: () => void }) {
  const active = page === 'profile' ? 'profiles' : page
  const words = labels[language] ?? labels.en
  const btn = (id: Page, label: string, Icon: typeof Home) => (
    <button key={id} title={label} aria-label={label} onClick={() => onPage(id)}
      className={`grid h-[48px] w-[48px] place-items-center transition-colors duration-150 ${active === id ? 'side-on' : 'text-mist/55 hover:bg-white/[0.07] hover:text-white'}`}>
      <Icon size={23} strokeWidth={2} />
    </button>)
  return (
    <nav className="z-20 flex w-[76px] shrink-0 flex-col items-center gap-2.5 border-r-2 border-line bg-night pb-5 pt-9">
      <button title={words.home} aria-label={words.home} onClick={() => onPage('home')} className="mb-3 grid h-12 w-12 place-items-center rounded-xl transition hover:bg-white/[0.07] active:scale-95"><img src={logo} alt="PvpRac" draggable={false} className="h-11 w-11" style={{ imageRendering: 'pixelated' }} /></button>
      {ITEMS.map(i => btn(i.id, words[i.key], i.icon))}
      <div className="flex-1" />
      <button title={words.settings} aria-label={words.settings} onClick={onSettings} className="grid h-[48px] w-[48px] place-items-center text-mist/55 transition-colors hover:bg-white/[0.07] hover:text-white"><Settings size={23} strokeWidth={2} /></button>
    </nav>
  )
}
