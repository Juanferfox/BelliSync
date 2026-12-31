import { createAuthClient } from "better-auth/react";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const _client = createAuthClient() as any;

export const signIn = _client.signIn;
export const signUp = _client.signUp;
export const signOut = _client.signOut;
export const useSession = _client.useSession;
export const getSession = _client.getSession;
export const requestPasswordReset = _client.requestPasswordReset;
export const resetPassword = _client.resetPassword;
export const updateUser = _client.updateUser;
export const changePassword = _client.changePassword;
