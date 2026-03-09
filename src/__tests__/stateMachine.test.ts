import { StateMachine } from '../services/StateMachine';
import { State } from '../types';

describe('StateMachine', () => {
  describe('canTransition', () => {
    // Valid transitions
    it.each([
      [State.MANUFACTURED, State.DISTRIBUTION],
      [State.MANUFACTURED, State.INVALIDATED],
      [State.DISTRIBUTION, State.WAREHOUSE],
      [State.DISTRIBUTION, State.DISTRIBUTION],
      [State.DISTRIBUTION, State.INVALIDATED],
      [State.WAREHOUSE, State.DISTRIBUTION],
      [State.WAREHOUSE, State.PHARMACY],
      [State.WAREHOUSE, State.INVALIDATED],
      [State.PHARMACY, State.PATIENT],
      [State.PHARMACY, State.INVALIDATED],
    ])('allows %s → %s', (from, to) => {
      expect(StateMachine.canTransition(from, to)).toBe(true);
    });

    // Invalid transitions
    it.each([
      [State.MANUFACTURED, State.PHARMACY],
      [State.MANUFACTURED, State.PATIENT],
      [State.MANUFACTURED, State.WAREHOUSE],
      [State.DISTRIBUTION, State.PATIENT],
      [State.DISTRIBUTION, State.PHARMACY],
      [State.WAREHOUSE, State.PATIENT],
      [State.WAREHOUSE, State.MANUFACTURED],
      [State.PHARMACY, State.MANUFACTURED],
      [State.PHARMACY, State.DISTRIBUTION],
      [State.PHARMACY, State.WAREHOUSE],
      [State.PATIENT, State.MANUFACTURED],
      [State.PATIENT, State.DISTRIBUTION],
      [State.PATIENT, State.INVALIDATED],
      [State.INVALIDATED, State.MANUFACTURED],
      [State.INVALIDATED, State.DISTRIBUTION],
    ])('rejects %s → %s', (from, to) => {
      expect(StateMachine.canTransition(from, to)).toBe(false);
    });
  });

  describe('transition', () => {
    it('returns the new state on valid transition', () => {
      expect(StateMachine.transition(State.MANUFACTURED, State.DISTRIBUTION)).toBe(
        State.DISTRIBUTION
      );
    });

    it('throws on invalid transition', () => {
      expect(() => StateMachine.transition(State.PATIENT, State.DISTRIBUTION)).toThrow(
        'Invalid state transition'
      );
    });
  });

  describe('getAllowedTransitions', () => {
    it('returns correct allowed states for WAREHOUSE', () => {
      const allowed = StateMachine.getAllowedTransitions(State.WAREHOUSE);
      expect(allowed).toEqual(
        expect.arrayContaining([State.DISTRIBUTION, State.PHARMACY, State.INVALIDATED])
      );
      expect(allowed).toHaveLength(3);
    });

    it('returns empty array for terminal states', () => {
      expect(StateMachine.getAllowedTransitions(State.PATIENT)).toEqual([]);
      expect(StateMachine.getAllowedTransitions(State.INVALIDATED)).toEqual([]);
    });
  });

  describe('isTerminal', () => {
    it('PATIENT is terminal', () => {
      expect(StateMachine.isTerminal(State.PATIENT)).toBe(true);
    });

    it('INVALIDATED is terminal', () => {
      expect(StateMachine.isTerminal(State.INVALIDATED)).toBe(true);
    });

    it('MANUFACTURED is NOT terminal', () => {
      expect(StateMachine.isTerminal(State.MANUFACTURED)).toBe(false);
    });

    it('DISTRIBUTION is NOT terminal', () => {
      expect(StateMachine.isTerminal(State.DISTRIBUTION)).toBe(false);
    });
  });
});
