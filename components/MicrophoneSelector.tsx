
import React, { useEffect, useState } from 'react';
import { MicIcon } from './icons/MicIcon';

interface MicrophoneSelectorProps {
    selectedDeviceId: string;
    onDeviceChange: (deviceId: string) => void;
    disabled: boolean;
    permissionGranted: boolean;
}

interface MediaDevice {
    deviceId: string;
    label: string;
}

export const MicrophoneSelector: React.FC<MicrophoneSelectorProps> = ({ selectedDeviceId, onDeviceChange, disabled, permissionGranted }) => {
    const [devices, setDevices] = useState<MediaDevice[]>([]);

    useEffect(() => {
        let isMounted = true;

        const getDevices = async () => {
            try {
                // Enumerate devices. Labels might be empty if permission is not yet granted.
                const deviceInfos = await navigator.mediaDevices.enumerateDevices();
                const audioInputs = deviceInfos
                    .filter(d => d.kind === 'audioinput')
                    .map((d, index) => ({
                        deviceId: d.deviceId,
                        // If label is missing, create a generic one based on index
                        label: d.label || (d.deviceId === 'default' ? 'Default Microphone' : `Microphone ${index + 1}`)
                    }));
                
                if (isMounted) {
                    setDevices(audioInputs);
                    
                    // If we have devices but nothing selected (or selection no longer exists), select the first one (usually default)
                    if (audioInputs.length > 0 && (!selectedDeviceId || !audioInputs.find(d => d.deviceId === selectedDeviceId))) {
                         // Prefer 'default' if it exists, otherwise the first one
                         const defaultDevice = audioInputs.find(d => d.deviceId === 'default');
                         if (defaultDevice && !selectedDeviceId) {
                             onDeviceChange(defaultDevice.deviceId);
                         } else if (!selectedDeviceId && audioInputs.length > 0) {
                             onDeviceChange(audioInputs[0].deviceId);
                         }
                    }
                }
            } catch (error) {
                console.error("Error enumerating devices:", error);
            }
        };

        getDevices();
        
        // Listen for device changes (plug/unplug)
        navigator.mediaDevices.addEventListener('devicechange', getDevices);
        
        return () => {
            isMounted = false;
            navigator.mediaDevices.removeEventListener('devicechange', getDevices);
        };
    }, [permissionGranted, selectedDeviceId, onDeviceChange]);

    // Don't render if no devices found (or strictly blocked)
    if (devices.length === 0) return null;

    return (
        <div className="flex items-center space-x-3 w-full max-w-xs md:max-w-none md:w-auto">
             <label htmlFor="mic-select" className="text-gray-400 font-medium flex items-center gap-2 whitespace-nowrap">
                <MicIcon className="w-4 h-4" />
                Input:
            </label>
            <select
                id="mic-select"
                value={selectedDeviceId}
                onChange={(e) => onDeviceChange(e.target.value)}
                disabled={disabled}
                className="bg-gray-700 border border-gray-600 text-white text-sm rounded-lg focus:ring-blue-500 focus:border-blue-500 block w-full p-2.5 transition-colors duration-200 disabled:opacity-50 disabled:cursor-not-allowed max-w-[200px] truncate"
            >
                {devices.map(device => (
                    <option key={device.deviceId} value={device.deviceId}>
                        {device.label}
                    </option>
                ))}
            </select>
        </div>
    );
};
