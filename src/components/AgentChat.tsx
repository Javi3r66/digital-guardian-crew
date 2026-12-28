import { useEffect, useRef, useState } from "react";
import ReactMarkdown from "react-markdown";
import { Send, ThumbsUp, ThumbsDown, Sparkles, AlertTriangle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { AGENT_MAP, type AgentId } from "@/lib/agents";
import { cn } from "@/lib/utils";
import { haptic } from "@/lib/native";

const RVIAPROXY_URL =
  "https://rvbackendwly4cybx-rviaproxy.functions.fnc.fr-par.scw.cloud/";

const REQUEST_TIMEOUT_MS = 30000;

type ChatRole = "user" | "assistant";

interface ChatMessagePart {
  type: "text";
  text: string;
}

interface ChatMessage {
  id: string;
  role: ChatRole;
  parts: ChatMessagePart[];
}

export function AgentChat({
  agentId,
  centroCodigo = null,
}: {
  agentId: AgentId;
  centroCodigo?: string | null;
}) {
  void centroCodigo;
  const agent = AGENT_MAP[agentId];
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [status, setStatus] = useState<"ready" | "submitted" | "error">("ready");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<Record<string, "up" | "down">>({});
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const abortRef = useRef<AbortController | null>(null);

  const busy = status === "submitted";

  useEffect(() => {
    abortRef.current?.abort();
    abortRef.current = null;
    setMessages([]);
    setErrorMessage(null);
    setStatus("ready");
    inputRef.current?.focus();
  }, [agentId]);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
      abortRef.current = null;
    };
  }, []);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "auto", block: "nearest" });
  }, [messages.length, status]);

  async function sendMessageText(text: string) {
    const cleanText = text.trim();
    if (!cleanText || busy) return;

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    const timeoutId = window.setTimeout(() => {
      controller.abort();
    }, REQUEST_TIMEOUT_MS);

    const userMsg: ChatMessage = {
      id: `u-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      role: "user",
      parts: [{ type: "text", text: cleanText }],
    };

    const nextHistory = [...messages, userMsg];
    setMessages(nextHistory);
    setErrorMessage(null);
    setStatus("submitted");

    const payloadMessages = nextHistory.slice(-12).map((m) => ({
      role: m.role,
      content: m.parts
        .filter((p) => p.type === "text")
        .map((p) => p.text)
        .join("")
        .slice(0, 2000),
    }));

    try {
      const response = await fetch(RVIAPROXY_URL, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        signal: controller.signal,
        body: JSON.stringify({
          agent: agentId,
          messages: payloadMessages,
        }),
      });

      const data = (await response.json().catch(() => ({}))) as {
        reply?: string;
        error?: string;
      };

      if (controller.signal.aborted) return;

      if (!response.ok) {
        throw new Error(data.error || `Error HTTP ${response.status}`);
      }

      const assistantMsg: ChatMessage = {
        id: `a-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        role: "assistant",
        parts: [
          {
            type: "text",
            text: data.reply || "No se pudo obtener respuesta en este momento.",
          },
        ],
      };

      setMessages((prev) => [...prev, assistantMsg]);
      setStatus("ready");
    } catch (err) {
      if (controller.signal.aborted) {
        setStatus("error");
        setErrorMessage(
          "La consulta ha tardado demasiado y se ha cancelado. Vuelve a intentarlo.",
        );
        return;
      }

      setStatus("error");
      setErrorMessage(
        err instanceof Error && err.message
          ? err.message
          : "No se ha podido contactar con el agente. Vuelve a intentarlo en unos segundos.",
      );
    } finally {
      window.clearTimeout(timeoutId);
      if (abortRef.current === controller) {
        abortRef.current = null;
      }
    }
  }

  function submit() {
    const text = input.trim();
    if (!text || busy) return;
    void haptic("light");
    setInput("");
    void sendMessageText(text);
  }

  return (
    <div className="flex h-[75svh] max-h-[780px] min-h-[480px] flex-col overflow-hidden rounded-2xl border border-border bg-card shadow-sm">
      <div className="flex items-center gap-3 border-b border-border px-5 py-4">
        <span className="flex size-10 items-center justify-center rounded-xl bg-primary/10 text-primary">
          <agent.icon className="size-5" />
        </span>
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold text-foreground">
            {agent.name} · {agent.role}
          </p>
          <p className="truncate text-xs text-muted-foreground">
            Sistema de IA · no sustituye a un profesional colegiado
          </p>
        </div>
      </div>

      <div className="touch-scroll flex-1 space-y-4 overflow-y-auto px-4 py-5 sm:px-5">
        <div className="rounded-xl bg-muted/60 px-4 py-3 text-sm text-muted-foreground">
          {agent.greeting}
        </div>

        {messages.length === 0 && (
          <div className="flex flex-wrap gap-2">
            {agent.examples.map((ex) => (
              <button
                key={ex}
                type="button"
                onClick={() => {
                  if (!busy) void sendMessageText(ex);
                }}
                className="rounded-full border border-border px-3 py-2 text-xs text-muted-foreground transition-transform active:scale-95 active:border-primary active:text-primary"
              >
                {ex}
              </button>
            ))}
          </div>
        )}

        {messages.map((m) => {
          const text = m.parts
            .map((p) => (p.type === "text" ? p.text : ""))
            .join("");
          const mine = m.role === "user";
          return (
            <div key={m.id} className={cn("flex", mine ? "justify-end" : "justify-start")}>
              <div
                className={cn(
                  "max-w-[85%] rounded-2xl px-4 py-3 text-sm",
                  mine
                    ? "bg-primary text-primary-foreground"
                    : "border border-border bg-background text-foreground",
                )}
              >
                {mine ? (
                  <p className="whitespace-pre-wrap">{text}</p>
                ) : (
                  <>
                    <div className="agent-md">
                      <ReactMarkdown>{text}</ReactMarkdown>
                    </div>
                    <div className="mt-3 flex items-center gap-2 border-t border-border pt-2">
                      <span className="text-[11px] text-muted-foreground">
                        ¿Te ha sido útil?
                      </span>
                      {(["up", "down"] as const).map((v) => (
                        <button
                          key={v}
                          type="button"
                          aria-label={v === "up" ? "Útil" : "No útil"}
                          onClick={() => {
                            void haptic("light");
                            setFeedback((f) => ({ ...f, [m.id]: v }));
                          }}
                          className={cn(
                            "rounded-md p-1.5 text-muted-foreground transition-colors active:text-primary",
                            feedback[m.id] === v && "bg-primary/10 text-primary",
                          )}
                        >
                          {v === "up" ? (
                            <ThumbsUp className="size-3.5" />
                          ) : (
                            <ThumbsDown className="size-3.5" />
                          )}
                        </button>
                      ))}
                      {feedback[m.id] && (
                        <span className="flex items-center gap-1 text-[11px] text-primary">
                          <Sparkles className="size-3" /> gracias por tu valoración
                        </span>
                      )}
                    </div>
                  </>
                )}
              </div>
            </div>
          );
        })}

        {status === "submitted" && (
          <div className="flex gap-1.5 px-1">
            {[0, 1, 2].map((i) => (
              <span
                key={i}
                className="size-2 animate-bounce rounded-full bg-primary/50"
                style={{ animationDelay: `${i * 120}ms` }}
              />
            ))}
          </div>
        )}

        {status === "error" && (
          <div className="flex items-start gap-2 rounded-xl border border-destructive/40 bg-destructive/5 px-4 py-3 text-sm text-destructive">
            <AlertTriangle className="mt-0.5 size-4 shrink-0" />
            <span>
              {errorMessage ||
                "No se ha podido contactar con el agente. Vuelve a intentarlo en unos segundos."}
            </span>
          </div>
        )}
        <div ref={endRef} />
      </div>

      <div className="border-t border-border bg-muted/30 px-4 py-2 text-[11px] text-muted-foreground">
        Para que este servicio esté disponible para el máximo de personas, existe un límite de
        mensajes por hora compartido en cada red. Si lo alcanzas, el chat te lo indicará y podrás
        continuar más tarde.
      </div>

      <div className="border-t border-border p-3 pb-safe">
        <div className="flex items-end gap-2">
          <Textarea
            ref={inputRef}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                submit();
              }
            }}
            rows={1}
            placeholder="Describe la situación sin incluir nombres ni datos personales…"
            className="max-h-32 min-h-11 resize-none"
          />
          <Button
            onClick={submit}
            disabled={busy || !input.trim()}
            size="icon"
            className="size-11"
          >
            <Send className="size-4" />
          </Button>
        </div>
        <p className="mt-2 px-1 text-[11px] text-muted-foreground">
          Emergencias 112 · Policía 091 · INCIBE 017 · ANAR 900 20 20 10 · Conducta suicida 024
        </p>
      </div>
    </div>
  );
}
