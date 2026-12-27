import { StageView, type Stage } from '@/three';
import { DiceTable } from '../render/table';

/** The tray without a table under it, for on top of other screens. Loaded when the first roll comes. */
export default function OverlayTable({ onReady, className }: { onReady: (table: DiceTable | null, stage: Stage) => void; className?: string }) {
  return (
    <StageView
      background="transparent"
      shadowArea={13}
      fov={30}
      className={className}
      onStage={(stage) => {
        const table = new DiceTable(stage, { table: false });
        table.padding = { top: 26, right: 20, bottom: 26, left: 20 };
        table.pushIn = 0.08;
        onReady(table, stage);
        return () => {
          onReady(null, stage);
          table.dispose();
        };
      }}
    />
  );
}
