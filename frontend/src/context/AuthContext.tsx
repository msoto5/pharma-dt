import React, { createContext, useReducer, useEffect, useCallback } from 'react';
import type { Participant, Role } from '../types';
import { setTokenGetter, setOnUnauthorized } from '../api/client';

// ── State ──
interface AuthState {
  token: string | null;
  user: Participant | null;
  isAuthenticated: boolean;
}

type AuthAction =
  | { type: 'LOGIN'; payload: { token: string; user: Participant } }
  | { type: 'LOGOUT' };

const initialState: AuthState = {
  token: null,
  user: null,
  isAuthenticated: false,
};

function authReducer(_state: AuthState, action: AuthAction): AuthState {
  switch (action.type) {
    case 'LOGIN':
      return {
        token: action.payload.token,
        user: action.payload.user,
        isAuthenticated: true,
      };
    case 'LOGOUT':
      return initialState;
    default:
      return initialState;
  }
}

// ── Context ──
export interface AuthContextType {
  token: string | null;
  user: Participant | null;
  isAuthenticated: boolean;
  role: Role | null;
  isVerified: boolean;
  login: (token: string, user: Participant) => void;
  logout: () => void;
}

export const AuthContext = createContext<AuthContextType | null>(null);

// ── Provider ──
export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [state, dispatch] = useReducer(authReducer, initialState);

  const login = useCallback((token: string, user: Participant) => {
    dispatch({ type: 'LOGIN', payload: { token, user } });
  }, []);

  const logout = useCallback(() => {
    dispatch({ type: 'LOGOUT' });
  }, []);

  // Wire up Axios interceptors
  useEffect(() => {
    setTokenGetter(() => state.token);
  }, [state.token]);

  useEffect(() => {
    setOnUnauthorized(() => {
      logout();
    });
  }, [logout]);

  const value: AuthContextType = {
    token: state.token,
    user: state.user,
    isAuthenticated: state.isAuthenticated,
    role: state.user?.role ?? null,
    isVerified: state.user?.status === 'APPROVED' || !state.user?.status,
    login,
    logout,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
