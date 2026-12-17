import React, { useEffect, useState } from 'react';
import { User } from 'firebase/auth';
import {
  X,
  FolderOpen,
  FileText,
  Table2,
  RefreshCw,
  LogOut,
  CheckCircle2,
  AlertCircle,
  ExternalLink,
  Plus,
  PlugZap,
  Search,
  UploadCloud,
} from 'lucide-react';
import {
  DriveFileItem,
  WorkspaceAuthError,
  listDriveFiles,
  readGoogleDocText,
  readGoogleSheetValues,
  exportAnalysisToGoogleDoc,
  exportAnalysisToGoogleSheet,
} from '../lib/workspaceAuth';

export interface BackendConnector {
  id: string;
  name: string;
  category: string;
  endpoint: string;
  configured: boolean;
  details: string;
}

export interface CustomMcpEndpoint {
  id: string;
  name: string;
  url: string;
  lastStatus?: string;
  ok?: boolean;
  latencyMs?: number;
}

export interface InjectedGwsContext {
  id: string;
  title: string;
  type: 'doc' | 'sheet';
  content: string;
}

interface ConnectorsModalProps {
  isOpen: boolean;
  onClose: () => void;
  theme: 'modern' | 'futuristic' | 'classic';
  accentClasses: string;
  user: User | null;
  accessToken: string | null;
  isCheckingAuth: boolean;
  needsAuth: boolean;
  isSigningIn: boolean;
  authNotice: string | null;
  onSignIn: () => void;
  onSignOut: () => void;
  onTokenExpired: () => void;
  injectedContext: InjectedGwsContext | null;
  onInjectContext: (ctx: InjectedGwsContext | null) => void;
  buildAnalysisMarkdown: () => string;
  buildAnalysisSheetRows: () => (string | number)[][];
  customEndpoints: CustomMcpEndpoint[];
  setCustomEndpoints: React.Dispatch<React.SetStateAction<CustomMcpEndpoint[]>>;
}

