import "dotenv/config";
import express from "express";
import http from "http";
import { createServer as createViteServer } from "vite";
import path from "path";
import fs from "fs";
import { GoogleGenAI } from "@google/genai";

interface TelemetryRun {
  id: string;
  module: "brain" | "orbital" | "tickr";
  label: string;
  model: string;
  durationMs: number;
  tokens: number;
  temperature: number;
  status: "success" | "error";
  timestamp: string;
}

const telemetryHistory: TelemetryRun[] = [];

function recordTelemetry(entry: TelemetryRun) {
  telemetryHistory.unshift(entry);
  if (telemetryHistory.length > 50) {
    telemetryHistory.length = 50;
  }
}

function createAiClient() {
  if (!process.env.GEMINI_API_KEY) {
    throw new Error("GEMINI_API_KEY is not configured on the server.");
  }
  return new GoogleGenAI({
    apiKey: process.env.GEMINI_API_KEY,
    httpOptions: {
      headers: {
        "User-Agent": "aistudio-build",
        "x-goog-api-client": "applet-tickr/1.0.0",
      },
    },
  });
}

function mapTemperatureToThinkingLevel(temp: number): "low" | "medium" | "high" {
  if (temp <= 0.5) return "low";
  if (temp <= 1.2) return "medium";
  return "high";
}

