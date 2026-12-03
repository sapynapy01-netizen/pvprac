import { Clock, Globe, House, Layers, Package, Play, ShoppingBag, Shirt, Star } from 'lucide-react'
import type { Quest } from '../lib/quests'

/** The icon of a quest, shared by the Quests page and the Home panel. */
export function QuestIcon({ icon, size = 20 }: { icon: Quest['icon']; size?: number }) {
  switch (icon) {
    case 'play': return <Play size={size} />
    case 'clock': return <Clock size={size} />
    case 'mod': return <Package size={size} />
    case 'version': return <Layers size={size} />
    case 'shirt': return <Shirt size={size} />
    case 'bag': return <ShoppingBag size={size} />
    case 'home': return <House size={size} />
    case 'discord': return <Globe size={size} />
    default: return <Star size={size} />
  }
}
