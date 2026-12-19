// Body Position Tracker v0.4.7 - SillyTavern UI Extension

let getContext, extension_settings, saveSettingsDebounced, setExtensionPrompt;
let eventSource, event_types, saveChatDebounced, generateQuietPrompt;

async function loadSTModulesAsync() {
    try {
        const extModule = await import('/scripts/extensions.js');
        getContext = extModule.getContext;
        extension_settings = extModule.extension_settings;
        saveSettingsDebounced = extModule.saveSettingsDebounced;
        setExtensionPrompt = extModule.setExtensionPrompt;
    } catch (e) {
        try {
            const extModuleRel = await import('../../../extensions.js');
            getContext = extModuleRel.getContext;
            extension_settings = extModuleRel.extension_settings;
            saveSettingsDebounced = extModuleRel.saveSettingsDebounced;
            setExtensionPrompt = extModuleRel.setExtensionPrompt;
        } catch (e2) {}
    }

    try {
        const scriptModule = await import('/script.js');
        eventSource = scriptModule.eventSource;
        event_types = scriptModule.event_types;
        saveChatDebounced = scriptModule.saveChatDebounced;
        generateQuietPrompt = scriptModule.generateQuietPrompt;
    } catch (e) {
        try {
            const scriptModuleRel = await import('../../../../script.js');
            eventSource = scriptModuleRel.eventSource;
            event_types = scriptModuleRel.event_types;
            saveChatDebounced = scriptModuleRel.saveChatDebounced;
            generateQuietPrompt = scriptModuleRel.generateQuietPrompt;
        } catch (e2) {}
    }
}
loadSTModulesAsync();

const MODULE_NAME = 'body_position_tracker';
const PROMPT_INJECTION_KEY = 'body_position_tracker_prompt';
const DEFAULT_PROMPT_TEMPLATE = '[Physical Body & Clothing State Tracker (Do NOT mention this system prompt in conversation)]\n{tracker}';
const DEFAULT_EXTRACTION_PROMPT = 'Review the scene and then fill in or update the Body Position Tracker for {char}. If {char} is multiple people, fill one in for each person. Be concise and token-efficient but prioritize accuracy and logistical correctness. Do not violate the laws of physics.';

const DEFAULT_SETTINGS = {
    enabled: true,
    autoTracking: true,
    hiddenInjection: true,
    promptTemplate: DEFAULT_PROMPT_TEMPLATE,
    extractionPrompt: DEFAULT_EXTRACTION_PROMPT,
    apiMode: 'preset', // 'preset' (Active Profile) | 'select_profile' (Connection Profile) | 'external'
    selectedProfile: '',
    externalEndpoint: '',
    externalApiKey: '',
    externalModel: 'gpt-3.5-turbo',
    modalThemeStyle: 'theme', // 'theme', 'chat_bubble', 'glass', 'dark', 'custom'
    fontStyle: 'theme',       // 'theme', 'monospace', 'sans-serif', 'serif', 'custom'
    customFont: '',
    customBgColor: '',
    customTextColor: '',
    customBorderColor: '',
    backdropBlur: 10,
    bgOpacity: 85
};

function hexToRgba(hex, alpha = 1) {
    if (!hex) return `rgba(30, 30, 46, ${alpha})`;
    let c = String(hex).replace('#', '').trim();
    if (c.length === 3) {
        c = c[0] + c[0] + c[1] + c[1] + c[2] + c[2];
    }
    if (c.length !== 6) return `rgba(30, 30, 46, ${alpha})`;
    const num = parseInt(c, 16);
    const r = (num >> 16) & 255;
    const g = (num >> 8) & 255;
    const b = num & 255;
    return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function getFontFamilyCSS(fontStyle, customFont) {
    if (fontStyle === 'custom' && customFont && customFont.trim()) {
        return `font-family: ${customFont.trim()}, sans-serif !important;`;
    }
    if (fontStyle === 'monospace') {
        return 'font-family: "Fira Code", "Courier New", Courier, monospace !important;';
    }
    if (fontStyle === 'sans-serif') {
        return 'font-family: system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif !important;';
    }
    if (fontStyle === 'serif') {
        return 'font-family: Georgia, Cambria, "Times New Roman", Times, serif !important;';
    }
    return 'font-family: var(--SmartThemeFontFamily, inherit);';
}

function getSTContext() {
    if (typeof getContext === 'function') {
        try { return getContext(); } catch(e) {}
    }
    return window.SillyTavern || window.ST || window || {};
}

const LOCAL_STORAGE_KEY = 'body_position_tracker_settings';

function getSettings() {
    const context = getSTContext();
    
    if (!context.extension_settings && typeof window !== 'undefined') {
        context.extension_settings = window.extension_settings || {};
    }
    if (typeof window !== 'undefined' && !window.extension_settings) {
        window.extension_settings = context.extension_settings || {};
    }

    let stSettings = context.extension_settings || (typeof window !== 'undefined' ? window.extension_settings : {}) || {};
    let savedLocal = {};

    try {
        if (typeof localStorage !== 'undefined') {
            const localData = localStorage.getItem(LOCAL_STORAGE_KEY);
            if (localData) {
                savedLocal = JSON.parse(localData);
            }
        }
    } catch (e) {
        console.warn('[BodyPositionTracker] Could not load from localStorage:', e);
    }

    const currentModuleSettings = stSettings[MODULE_NAME] || {};
    const mergedSettings = {
        ...DEFAULT_SETTINGS,
        ...currentModuleSettings,
        ...savedLocal
    };

    stSettings[MODULE_NAME] = mergedSettings;
    if (context && context.extension_settings) context.extension_settings[MODULE_NAME] = mergedSettings;
    if (typeof window !== 'undefined' && window.extension_settings) window.extension_settings[MODULE_NAME] = mergedSettings;
    if (typeof extension_settings === 'object' && extension_settings !== null) extension_settings[MODULE_NAME] = mergedSettings;

    return mergedSettings;
}

function updateSettings(newSettings) {
    const settings = getSettings();
    Object.assign(settings, newSettings);

    const context = getSTContext();
    
    if (context && context.extension_settings) {
        context.extension_settings[MODULE_NAME] = settings;
    }
    if (typeof window !== 'undefined' && window.extension_settings) {
        window.extension_settings[MODULE_NAME] = settings;
    }
    if (typeof extension_settings === 'object' && extension_settings !== null) {
        extension_settings[MODULE_NAME] = settings;
    }

    try {
        if (typeof localStorage !== 'undefined') {
            localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(settings));
        }
    } catch (e) {
        console.warn('[BodyPositionTracker] Could not save to localStorage:', e);
    }

    const saveFn = saveSettingsDebounced || (context && context.saveSettingsDebounced) || (typeof window !== 'undefined' ? window.saveSettingsDebounced : null);
    if (typeof saveFn === 'function') {
        try {
            saveFn();
        } catch (e) {
            console.warn('[BodyPositionTracker] saveSettingsDebounced error:', e);
        }
    }

    applyLiveModalStyles();
}