async function startServer() {
  const app = express();
  const server = http.createServer(app);
  const preferredPort = Number.parseInt(process.env.PORT || "3000", 10);
  const basePort = Number.isFinite(preferredPort) && preferredPort > 0 ? preferredPort : 3000;
  const maxPortAttempts = 20;

  app.use(express.json({ limit: "50mb" }));

  // Health & Connectors Registry Endpoint
  app.get("/api/connectors", (req, res) => {
    const runLogsDir = path.join(process.cwd(), "run_logs");
    const logsCount = fs.existsSync(runLogsDir)
      ? fs.readdirSync(runLogsDir).filter((f) => f.endsWith(".jsonl")).length
      : 0;

    res.json({
      connectors: [
        {
          id: "gemini-interactions",
          name: "Gemini Interactions Engine",
          category: "Core LLM",
          endpoint: "ai.interactions.create (gemini-4-hydrogen)",
          configured: Boolean(process.env.GEMINI_API_KEY),
          details: process.env.GEMINI_API_KEY
            ? "Moteur d'exécution actif côté serveur"
            : "Clé serveur requise dans les paramètres d'environnement",
        },
        {
          id: "google-search-grounding",
          name: "Google Search & SEC Grounding",
          category: "API Grounding",
          endpoint: "tools: [{ googleSearch }]",
          configured: Boolean(process.env.GEMINI_API_KEY),
          details: "Recherche en direct sur dépôts SEC (10-K, 10-Q, 8-K) et marchés",
        },
        {
          id: "github-mcp",
          name: "GitHub MCP Streamable HTTP",
          category: "MCP",
          endpoint: "https://api.githubcopilot.com/mcp/",
          configured: Boolean(process.env.GITHUB_TOKEN),
          details: process.env.GITHUB_TOKEN
            ? "Jeton GITHUB_TOKEN détecté pour les outils dépôts/PR/sécurité"
            : "Optionnel : définir GITHUB_TOKEN côté serveur pour activer l'accès MCP GitHub",
        },
        {
          id: "run-logs-store",
          name: "Stockage Journaux d'Exécution",
          category: "Système",
          endpoint: "/run_logs (*.jsonl)",
          configured: true,
          details: `${logsCount} fichier(s) JSONL disponibles pour audit et téléchargement`,
        },
      ],
    });
  });

  // Test / Ping a custom MCP HTTP or API endpoint
  app.post("/api/connectors/test", async (req, res) => {
    const { url, name } = req.body || {};
    if (!url || typeof url !== "string") {
      return res.status(400).json({ ok: false, error: "URL du connecteur requise." });
    }

    let parsedUrl: URL;
    try {
      parsedUrl = new URL(url);
      if (parsedUrl.protocol !== "https:" && parsedUrl.protocol !== "http:") {
        return res.status(400).json({ ok: false, error: "Seuls les protocoles HTTP/HTTPS sont acceptés." });
      }
    } catch {
      return res.status(400).json({ ok: false, error: "Format d'URL invalide." });
    }

    const started = Date.now();
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 5000);
      const response = await fetch(parsedUrl.toString(), {
        method: "HEAD",
        signal: controller.signal,
      }).catch(() =>
        fetch(parsedUrl.toString(), {
          method: "GET",
          signal: controller.signal,
        })
      );
      clearTimeout(timer);
      const latencyMs = Date.now() - started;

      return res.json({
        ok: response.status < 500,
        status: response.status,
        latencyMs,
        name: name || parsedUrl.hostname,
        message: `Réponse HTTP ${response.status} en ${latencyMs} ms`,
      });
    } catch (err: any) {
      const latencyMs = Date.now() - started;
      return res.json({
        ok: false,
        status: 0,
        latencyMs,
        name: name || parsedUrl.hostname,
        message: err?.name === "AbortError" ? "Délai d'attente dépassé (5s)" : err?.message || "Connexion impossible",
      });
    }
  });

  // Real Benchmarks & Run Logs Endpoint
  app.get("/api/benchmarks", (req, res) => {
    const runLogsDir = path.join(process.cwd(), "run_logs");
    const persistedLogs: Array<{
      id: string;
      filename: string;
      ticker: string;
      sizeBytes: number;
      modifiedAt: string;
      downloadUrl: string;
    }> = [];

    if (fs.existsSync(runLogsDir)) {
      const files = fs
        .readdirSync(runLogsDir)
        .filter((f) => f.endsWith(".jsonl"))
        .slice(0, 20);

      for (const file of files) {
        try {
          const stat = fs.statSync(path.join(runLogsDir, file));
          const match = file.match(/^run_log_([^_]+)_(\d+)\.jsonl$/);
          persistedLogs.push({
            id: file,
            filename: file,
            ticker: match ? match[1] : "SESSION",
            sizeBytes: stat.size,
            modifiedAt: stat.mtime.toISOString(),
            downloadUrl: `/run_logs/${encodeURIComponent(file)}`,
          });
        } catch {
          // ignore unreadable file
        }
      }
      persistedLogs.sort((a, b) => b.modifiedAt.localeCompare(a.modifiedAt));
    }

    const totalRuns = telemetryHistory.length;
    const avgLatencyMs =
      totalRuns > 0
        ? Math.round(telemetryHistory.reduce((sum, r) => sum + r.durationMs, 0) / totalRuns)
        : 0;
    const totalTokens = telemetryHistory.reduce((sum, r) => sum + r.tokens, 0);
    const successRate =
      totalRuns > 0
        ? Math.round((telemetryHistory.filter((r) => r.status === "success").length / totalRuns) * 100)
        : 100;

    res.json({
      summary: {
        sessionRuns: totalRuns,
        avgLatencyMs,
        totalTokens,
        successRate,
        persistedLogsCount: persistedLogs.length,
      },
      recentRuns: telemetryHistory,
      persistedLogs,
    });
  });

  // Brain d'Audit Endpoint (Gemini Interactions API)
  app.post("/api/brain", async (req, res) => {
    const started = Date.now();
    try {
      const {
        message,
        history = [],
        temperature = 1.0,
        gwsContext,
        connectorsSummary,
        activeTickerReport,
      } = req.body || {};

      if (!message || typeof message !== "string") {
        return res.status(400).json({ error: "Message de commande requis." });
      }

      const temp = Math.max(0, Math.min(2, Number(temperature) || 1.0));
      const ai = createAiClient();

      const runLogsDir = path.join(process.cwd(), "run_logs");
      const logsCount = fs.existsSync(runLogsDir)
        ? fs.readdirSync(runLogsDir).filter((f) => f.endsWith(".jsonl")).length
        : 0;

      const systemContext = [
        "Tu es le Brain d'Audit de la plateforme financière et agentique TICKR / ADK Offshore.",
        "Ton rôle est d'assurer l'interconnexion et l'audit entre les agents backend (TICKR, Orbital, MCP, Google Workspace) et l'utilisateur.",
        `Posture de température demandée par l'utilisateur : ${temp.toFixed(1)} / 2.0 (${temp <= 0.5 ? "audit strict, factuel et déterministe" : temp <= 1.2 ? "analyse équilibrée et structurée" : "exploration approfondie et scénarios étendus"}).`,
        `État système réel : ${logsCount} journaux .jsonl enregistrés dans run_logs/, ${telemetryHistory.length} exécutions dans la session courante.`,
        connectorsSummary ? `Connecteurs actifs : ${connectorsSummary}` : "",
        gwsContext ? `Document Google Workspace injecté en contexte :\n${String(gwsContext).slice(0, 6000)}` : "",
        activeTickerReport ? `Résumé de la dernière analyse TICKR :\n${JSON.stringify(activeTickerReport).slice(0, 4000)}` : "",
        "Réponds en français de manière claire, structurée en Markdown (sections, listes à puces, vérifications concrètes), sans inventer de fausses métriques système. Si une donnée manque (par ex. aucun document GWS connecté ou aucun ticker analysé), indique-le explicitement et explique la commande ou action à effectuer.",
      ]
        .filter(Boolean)
        .join("\n\n");

      const formattedHistory = Array.isArray(history)
        ? history
            .slice(-8)
            .map((h: any) => `${h.role === "user" ? "Utilisateur" : "Brain d'Audit"}: ${h.text}`)
            .join("\n")
        : "";

      const fullInput = formattedHistory
        ? `Historique récent :\n${formattedHistory}\n\nCommande d'audit actuelle :\n${message}`
        : message;

      const interaction = await ai.interactions.create({
        model: "gemini-4-hydrogen",
        input: fullInput,
        system_instruction: systemContext,
        generation_config: {
          thinking_level: mapTemperatureToThinkingLevel(temp),
        },
        store: false,
      });

      const durationMs = Date.now() - started;
      const usage: any = (interaction as any).usage || {};
      const tokens = usage.total_tokens || usage.total_token_count || 0;
      const reply = interaction.output_text || "Audit terminé sans sortie textuelle.";

      recordTelemetry({
        id: `brain_${Date.now()}`,
        module: "brain",
        label: message.slice(0, 60),
        model: "gemini-4-hydrogen",
        durationMs,
        tokens,
        temperature: temp,
        status: "success",
        timestamp: new Date().toISOString(),
      });

      return res.json({
        reply,
        durationMs,
        tokens,
        thinkingLevel: mapTemperatureToThinkingLevel(temp),
      });
    } catch (err: any) {
      const durationMs = Date.now() - started;
      recordTelemetry({
        id: `brain_err_${Date.now()}`,
        module: "brain",
        label: "Erreur Brain d'Audit",
        model: "gemini-4-hydrogen",
        durationMs,
        tokens: 0,
        temperature: Number(req.body?.temperature) || 1.0,
        status: "error",
        timestamp: new Date().toISOString(),
      });
      console.error("[brain] Error:", err);
      return res.status(500).json({ error: err.message || "Erreur lors de l'exécution du Brain d'Audit." });
    }
  });

  // Chatbot Orbital (Configuration) Endpoint (Gemini Interactions API)
  app.post("/api/orbital", async (req, res) => {
    const started = Date.now();
    try {
      const {
        message,
        history = [],
        temperature = 1.0,
        currentConfig = {},
      } = req.body || {};

      if (!message || typeof message !== "string") {
        return res.status(400).json({ error: "Instruction de configuration requise." });
      }

      const temp = Math.max(0, Math.min(2, Number(temperature) || 1.0));
      const ai = createAiClient();

      const systemContext = [
        "Tu es Orbital, l'assistant de configuration et d'orchestration des agents de la plateforme.",
        "Tu aides l'utilisateur à configurer les connecteurs API/MCP, Google Workspace (Drive, Docs, Sheets), les thèmes UI (Modern, Futuriste, Classic), la température LLM et le routage des agents (Brain d'Audit, TICKR, Benchmarks).",
        `Configuration actuelle de l'interface : ${JSON.stringify(currentConfig)}`,
        "Donne des réponses précises, pratiques et directement applicables dans l'application (en français, Markdown propre).",
      ].join("\n\n");

      const formattedHistory = Array.isArray(history)
        ? history
            .slice(-8)
            .map((h: any) => `${h.role === "user" ? "Utilisateur" : "Orbital"}: ${h.text}`)
            .join("\n")
        : "";

      const fullInput = formattedHistory
        ? `Historique récent :\n${formattedHistory}\n\nDemande de configuration :\n${message}`
        : message;

      const interaction = await ai.interactions.create({
        model: "gemini-4-hydrogen",
        input: fullInput,
        system_instruction: systemContext,
        generation_config: {
          thinking_level: mapTemperatureToThinkingLevel(temp),
        },
        store: false,
      });

      const durationMs = Date.now() - started;
      const usage: any = (interaction as any).usage || {};
      const tokens = usage.total_tokens || usage.total_token_count || 0;
      const reply = interaction.output_text || "Configuration analysée.";

      recordTelemetry({
        id: `orbital_${Date.now()}`,
        module: "orbital",
        label: message.slice(0, 60),
        model: "gemini-4-hydrogen",
        durationMs,
        tokens,
        temperature: temp,
        status: "success",
        timestamp: new Date().toISOString(),
      });

      return res.json({
        reply,
        durationMs,
        tokens,
      });
    } catch (err: any) {
      console.error("[orbital] Error:", err);
      return res.status(500).json({ error: err.message || "Erreur Orbital." });
    }
  });

  app.post("/api/tts", async (req, res) => {
    try {
      const { text } = req.body;
      if (!text) {
        return res.status(400).json({ error: "Missing text." });
      }

      const ai = new GoogleGenAI({
        apiKey: process.env.GEMINI_API_KEY,
        apiVersion: "v1beta",
        httpOptions: {
          headers: {
            "User-Agent": "aistudio-build",
            "x-goog-api-client": "applet-tickr/1.0.0",
          },
        },
      });
      const interaction: any = await ai.interactions.create({
        model: "gemini-3.8-flash-tts",
        input: text,
        response_format: { type: "audio" },
        generation_config: {
          speech_config: [
            {
              speaker: "Speaker 1",
              language: "en-us",
              voice: "kore",
            },
            {
              speaker: "Speaker 2",
              language: "en-us",
              voice: "aoede",
            },
          ],
        },
      });

      let audioBuffer = null;
      let mimeType = "audio/wav";

      for (const step of interaction.steps ?? []) {
        if (step.type === "model_output") {
          const audioContent = step.content?.find((c: any) => c.type === "audio");
          if (audioContent && audioContent.data) {
            const pcmBuffer = Buffer.from(audioContent.data, "base64");

            if (audioContent.mime_type === "audio/l16" || !audioContent.mime_type) {
              const sampleRate = 24000;
              const numChannels = 1;
              const wavHeader = Buffer.alloc(44);
              wavHeader.write("RIFF", 0);
              wavHeader.writeUInt32LE(36 + pcmBuffer.length, 4);
              wavHeader.write("WAVE", 8);
              wavHeader.write("fmt ", 12);
              wavHeader.writeUInt32LE(16, 16);
              wavHeader.writeUInt16LE(1, 20);
              wavHeader.writeUInt16LE(numChannels, 22);
              wavHeader.writeUInt32LE(sampleRate, 24);
              wavHeader.writeUInt32LE(sampleRate * numChannels * 2, 28);
              wavHeader.writeUInt16LE(numChannels * 2, 32);
              wavHeader.writeUInt16LE(16, 34);
              wavHeader.write("data", 36);
              wavHeader.writeUInt32LE(pcmBuffer.length, 40);

              audioBuffer = Buffer.concat([wavHeader, pcmBuffer]);
              mimeType = "audio/wav";
            } else {
              audioBuffer = pcmBuffer;
              mimeType = audioContent.mime_type;
            }
          }
        }
      }

      if (audioBuffer) {
        res.setHeader("Content-Type", mimeType);
        res.send(audioBuffer);
      } else {
        res.status(500).json({ error: "Failed to generate audio content" });
      }
    } catch (error: any) {
      console.error("[TTS] Error:", error);
      res.status(500).json({ error: error.message || "TTS Generation failed" });
    }
  });

  app.post("/api/upload_artifact", express.raw({ type: "*/*", limit: "50mb" }), (req, res) => {
    try {
      const fileName = req.query.name || "podcast_briefing.wav";
      const localArtifactsDir = path.join(process.cwd(), "workspace", "artifacts");
      if (!fs.existsSync(localArtifactsDir)) {
        fs.mkdirSync(localArtifactsDir, { recursive: true });
      }
      fs.writeFileSync(path.join(localArtifactsDir, fileName as string), req.body);
      res.json({ success: true });
    } catch (e) {
      console.error("[upload] Error:", e);
      res.status(500).json({ error: String(e) });
    }
  });

  app.get("/api/download_jsonl", (req, res) => {
    const ticker = req.query.ticker;
    if (!ticker) {
      return res.status(400).send("Missing ticker");
    }

    const runLogsDir = path.join(process.cwd(), "run_logs");
    if (!fs.existsSync(runLogsDir)) {
      return res.status(404).send("No logs found");
    }

    const files = fs
      .readdirSync(runLogsDir)
      .filter((f) => f.startsWith(`run_log_${ticker}_`) && f.endsWith(".jsonl"))
      .sort((a, b) => {
        const aMatch = a.match(/_(\d+)\.jsonl$/);
        const bMatch = b.match(/_(\d+)\.jsonl$/);
        if (aMatch && bMatch) {
          return parseInt(bMatch[1]) - parseInt(aMatch[1]);
        }
        return 0;
      });

    if (files.length === 0) {
      return res.status(404).send("No JSONL log found for ticker");
    }

    const latestFile = path.join(runLogsDir, files[0]);
    res.download(latestFile);
  });

  app.post("/api/analyze", async (req, res) => {
    const startTime = Date.now();
    try {
      const { ticker, instruction, model, temperature = 1.0 } = req.body;
      if (!ticker) {
        return res.status(400).json({ error: "Missing ticker." });
      }

      const parsedTemp = Math.max(0, Math.min(2, Number(temperature) ?? 1.0));
      console.log(`[analyze] Starting analysis for ${ticker} using model ${model || "default"} (temp: ${parsedTemp})`);

      let finalInstruction = instruction
        ? `${instruction}`
        : `Find and analyze recent SEC filings and public stock documents for ${ticker}. Make sure that you are looking for the most up to date documents of the existing quarter or the quarter before (if documents have not been out yet for the existing quarter, look for the last quarter).`;

      const dynamicSchema = `{
  "verdict": {
    "summary": "...",
    "conviction_score": 85,
    "key_takeaways": ["...", "..."]
  },
  "deep_insights": [
    {
      "category": "Risk Assessment",
      "title": "...",
      "description": "...",
      "impact_score": 8
    }
  ],
  "findings": [
    {
      "documentType": "Form 10-K",
      "keyInsights": ["...", "..."],
      "date": "2023-12-31",
      "sourceUrl": "..."
    }
  ],
  "financial_charts": {
    "stock_price_4m": [
      { "date": "Oct '24", "price": 150.5 }
    ],
    "financial_performance_4q": [
      { "quarter": "Q1 2025", "revenue": 10.5, "net_income": 2.1, "distributions": 0.5 }
    ]
  }
}`;

      const prompt = `Perform a comprehensive document analysis on ${ticker}. ${finalInstruction}\n\nCRITICAL INSTRUCTIONS FOR QUANTITATIVE DATA (CHARTS):\nFor stock_price_4m and financial_performance_4q, you MUST use standard open web searches (e.g. Yahoo Finance, Google Finance, MarketWatch) WITHOUT the filetype:pdf restriction to get accurate historical prices, distributions, revenue, and net income. Do NOT rely solely on SEC PDFs for this quantitative data.\nFor stock_price_4m, provide exactly 4 data points representing the past 4 months of stock prices. For each month, give the closing price on the last trading day of the month. Order the array chronologically from the oldest month to the newest month (left to right).\nFor financial_performance_4q, if the ticker is a regular stock, provide net income and revenue for the past four completed quarters. If it is an ETF, provide quarterly distributions (dividends/yield per share) for the past four completed quarters. Ensure the array is chronologically ordered from oldest quarter to newest (left to right).\n\nCRITICAL INSTRUCTIONS FOR QUALITATIVE DATA (INSIGHTS & SUMMARIES):\nFor the Executive Summary, Key Takeaways, and Deep Insights, you MUST leverage BOTH the findings extracted from the PDF SEC filings AND insights from broader open web searches to create a comprehensive analysis.\n\nCRITICAL: You MUST output the final synthesis report as a raw JSON object wrapped in \`\`\`json ... \`\`\` markdown block in your final text response. The JSON must match the following schema EXACTLY. **HEAVILY PENALIZED:** Do NOT rename keys. Do NOT add extra root-level keys like "macro_risk_analysis". Make sure to populate the "findings" array with exactly the keys "documentType", "keyInsights", "date", and "sourceUrl". For stock_price_4m, use exactly the keys "date" and "price". The "deep_insights" array MUST use exactly the keys "category", "title", "description", and "impact_score":\n${dynamicSchema}\nDo not include multiple sub-agents, just do the analysis yourself based on the retrieved documents and searches.`;

      const ai = createAiClient();
      const modelName = model === "perseus" ? "gemini-3.5-flash" : "gemini-3.5-flash";

      const responseStream = await ai.models.generateContentStream({
        model: modelName,
        contents: prompt,
        config: {
          temperature: parsedTemp,
          tools: [{ googleSearch: {} }],
        },
      });

      res.setHeader("Content-Type", "text/event-stream");
      res.setHeader("Cache-Control", "no-cache");
      res.setHeader("Connection", "keep-alive");
      res.flushHeaders();

      const runLogsDir = path.join(process.cwd(), "run_logs");
      if (!fs.existsSync(runLogsDir)) {
        fs.mkdirSync(runLogsDir, { recursive: true });
      }

      const runId = Date.now();
      const jsonlLogPath = path.join(runLogsDir, `run_log_${ticker}_${runId}.jsonl`);

      let debugLog = `--- Analysis Run for ${ticker} (Temp: ${parsedTemp}) at ${new Date().toISOString()} ---\n\n`;
      let totalTokens = 0;

      for await (const chunk of responseStream) {
        if (chunk.text) {
          res.write(`data: ${JSON.stringify({ type: "text", text: chunk.text })}\n\n`);
          debugLog += `[TEXT OUTPUT]\n${chunk.text}\n\n`;
        }

        if (chunk.usageMetadata) {
          totalTokens = chunk.usageMetadata.totalTokenCount || 0;
        }

        try {
          fs.appendFileSync(jsonlLogPath, JSON.stringify(chunk) + "\n", "utf-8");
        } catch (e) {
          console.error("Failed to write to JSONL log", e);
        }
      }

      res.write(`data: ${JSON.stringify({ type: "complete", interaction: {} })}\n\n`);

      const totalDurationMs = Date.now() - startTime;
      const totalDurationSecs = totalDurationMs / 1000;
      const totalDuration = totalDurationSecs.toFixed(2) + "s";

      recordTelemetry({
        id: `tickr_${runId}`,
        module: "tickr",
        label: `Analyse ${String(ticker).toUpperCase()} (${model || "flash"})`,
        model: modelName,
        durationMs: totalDurationMs,
        tokens: totalTokens,
        temperature: parsedTemp,
        status: "success",
        timestamp: new Date().toISOString(),
      });

      res.write(
        `data: ${JSON.stringify({
          type: "final_stats",
          duration: totalDurationSecs,
          tokens: totalTokens,
          jsonlLogUrl: "/run_logs/" + `run_log_${ticker}_${runId}.jsonl`,
        })}\n\n`
      );

      let summaryLog = `========================================================\n`;
      summaryLog += `                 RUN SUMMARY FOR ${String(ticker).toUpperCase()}\n`;
      summaryLog += `                 Total Duration: ${totalDuration}\n`;
      summaryLog += `                 Temperature: ${parsedTemp}\n`;
      summaryLog += `========================================================\n\n`;

      try {
        const logFileName = `run_log_${ticker}_${Date.now()}.txt`;
        const finalLog = summaryLog + debugLog;
        fs.writeFileSync(path.join(runLogsDir, logFileName), finalLog, "utf-8");
        fs.writeFileSync(path.join(process.cwd(), `sub_agents_debug_${ticker}.txt`), finalLog, "utf-8");
      } catch (e) {
        console.error("Failed to write debug log", e);
      }

      res.end();
    } catch (err: any) {
      console.error("[analyze] Error:", err);
      recordTelemetry({
        id: `tickr_err_${Date.now()}`,
        module: "tickr",
        label: `Erreur Analyse ${req.body?.ticker || ""}`,
        model: "gemini-3.5-flash",
        durationMs: Date.now() - startTime,
        tokens: 0,
        temperature: Number(req.body?.temperature) || 1.0,
        status: "error",
        timestamp: new Date().toISOString(),
      });
      if (!res.headersSent) {
        res.status(500).json({ error: err.message || "Analyze failed" });
      }
    }
  });

  const distPath = path.join(process.cwd(), "dist");
  const indexHtmlExists = fs.existsSync(path.join(distPath, "index.html"));
  app.use("/artifacts", express.static(path.join(process.cwd(), "workspace", "artifacts")));
  app.use("/run_logs", express.static(path.join(process.cwd(), "run_logs")));
  app.use("/latest_log", express.static(process.cwd()));

  if (process.env.NODE_ENV !== "production" || !indexHtmlExists) {
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: { server } },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  const listen = (port: number, attempt: number) => {
    server.once("error", (err: NodeJS.ErrnoException) => {
      if (err.code === "EADDRINUSE" && attempt < maxPortAttempts) {
        const nextPort = port + 1;
        console.warn(`Port ${port} already in use, trying ${nextPort}...`);
        listen(nextPort, attempt + 1);
        return;
      }
      throw err;
    });

    server.listen(port, "0.0.0.0", () => {
      const address = server.address();
      const actualPort = typeof address === "object" && address ? address.port : port;
      console.log(`Server running on port ${actualPort}`);
    });
  };

  listen(basePort, 0);
}

startServer();
