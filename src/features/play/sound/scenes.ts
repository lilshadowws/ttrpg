import type { IconType } from 'react-icons';
import { GiCampfire, GiCaveEntrance, GiCrystalBall, GiDrum, GiDungeonGate, GiForest, GiHighGrass, GiLightningStorm, GiNightSky, GiRaining, GiTavernSign, GiWaterfall, GiWaves, GiWindSlap } from 'react-icons/gi';

/** The ambient sounds a game master can lay under a scene. */
export const SOUNDS: readonly { id: string; label: string; icon: IconType }[] = [
  { id: 'tavern', label: 'Tavern', icon: GiTavernSign },
  { id: 'campfire', label: 'Campfire', icon: GiCampfire },
  { id: 'forest', label: 'Forest', icon: GiForest },
  { id: 'meadow', label: 'Meadow', icon: GiHighGrass },
  { id: 'night', label: 'Night', icon: GiNightSky },
  { id: 'rain', label: 'Rain', icon: GiRaining },
  { id: 'storm', label: 'Storm', icon: GiLightningStorm },
  { id: 'wind', label: 'Mountain wind', icon: GiWindSlap },
  { id: 'river', label: 'River', icon: GiWaterfall },
  { id: 'sea', label: 'Sea', icon: GiWaves },
  { id: 'cave', label: 'Cave', icon: GiCaveEntrance },
  { id: 'dread', label: 'Dungeon', icon: GiDungeonGate },
  { id: 'battle', label: 'Battle', icon: GiDrum },
  { id: 'wonder', label: 'Wonder', icon: GiCrystalBall },
];