function applyLiveModalStyles() {
    const modalContent = $('#bpt_modal .bpt_modal_content');
    if (!modalContent.length) return;

    const settings = getSettings();
    const bgOpacityVal = (settings.bgOpacity !== undefined ? Number(settings.bgOpacity) : 85) / 100;
    const blurVal = settings.backdropBlur !== undefined ? Number(settings.backdropBlur) : 10;
    const styleMode = settings.modalThemeStyle || 'theme';

    let bgRgba = '';
    let textColor = settings.customTextColor || '';
    let borderColor = settings.customBorderColor || '';
    let boxBgRgba = '';

    if (styleMode === 'custom' && settings.customBgColor) {
        bgRgba = hexToRgba(settings.customBgColor, bgOpacityVal);
        boxBgRgba = 'rgba(0, 0, 0, 0.25)';
    } else if (styleMode === 'glass') {
        bgRgba = `rgba(30, 30, 46, ${bgOpacityVal})`;
        if (!textColor) textColor = '#cdd6f4';
        if (!borderColor) borderColor = 'rgba(255, 255, 255, 0.25)';
        boxBgRgba = 'rgba(0, 0, 0, 0.35)';
    } else if (styleMode === 'chat_bubble') {
        bgRgba = `rgba(42, 42, 60, ${bgOpacityVal})`;
        if (!textColor) textColor = '#cdd6f4';
        if (!borderColor) borderColor = '#585b70';
        boxBgRgba = 'rgba(0, 0, 0, 0.3)';
    } else if (styleMode === 'dark') {
        bgRgba = `rgba(17, 17, 27, ${bgOpacityVal})`;
        if (!textColor) textColor = '#cdd6f4';
        if (!borderColor) borderColor = '#313244';
        boxBgRgba = '#181825';
    } else {
        // 'theme' mode (default)
        let themeHex = settings.customBgColor || '#1e1e2e';
        try {
            const bodyBg = $('body').css('background-color');
            if (bodyBg && bodyBg.startsWith('rgb')) {
                const match = bodyBg.match(/\d+/g);
                if (match && match.length >= 3) {
                    themeHex = `#${((1 << 24) + (parseInt(match[0]) << 16) + (parseInt(match[1]) << 8) + parseInt(match[2])).toString(16).slice(1)}`;
                }
            }
        } catch(e) {}
        bgRgba = hexToRgba(themeHex, bgOpacityVal);
        boxBgRgba = 'rgba(0, 0, 0, 0.25)';
    }

    modalContent.css('background-color', bgRgba);
    modalContent.css('backdrop-filter', `blur(${blurVal}px)`);
    modalContent.css('-webkit-backdrop-filter', `blur(${blurVal}px)`);

    if (borderColor) {
        modalContent.css('border', `1px solid ${borderColor}`);
        $('#bpt_modal_header, #bpt_modal_footer').css('border-color', borderColor);
    } else {
        modalContent.css('border', '1px solid var(--SmartThemeBorderColor, rgba(255, 255, 255, 0.2))');
        $('#bpt_modal_header, #bpt_modal_footer').css('border-color', 'var(--SmartThemeBorderColor, rgba(255, 255, 255, 0.15))');
    }

    if (textColor) {
        modalContent.css('color', textColor);
        $('#bpt_modal h3, #bpt_modal pre, #bpt_modal p, #bpt_modal button').css('color', textColor);
    } else {
        modalContent.css('color', 'var(--SmartThemeFontColor, var(--SmartThemeBodyTextColor, #cdd6f4))');
        $('#bpt_modal h3, #bpt_modal pre, #bpt_modal p').css('color', '');
    }

    if (boxBgRgba) {
        $('#bpt_modal .bpt_content_box').css('background', boxBgRgba);
    }

    const fontStyleStr = getFontFamilyCSS(settings.fontStyle, settings.customFont);
    const fontFamilyVal = fontStyleStr.replace('font-family: ', '').replace(' !important;', '');
    modalContent.css('font-family', fontFamilyVal);
    $('#bpt_modal .bpt_content_box, #bpt_modal h3, #bpt_modal button').css('font-family', fontFamilyVal);
}

function getTrackerData() {
    const context = getSTContext();
    const metadata = context.chatMetadata || (context.chat && context.chat.metadata) || window.chatMetadata;
    if (metadata && metadata[MODULE_NAME]) {
        return metadata[MODULE_NAME];
    }
    return null;
}

function saveTrackerData(trackerData) {
    const context = getSTContext();
    if (!context.chatMetadata) {
        if (context.chat) {
            if (!context.chat.metadata) context.chat.metadata = {};
            context.chatMetadata = context.chat.metadata;
        } else {
            window.chatMetadata = window.chatMetadata || {};
            context.chatMetadata = window.chatMetadata;
        }
    }
    context.chatMetadata[MODULE_NAME] = trackerData;
    if (typeof saveChatDebounced === 'function') {
        saveChatDebounced();
    }
}

function clearTrackerData() {
    const context = getSTContext();
    if (context.chatMetadata && context.chatMetadata[MODULE_NAME]) {
        delete context.chatMetadata[MODULE_NAME];
        if (typeof saveChatDebounced === 'function') saveChatDebounced();
    }
    applyPromptInjection();
    updateUIStatus('Tracker cleared');
}

