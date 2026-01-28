
import { GoogleGenAI, Type } from '@google/genai';

export interface JobListing {
    id: string;
    title: string;
    organization: string;
    summary: string;
    url: string;
    date: string;
    type: 'Tender' | 'Freelance' | 'Full-time';
}

/**
 * Helper to ensure the user never hits a 404.
 */
const sanitizeUrl = (url: string, title: string, org: string): string => {
    if (!url || url === '#' || url.includes('example.com')) {
        return `https://www.google.com/search?q=${encodeURIComponent(`${title} ${org} South Africa`)}`;
    }

    let cleanUrl = url.trim();
    if (!cleanUrl.startsWith('http')) {
        cleanUrl = `https://${cleanUrl}`;
    }

    const riskyDomains = ['etenders.gov.za', 'gcis.gov.za', 'gpwonline.co.za'];
    const isRisky = riskyDomains.some(d => cleanUrl.includes(d));
    const isGeneric = cleanUrl.split('/').length < 4;

    if (isRisky && isGeneric) {
        return `https://www.google.com/search?q=${encodeURIComponent(`${title} ${org} tender`)}`;
    }

    return cleanUrl;
};

const getFallbackJobs = (filter: string): JobListing[] => {
    const allFallback: JobListing[] = [
        {
            id: 'fallback-1',
            title: 'Translation of Annual Report (Eng to Zul/Xho)',
            organization: 'Department of Arts & Culture',
            summary: 'Tender for the translation of the 2024/25 Annual Report into isiZulu and isiXhosa.',
            url: 'https://www.google.com/search?q=Department+of+Arts+Culture+Tender+Translation',
            date: new Date().toISOString().split('T')[0],
            type: 'Tender'
        },
        {
            id: 'fallback-2',
            title: 'Freelance Edu-Content Translator',
            organization: 'LearnCorp SA',
            summary: 'Seeking freelance translators for Grade 4-6 educational materials (Maths/Science).',
            url: 'https://www.google.com/search?q=LearnCorp+SA+Freelance+Translator',
            date: new Date().toISOString().split('T')[0],
            type: 'Freelance'
        },
        {
            id: 'fallback-3',
            title: 'Senior Language Practitioner',
            organization: 'City of Cape Town',
            summary: 'Full-time position for a senior linguist specializing in Afrikaans and English.',
            url: 'https://www.google.com/search?q=City+of+Cape+Town+Language+Practitioner+Job',
            date: new Date().toISOString().split('T')[0],
            type: 'Full-time'
        },
        {
            id: 'fallback-4',
            title: 'Medical Interpreter (Remote)',
            organization: 'HealthBridge',
            summary: 'Remote interpretation services needed for tele-health consultations.',
            url: 'https://www.google.com/search?q=Medical+Interpreter+Jobs+South+Africa',
            date: new Date().toISOString().split('T')[0],
            type: 'Freelance'
        },
        {
            id: 'fallback-5',
            title: 'Court Interpreter - High Court',
            organization: 'Department of Justice',
            summary: 'Permanent position for an experienced court interpreter in Gauteng.',
            url: 'https://www.google.com/search?q=Department+of+Justice+Interpreter+Jobs',
            date: new Date().toISOString().split('T')[0],
            type: 'Full-time'
        }
    ];

    if (filter === 'All') return allFallback;
    return allFallback.filter(j => j.type === filter);
};

