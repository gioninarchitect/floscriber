
import React from 'react';

export const Header: React.FC = () => (
    <header className="text-center w-full">
        <h1 className="text-4xl sm:text-5xl font-extrabold text-transparent bg-clip-text bg-gradient-to-r from-blue-400 to-teal-300 mb-2">
            FloScriber
        </h1>
        <p className="text-lg text-gray-400">
            Real-time transcription and formatting for clear, accessible communication.
        </p>
    </header>
);