import { Sheet } from '../../ui/kit.tsx'
import { Customize } from './Customize.tsx'

/** Quick Customize: the same controls as Settings, available on every page. */
export default function QuickCustomize({ onClose }: { onClose: () => void }) {
  return <Sheet title="Quick customize" onClose={onClose} wide><Customize sections={['presets', 'board', 'site', 'sound']} /></Sheet>
}
