
export interface ScriptureOptions {
    boldWords: string;
    italicWords: string;
    scriptureFormat: string;
    fontFamily: string;
    fontSize: number;
    lineSpacing: number;
    imageStyle: string;
    includeCoverImage: boolean;
}

export interface Session {
  id: string;
  timestamp: number;
  liveTranscript: string;
  formattedTranscript: string;
  language: string;
  theme: string;
  scriptureOptions: ScriptureOptions;
}

export interface TranslationResult {
    text: string;
    confidence: number;
}

// Marketplace & Gamification Types

export type FreelancerTier = 'Rookie' | 'Pro' | 'Elite';

export interface Transaction {
    id: string;
    date: number;
    description: string;
    amount: number;
    currency: 'ZAR' | 'FloTokens';
    type: 'Credit' | 'Debit';
}

export interface FreelancerProfile {
    id: string;
    name: string;
    tier: FreelancerTier;
    isVerified: boolean;
    languages: string[];
    
    // Gamification
    level: number;
    xp: number;
    nextLevelXp: number;
    accuracyScore: number; // 0-100
    jobsCompleted: number;
    badges: string[]; 
    
    // Wallet
    walletBalance: number; // ZAR
    tokenBalance: number; // FloTokens
    pendingBalance: number; // ZAR
    transactions: Transaction[];
}

export interface ProofreadingJob {
    id: string;
    language: string;
    wordCount: number;
    previewText: string;
    fullText: string; 
    status: 'Open' | 'Bidding' | 'Assigned' | 'In Progress' | 'Completed';
    postedAt: number;
    
    // Financials (Agency Model)
    budgetEstimate: string; // Display string for freelancers (e.g. "R400.00")
    clientBudget?: number; // What the end client pays YOU (e.g. 500)
    platformFee?: number; // Your cut (e.g. 100)
    tokenReward: number; 
    
    minTier: FreelancerTier; 
    isUrgent: boolean;
    originalListingUrl?: string; // Link to the original tender/job
}

export interface Bid {
    id: string;
    jobId: string;
    freelancerName: string;
    amount: number;
    turnaroundTime: string; 
    status: 'Pending' | 'Accepted' | 'Rejected';
}
