/**
 * Runs once before the app starts. Each feature registers what it adds to the shared code here,
 * by importing its own small setup file. Keep those files light: load heavy code on demand.
 *
 *   import '@/features/dice/setup';    // registerDice(...), registerShellSlot('root', …)
 *   import '@/features/online/setup';  // registerShellSlot('status', …)
 */
import '@/core/session/slices';
import '@/figures/builders';
import '@/features/dice/setup';
import '@/features/online/setup';
import '@/features/board/setup';
