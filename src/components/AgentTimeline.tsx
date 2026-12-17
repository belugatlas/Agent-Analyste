import { useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Info,
  Brain,
  Code,
  CheckCircle,
  MessageSquare,
  AlertCircle,
  Loader2,
  ChevronDown,
  HelpCircle,
} from 'lucide-react';

export interface TimelineEvent {
  id: number;
  kind: 'info' | 'thinking' | 'tool_call' | 'tool_result' | 'text' | 'error';
  label: string;
  detail?: string;
  toolName?: string;
  startTime?: number;
  endTime?: number;
  callId?: string;
}

const ICONS = {
  info: Info,
  thinking: Brain,
  tool_call: Code,
  tool_result: CheckCircle,
  text: MessageSquare,
  error: AlertCircle,
} as const;

export function AgentTimeline({
  events,
  running,
  paused,
  hasReport,
  onViewReport,
  onDecisionClick,
  metrics,
}: {
  events: TimelineEvent[];
  running: boolean;
  paused?: boolean;
  hasReport?: boolean;
  onViewReport?: () => void;
  onDecisionClick?: () => void;
  metrics?: { durationSecs: number; tokenCount: number; documentCount: number };
}) {
  const endRef = useRef<HTMLDivElement>(null);
  const [, setTick] = useState(0);

  useEffect(() => {
    let timer: ReturnType<typeof setInterval> | undefined;
    if (running) {
      timer = setInterval(() => {
        setTick((t) => t + 1);
      }, 100);
    }
    return () => {
      if (timer) clearInterval(timer);
    };
  }, [running]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, [events.length, running]);

  return (
    <div className="w-full flex flex-col items-center py-8 relative px-6">
      {events.length > 0 && (
        <div className="absolute top-0 bottom-0 left-1/2 w-px bg-white/15 -translate-x-1/2 z-0" />
      )}

      <div className="space-y-5 w-full max-w-lg relative z-10">
        <AnimatePresence initial={false}>
          {events.map((e) => {
            const Icon = ICONS[e.kind];
            const now = Date.now();
            const durationMs = e.endTime
              ? e.endTime - (e.startTime || e.endTime)
              : e.startTime && running
                ? Math.max(0, now - e.startTime)
                : 0;
            const durationSec = (durationMs / 1000).toFixed(2);

            return (
              <motion.div
                key={e.id}
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                className="bg-black/35 backdrop-blur-md border border-white/10 rounded-xl w-full flex flex-col overflow-hidden"
              >
                <div className="p-5 flex flex-col gap-3">
                  <div className="flex items-center gap-3">
                    <Icon className="w-4 h-4 shrink-0" />
                    <h3 className="font-semibold text-sm tracking-tight">{e.label}</h3>
                  </div>

                  {e.detail && (
                    <div className="bg-white/5 rounded-lg p-3.5 text-xs leading-relaxed opacity-85 font-mono overflow-x-auto whitespace-pre-wrap break-words max-h-40 overflow-y-auto w-full">
                      {e.detail}
                    </div>
                  )}
                </div>

                <div className="border-t border-white/10 bg-black/25 px-5 py-2.5 flex items-center justify-between text-[11px] opacity-65">
                  <div className="flex items-center gap-1.5">
                    {e.toolName ? (
                      <>
                        <Code className="w-3 h-3" />
                        <span className="font-mono">{e.toolName}</span>
                      </>
                    ) : (
                      <span>Étape enregistrée</span>
                    )}
                  </div>
                  <span className="tabular-nums">{durationSec} s</span>
                </div>
              </motion.div>
            );
          })}
        </AnimatePresence>

        {running && !paused && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            className="bg-black/35 backdrop-blur-md border border-white/10 rounded-xl p-5 w-full flex items-center gap-3"
          >
            <Loader2 className="w-4 h-4 animate-spin shrink-0" />
            <span className="font-medium text-sm">Analyse en cours...</span>
          </motion.div>
        )}

        {paused && (
          <motion.div
            initial={{ opacity: 0, scale: 0.98 }}
            animate={{ opacity: 1, scale: 1 }}
            className="bg-black/45 backdrop-blur-md border border-amber-500/50 rounded-xl p-5 w-full flex items-center justify-between cursor-pointer hover:bg-black/60 transition-colors"
            onClick={onDecisionClick}
          >
            <div className="flex items-center gap-3">
              <HelpCircle className="w-5 h-5 text-amber-400 shrink-0" />
              <div>
                <h3 className="font-semibold text-sm">Décision stratégique requise</h3>
                <p className="text-xs opacity-70 mt-0.5">
                  Cliquez pour inspecter les éléments détectés.
                </p>
              </div>
            </div>
            <ChevronDown className="w-4 h-4 opacity-55 -rotate-90" />
          </motion.div>
        )}

        {hasReport && (
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            className="bg-black/40 backdrop-blur-md border border-emerald-500/40 rounded-xl w-full flex flex-col cursor-pointer hover:bg-black/55 transition-colors"
            onClick={onViewReport}
          >
            <div className="p-5 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <CheckCircle className="w-5 h-5 text-emerald-400 shrink-0" />
                <div>
                  <h3 className="font-semibold text-sm">Votre rapport d&apos;analyse est prêt</h3>
                  <p className="text-xs opacity-70 mt-0.5">
                    Cliquez pour ouvrir le rapport complet et les graphiques.
                  </p>
                </div>
              </div>
              <ChevronDown className="w-4 h-4 opacity-55 -rotate-90" />
            </div>
            {metrics && (
              <div className="border-t border-white/10 bg-black/25 px-5 py-2.5 flex flex-wrap gap-4 text-[11px] opacity-70 tabular-nums">
                <span>Documents : {metrics.documentCount}</span>
                <span>·</span>
                <span>Durée : {metrics.durationSecs}s</span>
                <span>·</span>
                <span>Tokens : {metrics.tokenCount.toLocaleString('fr-FR')}</span>
              </div>
            )}
          </motion.div>
        )}

        <div ref={endRef} className="h-4 w-full" />
      </div>
    </div>
  );
}
