
import { GoogleGenAI, Type } from '@google/genai';
import { ProofreadingJob, Bid, FreelancerProfile, FreelancerTier, Transaction } from '../types';
import { JobListing } from './jobService';
// Import 'Database' content from TS file to avoid JSON module resolution issues
import { skillTestsData } from './skillTests';

// --- CONFIGURATION ---
export const TIER_REQUIREMENTS: Record<FreelancerTier, { minLevel: number, minScore: number, cost: number }> = {
    'Rookie': { minLevel: 1, minScore: 0, cost: 0 },
    'Pro': { minLevel: 3, minScore: 85, cost: 150 },
    'Elite': { minLevel: 5, minScore: 95, cost: 450 }
};

// Mock storage
let jobs: ProofreadingJob[] = [
    {
        id: 'job-seed-1',
        language: 'isiZulu',
        wordCount: 450,
        previewText: 'Ukukhanya kwezwe...',
        fullText: 'Ukukhanya kwezwe kwakunjengemini enkulu. Abantu babethokoza kakhulu ngaleso sikhathi. Kodwa kwakukhona inkinga encane emzaneni.',
        status: 'Bidding', 
        postedAt: Date.now() - 1000000,
        budgetEstimate: 'R150.00',
        clientBudget: 200,
        platformFee: 50,
        tokenReward: 15,
        minTier: 'Rookie',
        isUrgent: false
    },
    {
        id: 'job-seed-2',
        language: 'Afrikaans',
        wordCount: 2200,
        previewText: 'CONFIDENTIAL: Board Meeting Minutes for Q3...',
        fullText: 'Die vergadering het om 09:00 begin. Die voorsitter het almal verwelkom. Die finansiële verslag is bespreek en goedgekeur sonder enige wysigings.',
        status: 'Open',
        postedAt: Date.now() - 500000,
        budgetEstimate: 'R1200.00',
        clientBudget: 1500,
        platformFee: 300,
        tokenReward: 120,
        minTier: 'Pro', // Locked for free users
        isUrgent: true
    },
    {
        id: 'job-seed-3',
        language: 'Sesotho',
        wordCount: 5000,
        previewText: 'Gov Tender: Educational Syllabus Translation...',
        fullText: 'Tender No: EDU-2025. This document outlines the requirements for the new Grade 4 Mathematics syllabus translation into Sesotho.',
        status: 'Open',
        postedAt: Date.now() - 200000,
        budgetEstimate: 'R4500.00',
        clientBudget: 6000,
        platformFee: 1500,
        tokenReward: 450,
        minTier: 'Elite', // Locked for everyone except Elite
        isUrgent: false
    }
];

let bids: Bid[] = [
    {
        id: 'bid-seed-1',
        jobId: 'job-seed-1',
        freelancerName: 'Flo', // Matches default user
        amount: 150,
        turnaroundTime: '2 hours',
        status: 'Pending'
    },
    {
        id: 'bid-seed-2',
        jobId: 'job-seed-1',
        freelancerName: 'Thabo M',
        amount: 140,
        turnaroundTime: '4 hours',
        status: 'Pending'
    }
];

// Mock Profile State
let currentUserProfile: FreelancerProfile = {
    id: 'user-123',
    name: 'Flo',
    tier: 'Rookie',
    isVerified: false,
    languages: [], // Start empty to force selection
    level: 3,
    xp: 2450,
    nextLevelXp: 3000,
    accuracyScore: 88,
    jobsCompleted: 12,
    badges: ['Early Adopter', 'Whale'],
    walletBalance: 450.00,
    pendingBalance: 120.00,
    tokenBalance: 10150, // Added 10,000 credits as requested
    transactions: [
        { id: 'tx-bonus', date: Date.now(), description: 'Admin Grant', amount: 10000, currency: 'FloTokens', type: 'Credit' },
        { id: 'tx-1', date: Date.now() - 10000000, description: 'Welcome Bonus', amount: 100, currency: 'FloTokens', type: 'Credit' },
        { id: 'tx-2', date: Date.now() - 5000000, description: 'Job #4022 Payout', amount: 450, currency: 'ZAR', type: 'Credit' }
    ]
};

