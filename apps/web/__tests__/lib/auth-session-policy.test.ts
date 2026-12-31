import { beforeEach, describe, expect, it } from "vitest";
import { betterAuth } from "better-auth";
import { memoryAdapter } from "better-auth/adapters/memory";
import { authSessionPolicy } from "@/lib/auth-session-policy";

const baseURL = "http://localhost:3000";
const email = "session-policy@example.test";
const password = "Original-password-123!";
const newPassword = "Updated-password-456!";

function createTestAuth() {
  let resetToken = "";
  const auth = betterAuth({
    ...authSessionPolicy,
    baseURL,
    secret: "session-policy-test-secret-not-for-production-123456789",
    database: memoryAdapter({ user: [], account: [], session: [], verification: [] }),
    emailAndPassword: {
      ...authSessionPolicy.emailAndPassword,
      sendResetPassword: async ({ token }) => { resetToken = token; },
    },
    logger: { disabled: true },
  });

  async function request(path: string, body?: Record<string, unknown>, cookie = "") {
    return auth.handler(new Request(`${baseURL}/api/auth${path}`, {
      method: body === undefined ? "GET" : "POST",
      headers: {
        origin: baseURL,
        "content-type": "application/json",
        cookie,
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    }));
  }

  async function signIn(userEmail = email, userPassword = password) {
    const response = await request("/sign-in/email", { email: userEmail, password: userPassword });
    expect(response.status).toBe(200);
    return sessionCookie(response);
  }

  async function getSession(cookie: string) {
    const response = await request("/get-session", undefined, cookie);
    expect(response.status).toBe(200);
    return response.json();
  }

  return { request, signIn, getSession, getResetToken: () => resetToken };
}

function sessionCookie(response: Response) {
  const cookie = response.headers.getSetCookie()
    .find((value) => value.startsWith("better-auth.session_token="))
    ?.split(";")[0];
  expect(cookie).toBeTruthy();
  return cookie!;
}

describe("revocación de sesiones al cambiar la contraseña", () => {
  let app: ReturnType<typeof createTestAuth>;
  let currentDevice: string;
  let otherDevice: string;
  let unrelatedUser: string;

  beforeEach(async () => {
    app = createTestAuth();
    const signup = await app.request("/sign-up/email", { email, password, name: "Test User" });
    expect(signup.status).toBe(200);
    currentDevice = sessionCookie(signup);
    otherDevice = await app.signIn();
    const unrelatedSignup = await app.request("/sign-up/email", {
      email: "unrelated@example.test", password, name: "Another User",
    });
    expect(unrelatedSignup.status).toBe(200);
    unrelatedUser = sessionCookie(unrelatedSignup);
    expect((await app.getSession(currentDevice))?.user.email).toBe(email);
    expect((await app.getSession(otherDevice))?.user.email).toBe(email);
  });

  it.each([undefined, false, true])(
    "revoca las otras sesiones aunque el cliente envíe revokeOtherSessions=%s",
    async (revokeOtherSessions) => {
      const response = await app.request("/change-password", {
        currentPassword: password,
        newPassword,
        ...(revokeOtherSessions === undefined ? {} : { revokeOtherSessions }),
      }, currentDevice);
      expect(response.status).toBe(200);

      // La nueva cookie mantiene este dispositivo conectado. Incluso una copia
      // robada de su token anterior deja de ser válida tras la rotación.
      const renewedDevice = sessionCookie(response);
      expect(renewedDevice).not.toBe(currentDevice);
      expect((await app.getSession(renewedDevice))?.user.email).toBe(email);
      expect(await app.getSession(currentDevice)).toBeNull();
      expect(await app.getSession(otherDevice)).toBeNull();
      expect((await app.getSession(unrelatedUser))?.user.email).toBe("unrelated@example.test");

      const denied = await app.request("/change-password", {
        currentPassword: newPassword, newPassword: password,
      }, otherDevice);
      expect(denied.status).toBe(401);
      const oldLogin = await app.request("/sign-in/email", { email, password });
      expect(oldLogin.status).toBe(401);
      expect((await app.getSession(await app.signIn(email, newPassword)))?.user.email).toBe(email);
    },
  );

  it.each([
    { currentPassword: "Incorrect-password-123!", newPassword },
    { currentPassword: password, newPassword: "short" },
  ])("no revoca sesiones cuando se rechaza el cambio: %j", async (body) => {
    const response = await app.request("/change-password", body, currentDevice);
    expect(response.ok).toBe(false);
    expect((await app.getSession(currentDevice))?.user.email).toBe(email);
    expect((await app.getSession(otherDevice))?.user.email).toBe(email);
    await app.signIn();
  });

  it("exige autenticación para cambiar la contraseña", async () => {
    const response = await app.request("/change-password", { currentPassword: password, newPassword });
    expect(response.status).toBe(401);
    expect((await app.getSession(otherDevice))?.user.email).toBe(email);
  });

  it("revoca todas las sesiones al completar la recuperación, pero no al solicitar el correo", async () => {
    const requested = await app.request("/request-password-reset", {
      email, redirectTo: `${baseURL}/reset-password`,
    });
    expect(requested.status).toBe(200);
    expect(app.getResetToken()).not.toBe("");
    expect((await app.getSession(currentDevice))?.user.email).toBe(email);
    expect((await app.getSession(otherDevice))?.user.email).toBe(email);

    const response = await app.request("/reset-password", { token: app.getResetToken(), newPassword });
    expect(response.status).toBe(200);
    expect(await app.getSession(currentDevice)).toBeNull();
    expect(await app.getSession(otherDevice)).toBeNull();
    expect((await app.getSession(unrelatedUser))?.user.email).toBe("unrelated@example.test");
    const oldLogin = await app.request("/sign-in/email", { email, password });
    expect(oldLogin.status).toBe(401);
    await app.signIn(email, newPassword);

    const reused = await app.request("/reset-password", { token: app.getResetToken(), newPassword: password });
    expect(reused.ok).toBe(false);
  });

  it("no revoca sesiones con un token de recuperación inválido", async () => {
    const response = await app.request("/reset-password", { token: "invalid-token", newPassword });
    expect(response.ok).toBe(false);
    expect((await app.getSession(currentDevice))?.user.email).toBe(email);
    expect((await app.getSession(otherDevice))?.user.email).toBe(email);
  });
});
