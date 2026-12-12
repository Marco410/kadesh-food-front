import apiClient from "./ApiClient";
import { saveAuthTokens } from "./AuthTokens";
import {
  clearUserDetailsInLocalStorage,
  getUserDetailsInLocalStorage,
  saveUserDetailsInLocalStorage,
} from "./UserDetails";
import { isAuthError, isNetworkError } from "./networkError";

export const SESSION_RETURN_KEY = "kadeshfood_session_return";
const AUTH_RETRY_DELAY_MS = 1500;

const AUTH_ENDPOINTS = [
  "/auth/signin",
  "/auth/signout",
  "/auth/refresh-token",
  "/superadmin/signin",
  "/superadmin/signout",
  "/superadmin/refresh-token",
];

function isAuthEndpoint(url = "") {
  return AUTH_ENDPOINTS.some((endpoint) => url.includes(endpoint));
}

function isSuperAdmin() {
  return getUserDetailsInLocalStorage()?.role === "superadmin";
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function doRefresh() {
  const endpoint = isSuperAdmin() ? "/superadmin/refresh-token" : "/auth/refresh-token";
  const res = await apiClient.post(endpoint, null, { _skipAuthRetry: true });

  if (res.data.userDetails) {
    saveUserDetailsInLocalStorage(res.data.userDetails);
  }
  saveAuthTokens({
    accessToken: res.data.newAccessToken || res.data.accessToken,
    refreshToken: res.data.refreshToken,
  });
  return res;
}

// Single-flight: concurrent callers (interval, focus, 401 interceptor) share
// one request instead of racing each other.
let refreshPromise = null;
export function refreshSession() {
  if (!refreshPromise) {
    refreshPromise = doRefresh().finally(() => {
      refreshPromise = null;
    });
  }
  return refreshPromise;
}

/**
 * Tries to renew the session, with one delayed retry on an auth error
 * (another tab may have just rotated the token).
 * @returns {Promise<"ok" | "expired" | "unavailable">}
 */
export async function recoverSession() {
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      await refreshSession();
      return "ok";
    } catch (error) {
      if (isNetworkError(error) || !isAuthError(error)) return "unavailable";
      if (attempt === 0) await sleep(AUTH_RETRY_DELAY_MS);
    }
  }
  return "expired";
}

let isRedirecting = false;

// Ends the session quietly and sends the user to the login page, remembering
// where they were so they can come back after signing in.
export function redirectToLogin() {
  if (isRedirecting) return;
  isRedirecting = true;

  const user = getUserDetailsInLocalStorage();
  const superAdmin = user?.role === "superadmin";
  const { pathname, search, hash } = window.location;

  try {
    if (user?.username && pathname.startsWith("/dashboard")) {
      sessionStorage.setItem(
        SESSION_RETURN_KEY,
        JSON.stringify({ path: `${pathname}${search}${hash}`, username: user.username })
      );
    }
  } catch {
    // sessionStorage unavailable: the user just lands on the default page.
  }

  clearUserDetailsInLocalStorage();
  // Non-httpOnly flag cookie; the back clears its httpOnly cookies itself.
  document.cookie = "kadeshfood__authenticated=; Max-Age=0; path=/";

  window.location.replace(superAdmin ? "/superadmin" : "/login?session=expired");
}

// Path saved by redirectToLogin, only for the same user that was signed in.
export function consumeSessionReturnPath(username) {
  try {
    const raw = sessionStorage.getItem(SESSION_RETURN_KEY);
    sessionStorage.removeItem(SESSION_RETURN_KEY);
    if (!raw) return null;
    const { path, username: savedUsername } = JSON.parse(raw);
    if (savedUsername !== username) return null;
    if (typeof path !== "string" || !path.startsWith("/dashboard")) return null;
    return path;
  } catch {
    return null;
  }
}

// When the access token expired (e.g. the tab was asleep), renew it once and
// replay the request. A 401 is returned before the handler runs, so replaying
// it (mutations included) cannot apply a change twice.
apiClient.interceptors.response.use(
  (response) => response,
  async (error) => {
    const config = error.config;
    const status = error.response?.status;

    if (
      status !== 401 ||
      !config ||
      config._authRetried ||
      config._skipAuthRetry ||
      isAuthEndpoint(config.url) ||
      !getUserDetailsInLocalStorage()
    ) {
      return Promise.reject(error);
    }

    config._authRetried = true;
    const outcome = await recoverSession();
    if (outcome === "ok") return apiClient(config);
    if (outcome === "expired") redirectToLogin();
    return Promise.reject(error);
  }
);
