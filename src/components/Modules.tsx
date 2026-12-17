import React, { useEffect, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import {
  Bot,
  Brain,
  Activity,
  Send,
  BookOpen,
  Play,
  RefreshCw,
  Download,
  PlugZap,
  FileText,
  ArrowRight,
  Loader2,
  Trash2,
} from 'lucide-react';
import { InjectedGwsContext } from './ConnectorsModal';

export interface ChatMessage {
  role: 'user' | 'assistant';
  text: string;
  meta?: {
    durationMs?: number;
    tokens?: number;
    thinkingLevel?: string;
    timestamp: string;
  };
}

interface BrainDemoCommand {
  id: string;
  title: string;
  summary: string;
  prompt: string;
}

const BRAIN_DEMO_COMMANDS: BrainDemoCommand[] = [
  {
    id: 'audit-backend',
    title: 'Audit Backend ↔ Agents',
    summary: 'Vérifier l’interconnexion serveur, Gemini Interactions et journaux',
    prompt:
      "Exécute un audit complet d'interconnexion entre le serveur backend Express, le moteur Gemini Interactions, les passerelles MCP configurées et les journaux d'exécution. Liste les points vérifiés et les éventuelles actions recommandées.",
  },
  {
    id: 'audit-sec',
    title: 'Contrôle SEC & Risques',
    summary: 'Auditer la cohérence de la dernière analyse TICKR',
    prompt:
      "Audite le dernier rapport financier TICKR disponible en session : vérifie la cohérence entre le score de conviction, les risques identifiés et les sources SEC. Si aucune analyse TICKR n'est encore chargée, indique la procédure optimale pour lancer un audit sur NVDA ou AAPL.",
  },
  {
    id: 'audit-gws',
    title: 'Diagnostic Google Workspace',
    summary: 'Inspecter les connecteurs Drive, Docs & Sheets et le contexte injecté',
    prompt:
      "Réalise un diagnostic du connecteur Google Workspace (Drive, Docs, Sheets). Analyse tout document Google Docs ou Google Sheets actuellement injecté dans le contexte, résume ses points clés et précise les formats d'export disponibles.",
  },
  {
    id: 'audit-temp',
    title: 'Calibration Température & Coût',
    summary: 'Évaluer le réglage actuel de température et le niveau de raisonnement',
    prompt:
      "Évalue le réglage actuel de température LLM et sa correspondance sur la profondeur de raisonnement. Recommande la valeur idéale selon trois profils : audit de conformité strict, recherche SEC approfondie et exploration stratégique.",
  },
  {
    id: 'stress-test',
    title: 'Simulation Stress-Test',
    summary: 'Tester la résilience multi-agents et les garde-fous',
    prompt:
      "Lance une simulation de stress-test multi-agents entre Brain d'Audit, Orbital et TICKR : vérifie les garde-fous (confirmation utilisateur avant mutation Google Workspace, isolation des clés serveur, gestion des erreurs 401/500) et produis un rapport synthétique.",
  },
];

const ORBITAL_PRESETS = [
  {
    label: 'Configurer Google Drive & Sheets',
    prompt:
      "Explique étape par étape comment connecter Google Drive, Docs et Sheets depuis les paramètres et injecter un tableur financier dans Brain d'Audit.",
  },
  {
    label: 'Régler un connecteur MCP HTTP',
    prompt:
      "Quelle configuration recommandes-tu pour brancher un connecteur MCP Streamable HTTP externe et vérifier sa latence dans l'application ?",
  },
  {
    label: 'Optimiser Température & Thème',
    prompt:
      "Comment ajuster la température LLM et choisir entre les thèmes Modern, Futuriste et Classic pour une session d'audit financier intensive ?",
  },
];

function getThemeCardSurface(theme: 'modern' | 'futuristic' | 'classic') {
  if (theme === 'futuristic') {
    return 'bg-zinc-900/60 border-cyan-900/50';
  }
  if (theme === 'classic') {
    return 'bg-[#171614] border-[#2f2d28]';
  }
  return 'bg-slate-900/60 border-slate-800';
}

export function BrainModule({
  theme,
  accentClasses,
  temperature,
  headerFont,
  messages,
  setMessages,
  injectedContext,
  connectorsSummary,
  activeTickerReport,
  onOpenConnectors,
}: {
  theme: 'modern' | 'futuristic' | 'classic';
  accentClasses: string;
  temperature: number;
  headerFont: string;
  messages: ChatMessage[];
  setMessages: React.Dispatch<React.SetStateAction<ChatMessage[]>>;
  injectedContext: InjectedGwsContext | null;
  connectorsSummary: string;
  activeTickerReport: any;
  onOpenConnectors: () => void;
}) {
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);

  const surface = getThemeCardSurface(theme);

  const executeAuditCommand = async (promptText: string) => {
    const trimmed = promptText.trim();
    if (!trimmed || loading) return;

    const userMsg: ChatMessage = {
      role: 'user',
      text: trimmed,
      meta: { timestamp: new Date().toLocaleTimeString('fr-FR') },
    };

    const nextHistory = [...messages, userMsg];
    setMessages(nextHistory);
    setInput('');
    setLoading(true);

    try {
      const res = await fetch('/api/brain', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: trimmed,
          history: nextHistory.slice(-8),
          temperature,
          gwsContext: injectedContext
            ? `[${injectedContext.type.toUpperCase()} : ${injectedContext.title}]\n${injectedContext.content}`
            : undefined,
          connectorsSummary,
          activeTickerReport,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || `Erreur serveur ${res.status}`);
      }

      setMessages((prev) => [
        ...prev,
        {
          role: 'assistant',
          text: data.reply,
          meta: {
            durationMs: data.durationMs,
            tokens: data.tokens,
            thinkingLevel: data.thinkingLevel,
            timestamp: new Date().toLocaleTimeString('fr-FR'),
          },
        },
      ]);
    } catch (err: any) {
      setMessages((prev) => [
        ...prev,
        {
          role: 'assistant',
          text: `Erreur lors de l'audit : ${err?.message || 'Service indisponible.'}`,
          meta: { timestamp: new Date().toLocaleTimeString('fr-FR') },
        },
      ]);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex flex-col h-full w-full max-w-5xl mx-auto px-6 py-6 min-h-0">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 mb-5">
        <div className="flex items-center gap-3">
          <div className={`p-2.5 rounded-lg ${accentClasses}`}>
            <Brain className="w-5 h-5" />
          </div>
          <div>
            <h1 className={`text-2xl font-bold leading-tight ${headerFont}`}>Brain d&apos;Audit</h1>
            <p className="text-xs opacity-70 mt-0.5">
              Supervision système · Température {temperature.toFixed(1)} ·{' '}
              {injectedContext ? `Source : ${injectedContext.title}` : 'Aucune source Drive active'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onOpenConnectors}
            className="px-3.5 py-2 text-xs font-medium rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 flex items-center gap-2 transition-colors whitespace-nowrap"
          >
            <PlugZap className="w-3.5 h-3.5" />
            Connecteurs GWS / MCP
          </button>
          <button
            type="button"
            onClick={() =>
              setMessages([
                {
                  role: 'assistant',
                  text: "Session Brain d'Audit réinitialisée. Sélectionnez une commande de démonstration ci-dessous ou saisissez votre directive d'audit.",
                  meta: { timestamp: new Date().toLocaleTimeString('fr-FR') },
                },
              ])
            }
            className="px-3 py-2 text-xs rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 flex items-center gap-1.5 transition-colors whitespace-nowrap"
            title="Effacer la conversation"
          >
            <Trash2 className="w-3.5 h-3.5" />
            Effacer
          </button>
        </div>
      </div>

      {/* Démo de Commandes Brain d'Audit */}
      <div className={`rounded-xl border p-4 mb-4 ${surface}`}>
        <div className="flex items-center justify-between gap-2 mb-3">
          <div className="text-xs font-semibold tracking-wide opacity-80">
            Démo de commandes Brain d&apos;Audit (exécution directe)
          </div>
          <span className="text-[11px] opacity-55 tabular-nums">
            {BRAIN_DEMO_COMMANDS.length} scénarios prêts
          </span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
          {BRAIN_DEMO_COMMANDS.map((cmd) => (
            <button
              key={cmd.id}
              type="button"
              disabled={loading}
              onClick={() => executeAuditCommand(cmd.prompt)}
              className="text-left p-3 rounded-lg border border-white/10 bg-black/25 hover:bg-white/10 disabled:opacity-50 transition-colors flex flex-col justify-between gap-2 group"
            >
              <div>
                <div className="text-xs font-semibold leading-snug flex items-center justify-between gap-1">
                  <span>{cmd.title}</span>
                  <Play className="w-3 h-3 opacity-60 group-hover:opacity-100 shrink-0" />
                </div>
                <p className="text-[11px] opacity-60 mt-1 line-clamp-2 leading-relaxed">
                  {cmd.summary}
                </p>
              </div>
            </button>
          ))}
        </div>
      </div>

      {/* Conversation Feed */}
      <div className={`flex-1 overflow-y-auto rounded-xl border p-5 mb-4 space-y-5 min-h-0 ${surface}`}>
        {messages.map((m, i) => (
          <div key={i} className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}>
            <div
              className={`max-w-[85%] rounded-xl px-4 py-3 text-sm leading-relaxed ${
                m.role === 'user'
                  ? `${accentClasses}`
                  : 'bg-black/35 border border-white/10 text-current'
              }`}
            >
              {m.role === 'assistant' ? (
                <div className="prose prose-invert prose-sm max-w-none prose-headings:font-semibold prose-p:my-1.5 prose-ul:my-1.5">
                  <ReactMarkdown>{m.text}</ReactMarkdown>
                </div>
              ) : (
                <div>{m.text}</div>
              )}

              {m.meta && (
                <div className="mt-2 pt-2 border-t border-white/10 text-[11px] opacity-60 tabular-nums flex flex-wrap gap-2">
                  <span>{m.meta.timestamp}</span>
                  {m.meta.durationMs !== undefined && (
                    <>
                      <span>·</span>
                      <span>{m.meta.durationMs} ms</span>
                    </>
                  )}
                  {m.meta.tokens !== undefined && m.meta.tokens > 0 && (
                    <>
                      <span>·</span>
                      <span>{m.meta.tokens} tokens</span>
                    </>
                  )}
                  {m.meta.thinkingLevel && (
                    <>
                      <span>·</span>
                      <span>Raisonnement : {m.meta.thinkingLevel}</span>
                    </>
                  )}
                </div>
              )}
            </div>
          </div>
        ))}

        {loading && (
          <div className="flex justify-start">
            <div className="rounded-xl px-4 py-3 text-xs bg-black/35 border border-white/10 flex items-center gap-2 opacity-80">
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>Audit en cours via Gemini Interactions...</span>
            </div>
          </div>
        )}
      </div>

      {/* Command Input */}
      <div className="flex gap-2">
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && executeAuditCommand(input)}
          disabled={loading}
          placeholder="Saisissez une commande d'audit système, financier ou documentaire..."
          className="flex-1 bg-black/35 border border-white/15 rounded-xl px-4 py-3 text-sm outline-none focus:border-white/40 transition-colors"
        />
        <button
          type="button"
          disabled={loading || !input.trim()}
          onClick={() => executeAuditCommand(input)}
          className={`px-5 py-3 rounded-xl flex items-center justify-center gap-2 text-sm font-medium disabled:opacity-50 transition-colors whitespace-nowrap ${accentClasses}`}
        >
          <Send className="w-4 h-4" />
          <span>Auditer</span>
        </button>
      </div>
    </div>
  );
}

