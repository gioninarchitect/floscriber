
import React, { useState, useEffect, useMemo } from 'react';
import { XMarkIcon } from './icons/XMarkIcon';
import { findTranslationJobs, JobListing, analyzeJobSuitability, generateJobProposal, ProposalTone } from '../services/jobService';
import { convertLeadToJob } from '../services/marketplaceService';
import { SparklesIcon } from './icons/SparklesIcon';
import { DocumentTextIcon } from './icons/DocumentTextIcon';
import { CheckIcon } from './icons/CheckIcon';
import { DownloadIcon } from './icons/DownloadIcon';
import { LANGUAGES } from '../services/geminiService';
import { FreelancerTier } from '../types';

interface JobBoardProps {
    isOpen: boolean;
    onClose: () => void;
}

export const JobBoard: React.FC<JobBoardProps> = ({ isOpen, onClose }) => {
    const [jobs, setJobs] = useState<JobListing[]>([]);
    const [isLoading, setIsLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [filter, setFilter] = useState<'All' | 'Tender' | 'Freelance' | 'Full-time'>('All');
    
    // Analysis State
    const [analysis, setAnalysis] = useState<Record<string, string>>({});
    const [analyzingId, setAnalyzingId] = useState<string | null>(null);

    // Proposal Studio State
    const [isProposalModalOpen, setIsProposalModalOpen] = useState(false);
    const [currentProposalJob, setCurrentProposalJob] = useState<JobListing | null>(null);
    const [proposalData, setProposalData] = useState<{ subject: string, body: string } | null>(null);
    const [isGeneratingProposal, setIsGeneratingProposal] = useState(false);
    const [selectedTone, setSelectedTone] = useState<ProposalTone>('Professional');
    const [proposalSuccessMsg, setProposalSuccessMsg] = useState<string | null>(null);

    // Curator / Agency Mode State
    const [isCuratorModalOpen, setIsCuratorModalOpen] = useState(false);
    const [jobToCurate, setJobToCurate] = useState<JobListing | null>(null);
    const [clientBudget, setClientBudget] = useState<string>('');
    
    // New: Profit Split Logic
    const [platformSplit, setPlatformSplit] = useState<number>(50); // Default 50% to Platform
    const [leadSource, setLeadSource] = useState<'platform' | 'expert'>('platform');
    
    const [agencyInstructions, setAgencyInstructions] = useState<string>('');
    const [requiredTier, setRequiredTier] = useState<FreelancerTier>('Pro');
    const [targetLanguage, setTargetLanguage] = useState('isiZulu');
    const [postSuccessMsg, setPostSuccessMsg] = useState<string | null>(null);

    // Initial load when opened
    useEffect(() => {
        if (isOpen && jobs.length === 0) {
            handleSearch(filter); // Pass current filter on initial load
        }
    }, [isOpen]);

    const handleSearch = async (filterOverride?: string) => {
        const activeFilter = filterOverride || filter;
        setIsLoading(true);
        setError(null);
        try {
            const results = await findTranslationJobs(activeFilter);
            setJobs(results);
        } catch (err: any) {
            setError(err.message || "Could not find active jobs. Please try again.");
        } finally {
            setIsLoading(false);
        }
    };

    const handleFilterChange = (newFilter: 'All' | 'Tender' | 'Freelance' | 'Full-time') => {
        setFilter(newFilter);
        // We trigger a search immediately when filter changes to ensure we get relevant results
        // This is a design choice to ensure 'Tender' returns mostly tenders, etc.
        handleSearch(newFilter);
    };

    const handleAnalyze = async (job: JobListing) => {
        setAnalyzingId(job.id);
        try {
            const result = await analyzeJobSuitability(job);
            setAnalysis(prev => ({ ...prev, [job.id]: result }));
        } catch (e) {
            console.error(e);
        } finally {
            setAnalyzingId(null);
        }
    };

    // --- PROPOSAL LOGIC ---
    const openProposalStudio = async (job: JobListing) => {
        setCurrentProposalJob(job);
        setIsProposalModalOpen(true);
        setProposalData(null);
        setSelectedTone('Professional');
        
        // Auto-generate using existing analysis or default strategy
        const strat = analysis[job.id] || "Emphasize reliability, speed, and cultural nuance.";
        await generateProposal(job, 'Professional', strat);
    };

    const generateProposal = async (job: JobListing, tone: ProposalTone, strategy?: string) => {
        const strat = strategy || analysis[job.id] || "Focus on accuracy and speed.";
        setIsGeneratingProposal(true);
        try {
            const result = await generateJobProposal(job, strat, tone);
            setProposalData(result);
        } catch (e) {
            console.error(e);
        } finally {
            setIsGeneratingProposal(false);
        }
    };

    const handleToneChange = (tone: ProposalTone) => {
        setSelectedTone(tone);
        if (currentProposalJob) {
            generateProposal(currentProposalJob, tone);
        }
    };

    const handleOpenEmail = () => {
        if (!proposalData) return;
        const subject = encodeURIComponent(proposalData.subject);
        const body = encodeURIComponent(proposalData.body);
        window.open(`mailto:?subject=${subject}&body=${body}`, '_blank');
        showSuccess("Opened in your email client");
    };

    const handleDownloadPDF = async () => {
        if (!proposalData || !currentProposalJob) return;
        try {
            const { jsPDF } = await import('jspdf');
            const doc = new jsPDF();
            
            const pageWidth = doc.internal.pageSize.getWidth();
            const margin = 20;
            const contentWidth = pageWidth - (margin * 2);
            
            doc.setFontSize(16);
            doc.text("Job Proposal", margin, 20);
            
            doc.setFontSize(10);
            doc.setTextColor(100);
            doc.text(`Ref: ${currentProposalJob.title} (${currentProposalJob.organization})`, margin, 30);
            doc.text(`Date: ${new Date().toLocaleDateString()}`, margin, 35);
            
            doc.setTextColor(0);
            doc.setFontSize(12);
            doc.setFont("helvetica", "bold");
            doc.text(`Subject: ${proposalData.subject}`, margin, 50);
            
            doc.setFont("helvetica", "normal");
            const splitBody = doc.splitTextToSize(proposalData.body, contentWidth);
            doc.text(splitBody, margin, 70);
            
            doc.save(`Proposal_${currentProposalJob.organization.replace(/[^a-zA-Z0-9]/g, '')}.pdf`);
            showSuccess("PDF Downloaded successfully");
        } catch (e) {
            console.error(e);
            alert("Could not generate PDF.");
        }
    };

    const showSuccess = (msg: string) => {
        setProposalSuccessMsg(msg);
        setTimeout(() => setProposalSuccessMsg(null), 3000);
    };

    // --- AGENCY CURATOR LOGIC ---
    const openCuratorModal = (job: JobListing) => {
        setJobToCurate(job);
        setIsCuratorModalOpen(true);
        setClientBudget('1500'); // Higher default expectation
        setLeadSource('platform'); // Default to platform lead
        setPlatformSplit(50); // Default 50/50 for platform leads
        setAgencyInstructions(`Please translate this lead for ${job.organization}. FloScriber AI has already done the first pass. Your job is purely Quality Assurance and Tone correction.`);
        setTargetLanguage('isiZulu'); // Default
        setPostSuccessMsg(null);
    };

    const handleSourceChange = (source: 'platform' | 'expert') => {
        setLeadSource(source);
        if (source === 'expert') {
            // If Expert brought the client, we take a smaller cut (e.g. 20% tech fee)
            setPlatformSplit(20); 
        } else {
            // If Platform found the lead (scraping), we take a larger cut (e.g. 50%)
            setPlatformSplit(50);
        }
    };

    const calculateFinancials = () => {
        const total = parseFloat(clientBudget) || 0;
        
        // Fee = What YOU keep
        const fee = (total * platformSplit) / 100;
        
        // Payout = What THEY get
        const payout = total - fee;
        
        return { total, fee, payout };
    };

    const getMarketHeat = (payout: number) => {
        if (payout <= 0) return { label: 'Unfillable', color: 'text-gray-500', bg: 'bg-gray-800' };
        if (payout < 200) return { label: 'Cold (High Churn)', color: 'text-blue-400', bg: 'bg-blue-900/20' };
        if (payout < 600) return { label: 'Warm (Standard)', color: 'text-yellow-400', bg: 'bg-yellow-900/20' };
        return { label: '🔥 HOT (Instant Fill)', color: 'text-red-400', bg: 'bg-red-900/20 animate-pulse' };
    };

    const handlePostToNetwork = () => {
        if (!jobToCurate) return;
        
        // Input Validation
        if (!clientBudget || clientBudget.trim() === '') {
            alert("Please enter a Client Budget.");
            return;
        }

        const { total, payout } = calculateFinancials();
        
        if (isNaN(total) || total <= 0) {
            alert("Client Budget must be a valid positive number.");
            return;
        }
        
        if (payout <= 0) {
             alert("The payout to the expert cannot be zero or negative. Adjust the split or increase the budget.");
             return;
        }

        convertLeadToJob(
            jobToCurate,
            payout,
            total,
            agencyInstructions,
            requiredTier,
            targetLanguage
        );

        setPostSuccessMsg("Job Posted! Revenue Split Locked.");
        setTimeout(() => {
            setIsCuratorModalOpen(false);
            setPostSuccessMsg(null);
        }, 2000);
    };

    // Client-side fallback filtering in case API returned mixed results or mixed with fallback data
    const filteredJobs = useMemo(() => {
        if (filter === 'All') return jobs;
        return jobs.filter(job => job.type === filter);
    }, [jobs, filter]);

    if (!isOpen) return null;

    const financials = calculateFinancials();
    const marketHeat = getMarketHeat(financials.payout);

    return (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/80 backdrop-blur-md animate-in fade-in duration-200">
            <div className="bg-gray-900 border border-gray-700 w-full max-w-5xl h-[85vh] rounded-2xl shadow-2xl flex flex-col overflow-hidden relative">
                
                {/* Header */}
                <div className="p-6 border-b border-gray-800 bg-gray-900/95 sticky top-0 z-10 flex flex-col md:flex-row md:items-center justify-between gap-4">
                    <div>
                        <h2 className="text-2xl font-bold text-white flex items-center gap-2">
                            <span className="text-3xl">🇿🇦</span> SA Translation Job Board
                        </h2>
                        <p className="text-gray-400 text-sm mt-1">Live crawling for Tenders & Freelance Gigs</p>
                    </div>
                    <div className="flex items-center gap-3">
                        <button 
                            onClick={() => handleSearch(filter)}
                            disabled={isLoading}
                            className="px-4 py-2 bg-blue-600 hover:bg-blue-500 text-white rounded-lg font-medium transition-colors disabled:opacity-50 text-sm whitespace-nowrap"
                        >
                            {isLoading ? 'Crawling...' : `Refresh ${filter === 'All' ? 'Jobs' : filter + 's'}`}
                        </button>
                        <button onClick={onClose} className="p-2 hover:bg-gray-800 rounded-lg text-gray-400 hover:text-white transition-colors">
                            <XMarkIcon className="w-6 h-6" />
                        </button>
                    </div>
                </div>

                {/* Filters */}
                <div className="px-6 py-3 border-b border-gray-800 bg-gray-900/95 flex gap-2 overflow-x-auto no-scrollbar">
                    {(['All', 'Tender', 'Freelance', 'Full-time'] as const).map((type) => (
                        <button
                            key={type}
                            onClick={() => handleFilterChange(type)}
                            disabled={isLoading}
                            className={`px-4 py-1.5 rounded-full text-sm font-medium transition-colors whitespace-nowrap disabled:opacity-50
                                ${filter === type 
                                    ? 'bg-blue-600 text-white shadow-lg shadow-blue-900/50' 
                                    : 'bg-gray-800 text-gray-400 hover:bg-gray-700 hover:text-white'
                                }`}
                        >
                            {type}
                        </button>
                    ))}
                </div>

                {/* Content */}
                <div className="flex-1 overflow-y-auto p-6 bg-gray-950/50">
                    {isLoading ? (
                        <div className="flex flex-col items-center justify-center h-full text-gray-500 gap-4">
                            <div className="animate-spin rounded-full h-12 w-12 border-t-2 border-b-2 border-blue-500"></div>
                            <p>Scouring the web for {filter === 'All' ? 'opportunities' : filter.toLowerCase() + ' jobs'}...</p>
                        </div>
                    ) : error ? (
                        <div className="flex flex-col items-center justify-center h-full gap-6">
                            <div className="w-16 h-16 bg-red-900/20 rounded-full flex items-center justify-center">
                                <span className="text-3xl">📡</span>
                            </div>
                            <div className="text-center max-w-md">
                                <h3 className="text-xl font-bold text-gray-200 mb-2">Connection Hiccup</h3>
                                <p className="text-gray-400 mb-6">{error}</p>
                                <button 
                                    onClick={() => handleSearch(filter)}
                                    className="px-6 py-3 bg-blue-600 hover:bg-blue-500 text-white font-bold rounded-lg transition-all shadow-lg shadow-blue-900/20"
                                >
                                    Try Searching Again
                                </button>
                            </div>
                        </div>
                    ) : filteredJobs.length === 0 ? (
                         <div className="flex flex-col items-center justify-center h-full text-gray-500 gap-2">
                            <p>No active {filter} jobs found at the moment.</p>
                            <button onClick={() => handleFilterChange('All')} className="text-blue-400 hover:underline">View All Opportunities</button>
                         </div>
                    ) : (
                        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-2 gap-4">
                            {filteredJobs.map((job) => (
                                <div key={job.id} className="bg-gray-800/60 border border-gray-700 hover:border-blue-500/50 rounded-xl p-5 flex flex-col transition-all group relative overflow-hidden">
                                    <div className="flex justify-between items-start mb-2">
                                        <span className={`text-xs font-bold px-2 py-1 rounded-full border 
                                            ${job.type === 'Tender' ? 'bg-purple-900/30 text-purple-400 border-purple-800' : 
                                              job.type === 'Freelance' ? 'bg-green-900/30 text-green-400 border-green-800' : 
                                              'bg-blue-900/30 text-blue-400 border-blue-800'}`}>
                                            {job.type}
                                        </span>
                                        <span className="text-xs text-gray-500">{job.date}</span>
                                    </div>
                                    
                                    <h3 className="text-lg font-bold text-white mb-1 line-clamp-2">{job.title}</h3>
                                    <p className="text-sm text-blue-300 font-medium mb-3">{job.organization}</p>
                                    <p className="text-sm text-gray-400 mb-4 line-clamp-3 flex-grow">{job.summary}</p>

                                    {/* Agency Controls - "Curate" */}
                                    <div className="bg-gray-900/50 border border-gray-700/50 rounded-lg p-2 mb-4 flex items-center justify-between">
                                        <span className="text-xs text-gray-500 font-bold uppercase tracking-wider">Agency Actions</span>
                                        <button 
                                            onClick={() => openCuratorModal(job)}
                                            className="px-3 py-1 bg-green-700 hover:bg-green-600 text-white text-xs font-bold rounded flex items-center gap-1 transition-colors"
                                        >
                                            <span className="text-green-200">R</span>
                                            Claim & Post
                                        </button>
                                    </div>

                                    {/* AI Analysis Section */}
                                    {analysis[job.id] && (
                                        <div className="bg-gradient-to-br from-gray-800 to-gray-900 border border-gray-600 rounded-lg p-3 mb-4 text-sm animate-in fade-in slide-in-from-top-2">
                                            <div className="flex items-center gap-2 mb-2 text-yellow-400 font-bold text-xs uppercase tracking-wide">
                                                <SparklesIcon className="w-3 h-3" />
                                                FloScriber Strategy
                                            </div>
                                            <div className="text-gray-300 whitespace-pre-wrap mb-3 leading-relaxed">{analysis[job.id]}</div>
                                            
                                            <button
                                                onClick={() => openProposalStudio(job)}
                                                className="w-full py-2 bg-gradient-to-r from-teal-600 to-teal-500 hover:from-teal-500 hover:to-teal-400 text-white rounded-md text-xs font-bold transition-colors flex items-center justify-center gap-2 shadow-lg"
                                            >
                                                <DocumentTextIcon className="w-4 h-4" />
                                                Draft Winning Proposal
                                            </button>
                                        </div>
                                    )}

                                    <div className="flex gap-2 mt-auto pt-4 border-t border-gray-700/50">
                                        <a 
                                            href={job.url} 
                                            target="_blank" 
                                            rel="noreferrer"
                                            className="flex-1 text-center py-2 rounded-lg bg-gray-700 hover:bg-gray-600 text-white text-sm font-medium transition-colors border border-gray-600 hover:border-gray-500"
                                            title={job.url.includes('google.com') ? "Search for this job on Google" : "View Official Listing"}
                                        >
                                            View Source
                                        </a>
                                        <button 
                                            onClick={() => handleAnalyze(job)}
                                            disabled={!!analysis[job.id] || analyzingId === job.id}
                                            className="flex-1 py-2 rounded-lg bg-gradient-to-r from-blue-600 to-purple-600 hover:from-blue-500 hover:to-purple-500 text-white text-sm font-medium transition-all disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2 shadow-lg shadow-purple-900/20"
                                        >
                                            {analyzingId === job.id ? (
                                                <span className="animate-spin rounded-full h-4 w-4 border-2 border-white border-t-transparent"></span>
                                            ) : (
                                                <>
                                                    <SparklesIcon className="w-4 h-4" />
                                                    {analysis[job.id] ? 'Strategy Ready' : 'How to Win'}
                                                </>
                                            )}
                                        </button>
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}
                </div>
            </div>

            {/* CURATOR / AGENCY MODAL */}
            {isCuratorModalOpen && jobToCurate && (
                <div className="fixed inset-0 z-[80] flex items-center justify-center p-4 bg-black/95 backdrop-blur-xl animate-in zoom-in duration-200">
                    <div className="bg-gray-900 border border-teal-600/30 w-full max-w-2xl rounded-2xl shadow-2xl overflow-hidden">
                        <div className="p-6 bg-gray-800 border-b border-gray-700 flex justify-between items-center">
                            <div>
                                <h3 className="text-xl font-bold text-white">Curator Command Center</h3>
                                <p className="text-gray-400 text-sm">Configure job economics & publish to network.</p>
                            </div>
                            <button onClick={() => setIsCuratorModalOpen(false)} className="text-gray-400 hover:text-white">
                                <XMarkIcon className="w-6 h-6" />
                            </button>
                        </div>
                        
                        <div className="p-6 space-y-6">
                            {postSuccessMsg ? (
                                <div className="p-4 bg-green-500/20 border border-green-500 text-green-400 rounded-lg flex items-center justify-center gap-2 text-lg font-bold">
                                    <CheckIcon className="w-6 h-6" /> {postSuccessMsg}
                                </div>
                            ) : (
                                <>
                                    <div className="bg-gray-950 p-4 rounded-lg border border-gray-700 flex justify-between items-start">
                                        <div>
                                            <div className="text-xs text-gray-500 uppercase font-bold mb-1">Target Lead</div>
                                            <div className="font-bold text-white">{jobToCurate.title}</div>
                                            <div className="text-sm text-blue-400">{jobToCurate.organization}</div>
                                        </div>
                                        <div className="text-right">
                                            <div className="text-xs text-gray-500 uppercase font-bold mb-1">Tech Stack</div>
                                            <div className="text-xs font-mono bg-purple-900/30 text-purple-400 px-2 py-1 rounded">FloScriber AI</div>
                                        </div>
                                    </div>

                                    {/* PROFIT ENGINE UI */}
                                    <div className="space-y-4">
                                        
                                        {/* Lead Source Toggle */}
                                        <div className="bg-gray-800 rounded-lg p-1.5 flex gap-1 border border-gray-700">
                                            <button 
                                                onClick={() => handleSourceChange('platform')}
                                                className={`flex-1 py-2 text-sm font-bold rounded-md transition-colors ${leadSource === 'platform' ? 'bg-teal-600 text-white shadow-md' : 'text-gray-400 hover:text-white'}`}
                                            >
                                                Platform Lead
                                            </button>
                                            <button 
                                                onClick={() => handleSourceChange('expert')}
                                                className={`flex-1 py-2 text-sm font-bold rounded-md transition-colors ${leadSource === 'expert' ? 'bg-purple-600 text-white shadow-md' : 'text-gray-400 hover:text-white'}`}
                                            >
                                                Expert Sourced
                                            </button>
                                        </div>

                                        <div>
                                            <label className="block text-xs font-bold text-gray-400 uppercase mb-2">Total Client Budget (ZAR)</label>
                                            <div className="relative">
                                                <span className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400 font-bold">R</span>
                                                <input 
                                                    type="number" 
                                                    value={clientBudget}
                                                    onChange={e => setClientBudget(e.target.value)}
                                                    className="w-full bg-gray-800 border border-gray-600 rounded-lg p-3 pl-10 text-white focus:ring-2 focus:ring-teal-500 outline-none font-mono font-bold text-lg"
                                                    placeholder="5000"
                                                />
                                            </div>
                                        </div>

                                        <div className="bg-gray-800 rounded-xl p-5 border border-gray-700 shadow-inner">
                                            <div className="flex justify-between items-end mb-4">
                                                <label className="text-sm font-bold text-white">Platform Leverage Split</label>
                                                <div className="text-right">
                                                    <span className="text-teal-400 font-bold text-lg">{platformSplit}%</span>
                                                    <span className="text-gray-500 text-xs ml-2">Platform</span>
                                                    <span className="text-gray-600 mx-2">/</span>
                                                    <span className="text-purple-400 font-bold text-lg">{100 - platformSplit}%</span>
                                                    <span className="text-gray-500 text-xs ml-2">Expert</span>
                                                </div>
                                            </div>
                                            
                                            <input 
                                                type="range" 
                                                min="5" 
                                                max="95" 
                                                value={platformSplit} 
                                                onChange={e => setPlatformSplit(Number(e.target.value))}
                                                className="w-full h-2 bg-gray-700 rounded-lg appearance-none cursor-pointer accent-teal-500"
                                            />
                                            
                                            <div className="flex justify-between text-xs text-gray-500 mt-2">
                                                <span>Expert Favored (Self-Sourced)</span>
                                                <span>Platform Favored (AI Heavy)</span>
                                            </div>
                                        </div>

                                        <div className="grid grid-cols-2 gap-4">
                                            <div className="bg-gradient-to-br from-teal-900/20 to-gray-900 p-4 rounded-xl border border-teal-800/50 text-center">
                                                <div className="text-xs text-teal-500 uppercase font-bold mb-1">Your Net Profit</div>
                                                <div className="text-3xl font-black text-white">R {financials.fee.toFixed(0)}</div>
                                                <div className="text-[10px] text-gray-500 mt-1">Tech & Sourcing Fee</div>
                                            </div>
                                            <div className="bg-gray-800 p-4 rounded-xl border border-gray-700 text-center relative overflow-hidden">
                                                <div className="text-xs text-purple-400 uppercase font-bold mb-1">Expert Payout</div>
                                                <div className="text-3xl font-black text-white">R {financials.payout.toFixed(0)}</div>
                                                
                                                {/* Market Heat Indicator */}
                                                <div className={`mt-2 inline-flex items-center gap-1 px-2 py-1 rounded text-[10px] font-bold uppercase border ${marketHeat.color} ${marketHeat.bg} border-current`}>
                                                    {marketHeat.label}
                                                </div>
                                            </div>
                                        </div>
                                    </div>

                                    <div className="grid grid-cols-2 gap-4 pt-4 border-t border-gray-800">
                                        <div>
                                            <label className="block text-xs font-bold text-gray-400 uppercase mb-2">Target Language</label>
                                            <select 
                                                value={targetLanguage}
                                                onChange={e => setTargetLanguage(e.target.value)}
                                                className="w-full bg-gray-800 border border-gray-600 rounded-lg p-2.5 text-white text-sm"
                                            >
                                                {LANGUAGES.filter(l => l !== 'Auto-Detect').map(l => (
                                                    <option key={l} value={l}>{l}</option>
                                                ))}
                                            </select>
                                        </div>
                                        <div>
                                            <label className="block text-xs font-bold text-gray-400 uppercase mb-2">Min. Tier</label>
                                            <select 
                                                value={requiredTier}
                                                onChange={e => setRequiredTier(e.target.value as FreelancerTier)}
                                                className="w-full bg-gray-800 border border-gray-600 rounded-lg p-2.5 text-white text-sm"
                                            >
                                                <option value="Rookie">Rookie</option>
                                                <option value="Pro">Pro</option>
                                                <option value="Elite">Elite</option>
                                            </select>
                                        </div>
                                    </div>

                                    <button 
                                        onClick={handlePostToNetwork}
                                        disabled={financials.payout <= 0}
                                        className="w-full py-4 bg-white hover:bg-gray-200 text-black font-bold rounded-xl shadow-xl text-lg flex items-center justify-center gap-2 transition-all disabled:opacity-50 disabled:cursor-not-allowed"
                                    >
                                        <SparklesIcon className="w-5 h-5" />
                                        Publish to Marketplace
                                    </button>
                                </>
                            )}
                        </div>
                    </div>
                </div>
            )}

            {/* Proposal Studio Modal (Re-used) */}
            {isProposalModalOpen && currentProposalJob && (
                <div className="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-black/90 backdrop-blur-xl animate-in zoom-in duration-200">
                    <div className="bg-gray-900 border border-gray-700 w-full max-w-4xl h-[90vh] rounded-2xl shadow-2xl flex flex-col overflow-hidden relative">
                        
                        {/* Modal Header */}
                        <div className="p-6 border-b border-gray-800 bg-gray-900 flex justify-between items-center">
                            <div>
                                <h3 className="text-xl font-bold text-white flex items-center gap-2">
                                    <DocumentTextIcon className="w-5 h-5 text-teal-400" />
                                    Proposal Studio
                                </h3>
                                <p className="text-sm text-gray-400 mt-1">Drafting for: <span className="text-white font-medium">{currentProposalJob.organization}</span></p>
                            </div>
                            <button onClick={() => setIsProposalModalOpen(false)} className="text-gray-400 hover:text-white">
                                <XMarkIcon className="w-6 h-6" />
                            </button>
                        </div>

                        <div className="flex-1 flex flex-col lg:flex-row overflow-hidden">
                            {/* Left: Controls */}
                            <div className="w-full lg:w-64 bg-gray-950/50 border-r border-gray-800 p-6 flex flex-col gap-6">
                                <div>
                                    <label className="text-xs font-bold text-gray-500 uppercase tracking-wider mb-3 block">Tone Strategy</label>
                                    <div className="space-y-2">
                                        {(['Professional', 'Persuasive', 'Urgent'] as ProposalTone[]).map(tone => (
                                            <button
                                                key={tone}
                                                onClick={() => handleToneChange(tone)}
                                                disabled={isGeneratingProposal}
                                                className={`w-full text-left px-4 py-3 rounded-lg text-sm font-medium transition-all ${
                                                    selectedTone === tone 
                                                    ? 'bg-teal-600 text-white shadow-lg shadow-teal-900/20' 
                                                    : 'bg-gray-800 text-gray-400 hover:bg-gray-700 hover:text-white'
                                                }`}
                                            >
                                                {tone}
                                            </button>
                                        ))}
                                    </div>
                                </div>

                                <div className="mt-auto space-y-3">
                                    <button 
                                        onClick={handleOpenEmail}
                                        disabled={!proposalData || isGeneratingProposal}
                                        className="w-full py-2 bg-blue-600 hover:bg-blue-500 text-white rounded-lg font-bold text-sm flex items-center justify-center gap-2 transition-colors disabled:opacity-50"
                                    >
                                        Open Email Client
                                    </button>
                                    <button 
                                        onClick={handleDownloadPDF}
                                        disabled={!proposalData || isGeneratingProposal}
                                        className="w-full py-2 bg-gray-800 hover:bg-gray-700 text-white rounded-lg font-bold text-sm flex items-center justify-center gap-2 border border-gray-700 transition-colors disabled:opacity-50"
                                    >
                                        <DownloadIcon className="w-4 h-4" />
                                        Download PDF
                                    </button>
                                </div>
                            </div>

                            {/* Right: Editor */}
                            <div className="flex-1 bg-gray-900 p-6 overflow-y-auto relative">
                                {isGeneratingProposal ? (
                                    <div className="absolute inset-0 flex flex-col items-center justify-center bg-gray-900/80 z-10 backdrop-blur-sm">
                                        <div className="animate-spin rounded-full h-12 w-12 border-t-2 border-b-2 border-teal-500 mb-4"></div>
                                        <p className="text-teal-400 font-medium animate-pulse">AI is crafting your {selectedTone} proposal...</p>
                                    </div>
                                ) : proposalData ? (
                                    <div className="space-y-4 max-w-2xl mx-auto">
                                        {proposalSuccessMsg && (
                                            <div className="bg-green-500/20 border border-green-500/50 text-green-400 px-4 py-2 rounded-lg flex items-center gap-2 animate-in fade-in slide-in-from-top-2">
                                                <CheckIcon className="w-4 h-4" /> {proposalSuccessMsg}
                                            </div>
                                        )}
                                        
                                        <div>
                                            <label className="text-xs text-gray-500 uppercase font-bold mb-1 block">Subject Line</label>
                                            <input 
                                                type="text" 
                                                value={proposalData.subject} 
                                                onChange={e => setProposalData({ ...proposalData, subject: e.target.value })}
                                                className="w-full bg-gray-800 border border-gray-700 rounded-lg p-3 text-white focus:ring-2 focus:ring-teal-500 outline-none font-medium"
                                            />
                                        </div>
                                        <div>
                                            <label className="text-xs text-gray-500 uppercase font-bold mb-1 block">Email Body</label>
                                            <textarea 
                                                value={proposalData.body}
                                                onChange={e => setProposalData({ ...proposalData, body: e.target.value })}
                                                className="w-full h-[50vh] bg-gray-800 border border-gray-700 rounded-lg p-4 text-gray-300 focus:ring-2 focus:ring-teal-500 outline-none resize-none font-mono text-sm leading-relaxed"
                                            />
                                        </div>
                                    </div>
                                ) : (
                                    <div className="flex items-center justify-center h-full text-gray-500">
                                        Select a tone to generate a proposal.
                                    </div>
                                )}
                            </div>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};