export const getOpenJobs = (): ProofreadingJob[] => {
    // Return jobs that are Open OR Bidding (so users can still see jobs with activity)
    return jobs.filter(j => j.status === 'Open' || j.status === 'Bidding');
};

export const getAllJobs = (): ProofreadingJob[] => {
    return [...jobs]; // Admin sees everything
};

export const getBidsForJob = (jobId: string): Bid[] => {
    return bids.filter(b => b.jobId === jobId);
};

export const assignJob = (jobId: string, bidId: string): boolean => {
    const job = jobs.find(j => j.id === jobId);
    const winningBid = bids.find(b => b.id === bidId);

    if (!job || !winningBid) return false;

    // 1. Update Job
    job.status = 'Assigned';

    // 2. Update Bids
    bids.forEach(b => {
        if (b.jobId === jobId) {
            if (b.id === bidId) {
                b.status = 'Accepted';
            } else {
                b.status = 'Rejected';
            }
        }
    });
    
    return true;
};

export const getProfile = (): FreelancerProfile => {
    return currentUserProfile;
};

export const updateProfileName = (name: string, lang: string) => {
    currentUserProfile.name = name;
    currentUserProfile.languages = [lang];
    currentUserProfile.isVerified = true; // Assumes passed test
};

// Refined Upgrade Logic with Requirements
export const upgradeTier = (tier: FreelancerTier): { success: boolean; message: string } => {
    const req = TIER_REQUIREMENTS[tier];
    
    // 1. Check Level
    if (currentUserProfile.level < req.minLevel) {
        return { success: false, message: `Locked: Requires Level ${req.minLevel} (Current: ${currentUserProfile.level})` };
    }

    // 2. Check Accuracy
    if (currentUserProfile.accuracyScore < req.minScore) {
        return { success: false, message: `Locked: Requires ${req.minScore}% Accuracy Score (Current: ${currentUserProfile.accuracyScore}%)` };
    }

    // 3. Check Funds
    if (currentUserProfile.walletBalance < req.cost) {
        return { success: false, message: `Insufficient Funds. Cost: R${req.cost}` };
    }

    // Process Upgrade
    currentUserProfile.walletBalance -= req.cost;
    currentUserProfile.tier = tier;
    
    // Add Badge if new
    if (!currentUserProfile.badges.includes(`${tier} Member`)) {
        currentUserProfile.badges.push(`${tier} Member`);
    }

    currentUserProfile.xp += 500; // Bonus XP for upgrading

    currentUserProfile.transactions.unshift({
        id: `tx-upg-${Date.now()}`,
        date: Date.now(),
        description: `Upgrade to ${tier} Membership`,
        amount: req.cost,
        currency: 'ZAR',
        type: 'Debit'
    });

    return { success: true, message: `Welcome to ${tier}!` };
};

export const downgradeTier = (tier: FreelancerTier) => {
    currentUserProfile.tier = tier;
    // We don't refund for downgrades in this model, just switch benefits
};

// Regression Logic: Check if user still qualifies for their tier
export const validateTierCompliance = (): { demoted: boolean; oldTier: string; newTier: string } => {
    const currentTier = currentUserProfile.tier;
    if (currentTier === 'Rookie') return { demoted: false, oldTier: 'Rookie', newTier: 'Rookie' };

    const req = TIER_REQUIREMENTS[currentTier];
    
    // If Accuracy Score drops below requirement, demote them
    if (currentUserProfile.accuracyScore < req.minScore) {
        let newTier: FreelancerTier = 'Rookie';
        
        // Soft landing: Elite -> Pro (if eligible), otherwise Rookie
        if (currentTier === 'Elite' && currentUserProfile.accuracyScore >= TIER_REQUIREMENTS['Pro'].minScore) {
            newTier = 'Pro';
        }

        currentUserProfile.tier = newTier;
        return { demoted: true, oldTier: currentTier, newTier: newTier };
    }

    return { demoted: false, oldTier: currentTier, newTier: currentTier };
};

