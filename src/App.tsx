import React, { useState, useRef, useEffect } from 'react';
import { 
  Search, 
  Layout, 
  Zap, 
  ArrowRight, 
  CheckCircle2, 
  AlertCircle, 
  ChevronRight, 
  ChevronLeft,
  RotateCcw, 
  Code, 
  MessageSquare, 
  Palette,
  Info,
  Upload,
  X,
  Loader2
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { GoogleGenAI } from "@google/genai";
import { cn } from './lib/utils';
import { UIIssue, FixStep, AppStage } from './types';
import { analyzePrototype, generateFixPlan } from './services/geminiService';

export default function App() {
  const [stage, setStage] = useState<AppStage>('idle');
  const [issues, setIssues] = useState<UIIssue[]>([]);
  const [selectedIssueIds, setSelectedIssueIds] = useState<string[]>([]);
  const [fixPlan, setFixPlan] = useState<FixStep[]>([]);
  const [selectedMedia, setSelectedMedia] = useState<string | null>(null);
  const [mediaType, setMediaType] = useState<string>('image/png');
  const [userGoal, setUserGoal] = useState('');
  const [isProcessing, setIsProcessing] = useState(false);
  const [chatMessages, setChatMessages] = useState<{ role: 'user' | 'model', text: string }[]>([]);
  const [chatInput, setChatInput] = useState('');
  const [isChatting, setIsChatting] = useState(false);
  const [activeTab, setActiveTab] = useState<'flow' | 'chat'>('flow');
  const [flowSubTab, setFlowSubTab] = useState<'diagnosis' | 'roadmap'>('diagnosis');

  const chatScrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (chatScrollRef.current) {
      chatScrollRef.current.scrollTop = chatScrollRef.current.scrollHeight;
    }
  }, [chatMessages]);

  const sendChatMessage = async () => {
    if (!chatInput.trim()) return;
    const userMsg = { role: 'user' as const, text: chatInput };
    setChatMessages(prev => [...prev, userMsg]);
    setChatInput('');
    setIsChatting(true);

    const callWithRetry = async (retries: number = 3, delay: number = 1000): Promise<string> => {
      try {
        const genAI = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY || "" });
        const chat = genAI.chats.create({
          model: "gemini-3-flash-preview",
          config: {
            systemInstruction: "You are ProtoPilot AI, a expert UI/UX design consultant. Help the user refine their prototypes, explain design principles, and suggest improvements. Be concise, professional, and helpful.",
          },
          history: chatMessages.map(m => ({ role: m.role, parts: [{ text: m.text }] }))
        });
        const response = await chat.sendMessage({ message: userMsg.text });
        return response.text || "I'm sorry, I couldn't process that response.";
      } catch (error: any) {
        if (retries > 0 && (error.status === 429 || error.message?.includes("429") || error.message?.includes("quota"))) {
          await new Promise(resolve => setTimeout(resolve, delay));
          return callWithRetry(retries - 1, delay * 2);
        }
        throw error;
      }
    };

    try {
      const text = await callWithRetry();
      setChatMessages(prev => [...prev, { role: 'model', text }]);
    } catch (error: any) {
      console.error("Chat Error:", error);
      let errorMsg = "I encountered an error while processing your request. Please try again.";
      if (error.status === 429 || error.message?.includes("429") || error.message?.includes("quota")) {
        errorMsg = "The AI is currently experiencing high demand (Rate Limit Exceeded). Please wait a few moments before trying again.";
      }
      setChatMessages(prev => [...prev, { role: 'model', text: errorMsg }]);
    } finally {
      setIsChatting(false);
    }
  };

  const [activeStepIndex, setActiveStepIndex] = useState(0);

  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleMediaUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      setMediaType(file.type);
      const reader = new FileReader();
      reader.onloadend = () => {
        setSelectedMedia(reader.result as string);
      };
      reader.readAsDataURL(file);
    }
  };

  const startAnalysis = async () => {
    if (!selectedMedia) return;
    setIsProcessing(true);
    setStage('analyzing');
    try {
      const results = await analyzePrototype(selectedMedia, mediaType, undefined, userGoal);
      setIssues(results);
      setSelectedIssueIds(results.map(i => i.id));
      setFlowSubTab('diagnosis');
      setStage('analyzing');
    } catch (error: any) {
      console.error(error);
      if (error.status === 429 || error.message?.includes("429") || error.message?.includes("quota")) {
        alert("The AI is currently experiencing high demand (Rate Limit Exceeded). Please wait a few moments before trying again.");
      } else {
        alert("An error occurred during analysis. Please try again.");
      }
      setStage('idle');
    } finally {
      setIsProcessing(false);
    }
  };

  const createPlan = async () => {
    setIsProcessing(true);
    try {
      const selectedIssues = issues.filter(i => selectedIssueIds.includes(i.id));
      const plan = await generateFixPlan(selectedIssues);
      setFixPlan(plan);
      setFlowSubTab('roadmap');
      setStage('planning');
    } catch (error: any) {
      console.error(error);
      if (error.status === 429 || error.message?.includes("429") || error.message?.includes("quota")) {
        alert("The AI is currently experiencing high demand (Rate Limit Exceeded). Please wait a few moments before trying again.");
      } else {
        alert("An error occurred while generating the fix plan. Please try again.");
      }
    } finally {
      setIsProcessing(false);
    }
  };

  const toggleIssueSelection = (id: string) => {
    setSelectedIssueIds(prev => 
      prev.includes(id) ? prev.filter(i => i !== id) : [...prev, id]
    );
  };

  const toggleSelectAll = () => {
    if (selectedIssueIds.length === issues.length) {
      setSelectedIssueIds([]);
    } else {
      setSelectedIssueIds(issues.map(i => i.id));
    }
  };

  const applyStep = (index: number) => {
    const newPlan = [...fixPlan];
    newPlan[index].status = 'applied';
    setFixPlan(newPlan);
    if (index < fixPlan.length - 1) {
      setActiveStepIndex(index + 1);
    }
  };

  const skipStep = (index: number) => {
    const newPlan = [...fixPlan];
    newPlan[index].status = 'skipped';
    setFixPlan(newPlan);
    if (index < fixPlan.length - 1) {
      setActiveStepIndex(index + 1);
    }
  };

  const finishRefinement = () => {
    setStage('reviewing');
  };

  const goBack = () => {
    if (stage === 'reviewing') {
      setStage('planning');
      setActiveStepIndex(fixPlan.length - 1);
    } else if (stage === 'planning') {
      if (activeStepIndex > 0) {
        setActiveStepIndex(activeStepIndex - 1);
      } else {
        setStage('analyzing');
      }
    } else if (stage === 'analyzing') {
      setStage('idle');
    }
  };

  const reset = () => {
    setStage('idle');
    setIssues([]);
    setSelectedIssueIds([]);
    setFixPlan([]);
    setSelectedMedia(null);
    setMediaType('image/png');
    setUserGoal('');
    setActiveStepIndex(0);
    setFlowSubTab('diagnosis');
  };

  return (
    <div className="flex h-screen w-full overflow-hidden bg-[#E4E3E0] text-[#141414]">
      {/* Main Content - Preview Area */}
      <main className="flex-1 flex flex-col relative border-r border-[#141414]">
        <header className="h-12 border-b border-[#141414] flex items-center px-4 justify-between bg-white/50 backdrop-blur-sm z-10">
          <div className="flex items-center gap-2">
            <Zap className="w-4 h-4 fill-current" />
            <span className="font-mono text-xs font-bold uppercase tracking-widest">ProtoPilot / Canvas</span>
          </div>
          <div className="flex items-center gap-4">
            <span className="col-header">Status: {stage.toUpperCase()}</span>
            {selectedMedia && (
              <button 
                onClick={reset}
                className="p-1 hover:bg-[#141414] hover:text-[#E4E3E0] transition-colors rounded"
              >
                <RotateCcw className="w-3 h-3" />
              </button>
            )}
          </div>
        </header>

        <div className="flex-1 overflow-auto p-8 flex items-center justify-center bg-[radial-gradient(#141414_1px,transparent_1px)] [background-size:20px_20px] [background-position:center]">
          {!selectedMedia ? (
            <div 
              onClick={() => fileInputRef.current?.click()}
              className="w-full max-w-2xl aspect-video border-2 border-dashed border-[#141414]/20 rounded-lg flex flex-col items-center justify-center gap-4 cursor-pointer hover:border-[#141414] hover:bg-white/40 transition-all group"
            >
              <div className="w-12 h-12 rounded-full border border-[#141414] flex items-center justify-center group-hover:bg-[#141414] group-hover:text-[#E4E3E0] transition-all">
                <Upload className="w-6 h-6" />
              </div>
              <div className="text-center">
                <p className="font-bold">Drop prototype screenshot/recording or click to upload</p>
                <p className="text-xs opacity-50 font-mono mt-1">PNG, JPG, MP4, MOV up to 10MB</p>
              </div>
              <input 
                type="file" 
                ref={fileInputRef} 
                onChange={handleMediaUpload} 
                className="hidden" 
                accept="image/*,video/*"
              />
            </div>
          ) : (
            <div className="relative max-w-full max-h-full shadow-2xl border border-[#141414]">
              {mediaType.startsWith('video') ? (
                <video 
                  src={selectedMedia} 
                  controls 
                  className="max-w-full max-h-[80vh] object-contain"
                />
              ) : (
                <img 
                  src={selectedMedia} 
                  alt="Prototype" 
                  className="max-w-full max-h-[80vh] object-contain"
                  referrerPolicy="no-referrer"
                />
              )}
              <AnimatePresence>
                {stage === 'reviewing' && (
                  <motion.div 
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    className="absolute inset-0 bg-green-500/10 backdrop-blur-[2px] flex items-center justify-center pointer-events-none"
                  >
                    <div className="bg-white border border-[#141414] p-4 shadow-xl flex items-center gap-3">
                      <CheckCircle2 className="text-green-600" />
                      <span className="font-bold uppercase tracking-tight">Improvements Applied</span>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          )}
        </div>
      </main>

      {/* Sidebar - AI Assistant */}
      <aside className="w-[400px] flex flex-col bg-white shadow-[-4px_0_24px_rgba(0,0,0,0.05)] z-20">
        <header className="p-4 border-b border-[#141414] flex items-center justify-between">
          <div className="flex items-center gap-2">
            {stage !== 'idle' && (
              <button 
                onClick={goBack}
                className="p-1 hover:bg-[#141414] hover:text-[#E4E3E0] transition-colors rounded -ml-1"
                title="Go Back"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
            )}
            <div className="w-6 h-6 bg-[#141414] text-[#E4E3E0] flex items-center justify-center rounded-sm">
              <Zap className="w-4 h-4" />
            </div>
            <h1 className="font-bold tracking-tight">ProtoPilot</h1>
          </div>
          <div className="flex items-center gap-2">
            <div className="px-2 py-0.5 border border-[#141414] rounded-full text-[10px] font-mono uppercase font-bold">
              v1.0.0-MVP
            </div>
          </div>
        </header>

        <div className="flex border-b border-[#141414]">
          <button 
            onClick={() => setActiveTab('flow')}
            className={cn(
              "flex-1 py-2 text-[10px] font-bold uppercase tracking-widest transition-colors",
              activeTab === 'flow' ? "bg-[#141414] text-[#E4E3E0]" : "hover:bg-gray-50"
            )}
          >
            Refinement Guide
          </button>
          <button 
            onClick={() => setActiveTab('chat')}
            className={cn(
              "flex-1 py-2 text-[10px] font-bold uppercase tracking-widest transition-colors",
              activeTab === 'chat' ? "bg-[#141414] text-[#E4E3E0]" : "hover:bg-gray-50"
            )}
          >
            Ask AI
          </button>
        </div>

        <div className="flex-1 overflow-y-auto flex flex-col">
          {activeTab === 'chat' ? (
            <div className="flex-1 flex flex-col overflow-hidden">
              <div ref={chatScrollRef} className="flex-1 overflow-y-auto p-4 space-y-4">
                {chatMessages.length === 0 && (
                  <div className="h-full flex flex-col items-center justify-center text-center p-8 space-y-4 opacity-40">
                    <MessageSquare className="w-8 h-8" />
                    <p className="text-xs font-mono">Ask me anything about UI/UX, design systems, or specific improvements for your prototype.</p>
                  </div>
                )}
                {chatMessages.map((msg, i) => (
                  <div key={i} className={cn(
                    "flex flex-col max-w-[85%]",
                    msg.role === 'user' ? "ml-auto items-end" : "mr-auto items-start"
                  )}>
                    <div className={cn(
                      "p-3 text-xs leading-relaxed",
                      msg.role === 'user' ? "bg-[#141414] text-[#E4E3E0]" : "bg-[#F9F9F8] border border-[#141414]"
                    )}>
                      {msg.role === 'user' ? (
                        msg.text
                      ) : (
                        <div className="markdown-body">
                          <ReactMarkdown remarkPlugins={[remarkGfm]}>
                            {msg.text}
                          </ReactMarkdown>
                        </div>
                      )}
                    </div>
                    <span className="text-[8px] font-mono uppercase mt-1 opacity-50">
                      {msg.role === 'user' ? 'You' : 'ProtoPilot'}
                    </span>
                  </div>
                ))}
                {isChatting && (
                  <div className="flex items-center gap-2 text-[10px] font-mono opacity-50">
                    <Loader2 className="w-3 h-3 animate-spin" />
                    Thinking...
                  </div>
                )}
              </div>
              <div className="p-4 border-t border-[#141414] bg-[#F9F9F8]">
                <div className="flex gap-2">
                  <input 
                    type="text"
                    value={chatInput}
                    onChange={(e) => setChatInput(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && sendChatMessage()}
                    placeholder="Ask a question..."
                    className="flex-1 bg-white border border-[#141414] p-2 text-xs focus:outline-none"
                  />
                  <button 
                    onClick={sendChatMessage}
                    disabled={isChatting || !chatInput.trim()}
                    className="p-2 bg-[#141414] text-[#E4E3E0] disabled:opacity-50"
                  >
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <>
              {stage !== 'idle' && stage !== 'reviewing' && (
                <div className="flex border-b border-[#141414] bg-[#F9F9F8]">
                  <button 
                    onClick={() => setFlowSubTab('diagnosis')}
                    className={cn(
                      "flex-1 py-2 text-[9px] font-bold uppercase tracking-tight transition-colors border-r border-[#141414]",
                      flowSubTab === 'diagnosis' ? "bg-white text-[#141414]" : "text-gray-400 hover:text-[#141414]"
                    )}
                  >
                    01. Diagnosis
                  </button>
                  <button 
                    disabled={fixPlan.length === 0}
                    onClick={() => setFlowSubTab('roadmap')}
                    className={cn(
                      "flex-1 py-2 text-[9px] font-bold uppercase tracking-tight transition-colors",
                      flowSubTab === 'roadmap' ? "bg-white text-[#141414]" : "text-gray-400 hover:text-[#141414]",
                      fixPlan.length === 0 && "opacity-30 cursor-not-allowed"
                    )}
                  >
                    02. Roadmap
                  </button>
                </div>
              )}

              {stage === 'idle' && (
            <div className="p-6 space-y-6">
              <section className="space-y-2">
                <h2 className="col-header">Context</h2>
                <p className="text-sm leading-relaxed">
                  Upload a screenshot or screen recording of your AI-generated prototype to begin the diagnostic process.
                </p>
              </section>

              <section className="space-y-4">
                <h2 className="col-header">Refinement Goal</h2>
                <textarea 
                  value={userGoal}
                  onChange={(e) => setUserGoal(e.target.value)}
                  placeholder="e.g., 'Make this feel more professional' or 'Fix the navigation hierarchy'..."
                  className="w-full h-32 p-3 border border-[#141414] text-sm focus:outline-none focus:ring-1 focus:ring-[#141414] resize-none bg-[#F9F9F8]"
                />
              </section>

              <button 
                disabled={!selectedMedia || isProcessing}
                onClick={startAnalysis}
                className={cn(
                  "w-full py-4 flex items-center justify-center gap-2 font-bold uppercase tracking-widest transition-all",
                  !selectedMedia || isProcessing 
                    ? "bg-gray-100 text-gray-400 cursor-not-allowed" 
                    : "bg-[#141414] text-[#E4E3E0] hover:bg-[#333]"
                )}
              >
                {isProcessing ? <Loader2 className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />}
                Analyze Prototype
              </button>
            </div>
          )}

          {(stage === 'analyzing' || (stage === 'planning' && flowSubTab === 'diagnosis')) && (
            <div className="p-0">
              <div className="p-6 border-b border-[#141414] bg-[#F9F9F8]">
                <div className="flex items-center justify-between mb-2">
                  <h2 className="col-header">Diagnosis</h2>
                  <div className="flex items-center gap-2">
                    <button 
                      onClick={toggleSelectAll}
                      className="text-[9px] font-bold uppercase border border-[#141414] px-1.5 py-0.5 rounded hover:bg-[#141414] hover:text-[#E4E3E0] transition-colors"
                    >
                      {selectedIssueIds.length === issues.length ? 'Deselect All' : 'Select All'}
                    </button>
                    <span className="text-[10px] font-mono bg-[#141414] text-[#E4E3E0] px-1.5 rounded">
                      {selectedIssueIds.length} / {issues.length} SELECTED
                    </span>
                  </div>
                </div>
                <div className="flex items-center justify-between">
                  <p className="text-sm">Select issues to include in your refinement roadmap.</p>
                </div>
              </div>

              <div className="divide-y divide-[#141414]">
                {issues.map((issue) => (
                  <div 
                    key={issue.id} 
                    onClick={() => toggleIssueSelection(issue.id)}
                    className={cn(
                      "data-row p-4 group cursor-pointer transition-colors",
                      selectedIssueIds.includes(issue.id) ? "bg-white" : "bg-gray-50/50 opacity-60"
                    )}
                  >
                    <div className="flex items-start gap-3">
                      <div className={cn(
                        "mt-1 w-4 h-4 border border-[#141414] flex items-center justify-center shrink-0",
                        selectedIssueIds.includes(issue.id) ? "bg-[#141414]" : "bg-transparent"
                      )}>
                        {selectedIssueIds.includes(issue.id) && <CheckCircle2 className="w-3 h-3 text-[#E4E3E0]" />}
                      </div>
                      <div className="flex-1">
                        <div className="flex items-start justify-between mb-1">
                          <div className="flex items-center gap-2">
                            <span className={cn(
                              "text-[9px] font-bold uppercase px-1 rounded border",
                              issue.category === 'Visual' ? "border-blue-500 text-blue-500" :
                              issue.category === 'UX' ? "border-orange-500 text-orange-500" :
                              "border-purple-500 text-purple-500"
                            )}>
                              {issue.category}
                            </span>
                            <h3 className="font-bold text-sm">{issue.title}</h3>
                          </div>
                          <span className={cn(
                            "text-[9px] font-mono",
                            issue.severity === 'High' ? "text-red-500" : 
                            issue.severity === 'Medium' ? "text-orange-500" : "text-gray-400"
                          )}>
                            {issue.severity}
                          </span>
                        </div>
                        <p className="text-xs opacity-70 group-hover:opacity-100 transition-opacity">
                          {issue.description}
                        </p>
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              <div className="p-6">
                <button 
                  onClick={createPlan}
                  disabled={isProcessing || selectedIssueIds.length === 0}
                  className="w-full py-4 bg-[#141414] text-[#E4E3E0] flex items-center justify-center gap-2 font-bold uppercase tracking-widest hover:bg-[#333] transition-all disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {isProcessing ? <Loader2 className="w-4 h-4 animate-spin" /> : <ArrowRight className="w-4 h-4" />}
                  Generate Fix Plan for {selectedIssueIds.length} Issues
                </button>
              </div>
            </div>
          )}

          {stage === 'planning' && flowSubTab === 'roadmap' && (
            <div className="p-0">
              <div className="p-6 border-b border-[#141414] bg-[#F9F9F8]">
                <div className="flex items-center justify-between">
                  <div>
                    <h2 className="col-header">Improvement Roadmap</h2>
                    <p className="text-sm">Prioritized steps to refine your prototype.</p>
                  </div>
                </div>
              </div>

              <div className="p-4 space-y-4">
                {fixPlan.map((step, idx) => (
                  <motion.div 
                    key={step.id}
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: idx * 0.1 }}
                    onClick={() => setActiveStepIndex(idx)}
                    className={cn(
                      "border p-4 transition-all relative overflow-hidden cursor-pointer",
                      idx === activeStepIndex ? "border-[#141414] bg-white shadow-md" : 
                      step.status === 'applied' ? "border-green-200 bg-green-50/30 opacity-60 hover:opacity-100" :
                      step.status === 'skipped' ? "border-gray-200 bg-gray-50/30 opacity-60 hover:opacity-100" :
                      "border-gray-200 opacity-40 hover:opacity-80"
                    )}
                  >
                    {step.status === 'applied' && (
                      <div className="absolute top-2 right-2">
                        <CheckCircle2 className="w-4 h-4 text-green-600" />
                      </div>
                    )}
                    {step.status === 'skipped' && (
                      <div className="absolute top-2 right-2">
                        <X className="w-4 h-4 text-gray-400" />
                      </div>
                    )}
                    
                    <div className="flex items-center gap-2 mb-2">
                      <span className="data-value text-xs opacity-40">0{idx + 1}</span>
                      <h3 className="font-bold text-sm">{step.title}</h3>
                    </div>

                    {idx === activeStepIndex && (
                      <div className="space-y-4 mt-4">
                        <p className="text-xs leading-relaxed opacity-80">{step.description}</p>
                        
                        <div className="p-3 bg-[#E4E3E0]/30 border-l-2 border-[#141414] space-y-1">
                          <div className="flex items-center gap-1.5">
                            <Info className="w-3 h-3" />
                            <span className="col-header !opacity-100">Rationale</span>
                          </div>
                          <p className="text-[10px] italic">{step.rationale}</p>
                          <p className="text-[9px] font-mono uppercase font-bold mt-2 text-gray-500">
                            Principle: {step.uxPrinciple}
                          </p>
                        </div>

                        <div className="grid grid-cols-1 gap-2">
                          {step.promptFix && (
                            <div className="p-2 border border-dashed border-[#141414]/20 rounded bg-blue-50/30">
                              <div className="flex items-center gap-1.5 mb-1">
                                <MessageSquare className="w-3 h-3 text-blue-600" />
                                <span className="text-[9px] font-bold uppercase text-blue-600">Prompt Fix</span>
                              </div>
                              <p className="text-[10px] font-mono leading-tight">"{step.promptFix}"</p>
                            </div>
                          )}
                          {step.codeFix && (
                            <div className="p-2 border border-dashed border-[#141414]/20 rounded bg-purple-50/30">
                              <div className="flex items-center gap-1.5 mb-1">
                                <Code className="w-3 h-3 text-purple-600" />
                                <span className="text-[9px] font-bold uppercase text-purple-600">Code Fix</span>
                              </div>
                              <p className="text-[10px] font-mono leading-tight">{step.codeFix}</p>
                            </div>
                          )}
                          {step.designFix && (
                            <div className="p-2 border border-dashed border-[#141414]/20 rounded bg-orange-50/30">
                              <div className="flex items-center gap-1.5 mb-1">
                                <Palette className="w-3 h-3 text-orange-600" />
                                <span className="text-[9px] font-bold uppercase text-orange-600">Design Fix</span>
                              </div>
                              <p className="text-[10px] font-mono leading-tight">{step.designFix}</p>
                            </div>
                          )}
                        </div>

                        <div className="flex gap-2 pt-2">
                          <button 
                            onClick={() => applyStep(idx)}
                            className="flex-1 py-2 bg-[#141414] text-[#E4E3E0] text-[10px] font-bold uppercase tracking-widest hover:bg-[#333]"
                          >
                            Apply Fix
                          </button>
                          <button 
                            onClick={() => skipStep(idx)}
                            className="px-3 py-2 border border-[#141414] text-[10px] font-bold uppercase tracking-widest hover:bg-gray-50"
                          >
                            Skip
                          </button>
                        </div>
                      </div>
                    )}
                  </motion.div>
                ))}

                <div className="pt-4">
                  <button 
                    onClick={finishRefinement}
                    className="w-full py-4 bg-[#141414] text-[#E4E3E0] flex items-center justify-center gap-2 font-bold uppercase tracking-widest hover:bg-[#333] transition-all"
                  >
                    Complete Refinement
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>
          )}

          {stage === 'reviewing' && (
            <div className="p-6 space-y-8">
              <div className="text-center space-y-2">
                <div className="w-16 h-16 bg-green-100 text-green-600 rounded-full flex items-center justify-center mx-auto mb-4">
                  <CheckCircle2 className="w-8 h-8" />
                </div>
                <h2 className="text-xl font-bold tracking-tight">Refinement Complete</h2>
                <p className="text-sm opacity-70">Your prototype has been systematically improved based on UX best practices.</p>
              </div>

              <div className="space-y-4">
                <h3 className="col-header">Summary</h3>
                <div className="border border-[#141414] divide-y divide-[#141414]">
                  <div className="p-3 flex justify-between items-center">
                    <span className="text-xs">Issues Addressed</span>
                    <span className="data-value text-xs">{fixPlan.filter(s => s.status === 'applied').length}</span>
                  </div>
                  <div className="p-3 flex justify-between items-center">
                    <span className="text-xs">Principles Applied</span>
                    <span className="data-value text-xs">{new Set(fixPlan.filter(s => s.status === 'applied').map(s => s.uxPrinciple)).size}</span>
                  </div>
                </div>
              </div>

              <div className="space-y-3">
                <button 
                  onClick={goBack}
                  className="w-full py-4 border border-[#141414] font-bold uppercase tracking-widest hover:bg-gray-50 flex items-center justify-center gap-2"
                >
                  <ChevronLeft className="w-4 h-4" />
                  Review Fix Plan
                </button>
                <button 
                  onClick={reset}
                  className="w-full py-4 bg-[#141414] text-[#E4E3E0] font-bold uppercase tracking-widest hover:bg-[#333]"
                >
                  Start New Analysis
                </button>
                <button className="w-full py-4 border border-[#141414] font-bold uppercase tracking-widest hover:bg-gray-50 flex items-center justify-center gap-2">
                  Export Clean Prompt
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}
        </>
      )}
    </div>

        <footer className="p-4 border-t border-[#141414] bg-[#F9F9F8]">
          <div className="flex items-center justify-between text-[10px] font-mono opacity-50">
            <span>AI-POWERED REASONING</span>
            <span>GEMINI 3.1 PRO</span>
          </div>
        </footer>
      </aside>

      {/* Loading Overlay */}
      <AnimatePresence>
        {isProcessing && (
          <motion.div 
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-[#E4E3E0]/80 backdrop-blur-sm z-[100] flex flex-col items-center justify-center gap-6"
          >
            <div className="relative">
              <div className="w-24 h-24 border-2 border-[#141414]/10 rounded-full" />
              <motion.div 
                animate={{ rotate: 360 }}
                transition={{ duration: 2, repeat: Infinity, ease: "linear" }}
                className="absolute inset-0 border-t-2 border-[#141414] rounded-full"
              />
              <div className="absolute inset-0 flex items-center justify-center">
                <Zap className="w-8 h-8 animate-pulse" />
              </div>
            </div>
            <div className="text-center space-y-2">
              <h3 className="font-bold uppercase tracking-[0.2em]">
                {stage === 'analyzing' ? 'Diagnosing Interface...' : 'Synthesizing Fix Plan...'}
              </h3>
              <p className="text-xs font-mono opacity-50">Applying UX Heuristics & Design Principles</p>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
