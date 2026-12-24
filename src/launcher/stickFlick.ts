// Un coup de stick = un pas ; maintenu, il répète comme une touche.

/** Cadence de lecture du stick. */
export const FLICK_TICK_MS = 40;
/** Mouvement (degrés de rightStick) qui compte pour un coup ; à fond, environ 65 par seconde. */
const PUSH_DEG = 2;
/** Lectures sans mouvement avant qu'un nouveau coup compte. En lectures et non en temps : une image
 *  lente retarde aussi les messages du stick, et passerait pour un stick relâché. */
const REST_TICKS = 3;
const FIRST_REPEAT_TICKS = 11;
const REPEAT_TICKS = 5;

/** À appeler à chaque lecture avec le mouvement reçu : rend le sens du pas à faire, ou 0. */
export function createFlick(): (move: number) => -1 | 0 | 1 {
  let pushed = 0;
  let rest = 0;
  let wait = 0; // 0 : prêt ; sinon, lectures avant la répétition
  return (move) => {
    if (!move) {
      if (++rest >= REST_TICKS) pushed = wait = 0;
      return 0;
    }
    rest = 0;
    if (wait) {
      if (--wait) return 0;
      wait = REPEAT_TICKS;
      return move > 0 ? 1 : -1;
    }
    pushed += move;
    if (Math.abs(pushed) < PUSH_DEG) return 0;
    wait = FIRST_REPEAT_TICKS;
    return pushed > 0 ? 1 : -1;
  };
}