function applyPromptInjection() {
    const settings = getSettings();
    if (!settings.enabled || !settings.hiddenInjection) {
        if (typeof setExtensionPrompt === 'function') {
            setExtensionPrompt(PROMPT_INJECTION_KEY, '', 1, 0);
        }
        return;
    }
    const tracker = getTrackerData();
    if (!tracker || !tracker.trackerText) {
        if (typeof setExtensionPrompt === 'function') {
            setExtensionPrompt(PROMPT_INJECTION_KEY, '', 1, 0);
        }
        return;
    }

    const template = settings.promptTemplate || DEFAULT_PROMPT_TEMPLATE;
    const injectionText = template.replace('{tracker}', tracker.trackerText);
    if (typeof setExtensionPrompt === 'function') {
        setExtensionPrompt(PROMPT_INJECTION_KEY, injectionText, 1, 0);
    }
}

function showNotification(msg, type = 'info') {
    if (window.toastr && typeof window.toastr[type] === 'function') {
        window.toastr[type](msg);
    } else if (typeof window.callPopup === 'function') {
        window.callPopup(msg, type);
    } else {
        console.log(`[BodyPositionTracker][${type.toUpperCase()}] ${msg}`);
    }
}

async function callExternalAPI(promptText, settings) {
    let endpoint = (settings.externalEndpoint || '').trim();
    if (!endpoint) throw new Error('External API Endpoint URL is empty');
    if (!endpoint.endsWith('/chat/completions') && !endpoint.endsWith('/generate')) {
        if (endpoint.endsWith('/')) endpoint = endpoint.slice(0, -1);
        endpoint += '/chat/completions';
    }

    const headers = { 'Content-Type': 'application/json' };
    if (settings.externalApiKey) {
        headers['Authorization'] = `Bearer ${settings.externalApiKey.trim()}`;
    }

    const bodyData = {
        model: settings.externalModel || 'gpt-3.5-turbo',
        messages: [
            { role: 'system', content: 'You are a precise character body state analyzer.' },
            { role: 'user', content: promptText }
        ],
        temperature: 0.2
    };

    const response = await fetch(endpoint, {
        method: 'POST',
        headers: headers,
        body: JSON.stringify(bodyData)
    });

    if (!response.ok) {
        const errBody = await response.text();
        throw new Error(`External API Error ${response.status}: ${errBody.slice(0, 100)}`);
    }

    const data = await response.json();
    if (data.choices && data.choices[0] && data.choices[0].message) {
        return data.choices[0].message.content;
    } else if (data.text) {
        return data.text;
    } else {
        throw new Error('Unexpected JSON structure from External API response');
    }
}

async function testAPIConnection() {
    const settings = getSettings();
    showNotification('กำลังทดสอบการเชื่อมต่อ API...', 'info');
    updateUIStatus('Testing API...', true);

    const testPrompt = 'Respond with ONLY "OK" to test connection.';

    try {
        let response = '';
        if (settings.apiMode === 'external') {
            response = await callExternalAPI(testPrompt, settings);
        } else {
            const context = getSTContext();
            const quietPromptFn = generateQuietPrompt || window.generateQuietPrompt || context.generateQuietPrompt;

            if (typeof quietPromptFn === 'function') {
                if (settings.apiMode === 'select_profile' && settings.selectedProfile) {
                    const originalProfile = $('#connection_profile').val() || $('#connection_profile_select').val();
                    try {
                        if (typeof window.selectConnectionProfile === 'function') {
                            await window.selectConnectionProfile(settings.selectedProfile);
                        } else if (typeof window.loadConnectionProfile === 'function') {
                            await window.loadConnectionProfile(settings.selectedProfile);
                        } else {
                            const domSelect = $('#connection_profile, #connection_profile_select').first();
                            if (domSelect.length) domSelect.val(settings.selectedProfile).trigger('change');
                        }
                        response = await quietPromptFn(testPrompt, true, false);
                    } finally {
                        if (originalProfile) {
                            if (typeof window.selectConnectionProfile === 'function') {
                                await window.selectConnectionProfile(originalProfile);
                            } else if (typeof window.loadConnectionProfile === 'function') {
                                await window.loadConnectionProfile(originalProfile);
                            } else {
                                const domSelect = $('#connection_profile, #connection_profile_select').first();
                                if (domSelect.length) domSelect.val(originalProfile).trigger('change');
                            }
                        }
                    }
                } else {
                    response = await quietPromptFn(testPrompt, true, false);
                }
            } else if (context.Api && typeof context.Api.generateQuiet === 'function') {
                response = await context.Api.generateQuiet(testPrompt);
            } else {
                throw new Error('generateQuietPrompt API is not available in ST');
            }
        }

        if (response && response.trim()) {
            updateUIStatus('API Test OK ✅');
            showNotification(`เชื่อมต่อ APIสำเร็จ! ตอบกลับ: "${response.trim().slice(0, 40)}"`, 'success');
        } else {
            updateUIStatus('API Response Empty');
            showNotification('เชื่อมต่อสำเร็จ แต่ได้รับข้อความว่าง', 'warning');
        }
    } catch (err) {
        console.error('[BodyPositionTracker] Test API Error:', err);
        updateUIStatus(`API Error: ${err.message}`, false);
        showNotification(`เชื่อมต่อล้มเหลว: ${err.message}`, 'error');
    }
}

function isValidConnectionProfileName(name) {
    if (!name || typeof name !== 'string') return false;
    const s = name.trim();
    if (s.length < 2 || s.length > 60) return false;

    if (/^\d+$/.test(s)) return false;
    if (/^[0-9]+(\.[0-9]+)?$/.test(s)) return false;
    if (/^[0-9a-fA-F\-]{12,}$/.test(s)) return false;
    if (/^[0-9_]{8,}$/.test(s)) return false;

    const lower = s.toLowerCase();
    if (lower.startsWith('--') || lower.startsWith('(') || lower.includes('select') || lower.includes('choose') || lower === 'none' || lower === 'default') return false;

    const forbiddenKeys = [
        'temperature', 'top_p', 'min_p', 'top_k', 'typical_p', 'rep_pen', 
        'presence_penalty', 'frequency_penalty', 'max_tokens', 'token_budget', 
        'gui_scale', 'context_size', 'chat_completion_source', 'api_key', 'api_url'
    ];
    if (forbiddenKeys.includes(lower)) return false;
    if (s.includes('{') || s.includes('}') || s.includes('[') || s.includes(']')) return false;

    return true;
}

