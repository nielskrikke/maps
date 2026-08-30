import React, { createContext, useContext } from 'react';
import { Map as MapType, Pin, PinType, Character, WikiPage, MapLabel, Clock, Faction, FactionMatrix, WorldCalendar, ClockEventTriggered, ClockEventNotification } from '../types';

export type AppContextType = {
    maps: MapType[];
    pinTypes: PinType[];
    pins: Pin[];
    labels: MapLabel[];
    clocks: Clock[];
    characters: Character[];
    wikiPages: WikiPage[];
    factions: Faction[];
    factionMatrix: FactionMatrix;
    calendar: WorldCalendar | null;
    isPlayerView: boolean;
    error: { message: string; details?: any } | null;
    setError: (error: { message: string; details?: any } | null) => void;
    refreshData: (silent?: boolean) => Promise<void>;
    setIsPlayerView: React.Dispatch<React.SetStateAction<boolean>>;
    updateLocalPin: (pin: Pin) => void;
    updateLocalMap: (map: MapType) => void;
    updateLocalLabel: (label: MapLabel) => void;
    updateLocalClock: (clock: Clock) => void;
    updateLocalCharacter: (char: Character) => void;
    updateLocalPinType: (pt: PinType) => void;
    updateLocalWikiPage: (page: WikiPage) => void;
    updateLocalFaction: (faction: Faction) => void;
    updateLocalFactionMatrix: (matrix: FactionMatrix) => void;
    updateLocalCalendar: (calendar: WorldCalendar) => void;
    removeLocalItem: (type: 'map'|'pin'|'character'|'pintype'|'wikipage'|'label'|'clock'|'faction', id: string) => void;
    expandedWikiSection: 'wiki' | 'characters' | 'locations';
    setExpandedWikiSection: (section: 'wiki' | 'characters' | 'locations') => void;
    clockEventNotifications: ClockEventNotification[];
    fireClockEvents: (events: ClockEventTriggered[]) => void;
    dismissClockEvent: (id: string) => void;
};

export const AppContext = createContext<AppContextType | null>(null);

export const useAppContext = () => {
    const context = useContext(AppContext);
    if (!context) throw new Error('useAppContext must be used within an AppContextProvider');
    return context;
};