export function OrbitalModule({
  theme,
  accentClasses,
  temperature,
  headerFont,
  messages,
  setMessages,
  connectorsSummary,
}: {
  theme: 'modern' | 'futuristic' | 'classic';
  accentClasses: string;
  temperature: number;
  headerFont: string;
  messages: ChatMessage[];
  setMessages: React.Dispatch<React.SetStateAction<ChatMessage[]>>;
  connectorsSummary: string;
}) {
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);

  const surface = getThemeCardSurface(theme);

  const sendOrbitalPrompt = async (promptText: string) => {
    const trimmed = promptText.trim();
    if (!trimmed || loading) return;

    const userMsg: ChatMessage = {
      role: 'user',
      text: trimmed,
      meta: { timestamp: new Date().toLocaleTimeString('fr-FR') },
    };

    const nextHistory = [...messages, userMsg];
    setMessages(nextHistory);
    setInput('');
    setLoading(true);

    try {
      const res = await fetch('/api/orbital', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: trimmed,
          history: nextHistory.slice(-8),
          temperature,
          currentConfig: {
            theme,
            temperature,
            connectorsSummary,
          },
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || `Erreur serveur ${res.status}`);
      }
      setMessages((prev) => [
        ...prev,
        {
          role: 'assistant',
          text: data.reply,
          meta: {
            durationMs: data.durationMs,
            tokens: data.tokens,
            timestamp: new Date().toLocaleTimeString('fr-FR'),
          },
        },
      ]);
    } catch (err: any) {
      setMessages((prev) => [
        ...prev,
        {
          role: 'assistant',
          text: `Erreur Orbital : ${err?.message || 'Service indisponible.'}`,
          meta: { timestamp: new Date().toLocaleTimeString('fr-FR') },
        },
      ]);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex flex-col h-full w-full max-w-5xl mx-auto px-6 py-6 min-h-0">
      <div className="flex flex-wrap items-center justify-between gap-4 mb-5">
        <div className="flex items-center gap-3">
          <div className={`p-2.5 rounded-lg ${accentClasses}`}>
            <Bot className="w-5 h-5" />
          </div>
          <div>
            <h1 className={`text-2xl font-bold leading-tight ${headerFont}`}>Chatbot Orbital</h1>
            <p className="text-xs opacity-70 mt-0.5">
              Assistant de configuration des agents, connecteurs MCP et passerelles Google Workspace
            </p>
          </div>
        </div>
      </div>

      {/* Quick Configuration Prompts */}
      <div className="flex flex-wrap gap-2 mb-4">
        {ORBITAL_PRESETS.map((preset) => (
          <button
            key={preset.label}
            type="button"
            disabled={loading}
            onClick={() => sendOrbitalPrompt(preset.prompt)}
            className="px-3.5 py-2 text-xs font-medium rounded-lg border border-white/10 bg-white/5 hover:bg-white/10 transition-colors whitespace-nowrap"
          >
            {preset.label}
          </button>
        ))}
      </div>

      <div className={`flex-1 overflow-y-auto rounded-xl border p-5 mb-4 space-y-5 min-h-0 ${surface}`}>
        {messages.map((m, i) => (
          <div key={i} className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}>
            <div
              className={`max-w-[85%] rounded-xl px-4 py-3 text-sm leading-relaxed ${
                m.role === 'user'
                  ? `${accentClasses}`
                  : 'bg-black/35 border border-white/10 text-current'
              }`}
            >
              {m.role === 'assistant' ? (
                <div className="prose prose-invert prose-sm max-w-none prose-headings:font-semibold prose-p:my-1.5 prose-ul:my-1.5">
                  <ReactMarkdown>{m.text}</ReactMarkdown>
                </div>
              ) : (
                <div>{m.text}</div>
              )}

              {m.meta && (
                <div className="mt-2 pt-2 border-t border-white/10 text-[11px] opacity-60 tabular-nums flex flex-wrap gap-2">
                  <span>{m.meta.timestamp}</span>
                  {m.meta.durationMs !== undefined && (
                    <>
                      <span>·</span>
                      <span>{m.meta.durationMs} ms</span>
                    </>
                  )}
                  {m.meta.tokens !== undefined && m.meta.tokens > 0 && (
                    <>
                      <span>·</span>
                      <span>{m.meta.tokens} tokens</span>
                    </>
                  )}
                </div>
              )}
            </div>
          </div>
        ))}

        {loading && (
          <div className="flex justify-start">
            <div className="rounded-xl px-4 py-3 text-xs bg-black/35 border border-white/10 flex items-center gap-2 opacity-80">
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>Orbital prépare les recommandations de configuration...</span>
            </div>
          </div>
        )}
      </div>

      <div className="flex gap-2">
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && sendOrbitalPrompt(input)}
          disabled={loading}
          placeholder="Ex: Comment optimiser le connecteur Google Sheets avec Brain d'Audit ?"
          className="flex-1 bg-black/35 border border-white/15 rounded-xl px-4 py-3 text-sm outline-none focus:border-white/40 transition-colors"
        />
        <button
          type="button"
          disabled={loading || !input.trim()}
          onClick={() => sendOrbitalPrompt(input)}
          className={`px-5 py-3 rounded-xl flex items-center justify-center gap-2 text-sm font-medium disabled:opacity-50 transition-colors whitespace-nowrap ${accentClasses}`}
        >
          <Send className="w-4 h-4" />
          <span>Envoyer</span>
        </button>
      </div>
    </div>
  );
}

