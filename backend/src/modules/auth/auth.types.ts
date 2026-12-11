export type AuthenticatedUser = {
  id: string;
  role: 'user' | 'admin' | 'moderator';
  name: string;
  email: string;
  mustChangePassword: boolean;
  /** ACC-02: unverified travellers cannot book. */
  emailVerified: boolean;
  moderatorProviderType: 'hotel' | 'airline' | null;
  moderatorProviderId: string | null;
};

export type AuthTokenClaims = {
  sub: string;
  sid: string;
  typ: 'access' | 'refresh';
  ver: number;
  iat: number;
  exp: number;
};
