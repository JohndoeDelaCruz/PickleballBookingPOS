"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { stackError, type ScoreAction, type StackBoard, type StackGame } from "@/lib/paddle-stack";
import { createClient } from "@/lib/supabase/client";
import { useToast } from "./toast";

export function useStackBoard(session: string, staff = false, key: string | null = null) {
  const showToast = useToast();
  const [board, setBoard] = useState<StackBoard | null>(null);
  const [loading, setLoading] = useState(true);
  const [connectionLost, setConnectionLost] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const updating = useRef(false);
  const generation = useRef(0);
  const mounted = useRef(false);

  const read = useCallback(async () => {
    const { data, error } = await createClient().rpc("get_paddle_stack", {
      p_session: session, p_key: key, p_staff: staff,
    });
    if (error) throw error;
    return data as StackBoard | null;
  }, [session, key, staff]);

  useEffect(() => {
    mounted.current = true;
    let stopped = false;
    let reading = false;
    async function refresh() {
      if (reading || updating.current || document.hidden) return;
      reading = true;
      const revision = generation.current;
      try {
        const next = await read();
        if (!stopped && revision === generation.current) {
          setBoard(next);
          setConnectionLost(false);
        }
      } catch {
        if (!stopped && revision === generation.current) setConnectionLost(true);
      } finally {
        if (!stopped && revision === generation.current) setLoading(false);
        reading = false;
      }
    }
    void refresh();
    const timer = window.setInterval(refresh, 3000);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      stopped = true;
      mounted.current = false;
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [read]);

  async function run(rpc: string, args: Record<string, unknown>) {
    if (updating.current) return null;
    updating.current = true;
    const revision = ++generation.current;
    setBusy(true);
    setError("");
    let result: { data: unknown } | null = null;
    try {
      const { data, error } = await createClient().rpc(rpc, { p_session: session, ...args });
      if (error) throw error;
      result = { data };
    } catch (error) {
      if (mounted.current) setError(stackError(error, "We couldn’t confirm the update. Check the board before trying again."));
    }
    try {
      const next = await read();
      if (mounted.current && revision === generation.current) {
        setBoard(next);
        setConnectionLost(false);
      }
    } catch {
      if (mounted.current) setConnectionLost(true);
    } finally {
      updating.current = false;
      if (mounted.current) setBusy(false);
    }
    return result;
  }

  const score = async (game: StackGame, action: ScoreAction) => {
    const result = await run("paddle_stack_score", {
      p_game: game.id, p_revision: game.revision, p_action: action, p_key: key,
    });
    if (result && action === "finish") showToast("Final score saved.");
    if (result && action === "cancel") showToast("Game canceled. Players returned to the queue.");
    return result;
  };
  return { board, loading, connectionLost, busy, error, clearError: () => setError(""), run, score };
}