interface BenchmarkData {
  summary: {
    sessionRuns: number;
    avgLatencyMs: number;
    totalTokens: number;
    successRate: number;
    persistedLogsCount: number;
  };
  recentRuns: Array<{
    id: string;
    module: string;
    label: string;
    model: string;
    durationMs: number;
    tokens: number;
    temperature: number;
    status: string;
    timestamp: string;
  }>;
  persistedLogs: Array<{
    id: string;
    filename: string;
    ticker: string;
    sizeBytes: number;
    modifiedAt: string;
    downloadUrl: string;
  }>;
}

export function BenchmarksModule({
  theme,
  accentClasses,
  headerFont,
  onNavigate,
}: {
  theme: 'modern' | 'futuristic' | 'classic';
  accentClasses: string;
  headerFont: string;
  onNavigate: (module: 'brain' | 'tickr') => void;
}) {
  const [data, setData] = useState<BenchmarkData | null>(null);
  const [loading, setLoading] = useState(true);

  const surface = getThemeCardSurface(theme);

  const fetchBenchmarks = async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/benchmarks');
      if (res.ok) {
        const json = await res.json();
        setData(json);
      }
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchBenchmarks();
  }, []);

  return (
    <div className="flex flex-col h-full w-full max-w-6xl mx-auto px-6 py-6 overflow-y-auto space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className={`p-2.5 rounded-lg ${accentClasses}`}>
            <Activity className="w-5 h-5" />
          </div>
          <div>
            <h1 className={`text-2xl font-bold leading-tight ${headerFont}`}>
              Benchmarks &amp; Télémétrie
            </h1>
            <p className="text-xs opacity-70 mt-0.5">
              Mesures réelles des exécutions de session et journaux JSONL enregistrés sur le serveur
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={fetchBenchmarks}
          className="px-3.5 py-2 text-xs font-medium rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 flex items-center gap-2 transition-colors whitespace-nowrap"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          Actualiser
        </button>
      </div>

      {/* KPI Row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className={`p-5 rounded-xl border ${surface}`}>
          <div className="text-xs opacity-65 mb-1">Exécutions (session)</div>
          <div className={`text-3xl font-bold tabular-nums ${headerFont}`}>
            {data?.summary.sessionRuns ?? 0}
          </div>
        </div>
        <div className={`p-5 rounded-xl border ${surface}`}>
          <div className="text-xs opacity-65 mb-1">Latence moyenne</div>
          <div className={`text-3xl font-bold tabular-nums ${headerFont}`}>
            {data?.summary.avgLatencyMs ? `${data.summary.avgLatencyMs} ms` : '—'}
          </div>
        </div>
        <div className={`p-5 rounded-xl border ${surface}`}>
          <div className="text-xs opacity-65 mb-1">Tokens consommés</div>
          <div className={`text-3xl font-bold tabular-nums ${headerFont}`}>
            {data?.summary.totalTokens ? data.summary.totalTokens.toLocaleString('fr-FR') : '0'}
          </div>
        </div>
        <div className={`p-5 rounded-xl border ${surface}`}>
          <div className="text-xs opacity-65 mb-1">Journaux JSONL archivés</div>
          <div className={`text-3xl font-bold tabular-nums ${headerFont}`}>
            {data?.summary.persistedLogsCount ?? 0}
          </div>
        </div>
      </div>

      {/* Session Runs */}
      <div className={`rounded-xl border overflow-hidden ${surface}`}>
        <div className="px-5 py-3.5 border-b border-white/10 flex items-center justify-between">
          <h2 className="text-sm font-semibold">Activité des Agents (Session active)</h2>
          <span className="text-xs opacity-60 tabular-nums">
            Taux de réussite : {data?.summary.successRate ?? 100}%
          </span>
        </div>

        {!data || data.recentRuns.length === 0 ? (
          <div className="p-8 text-center space-y-3">
            <p className="text-sm opacity-70">
              Aucune exécution enregistrée dans cette session pour le moment.
            </p>
            <div className="flex justify-center gap-2">
              <button
                type="button"
                onClick={() => onNavigate('brain')}
                className={`px-4 py-2 text-xs font-medium rounded-lg ${accentClasses}`}
              >
                Lancer une démo Brain d&apos;Audit
              </button>
              <button
                type="button"
                onClick={() => onNavigate('tickr')}
                className="px-4 py-2 text-xs font-medium rounded-lg bg-white/10 hover:bg-white/15"
              >
                Analyser un Ticker
              </button>
            </div>
          </div>
        ) : (
          <div className="divide-y divide-white/10">
            {data.recentRuns.map((run) => (
              <div
                key={run.id}
                className="px-5 py-3 flex flex-wrap items-center justify-between gap-4 text-xs hover:bg-white/5 transition-colors"
              >
                <div className="min-w-0 space-y-0.5">
                  <div className="font-medium truncate">{run.label}</div>
                  <div className="opacity-60 tabular-nums">
                    Module : {run.module.toUpperCase()} · Modèle : {run.model} · Temp :{' '}
                    {run.temperature.toFixed(1)}
                  </div>
                </div>
                <div className="flex items-center gap-4 tabular-nums shrink-0">
                  <span className={run.status === 'success' ? 'text-emerald-400' : 'text-red-400'}>
                    {run.status === 'success' ? 'Succès' : 'Échec'}
                  </span>
                  <span className="opacity-75">{run.durationMs} ms</span>
                  <span className="opacity-65">{run.tokens} tok</span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Persisted Run Logs */}
      <div className={`rounded-xl border overflow-hidden ${surface}`}>
        <div className="px-5 py-3.5 border-b border-white/10">
          <h2 className="text-sm font-semibold">Journaux d&apos;analyse SEC persistés (.jsonl)</h2>
        </div>

        {!data || data.persistedLogs.length === 0 ? (
          <div className="p-6 text-center text-xs opacity-65">
            Aucun fichier journal dans run_logs/.
          </div>
        ) : (
          <div className="divide-y divide-white/10">
            {data.persistedLogs.map((log) => (
              <div
                key={log.id}
                className="px-5 py-3 flex items-center justify-between gap-4 text-xs hover:bg-white/5 transition-colors"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <FileText className="w-4 h-4 opacity-60 shrink-0" />
                  <div className="min-w-0">
                    <div className="font-mono truncate">{log.filename}</div>
                    <div className="opacity-60 tabular-nums">
                      Ticker : {log.ticker} · {(log.sizeBytes / 1024).toFixed(1)} Ko ·{' '}
                      {new Date(log.modifiedAt).toLocaleString('fr-FR')}
                    </div>
                  </div>
                </div>
                <a
                  href={log.downloadUrl}
                  download={log.filename}
                  className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 flex items-center gap-1.5 transition-colors shrink-0 whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5" />
                  JSONL
                </a>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

export function ManualModule({
  theme,
  accentClasses,
  headerFont,
  onNavigate,
  onOpenConnectors,
}: {
  theme: 'modern' | 'futuristic' | 'classic';
  accentClasses: string;
  headerFont: string;
  onNavigate: (module: 'brain' | 'orbital' | 'benchmarks' | 'tickr') => void;
  onOpenConnectors: () => void;
}) {
  const [section, setSection] = useState<'overview' | 'brain' | 'orbital' | 'tickr' | 'gws'>('overview');
  const surface = getThemeCardSurface(theme);

  const sections = [
    { id: 'overview', label: 'Architecture & Potentiel' },
    { id: 'brain', label: "Brain d'Audit" },
    { id: 'orbital', label: 'Chatbot Orbital' },
    { id: 'tickr', label: 'Agent TICKR' },
    { id: 'gws', label: 'Connecteurs GWS & Export' },
  ] as const;

  return (
    <div className="flex flex-col h-full w-full max-w-6xl mx-auto px-6 py-6 overflow-y-auto space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className={`p-2.5 rounded-lg ${accentClasses}`}>
            <BookOpen className="w-5 h-5" />
          </div>
          <div>
            <h1 className={`text-2xl font-bold leading-tight ${headerFont}`}>
              Manuel d&apos;Utilisation des Modules
            </h1>
            <p className="text-xs opacity-70 mt-0.5">
              Guide opérationnel détaillé du potentiel des agents, connecteurs et paramètres UI
            </p>
          </div>
        </div>
      </div>

      {/* Section Switcher */}
      <div className="flex flex-wrap gap-1.5 p-1.5 rounded-xl bg-black/30 border border-white/10 w-fit">
        {sections.map((s) => (
          <button
            key={s.id}
            type="button"
            onClick={() => setSection(s.id)}
            className={`px-3.5 py-2 text-xs font-medium rounded-lg transition-colors whitespace-nowrap ${
              section === s.id ? accentClasses : 'opacity-70 hover:opacity-100'
            }`}
          >
            {s.label}
          </button>
        ))}
      </div>

      {section === 'overview' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          <div className={`p-6 rounded-xl border space-y-3 ${surface}`}>
            <h2 className="text-base font-semibold">01. Interconnexion Backend ↔ Agents ↔ Utilisateur</h2>
            <p className="text-sm opacity-80 leading-relaxed">
              La plateforme réunit quatre modules spécialisés autour du moteur Gemini côté serveur.
              Chaque module partage le réglage de température LLM et accède aux contextes injectés
              depuis Google Workspace ou les passerelles MCP.
            </p>
            <ul className="text-xs space-y-2 opacity-80 list-disc pl-4">
              <li>
                <strong>Brain d&apos;Audit :</strong> supervise l&apos;état système, audite les rapports TICKR et analyse vos documents Google Docs/Sheets.
              </li>
              <li>
                <strong>Chatbot Orbital :</strong> assiste la configuration des connecteurs API/MCP et l&apos;optimisation des paramètres.
              </li>
              <li>
                <strong>Agent TICKR :</strong> explore en direct les dépôts SEC (10-K, 10-Q, 8-K, 13F) et génère des rapports chiffrés avec graphiques.
              </li>
              <li>
                <strong>Benchmarks :</strong> mesure la latence réelle, les tokens consommés et donne accès aux journaux bruts <code>.jsonl</code>.
              </li>
            </ul>
          </div>

          <div className={`p-6 rounded-xl border space-y-3 ${surface}`}>
            <h2 className="text-base font-semibold">02. Paramètres UI, Thèmes &amp; Température</h2>
            <p className="text-sm opacity-80 leading-relaxed">
              Le panneau Paramètres situé en bas à gauche contrôle en temps réel l&apos;apparence et
              le comportement analytique de tous les agents :
            </p>
            <ul className="text-xs space-y-2 opacity-80 list-disc pl-4">
              <li>
                <strong>Thème Modern :</strong> interface épurée bleu cobalt sur ardoise sombre pour le travail quotidien.
              </li>
              <li>
                <strong>Thème Futuriste :</strong> contraste élevé cyan, typographie monospace sur les titres et précision console.
              </li>
              <li>
                <strong>Thème Classic :</strong> typographie éditoriale Serif et tons pierre chauds inspirés de la presse financière.
              </li>
              <li>
                <strong>Température (0.0 à 2.0) :</strong> entre 0.0 et 0.5 pour des audits factuels stricts ; 1.0 par défaut pour l&apos;équilibre ; au-delà de 1.3 pour des scénarios exploratoires.
              </li>
            </ul>
          </div>
        </div>
      )}

      {section === 'brain' && (
        <div className={`p-6 rounded-xl border space-y-4 ${surface}`}>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-lg font-semibold">Potentiel complet du Brain d&apos;Audit</h2>
            <button
              type="button"
              onClick={() => onNavigate('brain')}
              className={`px-4 py-2 text-xs font-medium rounded-lg flex items-center gap-1.5 ${accentClasses}`}
            >
              Ouvrir Brain d&apos;Audit <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
          <p className="text-sm opacity-80 leading-relaxed">
            Brain d&apos;Audit agit comme un superviseur transverse connecté au backend Express, aux
            journaux d&apos;exécution et au contenu de vos documents Google Workspace.
          </p>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs leading-relaxed">
            <div className="p-4 rounded-lg bg-black/25 border border-white/10 space-y-2">
              <div className="font-semibold text-sm">Commandes de Démonstration intégrées</div>
              <p className="opacity-75">
                Utilisez les 5 boutons de démonstration en haut du module pour déclencher en un clic :
                un audit backend, un contrôle de cohérence SEC, un diagnostic Google Workspace, une
                calibration de température ou un stress-test de sécurité.
              </p>
            </div>
            <div className="p-4 rounded-lg bg-black/25 border border-white/10 space-y-2">
              <div className="font-semibold text-sm">Audit sur documents Google Docs &amp; Sheets</div>
              <p className="opacity-75">
                Depuis <strong>Paramètres → Connecteurs GWS</strong>, cliquez sur{' '}
                <em>« Injecter dans Brain »</em> sur n&apos;importe quel document Docs ou tableur Sheets.
                Brain d&apos;Audit reçoit immédiatement son contenu pour le croiser avec vos directives.
              </p>
            </div>
          </div>
        </div>
      )}

      {section === 'orbital' && (
        <div className={`p-6 rounded-xl border space-y-4 ${surface}`}>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-lg font-semibold">Chatbot Orbital — Configuration &amp; Orchestration</h2>
            <button
              type="button"
              onClick={() => onNavigate('orbital')}
              className={`px-4 py-2 text-xs font-medium rounded-lg flex items-center gap-1.5 ${accentClasses}`}
            >
              Ouvrir Orbital <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
          <p className="text-sm opacity-80 leading-relaxed">
            Orbital connaît en temps réel l&apos;état de votre configuration (thème, température,
            statut Google Workspace et passerelles MCP testées). Utilisez-le pour diagnostiquer vos
            connecteurs HTTP/MCP, préparer des prompts d&apos;analyse SEC ciblés ou ajuster vos
            réglages multi-agents.
          </p>
        </div>
      )}

      {section === 'tickr' && (
        <div className={`p-6 rounded-xl border space-y-4 ${surface}`}>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-lg font-semibold">Agent TICKR — Analyse Financière &amp; SEC</h2>
            <button
              type="button"
              onClick={() => onNavigate('tickr')}
              className={`px-4 py-2 text-xs font-medium rounded-lg flex items-center gap-1.5 ${accentClasses}`}
            >
              Ouvrir Agent TICKR <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
          <ol className="text-sm opacity-80 space-y-2 list-decimal pl-5 leading-relaxed">
            <li>Saisissez un symbole boursier (ex. <code>NVDA</code>, <code>AAPL</code>, <code>MSFT</code>, <code>SPY</code>) et validez.</li>
            <li>Suivez la timeline de raisonnement en direct (recherche Google Search Grounding et extraction structurée).</li>
            <li>Ouvrez le rapport interactif complet (Score de conviction sur 100, points clés, risques et graphiques 4 mois / 4 trimestres).</li>
            <li>Cliquez sur <strong>« Télécharger l&apos;Analyse des Agents »</strong> dans le menu Paramètres pour sauvegarder le rapport complet au format Markdown ou JSON.</li>
          </ol>
        </div>
      )}

      {section === 'gws' && (
        <div className={`p-6 rounded-xl border space-y-4 ${surface}`}>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-lg font-semibold">Connecteurs API / MCP &amp; Google Workspace</h2>
            <button
              type="button"
              onClick={onOpenConnectors}
              className={`px-4 py-2 text-xs font-medium rounded-lg flex items-center gap-1.5 ${accentClasses}`}
            >
              Ouvrir les Connecteurs <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs leading-relaxed">
            <div className="p-4 rounded-lg bg-black/25 border border-white/10 space-y-2">
              <div className="font-semibold text-sm">Google Drive, Docs &amp; Sheets</div>
              <p className="opacity-75">
                Connectez votre compte Google via le bouton officiel <em>Sign in with Google</em>.
                Vos jetons restent exclusivement en mémoire vive (jamais dans le stockage local du navigateur).
                Vous pouvez lister vos fichiers Drive, lire vos Docs/Sheets dans Brain d&apos;Audit et
                exporter une analyse vers un nouveau Google Doc ou Google Sheet après confirmation explicite.
              </p>
            </div>
            <div className="p-4 rounded-lg bg-black/25 border border-white/10 space-y-2">
              <div className="font-semibold text-sm">Téléchargement local de l&apos;Analyse</div>
              <p className="opacity-75">
                Le bouton <strong>Télécharger l&apos;Analyse des Agents</strong> situé dans la barre
                Paramètres génère instantanément un dossier synthétique (Markdown lisible + données JSON)
                regroupant l&apos;analyse TICKR, la timeline, les échanges Brain d&apos;Audit et Orbital.
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