function populateSTProfiles() {
    const profileSelect = $('#bpt_profile_select');
    if (!profileSelect.length) return;

    const context = getSTContext();
    const profileSet = new Set();

    const targetSelectors = ['#connection_profile', '#connection_profile_select', 'select#connection_profile'];
    targetSelectors.forEach(selector => {
        $(selector).find('option').each(function() {
            const text = $(this).text() || $(this).val();
            if (text && typeof text === 'string') {
                const trimmed = text.trim();
                if (isValidConnectionProfileName(trimmed)) profileSet.add(trimmed);
            }
        });
    });

    const connectionSources = [
        window.connection_profiles,
        context.connection_profiles,
        (context.extension_settings && context.extension_settings.connection_profiles),
        (window.extension_settings && window.extension_settings.connection_profiles),
        window.api_profiles,
        context.api_profiles
    ];

    connectionSources.forEach(src => {
        if (Array.isArray(src)) {
            src.forEach(item => {
                let name = typeof item === 'string' ? item : (item && (item.name || item.title || item.label));
                if (name && isValidConnectionProfileName(name)) profileSet.add(name.trim());
            });
        } else if (src && typeof src === 'object' && src !== null) {
            Object.values(src).forEach(item => {
                let name = typeof item === 'string' ? item : (item && (item.name || item.title || item.label));
                if (name && isValidConnectionProfileName(name)) profileSet.add(name.trim());
            });
        }
    });

    const profiles = Array.from(profileSet).sort();
    const currentSettings = getSettings();
    profileSelect.empty();
    profileSelect.append('<option value="">-- เลือก Connection Profile ใน SillyTavern --</option>');

    if (profiles.length === 0) {
        profileSelect.append('<option value="" disabled>(ไม่พบ Connection Profile - กรุณาสร้าง Profile ในหน้า API Connections)</option>');
    } else {
        profiles.forEach(name => {
            const selected = name === currentSettings.selectedProfile ? 'selected' : '';
            profileSelect.append(`<option value="${escapeHtml(name)}" ${selected}>${escapeHtml(name)}</option>`);
        });
    }
}

let isUpdating = false;

async function updateTrackerFromScene(isManualTrigger = false) {
    const settings = getSettings();
    if (!settings.enabled) {
        if (isManualTrigger) showNotification('Extension ถูกปิดใช้งานอยู่', 'warning');
        return;
    }
    if (isUpdating) return;
    if (!isManualTrigger && !settings.autoTracking) return;

    const context = getSTContext();
    const chat = context.chat || window.chat || [];
    if (!chat.length) {
        if (isManualTrigger) showNotification('No chat messages found to analyze.', 'warning');
        return;
    }

    const charName = context.name2 || 'NPC';
    const userName = context.name1 || 'Player';

    const recentMessages = chat.slice(-4);
    const conversationText = recentMessages.map(m => {
        const sender = m.name || (m.is_user ? userName : charName);
        return `${sender}: ${m.mes || ''}`;
    }).join('\n');

    const trackerData = getTrackerData();
    const previousState = trackerData ? trackerData.trackerText : 'None (First state initialization)';

    const userExtractionBase = settings.extractionPrompt || DEFAULT_EXTRACTION_PROMPT;
    const promptInstruction = userExtractionBase
        .replace(/\{\{char\}\}/g, charName)
        .replace(/\{char\}/g, charName);

    const systemExtractionPrompt = `${promptInstruction}

PREVIOUS TRACKER STATE:
${previousState}

RECENT CONVERSATION:
${conversationText}

EXACT OUTPUT FORMAT REQUIRED:
===${charName} Body Position Tracker===
Overall position & state of clothing: 
Head: 
Left arm/hand: 
Right arm/hand: 
Torso/chest/back: 
Left leg/foot: 
Right leg/foot: 
===END ${charName} Body Position Tracker===`;

    isUpdating = true;
    let apiLabel = 'ST Active Profile';
    if (settings.apiMode === 'external') apiLabel = 'External API';
    else if (settings.apiMode === 'select_profile') apiLabel = `Profile (${settings.selectedProfile || 'Selected'})`;

    updateUIStatus(`Updating tracker via ${apiLabel}...`, true);
    if (isManualTrigger) showNotification(`Requesting update via ${apiLabel}...`, 'info');

    try {
        let response = '';
        if (settings.apiMode === 'external') {
            response = await callExternalAPI(systemExtractionPrompt, settings);
        } else {
            const quietPromptFn = generateQuietPrompt || window.generateQuietPrompt || context.generateQuietPrompt;
            if (typeof quietPromptFn === 'function') {
                if (settings.apiMode === 'select_profile' && settings.selectedProfile) {
                    const originalProfile = $('#connection_profile').val() || $('#connection_profile_select').val();
                    try {
                        if (typeof window.selectConnectionProfile === 'function') {
                            await window.selectConnectionProfile(settings.selectedProfile);
                        } else if (typeof window.loadConnectionProfile === 'function') {
                            await window.loadConnectionProfile(settings.selectedProfile);
                        } else {
                            const domSelect = $('#connection_profile, #connection_profile_select').first();
                            if (domSelect.length) domSelect.val(settings.selectedProfile).trigger('change');
                        }
                        response = await quietPromptFn(systemExtractionPrompt, true, false);
                    } finally {
                        if (originalProfile) {
                            if (typeof window.selectConnectionProfile === 'function') {
                                await window.selectConnectionProfile(originalProfile);
                            } else if (typeof window.loadConnectionProfile === 'function') {
                                await window.loadConnectionProfile(originalProfile);
                            } else {
                                const domSelect = $('#connection_profile, #connection_profile_select').first();
                                if (domSelect.length) domSelect.val(originalProfile).trigger('change');
                            }
                        }
                    }
                } else {
                    response = await quietPromptFn(systemExtractionPrompt, true, false);
                }
            } else if (context.Api && typeof context.Api.generateQuiet === 'function') {
                response = await context.Api.generateQuiet(systemExtractionPrompt);
            } else {
                throw new Error('generateQuietPrompt API is not available in current SillyTavern version');
            }
        }

        if (response && response.trim()) {
            const parsedTracker = parseTrackerResponse(response, charName);
            saveTrackerData({
                trackerText: parsedTracker,
                charName: charName,
                updatedAtMessageId: chat.length - 1
            });
            applyPromptInjection();
            updateUIStatus('Tracker ready');
            showNotification('Body Position Tracker updated successfully.', 'success');
        } else {
            updateUIStatus('Tracker update received empty response');
            showNotification('Tracker update received empty response.', 'warning');
        }
    } catch (err) {
        console.error('BodyPositionTracker: Update error', err);
        updateUIStatus(`Tracker error: ${err.message}`);
        if (isManualTrigger) showNotification(`Tracker error: ${err.message}`, 'error');
    } finally {
        isUpdating = false;
    }
}

