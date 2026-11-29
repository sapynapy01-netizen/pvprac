import { Home, LayoutGrid, Package, Server, Settings } from 'lucide-react'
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
      className={`relative grid h-[46px] w-[46px] place-items-center rounded-lg transition-all duration-150 ${active === id ? 'bg-[#292929] text-[#D7DADF]' : 'text-mist/60 hover:bg-white/[0.07] hover:text-white'}`}>
      <Icon size={24} strokeWidth={1.9} />
    </button>)
  return (
    <nav className="z-20 flex w-[76px] shrink-0 flex-col items-center gap-3 border-r border-white/[0.08] bg-[#090909]/95 pb-5 pt-12">
      {ITEMS.map(i => btn(i.id, words[i.key], i.icon))}
      <div className="flex-1" />
      <button title={words.settings} aria-label={words.settings} onClick={onSettings} className="grid h-[46px] w-[46px] place-items-center rounded-lg text-mist/55 transition-colors hover:bg-white/5 hover:text-white"><Settings size={24} strokeWidth={1.9} /></button>
    </nav>
  )
}
