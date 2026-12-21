"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import type { Books } from "@/lib/types";

type BooksContextValue = {
  books: Books | null;
  error: string;
  loading: boolean;
  refresh: () => Promise<void>;
  act: (type: string, payload?: Record<string, unknown>) => Promise<string | undefined>;
};

const BooksContext = createContext<BooksContextValue | null>(null);

export function BooksProvider({ children }: { children: React.ReactNode }) {
  const [books, setBooks] = useState<Books | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    const response = await fetch("/api/books", { cache: "no-store" });
    if (response.status === 401) {
      setBooks(null);
      setError("signed-out");
      setLoading(false);
      return;
    }
    if (!response.ok) {
      setError("The books could not be loaded.");
      setLoading(false);
      return;
    }
    setBooks((await response.json()) as Books);
    setError("");
    setLoading(false);
  }, []);

  useEffect(() => {
    // Loading shared books is an external fetch; state updates happen after the response.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void refresh();
    const timer = window.setInterval(() => void refresh(), 20000);
    const onFocus = () => void refresh();
    window.addEventListener("focus", onFocus);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("focus", onFocus);
    };
  }, [refresh]);

  const act = useCallback(
    async (type: string, payload: Record<string, unknown> = {}) => {
      const response = await fetch("/api/action", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ type, payload }),
      });
      const data = (await response.json().catch(() => ({}))) as { error?: string; id?: string };
      if (!response.ok) throw new Error(data.error || "Could not save that.");
      await refresh();
      return data.id;
    },
    [refresh],
  );

  const value = useMemo(() => ({ books, error, loading, refresh, act }), [books, error, loading, refresh, act]);
  return <BooksContext.Provider value={value}>{children}</BooksContext.Provider>;
}

export function useBooks() {
  const value = useContext(BooksContext);
  if (!value) throw new Error("Books are not ready.");
  return value;
}
