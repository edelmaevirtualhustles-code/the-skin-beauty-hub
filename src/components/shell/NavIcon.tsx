import Calendar from 'lucide-react-native/icons/calendar';
import Camera from 'lucide-react-native/icons/camera';
import Ellipsis from 'lucide-react-native/icons/ellipsis';
import Gem from 'lucide-react-native/icons/gem';
import House from 'lucide-react-native/icons/house';
import Layers from 'lucide-react-native/icons/layers';
import Palette from 'lucide-react-native/icons/palette';
import Receipt from 'lucide-react-native/icons/receipt';
import Settings from 'lucide-react-native/icons/settings';
import Sparkles from 'lucide-react-native/icons/sparkles';
import type { NavIcon as NavIconName } from '@/lib/nav';

const ICONS = {
  home: House,
  events: Calendar,
  designs: Palette,
  carousels: Layers,
  instagram: Camera,
  invoices: Receipt,
  settings: Settings,
  plan: Gem,
  create: Sparkles,
  more: Ellipsis,
} as const;

/** Decorative nav icon; the link's text gives it its name. */
export function NavIcon({ name, color, size = 20 }: { name: NavIconName; color: string; size?: number }) {
  const Icon = ICONS[name];
  return <Icon color={color} size={size} strokeWidth={2} aria-hidden accessibilityElementsHidden importantForAccessibility="no" />;
}
