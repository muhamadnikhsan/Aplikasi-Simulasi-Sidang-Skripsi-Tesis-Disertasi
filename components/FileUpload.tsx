import React, { ChangeEvent } from 'react';
import { UploadCloud, FileText, X, AlertTriangle, Loader2 } from 'lucide-react';

interface FileUploadProps {
  onFileSelect: (file: File) => void;
  selectedFile: File | null;
  onClear: () => void;
  warning?: string | null;
  isChecking?: boolean;
}

const FileUpload: React.FC<FileUploadProps> = ({ onFileSelect, selectedFile, onClear, warning, isChecking }) => {
  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      const file = e.target.files[0];
      
      // Validation: Must be PDF
      if (file.type !== 'application/pdf') {
        alert("Mohon unggah file PDF.");
        return;
      }

      // Validation: Max size 10MB (to avoid API timeouts with inline data)
      if (file.size > 10 * 1024 * 1024) {
        alert("Ukuran file terlalu besar. Maksimal 10MB agar proses analisis lancar.");
        return;
      }

      onFileSelect(file);
    }
  };

  if (selectedFile) {
    return (
      <div className="space-y-3 animate-fade-in">
        <div className={`bg-blue-50 border ${warning ? 'border-yellow-300 bg-yellow-50' : 'border-blue-200'} rounded-xl p-4 flex items-center justify-between shadow-sm`}>
          <div className="flex items-center space-x-3">
            <div className={`p-2 rounded-lg ${warning ? 'bg-yellow-100' : 'bg-blue-100'}`}>
              <FileText className={`w-6 h-6 ${warning ? 'text-yellow-600' : 'text-blue-600'}`} />
            </div>
            <div>
              <p className={`font-semibold truncate max-w-xs ${warning ? 'text-yellow-900' : 'text-blue-900'}`}>{selectedFile.name}</p>
              <div className="flex items-center gap-2">
                 <p className={`text-xs ${warning ? 'text-yellow-700' : 'text-blue-600'}`}>{(selectedFile.size / 1024 / 1024).toFixed(2)} MB</p>
                 {isChecking && (
                    <span className="flex items-center gap-1 text-[10px] text-slate-500 bg-white px-2 py-0.5 rounded-full border border-slate-200">
                        <Loader2 className="w-3 h-3 animate-spin" /> Cek Struktur...
                    </span>
                 )}
              </div>
            </div>
          </div>
          <button 
            onClick={onClear}
            className="p-1 hover:bg-slate-200 rounded-full transition-colors text-slate-500 hover:text-slate-700"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {warning && (
            <div className="flex items-start gap-3 p-3 bg-yellow-50 border border-yellow-200 rounded-lg text-yellow-800 text-sm animate-pulse">
                <AlertTriangle className="w-5 h-5 flex-shrink-0 mt-0.5" />
                <div>
                    <span className="font-bold block mb-1">Peringatan Struktur Dokumen</span>
                    {warning}
                </div>
            </div>
        )}
      </div>
    );
  }

  return (
    <div className="w-full">
      <label className="flex flex-col items-center justify-center w-full h-32 border-2 border-slate-300 border-dashed rounded-xl cursor-pointer bg-slate-50 hover:bg-slate-100 transition-all group">
        <div className="flex flex-col items-center justify-center pt-5 pb-6">
          <div className="bg-white p-3 rounded-full shadow-sm mb-3 group-hover:scale-110 transition-transform">
            <UploadCloud className="w-6 h-6 text-indigo-500" />
          </div>
          <p className="mb-1 text-sm text-slate-600"><span className="font-semibold text-indigo-600">Klik untuk unggah</span> atau seret file ke sini</p>
          <p className="text-xs text-slate-400">PDF (Maks. 10MB)</p>
        </div>
        <input 
          type="file" 
          className="hidden" 
          accept="application/pdf"
          onChange={handleFileChange}
        />
      </label>
    </div>
  );
};

export default FileUpload;