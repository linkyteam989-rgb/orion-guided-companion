// Who is signed in and whether their Google account may use Orión.
import { useCallback, useEffect, useState } from "react";

import { getMe } from "@/lib/api.gen";
import { useSession } from "@/lib/supabase-auth";

export type Access =
  | { status: "loading" }
  | { status: "signedOut" }
  | { status: "denied"; email: string }
  | { status: "error"; retry: () => void }
  | { status: "ready"; email: string; displayName: string };

export function useAccess(): Access {
  const { session, loading } = useSession();
  const userId = session?.user.id ?? null;
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<{ userId: string; access: Access } | null>(null);
  const retry = useCallback(() => setAttempt((value) => value + 1), []);

  useEffect(() => {
    if (!userId) return;
    let live = true;
    getMe()
      .then((me) => {
        if (!live) return;
        setResult({
          userId,
          access: me.authorized
            ? { status: "ready", email: me.email, displayName: me.displayName }
            : { status: "denied", email: me.email },
        });
      })
      .catch(() => {
        if (live) setResult({ userId, access: { status: "error", retry } });
      });
    return () => {
      live = false;
    };
  }, [userId, attempt, retry]);

  if (loading) return { status: "loading" };
  if (!userId) return { status: "signedOut" };
  if (!result || result.userId !== userId) return { status: "loading" };
  return result.access;
}
