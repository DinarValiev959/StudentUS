import { createContext, useContext } from 'react';

const Ctx = createContext({ user: null, logout: null });

export function AuthProvider({ value, children }) {
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
export function useAuth() {
  return useContext(Ctx);
}
