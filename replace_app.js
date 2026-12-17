const fs = require('fs');
let code = fs.readFileSync('src/App.tsx', 'utf8');

const targetStart = `  if (isReportOpen === 'flash' && reportData) {`;
const startIndex = code.indexOf(targetStart);
if (startIndex !== -1) {
    const newCode = code.substring(0, startIndex) + `
  const themeClasses = theme === 'orange' ? 'bg-orange-950 text-orange-50' : 'bg-slate-900 text-slate-50';
  const sidebarClasses = theme === 'orange' ? 'bg-orange-900/40 border-orange-800' : 'bg-slate-800/40 border-slate-700';
  const accentClasses = theme === 'orange' ? 'bg-orange-600 hover:bg-orange-500' : 'bg-blue-600 hover:bg-blue-500';

  if (activeModule === 'tickr') {
    if (isReportOpen === 'flash' && reportData) {
      return (
        <div className={\`w-full h-screen \${themeClasses}\`}>
           <ReportTemplate 
             data={reportData} 
             ticker={ticker} 
             onClose={() => setIsReportOpen(false)}
             durationSecs={durationSecs}
             toolRuns={toolRuns}
             tokenCount={tokenCount}
             documentCount={reportData.findings?.length || 0}
           />
        </div>
      );
    }
    
    if (isReportOpen === 'perseus' && reportDataPerseus) {
      return (
        <div className={\`w-full h-screen \${themeClasses}\`}>
           <ReportTemplate 
             data={reportDataPerseus} 
             ticker={ticker} 
             onClose={() => setIsReportOpen(false)}
             durationSecs={durationSecsPerseus}
             toolRuns={toolRunsPerseus}
             tokenCount={tokenCountPerseus}
             documentCount={reportDataPerseus.findings?.length || 0}
           />
        </div>
      );
    }
  }

  return (
    <div className={\`flex h-screen w-full overflow-hidden font-sans \${themeClasses}\`}>
      <PulsatingDotsBackground />
      
      {/* SIDEBAR */}
      <aside className={\`relative z-20 w-72 border-r flex flex-col backdrop-blur-md \${sidebarClasses}\`}>
          <div className="p-6 border-b border-white/10">
            <span className="font-display font-bold text-2xl tracking-wider uppercase text-white">ADK Offshore</span>
          </div>
          
          <nav className="flex-1 p-4 space-y-2 overflow-y-auto">
             <button onClick={() => setActiveModule('brain')} className={\`w-full text-left px-4 py-3 rounded-lg flex items-center gap-3 transition-colors \${activeModule === 'brain' ? accentClasses + ' text-white' : 'hover:bg-white/10'}\`}>
                <Brain className="w-5 h-5" /> <span className="font-medium">Brain d'Audit</span>
             </button>
             <button onClick={() => setActiveModule('orbital')} className={\`w-full text-left px-4 py-3 rounded-lg flex items-center gap-3 transition-colors \${activeModule === 'orbital' ? accentClasses + ' text-white' : 'hover:bg-white/10'}\`}>
                <Bot className="w-5 h-5" /> <span className="font-medium">Chatbot (Orbital)</span>
             </button>
             <button onClick={() => setActiveModule('benchmarks')} className={\`w-full text-left px-4 py-3 rounded-lg flex items-center gap-3 transition-colors \${activeModule === 'benchmarks' ? accentClasses + ' text-white' : 'hover:bg-white/10'}\`}>
                <Activity className="w-5 h-5" /> <span className="font-medium">Benchmarks</span>
             </button>
             <div className="pt-4 mt-4 border-t border-white/10"></div>
             <button onClick={() => setActiveModule('tickr')} className={\`w-full text-left px-4 py-3 rounded-lg flex items-center gap-3 transition-colors \${activeModule === 'tickr' ? accentClasses + ' text-white' : 'hover:bg-white/10'}\`}>
                <Search className="w-5 h-5" /> <span className="font-medium">Agent TICKR</span>
             </button>
          </nav>

          {/* GESTIONNAIRE DES PARAMETRES EN BAS */}
          <div className="p-6 border-t border-white/10 bg-black/20 space-y-5">
             <div className="flex items-center gap-2 text-sm font-semibold uppercase text-white/70 mb-2">
                <SettingsIcon className="w-4 h-4" /> Paramètres UI
             </div>
             
             <div>
                <label className="text-xs text-white/60 mb-2 block font-medium">Thème Global</label>
                <div className="flex bg-black/30 rounded-lg p-1 border border-white/5">
                   <button onClick={() => setTheme('blue')} className={\`flex-1 text-xs py-2 rounded-md font-medium transition-all \${theme === 'blue' ? 'bg-blue-600 text-white shadow-lg' : 'text-white/50 hover:text-white'}\`}>Bleu</button>
                   <button onClick={() => setTheme('orange')} className={\`flex-1 text-xs py-2 rounded-md font-medium transition-all \${theme === 'orange' ? 'bg-orange-500 text-white shadow-lg' : 'text-white/50 hover:text-white'}\`}>Orange</button>
                </div>
             </div>
             
             <div>
                <label className="text-xs text-white/60 mb-2 flex justify-between font-medium">
                   <span>Température LLM</span>
                   <span className="text-white bg-black/40 px-2 py-0.5 rounded text-[10px]">{temperature.toFixed(1)}</span>
                </label>
                <input 
                  type="range" min="0" max="2" step="0.1" 
                  value={temperature} 
                  onChange={(e) => setTemperature(parseFloat(e.target.value))}
                  className={\`w-full h-2 rounded-lg appearance-none cursor-pointer bg-white/10 \${theme === 'orange' ? 'accent-orange-500' : 'accent-blue-500'}\`}
                />
             </div>
          </div>
      </aside>

      {/* MAIN CONTENT AREA */}
      <main className="relative z-10 flex-1 flex flex-col min-w-0">
          {activeModule === 'brain' && <BrainModule theme={theme} accentClasses={accentClasses} temperature={temperature} />}
          {activeModule === 'orbital' && <OrbitalModule theme={theme} accentClasses={accentClasses} temperature={temperature} />}
          {activeModule === 'benchmarks' && <BenchmarksModule theme={theme} accentClasses={accentClasses} />}
          
          {activeModule === 'tickr' && (
             <div className="flex-1 flex flex-col pt-8 min-h-0">
               {!running && !runningPerseus && !reportData && !reportDataPerseus && events.length === 0 && eventsPerseus.length === 0 ? (
                  <LandingView />
               ) : (
                  <div className="flex-1 flex flex-row overflow-hidden pb-32 gap-4 px-4 min-h-0 w-full max-w-4xl mx-auto">
                     <div className="flex-1 flex flex-col bg-black/30 rounded-xl border border-white/10 overflow-hidden min-h-0">
                       <div className="p-3 bg-black/50 border-b border-white/10 font-bold text-stone-200 text-sm flex justify-between items-center">
                         <div className="flex items-center gap-2">
                           <img src="https://www.gstatic.com/lamda/images/gemini_sparkle_aurora_33f86dc0c0257da337c63.svg" alt="Gemini Sparkle" className="w-5 h-5" />
                           <span>Gemini Managed Agents</span>
                         </div>
                         {runningPerseus && <Loader2 className="w-4 h-4 animate-spin text-stone-400" />}
                       </div>
                       <div className="flex-1 overflow-y-auto no-scrollbar">
                         <AgentTimeline 
                           events={eventsPerseus} 
                           running={runningPerseus} 
                           hasReport={!!reportDataPerseus && isReportOpen !== 'perseus'}
                           onViewReport={() => setIsReportOpen('perseus')}
                           metrics={reportDataPerseus ? { durationSecs: durationSecsPerseus, tokenCount: tokenCountPerseus, documentCount: reportDataPerseus.findings?.length || 0 } : undefined}
                         />
                       </div>
                     </div>
                  </div>
               )}

               <div className="mt-auto px-6 pb-8 pt-4 w-full relative z-20">
                 <div className="max-w-4xl mx-auto w-full">
                   {error && (
                     <div className="mb-4 bg-red-500/10 border border-red-500/50 text-red-200 px-4 py-3 rounded text-sm">
                       {error}
                     </div>
                   )}
                   <div className="bg-black/50 border border-white/10 rounded-xl shadow-2xl p-2 w-full flex items-center gap-2 relative z-30 transition-all focus-within:border-white/30 focus-within:ring-1 focus-within:ring-white/30">
                     <div className="pl-3 py-2 flex items-center gap-2 text-white/50 w-full flex-1">
                        <Search className="w-5 h-5 shrink-0" />
                        <input 
                          type="text" 
                          value={ticker}
                          onChange={(e) => setTicker(e.target.value)}
                          placeholder="Enter a stock or ETF ticker symbol here" 
                          disabled={running}
                          className="bg-transparent border-none outline-none w-full text-white font-mono uppercase placeholder-white/30"
                          onKeyDown={(e) => e.key === 'Enter' && runAnalysis()}
                        />
                     </div>
                     <button 
                       onClick={runAnalysis}
                       disabled={!ticker.trim() || running || runningPerseus}
                       className={\`text-white disabled:opacity-50 disabled:cursor-not-allowed px-6 py-2 rounded-lg font-medium transition-colors ml-2 tracking-wide text-sm \${accentClasses}\`}
                     >
                       Analyze
                     </button>
                   </div>
                   <div className="text-center mt-4">
                     <span className="text-xs text-white/40 font-mono tracking-wider">Gemini can make mistakes, don't rely on it for financial advice.</span>
                   </div>
                 </div>
               </div>
             </div>
          )}
      </main>
    </div>
  );
}
`;
    fs.writeFileSync('src/App.tsx', newCode);
    console.log('Replaced successfully');
} else {
    console.log('Target string not found');
}
