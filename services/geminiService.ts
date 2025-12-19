
import { GoogleGenAI, Type } from "@google/genai";
import { StudyLevel, QuestionAnswer, AnalysisResult, AnalysisFocus } from "../types";

const getAiClient = () => {
  const apiKey = process.env.API_KEY;
  if (!apiKey) throw new Error("API Key tidak ditemukan.");
  return new GoogleGenAI({ apiKey });
};

export const fileToGenerativePart = async (file: File) => {
  const base64Encoded = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => resolve((reader.result as string).split(',')[1]);
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
  return { inlineData: { data: base64Encoded, mimeType: file.type } };
};

export const checkDocumentCompleteness = async (file: File): Promise<boolean> => {
  const filePart = await fileToGenerativePart(file);
  const ai = getAiClient();
  const prompt = `Periksa apakah dokumen ini mengandung BAB V (Kesimpulan). Output JSON: { "hasBab5": boolean }`;

  try {
    const response = await ai.models.generateContent({
      model: 'gemini-3-flash-preview',
      contents: { parts: [filePart, { text: prompt }] },
      config: { responseMimeType: 'application/json' }
    });
    return JSON.parse(response.text || "{}").hasBab5 ?? true;
  } catch (e) { return true; }
};

export const analyzeDocumentForQuestions = async (
  file: File,
  level: StudyLevel,
  questionCount: number,
  focus: AnalysisFocus = AnalysisFocus.GENERAL
): Promise<AnalysisResult> => {
  const filePart = await fileToGenerativePart(file);
  const ai = getAiClient();

  let focusInstruction = "";
  switch(focus) {
    case AnalysisFocus.BAB_1:
        focusInstruction = "PENTING: Fokuskan pertanyaan HANYA pada BAB I (Pendahuluan). Uji ketajaman Latar Belakang, Rumusan Masalah, Tujuan, dan Manfaat Penelitian.";
        break;
    case AnalysisFocus.BAB_2:
        focusInstruction = "PENTING: Fokuskan pertanyaan HANYA pada BAB II (Tinjauan Pustaka). Uji kedalaman teori, kerangka berpikir, dan relevansi rujukan yang digunakan.";
        break;
    case AnalysisFocus.BAB_3:
        focusInstruction = "PENTING: Fokuskan pertanyaan HANYA pada BAB III (Metode Penelitian). Uji validitas desain, populasi/sampel, instrumen, dan teknik analisis data.";
        break;
    case AnalysisFocus.BAB_4:
        focusInstruction = "PENTING: Fokuskan pertanyaan HANYA pada BAB IV (Hasil & Pembahasan). Uji interpretasi data, ketajaman pembahasan, dan sinkronisasi hasil dengan teori di BAB II.";
        break;
    case AnalysisFocus.BAB_5:
        focusInstruction = "PENTING: Fokuskan pertanyaan HANYA pada BAB V (Simpulan & Saran). Uji apakah simpulan menjawab tujuan dan apakah saran bersifat aplikatif/spesifik.";
        break;
    default:
        focusInstruction = "Berikan pertanyaan komprehensif yang mencakup seluruh bagian dokumen dari BAB I hingga BAB V secara proporsional.";
  }

  const prompt = `
    Anda adalah Dosen Penguji Senior di Politeknik Kesehatan Surakarta.
    TUGAS: Analisis dokumen ini dan berikan prediksi pertanyaan serta evaluasi mendalam.

    ${focusInstruction}

    KRITERIA PENILAIAN RESMI:
    A. PRESENTASI (Bobot: Waktu=1, Penguasaan=5, AVA=2)
    B. TATA CARA PENULISAN (Bobot: Alinea/Bab=2, Bahasa=3, Halaman=2, Heading=2, Lampiran=2)
    C. PENDAHULUAN & TINJAUAN TEORI (Bobot: Masalah=7, Tinjauan Pustaka=5, Rujukan/Sitasi=4, Hipotesis=5)
    D. METODE PENELITIAN (Bobot: Desain/Variabel/Analisa=6, Kesesuaian Variabel=6)
    E. PEMBAHASAN (Bobot: Ketajaman Hasil=10, Argumentasi Referensi=8, Menjawab what/why/how=4)
    F. SIMPULAN DAN SARAN (Bobot: Kesesuaian Hasil=7, Spesifisitas Saran=4)
    G. RESPONSI (Bobot: Ketepatan Menjawab=10, Sikap=5)

    INSTRUKSI OUTPUT:
    1. Berikan ringkasan kritis dari dokumen (fokus pada area terpilih).
    2. Buat ${questionCount} pertanyaan kritis yang paling mungkin ditanyakan penguji sesuai fokus tersebut.
    3. Lakukan penilaian "Mock" (Simulasi) pada seluruh poin penilaian di atas.
    4. Skor: 1 (Kurang), 2 (Cukup), 3 (Baik).

    OUTPUT JSON:
    {
      "summary": "...",
      "questions": [{"question": "...", "idealAnswer": "...", "category": "..."}],
      "assessment": {
        "sections": [
            { "title": "B. TATA CARA PENULISAN", "items": [...] },
            { "title": "C. PENDAHULUAN & TINJAUAN TEORI", "items": [...] },
            { "title": "D. METODE PENELITIAN", "items": [...] },
            { "title": "E. PEMBAHASAN", "items": [...] },
            { "title": "F. SIMPULAN DAN SARAN", "items": [...] }
        ],
        "totalScore": 0-100,
        "passed": boolean
      }
    }
  `;

  try {
    const response = await ai.models.generateContent({
      model: 'gemini-3-pro-preview',
      contents: { parts: [filePart, { text: prompt }] },
      config: { responseMimeType: 'application/json' }
    });
    return JSON.parse(response.text.trim());
  } catch (e: any) {
    throw new Error(e.message || "Gagal menganalisis dokumen.");
  }
};

export const extractDocumentContext = async (file: File, focus: AnalysisFocus = AnalysisFocus.GENERAL): Promise<string> => {
  const filePart = await fileToGenerativePart(file);
  const ai = getAiClient();
  
  let focusPrompt = "";
  switch(focus) {
    case AnalysisFocus.BAB_1: focusPrompt = "Ekstrak detail BAB I: Latar belakang, Rumusan, dan Tujuan."; break;
    case AnalysisFocus.BAB_2: focusPrompt = "Ekstrak detail BAB II: Teori utama dan Kerangka Konsep."; break;
    case AnalysisFocus.BAB_3: focusPrompt = "Ekstrak detail BAB III: Desain, Sampel, dan Analisis data."; break;
    case AnalysisFocus.BAB_4: focusPrompt = "Ekstrak detail BAB IV: Temuan data utama dan cara pembahasannya."; break;
    case AnalysisFocus.BAB_5: focusPrompt = "Ekstrak detail BAB V: Simpulan akhir dan saran yang diajukan."; break;
    default: focusPrompt = "Ekstrak inti sari seluruh dokumen secara komprehensif.";
  }

  const prompt = `Ekstrak inti sari dokumen ini untuk instruksi simulasi sidang lisan. ${focusPrompt}`;
  
  const response = await ai.models.generateContent({
    model: 'gemini-3-flash-preview',
    contents: { parts: [filePart, { text: prompt }] }
  });
  return response.text || "";
};

export const getGeminiInstance = () => getAiClient();
