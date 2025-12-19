
import React, { useEffect, useRef, useState, useCallback } from 'react';
import { StudyLevel, ChatMessage, AnalysisFocus } from '../types';
import { getGeminiInstance, extractDocumentContext } from '../services/geminiService';
import { LiveServerMessage, Modality } from '@google/genai';
import { Mic, MicOff, StopCircle, Download, GraduationCap, Zap, Play, History, Info, ChevronRight, Volume2, ShieldAlert, RefreshCw, AlertCircle } from 'lucide-react';
import { jsPDF } from "jspdf";

interface LiveDefenseSessionProps {
  file: File;
  level: StudyLevel;
  focus?: AnalysisFocus;
  onEndSession: () => void;
}

type SessionPhase = 'intro' | 'defense';

const VOICES = [
  { id: 'Kore', label: 'Bu Ratna (Tegas & Kritis)' },
  { id: 'Aoede', label: 'Bu Sari (Kalem & Formal)' },
  { id: 'Fenrir', label: 'Prof. Gunawan (Senior Berwibawa)' },
  { id: 'Charon', label: 'Pak Joko (Logat Jawa - Medok)' },
  { id: 'Puck', label: 'Mas Andi (Dosen Muda - Cepat)' }
];

const VOICE_PERSONAS: Record<string, string> = {
  'Kore': "Bu Ratna. Karakter: Sangat tegas, disiplin waktu, sangat teliti pada metode penelitian dan konsistensi data. Tidak suka jawaban yang bertele-tele.",
  'Aoede': "Bu Sari. Karakter: Kalem namun tajam. Pertanyaannya lebih ke arah filosofis, urgensi penelitian, dan orisinalitas ide.",
  'Fenrir': "Prof. Gunawan. Karakter: Senior yang sangat dihormati. Suara berat dan tenang. Fokus pada kontribusi ilmiah (novelty) dan landasan teori yang kuat.",
  'Charon': "Pak Joko. Karakter: Ramah namun tetap formal. Sering menggunakan logat Jawa (medok) dan ungkapan seperti 'Nggih', 'Lha ini...', 'Kelihatannya...'. Fokus pada implementasi lapangan.",
  'Puck': "Mas Andi. Karakter: Dosen muda yang energik. Berbicara cukup cepat, fokus pada teknologi, alat analisis modern, dan keterbaruan rujukan."
};

