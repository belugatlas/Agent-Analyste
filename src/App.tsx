import React, { useState, useRef, useEffect } from 'react';
import { User } from 'firebase/auth';
import {
  Search,
  Loader2,
  Bot,
  Brain,
  Activity,
  Settings as SettingsIcon,
  BookOpen,
  Download,
  PlugZap,
  Menu,
  X,
  Check,
} from 'lucide-react';
import { LandingView } from './LandingView';
import { PulsatingDotsBackground } from './components/PulsatingDots';
import ReportTemplate from './ReportTemplate';
import { AgentTimeline, TimelineEvent } from './components/AgentTimeline';
import {
  BrainModule,
  OrbitalModule,
  BenchmarksModule,
  ManualModule,
  ChatMessage,
} from './components/Modules';
import {
  ConnectorsModal,
  CustomMcpEndpoint,
  InjectedGwsContext,
} from './components/ConnectorsModal';
import {
  initWorkspaceAuth,
  googleWorkspaceSignIn,
  workspaceLogout,
  clearWorkspaceToken,
} from './lib/workspaceAuth';

export interface DocumentFinding {
  documentType?: string;
  document_type?: string;
  keyInsights?: string[];
  key_insights?: string[];
  date?: string;
  sourceUrl?: string;
  source_url?: string;
}

export interface DeepInsight {
  category: string;
  title: string;
  description: string;
  impact_score: number;
}

export interface ReportData {
  verdict?: {
    summary: string;
    conviction_score: number;
    key_takeaways: string[];
  };
  deep_insights?: DeepInsight[];
  findings?: DocumentFinding[];
  financial_charts?: {
    stock_price_4m: { date: string; price: number }[];
    financial_performance_4q: {
      quarter: string;
      revenue?: number;
      net_income?: number;
      distributions?: number;
    }[];
  };
}

