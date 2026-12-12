import { useEffect, useRef } from "react";
import { useLocation } from "react-router-dom";
import { recoverSession, redirectToLogin } from "./sessionManager";

const REFRESH_DEBOUNCE_MS = 30_000;
const REFRESH_INTERVAL_MS = 13 * 60 * 1000;

export default function useAuth() {
  const location = useLocation();
  const lastRefreshRef = useRef(0);

  const safeRefresh = async ({ force = false } = {}) => {
    if (!navigator.onLine) return;

    const now = Date.now();
    if (!force && now - lastRefreshRef.current < REFRESH_DEBOUNCE_MS) return;
    lastRefreshRef.current = now;

    // "unavailable" (server down, network) keeps the user where they are;
    // the next focus / interval / request tries again.
    const outcome = await recoverSession();
    if (outcome === "expired") {
      redirectToLogin();
    }
  };

  useEffect(() => {
    safeRefresh({ force: true });

    const id = setInterval(() => {
      // Hidden tabs don't poll; visibilitychange refreshes on return.
      if (document.visibilityState === "visible") {
        safeRefresh({ force: true });
      }
    }, REFRESH_INTERVAL_MS);

    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    const handleFocus = () => {
      safeRefresh();
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        safeRefresh();
      }
    };

    const handleOnline = () => {
      safeRefresh({ force: true });
    };

    window.addEventListener("focus", handleFocus);
    document.addEventListener("visibilitychange", handleVisibilityChange);
    window.addEventListener("online", handleOnline);

    return () => {
      window.removeEventListener("focus", handleFocus);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      window.removeEventListener("online", handleOnline);
    };
  }, []);

  useEffect(() => {
    safeRefresh();
  }, [location.pathname]);
}
