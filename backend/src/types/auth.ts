/** Authenticated caller context. Set only by server-side identity middleware. */
export interface AuthContext {
  userId: string;
}
