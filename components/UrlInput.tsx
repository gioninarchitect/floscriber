
import React, { useState } from 'react';
import { GlobeIcon } from './icons/GlobeIcon';
import { BriefcaseIcon } from './icons/BriefcaseIcon';

interface UrlInputProps {
    onUrlSubmit: (url: string, isJobListing: boolean) => void;
    isLoading: boolean;
    isRecording: boolean;
}

export const UrlInput: React.FC<UrlInputProps> = ({ onUrlSubmit, isLoading, isRecording }) => {
    const [url, setUrl] = useState('');
    const [isJobListing, setIsJobListing] = useState(false);
    const isDisabled = isLoading || isRecording;

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        if (url && !isDisabled) {
            onUrlSubmit(url, isJobListing);
        }
    };

    return (
        <div className={`w-full max-w-sm flex flex-col items-center p-6 border-2 border-dashed rounded-xl transition-all duration-300 ${isDisabled ? 'border-gray-700/50' : 'border-gray-600 hover:border-blue-500'}`}>
            <div className="flex flex-col items-center text-center mb-4">
                <GlobeIcon className="w-10 h-10 mb-2 text-blue-400" />
                <p className="text-base font-semibold text-gray-300">
                    Import from Web
                </p>
                <p className="text-gray-500 text-xs mt-1 max-w-[200px]">
                    Paste a URL to import text. Ends in .xml? We'll treat it as a sitemap.
                </p>
            </div>

            <form onSubmit={handleSubmit} className="w-full space-y-3">
                <input
                    type="url"
                    placeholder="https://example.com/sermon"
                    value={url}
                    onChange={(e) => setUrl(e.target.value)}
                    disabled={isDisabled}
                    required
                    className="w-full bg-gray-800 border border-gray-700 text-white text-sm rounded-lg focus:ring-blue-500 focus:border-blue-500 block p-2.5 outline-none transition-colors"
                />
                
                <div className="flex items-center gap-2 p-2 rounded bg-gray-800/50 border border-gray-700">
                    <input 
                        type="checkbox" 
                        id="isJob" 
                        checked={isJobListing} 
                        onChange={e => setIsJobListing(e.target.checked)}
                        className="w-4 h-4 rounded bg-gray-700 border-gray-600 text-blue-600 focus:ring-blue-600"
                    />
                    <label htmlFor="isJob" className="text-xs text-gray-400 flex items-center gap-1 cursor-pointer select-none">
                        <BriefcaseIcon className="w-3 h-3" />
                        Import as Job Opportunity
                    </label>
                </div>

                <button
                    type="submit"
                    disabled={!url || isDisabled}
                    className={`w-full py-2 px-4 rounded-lg font-bold text-white transition-colors
                        ${(!url || isDisabled) ? 'bg-gray-700 cursor-not-allowed text-gray-400' : 'bg-blue-600 hover:bg-blue-700'}
                    `}
                >
                    {isLoading ? 'Processing...' : isJobListing ? 'Parse & Add to Marketplace' : 'Fetch & Translate'}
                </button>
            </form>
        </div>
    );
};