function parseTrackerResponse(rawResponse, charName) {
    if (!rawResponse) return '';
    const text = rawResponse.trim();
    const startTag = `===${charName} Body Position Tracker===`;
    const endTag = `===END ${charName} Body Position Tracker===`;

    const startIndex = text.indexOf(startTag);
    const endIndex = text.indexOf(endTag);

    if (startIndex !== -1 && endIndex !== -1 && endIndex > startIndex) {
        return text.substring(startIndex, endIndex + endTag.length).trim();
    }

    const genStart = text.indexOf('===');
    const genEnd = text.lastIndexOf('===');
    if (genStart !== -1 && genEnd !== -1 && genEnd > genStart) {
        return text.substring(genStart, genEnd + 3).trim();
    }

    return text.trim();
}

function injectChatQuickButton() {
    const settings = getSettings();
    if (!settings.enabled) {
        $('#bpt_chat_quick_btn').remove();
        return;
    }
    if ($('#bpt_chat_quick_btn').length > 0) return;

    const sendForm = $('#send_form, #chat_form, .chat_form, #form_sheath').first();
    if (sendForm.length) {
        const btnHtml = `<button id="bpt_chat_quick_btn" class="bpt_chat_quick_btn" title="View Body Position Tracker (v0.4.7)" type="button"><i class="fa-solid fa-child-reaching"></i> <span>Tracker</span></button>`;
        sendForm.append(btnHtml);
        $('#bpt_chat_quick_btn').on('click', function(e) {
            e.preventDefault();
            showTrackerModal();
        });
    }
}

function showTrackerModal() {
    const context = getSTContext();
    const charName = context.name2 || 'NPC';
    const tracker = getTrackerData();

    let contentHtml = '';
    if (tracker && tracker.trackerText) {
        contentHtml = `<pre class="bpt_content_box">${escapeHtml(tracker.trackerText)}</pre>`;
    } else {
        contentHtml = `<p><i>ไม่พบข้อมูล Body Position Tracker ในแชทนี้ (จะอัปเดตให้อัตโนมัติเมื่อ NPC ตอบ หรือกด Refresh Scene)</i></p>`;
    }

    const modalHtml = `
    <div id="bpt_modal" class="bpt_modal_overlay">
        <div class="bpt_modal_content">
            <div id="bpt_modal_header" class="bpt_modal_header" style="border-bottom: 1px solid rgba(255,255,255,0.15);">
                <h3 style="margin: 0; font-size: 1.1em;"><i class="fa-solid fa-child-reaching"></i> ${escapeHtml(charName)} - Body Position Tracker</h3>
                <button id="bpt_modal_close" class="menu_button" style="padding: 4px 10px;">✕</button>
            </div>
            <div class="bpt_modal_body">
                ${contentHtml}
            </div>
            <div id="bpt_modal_footer" class="bpt_modal_footer" style="border-top: 1px solid rgba(255,255,255,0.15); display: flex; gap: 10px; justify-content: flex-end;">
                <button id="bpt_modal_refresh" class="menu_button"><i class="fa-solid fa-arrows-rotate"></i> Refresh Scene</button>
                <button id="bpt_modal_close_btn" class="menu_button">ปิด</button>
            </div>
        </div>
    </div>`;

    $('#bpt_modal').remove();
    $('body').append(modalHtml);

    applyLiveModalStyles();

    $('#bpt_modal_close, #bpt_modal_close_btn').on('click', () => $('#bpt_modal').remove());
    $('#bpt_modal_refresh').on('click', () => {
        $('#bpt_modal').remove();
        updateTrackerFromScene(true);
    });
}

