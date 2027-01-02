// Everything a fate can change that can be seen, in one place.
//
// client/main.js says which fates have hold and where the player is. This adds
// them up and passes each part to whoever draws it.

import * as THREE from 'three';
import { mergeFx, emptyFx } from './merge.js';
import { createScreen } from './screen.js';
import { createRock } from './rock.js';
import { createAir } from './air.js';
import { createProps } from './props.js';
import { createBeings } from './beings.js';
import { createScenery } from './scenery.js';

export function createFates({ scene, renderer, materials, solidAt, oresNear }) {
  const screen = createScreen(renderer);
  const rock = createRock(materials);
  const air = createAir(scene);
  const props = createProps(scene, solidAt);
  const beings = createBeings(scene);
  const scenery = createScenery(scene);
  let fx = emptyFx();
  let ores = [];
  let oreAge = Infinity;
  const at = new THREE.Vector3();
  const look = new THREE.Vector3();

  const solid = (x, y, z) => solidAt(Math.round(x), Math.round(y), Math.round(z));
  /** Where somebody would stand under a point, or null when there is no floor. */
  const floorAt = (x, y, z) => {
    const bx = Math.round(x), bz = Math.round(z);
    for (let by = Math.round(y); by > y - 6; by -= 1) if (solidAt(bx, by, bz) && !solidAt(bx, by + 1, bz)) return by + 0.5;
    return null;
  };

  return {
    get fx() { return fx; },
    set(fates, calm) {
      fx = mergeFx(fates, calm);
      screen.want(fx.see);
      rock.want(fx.rock);
      air.want(fx.air);
      props.want(fx.props);
      beings.want(fx.beings);
      return fx;
    },
    /** Ore and gems close by, nearest first. Looked up again now and then. */
    ores: () => ores,
    doors: props.doors,
    step(dt, now, player) {
      const t = now / 1000;
      at.set(player.x, player.y, player.z);
      look.copy(player.look);
      const flat = Math.hypot(look.x, look.z) || 1;
      const ahead = { x: look.x / flat, z: look.z / flat };
      const c = {
        x: player.x, y: player.y, z: player.z, feet: player.y - 1.6, at, look, ahead,
        right: { x: -ahead.z, z: ahead.x }, yaw: player.yaw, speed: player.speed, ground: player.ground,
        solid, floorAt, ores: () => ores, nearestOre: () => ores[0] ?? null,
      };
      oreAge += dt;
      const needed = fx.rock.seen || fx.push.lure || fx.beings.wisp || fx.beings.bird;
      if (!needed) { oreAge = Infinity; ores = []; } else if (oreAge > 0.7) { oreAge = 0; ores = oresNear(at, 18); }
      screen.ease(dt);
      rock.ease(dt, now, at);
      air.ease(dt);
      props.ease(dt, at);
      beings.ease(dt, t, c);
      scenery.ease(dt, t, { water: fx.world.water, mist: fx.world.mist, seen: fx.rock.seen, words: fx.words, text: fx.text, rope: player.rope }, c);
    },
    /** How big a block looks, so specks can be drawn to scale. */
    fit(height, fov) { air.fit(height / (2 * Math.tan((fov * Math.PI) / 360))); },
    /** Draw the cave, through whatever has hold of the player's eyes. */
    draw: (now, moving, drawCave) => screen.draw(now, moving, drawCave),
    active: () => ({
      screen: screen.active, rock: rock.active, air: air.active, props: props.active, beings: beings.active, scenery: scenery.active,
    }),
  };
}
