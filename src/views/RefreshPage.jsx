import { useState } from "react";
import { IconAlertTriangle } from "@tabler/icons-react";
import { signOut } from "../controllers/auth.controller";
import toast from "react-hot-toast";
import { useTranslation } from "react-i18next";
import {
  clearUserDetailsInLocalStorage,
  getUserDetailsInLocalStorage,
} from "../helpers/UserDetails";
import { REFRESH_RETURN_PATH_KEY } from "../helpers/useAuth";

const SIGN_OUT_TIMEOUT_MS = 8000;
const DEFAULT_RETURN_PATH = "/dashboard/home";

function readReturnPath() {
  try {
    const path = sessionStorage.getItem(REFRESH_RETURN_PATH_KEY);
    // Only allow internal paths, never the refresh page itself.
    if (path && path.startsWith("/") && !path.startsWith("//") && !path.startsWith("/refresh")) {
      return path;
    }
  } catch {
    // ignore
  }
  const role = getUserDetailsInLocalStorage()?.role;
  return role === "superadmin" ? "/superadmin/dashboard/home" : DEFAULT_RETURN_PATH;
}

function clearReturnPath() {
  try {
    sessionStorage.removeItem(REFRESH_RETURN_PATH_KEY);
  } catch {
    // ignore
  }
}

export default function RefreshPage() {
  const { t } = useTranslation();
  const [isBusy, setIsBusy] = useState(false);

  const btnRefresh = () => {
    setIsBusy(true);
    const returnPath = readReturnPath();
    clearReturnPath();
    // Full page load of the original screen: useAuth retries the token refresh there.
    window.location.replace(returnPath);
  };

  const btnLogout = async () => {
    setIsBusy(true);
    const isSuperAdmin = getUserDetailsInLocalStorage()?.role === "superadmin";
    toast.loading(t("refresh_page.buttons.login_again"));

    try {
      // Best effort: the session is already expired, so the server may answer 401
      // or be slow to wake up. Never block the user on it.
      await Promise.race([
        signOut(),
        new Promise((resolve) => setTimeout(resolve, SIGN_OUT_TIMEOUT_MS)),
      ]);
    } catch (error) {
      console.error("Sign out failed, clearing local session anyway:", error);
    } finally {
      clearUserDetailsInLocalStorage();
      clearReturnPath();
      // Non-httpOnly auth flag cookie; the server clears its own httpOnly cookies on signout.
      document.cookie = "kadeshfood__authenticated=; Max-Age=0; path=/";
      toast.dismiss();
      // Hard navigation so no stale in-memory state survives.
      window.location.replace(isSuperAdmin ? "/superadmin" : "/login");
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-gray-50 to-gray-100 px-4">
      <div className="w-full max-w-md bg-white rounded-2xl shadow-lg p-8 text-center">
        
        {/* Icon */}
        <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-red-100">
          <IconAlertTriangle className="h-7 w-7 text-red-600" />
        </div>

        {/* Title */}
        <h1 className="text-2xl font-semibold text-gray-900">
          {t("refresh_page.title")}
        </h1>

        {/* Description */}
        <p className="mt-3 text-sm text-gray-600 leading-relaxed">
          {t("refresh_page.description")}
        </p>

        {/* Actions */}
        <div className="mt-8 flex flex-col sm:flex-row gap-3 justify-center">
          <button
            onClick={btnRefresh}
            disabled={isBusy}
            className="flex items-center justify-center gap-2 rounded-lg border border-gray-300 px-4 py-2 text-gray-700 hover:bg-gray-100 transition disabled:opacity-60"
          >
            {t("refresh_page.buttons.refresh")}
          </button>

          <button
            onClick={btnLogout}
            disabled={isBusy}
            className="flex items-center justify-center gap-2 rounded-lg bg-primary px-4 py-2 text-white hover:opacity-90 transition disabled:opacity-60"
          >
            {t("refresh_page.buttons.login_again")}
          </button>
        </div>
      </div>
    </div>
  );
}