const LiveDefenseSession: React.FC<LiveDefenseSessionProps> = ({ file, level, focus = AnalysisFocus.GENERAL, onEndSession }) => {
  const [isConnected, setIsConnected] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [statusText, setStatusText] = useState("Menyiapkan Ruang Sidang...");
  const [volumeLevel, setVolumeLevel] = useState(0);
  const [selectedVoice, setSelectedVoice] = useState('Kore');
  const [transcript, setTranscript] = useState<ChatMessage[]>([]);
  const [currentUserText, setCurrentUserText] = useState('');
  const [currentAiText, setCurrentAiText] = useState('');
  const [retryCount, setRetryCount] = useState(0);
  const [isRetrying, setIsRetrying] = useState(false);
  
  const [phase, setPhase] = useState<SessionPhase>('intro');

  const transcriptEndRef = useRef<HTMLDivElement>(null);
  const isMutedRef = useRef(false);
  const userTextBuffer = useRef('');
  const aiTextBuffer = useRef('');
  const audioContextRef = useRef<AudioContext | null>(null);
  const inputContextRef = useRef<AudioContext | null>(null);
  const processorRef = useRef<ScriptProcessorNode | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const nextStartTimeRef = useRef<number>(0);
  const scheduledSourcesRef = useRef<AudioBufferSourceNode[]>([]);
  const sessionPromiseRef = useRef<Promise<any> | null>(null);
  const aiRef = useRef(getGeminiInstance());
  const docContextRef = useRef<string>("");

  const downsampleBuffer = (buffer: Float32Array, inputRate: number, outputRate: number) => {
    if (outputRate === inputRate) return buffer;
    const ratio = inputRate / outputRate;
    const result = new Float32Array(Math.round(buffer.length / ratio));
    for (let i = 0; i < result.length; i++) result[i] = buffer[Math.round(i * ratio)];
    return result;
  };

  const createPcmData = (data: Float32Array) => {
    const int16 = new Int16Array(data.length);
    for (let i = 0; i < data.length; i++) {
        const s = Math.max(-1, Math.min(1, data[i]));
        int16[i] = s < 0 ? s * 0x8000 : s * 0x7FFF;
    }
    const uint8 = new Uint8Array(int16.buffer);
    let binary = '';
    for (let i = 0; i < uint8.byteLength; i++) binary += String.fromCharCode(uint8[i]);
    return { data: btoa(binary), mimeType: 'audio/pcm;rate=16000' };
  };

  const decodeAudioData = (base64String: string, ctx: AudioContext) => {
    const binaryString = atob(base64String);
    const bytes = new Uint8Array(binaryString.length);
    for (let i = 0; i < bytes.length; i++) bytes[i] = binaryString.charCodeAt(i);
    const dataInt16 = new Int16Array(bytes.buffer);
    const float32 = new Float32Array(dataInt16.length);
    for(let i=0; i<dataInt16.length; i++) float32[i] = dataInt16[i] / 32768.0;
    const buffer = ctx.createBuffer(1, float32.length, 24000);
    buffer.copyToChannel(float32, 0);
    return buffer;
  };

  const cleanup = useCallback(() => {
    if (streamRef.current) streamRef.current.getTracks().forEach(t => t.stop());
    if (processorRef.current) processorRef.current.disconnect();
    scheduledSourcesRef.current.forEach(s => { try { s.stop(); } catch(e) {} });
    if (audioContextRef.current) audioContextRef.current.close().catch(() => {});
    if (inputContextRef.current) inputContextRef.current.close().catch(() => {});
    sessionPromiseRef.current = null;
    scheduledSourcesRef.current = [];
    nextStartTimeRef.current = 0;
  }, []);

  const initSession = useCallback(async (isReconnect = false) => {
    try {
        if (!isReconnect) {
            setStatusText("Menganalisis konten naskah...");
            docContextRef.current = await extractDocumentContext(file, focus);
            setRetryCount(0);
        } else {
            setStatusText(`Menyambung kembali... (Percobaan ${retryCount + 1})`);
            setIsRetrying(true);
        }
        
        cleanup(); 
        
        const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext;
        inputContextRef.current = new AudioContextClass();
        audioContextRef.current = new AudioContextClass({ sampleRate: 24000 });
        
        streamRef.current = await navigator.mediaDevices.getUserMedia({ audio: true });

        const persona = VOICE_PERSONAS[selectedVoice];
        const levelPrompt = level === StudyLevel.DISERTASI ? "Sangat mendalam, kritis, dan menuntut kontribusi teori baru." : level === StudyLevel.TESIS ? "Mendalam, fokus pada metodologi dan analisis data." : "Kritis pada dasar penelitian dan konsistensi naskah.";

        const systemInstruction = `
            PERAN ANDA: Anda adalah ${VOICES.find(v => v.id === selectedVoice)?.label}. ${persona}
            KONTEKS NASKAH: ${docContextRef.current}
            JENJANG: ${level}. ${levelPrompt}
            FOKUS SAAT INI: ${focus}

            ATURAN PENTING KOMUNIKASI:
            1. JANGAN PERNAH MEMOTONG JAWABAN MAHASISWA. Tunggu hingga mahasiswa benar-benar selesai memberikan penjelasan (setelah jeda diam yang cukup lama) sebelum Anda merespon.
            2. JIKA MAHASISWA SEDANG BERBICARA, ANDA HANYA MENYIMAK.
            3. BERIKAN PERTANYAAN SATU PER SATU. Jangan menanyakan banyak hal sekaligus dalam satu giliran bicara.
            4. Gunakan gaya bahasa formal akademik yang sabar namun tetap kritis.

            ALUR SIDANG:
            1. AWAL: Berikan salam pembuka yang formal dan mulai tanya jawab.
            2. FASE TANYA JAWAB (PROBING): Berikan pertanyaan kritis berdasarkan naskah. Dengarkan jawaban mahasiswa sampai tuntas, lalu kejar detailnya jika perlu (active probing).
        `;

        const ai = aiRef.current;
        sessionPromiseRef.current = ai.live.connect({
            model: 'gemini-2.5-flash-native-audio-preview-09-2025',
            config: {
                responseModalities: [Modality.AUDIO],
                systemInstruction,
                speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: selectedVoice } } },
                inputAudioTranscription: {}, 
                outputAudioTranscription: {}
            },
            callbacks: {
                onopen: () => {
                    setIsConnected(true);
                    setIsRetrying(false);
                    setRetryCount(0);
                    setStatusText(phase === 'intro' ? "Terhubung ke Ruang Sidang Virtual" : "Koneksi Pulih. Lanjutkan Sidang.");
                    
                    const source = inputContextRef.current!.createMediaStreamSource(streamRef.current!);
                    const processor = inputContextRef.current!.createScriptProcessor(4096, 1, 1);
                    processorRef.current = processor;
                    processor.onaudioprocess = (e) => {
                        if (isMutedRef.current) return;
                        const data = downsampleBuffer(e.inputBuffer.getChannelData(0), inputContextRef.current!.sampleRate, 16000);
                        const rms = Math.sqrt(data.reduce((acc, val) => acc + (val * val), 0) / data.length);
                        setVolumeLevel(Math.min(rms * 8, 1));
                        sessionPromiseRef.current?.then(s => s.sendRealtimeInput({ media: createPcmData(data) }));
                    };
                    source.connect(processor); processor.connect(inputContextRef.current!.destination);
                },
                onmessage: async (msg) => {
                    // Pastikan AudioContext aktif (Chrome sering suspend otomatis)
                    if (audioContextRef.current?.state === 'suspended') {
                        await audioContextRef.current.resume();
                    }

                    if (msg.serverContent?.outputTranscription?.text) {
                        aiTextBuffer.current += msg.serverContent.outputTranscription.text;
                        setCurrentAiText(aiTextBuffer.current);
                    }
                    if (msg.serverContent?.inputTranscription?.text) {
                        userTextBuffer.current += msg.serverContent.inputTranscription.text;
                        setCurrentUserText(userTextBuffer.current);
                    }

                    // Handle Interruption Signal dari Server
                    if (msg.serverContent?.interrupted) {
                        scheduledSourcesRef.current.forEach(s => { try { s.stop(); } catch(e) {} });
                        scheduledSourcesRef.current = [];
                        nextStartTimeRef.current = 0;
                    }

                    if (msg.serverContent?.turnComplete) {
                        const newUserMsg = userTextBuffer.current ? { id: 'u-' + Date.now(), role: 'user' as const, text: userTextBuffer.current, timestamp: new Date() } : null;
                        const newAiMsg = aiTextBuffer.current ? { id: 'm-' + Date.now(), role: 'model' as const, text: aiTextBuffer.current, timestamp: new Date() } : null;
                        
                        setTranscript(prev => [
                            ...prev,
                            ...(newUserMsg ? [newUserMsg] : []),
                            ...(newAiMsg ? [newAiMsg] : [])
                        ]);
                        userTextBuffer.current = ''; aiTextBuffer.current = '';
                        setCurrentUserText(''); setCurrentAiText('');
                    }

                    const base64 = msg.serverContent?.modelTurn?.parts?.[0]?.inlineData?.data;
                    if (base64 && audioContextRef.current) {
                        const buffer = decodeAudioData(base64, audioContextRef.current);
                        const source = audioContextRef.current.createBufferSource();
                        source.buffer = buffer; 
                        
                        // Output node untuk kontrol volume atau efek jika perlu di masa depan
                        const gainNode = audioContextRef.current.createGain();
                        source.connect(gainNode);
                        gainNode.connect(audioContextRef.current.destination);

                        const now = audioContextRef.current.currentTime;
                        // Jika nextStartTime sudah basi (lebih kecil dari now), reset ke now
                        if (nextStartTimeRef.current < now) {
                            nextStartTimeRef.current = now;
                        }

                        source.start(nextStartTimeRef.current);
                        nextStartTimeRef.current += buffer.duration;
                        scheduledSourcesRef.current.push(source);

                        source.onended = () => {
                            scheduledSourcesRef.current = scheduledSourcesRef.current.filter(s => s !== source);
                        };
                    }
                },
                onerror: (e) => {
                    console.error("Session Error:", e);
                    handleConnectionDrop();
                },
                onclose: (e) => {
                    console.log("Session Closed:", e);
                    if (!isRetrying) handleConnectionDrop();
                }
            }
        });
    } catch (err: any) { 
        setStatusText("Error: " + err.message);
        setIsRetrying(false);
    }
  }, [file, level, focus, selectedVoice, cleanup, phase, retryCount, isRetrying]);

  const handleConnectionDrop = useCallback(() => {
    setIsConnected(false);
    if (retryCount < 3) {
        setStatusText(`Koneksi terputus. Menyambung kembali...`);
        setIsRetrying(true);
        setTimeout(() => {
            setRetryCount(prev => prev + 1);
            initSession(true);
        }, (retryCount + 1) * 1500);
    } else {
        setStatusText("Gagal menyambung. Mohon klik Reconnect.");
        setIsRetrying(false);
    }
  }, [retryCount, initSession]);

  const startDefense = useCallback(() => {
    setPhase('defense');
    setStatusText("Sesi Tanya Jawab Aktif");
    sessionPromiseRef.current?.then(s => {
      s.sendRealtimeInput({
        media: {
          data: btoa("Mahasiswa sudah siap untuk diuji. Silakan berikan salam pembuka dan langsung berikan pertanyaan kritis pertama Anda berdasarkan naskah yang diunggah."),
          mimeType: 'text/plain'
        }
      });
    });
  }, []);

  const handleDownloadTranscript = () => {
    const doc = new jsPDF();
    const pageWidth = doc.internal.pageSize.getWidth();
    const margin = 20;
    const maxLineWidth = pageWidth - margin * 2;
    let yPos = 20;

    doc.setFillColor(30, 41, 59);
    doc.rect(0, 0, pageWidth, 40, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFontSize(16); doc.setFont("helvetica", "bold");
    doc.text("TRANSKRIP SIMULASI SIDANG LISAN", pageWidth / 2, 20, { align: 'center' });
    doc.setFontSize(10); doc.setFont("helvetica", "normal");
    doc.text("Politeknik Kesehatan Kemenkes Surakarta - Academic Assistant", pageWidth / 2, 30, { align: 'center' });
    
    yPos = 55;
    doc.setTextColor(30, 41, 59);
    doc.setFontSize(10); doc.setFont("helvetica", "bold");
    doc.text("INFORMASI SIDANG:", margin, yPos);
    yPos += 8;
    
    doc.setFont("helvetica", "normal"); doc.setFontSize(9);
    const metaInfo = [
        `Naskah: ${file.name}`,
        `Jenjang: ${level}`,
        `Fokus: ${focus}`,
        `Penguji: ${VOICES.find(v => v.id === selectedVoice)?.label || "-"}`,
        `Waktu Sesi: ${new Date().toLocaleString('id-ID')}`
    ];
    
    metaInfo.forEach(text => {
        doc.text(text, margin + 5, yPos);
        yPos += 5;
    });

    yPos += 10;
    doc.setDrawColor(203, 213, 225);
    doc.line(margin, yPos, pageWidth - margin, yPos);
    yPos += 12;

    doc.setFont("helvetica", "bold"); doc.setFontSize(11);
    doc.text("DOKUMENTASI PERCAKAPAN:", margin, yPos);
    yPos += 10;

    transcript.forEach((msg) => {
        const isUser = msg.role === 'user';
        const roleLabel = isUser ? 'MAHASISWA' : 'DOSEN PENGUJI';
        const timestamp = msg.timestamp.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
        
        const lines = doc.splitTextToSize(msg.text, maxLineWidth - 10);
        const entryHeight = (lines.length * 5) + 15;

        if (yPos + entryHeight > 280) { doc.addPage(); yPos = 20; }
        
        doc.setFillColor(isUser ? 248 : 255, isUser ? 250 : 255, isUser ? 252 : 255);
        doc.rect(margin, yPos - 5, maxLineWidth, entryHeight - 3, 'F');
        doc.setDrawColor(226, 232, 240);
        doc.rect(margin, yPos - 5, maxLineWidth, entryHeight - 3, 'S');

        doc.setFont("helvetica", "bold"); doc.setFontSize(8);
        doc.setTextColor(isUser ? 67 : 100, isUser ? 56 : 116, isUser ? 202 : 139);
        doc.text(`[${timestamp}] ${roleLabel}`, margin + 3, yPos);
        
        yPos += 6;
        doc.setFont("helvetica", "normal"); doc.setFontSize(10);
        doc.setTextColor(30, 41, 59);
        doc.text(lines, margin + 5, yPos);
        yPos += lines.length * 5 + 12;
    });

    doc.save(`Transkrip_Simulasi_${Date.now()}.pdf`);
  };

  useEffect(() => {
    initSession();
    return cleanup;
  }, [selectedVoice]);

  useEffect(() => {
    if (transcriptEndRef.current) transcriptEndRef.current.scrollIntoView({ behavior: 'smooth' });
  }, [transcript, currentUserText, currentAiText]);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 h-[720px] animate-fade-in relative">
      {/* Simulation Dashboard */}
      <div className="lg:col-span-2 bg-slate-900 rounded-3xl p-8 flex flex-col justify-between relative overflow-hidden shadow-2xl border border-slate-800">
        
        {/* Dynamic Background Effect */}
        <div className="absolute inset-0 pointer-events-none opacity-20">
            <div className={`absolute top-0 left-0 w-full h-full bg-gradient-to-b from-indigo-500/10 to-transparent transition-opacity duration-1000 ${volumeLevel > 0.1 ? 'opacity-100' : 'opacity-0'}`}></div>
            <div className="absolute -bottom-40 -left-40 w-80 h-80 bg-blue-500/20 rounded-full blur-[100px] animate-pulse"></div>
            <div className="absolute -top-40 -right-40 w-80 h-80 bg-indigo-500/20 rounded-full blur-[100px] animate-pulse delay-1000"></div>
        </div>

        <div className="relative z-10 flex justify-between items-start">
            <div className={`flex items-center gap-4 ${isRetrying ? 'bg-yellow-500/10 border-yellow-500/30' : 'bg-slate-800/50 border-slate-700/50'} backdrop-blur-md px-4 py-3 rounded-2xl border transition-colors`}>
                <div className={`w-3 h-3 rounded-full ${isRetrying ? 'bg-yellow-500 animate-spin' : isConnected ? 'bg-green-500 animate-pulse shadow-[0_0_8px_rgba(34,197,94,0.6)]' : 'bg-red-500 shadow-[0_0_8px_rgba(239,68,68,0.6)]'}`}></div>
                <div>
                    <span className="text-white font-black text-[10px] uppercase tracking-widest block leading-none mb-1">
                        {isRetrying ? 'Sedang Memperbaiki Koneksi' : phase === 'intro' ? 'Persiapan Sesi' : 'Tahap Tanya Jawab'}
                    </span>
                    <span className={`text-[10px] font-medium leading-none ${isRetrying ? 'text-yellow-400' : 'text-slate-400'}`}>{statusText}</span>
                </div>
            </div>
            
            <div className="flex flex-col gap-3 items-end">
                <div className="group relative">
                    <select 
                        value={selectedVoice} 
                        onChange={(e) => setSelectedVoice(e.target.value)} 
                        disabled={phase !== 'intro' || isRetrying}
                        className="bg-slate-800 text-white text-[10px] font-black uppercase py-2.5 px-4 rounded-xl border border-slate-700 outline-none hover:border-indigo-500 transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed appearance-none pr-10"
                    >
                        {VOICES.map(v => <option key={v.id} value={v.id}>{v.label}</option>)}
                    </select>
                    <Volume2 className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500 pointer-events-none" />
                </div>
                {!isConnected && !isRetrying && retryCount >= 3 && (
                    <button 
                        onClick={() => initSession(true)}
                        className="flex items-center gap-2 bg-indigo-600 hover:bg-indigo-700 text-white text-[10px] font-bold px-3 py-1.5 rounded-lg transition-all"
                    >
                        <RefreshCw className="w-3 h-3" /> Reconnect
                    </button>
                )}
            </div>
        </div>

        {/* Examiner Avatar & Interaction Area */}
        <div className="relative z-10 flex flex-col items-center py-12">
            <div className="relative">
                <div 
                    className={`w-44 h-44 bg-slate-800 rounded-full border-4 flex items-center justify-center relative transition-all duration-300 shadow-2xl ${isRetrying ? 'border-yellow-500/50 grayscale opacity-50' : isConnected ? 'border-slate-700 scale-100' : 'border-red-500/30'}`} 
                    style={{ transform: `scale(${1 + volumeLevel * 0.15})` }}
                >
                    <GraduationCap className={`w-20 h-20 ${isConnected ? 'text-indigo-400' : 'text-slate-600'}`} />
                    
                    {isConnected && volumeLevel > 0.05 && (
                        <div className="absolute inset-0 rounded-full border-4 border-indigo-500/30 animate-ping"></div>
                    )}
                </div>
                
                <div className="absolute -bottom-2 -right-2 bg-indigo-600 text-white p-2 rounded-xl shadow-lg border-2 border-slate-900">
                    {isRetrying ? <RefreshCw className="w-5 h-5 animate-spin" /> : <Zap className="w-5 h-5 fill-white" />}
                </div>
            </div>

            <div className="mt-8 text-center">
                <div className="flex items-center justify-center gap-2 mb-2">
                    <span className="h-[2px] w-8 bg-indigo-500/30"></span>
                    <span className="text-[10px] text-indigo-400 font-black uppercase tracking-[0.3em]">Penguji Utama</span>
                    <span className="h-[2px] w-8 bg-indigo-500/30"></span>
                </div>
                <h2 className="text-4xl font-black text-white tracking-tight">{VOICES.find(v => v.id === selectedVoice)?.label || "Dosen Penguji"}</h2>
                <div className="flex items-center justify-center gap-2 mt-2">
                    <span className="px-3 py-1 bg-slate-800 rounded-full text-[9px] text-slate-400 font-bold border border-slate-700 uppercase tracking-widest">Poltekkes Kemenkes Surakarta</span>
                </div>
            </div>
        </div>

        {/* Control Center */}
        <div className="relative z-10 flex flex-col items-center gap-8">
            <div className="flex flex-wrap justify-center gap-5">
                {phase === 'intro' && (
                    <button 
                        onClick={startDefense} 
                        disabled={!isConnected || isRetrying}
                        className="group relative px-10 py-5 bg-indigo-600 hover:bg-indigo-700 disabled:bg-slate-700 disabled:cursor-not-allowed text-white rounded-2xl font-black uppercase tracking-widest text-sm transition-all shadow-xl flex items-center gap-3 overflow-hidden"
                    >
                        <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/10 to-transparent -translate-x-full group-hover:translate-x-full transition-transform duration-700"></div>
                        <Play className="w-5 h-5 fill-white" /> Mulai Sidang
                    </button>
                )}

                <button 
                    onClick={() => { isMutedRef.current = !isMutedRef.current; setIsMuted(isMutedRef.current); }} 
                    disabled={isRetrying}
                    className={`p-5 rounded-2xl transition-all shadow-xl group ${isMuted ? 'bg-red-500 hover:bg-red-600 ring-4 ring-red-500/20' : 'bg-slate-700 hover:bg-slate-600 border border-slate-600'} disabled:opacity-30`}
                >
                    {isMuted ? <MicOff className="w-7 h-7 text-white" /> : <Mic className="w-7 h-7 text-white group-active:scale-90 transition-transform" />}
                </button>
                
                <button 
                    onClick={() => { cleanup(); onEndSession(); }} 
                    className="px-10 py-5 bg-slate-800 hover:bg-red-600 text-slate-300 hover:text-white rounded-2xl font-black uppercase tracking-widest text-sm transition-all shadow-xl border border-slate-700 hover:border-red-500 flex items-center gap-3"
                >
                    <StopCircle className="w-5 h-5" /> Tutup Ruang
                </button>
            </div>

            <div className="flex items-center gap-3 px-6 py-3 bg-slate-800/30 rounded-full border border-slate-700/50">
                <div className="flex gap-1">
                    {[1,2,3,4,5].map(i => (
                        <div key={i} className={`w-1 h-4 rounded-full transition-all duration-75 ${volumeLevel > (i/10) ? 'bg-indigo-400' : 'bg-slate-700'}`} style={{ height: `${8 + (i * 2)}px` }}></div>
                    ))}
                </div>
                <p className="text-slate-500 text-[10px] font-black uppercase tracking-widest animate-pulse">
                    {isMuted ? "Mikrofon Dinonaktifkan" : isRetrying ? "Sinkronisasi Audio..." : isConnected ? "Vocal Input Active" : "Waiting Link..."}
                </p>
            </div>
        </div>
      </div>

      {/* Real-time Transcription Log */}
      <div className="lg:col-span-1 bg-white rounded-3xl border border-slate-200 flex flex-col shadow-2xl overflow-hidden h-full">
         <div className="p-6 bg-slate-50 border-b border-slate-200 flex justify-between items-center shadow-sm">
             <div className="flex items-center gap-3 text-indigo-700">
                <History className="w-6 h-6" />
                <h3 className="font-black text-slate-800 text-sm uppercase tracking-tight">Transkrip Sesi</h3>
             </div>
             <button 
                onClick={handleDownloadTranscript} 
                disabled={transcript.length === 0} 
                className="p-3 text-slate-500 hover:text-indigo-600 hover:bg-indigo-50 rounded-2xl transition-all border border-transparent hover:border-indigo-100 disabled:opacity-30 disabled:cursor-not-allowed group"
                title="Download PDF"
             >
                <Download className="w-5 h-5 group-hover:scale-110 transition-transform" />
             </button>
         </div>
         
         <div className="flex-1 overflow-y-auto p-6 space-y-6 bg-slate-50/20 scrollbar-hide">
             {isRetrying && (
                <div className="bg-yellow-50 border border-yellow-100 p-4 rounded-2xl flex items-center gap-3 animate-pulse">
                    <AlertCircle className="w-5 h-5 text-yellow-600" />
                    <p className="text-[11px] text-yellow-800 font-bold uppercase tracking-tight">Menyesuaikan sinyal audio...</p>
                </div>
             )}

             {transcript.length === 0 && !currentAiText && !currentUserText && (
                 <div className="h-full flex flex-col items-center justify-center text-center p-8 space-y-6">
                     <div className="w-20 h-20 bg-slate-100 rounded-[2rem] flex items-center justify-center shadow-inner">
                        <ShieldAlert className="w-10 h-10 text-slate-300" />
                     </div>
                     <div className="space-y-2">
                        <p className="text-slate-800 font-black text-sm uppercase tracking-tight">Menunggu Interaksi</p>
                        <p className="text-slate-400 text-xs leading-relaxed font-medium italic">
                          Mulai sidang untuk melihat transkrip otomatis percakapan Anda dengan penguji.
                        </p>
                     </div>
                 </div>
             )}
             
             {transcript.map((msg) => (
                 <div key={msg.id} className={`flex flex-col ${msg.role === 'user' ? 'items-end' : 'items-start'} animate-fade-in-up`}>
                     <span className={`text-[9px] font-black mb-1.5 uppercase tracking-widest ${msg.role === 'user' ? 'text-indigo-600' : 'text-slate-400'}`}>
                        {msg.role === 'user' ? 'Anda (Mahasiswa)' : 'Dosen Penguji'}
                     </span>
                     <div className={`p-4 rounded-2xl max-w-[92%] shadow-sm text-sm leading-relaxed ${
                        msg.role === 'user' 
                            ? 'bg-indigo-600 text-white rounded-tr-none' 
                            : 'bg-white text-slate-800 border border-slate-200 rounded-tl-none font-medium'
                     }`}>
                        {msg.text}
                     </div>
                 </div>
             ))}
             
             {currentUserText && (
                <div className="flex flex-col items-end opacity-60 scale-95 origin-right">
                     <span className="text-[9px] font-black text-indigo-400 mb-1.5 uppercase tracking-widest animate-pulse">Sedang Berbicara...</span>
                     <div className="p-4 rounded-2xl max-w-[92%] bg-indigo-50 text-indigo-800 text-sm border border-indigo-100 italic shadow-sm">
                        {currentUserText}
                     </div>
                </div>
             )}
             
             {currentAiText && (
                <div className="flex flex-col items-start opacity-60 scale-95 origin-left">
                     <span className="text-[9px] font-black text-slate-400 mb-1.5 uppercase tracking-widest animate-pulse">Dosen Merespon...</span>
                     <div className="p-4 rounded-2xl max-w-[92%] bg-white border border-slate-200 text-slate-500 text-sm italic shadow-sm">
                        {currentAiText}
                     </div>
                </div>
             )}
             <div ref={transcriptEndRef} />
         </div>

         <div className="p-6 bg-slate-50 border-t border-slate-100 flex items-center justify-between font-black text-[10px] text-slate-400 tracking-widest">
            <div className="flex items-center gap-2">
                <div className={`w-2 h-2 rounded-full ${isConnected ? 'bg-indigo-500 animate-pulse' : 'bg-red-500'}`}></div>
                VOICE SYNC ACTIVE
            </div>
            <span>V1.0 POLTEKKES</span>
         </div>
      </div>
    </div>
  );
};

export default LiveDefenseSession;
