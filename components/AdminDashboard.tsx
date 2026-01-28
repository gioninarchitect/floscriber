
import React, { useState, useEffect } from 'react';
import { XMarkIcon } from './icons/XMarkIcon';
import { getAllJobs, getBidsForJob, assignJob } from '../services/marketplaceService';
import { ProofreadingJob, Bid } from '../types';
import { CheckIcon } from './icons/CheckIcon';
import { BriefcaseIcon } from './icons/BriefcaseIcon';

interface AdminDashboardProps {
    isOpen: boolean;
    onClose: () => void;
}

export const AdminDashboard: React.FC<AdminDashboardProps> = ({ isOpen, onClose }) => {
    const [jobs, setJobs] = useState<ProofreadingJob[]>([]);
    const [expandedJobId, setExpandedJobId] = useState<string | null>(null);
    const [jobBids, setJobBids] = useState<Bid[]>([]);
    const [activeTab, setActiveTab] = useState<'jobs' | 'finances'>('jobs');

    useEffect(() => {
        if (isOpen) {
            setJobs(getAllJobs());
        }
    }, [isOpen]);

    const handleExpandJob = (jobId: string) => {
        if (expandedJobId === jobId) {
            setExpandedJobId(null);
            setJobBids([]);
        } else {
            setExpandedJobId(jobId);
            setJobBids(getBidsForJob(jobId));
        }
    };

    const handleAssignJob = (jobId: string, bidId: string) => {
        if (confirm("Are you sure you want to assign this job? This will reject all other bids.")) {
            assignJob(jobId, bidId);
            // Refresh data
            setJobs(getAllJobs());
            setJobBids(getBidsForJob(jobId));
            alert("Job Assigned Successfully.");
        }
    };

    // Derived Stats
    const totalJobs = jobs.length;
    const activeBids = jobs.filter(j => j.status === 'Bidding').length;
    const assignedJobs = jobs.filter(j => j.status === 'Assigned' || j.status === 'Completed').length;
    const revenue = jobs.reduce((acc, job) => acc + (job.platformFee || 0), 0);

    if (!isOpen) return null;

    return (
        <div className="fixed inset-0 z-[80] flex items-center justify-center p-4 bg-black/90 backdrop-blur-xl animate-in fade-in duration-300">
            <div className="bg-gray-900 border border-gray-700 w-full max-w-6xl h-[90vh] rounded-3xl shadow-2xl flex flex-col overflow-hidden relative">
                
                {/* Header */}
                <div className="p-6 border-b border-gray-800 bg-gray-900 flex justify-between items-center">
                    <div className="flex items-center gap-3">
                        <div className="w-10 h-10 bg-purple-600 rounded-xl flex items-center justify-center">
                            <BriefcaseIcon className="w-6 h-6 text-white" />
                        </div>
                        <div>
                            <h2 className="text-2xl font-bold text-white">Admin Portal</h2>
                            <p className="text-gray-400 text-sm">Marketplace Overview</p>
                        </div>
                    </div>
                    <button onClick={onClose} className="text-gray-400 hover:text-white">
                        <XMarkIcon className="w-6 h-6" />
                    </button>
                </div>

                <div className="flex h-full">
                    {/* Sidebar */}
                    <div className="w-64 bg-gray-900 border-r border-gray-800 p-4">
                        <button 
                            onClick={() => setActiveTab('jobs')}
                            className={`w-full text-left px-4 py-3 rounded-lg font-bold mb-2 transition-colors ${activeTab === 'jobs' ? 'bg-purple-600 text-white' : 'text-gray-400 hover:bg-gray-800'}`}
                        >
                            Job Management
                        </button>
                        <button 
                            onClick={() => setActiveTab('finances')}
                            className={`w-full text-left px-4 py-3 rounded-lg font-bold mb-2 transition-colors ${activeTab === 'finances' ? 'bg-green-600 text-white' : 'text-gray-400 hover:bg-gray-800'}`}
                        >
                            Platform Finances
                        </button>
                    </div>

                    {/* Content */}
                    <div className="flex-1 bg-gray-950 p-8 overflow-y-auto">
                        
                        {/* Stats Row */}
                        <div className="grid grid-cols-4 gap-4 mb-8">
                            <div className="bg-gray-900 p-4 rounded-xl border border-gray-800">
                                <div className="text-gray-500 text-xs font-bold uppercase">Total Jobs</div>
                                <div className="text-2xl font-bold text-white">{totalJobs}</div>
                            </div>
                            <div className="bg-gray-900 p-4 rounded-xl border border-gray-800">
                                <div className="text-gray-500 text-xs font-bold uppercase">Active Bidding</div>
                                <div className="text-2xl font-bold text-blue-400">{activeBids}</div>
                            </div>
                            <div className="bg-gray-900 p-4 rounded-xl border border-gray-800">
                                <div className="text-gray-500 text-xs font-bold uppercase">Assigned</div>
                                <div className="text-2xl font-bold text-green-400">{assignedJobs}</div>
                            </div>
                            <div className="bg-gray-900 p-4 rounded-xl border border-gray-800">
                                <div className="text-gray-500 text-xs font-bold uppercase">Projected Revenue</div>
                                <div className="text-2xl font-bold text-purple-400">R {revenue.toFixed(2)}</div>
                            </div>
                        </div>

                        {activeTab === 'jobs' && (
                            <div className="space-y-4">
                                {jobs.map(job => (
                                    <div key={job.id} className="bg-gray-900 border border-gray-800 rounded-xl overflow-hidden">
                                        <div 
                                            className="p-4 flex items-center justify-between cursor-pointer hover:bg-gray-800/50 transition-colors"
                                            onClick={() => handleExpandJob(job.id)}
                                        >
                                            <div className="flex items-center gap-4">
                                                <div className={`w-2 h-12 rounded-full ${
                                                    job.status === 'Open' ? 'bg-blue-500' :
                                                    job.status === 'Bidding' ? 'bg-yellow-500' :
                                                    job.status === 'Assigned' ? 'bg-green-500' :
                                                    'bg-gray-500'
                                                }`}></div>
                                                <div>
                                                    <h3 className="font-bold text-white">{job.language} Proofreading</h3>
                                                    <p className="text-xs text-gray-400 font-mono">{job.id}</p>
                                                </div>
                                            </div>
                                            
                                            <div className="flex items-center gap-6">
                                                <div className="text-right">
                                                    <div className="text-xs text-gray-500 uppercase">Client Pays</div>
                                                    <div className="font-bold text-white">R {job.clientBudget || 0}</div>
                                                </div>
                                                <div className="text-right">
                                                    <div className="text-xs text-gray-500 uppercase">Platform Fee</div>
                                                    <div className="font-bold text-purple-400">R {job.platformFee || 0}</div>
                                                </div>
                                                <div className={`px-3 py-1 rounded text-xs font-bold uppercase border ${
                                                    job.status === 'Open' ? 'border-blue-800 text-blue-400 bg-blue-900/20' :
                                                    job.status === 'Bidding' ? 'border-yellow-800 text-yellow-400 bg-yellow-900/20' :
                                                    'border-green-800 text-green-400 bg-green-900/20'
                                                }`}>
                                                    {job.status}
                                                </div>
                                            </div>
                                        </div>

                                        {/* Expanded Details */}
                                        {expandedJobId === job.id && (
                                            <div className="bg-gray-950/50 border-t border-gray-800 p-6 animate-in slide-in-from-top-2">
                                                <div className="grid grid-cols-2 gap-6 mb-6">
                                                    <div>
                                                        <h4 className="text-xs font-bold text-gray-500 uppercase mb-2">Job Description</h4>
                                                        <p className="text-gray-300 text-sm bg-gray-900 p-3 rounded-lg border border-gray-800">
                                                            {job.fullText.substring(0, 200)}...
                                                        </p>
                                                    </div>
                                                    <div>
                                                        <h4 className="text-xs font-bold text-gray-500 uppercase mb-2">Metrics</h4>
                                                        <div className="flex gap-4">
                                                            <div className="bg-gray-900 p-2 rounded border border-gray-800 text-center flex-1">
                                                                <div className="text-xs text-gray-500">Words</div>
                                                                <div className="font-bold text-white">{job.wordCount}</div>
                                                            </div>
                                                            <div className="bg-gray-900 p-2 rounded border border-gray-800 text-center flex-1">
                                                                <div className="text-xs text-gray-500">Min Tier</div>
                                                                <div className="font-bold text-white">{job.minTier}</div>
                                                            </div>
                                                        </div>
                                                    </div>
                                                </div>

                                                <h4 className="text-sm font-bold text-white mb-3">Incoming Bids ({jobBids.length})</h4>
                                                
                                                {jobBids.length === 0 ? (
                                                    <p className="text-gray-500 text-sm italic">No bids placed yet.</p>
                                                ) : (
                                                    <table className="w-full text-left">
                                                        <thead className="text-xs text-gray-500 uppercase bg-gray-900">
                                                            <tr>
                                                                <th className="p-3">Expert</th>
                                                                <th className="p-3">Bid Amount</th>
                                                                <th className="p-3">Turnaround</th>
                                                                <th className="p-3 text-right">Status</th>
                                                                <th className="p-3 text-right">Action</th>
                                                            </tr>
                                                        </thead>
                                                        <tbody className="divide-y divide-gray-800">
                                                            {jobBids.map(bid => (
                                                                <tr key={bid.id} className="hover:bg-gray-900/50">
                                                                    <td className="p-3 font-bold text-white">{bid.freelancerName}</td>
                                                                    <td className="p-3 text-teal-400 font-mono">R {bid.amount}</td>
                                                                    <td className="p-3 text-gray-400">{bid.turnaroundTime}</td>
                                                                    <td className="p-3 text-right">
                                                                        <span className={`text-xs font-bold px-2 py-1 rounded ${
                                                                            bid.status === 'Accepted' ? 'bg-green-500 text-black' :
                                                                            bid.status === 'Rejected' ? 'text-red-500' :
                                                                            'text-yellow-500'
                                                                        }`}>
                                                                            {bid.status}
                                                                        </span>
                                                                    </td>
                                                                    <td className="p-3 text-right">
                                                                        {bid.status === 'Pending' && job.status !== 'Assigned' && (
                                                                            <button 
                                                                                onClick={() => handleAssignJob(job.id, bid.id)}
                                                                                className="bg-green-600 hover:bg-green-500 text-white text-xs font-bold px-3 py-1.5 rounded transition-colors"
                                                                            >
                                                                                Accept
                                                                            </button>
                                                                        )}
                                                                    </td>
                                                                </tr>
                                                            ))}
                                                        </tbody>
                                                    </table>
                                                )}
                                            </div>
                                        )}
                                    </div>
                                ))}
                            </div>
                        )}

                        {activeTab === 'finances' && (
                            <div className="flex items-center justify-center h-64 text-gray-500">
                                Financial overview charts coming soon.
                            </div>
                        )}
                    </div>
                </div>
            </div>
        </div>
    );
};