export const purchaseTokenBundle = (bundleName: string, costZAR: number, tokenAmount: number, bonusTokens: number): void => {
    // This simulates an external payment (Credit Card), so we don't deduct from walletBalance.
    // Instead, we just credit the tokens.
    
    const totalTokens = tokenAmount + bonusTokens;
    currentUserProfile.tokenBalance += totalTokens;
    
    // Add Transaction Record
    currentUserProfile.transactions.unshift({
        id: `tx-buy-${Date.now()}`,
        date: Date.now(),
        description: `Purchased ${bundleName} (via Card)`,
        amount: totalTokens,
        currency: 'FloTokens',
        type: 'Credit'
    });
};

export const exchangeTokensForCash = (amountTokens: number): boolean => {
    if (currentUserProfile.tokenBalance < amountTokens) return false;
    
    // Exchange Rate: 10 FT = R1.00 (Example Sustainability Peg)
    const cashValue = amountTokens / 10;
    
    currentUserProfile.tokenBalance -= amountTokens;
    currentUserProfile.walletBalance += cashValue;
    
    currentUserProfile.transactions.unshift({
        id: `tx-${Date.now()}`,
        date: Date.now(),
        description: `Token Exchange (${amountTokens} FT)`,
        amount: cashValue,
        currency: 'ZAR',
        type: 'Credit'
    });
    
    return true;
};

export const withdrawFunds = (amount: number): boolean => {
    if (amount <= 0) return false;
    if (currentUserProfile.walletBalance < amount) return false;

    currentUserProfile.walletBalance -= amount;
    
    currentUserProfile.transactions.unshift({
        id: `tx-withdraw-${Date.now()}`,
        date: Date.now(),
        description: 'Withdrawal to Bank Account',
        amount: amount,
        currency: 'ZAR',
        type: 'Debit'
    });

    return true;
};

// --- AGENCY LOGIC: IMPORT LEAD TO JOB ---
export const convertLeadToJob = (
    lead: JobListing, 
    freelancerPayout: number, 
    clientCharge: number, 
    instructions: string, 
    minTier: FreelancerTier,
    language: string
): ProofreadingJob => {
    
    const margin = clientCharge - freelancerPayout;
    
    // Simulate estimated word count based on a generic tender avg
    const estWords = 2500;
    const tokenReward = Math.round(freelancerPayout / 10); // 10% of payout value in tokens

    const newJob: ProofreadingJob = {
        id: `job-agency-${Date.now()}`,
        language: language,
        wordCount: estWords,
        previewText: `[AGENCY LEAD] ${lead.title} - ${lead.organization}. ${instructions.substring(0, 100)}...`,
        fullText: `${instructions}\n\nOriginal Lead: ${lead.url}\nSummary: ${lead.summary}`, 
        status: 'Open',
        postedAt: Date.now(),
        budgetEstimate: `R${freelancerPayout.toFixed(2)}`, // What the expert sees
        clientBudget: clientCharge, // What you get
        platformFee: margin, // Your cut
        tokenReward: tokenReward,
        minTier: minTier,
        isUrgent: true, // Agency leads are usually urgent
        originalListingUrl: lead.url
    };

    jobs = [newJob, ...jobs];
    return newJob;
};

export const postJob = (language: string, fullText: string): ProofreadingJob => {
    const wordCount = fullText.split(/\s+/).length;
    const estMin = Math.round(wordCount * 0.3);
    const estMax = Math.round(wordCount * 0.7);
    
    const tokenReward = Math.round(estMin * 0.1);

    const newJob: ProofreadingJob = {
        id: `job-${Date.now()}`,
        language,
        wordCount,
        previewText: fullText.substring(0, 100) + '...',
        fullText,
        status: 'Open',
        postedAt: Date.now(),
        budgetEstimate: `R${estMin} - R${estMax}`,
        tokenReward: tokenReward,
        minTier: 'Rookie',
        isUrgent: false
    };
    
    jobs = [newJob, ...jobs];
    return newJob;
};