export default function App() {
  const [ticker, setTicker] = useState('');
  const [instruction] = useState('');

  const [activeModule, setActiveModule] = useState<
    'brain' | 'orbital' | 'benchmarks' | 'tickr' | 'manual'
  >('brain');
  const [theme, setTheme] = useState<'modern' | 'futuristic' | 'classic'>('futuristic');
  const [temperature, setTemperature] = useState<number>(1.0);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Connectors & Google Workspace Auth State
  const [connectorsOpen, setConnectorsOpen] = useState(false);
  const [isCheckingAuth, setIsCheckingAuth] = useState(true);
  const [needsAuth, setNeedsAuth] = useState(true);
  const [gwsUser, setGwsUser] = useState<User | null>(null);
  const [gwsToken, setGwsToken] = useState<string | null>(null);
  const [isSigningIn, setIsSigningIn] = useState(false);
  const [authNotice, setAuthNotice] = useState<string | null>(null);
  const [injectedContext, setInjectedContext] = useState<InjectedGwsContext | null>(null);
  const [customEndpoints, setCustomEndpoints] = useState<CustomMcpEndpoint[]>([]);
  const [downloadFeedback, setDownloadFeedback] = useState<string | null>(null);

  // Lifted Brain & Orbital Chat State
  const [brainMessages, setBrainMessages] = useState<ChatMessage[]>([
    {
      role: 'assistant',
      text: "Système d'audit initialisé. Connexion aux agents backend active. Cliquez sur une commande de démonstration ci-dessus ou saisissez votre directive d'audit.",
      meta: { timestamp: new Date().toLocaleTimeString('fr-FR') },
    },
  ]);
  const [orbitalMessages, setOrbitalMessages] = useState<ChatMessage[]>([
    {
      role: 'assistant',
      text: "Chatbot Orbital prêt. Je peux vous guider pour configurer les connecteurs Google Workspace (Drive, Docs, Sheets), les passerelles MCP et la calibration de température.",
      meta: { timestamp: new Date().toLocaleTimeString('fr-FR') },
    },
  ]);

  // TICKR Analysis State
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [reportData, setReportData] = useState<ReportData | null>(null);
  const [events, setEvents] = useState<TimelineEvent[]>([]);
  const abortRef = useRef<AbortController | null>(null);
  const eventIdRef = useRef(0);
  const [tokenCount, setTokenCount] = useState<number>(0);
  const [toolRuns, setToolRuns] = useState<number>(0);
  const [durationSecs, setDurationSecs] = useState<number>(0);
  const [startTime, setStartTime] = useState<number | null>(null);
  const [isReportOpen, setIsReportOpen] = useState<boolean>(false);

  // Firebase Auth listener for Google Workspace
  useEffect(() => {
    const unsubscribe = initWorkspaceAuth(
      (signedInUser, accessToken) => {
        setGwsUser(signedInUser);
        setGwsToken(accessToken);
        setNeedsAuth(false);
        setIsCheckingAuth(false);
      },
      () => {
        setGwsUser(null);
        setGwsToken(null);
        setNeedsAuth(true);
        setIsCheckingAuth(false);
      }
    );
    return unsubscribe;
  }, []);

  const handleGwsSignIn = async () => {
    setIsSigningIn(true);
    setAuthNotice(null);
    try {
      const result = await googleWorkspaceSignIn();
      if (result) {
        setGwsUser(result.user);
        setGwsToken(result.accessToken);
        setNeedsAuth(false);
      }
    } catch (err: any) {
      setAuthNotice(
        err?.message ||
          "La connexion Google a été annulée ou bloquée. Autorisez les fenêtres contextuelles et réessayez."
      );
    } finally {
      setIsSigningIn(false);
    }
  };

  const handleGwsSignOut = async () => {
    await workspaceLogout();
    setGwsUser(null);
    setGwsToken(null);
    setNeedsAuth(true);
    setInjectedContext(null);
  };

  const handleTokenExpired = () => {
    clearWorkspaceToken();
    setGwsToken(null);
    setNeedsAuth(true);
    setAuthNotice('Votre session Google Workspace a expiré. Veuillez vous reconnecter.');
  };

  useEffect(() => {
    let interval: ReturnType<typeof setInterval>;
    if (running && startTime) {
      interval = setInterval(() => {
        setDurationSecs(Math.round((Date.now() - startTime) / 1000));
      }, 1000);
    }
    return () => {
      if (interval) clearInterval(interval);
    };
  }, [running, startTime]);

  const pushEvent = (
    kind: TimelineEvent['kind'],
    label: string,
    detail?: string,
    toolName?: string,
    callId?: string
  ) => {
    const now = Date.now();
    setEvents((prev) => {
      const newEvents = [...prev];
      if (newEvents.length > 0) {
        const lastIndex = newEvents.length - 1;
        if (!newEvents[lastIndex].endTime) {
          newEvents[lastIndex] = { ...newEvents[lastIndex], endTime: now };
        }
      }
      newEvents.push({
        id: eventIdRef.current++,
        kind,
        label,
        detail,
        toolName,
        startTime: now,
        callId,
      });
      return newEvents;
    });
  };

  const parseFinalText = (text: string): ReportData | null => {
    if (!text) return null;
    try {
      let foundData: ReportData | null = null;
      const matches = [...text.matchAll(/```(?:json)?\s*([\s\S]*?)\s*```/g)];
      for (let i = matches.length - 1; i >= 0; i--) {
        try {
          const parsed = JSON.parse(matches[i][1]);
          if (parsed && (parsed.verdict || parsed.findings || parsed.deep_insights)) {
            foundData = parsed;
            break;
          }
        } catch {
          // continue
        }
      }

      if (!foundData) {
        const firstBrace = text.indexOf('{');
        const lastBrace = text.lastIndexOf('}');
        if (firstBrace !== -1 && lastBrace > firstBrace) {
          try {
            const possibleJson = text.slice(firstBrace, lastBrace + 1);
            const parsed = JSON.parse(possibleJson);
            if (parsed && (parsed.verdict || parsed.findings || parsed.deep_insights)) {
              foundData = parsed;
            }
          } catch {
            // ignore
          }
        }
      }
      return foundData;
    } catch {
      return null;
    }
  };

  const runAnalysis = async () => {
    if (!ticker.trim() || running) return;
    setIsReportOpen(false);
    setRunning(true);
    setError(null);
    setReportData(null);
    setEvents([]);
    setTokenCount(0);
    setToolRuns(0);
    setDurationSecs(0);
    const startTimestamp = Date.now();
    setStartTime(startTimestamp);
    eventIdRef.current = 0;

    const controller = new AbortController();
    abortRef.current = controller;
    let currentToolRuns = 0;

    pushEvent(
      'info',
      `Initialisation de l'analyse pour ${ticker.trim().toUpperCase()}`,
      `Température LLM : ${temperature.toFixed(1)} · Recherche SEC & marchés via Google Search Grounding`
    );

    try {
      const resp = await fetch('/api/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ticker: ticker.trim(),
          instruction: instruction.trim() || undefined,
          origin: window.location.origin,
          model: 'perseus',
          temperature,
        }),
        signal: controller.signal,
      });

      if (!resp.ok || !resp.body) {
        const errPayload = await resp.json().catch(() => null);
        throw new Error(errPayload?.error || `Le serveur a répondu avec le statut ${resp.status}`);
      }

      const reader = resp.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      let accumulatedText = '';

      while (true) {
        if (controller.signal.aborted) break;
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n\n');
        buffer = lines.pop() || '';

        for (const line of lines) {
          if (line.startsWith('data: ')) {
            const dataStr = line.slice(6);
            if (dataStr === '[DONE]') continue;
            try {
              const evt = JSON.parse(dataStr);
              if (evt.type === 'text' && evt.text) {
                accumulatedText += evt.text;
              } else if (evt.type === 'tool_call') {
                currentToolRuns += 1;
                setToolRuns(currentToolRuns);
                const label =
                  evt.name === 'google_search'
                    ? `Recherche Web : ${evt.arguments?.query || ''}`
                    : `Exécution outil : ${evt.name || 'outil'}`;
                pushEvent(
                  'tool_call',
                  label,
                  JSON.stringify(evt.arguments, null, 2),
                  evt.name,
                  evt.callId
                );
              } else if (evt.type === 'tool_result') {
                pushEvent('tool_result', 'Données récupérées', evt.result, undefined, evt.callId);
              } else if (evt.type === 'thinking') {
                pushEvent('thinking', 'Raisonnement en cours...', evt.text);
              } else if (evt.type === 'final_stats') {
                if (evt.tokens > 0) setTokenCount(evt.tokens);
                if (evt.duration > 0) setDurationSecs(Math.round(evt.duration));
              }
            } catch {
              // ignore malformed SSE line
            }
          }
        }

        if (accumulatedText) {
          const foundData = parseFinalText(accumulatedText);
          if (foundData) setReportData(foundData);
        }
      }

      if (accumulatedText) {
        const finalData = parseFinalText(accumulatedText);
        if (finalData) {
          setReportData(finalData);
          pushEvent(
            'tool_result',
            'Synthèse financière générée',
            finalData.verdict?.summary || 'Rapport structuré prêt à la consultation.'
          );
        }
      }

      setDurationSecs(Math.round((Date.now() - startTimestamp) / 1000));
      setRunning(false);
    } catch (e: any) {
      if (e.name !== 'AbortError') {
        setError(e.message || "Erreur inconnue lors de l'analyse.");
        pushEvent('error', "Échec de l'analyse", e.message);
      }
      setDurationSecs(Math.round((Date.now() - startTimestamp) / 1000));
      setRunning(false);
    }
  };

  const connectorsSummary = [
    gwsToken ? `Google Workspace connecté (${gwsUser?.email || 'utilisateur'})` : 'Google Workspace non connecté',
    injectedContext ? `Document actif : ${injectedContext.title}` : 'Aucun document Drive injecté',
    customEndpoints.length > 0
      ? `${customEndpoints.length} connecteur(s) MCP personnalisé(s)`
      : 'Passerelles MCP par défaut',
  ].join(' · ');

  const buildAnalysisMarkdown = () => {
    const lines: string[] = [
      `# Rapport Complet d'Analyse des Agents`,
      `Date : ${new Date().toLocaleString('fr-FR')}`,
      `Thème UI : ${theme} · Température LLM : ${temperature.toFixed(1)}`,
      `Connecteurs : ${connectorsSummary}`,
      '',
    ];

    if (reportData) {
      lines.push(`## 1. Analyse Financière TICKR (${ticker.toUpperCase() || 'N/A'})`);
      if (reportData.verdict) {
        lines.push(`**Score de conviction :** ${reportData.verdict.conviction_score}/100`);
        lines.push(`**Synthèse :** ${reportData.verdict.summary}`);
        if (reportData.verdict.key_takeaways?.length) {
          lines.push('', '### Points clés');
          for (const tk of reportData.verdict.key_takeaways) {
            lines.push(`- ${tk}`);
          }
        }
      }
      if (reportData.deep_insights?.length) {
        lines.push('', '### Analyses approfondies');
        for (const ins of reportData.deep_insights) {
          lines.push(`- **${ins.title}** (${ins.category}, Impact ${ins.impact_score}/10) : ${ins.description}`);
        }
      }
      lines.push('');
    }

    lines.push(`## 2. Journal Brain d'Audit (${brainMessages.length} messages)`);
    for (const m of brainMessages) {
      lines.push(`### ${m.role === 'user' ? 'Commande utilisateur' : "Brain d'Audit"} (${m.meta?.timestamp || ''})`);
      lines.push(m.text, '');
    }

    lines.push(`## 3. Journal Chatbot Orbital (${orbitalMessages.length} messages)`);
    for (const m of orbitalMessages) {
      lines.push(`### ${m.role === 'user' ? 'Utilisateur' : 'Orbital'} (${m.meta?.timestamp || ''})`);
      lines.push(m.text, '');
    }

    return lines.join('\n');
  };

  const buildAnalysisSheetRows = (): (string | number)[][] => {
    const rows: (string | number)[][] = [
      ['Horodatage', 'Module', 'Rôle / Type', 'Contenu / Résumé', 'Métriques'],
    ];

    if (reportData?.verdict) {
      rows.push([
        new Date().toISOString(),
        'TICKR',
        `Verdict ${ticker.toUpperCase()}`,
        reportData.verdict.summary,
        `Conviction ${reportData.verdict.conviction_score}/100`,
      ]);
      for (const ins of reportData.deep_insights || []) {
        rows.push([
          new Date().toISOString(),
          'TICKR Insight',
          ins.category,
          `${ins.title} : ${ins.description}`,
          `Impact ${ins.impact_score}/10`,
        ]);
      }
    }

    for (const m of brainMessages) {
      rows.push([
        m.meta?.timestamp || '',
        "Brain d'Audit",
        m.role,
        m.text.slice(0, 1000),
        m.meta?.durationMs ? `${m.meta.durationMs} ms / ${m.meta.tokens || 0} tok` : '',
      ]);
    }

    for (const m of orbitalMessages) {
      rows.push([
        m.meta?.timestamp || '',
        'Orbital',
        m.role,
        m.text.slice(0, 1000),
        m.meta?.durationMs ? `${m.meta.durationMs} ms / ${m.meta.tokens || 0} tok` : '',
      ]);
    }

    return rows;
  };

  const handleDownloadAgentsAnalysis = () => {
    const markdown = buildAnalysisMarkdown();
    const blob = new Blob([markdown], { type: 'text/markdown;charset=utf-8' });
    const url = window.URL.createObjectURL(blob);
    const link = document.createElement('a');
    const slug = ticker.trim() ? ticker.trim().toUpperCase() : 'SESSION';
    link.href = url;
    link.download = `analyse_agents_${slug}_${new Date().toISOString().slice(0, 10)}.md`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    window.URL.revokeObjectURL(url);

    setDownloadFeedback('Analyse téléchargée (.md)');
    setTimeout(() => setDownloadFeedback(null), 3000);
  };

  // Theme Definitions (High-contrast, 60-30-10 discipline)
  let themeClasses = '';
  let sidebarClasses = '';
  let accentClasses = '';
  let headerFont = '';

  if (theme === 'modern') {
    themeClasses = 'bg-slate-950 text-slate-100 font-sans';
    sidebarClasses = 'bg-slate-900/90 border-slate-800';
    accentClasses = 'bg-blue-600 hover:bg-blue-500 text-white';
    headerFont = 'font-sans tracking-tight';
  } else if (theme === 'futuristic') {
    themeClasses = 'bg-zinc-950 text-cyan-50 font-sans';
    sidebarClasses = 'bg-zinc-950/90 border-cyan-900/50';
    accentClasses = 'bg-cyan-600 hover:bg-cyan-500 text-white';
    headerFont = 'font-mono tracking-wide';
  } else {
    themeClasses = 'bg-[#11100e] text-[#f4f1ea]';
    sidebarClasses = 'bg-[#171613]/95 border-[#2e2c26]';
    accentClasses = 'bg-[#e8e3d8] hover:bg-white text-[#11100e] font-semibold';
    headerFont = 'font-serif tracking-normal';
  }

  if (activeModule === 'tickr' && isReportOpen && reportData) {
    return (
      <div className={`w-full h-screen ${themeClasses}`}>
        <ReportTemplate
          data={reportData}
          ticker={ticker}
          onClose={() => setIsReportOpen(false)}
          onDownload={handleDownloadAgentsAnalysis}
          durationSecs={durationSecs}
          toolRuns={toolRuns}
          tokenCount={tokenCount}
          documentCount={reportData.findings?.length || 0}
        />
      </div>
    );
  }

  const navItems: Array<{
    id: 'brain' | 'orbital' | 'tickr' | 'benchmarks' | 'manual';
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    { id: 'brain', label: "Brain d'Audit", icon: Brain },
    { id: 'orbital', label: 'Chatbot Orbital', icon: Bot },
    { id: 'tickr', label: 'Agent TICKR', icon: Search },
    { id: 'benchmarks', label: 'Benchmarks', icon: Activity },
    { id: 'manual', label: "Manuel d'utilisation", icon: BookOpen },
  ];

  const tempPostureLabel =
    temperature <= 0.5 ? 'Strict' : temperature <= 1.2 ? 'Équilibré' : 'Exploratoire';

  const sidebarContent = (
    <div className="flex flex-col h-full">
      {/* Brand */}
      <div className="px-5 py-4 border-b border-white/10 flex items-center justify-between">
        <span className={`${headerFont} font-bold text-lg whitespace-nowrap`}>ADK Offshore</span>
        <button
          type="button"
          onClick={() => setMobileMenuOpen(false)}
          className="md:hidden p-1.5 rounded-lg hover:bg-white/10"
          aria-label="Fermer le menu"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Navigation */}
      <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = activeModule === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setActiveModule(item.id);
                setMobileMenuOpen(false);
              }}
              className={`w-full text-left px-3.5 py-2.5 rounded-lg flex items-center gap-3 text-sm font-medium transition-colors whitespace-nowrap ${
                active ? accentClasses : 'hover:bg-white/10 opacity-80 hover:opacity-100'
              }`}
            >
              <Icon className="w-4 h-4 shrink-0" />
              <span className="truncate">{item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* GESTIONNAIRE DES PARAMÈTRES (AJUSTÉ) */}
      <div className="p-4 border-t border-white/10 bg-black/25 space-y-4">
        <div className="flex items-center justify-between text-xs font-semibold opacity-75">
          <span className="flex items-center gap-1.5">
            <SettingsIcon className="w-3.5 h-3.5" />
            Paramètres
          </span>
          <span className="tabular-nums opacity-70">
            {gwsToken ? 'GWS actif' : 'GWS hors ligne'}
          </span>
        </div>

        {/* Theme Segmented Control */}
        <div>
          <label className="text-[11px] opacity-65 mb-1.5 block font-medium">Thème UI</label>
          <div className="grid grid-cols-3 gap-1 p-1 rounded-lg bg-black/40 border border-white/10">
            {(
              [
                { id: 'modern', label: 'Modern' },
                { id: 'futuristic', label: 'Futuriste' },
                { id: 'classic', label: 'Classic' },
              ] as const
            ).map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setTheme(t.id)}
                className={`py-1.5 px-1 text-[11px] font-medium rounded-md transition-colors whitespace-nowrap truncate ${
                  theme === t.id ? accentClasses : 'opacity-65 hover:opacity-100'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>

        {/* Temperature Control */}
        <div>
          <label className="text-[11px] opacity-65 mb-1.5 flex items-center justify-between font-medium">
            <span>Température LLM</span>
            <span className="tabular-nums font-mono text-[11px] opacity-90">
              {temperature.toFixed(1)} · {tempPostureLabel}
            </span>
          </label>
          <input
            type="range"
            min="0"
            max="2"
            step="0.1"
            value={temperature}
            onChange={(e) => setTemperature(parseFloat(e.target.value))}
            className={`w-full h-1.5 rounded-lg appearance-none cursor-pointer bg-white/15 ${
              theme === 'modern'
                ? 'accent-blue-500'
                : theme === 'futuristic'
                  ? 'accent-cyan-400'
                  : 'accent-stone-300'
            }`}
          />
        </div>

        {/* Connectors & Download Actions */}
        <div className="space-y-2 pt-1">
          <button
            type="button"
            onClick={() => setConnectorsOpen(true)}
            className="w-full px-3 py-2 rounded-lg border border-white/15 bg-white/5 hover:bg-white/10 text-xs font-medium flex items-center justify-between gap-2 transition-colors whitespace-nowrap"
          >
            <span className="flex items-center gap-2 truncate">
              <PlugZap className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">Connecteurs API / MCP &amp; GWS</span>
            </span>
          </button>

          <button
            type="button"
            onClick={handleDownloadAgentsAnalysis}
            className={`w-full px-3 py-2.5 rounded-lg text-xs font-medium flex items-center justify-center gap-2 transition-colors whitespace-nowrap ${accentClasses}`}
          >
            {downloadFeedback ? (
              <>
                <Check className="w-3.5 h-3.5 shrink-0" />
                <span>{downloadFeedback}</span>
              </>
            ) : (
              <>
                <Download className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">Télécharger l&apos;Analyse des Agents</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className={`flex h-screen w-full overflow-hidden ${themeClasses}`}>
      <PulsatingDotsBackground />

      {/* Desktop Sidebar */}
      <aside
        className={`hidden md:flex relative z-20 w-72 shrink-0 border-r flex-col backdrop-blur-md transition-colors duration-200 ${sidebarClasses}`}
      >
        {sidebarContent}
      </aside>

      {/* Mobile Drawer Sidebar */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-40 md:hidden flex">
          <div
            className="fixed inset-0 bg-black/60"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className={`relative z-50 w-72 max-w-[85vw] border-r flex flex-col ${sidebarClasses}`}>
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <main className="relative z-10 flex-1 flex flex-col min-w-0 min-h-0">
        {/* Mobile Top Header Bar */}
        <div className="md:hidden px-4 py-3 border-b border-white/10 flex items-center justify-between bg-black/25">
          <button
            type="button"
            onClick={() => setMobileMenuOpen(true)}
            className="p-2 rounded-lg hover:bg-white/10"
            aria-label="Ouvrir le menu"
          >
            <Menu className="w-5 h-5" />
          </button>
          <span className={`font-semibold text-sm ${headerFont}`}>ADK Offshore</span>
          <button
            type="button"
            onClick={handleDownloadAgentsAnalysis}
            className="p-2 rounded-lg hover:bg-white/10"
            aria-label="Télécharger l'analyse des agents"
          >
            <Download className="w-4 h-4" />
          </button>
        </div>

        {activeModule === 'brain' && (
          <BrainModule
            theme={theme}
            accentClasses={accentClasses}
            temperature={temperature}
            headerFont={headerFont}
            messages={brainMessages}
            setMessages={setBrainMessages}
            injectedContext={injectedContext}
            connectorsSummary={connectorsSummary}
            activeTickerReport={reportData ? { ticker, verdict: reportData.verdict } : null}
            onOpenConnectors={() => setConnectorsOpen(true)}
          />
        )}

        {activeModule === 'orbital' && (
          <OrbitalModule
            theme={theme}
            accentClasses={accentClasses}
            temperature={temperature}
            headerFont={headerFont}
            messages={orbitalMessages}
            setMessages={setOrbitalMessages}
            connectorsSummary={connectorsSummary}
          />
        )}

        {activeModule === 'benchmarks' && (
          <BenchmarksModule
            theme={theme}
            accentClasses={accentClasses}
            headerFont={headerFont}
            onNavigate={(mod) => setActiveModule(mod)}
          />
        )}

        {activeModule === 'manual' && (
          <ManualModule
            theme={theme}
            accentClasses={accentClasses}
            headerFont={headerFont}
            onNavigate={(mod) => setActiveModule(mod)}
            onOpenConnectors={() => setConnectorsOpen(true)}
          />
        )}

        {activeModule === 'tickr' && (
          <div className="flex-1 flex flex-col min-h-0">
            {!running && !reportData && events.length === 0 ? (
              <LandingView theme={theme} headerFont={headerFont} />
            ) : (
              <div className="flex-1 flex flex-col overflow-hidden px-4 pt-6 min-h-0 w-full max-w-4xl mx-auto">
                <div className="flex-1 flex flex-col bg-black/30 rounded-xl border border-white/10 overflow-hidden min-h-0">
                  <div className="px-4 py-3 bg-black/40 border-b border-white/10 text-sm font-semibold flex justify-between items-center">
                    <div className="flex items-center gap-2">
                      <span>Agent TICKR · Analyse SEC</span>
                      <span className="text-xs opacity-60 tabular-nums">
                        Température {temperature.toFixed(1)}
                      </span>
                    </div>
                    {running && <Loader2 className="w-4 h-4 animate-spin opacity-75" />}
                  </div>
                  <div className="flex-1 overflow-y-auto no-scrollbar">
                    <AgentTimeline
                      events={events}
                      running={running}
                      hasReport={!!reportData && !isReportOpen}
                      onViewReport={() => setIsReportOpen(true)}
                      metrics={
                        reportData
                          ? {
                              durationSecs,
                              tokenCount,
                              documentCount: reportData.findings?.length || 0,
                            }
                          : undefined
                      }
                    />
                  </div>
                </div>
              </div>
            )}

            <div className="mt-auto px-6 pb-6 pt-4 w-full relative z-20">
              <div className="max-w-4xl mx-auto w-full">
                {error && (
                  <div className="mb-3 bg-red-500/10 border border-red-500/40 text-red-200 px-4 py-2.5 rounded-lg text-xs">
                    {error}
                  </div>
                )}
                <div className="bg-black/45 border border-white/15 rounded-xl p-2 w-full flex items-center gap-2 focus-within:border-white/35 transition-colors">
                  <div className="pl-3 py-1.5 flex items-center gap-2.5 opacity-75 w-full flex-1">
                    <Search className="w-4 h-4 shrink-0" />
                    <input
                      type="text"
                      value={ticker}
                      onChange={(e) => setTicker(e.target.value)}
                      placeholder="Entrez un symbole boursier ou ETF (ex: NVDA, AAPL, MSFT)"
                      disabled={running}
                      className="bg-transparent border-none outline-none w-full font-mono text-sm uppercase placeholder-white/35"
                      onKeyDown={(e) => e.key === 'Enter' && runAnalysis()}
                    />
                  </div>
                  <button
                    type="button"
                    onClick={runAnalysis}
                    disabled={!ticker.trim() || running}
                    className={`disabled:opacity-50 disabled:cursor-not-allowed px-5 py-2 rounded-lg font-medium transition-colors text-sm whitespace-nowrap ${accentClasses}`}
                  >
                    {running ? 'Analyse...' : 'Analyser'}
                  </button>
                </div>
                <div className="text-center mt-2.5">
                  <span className="text-[11px] opacity-45">
                    Les analyses générées sont informatives et ne constituent pas un conseil financier.
                  </span>
                </div>
              </div>
            </div>
          </div>
        )}
      </main>

      {/* Connectors Modal (Google Drive / Docs / Sheets + API / MCP) */}
      <ConnectorsModal
        isOpen={connectorsOpen}
        onClose={() => setConnectorsOpen(false)}
        theme={theme}
        accentClasses={accentClasses}
        user={gwsUser}
        accessToken={gwsToken}
        isCheckingAuth={isCheckingAuth}
        needsAuth={needsAuth}
        isSigningIn={isSigningIn}
        authNotice={authNotice}
        onSignIn={handleGwsSignIn}
        onSignOut={handleGwsSignOut}
        onTokenExpired={handleTokenExpired}
        injectedContext={injectedContext}
        onInjectContext={setInjectedContext}
        buildAnalysisMarkdown={buildAnalysisMarkdown}
        buildAnalysisSheetRows={buildAnalysisSheetRows}
        customEndpoints={customEndpoints}
        setCustomEndpoints={setCustomEndpoints}
      />
    </div>
  );
}
