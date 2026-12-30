
import React, { useState, useEffect, useCallback } from 'react';
import { useAuth } from '../App';
import { Map as MapType, Pin, PinType, Character, WikiPage, MapLabel, Clock, Faction, FactionMatrix, WorldCalendar, ClockEventTriggered, ClockEventNotification } from '../types';
import { supabase, ensureFreshSession, withTimeout } from '../services/supabase';
import Sidebar from './Sidebar';
import MapViewer from './MapViewer';
import PinDetails from './PinDetails';
import Wiki from './Wiki';
import { MapManagerModal, PinEditorModal, PinTypeManagerModal, PlayerManagerModal, CharacterManagerModal, DMToolsModal, UserSettingsModal, WikiPageManagerModal, LabelEditorModal, ClockManagerModal, CalendarManagerModal } from './Modals';
import { FactionManagerModal } from './FactionManagerModal';
import { CampaignTimelineModal } from './CampaignTimelineModal';
import { Icon } from './Icons';
import { AppContext } from '../contexts/AppContext';
import { normalizeDayParts, normalizeMonths, getAbsoluteDay, getElapsedWorldHours } from '../lib/calendar';
import { normalizeClock, advanceClock, getClockPosition } from '../lib/clock';

const Dashboard: React.FC = () => {
    const { user, signOut } = useAuth();
    const [maps, setMaps] = useState<MapType[]>([]);
    const [pinTypes, setPinTypes] = useState<PinType[]>([]);
    const [pins, setPins] = useState<Pin[]>([]);
    const [labels, setLabels] = useState<MapLabel[]>([]);
    const [clocks, setClocks] = useState<Clock[]>([]);
    const [characters, setCharacters] = useState<Character[]>([]);
    const [wikiPages, setWikiPages] = useState<WikiPage[]>([]);
    const [factions, setFactions] = useState<Faction[]>([]);
    const [factionMatrix, setFactionMatrix] = useState<FactionMatrix>({});
    const [calendar, setCalendar] = useState<WorldCalendar | null>(null);
    const [clockEventNotifications, setClockEventNotifications] = useState<ClockEventNotification[]>([]);
    const [error, setError] = useState<{ message: string; details?: any } | null>(null);
    
    // View State
    const [currentView, setCurrentView] = useState<'map' | 'wiki'>('map');
    
    // Unified Selection State
    const [selectedMap, setSelectedMap] = useState<MapType | null>(null);
    const [selectedPin, setSelectedPin] = useState<Pin | null>(null);
    const [selectedCharacter, setSelectedCharacter] = useState<Character | null>(null);
    const [selectedWikiPage, setSelectedWikiPage] = useState<WikiPage | null>(null);
    const [expandedWikiSection, setExpandedWikiSection] = useState<'wiki' | 'characters' | 'locations'>('wiki');

    // Highlight State (for locating pins from Wiki)
    const [highlightedPinId, setHighlightedPinId] = useState<string | null>(null);
    
    const [isPlayerView, setIsPlayerView] = useState(user?.profile.role === 'Player');
    const [loading, setLoading] = useState(true);
    const [hasInitializedUrl, setHasInitializedUrl] = useState(false);

    // Modal states
    const [isDMToolsOpen, setDMToolsOpen] = useState(false);
    const [isMapManagerOpen, setMapManagerOpen] = useState(false);
    const [isPinTypeManagerOpen, setPinTypeManagerOpen] = useState(false);
    const [isPlayerManagerOpen, setPlayerManagerOpen] = useState(false);
    const [isCharacterManagerOpen, setCharacterManagerOpen] = useState(false);
    const [isWikiPageManagerOpen, setWikiPageManagerOpen] = useState(false);
    const [isWikiPageTypeManagerOpen, setWikiPageTypeManagerOpen] = useState(false);
    const [isClockManagerOpen, setClockManagerOpen] = useState(false);
    const [isCalendarManagerOpen, setCalendarManagerOpen] = useState(false);
    const [isTimelineOpen, setTimelineOpen] = useState(false);
    const [isFactionManagerOpen, setFactionManagerOpen] = useState(false);
    const [isUserSettingsOpen, setUserSettingsOpen] = useState(false);
    const [editingPin, setEditingPin] = useState<Partial<Pin> | null>(null);
    const [editingLabel, setEditingLabel] = useState<Partial<MapLabel> | null>(null);
    const [wikiPageToEdit, setWikiPageToEdit] = useState<WikiPage | null>(null);
    const [characterToEdit, setCharacterToEdit] = useState<Character | null>(null);

    useEffect(() => {
        if (user) {
            setIsPlayerView(user.profile.role === 'Player');
        }
    }, [user?.id]);

    const refreshData = useCallback(async (silent = false) => {
        if (!user) return;
        if (!silent) setLoading(true);

        const isDM = user.profile.role === 'DM';

        // Fetch all fields including image_url to ensure MapViewer works correctly and supports pre-loading
        const mapsQuery = supabase.from('maps').select('*').order('name', {ascending: true});
        if (!isDM) mapsQuery.eq('is_visible', true);

        const promises = [
            mapsQuery,
            supabase.from('pin_types').select('*').order('name', {ascending: true}),
            (isDM && !isPlayerView) 
                ? supabase.from('pins').select('*, pin_types(*)').order('title', {ascending: true}) 
                : supabase.from('pins').select('*, pin_types(*)').eq('is_visible', true).order('title', {ascending: true}),
            supabase.from('characters').select('*').order('name', {ascending: true}),
            (isDM && !isPlayerView)
                ? supabase.from('wiki_pages').select('*').order('title', {ascending: true})
                : supabase.from('wiki_pages').select('*').eq('is_visible', true).order('title', {ascending: true}),
            (isDM && !isPlayerView)
                ? supabase.from('map_labels').select('*')
                : supabase.from('map_labels').select('*').eq('is_visible', true),
            (isDM && !isPlayerView)
                ? supabase.from('progress_clocks').select('*').order('created_at', { ascending: false })
                : null
        ].filter(Boolean);

        try {
            await ensureFreshSession();
            const results = await withTimeout(
                Promise.all(promises),
                12000,
                "Datastore retrieval timed out. Please check your internet connection."
            );
            
            const [mapsRes, pinTypesRes, pinsRes, charsRes, wikiPagesRes, labelsRes, clocksRes] = results;

            if (mapsRes.error) setError({ message: "Maps error", details: mapsRes.error });
            if (pinsRes.error) setError({ message: "Pins error", details: pinsRes.error });
            if (labelsRes.error) {
                 console.error("Labels error", labelsRes.error);
            }
            if (clocksRes && clocksRes.error) {
                 console.error("Clocks error", clocksRes.error);
            }
            if (pinTypesRes.error) setError({ message: "Pin Types error", details: pinTypesRes.error });
            if (charsRes.error) setError({ message: "Characters error", details: charsRes.error });
            if (wikiPagesRes.error) {
                console.error("Wiki Pages error", wikiPagesRes.error);
                if (wikiPagesRes.error.code === '42P01') {
                    setError({ 
                        message: "Wiki table missing", 
                        details: "The 'wiki_pages' table does not exist in your database. Please run the SQL setup script provided in the instructions." 
                    });
                } else {
                    setError({ message: "Wiki Pages error", details: wikiPagesRes.error });
                }
            }

            if (mapsRes.data) setMaps(mapsRes.data as MapType[]);
            if (pinTypesRes.data) setPinTypes(pinTypesRes.data);
            if (pinsRes.data) setPins(pinsRes.data as Pin[]);
            if (charsRes.data) setCharacters(charsRes.data as Character[]);
            if (wikiPagesRes.data) setWikiPages(wikiPagesRes.data as WikiPage[]);
            if (labelsRes.data) setLabels(labelsRes.data as MapLabel[]);
            if (clocksRes && clocksRes.data) setClocks((clocksRes.data as any[]).map(normalizeClock));

            // Factions fetching with dual storage / dynamic local cache sync
            let fetchedFactions: Faction[] = [];
            let fetchedMatrix: FactionMatrix = {};
            
            try {
                const factionsRes = await supabase.from('factions').select('*').order('name', { ascending: true });
                if (factionsRes.error) {
                    console.warn("Factions table query returned error, falling back to localStorage:", factionsRes.error.message);
                    throw factionsRes.error;
                }
                fetchedFactions = (factionsRes.data || []).map((f: any) => ({
                    id: f.id,
                    name: f.name,
                    currentReputation: f.current_reputation ?? 0,
                    minScale: f.min_scale ?? -100,
                    maxScale: f.max_scale ?? 100,
                    historyLog: typeof f.history_log === 'string' ? JSON.parse(f.history_log) : (f.history_log || [])
                })) as Faction[];
                // Synchronize local cache
                localStorage.setItem('dnd_factions', JSON.stringify(fetchedFactions));
            } catch (err) {
                const saved = localStorage.getItem('dnd_factions');
                if (saved) {
                    try {
                        fetchedFactions = JSON.parse(saved);
                    } catch (e) {
                        console.error("Local factions parsing failed", e);
                    }
                }
            }

            try {
                const matrixRes = await supabase.from('faction_matrix').select('*').limit(1);
                if (matrixRes.error) {
                    console.warn("Faction matrix table query returned error, falling back to localStorage:", matrixRes.error.message);
                    throw matrixRes.error;
                }
                if (matrixRes.data && matrixRes.data.length > 0) {
                    const row = matrixRes.data[0];
                    fetchedMatrix = typeof row.matrix_data === 'string' ? JSON.parse(row.matrix_data) : (row.matrix_data || {});
                    localStorage.setItem('dnd_faction_matrix_db_id', row.id);
                }
                localStorage.setItem('dnd_faction_matrix', JSON.stringify(fetchedMatrix));
            } catch (err) {
                const saved = localStorage.getItem('dnd_faction_matrix');
                if (saved) {
                    try {
                        fetchedMatrix = JSON.parse(saved);
                    } catch (e) {
                        console.error("Local matrix parsing failed", e);
                    }
                }
            }

            // World calendar fetching with dual storage / dynamic local cache sync
            let fetchedCalendar: WorldCalendar | null = null;
            try {
                const calendarRes = await supabase.from('world_calendar').select('*').limit(1);
                if (calendarRes.error) {
                    console.warn("World calendar table query returned error, falling back to localStorage:", calendarRes.error.message);
                    throw calendarRes.error;
                }
                if (calendarRes.data && calendarRes.data.length > 0) {
                    const row = calendarRes.data[0];
                    const parsedSeasons = typeof row.seasons === 'string' ? JSON.parse(row.seasons) : (row.seasons || []);
                    const parsedDayNames = typeof row.day_names === 'string' ? JSON.parse(row.day_names) : (row.day_names || []);
                    const parsedDayParts = typeof row.day_parts === 'string' ? JSON.parse(row.day_parts) : (row.day_parts || []);
                    const parsedMonths = typeof row.months === 'string' ? JSON.parse(row.months) : (row.months || null);
                    const parsedCampaignStart = typeof row.campaign_start === 'string' ? JSON.parse(row.campaign_start) : (row.campaign_start || null);
                    const seasonTotal = (parsedSeasons || []).reduce((sum: number, s: any) => sum + Math.max(1, Math.floor(s.days) || 1), 0);
                    fetchedCalendar = {
                        id: row.id,
                        seasons: parsedSeasons,
                        months: normalizeMonths(parsedMonths, seasonTotal),
                        day_names: parsedDayNames,
                        day_parts: normalizeDayParts(parsedDayParts, parsedSeasons.length, row.hours_per_day),
                        campaign_start: parsedCampaignStart || { year: 1, month: 0, day: 0, hour: 0 },
                        hours_per_day: row.hours_per_day,
                        current_hour: row.current_hour,
                        current_day: row.current_day,
                        created_at: row.created_at,
                        updated_at: row.updated_at,
                    };
                    localStorage.setItem('dnd_world_calendar', JSON.stringify(fetchedCalendar));
                } else {
                    localStorage.removeItem('dnd_world_calendar');
                }
            } catch (err) {
                const saved = localStorage.getItem('dnd_world_calendar');
                if (saved) {
                    try {
                        fetchedCalendar = JSON.parse(saved);
                    } catch (e) {
                        console.error("Local world calendar parsing failed", e);
                    }
                }
            }
            setCalendar(fetchedCalendar);

            setFactions(fetchedFactions);
            setFactionMatrix(fetchedMatrix);

            if (mapsRes.error) console.error("Maps error", mapsRes.error);
            if (pinsRes.error) console.error("Pins error", pinsRes.error);
        } catch (err: any) {
            console.error("refreshData fail:", err);
            setError({ message: "Failed to sync data with database", details: err.message || err });
        } finally {
            if (!silent) setLoading(false);
        }
    }, [user, isPlayerView]);

    useEffect(() => {
        refreshData();
    }, [refreshData]);

    // 1. Restore state from URL on initial load once loading concludes
    useEffect(() => {
        if (loading) return;
        if (hasInitializedUrl) return;

        const searchParams = new URLSearchParams(window.location.search);
        const hashStr = window.location.hash.startsWith('#') ? window.location.hash.substring(1) : window.location.hash;
        const hashParams = new URLSearchParams(hashStr.includes('?') ? hashStr.split('?')[1] : hashStr);

        const getParam = (name: string) => searchParams.get(name) || hashParams.get(name);

        const urlView = getParam('view') as 'map' | 'wiki' | null;
        const mapId = getParam('map_id');
        const pinId = getParam('pin_id');
        const wikiId = getParam('wiki_id');
        const charId = getParam('character_id');
        const section = getParam('section') as 'wiki' | 'characters' | 'locations' | null;

        let stateView: 'map' | 'wiki' = 'map';
        let stateMap: MapType | null = null;
        let statePin: Pin | null = null;
        let stateWiki: WikiPage | null = null;
        let stateChar: Character | null = null;

        if (urlView === 'wiki' || urlView === 'map') {
            stateView = urlView;
        }

        if (mapId) {
            const foundMap = maps.find(m => m.id === mapId);
            if (foundMap) {
                stateMap = foundMap;
            }
        }

        if (pinId) {
            const foundPin = pins.find(p => p.id === pinId);
            if (foundPin) {
                statePin = foundPin;
                if (!stateMap) {
                    const parentMap = maps.find(m => m.id === foundPin.map_id);
                    if (parentMap) stateMap = parentMap;
                }
            }
        }

        if (wikiId) {
            const foundWiki = wikiPages.find(w => w.id === wikiId);
            if (foundWiki) {
                stateWiki = foundWiki;
            }
        }

        if (charId) {
            const foundChar = characters.find(c => c.id === charId);
            if (foundChar) {
                stateChar = foundChar;
            }
        }

        if (section === 'wiki' || section === 'characters' || section === 'locations') {
            setExpandedWikiSection(section);
        }

        // Apply state updates to synchronize UI
        setCurrentView(stateView);
        if (stateMap) setSelectedMap(stateMap);
        if (statePin) setSelectedPin(statePin);
        if (stateWiki) setSelectedWikiPage(stateWiki);
        if (stateChar) setSelectedCharacter(stateChar);

        setHasInitializedUrl(true);
    }, [loading, maps, pins, wikiPages, characters, hasInitializedUrl]);

    // 2. Synchronize active state with the URL address bar
    useEffect(() => {
        if (!hasInitializedUrl) return;

        const params = new URLSearchParams(window.location.search);

        params.set('view', currentView);

        if (selectedMap) {
            params.set('map_id', selectedMap.id);
        } else {
            params.delete('map_id');
        }

        if (selectedPin) {
            params.set('pin_id', selectedPin.id);
        } else {
            params.delete('pin_id');
        }

        if (selectedWikiPage) {
            params.set('wiki_id', selectedWikiPage.id);
        } else {
            params.delete('wiki_id');
        }

        if (selectedCharacter) {
            params.set('character_id', selectedCharacter.id);
        } else {
            params.delete('character_id');
        }

        if (expandedWikiSection) {
            params.set('section', expandedWikiSection);
        } else {
            params.delete('section');
        }

        const newSearch = params.toString() ? `?${params.toString()}` : window.location.pathname;
        
        // Quietly update the URL without triggering navigation or route reload
        window.history.replaceState(null, '', newSearch);
    }, [currentView, selectedMap, selectedPin, selectedWikiPage, selectedCharacter, expandedWikiSection, hasInitializedUrl]);

    const updateLocalPin = (pin: Pin) => {
        setPins(prev => {
            const idx = prev.findIndex(p => p.id === pin.id);
            let newPins = [...prev];
            if (idx >= 0) {
                newPins[idx] = pin;
            } else {
                newPins.push(pin);
            }
            return newPins.sort((a, b) => a.title.localeCompare(b.title));
        });
        if (selectedPin?.id === pin.id) setSelectedPin(pin);
    };

    const updateLocalMap = (map: MapType) => {
        setMaps(prev => {
            const idx = prev.findIndex(m => m.id === map.id);
            let newMaps = [...prev];
            if (idx >= 0) {
                newMaps[idx] = map;
            } else {
                newMaps.push(map);
            }
            return newMaps.sort((a, b) => a.name.localeCompare(b.name));
        });
        if (selectedMap?.id === map.id) setSelectedMap(map);
    };

    const updateLocalLabel = (label: MapLabel) => {
        setLabels(prev => {
            const idx = prev.findIndex(l => l.id === label.id);
            let newLabels = [...prev];
            if (idx >= 0) {
                newLabels[idx] = label;
            } else {
                newLabels.push(label);
            }
            return newLabels;
        });
    };

    const updateLocalClock = (clock: Clock) => {
        setClocks(prev => {
            const idx = prev.findIndex(c => c.id === clock.id);
            let newClocks = [...prev];
            if (idx >= 0) {
                newClocks[idx] = clock;
            } else {
                newClocks.push(clock);
            }
            return newClocks.sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
        });
    };

    const updateLocalCharacter = (char: Character) => {
        setCharacters(prev => {
            const idx = prev.findIndex(c => c.id === char.id);
            let newChars = [...prev];
            if (idx >= 0) {
                newChars[idx] = char;
            } else {
                newChars.push(char);
            }
            return newChars.sort((a, b) => a.name.localeCompare(b.name));
        });
    };

    const updateLocalPinType = (pt: PinType) => {
        setPinTypes(prev => {
            const idx = prev.findIndex(p => p.id === pt.id);
            if (idx >= 0) {
                const newPt = [...prev];
                newPt[idx] = pt;
                return newPt;
            }
            return [...prev, pt];
        });
    };

    const updateLocalWikiPage = (page: WikiPage) => {
        setWikiPages(prev => {
            const idx = prev.findIndex(p => p.id === page.id);
            let newPages = [...prev];
            if (idx >= 0) {
                newPages[idx] = page;
            } else {
                newPages.push(page);
            }
            return newPages.sort((a, b) => a.title.localeCompare(b.title));
        });
    };

    const updateLocalFaction = async (fac: Faction) => {
        setFactions(prev => {
            const idx = prev.findIndex(f => f.id === fac.id);
            let newFacs = [...prev];
            if (idx >= 0) {
                newFacs[idx] = fac;
            } else {
                newFacs.push(fac);
            }
            localStorage.setItem('dnd_factions', JSON.stringify(newFacs));
            return newFacs.sort((a, b) => a.name.localeCompare(b.name));
        });

        try {
            await ensureFreshSession();
            const dbPayload = {
                id: fac.id,
                name: fac.name,
                current_reputation: fac.currentReputation,
                min_scale: fac.minScale,
                max_scale: fac.maxScale,
                history_log: fac.historyLog,
                created_by: user?.id
            };
            await withTimeout(
                supabase.from('factions').upsert(dbPayload),
                5000,
                "Faction synchronisation timed out."
            );
        } catch (err) {
            console.error("Supabase faction upsert fail:", err);
        }
    };

    const updateLocalFactionMatrix = async (matrix: FactionMatrix) => {
        setFactionMatrix(matrix);
        localStorage.setItem('dnd_faction_matrix', JSON.stringify(matrix));

        try {
            await ensureFreshSession();
            const dbId = localStorage.getItem('dnd_faction_matrix_db_id');
            const dbPayload: any = { matrix_data: matrix };
            if (dbId) {
                dbPayload.id = dbId;
            }
            const res = await withTimeout(
                supabase.from('faction_matrix').upsert(dbPayload).select(),
                5000,
                "Faction matrix synchronisation timed out."
            );
            if (!res.error && res.data && res.data.length > 0) {
                localStorage.setItem('dnd_faction_matrix_db_id', res.data[0].id);
            }
        } catch (err) {
            console.error("Supabase matrix upsert fail:", err);
        }
    };

    const updateLocalCalendar = (calendar: WorldCalendar) => {
        setCalendar(calendar);
        try {
            localStorage.setItem('dnd_world_calendar', JSON.stringify(calendar));
        } catch (e) {
            console.warn("Could not cache world calendar:", e);
        }
    };

    const dismissClockEvent = useCallback((id: string) => {
        setClockEventNotifications(prev => prev.filter(n => n.id !== id));
    }, []);

    const fireClockEvents = useCallback((events: ClockEventTriggered[]) => {
        if (!events || events.length === 0) return;
        const notifications: ClockEventNotification[] = events.map(ev => ({
            ...ev,
            id: `${ev.clockId}-${ev.part}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        }));
        setClockEventNotifications(prev => [...prev, ...notifications].slice(-5));
    }, []);

    // Auto-advance progress clocks whenever the world calendar moves forward
    useEffect(() => {
        if (!calendar || clocks.length === 0) return;

        const changed: Clock[] = [];
        const triggered: ClockEventTriggered[] = [];

        for (const clock of clocks) {
            const unit = clock.unit || 'day';
            const position = getClockPosition(calendar, clock);

            if (!clock.auto_tracked) {
                // First sync: record the current position without back-filling progress
                changed.push({
                    ...clock,
                    auto_tracked: true,
                    last_synced_day: getAbsoluteDay(calendar),
                    last_synced_hour: getElapsedWorldHours(calendar),
                });
                continue;
            }

            const last = unit === 'hour' ? (clock.last_synced_hour ?? 0) : (clock.last_synced_day ?? 0);
            const delta = position - last;
            if (delta > 0) {
                const { clock: advanced, triggered: evs } = advanceClock(clock, delta);
                changed.push({
                    ...advanced,
                    last_synced_day: unit === 'day' ? position : (clock.last_synced_day ?? 0),
                    last_synced_hour: unit === 'hour' ? position : (clock.last_synced_hour ?? 0),
                });
                triggered.push(...evs);
            }
        }

        if (changed.length === 0) return;

        changed.forEach(c => updateLocalClock(c));
        if (triggered.length > 0 && user?.profile.role === 'DM') {
            fireClockEvents(triggered);
        }

        ensureFreshSession()
            .then(() => Promise.all(changed.map(c =>
                withTimeout(
                    supabase.from('progress_clocks').update({
                        filled: c.filled,
                        last_synced_day: c.last_synced_day ?? 0,
                        last_synced_hour: c.last_synced_hour ?? 0,
                        auto_tracked: c.auto_tracked ?? false,
                    }).eq('id', c.id),
                    5000,
                    "Clock synchronisation timed out."
                )
            )))
            .catch(err => console.error("Clock auto-advance persistence failed:", err));
    }, [calendar, clocks, user?.profile.role, fireClockEvents]);

    const removeLocalItem = (type: 'map'|'pin'|'character'|'pintype'|'wikipage'|'label'|'clock'|'faction', id: string) => {
        if(type === 'map') setMaps(prev => prev.filter(m => m.id !== id));
        if(type === 'pin') setPins(prev => prev.filter(p => p.id !== id));
        if(type === 'character') setCharacters(prev => prev.filter(c => c.id !== id));
        if(type === 'pintype') setPinTypes(prev => prev.filter(p => p.id !== id));
        if(type === 'wikipage') setWikiPages(prev => prev.filter(p => p.id !== id));
        if(type === 'label') setLabels(prev => prev.filter(l => l.id !== id));
        if(type === 'clock') setClocks(prev => prev.filter(c => c.id !== id));
        if(type === 'faction') {
            setFactions(prev => {
                const filtered = prev.filter(f => f.id !== id);
                localStorage.setItem('dnd_factions', JSON.stringify(filtered));
                return filtered;
            });
            ensureFreshSession()
                .then(() => withTimeout(supabase.from('factions').delete().eq('id', id), 5000))
                .then(({ error }) => {
                    if (error) throw error;
                })
                .catch((error) => {
                    console.warn("Supabase faction delete fail:", error);
                    setError({ 
                        message: "Failed to dissolve faction", 
                        details: error.message || "You might not have DM permission to delete factions, or there was a system error." 
                    });
                    refreshData(true); // Refetches database state to restore the faction item in the local list
                });
        }
    };

    const handleSelectMap = async (map: MapType | null) => {
        if (map && !map.image_url) {
            // Fetch full map data including image_url when selected
            try {
                await ensureFreshSession();
                const res = await withTimeout(
                    supabase.from('maps').select('*').eq('id', map.id).single(),
                    5000,
                    "Map pre-fetch timed out."
                );
                if (res.data) {
                    updateLocalMap(res.data);
                    setSelectedMap(res.data);
                } else if (res.error) {
                    console.error("Error fetching full map data:", res.error);
                }
            } catch (err) {
                console.error("Exception fetching map pre-fetch:", err);
            }
        } else {
            setSelectedMap(map);
        }
        setSelectedPin(null);
        setSelectedCharacter(null);
        setHighlightedPinId(null);
    };

    const handleSelectPin = (pin: Pin | null) => {
        setSelectedPin(pin);
        setSelectedCharacter(null);
        if (pin) {
            const parentMap = maps.find(m => m.id === pin.map_id);
            if(parentMap) setSelectedMap(parentMap);
        }
        setHighlightedPinId(null);
    };

    const handleSelectWikiPage = (page: WikiPage | null) => {
        setSelectedWikiPage(page);
        if (page) {
            setSelectedMap(null);
            setSelectedPin(null);
            setSelectedCharacter(null);
            setCurrentView('wiki');
        }
    };

    const handleSelectCharacter = (char: Character | null) => {
        setSelectedCharacter(char);
        setSelectedPin(null);
        setSelectedMap(null);
    };

    const handlePinSave = async (savedPin?: Pin) => {
        setEditingPin(null);
        if (savedPin) {
            updateLocalPin(savedPin);
        } else {
            await refreshData(true);
        }
    };
    
    const handleMovePin = async (pinId: string, x: number, y: number) => {
        setPins(prev => prev.map(p => p.id === pinId ? { ...p, x_coord: x, y_coord: y } : p));
        try {
            await ensureFreshSession();
            const { error } = await withTimeout(
                supabase.from('pins').update({ x_coord: x, y_coord: y }).eq('id', pinId),
                5000,
                "Moving pin timed out."
            );
            if (error) {
                console.error("Error moving pin:", error);
                refreshData(true);
            }
        } catch (err) {
            console.error("Exception moving pin:", err);
            refreshData(true);
        }
    };

    const handleMoveLabel = async (labelId: string, x: number, y: number) => {
        setLabels(prev => prev.map(l => l.id === labelId ? { ...l, x_coord: x, y_coord: y } : l));
        try {
            await ensureFreshSession();
            const { error } = await withTimeout(
                supabase.from('map_labels').update({ x_coord: x, y_coord: y }).eq('id', labelId),
                5000,
                "Moving label timed out."
            );
            if (error) {
                console.error("Error moving label:", error);
                refreshData(true);
            }
        } catch (err) {
            console.error("Exception moving label:", err);
            refreshData(true);
        }
    };
    
    const handleOpenWikiCharacter = (charId: string) => {
        const char = characters.find(c => c.id === charId);
        if (char) {
            setSelectedCharacter(char);
            setSelectedMap(null);
            setSelectedPin(null);
            setCurrentView('wiki');
        }
    };

    if (loading) {
        return (
            <div className="flex h-screen w-full items-center justify-center bg-dnd-dark">
                <Icon name="spinner" className="h-12 w-12 animate-spin text-dnd-gold" />
            </div>
        );
    }
    
    return (
        <AppContext.Provider value={{ 
            maps, pinTypes, pins, labels, clocks, characters, wikiPages, factions, factionMatrix, calendar, isPlayerView, error, setError, refreshData, setIsPlayerView,
            updateLocalPin, updateLocalMap, updateLocalLabel, updateLocalClock, updateLocalCharacter, updateLocalPinType, updateLocalWikiPage,
            updateLocalFaction, updateLocalFactionMatrix, updateLocalCalendar, removeLocalItem,
            expandedWikiSection, setExpandedWikiSection,
            clockEventNotifications, fireClockEvents, dismissClockEvent
        }}>
            <div className="flex h-screen w-full flex-col md:flex-row overflow-hidden bg-dnd-dark text-dnd-text">
                {error && (
                    <div className="fixed top-4 left-1/2 -translate-x-1/2 z-[100] w-full max-w-md px-4">
                        <div className="bg-dnd-red/90 backdrop-blur-xl border border-dnd-red/30 p-4 rounded-2xl shadow-2xl flex items-start gap-4">
                            <div className="p-2 bg-dnd-red/20 rounded-xl text-white">
                                <Icon name="skull" className="w-5 h-5" />
                            </div>
                            <div className="flex-1 min-w-0">
                                <h4 className="text-white font-bold text-sm tracking-tight">{error.message}</h4>
                                <p className="text-white/70 text-xs mt-1 font-medium leading-relaxed truncate">
                                    {typeof error.details === 'string' ? error.details : (error.details?.message || "An unexpected disturbance in the weave occurred.")}
                                </p>
                            </div>
                            <button 
                                onClick={() => setError(null)}
                                className="p-1 text-white/40 hover:text-white transition-colors"
                            >
                                <Icon name="close" className="w-4 h-4" />
                            </button>
                        </div>
                    </div>
                )}
                
                {/* Clock Event Popups */}
                {clockEventNotifications.length > 0 && (
                    <div className="fixed top-4 right-4 z-[120] w-80 max-w-[calc(100vw-2rem)] space-y-2">
                        {clockEventNotifications.map(n => (
                            <div key={n.id} className="rounded-2xl border border-dnd-gold/30 bg-dnd-panel/95 backdrop-blur-xl shadow-2xl overflow-hidden">
                                <div className="flex items-center justify-between gap-2 bg-dnd-gold/10 border-b border-dnd-gold/15 px-4 py-2">
                                    <div className="flex items-center gap-2 min-w-0">
                                        <Icon name="clock" className="w-3.5 h-3.5 text-dnd-gold flex-shrink-0" />
                                        <span className="text-[10px] font-bold uppercase tracking-widest text-dnd-gold truncate">{n.clockTitle} · Part {n.part}</span>
                                    </div>
                                    <button onClick={() => dismissClockEvent(n.id)} className="p-1 text-dnd-text/40 hover:text-white transition-colors flex-shrink-0">
                                        <Icon name="close" className="w-3.5 h-3.5" />
                                    </button>
                                </div>
                                <div className="p-4">
                                    <h4 className="font-serif font-bold text-white text-sm leading-snug">{n.title}</h4>
                                    {n.text && <p className="text-xs text-dnd-text/70 mt-1.5 leading-relaxed">{n.text}</p>}
                                </div>
                            </div>
                        ))}
                    </div>
                )}
                
                {/* Background Map Preloader */}
                <div className="fixed -z-50 invisible pointer-events-none opacity-0 h-0 w-0 overflow-hidden">
                    {maps.map(map => (
                        <img key={`preload-${map.id}`} src={map.image_url} alt="" referrerPolicy="no-referrer" />
                    ))}
                </div>

                <Sidebar
                    selectedMap={selectedMap}
                    selectedPin={selectedPin}
                    selectedCharacter={selectedCharacter}
                    selectedWikiPage={selectedWikiPage}
                    onSelectMap={handleSelectMap}
                    onSelectPin={handleSelectPin}
                    onSelectCharacter={handleSelectCharacter}
                    onSelectWikiPage={handleSelectWikiPage}
                    currentView={currentView}
                    onViewChange={setCurrentView}
                    onDMToolsOpen={() => setDMToolsOpen(true)}
                    onUserSettingsOpen={() => setUserSettingsOpen(true)}
                    onFactionManagerOpen={() => setFactionManagerOpen(true)}
                    onTimelineOpen={() => setTimelineOpen(true)}
                />
                <main className="relative flex-1 p-2 md:p-4 overflow-hidden">
                    <div className="h-full w-full glass-panel overflow-hidden relative">
                        {currentView === 'map' ? (
                            <>
                                {selectedMap ? (
                                    <MapViewer
                                        map={selectedMap}
                                        onSelectPin={(pin) => {
                                            setSelectedPin(pin);
                                            setHighlightedPinId(null); 
                                        }}
                                        onSelectLabel={(label) => {
                                            if (user?.profile.role === 'DM' && !isPlayerView) {
                                                setEditingLabel(label);
                                            }
                                        }}
                                        onAddPin={(coords) => {
                                            if (user?.profile.role === 'DM' && !isPlayerView) {
                                                setEditingPin({ x_coord: coords.x, y_coord: coords.y, map_id: selectedMap.id });
                                                setHighlightedPinId(null);
                                            }
                                        }}
                                        onAddLabel={(coords) => {
                                            if (user?.profile.role === 'DM' && !isPlayerView) {
                                                setEditingLabel({ x_coord: coords.x, y_coord: coords.y, map_id: selectedMap.id, font_size: 24, color: '#e5c983' });
                                            }
                                        }}
                                        onMovePin={handleMovePin}
                                        onMoveLabel={handleMoveLabel}
                                        highlightedPinId={highlightedPinId}
                                    />
                                ) : (
                                    <div className="flex h-full w-full items-center justify-center text-dnd-text/30">
                                        <div className="text-center">
                                            <Icon name="map" className="mx-auto h-24 w-24 opacity-10 mb-6" />
                                            <h2 className="text-3xl font-serif font-black tracking-tighter text-transparent bg-clip-text bg-gradient-to-b from-[#e5c983] to-[#8a7238] drop-shadow-2xl uppercase mb-2">
                                                ATLAS
                                            </h2>
                                            <p className="text-lg">Select a map from the sidebar to begin your exploration</p>
                                        </div>
                                    </div>
                                )}
                                <PinDetails 
                                    pin={selectedPin} 
                                    onClose={() => setSelectedPin(null)} 
                                    onEdit={(pin) => setEditingPin(pin)}
                                    mapId={selectedMap?.id}
                                    onOpenWiki={handleOpenWikiCharacter}
                                    onOpenWikiPage={(pageId) => {
                                        const page = wikiPages.find(p => p.id === pageId);
                                        if (page) handleSelectWikiPage(page);
                                    }}
                                />
                            </>
                        ) : (
                            <Wiki 
                                selectedMap={selectedMap}
                                selectedPin={selectedPin}
                                selectedCharacter={selectedCharacter}
                                selectedWikiPage={selectedWikiPage}
                                onSelectMap={(map) => {
                                    setSelectedMap(map);
                                    setCurrentView('map');
                                }}
                                onLocatePin={(pin) => {
                                    const map = maps.find(m => m.id === pin.map_id);
                                    if(map) {
                                        setSelectedMap(map);
                                        setHighlightedPinId(pin.id); 
                                        setSelectedPin(null); 
                                        setCurrentView('map');
                                    }
                                }}
                                onSelectWikiPage={handleSelectWikiPage}
                                onSelectCharacter={handleSelectCharacter}
                                onSelectPin={handleSelectPin}
                                onEditWikiPage={(page) => {
                                    setWikiPageToEdit(page);
                                    setWikiPageManagerOpen(true);
                                }}
                                onEditCharacter={(char) => {
                                    setCharacterToEdit(char);
                                    setCharacterManagerOpen(true);
                                }}
                                onEditPin={(pin) => {
                                    setEditingPin(pin);
                                }}
                                onHome={() => {
                                    setSelectedMap(null);
                                    setSelectedPin(null);
                                    setSelectedCharacter(null);
                                    setSelectedWikiPage(null);
                                    setHighlightedPinId(null);
                                }}
                            />
                        )}
                    </div>

                    {/* Modals */}
                    {isDMToolsOpen && (
                        <DMToolsModal 
                            isOpen={isDMToolsOpen}
                            onClose={() => setDMToolsOpen(false)}
                            onMapManagerOpen={() => setMapManagerOpen(true)}
                            onCharacterManagerOpen={() => setCharacterManagerOpen(true)}
                            onPinTypeManagerOpen={() => setPinTypeManagerOpen(true)}
                            onWikiPageManagerOpen={() => setWikiPageManagerOpen(true)}
                            onPlayerManagerOpen={() => setPlayerManagerOpen(true)}
                            onClockManagerOpen={() => setClockManagerOpen(true)}
                            onCalendarManagerOpen={() => setCalendarManagerOpen(true)}
                            onTimelineOpen={() => setTimelineOpen(true)}
                            onFactionManagerOpen={() => setFactionManagerOpen(true)}
                            onSignOut={() => signOut()}
                            onUserSettingsOpen={() => setUserSettingsOpen(true)}
                        />
                    )}

                    {isMapManagerOpen && <MapManagerModal isOpen={isMapManagerOpen} onClose={() => setMapManagerOpen(false)} />}
                    {isPinTypeManagerOpen && <PinTypeManagerModal isOpen={isPinTypeManagerOpen} onClose={() => setPinTypeManagerOpen(false)} />}
                    {isClockManagerOpen && <ClockManagerModal isOpen={isClockManagerOpen} onClose={() => setClockManagerOpen(false)} />}
                    {isCalendarManagerOpen && <CalendarManagerModal isOpen={isCalendarManagerOpen} onClose={() => setCalendarManagerOpen(false)} />}
                    {isTimelineOpen && <CampaignTimelineModal isOpen={isTimelineOpen} onClose={() => setTimelineOpen(false)} />}
                    {isFactionManagerOpen && <FactionManagerModal isOpen={isFactionManagerOpen} onClose={() => setFactionManagerOpen(false)} />}
                    {isPlayerManagerOpen && <PlayerManagerModal isOpen={isPlayerManagerOpen} onClose={() => setPlayerManagerOpen(false)} />}
                    {isCharacterManagerOpen && (
                        <CharacterManagerModal 
                            isOpen={isCharacterManagerOpen} 
                            onClose={() => {
                                setCharacterManagerOpen(false);
                                setCharacterToEdit(null);
                            }} 
                            initialEditItem={characterToEdit}
                        />
                    )}
                    {isWikiPageManagerOpen && (
                        <WikiPageManagerModal 
                            isOpen={isWikiPageManagerOpen} 
                            onClose={() => {
                                setWikiPageManagerOpen(false);
                                setWikiPageToEdit(null);
                            }} 
                            initialEditItem={wikiPageToEdit}
                        />
                    )}
                    {isUserSettingsOpen && <UserSettingsModal isOpen={isUserSettingsOpen} onClose={() => setUserSettingsOpen(false)} />}
                    {editingPin && (
                        <PinEditorModal 
                            pinData={editingPin} 
                            onClose={() => setEditingPin(null)} 
                            onSave={handlePinSave} 
                        />
                    )}
                    {editingLabel && (
                        <LabelEditorModal 
                            labelData={editingLabel} 
                            onClose={() => setEditingLabel(null)} 
                            onSave={async (savedLabel) => {
                                setEditingLabel(null);
                                if (savedLabel) updateLocalLabel(savedLabel);
                                else await refreshData(true);
                            }}
                        />
                    )}
                </main>
            </div>
        </AppContext.Provider>
    );
};

export default Dashboard;
