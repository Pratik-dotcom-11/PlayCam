import { EffectManager } from '../EffectManager';
import { EffectsRegistry } from '../EffectsRegistry';
import type { PlayCamEffectModule } from '../types';
import { armFlapEffect } from './additional/armFlap';
import { aslEffect } from './additional/asl';
import { clonesEffect } from './additional/clones';
import { cloakEffect } from './additional/cloak';
import { cutoutsEffect } from './additional/cutouts';
import { handFilmEffect } from './additional/handFilm';
import { harpEffect } from './additional/harp';
import { hissEffect } from './additional/hiss';
import { kendamaEffect } from './additional/kendama';
import { liliesEffect } from './additional/lilies';
import { pinchRunEffect } from './additional/pinchRun';
import { wallEffect } from './additional/wall';
import { boxesEffect } from './initial/boxes';
import { faceEffect } from './initial/face';
import { frameEffect } from './initial/frame';
import { moonEffect } from './initial/moon';
import { smokeEffect } from './initial/smoke';
import { xrayEffect } from './initial/xray';

/** Primary 6 initial effects required in Phase 4 */
export const INITIAL_EFFECT_MODULES: readonly PlayCamEffectModule[] = [
  frameEffect,
  boxesEffect,
  xrayEffect,
  smokeEffect,
  faceEffect,
  moonEffect,
];

/** 12 additional independent modular effects */
export const ADDITIONAL_EFFECT_MODULES: readonly PlayCamEffectModule[] = [
  liliesEffect,
  harpEffect,
  aslEffect,
  cloakEffect,
  armFlapEffect,
  pinchRunEffect,
  cutoutsEffect,
  clonesEffect,
  handFilmEffect,
  hissEffect,
  kendamaEffect,
  wallEffect,
];

/** All registered PlayCam effect modules (6 initial + 12 additional) */
export const ALL_EFFECT_MODULES: readonly PlayCamEffectModule[] = [
  ...INITIAL_EFFECT_MODULES,
  ...ADDITIONAL_EFFECT_MODULES,
];

export function createDefaultEffectsRegistry(): EffectsRegistry {
  const registry = new EffectsRegistry();
  registry.registerMany(ALL_EFFECT_MODULES);
  return registry;
}

export function createDefaultEffectManager(): EffectManager {
  return new EffectManager(createDefaultEffectsRegistry());
}

export {
  armFlapEffect,
  aslEffect,
  boxesEffect,
  clonesEffect,
  cloakEffect,
  cutoutsEffect,
  faceEffect,
  frameEffect,
  handFilmEffect,
  harpEffect,
  hissEffect,
  kendamaEffect,
  liliesEffect,
  moonEffect,
  pinchRunEffect,
  smokeEffect,
  wallEffect,
  xrayEffect,
};
