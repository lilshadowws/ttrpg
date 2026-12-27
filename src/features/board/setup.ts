/** Registers the board with the app. Light on purpose: everything else loads when it is needed. */
import { registerShellSlot } from '@/core/shell';
import { BoardPickerHost } from './library/picker';

registerShellSlot('root', { id: 'board-picker', component: BoardPickerHost });
