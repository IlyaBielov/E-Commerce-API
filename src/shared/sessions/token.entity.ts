export interface Session {
  refreshToken: string;
  isValid: boolean;
}
export interface LoginContext {
  ip: string | undefined;
  userAgent: string;
}
