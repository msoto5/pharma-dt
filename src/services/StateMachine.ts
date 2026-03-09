import { State } from '../types';

/**
 * Standalone State Machine service.
 * Contains ZERO database calls — pure logic only.
 *
 * Transition map (from dt-states.mmd & state-transitions.mmd):
 *   MANUFACTURED  → { DISTRIBUTION, INVALIDATED }
 *   DISTRIBUTION  → { WAREHOUSE, DISTRIBUTION, INVALIDATED }
 *   WAREHOUSE     → { DISTRIBUTION, PHARMACY, INVALIDATED }
 *   PHARMACY      → { PATIENT, INVALIDATED }
 *   PATIENT       → {} (terminal)
 *   INVALIDATED   → {} (terminal)
 */

const TRANSITIONS: Record<State, Set<State>> = {
  [State.MANUFACTURED]: new Set([State.DISTRIBUTION, State.INVALIDATED]),
  [State.DISTRIBUTION]: new Set([State.WAREHOUSE, State.DISTRIBUTION, State.INVALIDATED]),
  [State.WAREHOUSE]: new Set([State.DISTRIBUTION, State.PHARMACY, State.INVALIDATED]),
  [State.PHARMACY]: new Set([State.PATIENT, State.INVALIDATED]),
  [State.PATIENT]: new Set(),
  [State.INVALIDATED]: new Set(),
};

export class StateMachine {
  /**
   * Check whether a transition from `current` to `next` is valid.
   */
  static canTransition(current: State, next: State): boolean {
    const allowed = TRANSITIONS[current];
    return allowed ? allowed.has(next) : false;
  }

  /**
   * Attempt to transition. Returns the new state, or throws if invalid.
   */
  static transition(current: State, next: State): State {
    if (!StateMachine.canTransition(current, next)) {
      throw new Error(
        `Invalid state transition: ${current} → ${next}. ` +
          `Allowed from ${current}: [${[...TRANSITIONS[current]].join(', ')}]`
      );
    }
    return next;
  }

  /**
   * Returns all states reachable from the given state.
   */
  static getAllowedTransitions(current: State): State[] {
    return [...(TRANSITIONS[current] || [])];
  }

  /**
   * Returns true if the state is terminal (no outgoing transitions).
   */
  static isTerminal(state: State): boolean {
    const allowed = TRANSITIONS[state];
    return !allowed || allowed.size === 0;
  }
}
