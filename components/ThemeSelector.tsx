
import React from 'react';

interface ThemeSelectorProps {
    selectedTheme: string;
    onThemeChange: (theme: string) => void;
    disabled: boolean;
}

const THEMES = ['Default', 'Scripture', 'Meeting Minutes', 'Lecture Notes'];

export const ThemeSelector: React.FC<ThemeSelectorProps> = ({ selectedTheme, onThemeChange, disabled }) => {
    return (
        <div className="flex items-center space-x-3 w-full max-w-xs md:max-w-none md:w-auto">
            <label htmlFor="theme-select" className="text-gray-400 font-medium">
                Document Theme:
            </label>
            <select
                id="theme-select"
                value={selectedTheme}
                onChange={(e) => onThemeChange(e.target.value)}
                disabled={disabled}
                className="bg-gray-700 border border-gray-600 text-white text-sm rounded-lg focus:ring-blue-500 focus:border-blue-500 block w-full p-2.5 transition-colors duration-200 disabled:opacity-50 disabled:cursor-not-allowed"
            >
                {THEMES.map(theme => (
                    <option key={theme} value={theme}>{theme}</option>
                ))}
            </select>
        </div>
    );
};
