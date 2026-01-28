
// @ts-ignore
import { Readability } from '@mozilla/readability';
// @ts-ignore
import DOMPurify from 'dompurify';

/**
 * Service to fetch and parse content from URLs using a Multi-Strategy approach.
 * 
 * STRATEGIES (Attempted in order):
 * 1. Headless Browser Service (Puppeteer/Playwright): Uses a remote rendering service if configured.
 *    Best for infinite scroll & complex JS.
 * 2. Jina Reader API: Excellent AI-optimized scraper that handles basic JS rendering.
 * 3. Fallback Proxies + Mozilla Readability: Robust local parsing of static HTML.
 */

// If you have a key for a service like ZenRows, ScraperAPI, or Browserless, add it here.
const SCRAPING_SERVICE_API_KEY = process.env.SCRAPING_API_KEY || ''; 

// List of free proxies for the fallback strategy
const PROXY_GENERATORS = [
    (url: string) => `https://corsproxy.io/?${encodeURIComponent(url)}`,
    (url: string) => `https://api.allorigins.win/raw?url=${encodeURIComponent(url)}`,
    (url: string) => `https://api.codetabs.com/v1/proxy?quest=${encodeURIComponent(url)}`
];

export interface WebPageContent {
    url: string;
    title: string;
    text: string;
    strategyUsed: string;
}

/**
 * STRATEGY 1: Headless Browser Service (Puppeteer/Playwright via API)
 * This simulates integrating Puppeteer by delegating the execution to a cloud service.
 * This is the only reliable way to run a "Headless Browser" from a frontend-only app.
 */
const fetchViaHeadlessService = async (url: string): Promise<WebPageContent | null> => {
    if (!SCRAPING_SERVICE_API_KEY) return null;

    try {
        console.log("Attempting fetch via Headless Browser Service...");
        
        // Example implementation for a generic scraping API (adjust based on provider)
        // This handles Anti-Bot, Captchas, and Dynamic JS Loading.
        const proxyUrl = `https://api.scrapingant.com/v2/general?url=${encodeURIComponent(url)}&x-api-key=${SCRAPING_SERVICE_API_KEY}&browser=true`;
        
        const response = await fetch(proxyUrl);
        if (!response.ok) throw new Error(`Headless Service HTTP ${response.status}`);
        
        const html = await response.text();
        return parseHtmlLocally(html, url, 'Headless Service (Puppeteer)');

    } catch (error) {
        console.warn("Headless Service strategy failed:", error);
        return null;
    }
};

/**
 * STRATEGY 2: Jina Reader API (Enhanced)
 * Uses Jina.ai's reader which performs server-side rendering.
 */
const fetchViaJina = async (url: string): Promise<WebPageContent | null> => {
    try {
        console.log("Attempting fetch via Jina Reader...");
        const jinaUrl = `https://r.jina.ai/${url}`;
        
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 20000); // 20s timeout

        const response = await fetch(jinaUrl, {
            signal: controller.signal,
            headers: {
                'Accept': 'application/json',
                'X-No-Cache': 'true',
                // Jina specific hints
                'X-Target-Selector': 'main, article, body', 
                'X-Return-Format': 'markdown'
            }
        });
        clearTimeout(timeoutId);

        if (response.ok) {
            const data = await response.json();
            if (data?.data?.content) {
                return {
                    url: url,
                    title: data.data.title || 'Imported Document',
                    text: data.data.content,
                    strategyUsed: 'Jina AI Reader'
                };
            }
        }
    } catch (error) {
        console.warn("Jina Reader strategy failed:", error);
    }
    return null;
};

/**
 * STRATEGY 3: Proxy + Mozilla Readability (Local Parsing)
 * Fetches raw HTML via CORS proxy and uses Readability to extract content.
 * This is the best fallback for when AI services fail.
 */