export const findTranslationJobs = async (filter: string = 'All'): Promise<JobListing[]> => {
    if (!process.env.API_KEY) throw new Error("API_KEY not set");

    const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });
    const model = 'gemini-3-flash-preview'; 

    let searchContext = "Translation Tenders, Freelance Jobs, and Language Service opportunities";
    if (filter === 'Tender') searchContext = "Government Translation Tenders, RFQs and Municipal Bids";
    if (filter === 'Freelance') searchContext = "Freelance Translation contracts, Remote Language Projects, and Upwork/LinkedIn gigs";
    if (filter === 'Full-time') searchContext = "Full-time Translator, Linguist, and Language Practitioner vacancies";

    const prompt = `
    Search for the latest active ${searchContext} specifically in South Africa.
    Focus on finding opportunities from the last 14 days.
    
    Return a list of 6-8 distinct opportunities. 
    For each opportunity, extract:
    1. Job/Tender Title
    2. Organization/Department Name
    3. A brief summary (1 sentence)
    4. The direct URL to the opportunity (or a valid Google Search URL if hidden behind login).
    5. The Date posted (YYYY-MM-DD)
    6. Type (Must be one of: 'Tender', 'Freelance', 'Full-time'. Best guess based on context.)

    Return the result strictly as a valid JSON array of objects.
    `;

    try {
        const response = await ai.models.generateContent({
            model,
            contents: prompt,
            config: {
                tools: [{ googleSearch: {} }],
                responseMimeType: 'application/json',
                responseSchema: {
                    type: Type.ARRAY,
                    items: {
                        type: Type.OBJECT,
                        properties: {
                            title: { type: Type.STRING },
                            organization: { type: Type.STRING },
                            summary: { type: Type.STRING },
                            url: { type: Type.STRING },
                            date: { type: Type.STRING },
                            type: { type: Type.STRING, enum: ['Tender', 'Freelance', 'Full-time'] }
                        },
                        required: ['title', 'organization', 'url', 'type']
                    }
                }
            }
        });

        let data = [];
        try {
            data = JSON.parse(response.text || '[]');
        } catch (e) {
            console.error("Failed to parse JSON response for jobs", e);
            return getFallbackJobs(filter);
        }

        if (data.length === 0) {
             console.warn("No jobs found via API, using fallback.");
             return getFallbackJobs(filter);
        }
        
        return data.map((job: any, index: number) => ({
            ...job,
            id: `job-${Date.now()}-${index}`,
            summary: job.summary || 'No summary available.',
            date: job.date || new Date().toISOString().split('T')[0],
            url: sanitizeUrl(job.url, job.title, job.organization)
        }));

    } catch (error: any) {
        console.error("Job Search Error:", error);
        // Fallback to ensure app resilience
        return getFallbackJobs(filter);
    }
};

export const analyzeJobSuitability = async (job: JobListing): Promise<string> => {
    if (!process.env.API_KEY) throw new Error("API_KEY not set");

    const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });
    const model = 'gemini-3-flash-preview';

    const prompt = `
    I am a translator using "FloScriber", an app with these features:
    1. Turbo Mode: Translates to all 11 SA languages instantly.
    2. Scripture Awareness: Formats bible verses automatically.
    3. Export: PDF/Docx/Text generation.
    4. Real-time transcription.

    Analyze the following job opportunity. 
    Provide a **brief, 1-2 sentence summary** explaining exactly how FloScriber helps secure this specific job. 
    Do NOT use bullet points. Keep it conversational and persuasive.

    Job Title: ${job.title}
    Organization: ${job.organization}
    Job Summary: ${job.summary}
    `;

    const response = await ai.models.generateContent({
        model,
        contents: prompt
    });

    return response.text || "Could not analyze this job.";
};

export type ProposalTone = 'Professional' | 'Persuasive' | 'Urgent';

export const generateJobProposal = async (job: JobListing, analysis: string, tone: ProposalTone = 'Professional'): Promise<{ subject: string, body: string }> => {
    if (!process.env.API_KEY) throw new Error("API_KEY not set");

    const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });
    const model = 'gemini-3-flash-preview';

    const prompt = `
    Write a job proposal/email for:
    Job: ${job.title} at ${job.organization}
    
    My Advantage (Use this context): ${analysis}
    Tone: ${tone}
    
    Structure:
    - Salutation
    - Hook (Why I'm the best fit)
    - Value Prop (Mention high-speed turnaround and accuracy)
    - Call to Action
    - Sign-off (Placeholder: [Your Name])

    Return a JSON object with:
    1. "subject": A catchy email subject line.
    2. "body": The email body. Use standard email formatting (newlines). Do not include the subject in the body.
    `;

    const response = await ai.models.generateContent({
        model,
        contents: prompt,
        config: {
            responseMimeType: 'application/json',
            responseSchema: {
                type: Type.OBJECT,
                properties: {
                    subject: { type: Type.STRING },
                    body: { type: Type.STRING }
                }
            }
        }
    });

    const json = JSON.parse(response.text || '{}');
    return {
        subject: json.subject || `Application for ${job.title}`,
        body: json.body || "Could not generate proposal text."
    };
};