function escapeHtml(str) {
    if (!str) return '';
    return String(str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#039;');
}

function updateUIStatus(text, isBusy = false) {
    const statusEl = $('#bpt_status_text');
    if (statusEl.length) {
        statusEl.text(text || 'Tracker Ready');
        if (isBusy) statusEl.css('color', '#f9e2af');
        else statusEl.css('color', '#a6e3a1');
    }
}

function onMessageReceived() {
    const settings = getSettings();
    if (settings.enabled && settings.autoTracking) {
        setTimeout(() => updateTrackerFromScene(false), 1000);
    }
}

function onChatChanged() {
    applyPromptInjection();
    updateUIStatus('Tracker ready');
}

let isInitialized = false;

function initExtension() {
    if (isInitialized && $('#body_position_tracker_settings').length > 0) return;

    let targetContainer = $('#extensions_settings2');
    if (!targetContainer.length) targetContainer = $('#extensions_settings');
    if (!targetContainer.length) targetContainer = $('#extensions_settings_content');
    if (!targetContainer.length) targetContainer = $('.extension_settings');

    if (!targetContainer.length) return;

    if ($('#body_position_tracker_settings').length === 0) {
        const settingsHtml = `
        <div id="body_position_tracker_settings" class="bpt_settings_container">
            <div class="inline-drawer">
                <div class="inline-drawer-toggle inline-drawer-header">
                    <b><i class="fa-solid fa-child-reaching"></i> Body Position Tracker (v0.4.7)</b>
                    <div class="inline-drawer-icon fa-solid fa-chevron-down down"></div>
                </div>
                <div class="inline-drawer-content">
                    <div class="bpt_settings_group">
                        <label class="checkbox_label" style="font-weight: bold; color: #a6e3a1;">
                            <input type="checkbox" id="bpt_enabled" />
                            <span>เปิดใช้งาน Extension (Enable Body Position Tracker)</span>
                        </label>
                    </div>

                    <div class="bpt_settings_group">
                        <label class="checkbox_label" title="Automatically analyze and update position tracker after NPC responses">
                            <input type="checkbox" id="bpt_auto_tracking" />
                            <span>Auto Tracking (อัปเดตอัตโนมัติหลัง NPC ตอบ)</span>
                        </label>
                    </div>

                    <div class="bpt_settings_group">
                        <label class="checkbox_label" title="Inject tracker state into model context silently">
                            <input type="checkbox" id="bpt_hidden_injection" />
                            <span>Hidden Prompt Injection (แทรก Context ซ่อน)</span>
                        </label>
                    </div>

                    <div class="bpt_settings_group" style="margin-top: 8px;">
                        <label for="bpt_prompt_template"><small><b>รูปแบบ Prompt Injection ({tracker}):</b></small></label>
                        <textarea id="bpt_prompt_template" class="text_pole" rows="2" style="width: 100%; font-family: monospace; font-size: 0.85em; margin-top: 4px;"></textarea>
                    </div>

                    <div class="bpt_settings_group" style="margin-top: 8px;">
                        <label for="bpt_extraction_prompt"><small><b>รูปแบบคำสั่งวิเคราะห์ฉาก (System Extraction Prompt):</b></small></label>
                        <textarea id="bpt_extraction_prompt" class="text_pole" rows="3" style="width: 100%; font-family: monospace; font-size: 0.85em; margin-top: 4px;" placeholder="Review the scene and then fill in or update the Body Position Tracker for {char}..."></textarea>
                    </div>

                    <hr style="border: 0; border-top: 1px solid rgba(255,255,255,0.1); margin: 10px 0;" />

                    <div class="bpt_settings_group">
                        <label for="bpt_modal_style"><b>🎨 สไตล์กรอบแสดงผล (Tracker Window Style):</b></label>
                        <select id="bpt_modal_style" class="text_pole" style="width: 100%; margin-top: 4px;">
                            <option value="theme">ยึดตามธีมหลัก SillyTavern + วอลเปเปอร์ (Theme Native)</option>
                            <option value="chat_bubble">สไตล์กล่องแชท (Chat Bubble Style)</option>
                            <option value="glass">สไตล์กระจกใส (Glassmorphism)</option>
                            <option value="dark">สไตล์มืด คอนทราสต์สูง (Dark High Contrast)</option>
                            <option value="custom">กำหนดสีเองทั้งหมด (Custom Colors)</option>
                        </select>
                    </div>

                    <div class="bpt_settings_group" style="margin-top: 8px;">
                        <label for="bpt_backdrop_blur"><small><b>ระดับความเบลอพื้นหลัง (Backdrop Blur: <span id="bpt_blur_val">10</span>px):</b></small></label>
                        <input type="range" id="bpt_backdrop_blur" min="0" max="30" step="1" value="10" style="width: 100%; margin-top: 4px;" />
                    </div>

                    <div class="bpt_settings_group" style="margin-top: 8px;">
                        <label for="bpt_bg_opacity"><small><b>ความทึบแสงพื้นหลัง (Background Opacity: <span id="bpt_opacity_val">85</span>%):</b></small></label>
                        <input type="range" id="bpt_bg_opacity" min="10" max="100" step="5" value="85" style="width: 100%; margin-top: 4px;" />
                    </div>

                    <div id="bpt_custom_colors_container" class="bpt_settings_group" style="margin-top: 10px; padding: 10px; background: rgba(0,0,0,0.25); border-radius: 8px; border: 1px solid rgba(255,255,255,0.1);">
                        <div style="font-weight: bold; margin-bottom: 8px; font-size: 0.9em;"><i class="fa-solid fa-palette"></i> ปรับสีแบบกำหนดเอง (Custom Color Pickers)</div>
                        <div style="display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 8px;">
                            <div>
                                <label for="bpt_bg_color"><small>สีพื้นหลัง:</small></label><br/>
                                <input type="color" id="bpt_bg_color" style="width: 100%; height: 32px; cursor: pointer; border: 0; border-radius: 4px; background: transparent;" />
                            </div>
                            <div>
                                <label for="bpt_border_color"><small>สีกรอบ:</small></label><br/>
                                <input type="color" id="bpt_border_color" style="width: 100%; height: 32px; cursor: pointer; border: 0; border-radius: 4px; background: transparent;" />
                            </div>
                            <div>
                                <label for="bpt_text_color"><small>สีข้อความ:</small></label><br/>
                                <input type="color" id="bpt_text_color" style="width: 100%; height: 32px; cursor: pointer; border: 0; border-radius: 4px; background: transparent;" />
                            </div>
                        </div>
                        <button id="bpt_btn_reset_style" class="menu_button" style="width: 100%; margin-top: 8px; font-size: 0.85em;"><i class="fa-solid fa-rotate-left"></i> 🎨 รีเซ็ตเป็นสีตามธีมหลัก + ภาพพื้นหลัง</button>
                    </div>

                    <div class="bpt_settings_group" style="margin-top: 8px;">
                        <label for="bpt_font_style"><b>ฟอนต์แสดงผล (Tracker Font):</b></label>
                        <select id="bpt_font_style" class="text_pole" style="width: 100%; margin-top: 4px;">
                            <option value="theme">ยึดตามฟอนต์หลักของธีม (SillyTavern Theme Font)</option>
                            <option value="monospace">Monospace (ความกว้างคงที่ - อ่านเป็นระเบียบ)</option>
                            <option value="sans-serif">Sans-Serif (ฟอนต์มาตรฐานไร้เชิง)</option>
                            <option value="serif">Serif (ฟอนต์มีเชิง)</option>
                            <option value="custom">กำหนดฟอนต์เอง (Custom Font Name)</option>
                        </select>
                    </div>

                    <div id="bpt_custom_font_container" class="bpt_settings_group" style="display: none; margin-top: 6px; padding-left: 10px; border-left: 3px solid #f9e2af;">
                        <label for="bpt_custom_font"><small><b>ชื่อฟอนต์ที่ต้องการใช้งาน (Custom Font Family):</b></small></label>
                        <input type="text" id="bpt_custom_font" class="text_pole" placeholder="เช่น Sarabun, Kanit, Fira Code, Courier New" style="width: 100%; margin-top: 2px;" />
                    </div>

                    <hr style="border: 0; border-top: 1px solid rgba(255,255,255,0.1); margin: 10px 0;" />

                    <div class="bpt_settings_group">
                        <label for="bpt_api_mode"><b>เลือกแหล่ง API / Connection Profile สำหรับ Scene Tracking:</b></label>
                        <select id="bpt_api_mode" class="text_pole" style="width: 100%; margin-top: 4px;">
                            <option value="preset">ใช้ Active Connection Profile ปัจจุบันใน SillyTavern</option>
                            <option value="select_profile">เลือกจาก Connection Profile ที่ตั้งค่าไว้ (Connection Profile)</option>
                            <option value="external">External API (ใช้ API นอก / Custom Endpoint)</option>
                        </select>
                    </div>

                    <div id="bpt_profile_select_container" class="bpt_settings_group" style="display: none; border-left: 3px solid #a6e3a1; padding-left: 10px; margin-top: 8px;">
                        <label for="bpt_profile_select"><small><b>เลือก Connection Profile สำหรับ Tracking:</b></small></label>
                        <div style="display: flex; gap: 6px; margin-top: 4px;">
                            <select id="bpt_profile_select" class="text_pole" style="flex: 1;">
                                <option value="">-- กำลังโหลด Connection Profiles --</option>
                            </select>
                            <button id="bpt_btn_refresh_profiles" class="menu_button" title="Refresh Profile List"><i class="fa-solid fa-arrows-rotate"></i></button>
                        </div>
                    </div>

                    <div id="bpt_external_api_container" class="bpt_settings_group" style="display: none; border-left: 3px solid #74c7ec; padding-left: 10px; margin-top: 8px;">
                        <label for="bpt_external_endpoint"><small><b>API Endpoint (OpenAI Compatible):</b></small></label>
                        <input type="text" id="bpt_external_endpoint" class="text_pole" placeholder="https://api.openai.com/v1" style="width: 100%; margin-top: 2px;" />
                        
                        <label for="bpt_external_api_key" style="margin-top: 6px; display: block;"><small><b>API Key:</b></small></label>
                        <input type="password" id="bpt_external_api_key" class="text_pole" placeholder="sk-..." style="width: 100%; margin-top: 2px;" />

                        <label for="bpt_external_model" style="margin-top: 6px; display: block;"><small><b>Model Name:</b></small></label>
                        <input type="text" id="bpt_external_model" class="text_pole" placeholder="gpt-4o-mini" style="width: 100%; margin-top: 2px;" />
                    </div>

                    <hr style="border: 0; border-top: 1px solid rgba(255,255,255,0.1); margin: 10px 0;" />

                    <div style="display: flex; gap: 8px; flex-wrap: wrap;">
                        <button id="bpt_btn_test_api" class="menu_button" style="flex: 1; background: #2e7d32; color: #fff;" title="Test API Connection"><i class="fa-solid fa-bolt"></i> Test API</button>
                        <button id="bpt_btn_view" class="menu_button" style="flex: 1;"><i class="fa-solid fa-eye"></i> View Tracker</button>
                        <button id="bpt_btn_refresh" class="menu_button" style="flex: 1;"><i class="fa-solid fa-rotate"></i> Refresh Scene</button>
                        <button id="bpt_btn_clear" class="menu_button red_button" style="flex: 0 0 auto;" title="Clear Chat Tracker"><i class="fa-solid fa-trash"></i></button>
                    </div>

                    <div style="margin-top: 10px; font-size: 0.85em; opacity: 0.8;">
                        <span id="bpt_status_text">Tracker Status: Ready</span>
                    </div>
                </div>
            </div>
        </div>`;

        targetContainer.append(settingsHtml);
    }

    const settings = getSettings();

    $('#bpt_enabled').prop('checked', settings.enabled !== false).on('change', function() {
        const isEnabled = $(this).prop('checked');
        updateSettings({ enabled: isEnabled });
        applyPromptInjection();
        injectChatQuickButton();
        showNotification(isEnabled ? 'เปิดใช้งาน Body Position Tracker แล้ว' : 'ปิดใช้งาน Body Position Tracker แล้ว', 'info');
    });

    $('#bpt_auto_tracking').prop('checked', settings.autoTracking).on('change', function() {
        updateSettings({ autoTracking: $(this).prop('checked') });
    });

    $('#bpt_hidden_injection').prop('checked', settings.hiddenInjection).on('change', function() {
        updateSettings({ hiddenInjection: $(this).prop('checked') });
        applyPromptInjection();
    });

    $('#bpt_prompt_template').val(settings.promptTemplate || DEFAULT_PROMPT_TEMPLATE).on('input change', function() {
        updateSettings({ promptTemplate: $(this).val() });
        applyPromptInjection();
    });

    $('#bpt_extraction_prompt').val(settings.extractionPrompt || DEFAULT_EXTRACTION_PROMPT).on('input change', function() {
        updateSettings({ extractionPrompt: $(this).val() });
    });

    // Window Style Dropdown
    $('#bpt_modal_style').val(settings.modalThemeStyle || 'theme').on('change', function() {
        const val = $(this).val();
        updateSettings({ modalThemeStyle: val });
    });

    // Blur Slider
    const initialBlur = settings.backdropBlur !== undefined ? settings.backdropBlur : 10;
    $('#bpt_backdrop_blur').val(initialBlur);
    $('#bpt_blur_val').text(initialBlur);
    $('#bpt_backdrop_blur').on('input change', function() {
        const val = Number($(this).val());
        $('#bpt_blur_val').text(val);
        updateSettings({ backdropBlur: val });
    });

    // Opacity Slider
    const initialOpacity = settings.bgOpacity !== undefined ? settings.bgOpacity : 85;
    $('#bpt_bg_opacity').val(initialOpacity);
    $('#bpt_opacity_val').text(initialOpacity);
    $('#bpt_bg_opacity').on('input change', function() {
        const val = Number($(this).val());
        $('#bpt_opacity_val').text(val);
        updateSettings({ bgOpacity: val });
    });

    // Custom Color Pickers
    if (settings.customBgColor) $('#bpt_bg_color').val(settings.customBgColor);
    else $('#bpt_bg_color').val('#1e1e2e');

    if (settings.customBorderColor) $('#bpt_border_color').val(settings.customBorderColor);
    else $('#bpt_border_color').val('#45475a');

    if (settings.customTextColor) $('#bpt_text_color').val(settings.customTextColor);
    else $('#bpt_text_color').val('#cdd6f4');

    $('#bpt_bg_color').on('input change', function() {
        const val = $(this).val();
        updateSettings({ customBgColor: val, modalThemeStyle: 'custom' });
        $('#bpt_modal_style').val('custom');
    });

    $('#bpt_border_color').on('input change', function() {
        const val = $(this).val();
        updateSettings({ customBorderColor: val, modalThemeStyle: 'custom' });
        $('#bpt_modal_style').val('custom');
    });

    $('#bpt_text_color').on('input change', function() {
        const val = $(this).val();
        updateSettings({ customTextColor: val, modalThemeStyle: 'custom' });
        $('#bpt_modal_style').val('custom');
    });

    $('#bpt_btn_reset_style').on('click', function(e) {
        e.preventDefault();
        updateSettings({
            modalThemeStyle: 'theme',
            customBgColor: '',
            customTextColor: '',
            customBorderColor: '',
            backdropBlur: 10,
            bgOpacity: 85
        });
        $('#bpt_modal_style').val('theme');
        $('#bpt_backdrop_blur').val(10);
        $('#bpt_blur_val').text(10);
        $('#bpt_bg_opacity').val(85);
        $('#bpt_opacity_val').text(85);
        $('#bpt_bg_color').val('#1e1e2e');
        $('#bpt_border_color').val('#45475a');
        $('#bpt_text_color').val('#cdd6f4');
        showNotification('รีเซ็ตสไตล์เป็นสีตามธีมหลักเรียบร้อยแล้ว', 'info');
    });

    // Font Style Dropdown
    $('#bpt_font_style').val(settings.fontStyle || 'theme').on('change', function() {
        const val = $(this).val();
        updateSettings({ fontStyle: val });
        if (val === 'custom') $('#bpt_custom_font_container').slideDown(150);
        else $('#bpt_custom_font_container').slideUp(150);
    });

    if (settings.fontStyle === 'custom') $('#bpt_custom_font_container').show();

    $('#bpt_custom_font').val(settings.customFont || '').on('input change', function() {
        updateSettings({ customFont: $(this).val() });
    });

    // API Settings Handlers
    $('#bpt_api_mode').val(settings.apiMode || 'preset').on('change', function() {
        const val = $(this).val();
        updateSettings({ apiMode: val });
        updateAPIModeUI(val);
    });

    function updateAPIModeUI(mode) {
        if (mode === 'external') {
            $('#bpt_external_api_container').slideDown(200);
            $('#bpt_profile_select_container').slideUp(200);
        } else if (mode === 'select_profile') {
            $('#bpt_external_api_container').slideUp(200);
            $('#bpt_profile_select_container').slideDown(200);
            populateSTProfiles();
        } else {
            $('#bpt_external_api_container').slideUp(200);
            $('#bpt_profile_select_container').slideUp(200);
        }
    }

    updateAPIModeUI(settings.apiMode || 'preset');

    $('#bpt_profile_select').on('change', function() {
        updateSettings({ selectedProfile: $(this).val() });
    });

    $('#bpt_btn_refresh_profiles').on('click', function(e) {
        e.preventDefault();
        populateSTProfiles();
        showNotification('รีเฟรชรายชื่อ Connection Profile เรียบร้อยแล้ว', 'info');
    });

    $('#bpt_external_endpoint').val(settings.externalEndpoint || '').on('input change', function() {
        updateSettings({ externalEndpoint: $(this).val() });
    });

    $('#bpt_external_api_key').val(settings.externalApiKey || '').on('input change', function() {
        updateSettings({ externalApiKey: $(this).val() });
    });

    $('#bpt_external_model').val(settings.externalModel || '').on('input change', function() {
        updateSettings({ externalModel: $(this).val() });
    });

    $('#bpt_btn_test_api').on('click', testAPIConnection);
    $('#bpt_btn_view').on('click', showTrackerModal);
    $('#bpt_btn_refresh').on('click', () => updateTrackerFromScene(true));
    $('#bpt_btn_clear').on('click', () => {
        if (confirm('คุณต้องการล้างข้อมูล Body Position Tracker ของแชทปัจจุบันใช่หรือไม่?')) {
            clearTrackerData();
            showNotification('ล้างข้อมูล Tracker เรียบร้อยแล้ว', 'info');
        }
    });

    injectChatQuickButton();

    const context = getSTContext();
    const eventBus = context.eventSource || eventSource || window.eventSource;
    const events = context.event_types || event_types || window.event_types;

    if (eventBus && events) {
        if (events.CHARACTER_MESSAGE_RENDERED) {
            eventBus.on(events.CHARACTER_MESSAGE_RENDERED, onMessageReceived);
        } else if (events.MESSAGE_RECEIVED) {
            eventBus.on(events.MESSAGE_RECEIVED, onMessageReceived);
        }

        if (events.CHAT_CHANGED) {
            eventBus.on(events.CHAT_CHANGED, onChatChanged);
        }
    }

    applyPromptInjection();
    updateUIStatus();
    isInitialized = true;
    console.log('[BodyPositionTracker] Initialized successfully (v0.4.7).');
}

function tryInit() {
    initExtension();
    injectChatQuickButton();
    if (!isInitialized) {
        setTimeout(initExtension, 500);
        setTimeout(initExtension, 1500);
        setTimeout(initExtension, 3000);
    }
}

if (document.readyState === 'complete' || document.readyState === 'interactive') {
    tryInit();
} else {
    $(document).ready(tryInit);
}

const context = getSTContext();
const eventBus = context.eventSource || eventSource || window.eventSource;
const events = context.event_types || event_types || window.event_types;
if (eventBus && events && events.APP_READY) {
    eventBus.on(events.APP_READY, tryInit);
}
