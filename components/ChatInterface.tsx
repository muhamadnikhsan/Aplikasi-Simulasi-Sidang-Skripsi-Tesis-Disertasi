import React, { useState, useEffect, useRef } from 'react';
import { ChatMessage } from '../types';
import { Send, User, GraduationCap, Loader2, StopCircle } from 'lucide-react';
import { Chat, GenerateContentResponse } from '@google/genai';

interface ChatInterfaceProps {
  chatSession: Chat | null;
  initialMessage?: string;
  onEndSession: () => void;
}

const ChatInterface: React.FC<ChatInterfaceProps> = ({ chatSession, initialMessage, onEndSession }) => {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [isTyping, setIsTyping] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    // Initial fetch to start the conversation (Gemini typically waits for user input, 
    // but we seeded history. We need to trigger the first generation if history wasn't enough to start output,
    // or if we want the model to speak first based on system prompt.
    // However, our createChatSession set up history such that the model should respond to "Start simulation".
    
    const startChat = async () => {
      if (chatSession && messages.length === 0) {
        setIsTyping(true);
        try {
            // We send an empty message or a trigger to get the first response if needed.
            // Actually, simply sending the history in creation doesn't auto-trigger a response in the SDK object unless we send a message.
            // But we pre-filled history. So we need to send a "continuation" or just a dummy start signal if the model expects it.
            // In the service, we added a user message "Ini adalah dokumen...".
            // So we need to call sendMessage with a prompt to kick it off actually.
            
            const result: GenerateContentResponse = await chatSession.sendMessage({ message: "Silakan perkenalkan diri Anda dan mulai sidangnya." });
            
            setMessages([
                {
                    id: 'init-1',
                    role: 'model',
                    text: result.text || "Halo, saya siap menguji Anda.",
                    timestamp: new Date()
                }
            ]);
        } catch (error) {
            console.error(error);
            setMessages([{
                id: 'err',
                role: 'model',
                text: "Maaf, terjadi kesalahan saat memulai sesi. Silakan coba lagi.",
                timestamp: new Date()
            }]);
        } finally {
            setIsTyping(false);
        }
      }
    };
    
    startChat();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chatSession]);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages, isTyping]);

  const handleSend = async () => {
    if (!input.trim() || !chatSession) return;

    const userMsg: ChatMessage = {
      id: Date.now().toString(),
      role: 'user',
      text: input,
      timestamp: new Date()
    };

    setMessages(prev => [...prev, userMsg]);
    setInput('');
    setIsTyping(true);

    try {
      const result: GenerateContentResponse = await chatSession.sendMessage({ message: userMsg.text });
      const text = result.text || "";

      const botMsg: ChatMessage = {
        id: (Date.now() + 1).toString(),
        role: 'model',
        text: text,
        timestamp: new Date()
      };

      setMessages(prev => [...prev, botMsg]);
    } catch (error) {
      console.error(error);
      const errorMsg: ChatMessage = {
          id: Date.now().toString(),
          role: 'model',
          text: "Maaf, saya mengalami gangguan koneksi. Mohon ulangi jawaban Anda.",
          timestamp: new Date()
      };
      setMessages(prev => [...prev, errorMsg]);
    } finally {
      setIsTyping(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  return (
    <div className="flex flex-col h-[600px] bg-white border border-slate-200 rounded-xl shadow-lg overflow-hidden">
        {/* Chat Header */}
        <div className="bg-slate-800 p-4 flex justify-between items-center text-white">
            <div className="flex items-center gap-2">
                <div className="w-2 h-2 rounded-full bg-green-400 animate-pulse"></div>
                <span className="font-semibold text-sm">Simulasi Sidang Berjalan</span>
            </div>
            <button 
                onClick={onEndSession}
                className="text-xs bg-red-500/20 hover:bg-red-500/40 text-red-200 px-3 py-1 rounded transition-colors flex items-center gap-1"
            >
                <StopCircle className="w-3 h-3" /> Akhiri
            </button>
        </div>

        {/* Messages Area */}
        <div className="flex-1 overflow-y-auto p-4 space-y-4 bg-slate-50">
            {messages.map((msg) => (
                <div 
                    key={msg.id} 
                    className={`flex gap-3 ${msg.role === 'user' ? 'flex-row-reverse' : 'flex-row'}`}
                >
                    <div className={`flex-shrink-0 w-8 h-8 rounded-full flex items-center justify-center ${msg.role === 'user' ? 'bg-indigo-600' : 'bg-slate-700'}`}>
                        {msg.role === 'user' ? <User className="w-5 h-5 text-white" /> : <GraduationCap className="w-5 h-5 text-white" />}
                    </div>
                    <div 
                        className={`max-w-[80%] px-4 py-3 rounded-2xl text-sm leading-relaxed shadow-sm ${
                            msg.role === 'user' 
                                ? 'bg-indigo-600 text-white rounded-tr-none' 
                                : 'bg-white text-slate-800 border border-slate-200 rounded-tl-none'
                        }`}
                    >
                       <p className="whitespace-pre-wrap">{msg.text}</p>
                       <span className={`text-[10px] mt-1 block opacity-70 ${msg.role === 'user' ? 'text-indigo-200' : 'text-slate-400'}`}>
                           {msg.timestamp.toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'})}
                       </span>
                    </div>
                </div>
            ))}
            {isTyping && (
                <div className="flex gap-3">
                     <div className="flex-shrink-0 w-8 h-8 rounded-full bg-slate-700 flex items-center justify-center">
                        <GraduationCap className="w-5 h-5 text-white" />
                    </div>
                    <div className="bg-white border border-slate-200 px-4 py-3 rounded-2xl rounded-tl-none shadow-sm">
                        <Loader2 className="w-5 h-5 text-slate-400 animate-spin" />
                    </div>
                </div>
            )}
            <div ref={messagesEndRef} />
        </div>

        {/* Input Area */}
        <div className="p-4 bg-white border-t border-slate-200">
            <div className="flex gap-2 relative">
                <textarea 
                    value={input}
                    onChange={(e) => setInput(e.target.value)}
                    onKeyDown={handleKeyDown}
                    placeholder="Ketik jawaban Anda di sini..."
                    className="w-full pl-4 pr-12 py-3 bg-slate-50 border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent resize-none h-14 text-sm scrollbar-hide"
                    disabled={isTyping}
                />
                <button 
                    onClick={handleSend}
                    disabled={!input.trim() || isTyping}
                    className="absolute right-2 top-2 p-2 bg-indigo-600 hover:bg-indigo-700 disabled:bg-slate-300 text-white rounded-lg transition-colors shadow-sm"
                >
                    <Send className="w-5 h-5" />
                </button>
            </div>
            <p className="text-center text-xs text-slate-400 mt-2">
                AI dapat melakukan kesalahan. Selalu verifikasi informasi penting.
            </p>
        </div>
    </div>
  );
};

export default ChatInterface;