const fetchViaProxyAndReadability = async (url: string): Promise<WebPageContent | null> => {
    console.log("Attempting fetch via Proxies + Readability...");

    for (const generateProxyUrl of PROXY_GENERATORS) {
        try {
            const proxyUrl = generateProxyUrl(url);
            const controller = new AbortController();
            const timeoutId = setTimeout(() => controller.abort(), 10000);

            const response = await fetch(proxyUrl, { 
                signal: controller.signal,
                headers: {
                    // Mimic a real browser to bypass basic blocks
                    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
                    'Accept-Language': 'en-US,en;q=0.9'
                }
            });
            clearTimeout(timeoutId);

            if (!response.ok) continue;

            const html = await response.text();
            
            // Basic validation for empty proxy responses
            if (!html || html.length < 500) continue;

            return parseHtmlLocally(html, url, 'Proxy + Readability');

        } catch (error) {
            console.warn(`Proxy ${generateProxyUrl(url)} failed.`);
        }
    }
    return null;
};

/**
 * Helper: Parses raw HTML using DOMPurify and Mozilla Readability.
 * This is superior to standard DOM traversing as it uses Readability's
 * sophisticated scoring algorithm to find the main content.
 */
const parseHtmlLocally = (html: string, url: string, strategyName: string): WebPageContent => {
    const parser = new DOMParser();
    const doc = parser.parseFromString(html, 'text/html');

    // 1. Sanitize: Remove scripts, styles, and dangerous elements before parsing
    // This helps with anti-scraping scripts that might run on the parsed DOM
    const cleanHtml = DOMPurify.sanitize(doc.documentElement.innerHTML, {
        FORBID_TAGS: ['script', 'style', 'iframe', 'form', 'nav', 'footer', 'noscript'],
        FORBID_ATTR: ['onmouseover', 'onclick', 'onload']
    });
    
    // Re-create a clean doc for Readability
    const cleanDoc = parser.parseFromString(cleanHtml, 'text/html');
    
    // 2. Inject Base URL so relative links work
    const base = cleanDoc.createElement('base');
    base.href = url;
    cleanDoc.head.appendChild(base);

    // 3. Run Readability
    // @ts-ignore
    const reader = new Readability(cleanDoc, {
        charThreshold: 200, // Ignore very short snippets
        nbTopCandidates: 5
    });
    
    const article = reader.parse();

    if (!article || !article.textContent) {
        throw new Error("Readability could not locate main content.");
    }

    return {
        url: url,
        title: article.title || doc.title || 'No Title Found',
        text: article.textContent.trim(), // Readability returns clean text
        strategyUsed: strategyName
    };
};

/**
 * Main Entry Point
 */
export const fetchUrlContent = async (url: string): Promise<WebPageContent> => {
    // 1. Try Headless Service (Simulated Puppeteer)
    // Only runs if API key is configured
    const headlessResult = await fetchViaHeadlessService(url);
    if (headlessResult) return headlessResult;

    // 2. Try Jina Reader (Optimized for JS/Markdown)
    const jinaResult = await fetchViaJina(url);
    if (jinaResult) return jinaResult;

    // 3. Try Proxy + Readability (Robust Fallback)
    const proxyResult = await fetchViaProxyAndReadability(url);
    if (proxyResult) return proxyResult;

    throw new Error("Unable to fetch content. The website may be blocking automated access or is protected by advanced anti-bot measures.");
};

/**
 * Fetches sitemap XML and extracts URLs.
 */
export const fetchSitemapUrls = async (sitemapUrl: string): Promise<string[]> => {
    // Reuse proxy logic for XML fetching
    for (const generateProxyUrl of PROXY_GENERATORS) {
        try {
            const proxyUrl = generateProxyUrl(sitemapUrl);
            const response = await fetch(proxyUrl);
            if (!response.ok) continue;

            const xmlText = await response.text();
            const parser = new DOMParser();
            const xmlDoc = parser.parseFromString(xmlText, 'text/xml');
            
            const locs = Array.from(xmlDoc.querySelectorAll('loc'));
            
            const urls = locs
                .map(loc => loc.textContent?.trim() || '')
                .filter(u => u.length > 0 && !u.match(/\.(jpg|jpeg|png|gif|webp|pdf|xml|css|js)$/i))
                .slice(0, 20); // Limit to 20

            if (urls.length > 0) return urls;
        } catch (e) {
            console.warn("Sitemap fetch attempt failed", e);
        }
    }
    throw new Error("Could not parse sitemap or no URLs found.");
};