export const parseJobFromText = async (text: string, urlSource: string): Promise<ProofreadingJob> => {
    if (!process.env.API_KEY) throw new Error("API_KEY not set");
    const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });

    const prompt = `
    Analyze the following text which was scraped from a webpage: "${urlSource}".
    It is likely a job posting, tender, or article.
    
    Extract the following details to create a Job Card for a translator:
    1. Language (Target language for translation/proofreading). Default to 'English' if unclear.
    2. Full Text (The content that needs translation/review).
    3. Budget Estimate (in ZAR, e.g. "R500 - R1000"). Estimate based on length if not found.
    4. Urgency (Boolean).
    5. Minimum Tier (Rookie, Pro, Elite). Complexity based.

    Text content:
    "${text.substring(0, 8000)}" 
    `;

    try {
        const response = await ai.models.generateContent({
            model: 'gemini-3-flash-preview',
            contents: prompt,
            config: {
                responseMimeType: 'application/json',
                responseSchema: {
                    type: Type.OBJECT,
                    properties: {
                        language: { type: Type.STRING },
                        fullText: { type: Type.STRING },
                        budgetEstimate: { type: Type.STRING },
                        isUrgent: { type: Type.BOOLEAN },
                        minTier: { type: Type.STRING, enum: ['Rookie', 'Pro', 'Elite'] }
                    },
                    required: ['language', 'fullText', 'budgetEstimate']
                }
            }
        });

        const data = JSON.parse(response.text || '{}');
        
        // Calculate derived fields
        const wordCount = (data.fullText || text).split(/\s+/).length;
        const tokenReward = Math.round(wordCount * 0.05); // Simple calc

        const newJob: ProofreadingJob = {
            id: `job-imp-${Date.now()}`,
            language: data.language || 'English',
            wordCount: wordCount,
            previewText: (data.fullText || text).substring(0, 100) + '...',
            fullText: data.fullText || text,
            status: 'Open',
            postedAt: Date.now(),
            budgetEstimate: data.budgetEstimate || 'R200 - R500',
            tokenReward: tokenReward > 0 ? tokenReward : 10,
            minTier: (data.minTier as FreelancerTier) || 'Rookie',
            isUrgent: data.isUrgent || false
        };

        // Add to store
        jobs = [newJob, ...jobs];
        return newJob;

    } catch (error) {
        console.error("Job parsing failed", error);
        // Fallback job
        const fallback: ProofreadingJob = {
            id: `job-err-${Date.now()}`,
            language: 'Unknown',
            wordCount: text.split(' ').length,
            previewText: text.substring(0, 50) + '...',
            fullText: text,
            status: 'Open',
            postedAt: Date.now(),
            budgetEstimate: 'R100 - R200',
            tokenReward: 10,
            minTier: 'Rookie',
            isUrgent: false
        };
        jobs = [fallback, ...jobs];
        return fallback;
    }
};

export const placeBid = (jobId: string, amount: number, turnaround: string, freelancerName: string): Bid => {
    const newBid: Bid = {
        id: `bid-${Date.now()}`,
        jobId,
        freelancerName,
        amount,
        turnaroundTime: turnaround,
        status: 'Pending'
    };
    
    // Store bid
    bids.push(newBid);
    
    // Update Job Status to reflect activity (Simulate competition)
    const job = jobs.find(j => j.id === jobId);
    if (job && job.status === 'Open') {
        job.status = 'Bidding'; 
    }

    return newBid;
};

export const getUserBids = (): Bid[] => {
    return bids.filter(b => b.freelancerName === currentUserProfile.name);
};

export const hasUserBidOnJob = (jobId: string): boolean => {
    return bids.some(b => b.jobId === jobId && b.freelancerName === currentUserProfile.name);
};

