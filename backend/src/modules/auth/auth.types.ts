export type AuthenticatedUser = {
  id: string;
  role: 'user' | 'admin' | 'moderator';
  name: string;
  email: string;
  mustChangePassword: boolean;
};

export type AuthTokenClaims = {
  sub: string;
  sid: string;
  typ: 'access' | 'refresh';
  ver: number;
  iat: number;
  exp: number;
};