export function ConnectorsModal({
  isOpen,
  onClose,
  theme,
  accentClasses,
  user,
  accessToken,
  isCheckingAuth,
  needsAuth,
  isSigningIn,
  authNotice,
  onSignIn,
  onSignOut,
  onTokenExpired,
  injectedContext,
  onInjectContext,
  buildAnalysisMarkdown,
  buildAnalysisSheetRows,
  customEndpoints,
  setCustomEndpoints,
}: ConnectorsModalProps) {
  const [activeTab, setActiveTab] = useState<'gws' | 'mcp'>('gws');
  const [driveFilter, setDriveFilter] = useState<'all' | 'docs' | 'sheets' | 'folders'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [files, setFiles] = useState<DriveFileItem[]>([]);
  const [loadingFiles, setLoadingFiles] = useState(false);
  const [gwsError, setGwsError] = useState<string | null>(null);
  const [loadingFileId, setLoadingFileId] = useState<string | null>(null);

  // Export confirmation modal state (mandatory explicit user confirmation)
  const [pendingExport, setPendingExport] = useState<null | {
    kind: 'doc' | 'sheet';
    title: string;
  }>(null);
  const [isExporting, setIsExporting] = useState(false);
  const [exportSuccess, setExportSuccess] = useState<{ title: string; url: string } | null>(null);

  // Backend & custom MCP state
  const [backendConnectors, setBackendConnectors] = useState<BackendConnector[]>([]);
  const [loadingConnectors, setLoadingConnectors] = useState(false);
  const [newMcpName, setNewMcpName] = useState('');
  const [newMcpUrl, setNewMcpUrl] = useState('');
  const [testingEndpoint, setTestingEndpoint] = useState(false);
  const [mcpNotice, setMcpNotice] = useState<string | null>(null);

  const loadFiles = async () => {
    if (!accessToken) return;
    setLoadingFiles(true);
    setGwsError(null);
    try {
      const items = await listDriveFiles(accessToken, driveFilter, searchQuery);
      setFiles(items);
    } catch (err: any) {
      if (err instanceof WorkspaceAuthError && err.status === 401) {
        onTokenExpired();
      }
      setGwsError(err?.message || 'Impossible de charger les fichiers Google Drive.');
    } finally {
      setLoadingFiles(false);
    }
  };

  const loadBackendConnectors = async () => {
    setLoadingConnectors(true);
    try {
      const res = await fetch('/api/connectors');
      if (res.ok) {
        const data = await res.json();
        setBackendConnectors(data.connectors || []);
      }
    } catch {
      // silent
    } finally {
      setLoadingConnectors(false);
    }
  };

  useEffect(() => {
    if (!isOpen) return;
    loadBackendConnectors();
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen || !accessToken || needsAuth) return;
    loadFiles();
  }, [isOpen, accessToken, needsAuth, driveFilter]);

  if (!isOpen) return null;

  const surfacePanel =
    theme === 'futuristic'
      ? 'bg-zinc-950 border-cyan-800/60 text-cyan-50'
      : theme === 'classic'
        ? 'bg-[#121210] border-[#35332d] text-[#f5f2eb]'
        : 'bg-slate-950 border-slate-800 text-slate-100';

  const subSurface =
    theme === 'futuristic'
      ? 'bg-zinc-900/60 border-cyan-900/50'
      : theme === 'classic'
        ? 'bg-[#1b1a17] border-[#302e29]'
        : 'bg-slate-900/70 border-slate-800';

  const handleLoadIntoBrain = async (file: DriveFileItem) => {
    if (!accessToken) return;
    setLoadingFileId(file.id);
    setGwsError(null);
    try {
      if (file.mimeType === 'application/vnd.google-apps.document') {
        const doc = await readGoogleDocText(accessToken, file.id);
        onInjectContext({
          id: file.id,
          title: doc.title,
          type: 'doc',
          content: doc.content,
        });
      } else if (file.mimeType === 'application/vnd.google-apps.spreadsheet') {
        const sheet = await readGoogleSheetValues(accessToken, file.id);
        const formatted = sheet.rows.map((r) => r.join(' | ')).join('\n');
        onInjectContext({
          id: file.id,
          title: `${sheet.title} (${sheet.sheetName})`,
          type: 'sheet',
          content: formatted || '(Feuille vide)',
        });
      }
    } catch (err: any) {
      if (err instanceof WorkspaceAuthError && err.status === 401) {
        onTokenExpired();
      }
      setGwsError(err?.message || 'Erreur lors de la lecture du document.');
    } finally {
      setLoadingFileId(null);
    }
  };

  const handleConfirmExport = async () => {
    if (!pendingExport || !accessToken) return;
    setIsExporting(true);
    setGwsError(null);
    setExportSuccess(null);
    try {
      if (pendingExport.kind === 'doc') {
        const content = buildAnalysisMarkdown();
        const res = await exportAnalysisToGoogleDoc(accessToken, pendingExport.title, content);
        setExportSuccess({ title: pendingExport.title, url: res.url });
      } else {
        const rows = buildAnalysisSheetRows();
        const res = await exportAnalysisToGoogleSheet(accessToken, pendingExport.title, rows);
        setExportSuccess({ title: pendingExport.title, url: res.url });
      }
      setPendingExport(null);
      loadFiles();
    } catch (err: any) {
      if (err instanceof WorkspaceAuthError && err.status === 401) {
        onTokenExpired();
      }
      setGwsError(err?.message || "Échec de l'export vers Google Workspace.");
    } finally {
      setIsExporting(false);
    }
  };

  const handleAddAndTestMcp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newMcpUrl.trim()) return;
    setTestingEndpoint(true);
    setMcpNotice(null);
    try {
      const res = await fetch('/api/connectors/test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: newMcpUrl.trim(), name: newMcpName.trim() }),
      });
      const data = await res.json();
      const entry: CustomMcpEndpoint = {
        id: `mcp_${Date.now()}`,
        name: data.name || newMcpName.trim() || 'Connecteur MCP',
        url: newMcpUrl.trim(),
        ok: Boolean(data.ok),
        lastStatus: data.message || data.error || 'Vérifié',
        latencyMs: data.latencyMs,
      };
      setCustomEndpoints((prev) => [entry, ...prev]);
      setNewMcpName('');
      setNewMcpUrl('');
      setMcpNotice(entry.ok ? `Connecteur joignable (${entry.lastStatus})` : `Attention : ${entry.lastStatus}`);
    } catch (err: any) {
      setMcpNotice(err?.message || 'Erreur lors du test du connecteur.');
    } finally {
      setTestingEndpoint(false);
    }
  };

  const formatMimeLabel = (mime: string) => {
    if (mime === 'application/vnd.google-apps.document') return 'Google Docs';
    if (mime === 'application/vnd.google-apps.spreadsheet') return 'Google Sheets';
    if (mime === 'application/vnd.google-apps.folder') return 'Dossier Drive';
    return 'Fichier Drive';
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Gestionnaire des connecteurs API, MCP et Google Workspace"
    >
      <div
        className={`w-full max-w-4xl max-h-[90vh] flex flex-col rounded-xl border shadow-2xl overflow-hidden ${surfacePanel}`}
      >
        {/* Header */}
        <div className="px-6 py-4 border-b border-white/10 flex items-center justify-between gap-4">
          <div>
            <h2 className="text-lg font-semibold tracking-tight">
              Connecteurs API, MCP et Google Workspace
            </h2>
            <p className="text-xs opacity-70 mt-0.5">
              Connectez Google Drive, Docs &amp; Sheets et supervisez les passerelles API/MCP.
            </p>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-lg hover:bg-white/10 transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-white"
            aria-label="Fermer les paramètres des connecteurs"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Segmented Tab Bar */}
        <div className="px-6 pt-4 pb-2 border-b border-white/10 flex items-center gap-2">
          <button
            onClick={() => setActiveTab('gws')}
            className={`px-4 py-2 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 ${
              activeTab === 'gws' ? accentClasses : 'bg-white/5 hover:bg-white/10 opacity-75'
            }`}
          >
            Google Workspace (Drive · Docs · Sheets)
          </button>
          <button
            onClick={() => setActiveTab('mcp')}
            className={`px-4 py-2 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 ${
              activeTab === 'mcp' ? accentClasses : 'bg-white/5 hover:bg-white/10 opacity-75'
            }`}
          >
            Connecteurs API &amp; MCP
          </button>
        </div>

        {/* Content Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {activeTab === 'gws' && (
            <>
              {isCheckingAuth ? (
                <div className="space-y-3 py-8">
                  <div className="h-10 rounded-lg bg-white/5 animate-pulse" />
                  <div className="h-10 rounded-lg bg-white/5 animate-pulse" />
                  <div className="h-10 rounded-lg bg-white/5 animate-pulse" />
                </div>
              ) : needsAuth ? (
                <div className={`p-8 rounded-xl border text-center space-y-5 ${subSurface}`}>
                  <div className="max-w-lg mx-auto space-y-2">
                    <h3 className="text-base font-semibold">
                      Connecter votre espace Google Workspace
                    </h3>
                    <p className="text-sm opacity-75 leading-relaxed">
                      Autorisez l&apos;accès en lecture à Google Drive ainsi que la lecture et
                      l&apos;export vers Google Docs et Google Sheets pour alimenter le Brain
                      d&apos;Audit et sauvegarder les analyses de vos agents.
                    </p>
                  </div>

                  {authNotice && (
                    <div className="max-w-md mx-auto p-3 rounded-lg border border-amber-500/40 bg-amber-500/10 text-amber-200 text-xs flex items-center justify-center gap-2">
                      <AlertCircle className="w-4 h-4 shrink-0" />
                      <span>{authNotice}</span>
                    </div>
                  )}

                  <div className="flex justify-center pt-1">
                    <button
                      type="button"
                      onClick={onSignIn}
                      disabled={isSigningIn}
                      className="gsi-material-button"
                    >
                      <div className="gsi-material-button-state" />
                      <div className="gsi-material-button-content-wrapper">
                        <div className="gsi-material-button-icon">
                          <svg
                            version="1.1"
                            xmlns="http://www.w3.org/2000/svg"
                            viewBox="0 0 48 48"
                            style={{ display: 'block' }}
                          >
                            <path
                              fill="#EA4335"
                              d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
                            />
                            <path
                              fill="#4285F4"
                              d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
                            />
                            <path
                              fill="#FBBC05"
                              d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
                            />
                            <path
                              fill="#34A853"
                              d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
                            />
                          </svg>
                        </div>
                        <span className="gsi-material-button-contents">
                          {isSigningIn ? 'Connexion en cours...' : 'Sign in with Google'}
                        </span>
                      </div>
                    </button>
                  </div>
                </div>
              ) : (
                <div className="space-y-5">
                  {/* Account Bar */}
                  <div
                    className={`p-4 rounded-xl border flex flex-wrap items-center justify-between gap-4 ${subSurface}`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />
                      <div className="min-w-0">
                        <div className="text-sm font-semibold truncate">
                          {user?.displayName || 'Compte Google Workspace connecté'}
                        </div>
                        <div className="text-xs opacity-65 truncate">
                          {user?.email} · Drive, Docs &amp; Sheets actifs
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={loadFiles}
                        disabled={loadingFiles}
                        className="px-3 py-1.5 text-xs rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 flex items-center gap-1.5 transition-colors whitespace-nowrap"
                      >
                        <RefreshCw className={`w-3.5 h-3.5 ${loadingFiles ? 'animate-spin' : ''}`} />
                        Actualiser
                      </button>
                      <button
                        type="button"
                        onClick={onSignOut}
                        className="px-3 py-1.5 text-xs rounded-lg bg-white/5 hover:bg-red-500/20 border border-white/10 flex items-center gap-1.5 transition-colors whitespace-nowrap"
                      >
                        <LogOut className="w-3.5 h-3.5" />
                        Déconnecter
                      </button>
                    </div>
                  </div>

                  {/* Active Injected Context Indicator */}
                  {injectedContext && (
                    <div className="p-3.5 rounded-xl border border-emerald-500/40 bg-emerald-500/10 flex items-center justify-between gap-4">
                      <div className="text-xs">
                        <span className="font-semibold text-emerald-300">
                          Contexte actif dans Brain d&apos;Audit :
                        </span>{' '}
                        <span>{injectedContext.title}</span>{' '}
                        <span className="opacity-70">
                          ({injectedContext.content.length} caractères)
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => onInjectContext(null)}
                        className="text-xs px-2.5 py-1 rounded bg-black/30 hover:bg-black/50 transition-colors whitespace-nowrap"
                      >
                        Retirer
                      </button>
                    </div>
                  )}

                  {/* Export Success Banner */}
                  {exportSuccess && (
                    <div className="p-3.5 rounded-xl border border-blue-500/40 bg-blue-500/10 flex flex-wrap items-center justify-between gap-3 text-xs">
                      <span>
                        Export réussi : <strong>{exportSuccess.title}</strong>
                      </span>
                      <a
                        href={exportSuccess.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 font-medium underline hover:opacity-80"
                      >
                        Ouvrir dans Google Workspace <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                    </div>
                  )}

                  {/* Error Banner */}
                  {gwsError && (
                    <div className="p-3.5 rounded-xl border border-red-500/40 bg-red-500/10 text-red-200 text-xs flex items-center justify-between gap-3">
                      <span>{gwsError}</span>
                      <button
                        type="button"
                        onClick={onSignIn}
                        className="px-3 py-1 rounded bg-red-500/20 hover:bg-red-500/30 whitespace-nowrap"
                      >
                        Ré-authentifier
                      </button>
                    </div>
                  )}

                  {/* Export Controls */}
                  <div className={`p-4 rounded-xl border flex flex-wrap items-center justify-between gap-4 ${subSurface}`}>
                    <div>
                      <h4 className="text-sm font-semibold">Exporter l&apos;analyse des agents</h4>
                      <p className="text-xs opacity-65">
                        Crée un nouveau document dans votre Google Drive à partir de la session en cours.
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() =>
                          setPendingExport({
                            kind: 'doc',
                            title: `TICKR_Brain_Audit_${new Date().toISOString().slice(0, 10)}`,
                          })
                        }
                        className={`px-3.5 py-2 text-xs font-medium rounded-lg flex items-center gap-1.5 transition-colors whitespace-nowrap ${accentClasses}`}
                      >
                        <UploadCloud className="w-3.5 h-3.5" />
                        Exporter vers Google Docs
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setPendingExport({
                            kind: 'sheet',
                            title: `TICKR_Data_Sheet_${new Date().toISOString().slice(0, 10)}`,
                          })
                        }
                        className="px-3.5 py-2 text-xs font-medium rounded-lg bg-white/10 hover:bg-white/15 border border-white/10 flex items-center gap-1.5 transition-colors whitespace-nowrap"
                      >
                        <Table2 className="w-3.5 h-3.5" />
                        Exporter vers Google Sheets
                      </button>
                    </div>
                  </div>

                  {/* Confirmation Modal for Export (Mandatory explicit confirmation) */}
                  {pendingExport && (
                    <div className="p-4 rounded-xl border border-amber-500/50 bg-amber-500/10 space-y-3">
                      <div className="text-sm font-semibold">
                        Confirmer la création dans Google Workspace
                      </div>
                      <p className="text-xs opacity-85 leading-relaxed">
                        Voulez-vous créer le fichier{' '}
                        <strong>{pendingExport.title}</strong> dans votre compte{' '}
                        <strong>
                          {pendingExport.kind === 'doc' ? 'Google Docs' : 'Google Sheets'}
                        </strong>{' '}
                        avec les résultats actuels des agents ?
                      </p>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={handleConfirmExport}
                          disabled={isExporting}
                          className={`px-4 py-1.5 text-xs font-medium rounded-lg ${accentClasses}`}
                        >
                          {isExporting ? 'Export en cours...' : 'Confirmer et créer'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setPendingExport(null)}
                          disabled={isExporting}
                          className="px-4 py-1.5 text-xs rounded-lg bg-white/10 hover:bg-white/15"
                        >
                          Annuler
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Drive Search & Filter */}
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-1 p-1 rounded-lg bg-black/30 border border-white/10">
                      {(
                        [
                          { id: 'all', label: 'Tous' },
                          { id: 'docs', label: 'Docs' },
                          { id: 'sheets', label: 'Sheets' },
                          { id: 'folders', label: 'Dossiers' },
                        ] as const
                      ).map((tab) => (
                        <button
                          key={tab.id}
                          type="button"
                          onClick={() => setDriveFilter(tab.id)}
                          className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                            driveFilter === tab.id ? accentClasses : 'opacity-70 hover:opacity-100'
                          }`}
                        >
                          {tab.label}
                        </button>
                      ))}
                    </div>

                    <div className="flex items-center gap-2 flex-1 max-w-xs">
                      <div className="relative flex-1">
                        <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 opacity-50" />
                        <input
                          type="text"
                          value={searchQuery}
                          onChange={(e) => setSearchQuery(e.target.value)}
                          onKeyDown={(e) => e.key === 'Enter' && loadFiles()}
                          placeholder="Rechercher dans Drive..."
                          className="w-full pl-8 pr-3 py-1.5 text-xs rounded-lg bg-black/30 border border-white/15 outline-none focus:border-white/40"
                        />
                      </div>
                      <button
                        type="button"
                        onClick={loadFiles}
                        className="px-3 py-1.5 text-xs rounded-lg bg-white/10 hover:bg-white/15 whitespace-nowrap"
                      >
                        Filtrer
                      </button>
                    </div>
                  </div>

                  {/* Drive Files List */}
                  <div className={`rounded-xl border divide-y divide-white/10 ${subSurface}`}>
                    {loadingFiles ? (
                      <div className="p-4 space-y-2.5">
                        {[1, 2, 3, 4].map((idx) => (
                          <div key={idx} className="h-11 rounded-lg bg-white/5 animate-pulse" />
                        ))}
                      </div>
                    ) : files.length === 0 ? (
                      <div className="p-8 text-center text-xs opacity-65">
                        Aucun fichier Google Drive correspondant aux critères actuels.
                      </div>
                    ) : (
                      files.map((file) => {
                        const isDoc = file.mimeType === 'application/vnd.google-apps.document';
                        const isSheet = file.mimeType === 'application/vnd.google-apps.spreadsheet';
                        return (
                          <div
                            key={file.id}
                            className="px-4 py-3 flex items-center justify-between gap-4 hover:bg-white/5 transition-colors"
                          >
                            <div className="flex items-center gap-3 min-w-0">
                              {isDoc ? (
                                <FileText className="w-4 h-4 text-blue-400 shrink-0" />
                              ) : isSheet ? (
                                <Table2 className="w-4 h-4 text-emerald-400 shrink-0" />
                              ) : (
                                <FolderOpen className="w-4 h-4 opacity-60 shrink-0" />
                              )}
                              <div className="min-w-0">
                                <div className="text-sm font-medium truncate">{file.name}</div>
                                <div className="text-xs opacity-60 tabular-nums">
                                  {formatMimeLabel(file.mimeType)}
                                  {file.modifiedTime &&
                                    ` · Modifié le ${new Date(file.modifiedTime).toLocaleDateString('fr-FR')}`}
                                </div>
                              </div>
                            </div>
                            <div className="flex items-center gap-2 shrink-0">
                              {(isDoc || isSheet) && (
                                <button
                                  type="button"
                                  disabled={loadingFileId === file.id}
                                  onClick={() => handleLoadIntoBrain(file)}
                                  className="px-3 py-1.5 text-xs font-medium rounded-lg bg-white/10 hover:bg-white/20 transition-colors whitespace-nowrap"
                                >
                                  {loadingFileId === file.id
                                    ? 'Chargement...'
                                    : 'Injecter dans Brain'}
                                </button>
                              )}
                              {file.webViewLink && (
                                <a
                                  href={file.webViewLink}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="p-1.5 rounded-lg hover:bg-white/10 opacity-70 hover:opacity-100"
                                  title="Ouvrir dans Google Drive"
                                >
                                  <ExternalLink className="w-4 h-4" />
                                </a>
                              )}
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>
              )}
            </>
          )}

          {activeTab === 'mcp' && (
            <div className="space-y-6">
              {/* Server Connectors */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-semibold">
                    Passerelles Backend &amp; Services MCP configurés
                  </h3>
                  <button
                    type="button"
                    onClick={loadBackendConnectors}
                    className="text-xs opacity-75 hover:opacity-100 flex items-center gap-1"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${loadingConnectors ? 'animate-spin' : ''}`} />
                    Vérifier
                  </button>
                </div>

                <div className={`rounded-xl border divide-y divide-white/10 ${subSurface}`}>
                  {backendConnectors.map((conn) => (
                    <div key={conn.id} className="p-4 flex items-start justify-between gap-4">
                      <div className="space-y-1 min-w-0">
                        <div className="flex items-center gap-2 text-sm font-medium">
                          <span>{conn.name}</span>
                          <span className="text-xs opacity-50">·</span>
                          <span className="text-xs opacity-65">{conn.category}</span>
                        </div>
                        <div className="text-xs font-mono opacity-60 truncate">{conn.endpoint}</div>
                        <div className="text-xs opacity-75">{conn.details}</div>
                      </div>
                      <div className="flex items-center gap-1.5 text-xs font-medium shrink-0">
                        {conn.configured ? (
                          <span className="text-emerald-400 flex items-center gap-1">
                            <CheckCircle2 className="w-3.5 h-3.5" /> Actif
                          </span>
                        ) : (
                          <span className="text-amber-400 flex items-center gap-1">
                            <AlertCircle className="w-3.5 h-3.5" /> Inactif
                          </span>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Add / Test Custom MCP Endpoint */}
              <div className={`p-5 rounded-xl border space-y-4 ${subSurface}`}>
                <div>
                  <h3 className="text-sm font-semibold flex items-center gap-2">
                    <PlugZap className="w-4 h-4" />
                    Tester un connecteur MCP / API HTTP personnalisé
                  </h3>
                  <p className="text-xs opacity-65 mt-1">
                    Vérifiez la latence et la disponibilité d&apos;un serveur MCP Streamable HTTP
                    ou d&apos;une passerelle API externe.
                  </p>
                </div>

                <form onSubmit={handleAddAndTestMcp} className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
                  <input
                    type="text"
                    value={newMcpName}
                    onChange={(e) => setNewMcpName(e.target.value)}
                    placeholder="Nom (ex: Serveur MCP Finance)"
                    className="sm:col-span-4 px-3 py-2 text-xs rounded-lg bg-black/30 border border-white/15 outline-none focus:border-white/40"
                  />
                  <input
                    type="url"
                    required
                    value={newMcpUrl}
                    onChange={(e) => setNewMcpUrl(e.target.value)}
                    placeholder="https://api.example.com/mcp"
                    className="sm:col-span-6 px-3 py-2 text-xs font-mono rounded-lg bg-black/30 border border-white/15 outline-none focus:border-white/40"
                  />
                  <button
                    type="submit"
                    disabled={testingEndpoint}
                    className={`sm:col-span-2 px-3 py-2 text-xs font-medium rounded-lg flex items-center justify-center gap-1.5 whitespace-nowrap ${accentClasses}`}
                  >
                    <Plus className="w-3.5 h-3.5" />
                    {testingEndpoint ? 'Test...' : 'Tester'}
                  </button>
                </form>

                {mcpNotice && <div className="text-xs opacity-80">{mcpNotice}</div>}

                {customEndpoints.length > 0 && (
                  <div className="divide-y divide-white/10 border-t border-white/10 pt-2">
                    {customEndpoints.map((ep) => (
                      <div key={ep.id} className="py-2.5 flex items-center justify-between gap-4 text-xs">
                        <div className="min-w-0">
                          <div className="font-medium truncate">{ep.name}</div>
                          <div className="font-mono opacity-60 truncate">{ep.url}</div>
                        </div>
                        <div className="flex items-center gap-3 shrink-0 tabular-nums">
                          <span className={ep.ok ? 'text-emerald-400' : 'text-amber-400'}>
                            {ep.lastStatus}
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              setCustomEndpoints((prev) => prev.filter((item) => item.id !== ep.id))
                            }
                            className="opacity-50 hover:opacity-100"
                          >
                            Supprimer
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