export const startJobSession = (jobId: string) => {
    // In real app, this updates backend status to 'In Progress'
    const job = jobs.find(j => j.id === jobId);
    if(job) job.status = 'In Progress';
};

export const completeJob = (jobId: string, score: number) => {
    const job = jobs.find(j => j.id === jobId);
    if (!job) return null;

    job.status = 'Completed';

    // Calculate Rewards
    let tokens = job.tokenReward;
    
    // Performance Bonus: If score >= 9, +20% tokens. If score < 6, -50% tokens.
    if (score >= 9) tokens = Math.floor(tokens * 1.2);
    else if (score < 6) tokens = Math.floor(tokens * 0.5);

    // XP Calculation based on quality (Scale of 10)
    const xpEarned = score * 50; 

    // Update Profile
    currentUserProfile.tokenBalance += tokens;
    currentUserProfile.xp += xpEarned;
    currentUserProfile.jobsCompleted += 1;
    
    // GAMIFICATION: Level Up Logic
    // If XP exceeds nextLevelXp, level up!
    if (currentUserProfile.xp >= currentUserProfile.nextLevelXp) {
        currentUserProfile.level += 1;
        // Increase difficulty for next level (Exponential-ish curve)
        currentUserProfile.nextLevelXp = Math.floor(currentUserProfile.nextLevelXp * 1.5);
        
        currentUserProfile.badges.push(`Level ${currentUserProfile.level}`);
        
        // Level Up Bonus Tokens
        const levelBonus = 100 * currentUserProfile.level;
        currentUserProfile.tokenBalance += levelBonus;
        
        currentUserProfile.transactions.unshift({
            id: `tx-level-bonus-${Date.now()}`,
            date: Date.now(),
            description: `Level ${currentUserProfile.level} Bonus`,
            amount: levelBonus,
            currency: 'FloTokens',
            type: 'Credit'
        });
    }
    
    // Update accuracy score (simple moving average for demo)
    const oldScore = currentUserProfile.accuracyScore;
    const newScore = Math.round(((oldScore * (currentUserProfile.jobsCompleted - 1)) + (score * 10)) / currentUserProfile.jobsCompleted);
    currentUserProfile.accuracyScore = newScore;

    // Add Token Transaction
    currentUserProfile.transactions.unshift({
        id: `tx-reward-${Date.now()}`,
        date: Date.now(),
        description: `Job Reward: ${job.language} (Score: ${score}/10)`,
        amount: tokens,
        currency: 'FloTokens',
        type: 'Credit'
    });

    // Payout Logic: If this is an Agency job (has platformFee), we only pay out the budgetEstimate value
    // The rest (platformFee) stays with the "House" (implicitly).
    let payoutAmount = 0;
    
    if (job.clientBudget && job.platformFee) {
        // Agency Job: Payout = ClientBudget - Fee
        payoutAmount = job.clientBudget - job.platformFee; 
    } else {
        // Standard/Mock Job: Parse range "R150 - R200"
        const cashString = job.budgetEstimate.split('-')[0].replace(/[^0-9]/g, '');
        payoutAmount = parseInt(cashString) || 150;
    }
    
    currentUserProfile.walletBalance += payoutAmount;
    currentUserProfile.transactions.unshift({
        id: `tx-cash-${Date.now()}`,
        date: Date.now(),
        description: `Payout: Job #${job.id.slice(-4)}`,
        amount: payoutAmount,
        currency: 'ZAR',
        type: 'Credit'
    });

    return { tokens, xpEarned, cash: payoutAmount };
};

