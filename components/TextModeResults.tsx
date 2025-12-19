
import React, { useState } from 'react';
import { AnalysisResult, QuestionAnswer } from '../types';
import { ChevronDown, ChevronUp, BookOpen, CheckCircle, AlertCircle, Download, ClipboardCheck, BarChart3 } from 'lucide-react';
import { jsPDF } from "jspdf";

interface TextModeResultsProps {
  result: AnalysisResult;
}

const QuestionCard: React.FC<{ item: QuestionAnswer; index: number }> = ({ item, index }) => {
  const [isOpen, setIsOpen] = useState(false);
  return (
    <div className="border border-slate-200 rounded-lg bg-white overflow-hidden mb-3 shadow-sm hover:shadow-md transition-shadow">
      <button onClick={() => setIsOpen(!isOpen)} className="w-full px-4 py-4 flex items-start text-left justify-between bg-white hover:bg-slate-50 transition-colors">
        <div className="flex gap-3">
          <span className="flex-shrink-0 flex items-center justify-center w-6 h-6 rounded-full bg-indigo-100 text-indigo-700 text-xs font-bold mt-0.5">{index + 1}</span>
          <div>
            <h3 className="font-medium text-slate-800">{item.question}</h3>
            <span className="inline-block mt-1 text-xs font-semibold px-2 py-0.5 rounded bg-slate-100 text-slate-500 border border-slate-200">{item.category}</span>
          </div>
        </div>
        {isOpen ? <ChevronUp className="w-5 h-5 text-slate-400" /> : <ChevronDown className="w-5 h-5 text-slate-400" />}
      </button>
      {isOpen && (
        <div className="px-4 pb-4 pt-2 bg-slate-50 border-t border-slate-100">
          <div className="flex gap-2">
            <CheckCircle className="w-5 h-5 text-green-600 flex-shrink-0 mt-0.5" />
            <div>
              <p className="text-xs font-bold text-green-700 uppercase mb-1">Jawaban Ideal / Poin Kunci</p>
              <p className="text-sm text-slate-700 leading-relaxed whitespace-pre-line">{item.idealAnswer}</p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

const AssessmentTable: React.FC<{ assessment: AnalysisResult['assessment'] }> = ({ assessment }) => {
  if (!assessment) return null;
  return (
    <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-sm">
      <div className="bg-slate-50 p-4 border-b border-slate-200 flex justify-between items-center">
        <h3 className="font-bold text-slate-800">Review Kualitas Dokumen (Format Poltekkes Surakarta)</h3>
        <div className="flex items-center gap-3">
            <span className={`px-3 py-1 rounded-full text-xs font-bold ${assessment.passed ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700'}`}>
                {assessment.passed ? 'PROYEKSI LULUS' : 'PROYEKSI TIDAK LULUS'}
            </span>
            <span className="text-lg font-bold text-indigo-600">{assessment.totalScore.toFixed(1)}</span>
        </div>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-sm text-left">
          <thead className="bg-slate-50 text-slate-500 font-medium">
            <tr>
              <th className="px-4 py-3">Item Penilaian</th>
              <th className="px-4 py-3 text-center">Bobot</th>
              <th className="px-4 py-3 text-center">Skor (1-3)</th>
              <th className="px-4 py-3">Feedback AI</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {assessment.sections.map((section, sIdx) => (
              <React.Fragment key={sIdx}>
                <tr className="bg-slate-50/50">
                  <td colSpan={4} className="px-4 py-2 font-bold text-indigo-700 bg-indigo-50/30">{section.title}</td>
                </tr>
                {section.items.map((item, iIdx) => (
                  <tr key={iIdx} className="hover:bg-slate-50/30 transition-colors">
                    <td className="px-4 py-3 text-slate-700">{item.label}</td>
                    <td className="px-4 py-3 text-center font-medium text-slate-500">{item.weight}</td>
                    <td className="px-4 py-3 text-center">
                      <span className={`px-2 py-1 rounded text-xs font-bold ${item.score === 3 ? 'bg-green-100 text-green-700' : item.score === 2 ? 'bg-yellow-100 text-yellow-700' : 'bg-red-100 text-red-700'}`}>
                        {item.score}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-slate-500 text-xs italic">{item.feedback}</td>
                  </tr>
                ))}
              </React.Fragment>
            ))}
          </tbody>
        </table>
      </div>
      <div className="p-4 bg-slate-50 border-t border-slate-200 text-xs text-slate-500">
        * Skor: 1 (Kurang), 2 (Cukup), 3 (Baik). Kelulusan minimal 75.
      </div>
    </div>
  );
};

const TextModeResults: React.FC<TextModeResultsProps> = ({ result }) => {
  const [activeTab, setActiveTab] = useState<'questions' | 'assessment'>('questions');

  const handleDownloadPDF = () => {
    const doc = new jsPDF();
    const pageWidth = doc.internal.pageSize.getWidth();
    const margin = 20;
    const maxLineWidth = pageWidth - margin * 2;
    let yPos = 20;

    // --- PAGE 1: HEADER & SUMMARY ---
    doc.setFontSize(18); doc.setFont("helvetica", "bold");
    doc.setTextColor(30, 41, 59); // Slate-800
    doc.text("LAPORAN ANALISIS SIDANG AKADEMIK", pageWidth / 2, yPos, { align: 'center' });
    yPos += 10;
    
    doc.setFontSize(10); doc.setFont("helvetica", "normal");
    doc.setTextColor(100, 116, 139); // Slate-500
    doc.text("Politeknik Kesehatan Kemenkes Surakarta", pageWidth / 2, yPos, { align: 'center' });
    yPos += 5;
    doc.text(`Dicetak pada: ${new Date().toLocaleString('id-ID')}`, pageWidth / 2, yPos, { align: 'center' });
    yPos += 15;

    // Summary Section
    doc.setFillColor(241, 245, 249); // Slate-100
    doc.rect(margin, yPos, maxLineWidth, 10, 'F');
    doc.setFont("helvetica", "bold"); doc.setFontSize(11);
    doc.setTextColor(15, 23, 42);
    doc.text("RINGKASAN EKSEKUTIF", margin + 5, yPos + 7);
    yPos += 15;

    doc.setFont("helvetica", "normal"); doc.setFontSize(10);
    doc.setTextColor(51, 65, 85);
    const summaryLines = doc.splitTextToSize(result.summary, maxLineWidth);
    doc.text(summaryLines, margin, yPos);
    yPos += (summaryLines.length * 5) + 15;

    // --- ASSESSMENT RESULTS ---
    if (result.assessment) {
        if (yPos > 240) { doc.addPage(); yPos = 20; }
        
        doc.setFillColor(238, 242, 255); // Indigo-50
        doc.rect(margin, yPos, maxLineWidth, 12, 'F');
        doc.setFont("helvetica", "bold"); doc.setFontSize(11);
        doc.setTextColor(67, 56, 202); // Indigo-700
        doc.text("EVALUASI KUALITAS NASKAH", margin + 5, yPos + 8);
        yPos += 20;

        doc.setFontSize(10); doc.setTextColor(30, 41, 59);
        doc.text(`Proyeksi Skor Akhir: ${result.assessment.totalScore.toFixed(1)} / 100`, margin, yPos);
        
        const statusText = result.assessment.passed ? 'STATUS: LAYAK SIDANG' : 'STATUS: PERLU PERBAIKAN';
        if (result.assessment.passed) {
          doc.setTextColor(21, 128, 61); // Green-700
        } else {
          doc.setTextColor(185, 28, 28); // Red-700
        }
        doc.text(statusText, margin + 90, yPos);
        
        yPos += 10;
        doc.setDrawColor(226, 232, 240); // Slate-200
        doc.line(margin, yPos, pageWidth - margin, yPos);
        yPos += 10;

        result.assessment.sections.forEach(sec => {
            if (yPos > 260) { doc.addPage(); yPos = 20; }
            
            doc.setFont("helvetica", "bold"); doc.setFontSize(10);
            doc.setTextColor(30, 41, 59);
            doc.text(sec.title, margin, yPos);
            yPos += 8;

            sec.items.forEach(it => {
                const labelLines = doc.splitTextToSize(it.label, 80);
                const feedbackLines = doc.splitTextToSize(it.feedback || "-", 60);
                const rowHeight = Math.max(labelLines.length, feedbackLines.length) * 5 + 4;

                if (yPos + rowHeight > 275) { doc.addPage(); yPos = 20; }
                
                doc.setFont("helvetica", "normal"); doc.setFontSize(9);
                doc.setTextColor(51, 65, 85);
                doc.text(labelLines, margin, yPos);
                
                doc.setFont("helvetica", "bold");
                doc.text(it.score.toString(), margin + 90, yPos);
                
                doc.setFont("helvetica", "italic"); doc.setFontSize(8);
                doc.setTextColor(100, 116, 139);
                doc.text(feedbackLines, margin + 110, yPos);
                
                yPos += rowHeight;
                doc.setDrawColor(241, 245, 249);
                doc.line(margin, yPos - 2, pageWidth - margin, yPos - 2);
            });
            yPos += 5;
        });
    }

    // --- QUESTIONS SECTION ---
    doc.addPage();
    yPos = 20;
    doc.setFillColor(79, 70, 229); // Indigo-600
    doc.rect(0, yPos - 10, pageWidth, 20, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFontSize(12); doc.setFont("helvetica", "bold");
    doc.text("DAFTAR PREDIKSI PERTANYAAN PENGUJI", pageWidth / 2, yPos + 3, { align: 'center' });
    yPos += 25;

    result.questions.forEach((item, index) => {
        const qLines = doc.splitTextToSize(`${index + 1}. ${item.question}`, maxLineWidth - 10);
        const aLines = doc.splitTextToSize(`Rekomendasi Jawaban: ${item.idealAnswer}`, maxLineWidth - 15);
        const blockHeight = (qLines.length * 5) + (aLines.length * 5) + 20;

        if (yPos + blockHeight > 275) { doc.addPage(); yPos = 20; }
        
        // Question Box
        doc.setFillColor(248, 250, 252);
        doc.rect(margin, yPos - 5, maxLineWidth, qLines.length * 5 + 6, 'F');
        doc.setFont("helvetica", "bold"); doc.setFontSize(10);
        doc.setTextColor(30, 41, 59);
        doc.text(qLines, margin + 3, yPos);
        yPos += qLines.length * 5 + 5;
        
        // Answer
        doc.setFont("helvetica", "normal"); doc.setFontSize(9);
        doc.setTextColor(71, 85, 105);
        doc.text(aLines, margin + 5, yPos + 2);
        yPos += aLines.length * 5 + 12;
    });

    // Footer on last page
    doc.setFontSize(8);
    doc.setTextColor(148, 163, 184);
    doc.text("Simulasi Sidang Akademik - AI Assistant Surakarta", pageWidth / 2, 285, { align: 'center' });

    doc.save(`Laporan_Sidang_${new Date().getTime()}.pdf`);
  };

  return (
    <div className="space-y-6 animate-fade-in-up">
      <div className="bg-indigo-50 border-l-4 border-indigo-500 p-4 rounded-r-lg">
        <div className="flex items-center gap-2 mb-2">
          <BookOpen className="w-5 h-5 text-indigo-700" />
          <h2 className="font-bold text-indigo-900">Ringkasan Dokumen</h2>
        </div>
        <p className="text-indigo-800 text-sm leading-relaxed">{result.summary}</p>
      </div>

      <div className="flex flex-col sm:flex-row gap-4 justify-between items-center bg-white p-2 rounded-xl border border-slate-200 shadow-sm">
        <div className="flex bg-slate-100 p-1 rounded-lg w-full sm:w-auto">
            <button 
                onClick={() => setActiveTab('questions')}
                className={`flex-1 sm:flex-none px-4 py-2 rounded-md text-sm font-bold flex items-center justify-center gap-2 transition-all ${activeTab === 'questions' ? 'bg-white text-indigo-600 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}
            >
                <ClipboardCheck className="w-4 h-4" /> Pertanyaan
            </button>
            <button 
                onClick={() => setActiveTab('assessment')}
                className={`flex-1 sm:flex-none px-4 py-2 rounded-md text-sm font-bold flex items-center justify-center gap-2 transition-all ${activeTab === 'assessment' ? 'bg-white text-indigo-600 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}
            >
                <BarChart3 className="w-4 h-4" /> Penilaian
            </button>
        </div>
        <button onClick={handleDownloadPDF} className="w-full sm:w-auto flex items-center justify-center gap-2 bg-indigo-600 hover:bg-indigo-700 text-white px-4 py-2.5 rounded-lg text-sm font-bold transition-all shadow-sm">
          <Download className="w-4 h-4" /> Download Laporan PDF
        </button>
      </div>

      {activeTab === 'questions' ? (
          <div className="space-y-1">
              <h2 className="text-lg font-bold text-slate-800 mb-4 flex items-center gap-2">
                Prediksi Pertanyaan Sidang
                <span className="px-2 py-0.5 bg-slate-100 text-slate-500 text-[10px] rounded-full">{result.questions.length} Soal</span>
              </h2>
              {result.questions.map((q, idx) => <QuestionCard key={idx} item={q} index={idx} />)}
          </div>
      ) : (
          <div className="space-y-4">
              <AssessmentTable assessment={result.assessment} />
          </div>
      )}
    </div>
  );
};

export default TextModeResults;
