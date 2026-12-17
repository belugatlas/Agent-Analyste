import React from 'react';
import { Activity, ShieldAlert, FileText, CheckCircle2 } from 'lucide-react';

export function LandingView({
  theme = 'futuristic',
  headerFont = 'font-serif',
}: {
  theme?: 'modern' | 'futuristic' | 'classic';
  headerFont?: string;
}) {
  const cardSurface =
    theme === 'futuristic'
      ? 'bg-zinc-900/55 border-cyan-900/50 rounded-xl'
      : theme === 'classic'
        ? 'bg-[#171614] border-[#2f2d28] rounded-lg'
        : 'bg-slate-900/60 border-slate-800 rounded-xl';

  return (
    <div className="flex-1 flex items-center justify-center p-6 md:p-10 overflow-y-auto no-scrollbar">
      <div className="relative z-10 w-full max-w-4xl mx-auto flex flex-col items-center py-8">
        {/* Header */}
        <div className="text-center mb-12 max-w-2xl">
          <h1 className={`text-3xl md:text-5xl font-bold tracking-tight mb-4 text-balance ${headerFont}`}>
            Tickr, votre analyste financier intelligent
          </h1>
          <p className="text-base opacity-75 leading-relaxed">
            Recherche et synthétise automatiquement les dépôts SEC récents et publications
            financières avec génération de rapports interactifs.
          </p>
        </div>

        {/* Cards */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 w-full items-stretch">
          {/* Card 1: Documents */}
          <div className={`backdrop-blur-md border p-6 flex flex-col transition-colors ${cardSurface}`}>
            <h2 className="text-lg font-semibold mb-5 text-left">
              Couverture documentaire SEC complète
            </h2>

            <div className="flex-1 flex flex-col justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-lg bg-white/10 flex items-center justify-center shrink-0">
                  <FileText className="w-4 h-4" />
                </div>
                <div className="flex-1">
                  <div className="text-sm font-medium">Form 10-K &amp; 10-Q</div>
                  <div className="text-xs opacity-60">Rapports annuels et trimestriels</div>
                </div>
              </div>
              <div className="w-full h-px bg-white/10" />
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-lg bg-white/10 flex items-center justify-center shrink-0">
                  <Activity className="w-4 h-4" />
                </div>
                <div className="flex-1">
                  <div className="text-sm font-medium">Form 8-K</div>
                  <div className="text-xs opacity-60">Événements matériels courants</div>
                </div>
              </div>
              <div className="w-full h-px bg-white/10" />
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-lg bg-white/10 flex items-center justify-center shrink-0">
                  <ShieldAlert className="w-4 h-4" />
                </div>
                <div className="flex-1">
                  <div className="text-sm font-medium">Forms 3, 4, 5 &amp; 13F</div>
                  <div className="text-xs opacity-60">Positions d&apos;initiés et institutionnels</div>
                </div>
              </div>
            </div>
          </div>

          {/* Card 2: Analysis */}
          <div className={`backdrop-blur-md border p-6 flex flex-col transition-colors ${cardSurface}`}>
            <h2 className="text-lg font-semibold mb-5 text-left">
              Analyses approfondies à la source
            </h2>

            <div className="flex-1 flex flex-col gap-4 justify-center">
              <div className="flex items-center gap-3">
                <CheckCircle2 className="w-5 h-5 opacity-75 shrink-0" />
                <div className="text-sm font-medium opacity-90">
                  Identification des points clés et signaux de risque
                </div>
              </div>
              <div className="w-full h-px bg-white/10" />
              <div className="flex items-center gap-3">
                <CheckCircle2 className="w-5 h-5 opacity-75 shrink-0" />
                <div className="text-sm font-medium opacity-90">
                  Extraction des commentaires de la direction
                </div>
              </div>
              <div className="w-full h-px bg-white/10" />
              <div className="flex items-center gap-3">
                <CheckCircle2 className="w-5 h-5 opacity-75 shrink-0" />
                <div className="text-sm font-medium opacity-90">
                  Synthèse multi-documents exportable en un clic
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