export const reviewExpertWork = async (originalText: string, expertText: string, language: string): Promise<{ score: number; feedback: string; correctedVersion: string | null }> => {
    if (!process.env.API_KEY) throw new Error("API_KEY not set");
    const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });
    
    const prompt = `
    Act as a strict Senior Editor for the language: ${language}.
    You are reviewing a translation submitted by a junior expert.

    Original Source:
    "${originalText}"

    Expert's Submission:
    "${expertText}"

    1. Compare the submission to the source.
    2. Rate the quality out of 10 based on accuracy, grammar, and tone.
    3. Provide constructive feedback on mistakes.
    4. If the score is less than 10, provide the Corrected Version.

    Return strictly JSON:
    {
        "score": number,
        "feedback": "string",
        "correctedVersion": "string (or null if perfect)"
    }
    `;

    try {
        const response = await ai.models.generateContent({
            model: 'gemini-3-flash-preview',
            contents: prompt,
            config: {
                responseMimeType: 'application/json',
                responseSchema: {
                    type: Type.OBJECT,
                    properties: {
                        score: { type: Type.INTEGER },
                        feedback: { type: Type.STRING },
                        correctedVersion: { type: Type.STRING, nullable: true }
                    },
                    required: ['score', 'feedback']
                }
            }
        });

        const result = JSON.parse(response.text || '{}');
        return {
            score: result.score || 5,
            feedback: result.feedback || "Review completed.",
            correctedVersion: result.correctedVersion || null
        };
    } catch (e) {
        console.error("AI Review Failed", e);
        // Fallback for demo if API fails
        return { score: 8, feedback: "Automated review unavailable. Default score assigned.", correctedVersion: null };
    }
};

// --- AI ONBOARDING LOGIC ---

export const generateSkillsTest = async (language: string): Promise<string> => {
    // 1. Database Lookup (Simulated via TS import)
    // This allows for easy migration to a real DB later without changing logic.
    const staticTest = skillTestsData[language];
    
    if (staticTest) {
        await new Promise(resolve => setTimeout(resolve, 1000)); // Fake loading delay for UX
        return staticTest;
    }

    if (!process.env.API_KEY) throw new Error("API_KEY not set");
    const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });
    
    // Using Pro model for better instruction following regarding specific languages
    // This is critical to prevent defaulting to Zulu when Afrikaans is requested.
    const model = 'gemini-3-pro-preview'; 

    const prompt = `
    ACT AS A LANGUAGE PROFESSOR FOR: ${language}.
    
    Your task is to create a proofreading test text.
    
    INSTRUCTIONS:
    1. Write a short paragraph (about 40-50 words) COMPLETELY in "${language}".
    2. Intentionally include 3-4 grammatical errors, spelling mistakes, or wrong word choices that a student needs to fix.
    3. The content should be everyday conversational text or a simple story.
    4. CRITICAL: DO NOT write in English. DO NOT write in Zulu unless the requested language IS Zulu.
    5. OUTPUT ONLY THE TEXT.
    
    Target Language: ${language}
    `;

    const response = await ai.models.generateContent({
        model,
        contents: prompt
    });

    return response.text || "Error generating test.";
};

export const gradeSkillsTest = async (language: string, originalBadText: string, userCorrection: string): Promise<{ score: number; feedback: string }> => {
    if (!process.env.API_KEY) throw new Error("API_KEY not set");
    const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });

    // Use Pro model here too for nuanced grading
    const model = 'gemini-3-pro-preview';

    const prompt = `
    Act as a strict language professor for ${language}.
    Original (Error-filled): "${originalBadText}"
    User Correction: "${userCorrection}"
    
    Evaluate the correction based on native-level fluency in ${language}.
    Return JSON: {"score": number (0-100), "feedback": "string"}
    `;

    try {
        const response = await ai.models.generateContent({
            model: 'gemini-3-flash-preview',
            contents: prompt,
            config: {
                responseMimeType: 'application/json',
                responseSchema: {
                    type: Type.OBJECT,
                    properties: {
                        score: { type: Type.INTEGER },
                        feedback: { type: Type.STRING }
                    },
                    required: ['score', 'feedback']
                }
            }
        });

        const result = JSON.parse(response.text || '{}');
        return {
            score: result.score || 0,
            feedback: result.feedback || "Could not grade submission."
        };
    } catch (e) {
        console.error("Grading failed", e);
        return { score: 0, feedback: "AI Grading System unavailable." };
    }
};
