
export enum StudyLevel {
  SKRIPSI = 'Skripsi (Undergraduate)',
  TESIS = 'Tesis (Masters)',
  DISERTASI = 'Disertasi (PhD)'
}

export enum AppMode {
  TEXT = 'Mode Teks (Q&A List)',
  CONVERSATION = 'Mode Suara (Simulasi Live)'
}

export enum AnalysisFocus {
  GENERAL = 'Umum (Seluruh Dokumen)',
  BAB_1 = 'Fokus BAB I (Pendahuluan)',
  BAB_2 = 'Fokus BAB II (Tinjauan Pustaka)',
  BAB_3 = 'Fokus BAB III (Metode Penelitian)',
  BAB_4 = 'Fokus BAB IV (Hasil & Pembahasan)',
  BAB_5 = 'Fokus BAB V (Simpulan & Saran)'
}

export interface QuestionAnswer {
  question: string;
  idealAnswer: string;
  category: string;
}

export interface EvaluationItem {
  id: string;
  label: string;
  weight: number;
  score: number; // 1-3
  feedback: string;
}

export interface Assessment {
  sections: {
    title: string;
    items: EvaluationItem[];
  }[];
  totalScore: number; // Scaled to 0-100
  passed: boolean;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'model';
  text: string;
  timestamp: Date;
}

export interface AnalysisResult {
  summary: string;
  questions: QuestionAnswer[];
  assessment?: Assessment; // Optional mock assessment based on formal format
}

export enum AnalysisStatus {
  IDLE = 'idle',
  PREPARING = 'preparing',
  ANALYZING = 'analyzing',
  COMPLETE = 'complete',
  ERROR = 'error'
}
