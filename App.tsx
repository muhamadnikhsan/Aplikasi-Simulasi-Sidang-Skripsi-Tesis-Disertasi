
import React, { useState, useEffect } from 'react';
import { StudyLevel, AppMode, AnalysisStatus, AnalysisResult, AnalysisFocus } from './types';
import FileUpload from './components/FileUpload';
import TextModeResults from './components/TextModeResults';
import LiveDefenseSession from './components/LiveDefenseSession';
import { analyzeDocumentForQuestions, checkDocumentCompleteness } from './services/geminiService';
import { GraduationCap, BrainCircuit, FileText, Mic, AlertCircle, Loader2, Lock, Target } from 'lucide-react';

const App: React.FC = () => {
  // Config State
  const [level, setLevel] = useState<StudyLevel>(StudyLevel.SKRIPSI);
  const [mode, setMode] = useState<AppMode>(AppMode.TEXT);
  const [analysisFocus, setAnalysisFocus] = useState<AnalysisFocus>(AnalysisFocus.GENERAL);
  const [questionCount, setQuestionCount] = useState<number>(25);
  const [file, setFile] = useState<File | null>(null);

  // Validation State
  const [structureWarning, setStructureWarning] = useState<string | null>(null);
  const [isCheckingStructure, setIsCheckingStructure] = useState(false);
  const [isDocumentComplete, setIsDocumentComplete] = useState<boolean>(true);

  // Process State
  const [status, setStatus] = useState<AnalysisStatus>(AnalysisStatus.IDLE);
  const [error, setError] = useState<string | null>(null);

  // Result State
  const [textResult, setTextResult] = useState<AnalysisResult | null>(null);

  // Handle focus change to auto-set counts
  useEffect(() => {
    if (analysisFocus === AnalysisFocus.GENERAL) {
        setQuestionCount(25);
    } else {
        setQuestionCount(15);
    }
  }, [analysisFocus]);

  const handleReset = () => {
    setFile(null);
    setStatus(AnalysisStatus.IDLE);
    setTextResult(null);
    setError(null);
    setStructureWarning(null);
    setIsDocumentComplete(true);
    setAnalysisFocus(AnalysisFocus.GENERAL);
    setQuestionCount(25);
  };

  const handleFileSelect = async (selectedFile: File) => {
    setFile(selectedFile);
    setStructureWarning(null);
    setIsCheckingStructure(true);
    setIsDocumentComplete(true);

    try {
        const hasBab5 = await checkDocumentCompleteness(selectedFile);
        setIsDocumentComplete(hasBab5);
        
        if (!hasBab5) {
            setStructureWarning("Peringatan: BAB V / Simpulan tidak terdeteksi. Beberapa analisis mungkin terbatas.");
        }
    } catch (e) {
        console.error("Structure check error", e);
    } finally {
        setIsCheckingStructure(false);
    }
  };

  const handleStart = async () => {
    if (!file) return;
    setError(null);
    try {
      if (mode === AppMode.TEXT) {
        setStatus(AnalysisStatus.ANALYZING);
        const result = await analyzeDocumentForQuestions(file, level, questionCount, analysisFocus);
        setTextResult(result);
        setStatus(AnalysisStatus.COMPLETE);
      } else {
        setStatus(AnalysisStatus.COMPLETE);
      }
    } catch (err: any) {
      console.error(err);
      setStatus(AnalysisStatus.ERROR);
      setError(err.message || "Terjadi kesalahan saat memproses dokumen.");
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-800 pb-20">
      <header className="bg-white border-b border-slate-200 sticky top-0 z-50">
        <div className="max-w-4xl mx-auto px-4 py-4 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="bg-indigo-600 p-2 rounded-lg shadow-lg">
              <GraduationCap className="text-white w-6 h-6" />
            </div>
            <div>
              <h1 className="text-xl font-bold text-slate-900 tracking-tight">SIDANG SIMULASI</h1>
              <p className="text-[10px] text-slate-500 font-bold uppercase tracking-wider">Poltekkes Kemenkes Surakarta Edition</p>
            </div>
          </div>
          <div className="hidden sm:block">
            <span className="text-xs bg-indigo-50 text-indigo-700 px-3 py-1.5 rounded-full font-bold border border-indigo-100 flex items-center gap-2">
              <div className="w-1.5 h-1.5 rounded-full bg-indigo-500 animate-pulse"></div>
              Powered by Gemini 3 Pro
            </span>
          </div>
        </div>
      </header>

      <main className="max-w-4xl mx-auto px-4 py-8">
        <div className="bg-white rounded-3xl p-8 shadow-xl border border-slate-200 mb-8">
          <div className="grid grid-cols-1 gap-6 mb-8 md:grid-cols-2">
            <div>
              <label className="block text-xs font-black text-slate-500 uppercase tracking-widest mb-3">Jenjang Pendidikan</label>
              <select 
                value={level} 
                onChange={(e) => setLevel(e.target.value as StudyLevel)}
                disabled={status === AnalysisStatus.ANALYZING}
                className="w-full bg-slate-50 border border-slate-200 py-3.5 px-4 rounded-2xl focus:ring-4 focus:ring-indigo-500/10 transition-all font-medium appearance-none"
              >
                {Object.values(StudyLevel).map((lvl) => (
                  <option key={lvl} value={lvl}>{lvl}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-black text-slate-500 uppercase tracking-widest mb-3">Fokus Bab Sidang</label>
              <div className="relative">
                <select 
                  value={analysisFocus} 
                  onChange={(e) => setAnalysisFocus(e.target.value as AnalysisFocus)}
                  disabled={status === AnalysisStatus.ANALYZING}
                  className="w-full bg-slate-50 border border-slate-200 py-3.5 px-4 rounded-2xl focus:ring-4 focus:ring-indigo-500/10 transition-all font-medium"
                >
                  {Object.values(AnalysisFocus).map((f) => (
                    <option key={f} value={f}>{f}</option>
                  ))}
                </select>
                <Target className="absolute right-4 top-1/2 -translate-y-1/2 w-4 h-4 text-indigo-400 pointer-events-none" />
              </div>
            </div>

            <div>
              <label className="block text-xs font-black text-slate-500 uppercase tracking-widest mb-3">Mode Simulasi</label>
              <div className="flex bg-slate-100 p-1.5 rounded-2xl">
                <button
                  onClick={() => setMode(AppMode.TEXT)}
                  disabled={status !== AnalysisStatus.IDLE}
                  className={`flex-1 flex items-center justify-center gap-2 py-2.5 text-xs font-black uppercase rounded-xl transition-all ${mode === AppMode.TEXT ? 'bg-white text-indigo-600 shadow-md' : 'text-slate-500'}`}
                >
                  <FileText className="w-4 h-4" /> Mode Teks
                </button>
                <button
                  onClick={() => setMode(AppMode.CONVERSATION)}
                  disabled={status !== AnalysisStatus.IDLE}
                  className={`flex-1 flex items-center justify-center gap-2 py-2.5 text-xs font-black uppercase rounded-xl transition-all ${mode === AppMode.CONVERSATION ? 'bg-white text-indigo-600 shadow-md' : 'text-slate-500'}`}
                >
                  <Mic className="w-4 h-4" /> Mode Suara
                </button>
              </div>
            </div>

            <div>
              <label className="block text-xs font-black text-slate-500 uppercase tracking-widest mb-3">Jumlah Pertanyaan AI</label>
              <select 
                value={questionCount} 
                onChange={(e) => setQuestionCount(Number(e.target.value))}
                disabled={status === AnalysisStatus.ANALYZING}
                className="w-full bg-slate-50 border border-slate-200 py-3.5 px-4 rounded-2xl focus:ring-4 focus:ring-indigo-500/10 transition-all font-medium"
              >
                <option value={5}>Minimal (5 Soal)</option>
                <option value={10}>Standar (10 Soal)</option>
                <option value={15}>Rekomendasi (15 Soal)</option>
                <option value={20}>Mendalam (20 Soal)</option>
                <option value={25}>Komprehensif (25 Soal)</option>
              </select>
            </div>
          </div>

          <div className="mb-8">
            <label className="block text-xs font-black text-slate-500 uppercase tracking-widest mb-3">Unggah Naskah (PDF)</label>
            <FileUpload 
              onFileSelect={handleFileSelect} 
              selectedFile={file} 
              onClear={handleReset}
              warning={structureWarning}
              isChecking={isCheckingStructure}
            />
          </div>

          {(status === AnalysisStatus.IDLE || status === AnalysisStatus.ERROR) && (
            <button
              onClick={handleStart}
              disabled={!file}
              className={`w-full py-5 rounded-2xl font-black text-sm uppercase tracking-widest text-white transition-all shadow-xl ${file ? 'bg-indigo-600 hover:bg-indigo-700' : 'bg-slate-300 cursor-not-allowed'}`}
            >
              {mode === AppMode.CONVERSATION ? 'Buka Virtual Room' : 'Analisis Naskah Sekarang'}
            </button>
          )}

          {status === AnalysisStatus.ANALYZING && (
            <div className="w-full py-5 bg-indigo-50 border-2 border-dashed border-indigo-200 rounded-2xl flex flex-col items-center justify-center gap-4 text-indigo-700 animate-pulse">
               <Loader2 className="w-8 h-8 animate-spin" />
               <span className="font-black text-xs uppercase tracking-widest">Sistem Sedang Membaca Naskah...</span>
            </div>
          )}

          {status === AnalysisStatus.ERROR && (
            <div className="mt-4 p-4 bg-red-50 border border-red-200 rounded-2xl flex items-start gap-3 text-red-700">
              <AlertCircle className="w-5 h-5 flex-shrink-0 mt-0.5" />
              <div className="text-sm font-medium">{error}</div>
            </div>
          )}
        </div>

        {status === AnalysisStatus.COMPLETE && (
          <div className="animate-fade-in-up">
            <div className="flex items-center justify-between mb-6">
               <h2 className="text-xl font-black text-slate-800 flex items-center gap-3 uppercase">
                 <BrainCircuit className="w-7 h-7 text-indigo-600" />
                 {mode === AppMode.CONVERSATION ? 'Virtual Simulation' : 'Prediksi Penguji'}
               </h2>
               <button onClick={handleReset} className="text-xs font-black uppercase tracking-widest text-slate-400 hover:text-indigo-600 bg-slate-100 px-4 py-2 rounded-xl transition-all">Selesai</button>
            </div>

            {mode === AppMode.TEXT && textResult && <TextModeResults result={textResult} />}
            {mode === AppMode.CONVERSATION && file && (
              <LiveDefenseSession 
                file={file}
                level={level}
                focus={analysisFocus}
                onEndSession={handleReset}
              />
            )}
          </div>
        )}
      </main>
    </div>
  );
};

export default App;
