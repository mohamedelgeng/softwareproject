export type AuthenticatedUser = {
  id: string;
  role: 'user' | 'admin' | 'moderator';
  name: string;
  email: string;
  mustChangePassword: boolean;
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
