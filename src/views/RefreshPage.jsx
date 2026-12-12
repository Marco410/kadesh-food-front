import { useCallback, useEffect, useState } from "react";
import { IconWifiOff } from "@tabler/icons-react";
import { useTranslation } from "react-i18next";
import { getUserDetailsInLocalStorage } from "../helpers/UserDetails";
import { recoverSession, redirectToLogin } from "../helpers/sessionManager";

function homePath() {
  return getUserDetailsInLocalStorage()?.role === "superadmin"
    ? "/superadmin/dashboard/home"
    : "/dashboard/home";
}

// Reached only from old links or cached builds: the app now renews the
// session in the background. Try to reconnect, then continue or go to login.
export default function RefreshPage() {
  const { t } = useTranslation();
  const [status, setStatus] = useState("reconnecting");

  const reconnect = useCallback(async () => {
    setStatus("reconnecting");

    if (!getUserDetailsInLocalStorage()) {
      window.location.replace("/login");
      return;
    }

    const outcome = await recoverSession();
    if (outcome === "ok") {
      window.location.replace(homePath());
    } else if (outcome === "expired") {
      redirectToLogin();
    } else {
      setStatus("unavailable");
    }
  }, []);

  useEffect(() => {
    reconnect();
  }, [reconnect]);

  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-50 dark:bg-black px-4">
      <div className="w-full max-w-sm text-center">
        {status === "reconnecting" ? (
          <>
            <span className="loading loading-spinner loading-lg text-restro-green" />
            <h1 className="mt-4 text-lg font-medium text-gray-800 dark:text-gray-100">
              {t("refresh_page.reconnecting_title")}
            </h1>
            <p className="mt-1 text-sm text-gray-500">
              {t("refresh_page.reconnecting_description")}
            </p>
          </>
        ) : (
          <>
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-gray-100 dark:bg-gray-800">
              <IconWifiOff className="h-6 w-6 text-gray-500" />
            </div>
            <h1 className="mt-4 text-lg font-medium text-gray-800 dark:text-gray-100">
              {t("refresh_page.unavailable_title")}
            </h1>
            <p className="mt-1 text-sm text-gray-500">
              {t("refresh_page.unavailable_description")}
            </p>
            <div className="mt-6 flex flex-col items-center gap-3">
              <button
                onClick={reconnect}
                className="rounded-lg bg-primary px-5 py-2 text-sm text-white hover:opacity-90 transition"
              >
                {t("refresh_page.retry")}
              </button>
              <button
                onClick={redirectToLogin}
                className="text-sm text-gray-500 underline-offset-2 hover:underline"
              >
                {t("refresh_page.go_to_login")}
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
