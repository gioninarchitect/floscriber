
import React, { useState, useEffect } from 'react';
import { XMarkIcon } from './icons/XMarkIcon';
import { generateSkillsTest, gradeSkillsTest, getOpenJobs, placeBid, getProfile, upgradeTier, downgradeTier, updateProfileName, exchangeTokensForCash, purchaseTokenBundle, startJobSession, reviewExpertWork, completeJob, withdrawFunds, validateTierCompliance, TIER_REQUIREMENTS, getUserBids, hasUserBidOnJob } from '../services/marketplaceService';
import { ProofreadingJob, FreelancerProfile, FreelancerTier, Bid } from '../types';
import { CheckIcon } from './icons/CheckIcon';
import { SparklesIcon } from './icons/SparklesIcon';
import { PencilIcon } from './icons/PencilIcon';
import { EyeIcon } from './icons/EyeIcon';
import { BriefcaseIcon } from './icons/BriefcaseIcon';
import { LANGUAGES } from '../services/geminiService';

interface PortalProps {
    isOpen: boolean;
    onClose: () => void;
    onOpenJobBoard?: () => void;
}

interface ReviewResult {
    score: number;
    feedback: string;
    correctedVersion: string | null;
    tokens: number;
    xp: number;
    cash: number;
}

export const ProofreaderPortal: React.FC<PortalProps> = ({ isOpen, onClose, onOpenJobBoard }) => {
    // ... (state definitions remain the same)
    const [view, setView] = useState<'onboarding' | 'test' | 'dashboard' | 'workspace'>('onboarding');
    const [tab, setTab] = useState<'jobs' | 'wallet' | 'profile' | 'plans'>('jobs');
    
    // Data State
    const [profile, setProfile] = useState<FreelancerProfile>(getProfile());
    const [jobs, setJobs] = useState<ProofreadingJob[]>([]);
    const [myBids, setMyBids] = useState<Bid[]>([]);
    
    // Job Filtering
    const [filterMyLang, setFilterMyLang] = useState(true);
    
    // Onboarding State
    const [name, setName] = useState('');
    const [language, setLanguage] = useState('Afrikaans'); // Default to Afrikaans
    const [testText, setTestText] = useState('');
    const [correction, setCorrection] = useState('');
    const [isProcessing, setIsProcessing] = useState(false);
    const [gradeResult, setGradeResult] = useState<{ score: number, feedback: string } | null>(null);

    // Bidding State
    const [activeBidJob, setActiveBidJob] = useState<string | null>(null);
    const [bidAmount, setBidAmount] = useState('');
    const [bidTime, setBidTime] = useState('');
    const [bidError, setBidError] = useState<string | null>(null);

    // Workspace State
    const [activeWorkJob, setActiveWorkJob] = useState<ProofreadingJob | null>(null);
    const [editorContent, setEditorContent] = useState('');
    const [showDiff, setShowDiff] = useState(false);

    // Review / Completion State
    const [reviewResult, setReviewResult] = useState<ReviewResult | null>(null);

    useEffect(() => {
        if (isOpen) {
            setJobs(getOpenJobs());
            setMyBids(getUserBids());
            
            // Check for tier compliance (regression logic)
            const compliance = validateTierCompliance();
            if (compliance.demoted) {
                alert(`⚠️ Tier Update: Your Accuracy Score dropped below the threshold for ${compliance.oldTier}. You have been moved to ${compliance.newTier}. Improve your score to regain your rank!`);
            }
            
            setProfile({ ...getProfile() });
        }
    }, [isOpen, view, tab, reviewResult]);

    // ... (keep existing helper functions: startTest, submitTest, handlePlaceBid, handleStartWork, handleSubmitWork, closeSubmissionSummary, handleUpgrade, handleExchangeTokens, handleWithdraw)

    const startTest = async () => {
        if (!name) return;
        setIsProcessing(true);
        setTestText(''); 
        setCorrection('');
        setGradeResult(null);
        try {
            const text = await generateSkillsTest(language);
            setTestText(text);
            setView('test');
        } catch (e) {
            alert("Could not generate test. Check API Key.");
        } finally {
            setIsProcessing(false);
        }
    };

    const submitTest = async () => {
        setIsProcessing(true);
        try {
            const result = await gradeSkillsTest(language, testText, correction);
            setGradeResult(result);
            if (result.score >= 80) {
                updateProfileName(name, language);
                setProfile(getProfile());
                setTimeout(() => setView('dashboard'), 2000);
            }
        } catch (e) {
            alert("Grading failed.");
        } finally {
            setIsProcessing(false);
        }
    };

    const handlePlaceBid = (jobId: string) => {
        setBidError(null);

        // 1. Basic Empty Check
        if (!bidAmount || !bidAmount.trim()) {
            setBidError("Please enter a bid amount.");
            return;
        }

        // 2. Numeric Validation
        const amount = parseFloat(bidAmount);
        if (isNaN(amount)) {
            setBidError("Bid amount must be a valid number.");
            return;
        }
        if (amount <= 0) {
            setBidError("Bid amount must be greater than R0.00.");
            return;
        }

        // 3. Sanity Check against Budget Estimate (Oversight Prevention)
        const job = jobs.find(j => j.id === jobId);
        if (job) {
            // Extract numeric value from estimate string (e.g. "R150.00" -> 150)
            const estimateMatch = job.budgetEstimate.match(/(\d+)/);
            if (estimateMatch) {
                const estimatedMax = parseFloat(estimateMatch[0]);
                // If bid is more than 3x the estimate, warn the user (likely a typo)
                if (amount > estimatedMax * 3) {
                    setBidError(`Bid seems excessively high compared to budget (${job.budgetEstimate}). Check for typos.`);
                    return;
                }
            }
        }

        // 4. Turnaround Time Validation
        if (!bidTime || !bidTime.trim()) {
            setBidError("Please enter a turnaround time (e.g., '2 hours', '1 day').");
            return;
        }
        
        // 5. Length check for turnaround
        if (bidTime.length > 50) {
             setBidError("Turnaround time is too long. Keep it concise.");
             return;
        }

        placeBid(jobId, amount, bidTime, name);
        setActiveBidJob(null);
        setBidAmount('');
        setBidTime('');
        
        // REFRESH DATA
        setJobs(getOpenJobs()); // Job status might have changed to 'Bidding'
        setMyBids(getUserBids()); // Update bid list
        setProfile({ ...getProfile(), xp: profile.xp + 50 }); // Simulate XP update locally before full sync
        
        alert("Bid placed! Job status updated to 'Bidding'. XP Gained +50");
    };

    const handleStartWork = (job: ProofreadingJob) => {
        startJobSession(job.id);
        setActiveWorkJob(job);
        setEditorContent(job.fullText); // Load text into editor
        setView('workspace');
    };

    const handleSubmitWork = async () => {
        if (!activeWorkJob) return;
        
        // Oversight fix: prevent submitting empty work
        if (!editorContent.trim()) {
            alert("Cannot submit empty work. Please complete the translation/proofreading before submitting.");
            return;
        }

        setIsProcessing(true);
        
        try {
            // 1. AI Review
            const review = await reviewExpertWork(activeWorkJob.fullText, editorContent, activeWorkJob.language);
            
            // 2. Calculate Payouts based on score
            const payouts = completeJob(activeWorkJob.id, review.score);
            
            if (payouts) {
                setReviewResult({
                    ...review,
                    ...payouts
                });
            }
        } catch (e) {
            alert("Failed to submit work. Please try again.");
            console.error(e);
        } finally {
            setIsProcessing(false);
        }
    };

    const closeSubmissionSummary = () => {
        setReviewResult(null);
        setActiveWorkJob(null);
        setView('dashboard');
        setTab('jobs'); // Reset to jobs tab
    };

    const handleUpgrade = (tier: FreelancerTier) => {
        if (confirm(`Attempting upgrade to ${tier}...`)) {
            const result = upgradeTier(tier);
            if (result.success) {
                setProfile({ ...getProfile() }); // Refresh
                setTab('profile'); // Go to profile to see shiny new badge
                alert(result.message);
            } else {
                alert(result.message);
            }
        }
    };

    const handleDowngrade = (tier: FreelancerTier) => {
        if (confirm(`Are you sure you want to downgrade to ${tier}? You will lose access to exclusive features.`)) {
            downgradeTier(tier);
            setProfile({ ...getProfile() });
            alert(`Downgraded to ${tier}.`);
        }
    };

    const handleExchangeTokens = () => {
        const amountStr = prompt(`Exchange FloTokens for Cash (Rate: 10 FT = R1.00).\nAvailable: ${profile.tokenBalance} FT\n\nEnter amount to exchange:`);
        if (!amountStr) return;
        const amount = parseInt(amountStr.replace(/,/g, ''), 10);
        
        if (isNaN(amount) || amount <= 0) {
            alert("Invalid amount.");
            return;
        }
        if (profile.tokenBalance < amount) {
            alert("Not enough FloTokens!");
            return;
        }
        
        const cashValue = amount / 10;
        if (confirm(`Exchange ${amount} FT for R${cashValue.toFixed(2)}?`)) {
            exchangeTokensForCash(amount);
            setProfile({ ...getProfile() });
            alert("Exchange successful!");
        }
    };

    const handleBuyTokens = (bundleName: string, cost: number, tokens: number, bonus: number) => {
        if (confirm(`Purchase ${bundleName} for R${cost}? This simulates a Credit Card payment.`)) {
            purchaseTokenBundle(bundleName, cost, tokens, bonus);
            setProfile({ ...getProfile() });
            alert("Purchase successful! Tokens added.");
        }
    };

    const handleWithdraw = () => {
        const amountStr = prompt(`WITHDRAW FUNDS\n\nAvailable Balance: R${profile.walletBalance.toFixed(2)}\n\nEnter amount to withdraw to your linked bank account:`);
        if (!amountStr) return;
        
        const amount = parseFloat(amountStr);
        if (isNaN(amount) || amount <= 0) {
            alert("Invalid amount entered.");
            return;
        }
        
        if (amount > profile.walletBalance) {
            alert("Insufficient funds for this withdrawal.");
            return;
        }

        if (confirm(`Confirm withdrawal of R${amount.toFixed(2)}?`)) {
            if (withdrawFunds(amount)) { 
                alert(`SUCCESS! R${amount.toFixed(2)} is on its way to your bank account.`);
                setProfile({ ...getProfile() }); // Force update
            } else {
                alert("Withdrawal failed.");
            }
        }
    };

    const handleExportCSV = () => {
        if (profile.transactions.length === 0) {
            alert("No transactions to export.");
            return;
        }
        const headers = ["Date,Description,Type,Amount,Currency"];
        const rows = profile.transactions.map(tx => 
            `${new Date(tx.date).toLocaleDateString()},"${tx.description}",${tx.type},${tx.amount},${tx.currency}`
        );
        const csvContent = "data:text/csv;charset=utf-8," + headers.concat(rows).join("\n");
        const encodedUri = encodeURI(csvContent);
        const link = document.createElement("a");
        link.setAttribute("href", encodedUri);
        link.setAttribute("download", `transactions_${new Date().toISOString().split('T')[0]}.csv`);
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
    };

    // --- RENDER HELPERS ---

    const getTierColor = (tier: FreelancerTier) => {
        if (tier === 'Elite') return 'text-yellow-400 border-yellow-500 bg-yellow-900/20';
        if (tier === 'Pro') return 'text-gray-200 border-gray-300 bg-gray-700/50';
        return 'text-teal-400 border-teal-500 bg-teal-900/20';
    };

    const canAccessJob = (jobTier: FreelancerTier, userTier: FreelancerTier) => {
        const tiers = ['Rookie', 'Pro', 'Elite'];
        return tiers.indexOf(userTier) >= tiers.indexOf(jobTier);
    };

    // Filter Logic
    const displayedJobs = jobs.filter(job => {
        if (!filterMyLang) return true;
        // If profile has no languages (unverified), show all or none? Show all for exploration.
        if (profile.languages.length === 0) return true;
        
        // Strict matching: Check if the job language matches any of the profile languages
        return profile.languages.some(lang => {
            // Check substrings to handle "Zulu" vs "isiZulu" vs "Zulu (isiZulu)"
            const l = lang.toLowerCase();
            const j = job.language.toLowerCase();
            return l.includes(j) || j.includes(l);
        });
    });

    // Hero Profile Component
    const renderHeroProfile = () => (
        <div className="animate-in fade-in slide-in-from-right duration-500">
            {/* Hero Header Card */}
            <div className={`rounded-3xl p-8 mb-6 relative overflow-hidden border ${getTierColor(profile.tier)}`}>
                <div className="absolute inset-0 bg-gradient-to-br from-black/80 via-transparent to-white/5 pointer-events-none"></div>
                
                <div className="relative z-10 flex flex-col md:flex-row items-center gap-8">
                    {/* Avatar / Level Ring */}
                    <div className="relative">
                        <div className="w-24 h-24 rounded-full border-4 border-white/10 bg-gray-800 flex items-center justify-center overflow-hidden shadow-2xl">
                             <span className="text-3xl font-bold text-white">{profile.name.charAt(0)}</span>
                        </div>
                        <div className="absolute -bottom-2 -right-2 bg-blue-600 text-white font-bold w-8 h-8 rounded-full flex items-center justify-center border-2 border-gray-900">
                            {profile.level}
                        </div>
                    </div>

                    {/* Stats */}
                    <div className="flex-1 text-center md:text-left space-y-2">
                        <div className="flex items-center justify-center md:justify-start gap-3">
                            <h2 className="text-3xl font-bold text-white">{profile.name}</h2>
                            <span className={`px-3 py-1 rounded-full text-xs font-black uppercase tracking-widest border ${getTierColor(profile.tier)}`}>
                                {profile.tier}
                            </span>
                        </div>
                        <div className="flex items-center gap-4 text-sm text-gray-400 justify-center md:justify-start">
                            <span><i className="fa-solid fa-language text-teal-500 mr-1"></i> {profile.languages.join(', ')}</span>
                            <span><i className="fa-solid fa-clock text-purple-500 mr-1"></i> {profile.jobsCompleted} Jobs</span>
                        </div>
                        
                        {/* XP Bar */}
                        <div className="w-full max-w-sm mt-4">
                            <div className="flex justify-between text-xs text-gray-400 mb-1">
                                <span>XP: {profile.xp}</span>
                                <span>Next: {profile.nextLevelXp}</span>
                            </div>
                            <div className="h-2 bg-gray-700 rounded-full overflow-hidden">
                                <div className="h-full bg-gradient-to-r from-teal-400 to-purple-600" style={{ width: `${(profile.xp / profile.nextLevelXp) * 100}%` }}></div>
                            </div>
                        </div>
                    </div>
                </div>
            </div>

            {/* Stat Cards */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6">
                <div className="bg-gray-800 p-4 rounded-xl border border-gray-700 text-center">
                    <div className="text-2xl font-bold text-green-400">{profile.accuracyScore}%</div>
                    <div className="text-xs text-gray-500 uppercase font-bold">Accuracy</div>
                </div>
                <div className="bg-gray-800 p-4 rounded-xl border border-gray-700 text-center">
                    <div className="text-2xl font-bold text-blue-400">Top 5%</div>
                    <div className="text-xs text-gray-500 uppercase font-bold">Speed Rank</div>
                </div>
                <div className="bg-gray-800 p-4 rounded-xl border border-gray-700 text-center">
                    <div className="text-2xl font-bold text-yellow-400 flex items-center justify-center gap-1">
                        <SparklesIcon className="w-5 h-5" />
                        {profile.tokenBalance}
                    </div>
                    <div className="text-xs text-gray-500 uppercase font-bold">FloTokens</div>
                </div>
                <div className="bg-gray-800 p-4 rounded-xl border border-gray-700 text-center flex flex-col items-center justify-center cursor-pointer hover:bg-gray-700 transition-colors" onClick={() => setTab('wallet')}>
                     <span className="text-teal-400 font-bold">Wallet &rarr;</span>
                </div>
            </div>

            {/* Badges */}
            <h3 className="text-lg font-bold text-gray-300 mb-3">Trophy Case</h3>
            <div className="flex gap-4 overflow-x-auto pb-6 border-b border-gray-800 mb-6">
                {profile.badges.map((badge, idx) => (
                    <div key={idx} className="flex-shrink-0 w-24 h-24 bg-gray-800 rounded-xl border border-gray-700 flex flex-col items-center justify-center p-2 text-center group hover:border-teal-500 transition-colors">
                        <div className="w-10 h-10 bg-gray-900 rounded-full flex items-center justify-center mb-2 text-xl shadow-inner">
                            🏆
                        </div>
                        <span className="text-xs font-medium text-gray-400 group-hover:text-white leading-tight">{badge}</span>
                    </div>
                ))}
                 <div className="flex-shrink-0 w-24 h-24 border-2 border-dashed border-gray-700 rounded-xl flex items-center justify-center opacity-50">
                    <span className="text-xs text-gray-500">Locked</span>
                 </div>
            </div>

            {/* Active Bids Section */}
            <div>
                <h3 className="text-lg font-bold text-gray-300 mb-3 flex items-center gap-2">
                    <BriefcaseIcon className="w-5 h-5 text-teal-500" />
                    My Active Bids
                </h3>
                {myBids.length === 0 ? (
                    <div className="bg-gray-800/50 rounded-xl p-6 text-center text-gray-500 italic border border-gray-700">
                        No active bids placed yet. Visit the Job Board to get started.
                    </div>
                ) : (
                    <div className="bg-gray-900 rounded-xl border border-gray-700 overflow-hidden">
                        <table className="w-full text-left">
                            <thead className="bg-gray-800 text-gray-400 text-xs uppercase">
                                <tr>
                                    <th className="px-4 py-3">Job ID</th>
                                    <th className="px-4 py-3">Amount</th>
                                    <th className="px-4 py-3">Turnaround</th>
                                    <th className="px-4 py-3 text-right">Status</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-gray-800">
                                {myBids.map(bid => (
                                    <tr key={bid.id} className="hover:bg-gray-800/50">
                                        <td className="px-4 py-3 font-mono text-sm text-blue-300">{bid.jobId.slice(0, 10)}...</td>
                                        <td className="px-4 py-3 font-bold text-white">R {bid.amount}</td>
                                        <td className="px-4 py-3 text-gray-400 text-sm">{bid.turnaroundTime}</td>
                                        <td className="px-4 py-3 text-right">
                                            <span className={`px-2 py-1 rounded text-[10px] font-bold uppercase border ${
                                                bid.status === 'Accepted' ? 'bg-green-900/30 text-green-400 border-green-800' :
                                                bid.status === 'Rejected' ? 'bg-red-900/30 text-red-400 border-red-800' :
                                                'bg-yellow-900/30 text-yellow-400 border-yellow-800'
                                            }`}>
                                                {bid.status}
                                            </span>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}
            </div>
        </div>
    );

    // WORKSPACE COMPONENT (The "Tools" you requested)
    const renderWorkspace = () => {
        if (!activeWorkJob) return null;

        return (
            <div className="flex flex-col h-full bg-gray-950 animate-in fade-in duration-300 relative">
                
                {/* AI Review Processing Overlay */}
                {isProcessing && (
                    <div className="absolute inset-0 z-50 bg-black/80 backdrop-blur-sm flex flex-col items-center justify-center animate-in fade-in">
                        <div className="w-20 h-20 border-4 border-teal-500 border-t-transparent rounded-full animate-spin mb-4"></div>
                        <h3 className="text-2xl font-bold text-white">AI Editor is Reviewing...</h3>
                        <p className="text-gray-400">Comparing your work against gold-standard translations.</p>
                    </div>
                )}

                {/* Toolbar */}
                <div className="h-16 border-b border-gray-800 bg-gray-900 flex items-center justify-between px-6">
                    <div className="flex items-center gap-4">
                        <button onClick={() => setView('dashboard')} className="text-gray-400 hover:text-white">
                            <i className="fa-solid fa-arrow-left"></i>
                        </button>
                        <div>
                            <h3 className="font-bold text-white">{activeWorkJob.id} - {activeWorkJob.language}</h3>
                            <div className="flex items-center gap-2 text-xs text-green-400">
                                <span className="w-2 h-2 rounded-full bg-green-500 animate-pulse"></span>
                                In Progress
                            </div>
                        </div>
                    </div>
                    <div className="flex items-center gap-3">
                         <div className="hidden md:flex bg-gray-800 rounded-lg p-1">
                            <button 
                                onClick={() => setShowDiff(false)}
                                className={`px-3 py-1.5 rounded-md text-xs font-bold transition-colors ${!showDiff ? 'bg-teal-600 text-white' : 'text-gray-400 hover:text-white'}`}
                            >
                                <PencilIcon className="w-3 h-3 inline mr-1" /> Edit
                            </button>
                            <button 
                                onClick={() => setShowDiff(true)}
                                className={`px-3 py-1.5 rounded-md text-xs font-bold transition-colors ${showDiff ? 'bg-teal-600 text-white' : 'text-gray-400 hover:text-white'}`}
                            >
                                <EyeIcon className="w-3 h-3 inline mr-1" /> Diff View
                            </button>
                         </div>
                        
                        <button 
                            onClick={handleSubmitWork}
                            className="px-4 py-2 bg-green-600 hover:bg-green-500 text-white text-sm font-bold rounded-lg flex items-center gap-2"
                        >
                             <CheckIcon className="w-4 h-4" />
                             Submit for Grading
                        </button>
                    </div>
                </div>

                {/* Editor Surface */}
                <div className="flex-1 flex overflow-hidden">
                    {/* Source Column */}
                    <div className="w-1/2 border-r border-gray-800 flex flex-col">
                        <div className="p-3 bg-gray-900/50 text-xs font-bold text-gray-500 uppercase tracking-wider">
                            Original Source
                        </div>
                        <div className="flex-1 p-6 overflow-y-auto text-gray-400 leading-relaxed font-serif text-lg">
                            {activeWorkJob.fullText}
                        </div>
                    </div>

                    {/* Editor Column */}
                    <div className="w-1/2 flex flex-col bg-gray-900">
                         <div className="p-3 bg-gray-900/50 text-xs font-bold text-teal-500 uppercase tracking-wider flex justify-between">
                            <span>Your Translation (Editable)</span>
                            <span className="text-gray-600">Autosaved</span>
                        </div>
                        
                        {showDiff ? (
                             <div className="flex-1 p-6 overflow-y-auto font-serif text-lg leading-relaxed">
                                {/* Simulated Diff View */}
                                <span className="text-gray-500 line-through decoration-red-500/50">Ukukhanya kwezwe</span> 
                                <span className="bg-green-900/30 text-green-300 px-1 rounded"> Ukukhanya komhlaba</span> 
                                <span className="text-gray-300"> kwakunjengemini enkulu.</span>
                             </div>
                        ) : (
                            <textarea 
                                value={editorContent}
                                onChange={(e) => setEditorContent(e.target.value)}
                                className="flex-1 p-6 bg-transparent text-gray-200 outline-none resize-none font-serif text-lg leading-relaxed focus:bg-gray-800/30 transition-colors"
                                spellCheck="false"
                            />
                        )}
                        
                        {/* Status Bar */}
                        <div className="h-10 border-t border-gray-800 flex items-center justify-between px-4 text-xs text-gray-500">
                            <div>Word Count: {editorContent.split(' ').length}</div>
                            <div className="flex gap-4">
                                <span className="text-teal-500">Auto-Save On</span>
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        );
    };

    const renderWallet = () => (
        <div className="space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-500">
            {/* Balance Cards */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="bg-gradient-to-br from-green-900 to-gray-900 p-6 rounded-2xl border border-green-800 relative overflow-hidden shadow-xl">
                    <div className="relative z-10">
                        <div className="text-sm text-green-400 font-bold uppercase mb-1 flex items-center gap-2">
                            <i className="fa-solid fa-wallet"></i> Available Balance
                        </div>
                        <div className="text-5xl font-black text-white mb-4 tracking-tight">R {profile.walletBalance.toFixed(2)}</div>
                        <div className="flex justify-between items-end">
                            <div className="text-xs text-gray-400">Pending: <span className="text-gray-300">R {profile.pendingBalance.toFixed(2)}</span></div>
                            <button 
                                onClick={handleWithdraw}
                                className="px-6 py-2 bg-green-500 hover:bg-green-400 text-black font-extrabold rounded-lg transition-colors shadow-lg shadow-green-900/50 text-sm transform hover:-translate-y-0.5 active:translate-y-0"
                            >
                                Withdraw Funds
                            </button>
                        </div>
                    </div>
                </div>

                <div className="bg-gradient-to-br from-yellow-900 to-gray-900 p-6 rounded-2xl border border-yellow-800 relative overflow-hidden shadow-xl">
                    <div className="relative z-10">
                        <div className="text-sm text-yellow-400 font-bold uppercase mb-1 flex items-center gap-2">
                            <SparklesIcon className="w-4 h-4" /> FloTokens
                        </div>
                        <div className="text-5xl font-black text-white mb-4 tracking-tight flex items-center gap-2">
                            {profile.tokenBalance.toLocaleString()}
                        </div>
                        <div className="flex justify-between items-end">
                            <div className="text-xs text-gray-400">10 FT = R1.00 (Pegged)</div>
                            <button 
                                onClick={handleExchangeTokens}
                                className="px-6 py-2 bg-yellow-600 hover:bg-yellow-500 text-white font-bold rounded-lg transition-colors shadow-lg shadow-yellow-900/50 text-sm"
                            >
                                Exchange for Cash
                            </button>
                        </div>
                    </div>
                </div>
            </div>

            {/* Token Store */}
            <div>
                <h3 className="text-xl font-bold text-white mb-4 flex items-center gap-2">
                    <i className="fa-solid fa-store text-yellow-400"></i> Token Store
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                    {/* Starter Bundle */}
                    <div className="bg-gray-800 border border-gray-700 rounded-xl p-6 flex flex-col items-center text-center hover:border-gray-500 transition-all group">
                        <div className="w-16 h-16 bg-gray-700 rounded-full flex items-center justify-center mb-4 group-hover:scale-110 transition-transform">
                            <i className="fa-solid fa-coins text-2xl text-gray-400"></i>
                        </div>
                        <h4 className="text-lg font-bold text-white">Handful of Tokens</h4>
                        <div className="text-3xl font-black text-white mt-2">R50</div>
                        <div className="text-sm text-gray-400 mt-2 font-bold">500 FT</div>
                        <button 
                            onClick={() => handleBuyTokens('Handful of Tokens', 50, 500, 0)}
                            className="w-full mt-6 py-2 bg-gray-700 hover:bg-gray-600 text-white font-bold rounded-lg transition-colors"
                        >
                            Buy Now
                        </button>
                    </div>

                    {/* Pro Bundle */}
                    <div className="bg-gradient-to-b from-blue-900/30 to-gray-800 border border-blue-500/50 rounded-xl p-6 flex flex-col items-center text-center hover:border-blue-400 transition-all transform hover:-translate-y-1 relative overflow-hidden group">
                        <div className="absolute top-0 right-0 bg-blue-600 text-white text-xs font-bold px-3 py-1 rounded-bl-lg">POPULAR</div>
                        <div className="w-16 h-16 bg-blue-900/50 rounded-full flex items-center justify-center mb-4 group-hover:scale-110 transition-transform shadow-lg shadow-blue-500/20">
                            <i className="fa-solid fa-sack-dollar text-2xl text-blue-400"></i>
                        </div>
                        <h4 className="text-lg font-bold text-white">Sack of Tokens</h4>
                        <div className="text-3xl font-black text-blue-300 mt-2">R200</div>
                        <div className="text-sm text-gray-300 mt-2 font-bold flex items-center gap-1">
                            2,000 FT <span className="text-green-400 text-xs">+ 200 Bonus</span>
                        </div>
                        <button 
                            onClick={() => handleBuyTokens('Sack of Tokens', 200, 2000, 200)}
                            className="w-full mt-6 py-2 bg-blue-600 hover:bg-blue-500 text-white font-bold rounded-lg transition-colors shadow-lg"
                        >
                            Buy Now
                        </button>
                    </div>

                    {/* Whale Bundle */}
                    <div className="bg-gradient-to-b from-purple-900/30 to-gray-800 border border-purple-500/50 rounded-xl p-6 flex flex-col items-center text-center hover:border-purple-400 transition-all transform hover:-translate-y-1 relative overflow-hidden group shadow-2xl">
                        <div className="absolute top-0 right-0 bg-purple-600 text-white text-xs font-bold px-3 py-1 rounded-bl-lg">BEST VALUE</div>
                        <div className="w-16 h-16 bg-purple-900/50 rounded-full flex items-center justify-center mb-4 group-hover:scale-110 transition-transform shadow-lg shadow-purple-500/20">
                            <i className="fa-solid fa-gem text-2xl text-purple-400"></i>
                        </div>
                        <h4 className="text-lg font-bold text-white">Chest of Tokens</h4>
                        <div className="text-3xl font-black text-purple-300 mt-2">R500</div>
                        <div className="text-sm text-gray-300 mt-2 font-bold flex items-center gap-1">
                            5,000 FT <span className="text-green-400 text-xs">+ 1,000 Bonus</span>
                        </div>
                        <button 
                            onClick={() => handleBuyTokens('Chest of Tokens', 500, 5000, 1000)}
                            className="w-full mt-6 py-2 bg-gradient-to-r from-purple-600 to-pink-600 hover:from-purple-500 hover:to-pink-500 text-white font-bold rounded-lg transition-colors shadow-lg"
                        >
                            Buy Now
                        </button>
                    </div>
                </div>
            </div>

            {/* Detailed Transaction History */}
            <div className="bg-gray-900 rounded-2xl border border-gray-800 overflow-hidden shadow-xl">
                <div className="p-5 border-b border-gray-800 flex justify-between items-center bg-gray-800/30">
                    <h3 className="font-bold text-gray-200 text-lg">Transaction History</h3>
                    <button 
                        onClick={handleExportCSV}
                        className="text-xs text-teal-400 hover:text-teal-300 font-medium"
                    >
                        Export CSV
                    </button>
                </div>
                <div className="max-h-[400px] overflow-y-auto">
                    <table className="w-full text-left border-collapse">
                        <thead className="bg-gray-800/50 sticky top-0 z-10 backdrop-blur-md">
                            <tr>
                                <th className="p-4 text-xs font-bold text-gray-500 uppercase tracking-wider">Date</th>
                                <th className="p-4 text-xs font-bold text-gray-500 uppercase tracking-wider">Description</th>
                                <th className="p-4 text-xs font-bold text-gray-500 uppercase tracking-wider">Type</th>
                                <th className="p-4 text-xs font-bold text-gray-500 uppercase tracking-wider text-right">Amount</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-800">
                            {profile.transactions.map(tx => (
                                <tr key={tx.id} className="hover:bg-gray-800/30 transition-colors group">
                                    <td className="p-4 text-gray-400 text-sm whitespace-nowrap font-mono">
                                        {new Date(tx.date).toLocaleDateString()}
                                    </td>
                                    <td className="p-4 text-gray-200 font-medium group-hover:text-white transition-colors">
                                        {tx.description}
                                    </td>
                                    <td className="p-4 whitespace-nowrap">
                                        <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded text-[10px] font-bold uppercase tracking-wide border ${
                                            tx.type === 'Credit' 
                                            ? 'bg-green-900/20 text-green-400 border-green-900/50' 
                                            : 'bg-red-900/20 text-red-400 border-red-900/50'
                                        }`}>
                                            {tx.type === 'Credit' ? <i className="fa-solid fa-arrow-down text-[8px]"></i> : <i className="fa-solid fa-arrow-up text-[8px]"></i>}
                                            {tx.type}
                                        </span>
                                    </td>
                                    <td className={`p-4 text-right font-bold font-mono whitespace-nowrap ${
                                        tx.type === 'Credit' ? 'text-green-400' : 'text-gray-300'
                                    }`}>
                                        {tx.type === 'Credit' ? '+' : '-'}{tx.currency === 'ZAR' ? 'R' : ''} {tx.amount.toFixed(2)} {tx.currency === 'FloTokens' ? 'FT' : ''}
                                    </td>
                                </tr>
                            ))}
                            {profile.transactions.length === 0 && (
                                <tr>
                                    <td colSpan={4} className="p-12 text-center text-gray-500 italic">
                                        No transactions recorded yet.
                                    </td>
                                </tr>
                            )}
                        </tbody>
                    </table>
                </div>
            </div>

            {/* Progression & Tiers */}
            <div>
                <div className="flex items-center justify-between mb-6 mt-8">
                    <h3 className="text-xl font-bold text-white">Membership Progression</h3>
                    <div className="flex items-center gap-2 text-sm text-gray-400 bg-gray-800 px-3 py-1 rounded-full border border-gray-700">
                        <span>Current Level:</span>
                        <span className="text-white font-bold">{profile.level}</span>
                        <span className="w-px h-3 bg-gray-600 mx-1"></span>
                        <span className="text-teal-400 font-bold">{Math.round((profile.xp / profile.nextLevelXp) * 100)}% to Level {profile.level + 1}</span>
                    </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                    {/* Rookie */}
                    <div className={`relative p-1 rounded-2xl ${profile.tier === 'Rookie' ? 'bg-gradient-to-b from-teal-500 to-gray-800' : 'bg-gray-800 border border-gray-700'}`}>
                        <div className={`h-full bg-gray-900 rounded-xl p-6 flex flex-col ${profile.tier === 'Rookie' ? 'm-[1px]' : ''}`}>
                            <div className="flex justify-between items-start mb-4">
                                <h4 className="text-2xl font-black text-white">Rookie</h4>
                                {profile.tier === 'Rookie' && <span className="bg-teal-500 text-black text-xs font-bold px-2 py-1 rounded">CURRENT</span>}
                            </div>
                            <div className="text-3xl font-bold text-gray-400 mb-6">Free</div>
                            <ul className="space-y-3 text-sm text-gray-400 mb-8 flex-1">
                                <li className="flex items-center gap-2"><i className="fa-solid fa-check text-teal-500"></i> Access to Standard Jobs</li>
                                <li className="flex items-center gap-2"><i className="fa-solid fa-check text-teal-500"></i> 10% Platform Fee</li>
                                <li className="flex items-center gap-2"><i className="fa-solid fa-check text-teal-500"></i> Standard Payouts (7 Days)</li>
                            </ul>
                            <button 
                                onClick={() => handleDowngrade('Rookie')}
                                disabled={profile.tier === 'Rookie'} 
                                className={`w-full py-3 rounded-lg font-bold transition-all ${profile.tier === 'Rookie' ? 'bg-gray-800 text-gray-500 cursor-default' : 'bg-gray-800 text-gray-500 hover:bg-gray-700'}`}
                            >
                                {profile.tier === 'Rookie' ? 'Active Plan' : 'Downgrade'}
                            </button>
                        </div>
                    </div>

                    {/* Pro */}
                    <div className={`relative p-1 rounded-2xl ${profile.tier === 'Pro' ? 'bg-gradient-to-b from-teal-500 to-gray-800 shadow-[0_0_20px_rgba(20,184,166,0.3)]' : 'bg-gray-800 border border-gray-700'}`}>
                        <div className={`h-full bg-gray-900 rounded-xl p-6 flex flex-col ${profile.tier === 'Pro' ? 'm-[1px]' : ''}`}>
                            <div className="flex justify-between items-start mb-4">
                                <div>
                                    <h4 className="text-2xl font-black text-white">Pro</h4>
                                    <div className="text-[10px] text-gray-400 mt-1 uppercase tracking-wide font-bold">
                                        Req: Level {TIER_REQUIREMENTS['Pro'].minLevel} & {TIER_REQUIREMENTS['Pro'].minScore}% Score
                                    </div>
                                </div>
                                {profile.tier === 'Pro' && <span className="bg-teal-500 text-black text-xs font-bold px-2 py-1 rounded">CURRENT</span>}
                            </div>
                            <div className="text-3xl font-bold text-teal-400 mb-6">R150<span className="text-base text-gray-500 font-normal">/mo</span></div>
                            <ul className="space-y-3 text-sm text-gray-300 mb-8 flex-1">
                                <li className="flex items-center gap-2"><i className="fa-solid fa-check text-teal-400"></i> <b>Higher Pay Rates</b></li>
                                <li className="flex items-center gap-2"><i className="fa-solid fa-check text-teal-400"></i> Reduced 5% Platform Fee</li>
                                <li className="flex items-center gap-2"><i className="fa-solid fa-check text-teal-400"></i> Verified Expert Badge</li>
                            </ul>
                            
                            {profile.tier === 'Pro' ? (
                                <button disabled className="w-full py-3 bg-gray-800 text-teal-500 font-bold rounded-lg cursor-default border border-teal-500/30">Active Plan</button>
                            ) : profile.tier === 'Elite' ? (
                                <button onClick={() => handleDowngrade('Pro')} className="w-full py-3 bg-gray-800 hover:bg-gray-700 text-gray-400 font-bold rounded-lg transition-colors">Downgrade to Pro</button>
                            ) : (
                                <button 
                                    onClick={() => handleUpgrade('Pro')} 
                                    disabled={profile.level < TIER_REQUIREMENTS['Pro'].minLevel}
                                    className={`w-full py-3 font-bold rounded-lg shadow-lg transition-all transform hover:-translate-y-1 ${
                                        profile.level < TIER_REQUIREMENTS['Pro'].minLevel 
                                        ? 'bg-gray-800 text-gray-600 cursor-not-allowed shadow-none hover:translate-y-0' 
                                        : 'bg-teal-600 hover:bg-teal-500 text-white shadow-teal-900/50'
                                    }`}
                                >
                                    {profile.level < TIER_REQUIREMENTS['Pro'].minLevel ? `Locked (Lvl ${TIER_REQUIREMENTS['Pro'].minLevel})` : 'Upgrade to Pro'}
                                </button>
                            )}
                        </div>
                    </div>

                    {/* Elite */}
                    <div className={`relative p-1 rounded-2xl ${profile.tier === 'Elite' ? 'bg-gradient-to-b from-yellow-500 to-gray-800 shadow-[0_0_20px_rgba(234,179,8,0.3)]' : 'bg-gray-800 border border-gray-700'}`}>
                        <div className={`h-full bg-gray-900 rounded-xl p-6 flex flex-col ${profile.tier === 'Elite' ? 'm-[1px]' : ''}`}>
                            <div className="flex justify-between items-start mb-4">
                                <div>
                                    <h4 className="text-2xl font-black text-yellow-400">Elite</h4>
                                    <div className="text-[10px] text-gray-400 mt-1 uppercase tracking-wide font-bold">
                                        Req: Level {TIER_REQUIREMENTS['Elite'].minLevel} & {TIER_REQUIREMENTS['Elite'].minScore}% Score
                                    </div>
                                </div>
                                {profile.tier === 'Elite' && <span className="bg-yellow-500 text-black text-xs font-bold px-2 py-1 rounded">CURRENT</span>}
                            </div>
                            <div className="text-3xl font-bold text-yellow-200 mb-6">R450<span className="text-base text-gray-500 font-normal">/mo</span></div>
                            <ul className="space-y-3 text-sm text-gray-300 mb-8 flex-1">
                                <li className="flex items-center gap-2"><i className="fa-solid fa-star text-yellow-400"></i> <b>Exclusive Gov Tenders</b></li>
                                <li className="flex items-center gap-2"><i className="fa-solid fa-check text-yellow-400"></i> <b>0% Platform Fee</b></li>
                                <li className="flex items-center gap-2"><i className="fa-solid fa-bolt text-yellow-400"></i> Instant 24h Payouts</li>
                            </ul>
                            {profile.tier === 'Elite' ? (
                                <button disabled className="w-full py-3 bg-gray-800 text-yellow-400 font-bold rounded-lg cursor-default border border-yellow-500/30">Active Plan</button>
                            ) : (
                                <button 
                                    onClick={() => handleUpgrade('Elite')} 
                                    disabled={profile.level < TIER_REQUIREMENTS['Elite'].minLevel}
                                    className={`w-full py-3 font-bold rounded-lg shadow-lg transition-all transform hover:-translate-y-1 ${
                                        profile.level < TIER_REQUIREMENTS['Elite'].minLevel 
                                        ? 'bg-gray-800 text-gray-600 cursor-not-allowed shadow-none hover:translate-y-0' 
                                        : 'bg-gradient-to-r from-yellow-600 to-yellow-500 hover:from-yellow-500 hover:to-yellow-400 text-black shadow-yellow-900/50'
                                    }`}
                                >
                                    {profile.level < TIER_REQUIREMENTS['Elite'].minLevel ? `Locked (Lvl ${TIER_REQUIREMENTS['Elite'].minLevel})` : 'Go Elite'}
                                </button>
                            )}
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );

    if (!isOpen) return null;

    return (
        <div className="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-black/90 backdrop-blur-xl animate-in fade-in duration-300">
            <div className="bg-gray-950 border border-gray-800 w-full max-w-6xl h-[90vh] rounded-3xl shadow-2xl flex flex-col overflow-hidden relative">
                
                {/* Close Button (Hidden in Workspace for immersion) */}
                {view !== 'workspace' && !reviewResult && (
                    <button onClick={onClose} className="absolute top-4 right-4 z-50 p-2 bg-gray-800/80 hover:bg-red-900/50 rounded-full text-gray-400 hover:text-white transition-colors">
                        <XMarkIcon className="w-6 h-6" />
                    </button>
                )}

                {/* VIEW 1: ONBOARDING */}
                {view !== 'dashboard' && view !== 'workspace' && (
                    <div className="flex-1 flex flex-col items-center justify-center p-8">
                         {view === 'onboarding' && (
                            <div className="max-w-md w-full text-center space-y-8 animate-in zoom-in duration-300">
                                <div className="w-20 h-20 bg-gradient-to-br from-teal-500 to-purple-600 rounded-2xl mx-auto flex items-center justify-center shadow-lg shadow-purple-900/50">
                                    <CheckIcon className="w-10 h-10 text-white" />
                                </div>
                                <div>
                                    <h2 className="text-4xl font-black text-white mb-2">PolyExpert <span className="text-transparent bg-clip-text bg-gradient-to-r from-teal-400 to-purple-500">Network</span></h2>
                                    <p className="text-gray-400">Prove your skills. Earn FloTokens or ZAR. Level up.</p>
                                </div>
                                <div className="bg-gray-900 p-6 rounded-2xl border border-gray-800 text-left space-y-4">
                                     <input 
                                        type="text" 
                                        value={name} 
                                        onChange={e => setName(e.target.value)}
                                        className="w-full bg-gray-800 border border-gray-700 rounded-xl p-4 text-white focus:ring-2 focus:ring-teal-500 outline-none" 
                                        placeholder="Your Name / Handle"
                                    />
                                    <select 
                                        value={language} 
                                        onChange={e => setLanguage(e.target.value)}
                                        className="w-full bg-gray-800 border border-gray-700 rounded-xl p-4 text-white focus:ring-2 focus:ring-teal-500 outline-none"
                                    >
                                        {LANGUAGES.filter(lang => lang !== 'Auto-Detect').map(lang => (
                                            <option key={lang} value={lang}>{lang}</option>
                                        ))}
                                    </select>
                                </div>
                                <button 
                                    onClick={startTest}
                                    disabled={!name || isProcessing}
                                    className="w-full py-4 bg-teal-600 hover:bg-teal-500 text-white font-bold text-lg rounded-xl transition-all shadow-lg shadow-teal-900/30 disabled:opacity-50"
                                >
                                    {isProcessing ? "Generating..." : "Start Skill Scan"}
                                </button>
                            </div>
                         )}

                         {view === 'test' && (
                             <div className="max-w-2xl w-full space-y-6 animate-in slide-in-from-right duration-300">
                                <div className="flex justify-between items-center mb-4">
                                    <h3 className="text-2xl font-bold text-white">Find the Errors <span className="text-teal-400">({language})</span></h3>
                                    <button onClick={startTest} className="text-xs text-gray-400 hover:text-white underline">Regenerate Test</button>
                                </div>
                                <div className="bg-gray-900 border border-red-900/50 p-8 rounded-2xl font-serif text-xl italic text-gray-300">
                                    "{testText}"
                                </div>
                                <textarea 
                                    value={correction}
                                    onChange={e => setCorrection(e.target.value)}
                                    className="w-full h-40 bg-gray-900 border border-gray-700 rounded-2xl p-6 text-white focus:ring-2 focus:ring-teal-500 outline-none text-lg"
                                    placeholder="Type the corrected version here..."
                                />
                                {gradeResult ? (
                                    <div className={`p-6 rounded-2xl border ${gradeResult.score >= 80 ? 'bg-green-900/20 border-green-500' : 'bg-red-900/20 border-red-500'} text-center`}>
                                        <div className="text-3xl font-black mb-2">{gradeResult.score}%</div>
                                        <p>{gradeResult.feedback}</p>
                                    </div>
                                ) : (
                                    <button 
                                        onClick={submitTest}
                                        disabled={isProcessing}
                                        className="w-full py-4 bg-blue-600 hover:bg-blue-500 text-white font-bold rounded-xl"
                                    >
                                        {isProcessing ? "AI Proctor Grading..." : "Submit"}
                                    </button>
                                )}
                             </div>
                         )}
                    </div>
                )}

                {/* VIEW 4: WORKSPACE */}
                {view === 'workspace' && renderWorkspace()}

                {/* SUBMISSION RESULT & FEEDBACK SUMMARY */}
                {reviewResult && (
                    <div className="absolute inset-0 z-[90] bg-black/95 flex items-center justify-center p-4 animate-in zoom-in duration-300 overflow-y-auto">
                        <div className="bg-gradient-to-br from-gray-900 to-black border border-gray-700 rounded-3xl w-full max-w-2xl p-8 shadow-2xl relative">
                            
                            <div className="text-center mb-6">
                                <div className={`inline-flex items-center justify-center w-20 h-20 rounded-full mb-4 border-4 ${reviewResult.score >= 8 ? 'border-green-500 bg-green-900/30' : 'border-yellow-500 bg-yellow-900/30'}`}>
                                    <span className="text-4xl font-black text-white">{reviewResult.score}</span>
                                </div>
                                <h2 className="text-3xl font-bold text-white">Quality Assessment</h2>
                                <p className="text-gray-400">Graded by AI Senior Editor</p>
                            </div>

                            <div className="space-y-6 mb-8">
                                <div className="bg-gray-800/50 p-6 rounded-xl border border-gray-700">
                                    <h4 className="text-sm font-bold text-gray-400 uppercase mb-2">Editor Feedback</h4>
                                    <p className="text-gray-200 leading-relaxed italic">"{reviewResult.feedback}"</p>
                                </div>

                                {reviewResult.correctedVersion && (
                                    <div className="bg-gray-800/50 p-6 rounded-xl border border-red-900/30">
                                        <h4 className="text-sm font-bold text-red-400 uppercase mb-2">Correction Suggested</h4>
                                        <p className="text-gray-300 font-serif leading-relaxed text-sm bg-black/30 p-3 rounded">{reviewResult.correctedVersion}</p>
                                    </div>
                                )}

                                <div className="grid grid-cols-2 gap-4">
                                    <div className="bg-green-900/20 p-4 rounded-xl border border-green-800/50 text-center">
                                        <div className="text-xs text-green-400 uppercase font-bold">Earned Cash</div>
                                        <div className="text-2xl font-bold text-white">R {reviewResult.cash}</div>
                                    </div>
                                    <div className="bg-yellow-900/20 p-4 rounded-xl border border-yellow-800/50 text-center">
                                        <div className="text-xs text-yellow-400 uppercase font-bold">Earned Tokens</div>
                                        <div className="text-2xl font-bold text-white">+{reviewResult.tokens} FT</div>
                                    </div>
                                </div>
                            </div>

                            <button
                                onClick={closeSubmissionSummary}
                                className="w-full py-4 bg-white hover:bg-gray-200 text-black font-bold rounded-xl transition-colors shadow-lg"
                            >
                                Complete Job & Return
                            </button>
                        </div>
                    </div>
                )}

                {/* VIEW 3: MAIN DASHBOARD */}
                {view === 'dashboard' && (
                    <div className="flex h-full">
                        {/* Sidebar */}
                        <div className="w-64 bg-gray-900 border-r border-gray-800 p-6 flex flex-col gap-2">
                             <div className="mb-8 px-2">
                                <h2 className="font-black text-xl text-white">PolyExpert <span className="text-teal-500">Network</span></h2>
                             </div>
                             
                             <button onClick={() => setTab('jobs')} className={`text-left px-4 py-3 rounded-xl font-bold transition-all flex items-center gap-3 ${tab === 'jobs' ? 'bg-teal-600 text-white shadow-lg shadow-teal-900/20' : 'text-gray-400 hover:bg-gray-800 hover:text-white'}`}>
                                <i className="fa-solid fa-briefcase"></i> Job Board
                             </button>
                             <button onClick={() => setTab('profile')} className={`text-left px-4 py-3 rounded-xl font-bold transition-all flex items-center gap-3 ${tab === 'profile' ? 'bg-purple-600 text-white shadow-lg shadow-purple-900/20' : 'text-gray-400 hover:bg-gray-800 hover:text-white'}`}>
                                <i className="fa-solid fa-user-astronaut"></i> Hero Profile
                             </button>
                             <button onClick={() => setTab('wallet')} className={`text-left px-4 py-3 rounded-xl font-bold transition-all flex items-center gap-3 ${tab === 'wallet' ? 'bg-yellow-600 text-white shadow-lg shadow-yellow-900/20' : 'text-gray-400 hover:bg-gray-800 hover:text-white'}`}>
                                <i className="fa-solid fa-wallet"></i> Wallet & Tiers
                             </button>
                             
                             <div className="mt-auto p-4 bg-gray-800/50 rounded-xl border border-gray-700">
                                <div className="text-xs text-gray-500 uppercase font-bold mb-2">My Level</div>
                                <div className="flex items-center justify-between mb-1">
                                    <span className="text-white font-bold">{profile.level}</span>
                                    <span className="text-gray-400 text-xs">{profile.xp} / {profile.nextLevelXp} XP</span>
                                </div>
                                <div className="h-1.5 bg-gray-700 rounded-full overflow-hidden">
                                    <div className="h-full bg-teal-500" style={{ width: `${(profile.xp / profile.nextLevelXp) * 100}%` }}></div>
                                </div>
                             </div>
                        </div>

                        {/* Main Content Area */}
                        <div className="flex-1 overflow-y-auto bg-gray-950 p-8">
                            
                            {/* JOBS TAB */}
                            {tab === 'jobs' && (
                                <div className="max-w-4xl mx-auto space-y-6 animate-in fade-in duration-500">
                                    <div className="flex justify-between items-center mb-6">
                                        <h2 className="text-3xl font-bold text-white">Live Opportunities</h2>
                                        <div className="flex gap-2 items-center">
                                            {/* Link to external board if requested */}
                                            {onOpenJobBoard && (
                                                <button 
                                                    onClick={onOpenJobBoard}
                                                    className="px-4 py-2 bg-blue-900/30 hover:bg-blue-900/50 text-blue-300 border border-blue-800 rounded-lg text-xs font-bold transition-colors flex items-center gap-2"
                                                >
                                                    <BriefcaseIcon className="w-4 h-4" /> View Global Board
                                                </button>
                                            )}

                                            {/* Language Filter Toggle */}
                                            {profile.languages.length > 0 && (
                                                <label className="flex items-center gap-2 cursor-pointer select-none bg-gray-800 px-3 py-1 rounded-full border border-gray-700 hover:border-teal-500 transition-colors">
                                                    <input 
                                                        type="checkbox" 
                                                        checked={filterMyLang}
                                                        onChange={(e) => setFilterMyLang(e.target.checked)}
                                                        className="w-4 h-4 rounded bg-gray-700 border-gray-600 text-teal-600 focus:ring-teal-600"
                                                    />
                                                    <span className="text-xs text-gray-300 font-bold">Only {profile.languages[0]}</span>
                                                </label>
                                            )}
                                            <span className="px-3 py-1 bg-gray-800 rounded-full text-xs text-gray-400 border border-gray-700">All Status</span>
                                        </div>
                                    </div>

                                    {displayedJobs.length === 0 ? (
                                        <div className="text-center py-20 bg-gray-900/30 rounded-2xl border border-gray-800 border-dashed">
                                            <p className="text-gray-500 text-lg">No open jobs found matching your criteria.</p>
                                            <button onClick={() => setFilterMyLang(false)} className="mt-2 text-teal-400 hover:underline">View all languages</button>
                                        </div>
                                    ) : (
                                        displayedJobs.map(job => {
                                            const locked = !canAccessJob(job.minTier, profile.tier);
                                            const alreadyBid = hasUserBidOnJob(job.id);
                                            
                                            return (
                                                <div key={job.id} className={`relative p-6 rounded-2xl border transition-all ${locked ? 'bg-gray-900/50 border-gray-800 opacity-60' : 'bg-gray-800 border-gray-700 hover:border-teal-500'}`}>
                                                    {locked && (
                                                        <div className="absolute inset-0 bg-black/40 backdrop-blur-[1px] z-10 flex flex-col items-center justify-center rounded-2xl">
                                                            <i className="fa-solid fa-lock text-3xl text-gray-400 mb-2"></i>
                                                            <span className="font-bold text-gray-300">Requires {job.minTier} Tier</span>
                                                            <button onClick={() => setTab('wallet')} className="mt-2 text-xs text-teal-400 hover:underline">Upgrade Now</button>
                                                        </div>
                                                    )}
                                                    
                                                    <div className="flex justify-between items-start mb-4">
                                                        <div>
                                                            <span className="text-xs font-bold text-purple-400 bg-purple-900/30 px-2 py-1 rounded border border-purple-800/50 mr-2">
                                                                {job.language}
                                                            </span>
                                                            {job.isUrgent && (
                                                                <span className="text-xs font-bold text-red-400 bg-red-900/30 px-2 py-1 rounded border border-red-800/50 mr-2">
                                                                    URGENT
                                                                </span>
                                                            )}
                                                            {job.status === 'Bidding' && (
                                                                <span className="text-xs font-bold text-yellow-400 bg-yellow-900/30 px-2 py-1 rounded border border-yellow-800/50">
                                                                    BIDDING
                                                                </span>
                                                            )}
                                                            <h3 className="text-xl font-bold text-white mt-2">Proofreading Task #{job.id.slice(-4)}</h3>
                                                        </div>
                                                        <div className="text-right">
                                                            <div className="text-teal-400 font-bold text-lg">{job.budgetEstimate}</div>
                                                            <div className="text-xs text-yellow-400 font-bold flex items-center justify-end gap-1 mt-1">
                                                                <SparklesIcon className="w-3 h-3" />
                                                                +{job.tokenReward} FT
                                                            </div>
                                                        </div>
                                                    </div>
                                                    
                                                    <p className="text-gray-400 text-sm italic mb-6">"{job.previewText}"</p>

                                                    {activeBidJob === job.id ? (
                                                        <div className="bg-gray-900 p-4 rounded-xl border border-gray-600 animate-in slide-in-from-top-2">
                                                            {bidError && (
                                                                <div className="mb-4 bg-red-900/30 border border-red-800 text-red-200 px-3 py-2 rounded-lg text-sm flex items-center gap-2 animate-in slide-in-from-top-2">
                                                                    <i className="fa-solid fa-circle-exclamation"></i>
                                                                    {bidError}
                                                                </div>
                                                            )}
                                                            <div className="grid grid-cols-2 gap-4 mb-3">
                                                                <div>
                                                                    <label className="text-xs text-gray-400">Bid Amount (ZAR)</label>
                                                                    <input type="number" value={bidAmount} onChange={e => setBidAmount(e.target.value)} className="w-full bg-gray-800 border-gray-600 rounded p-2 text-white" />
                                                                </div>
                                                                <div>
                                                                    <label className="text-xs text-gray-400">Turnaround</label>
                                                                    <input type="text" value={bidTime} onChange={e => setBidTime(e.target.value)} className="w-full bg-gray-800 border-gray-600 rounded p-2 text-white" placeholder="2 hours" />
                                                                </div>
                                                            </div>
                                                            <div className="flex gap-2">
                                                                <button onClick={() => handlePlaceBid(job.id)} className="flex-1 bg-teal-600 hover:bg-teal-500 text-white font-bold py-2 rounded-lg">Submit Bid</button>
                                                                <button 
                                                                    onClick={() => {
                                                                        setActiveBidJob(null);
                                                                        setBidError(null);
                                                                        setBidAmount('');
                                                                        setBidTime('');
                                                                    }} 
                                                                    className="px-4 bg-gray-700 text-white rounded-lg"
                                                                >
                                                                    Cancel
                                                                </button>
                                                            </div>
                                                        </div>
                                                    ) : (
                                                        <div className="flex gap-2">
                                                            <button 
                                                                onClick={() => {
                                                                    setActiveBidJob(job.id);
                                                                    setBidError(null);
                                                                    setBidAmount('');
                                                                    setBidTime('');
                                                                }}
                                                                disabled={locked || alreadyBid}
                                                                className={`flex-1 py-3 font-bold rounded-xl transition-colors disabled:cursor-not-allowed ${
                                                                    alreadyBid 
                                                                    ? 'bg-green-900/50 text-green-400 border border-green-800 hover:bg-green-900/50' 
                                                                    : 'bg-gray-700 hover:bg-gray-600 text-white'
                                                                }`}
                                                            >
                                                                {alreadyBid ? 'Bid Sent ✓' : 'Place Bid'}
                                                            </button>
                                                             {/* DEMO BUTTON: Just to show the workspace without bidding logic for this demo */}
                                                            <button 
                                                                onClick={() => handleStartWork(job)}
                                                                disabled={locked}
                                                                className="px-6 py-3 bg-blue-600 hover:bg-blue-500 text-white font-bold rounded-xl transition-colors disabled:cursor-not-allowed"
                                                                title="Demo: Start Work Immediately"
                                                            >
                                                                Start Work
                                                            </button>
                                                        </div>
                                                    )}
                                                </div>
                                            );
                                        })
                                    )}
                                </div>
                            )}

                            {/* WALLET & PLANS TAB */}
                            {tab === 'wallet' && (
                                <div className="max-w-4xl mx-auto">
                                    {renderWallet()}
                                </div>
                            )}

                            {/* PROFILE TAB */}
                            {tab === 'profile' && (
                                <div className="max-w-4xl mx-auto">
                                    {renderHeroProfile()}
                                </div>
                            )}

                        </div>
                    </div>
                )}
            </div>
        </div>
    );
};
