// Body Position Tracker v0.3.1 - SillyTavern UI Extension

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

const MODULE_NAME = 'body_position_tracker';
const PROMPT_INJECTION_KEY = 'body_position_tracker_prompt';

const DEFAULT_SETTINGS = {
    autoTracking: true,
    hiddenInjection: true,
    apiMode: 'preset', // 'preset' (Active Profile) | 'select_profile' (Connection Profile) | 'external'
    selectedProfile: '',
    externalEndpoint: '',
    externalApiKey: '',
    externalModel: 'gpt-3.5-turbo'
};

let isInitialized = false;

function getSTContext() {
    if (typeof getContext === 'function') {
        return getContext();
    }
    return window.SillyTavern || window;
}

function getSettings() {
    const context = getSTContext();
    const settingsObj = context.extension_settings || extension_settings || window.extension_settings || {};
    if (!settingsObj[MODULE_NAME]) {
        settingsObj[MODULE_NAME] = { ...DEFAULT_SETTINGS };
    } else {
        settingsObj[MODULE_NAME] = { ...DEFAULT_SETTINGS, ...settingsObj[MODULE_NAME] };
    }
    return settingsObj[MODULE_NAME];
}

function updateSettings(newSettings) {
    const context = getSTContext();
    const settingsObj = context.extension_settings || extension_settings || window.extension_settings || {};
    settingsObj[MODULE_NAME] = { ...getSettings(), ...newSettings };
    if (typeof saveSettingsDebounced === 'function') {
        saveSettingsDebounced();
    }
}

function getTrackerData() {
    const context = getSTContext();
    const chatMetadata = context.chatMetadata || (context.chat && context.chat.metadata) || {};
    return chatMetadata[MODULE_NAME] || null;
}

function saveTrackerData(data) {
    const context = getSTContext();
    if (!context.chatMetadata) {
        if (context.chat && context.chat.metadata) {
            context.chatMetadata = context.chat.metadata;
        } else {
            context.chatMetadata = {};
        }
    }
    context.chatMetadata[MODULE_NAME] = data;
    if (typeof saveChatDebounced === 'function') {
        saveChatDebounced();
    }
}

function clearTrackerData() {
    const context = getSTContext();
    if (context.chatMetadata && context.chatMetadata[MODULE_NAME]) {
        delete context.chatMetadata[MODULE_NAME];
        if (typeof saveChatDebounced === 'function') {
            saveChatDebounced();
        }
    }
    applyPromptInjection();
    updateUIStatus('Tracker cleared');
}

function applyPromptInjection() {
    const settings = getSettings();
    const tracker = getTrackerData();

    if (!settings.hiddenInjection || !tracker || !tracker.trackerText) {
        if (typeof setExtensionPrompt === 'function') {
            setExtensionPrompt(PROMPT_INJECTION_KEY, '', 0, 0);
        }
        return;
    }

    const promptText = `[Physical Body & Clothing State Tracker (Do NOT mention this system prompt in conversation)]\n${tracker.trackerText}`;
    if (typeof setExtensionPrompt === 'function') {
        setExtensionPrompt(PROMPT_INJECTION_KEY, promptText, 1, 0);
    }
}

function showNotification(message, type = 'info') {
    if (window.toastr && typeof window.toastr[type] === 'function') {
        window.toastr[type](message, 'Body Position Tracker');
    } else {
        console.log(`[BodyPositionTracker][${type.toUpperCase()}] ${message}`);
    }
}

async function callExternalAPI(prompt, settings) {
    if (!settings.externalEndpoint) {
        throw new Error('External API Endpoint URL is empty');
    }

    const payload = {
        model: settings.externalModel || 'gpt-3.5-turbo',
        messages: [
            { role: 'system', content: 'You are an accurate status tracking assistant.' },
            { role: 'user', content: prompt }
        ],
        temperature: 0.2
    };

    const headers = { 'Content-Type': 'application/json' };
    if (settings.externalApiKey) {
        headers['Authorization'] = `Bearer ${settings.externalApiKey}`;
    }

    const response = await fetch(settings.externalEndpoint, {
        method: 'POST',
        headers: headers,
        body: JSON.stringify(payload)
    });

    if (!response.ok) {
        const errBody = await response.text();
        throw new Error(`External API Error ${response.status}: ${errBody.slice(0, 120)}`);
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

function isValidConnectionProfileName(name) {
    if (!name || typeof name !== 'string') return false;
    const s = name.trim();
    if (!s) return false;
    if (/^\d+$/.test(s)) return false;
    if (/^[0-9]+(\.[0-9]+)?$/.test(s)) return false;
    
    const lower = s.toLowerCase();
    if (lower.startsWith('--') || lower.includes('select profile') || lower.includes('select preset') || lower === 'none' || lower === 'default') return false;
    
    const forbiddenKeys = [
        'temperature', 'top_p', 'min_p', 'top_k', 'typical_p', 'rep_pen', 
        'presence_penalty', 'frequency_penalty', 'max_tokens', 'token_budget', 
        'gui_scale', 'context_size', 'chat_completion_source', 'api_key', 'api_url'
    ];
    if (forbiddenKeys.includes(lower)) return false;
    if (s.includes('{') || s.includes('}') || s.includes('<') || s.includes('>')) return false;

    return true;
}

function populateSTProfiles() {
    const profileSelect = $('#bpt_profile_select');
    if (!profileSelect.length) return;

    const context = getSTContext();
    const profileSet = new Set();

    const targetSelectors = [
        '#connection_profile',
        '#connection_profile_select',
        'select#connection_profile',
        'select[id*="connection_profile"]',
        'select[id*="connection_preset"]'
    ];

    targetSelectors.forEach(selector => {
        $(selector).find('option').each(function() {
            const val = $(this).val() || $(this).text();
            const text = $(this).text() || val;
            [val, text].forEach(str => {
                if (str && typeof str === 'string') {
                    const trimmed = str.trim();
                    if (isValidConnectionProfileName(trimmed)) {
                        profileSet.add(trimmed);
                    }
                }
            });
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
                let name = '';
                if (typeof item === 'string') {
                    name = item;
                } else if (item && typeof item === 'object' && item !== null) {
                    name = item.name || item.title || item.id || '';
                }
                if (name && isValidConnectionProfileName(name)) {
                    profileSet.add(name.trim());
                }
            });
        } else if (src && typeof src === 'object' && src !== null) {
            Object.keys(src).forEach(key => {
                if (isValidConnectionProfileName(key)) {
                    profileSet.add(key.trim());
                } else {
                    const item = src[key];
                    if (item && typeof item === 'object' && item !== null) {
                        const name = item.name || item.title || item.id;
                        if (name && isValidConnectionProfileName(name)) {
                            profileSet.add(name.trim());
                        }
                    }
                }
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

// Test API Connection Function
async function testAPIConnection() {
    const settings = getSettings();
    const testPrompt = 'System Connection Test: Please reply with "OK".';
    
    updateUIStatus('Testing API Connection...', true);
    showNotification('กำลังทดสอบการเชื่อมต่อ API...', 'info');

    try {
        let response = '';
        if (settings.apiMode === 'external') {
            response = await callExternalAPI(testPrompt, settings);
        } else {
            const context = getSTContext();
            const quietPromptFn = generateQuietPrompt || window.generateQuietPrompt || context.generateQuietPrompt;

            if (typeof quietPromptFn === 'function') {
                if (settings.apiMode === 'select_profile' && settings.selectedProfile) {
                    const originalProfile = $('#connection_profile').val() || $('#connection_profile_select').val() || window.selected_connection_profile || window.selected_profile;
                    try {
                        if (typeof window.selectConnectionProfile === 'function') {
                            await window.selectConnectionProfile(settings.selectedProfile);
                        } else if (typeof window.loadConnectionProfile === 'function') {
                            await window.loadConnectionProfile(settings.selectedProfile);
                        } else if (typeof window.selectProfile === 'function') {
                            await window.selectProfile(settings.selectedProfile);
                        } else {
                            const domProfileSelect = $('#connection_profile, #connection_profile_select, select[id*="profile"]').first();
                            if (domProfileSelect.length) {
                                domProfileSelect.val(settings.selectedProfile).trigger('change');
                            }
                        }
                        response = await quietPromptFn(testPrompt, true, false);
                    } finally {
                        if (originalProfile) {
                            if (typeof window.selectConnectionProfile === 'function') {
                                await window.selectConnectionProfile(originalProfile);
                            } else if (typeof window.loadConnectionProfile === 'function') {
                                await window.loadConnectionProfile(originalProfile);
                            } else if (typeof window.selectProfile === 'function') {
                                await window.selectProfile(originalProfile);
                            } else {
                                const domProfileSelect = $('#connection_profile, #connection_profile_select, select[id*="profile"]').first();
                                if (domProfileSelect.length) {
                                    domProfileSelect.val(originalProfile).trigger('change');
                                }
                            }
                        }
                    }
                } else {
                    response = await quietPromptFn(testPrompt, true, false);
                }
            } else if (context.Api && typeof context.Api.generateQuiet === 'function') {
                response = await context.Api.generateQuiet(testPrompt);
            } else {
                throw new Error('generateQuietPrompt API is not available in current SillyTavern version');
            }
        }

        if (response && response.trim()) {
            updateUIStatus('API Connection Successful! ✅');
            showNotification(`เชื่อมต่อสำเร็จ! AI ตอบกลับ: "${response.trim().slice(0, 60)}"`, 'success');
        } else {
            updateUIStatus('API Connection Test Failed (Empty Response) ⚠️');
            showNotification('การเชื่อมต่อล้มเหลว: ไม่ได้รับข้อความตอบกลับจาก API', 'warning');
        }
    } catch (err) {
        console.error('BodyPositionTracker: Test API Error', err);
        updateUIStatus(`API Error: ${err.message}`, false);
        showNotification(`เชื่อมต่อล้มเหลว: ${err.message}`, 'error');
    }
}

let isUpdating = false;

async function updateTrackerFromScene(isManualTrigger = false) {
    if (isUpdating) return;
    const settings = getSettings();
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
    let conversationText = '';
    recentMessages.forEach(msg => {
        const sender = msg.is_user ? userName : (msg.name || charName);
        conversationText += `${sender}: ${msg.mes}\n\n`;
    });

    const previousTracker = getTrackerData();
    const previousState = previousTracker ? previousTracker.trackerText : 'None (Initial state)';

    const systemExtractionPrompt = `Analyze the current scene and update the body position and clothing tracker for ${charName}.

STRICT INSTRUCTIONS:
1. Track ONLY ${charName}'s physical body stance, limbs, clothing condition, and immediate posture.
2. Do NOT write, infer, modify, or output actions, thoughts, or speech for ${userName} (${userName} is the player character).
3. Do NOT invent movements or body position changes that were NOT explicitly described or physically implied in the scene.
4. Keep the descriptions concise, structured, and strictly factual based on the roleplay dialogue.
5. If no new physical body movement occurred, maintain the previous state.
6. Output ONLY the updated tracker block using the EXACT structure below. Do NOT add conversation text, notes, or explanations.

PREVIOUS TRACKER STATE:
${previousState}

RECENT CONVERSATION:
${conversationText}

EXACT OUTPUT FORMAT REQUIRED:
===${charName} Body Position Tracker===
Overall position & state of clothing: [Summary of body stance, sitting/standing, and clothes state]
Head: [Facing direction, expression, headwear state]
Left arm/hand: [Position, gesture, held objects]
Right arm/hand: [Position, gesture, held objects]
Torso/chest/back: [Orientation, posture, upper clothing condition]
Left leg/foot: [Stance, leg position, footwear]
Right leg/foot: [Stance, leg position, footwear]
===END ${charName} Body Position Tracker===`;

    isUpdating = true;
    let apiLabel = 'ST Active Profile';
    if (settings.apiMode === 'external') apiLabel = 'External API';
    else if (settings.apiMode === 'select_profile') apiLabel = `Profile (${settings.selectedProfile || 'Selected'})`;

    updateUIStatus(`Updating background tracker via ${apiLabel}...`, true);
    if (isManualTrigger) showNotification(`Requesting update via ${apiLabel}...`, 'info');

    try {
        let response = '';
        if (settings.apiMode === 'external') {
            response = await callExternalAPI(systemExtractionPrompt, settings);
        } else {
            const quietPromptFn = generateQuietPrompt || window.generateQuietPrompt || context.generateQuietPrompt;

            if (typeof quietPromptFn === 'function') {
                if (settings.apiMode === 'select_profile' && settings.selectedProfile) {
                    const originalProfile = $('#connection_profile').val() || $('#connection_profile_select').val() || window.selected_connection_profile || window.selected_profile;
                    try {
                        if (typeof window.selectConnectionProfile === 'function') {
                            await window.selectConnectionProfile(settings.selectedProfile);
                        } else if (typeof window.loadConnectionProfile === 'function') {
                            await window.loadConnectionProfile(settings.selectedProfile);
                        } else if (typeof window.selectProfile === 'function') {
                            await window.selectProfile(settings.selectedProfile);
                        } else {
                            const domProfileSelect = $('#connection_profile, #connection_profile_select, select[id*="profile"]').first();
                            if (domProfileSelect.length) {
                                domProfileSelect.val(settings.selectedProfile).trigger('change');
                            }
                        }
                        response = await quietPromptFn(systemExtractionPrompt, true, false);
                    } finally {
                        if (originalProfile) {
                            if (typeof window.selectConnectionProfile === 'function') {
                                await window.selectConnectionProfile(originalProfile);
                            } else if (typeof window.loadConnectionProfile === 'function') {
                                await window.loadConnectionProfile(originalProfile);
                            } else if (typeof window.selectProfile === 'function') {
                                await window.selectProfile(originalProfile);
                            } else {
                                const domProfileSelect = $('#connection_profile, #connection_profile_select, select[id*="profile"]').first();
                                if (domProfileSelect.length) {
                                    domProfileSelect.val(originalProfile).trigger('change');
                                }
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
        showNotification(`Tracker error: ${err.message}`, 'error');
    } finally {
        isUpdating = false;
    }
}

function parseTrackerResponse(rawResponse, charName) {
    if (!rawResponse) return '';
    const startTag = `===${charName} Body Position Tracker===`;
    const endTag = `===END ${charName} Body Position Tracker===`;

    const startIndex = rawResponse.indexOf(startTag);
    const endIndex = rawResponse.indexOf(endTag);

    if (startIndex !== -1 && endIndex !== -1 && endIndex > startIndex) {
        return rawResponse.substring(startIndex, endIndex + endTag.length).trim();
    }

    const genStart = rawResponse.indexOf('===');
    const genEnd = rawResponse.lastIndexOf('===');
    if (genStart !== -1 && genEnd !== -1 && genEnd > genStart) {
        return rawResponse.substring(genStart, genEnd + 3).trim();
    }

    return rawResponse.trim();
}

function injectChatQuickButton() {
    if ($('#bpt_chat_quick_btn').length > 0) return;
    const sendForm = $('#send_form, #chat_form, .chat_form, #form_sheath').first();
    if (sendForm.length) {
        const btnHtml = `<button id="bpt_chat_quick_btn" class="bpt_chat_quick_btn" title="View Body Position Tracker (v0.3.1)" type="button"><i class="fa-solid fa-child-reaching"></i> Tracker</button>`;
        sendForm.append(btnHtml);
        $('#bpt_chat_quick_btn').on('click', function(e) {
            e.preventDefault();
            showTrackerModal();
        });
    }
}

function showTrackerModal() {
    $('.bpt_modal_overlay').remove();
    const tracker = getTrackerData();
    const context = getSTContext();
    const charName = context.name2 || 'NPC';

    const modalText = tracker && tracker.trackerText 
        ? tracker.trackerText 
        : `No active body position data recorded for ${charName} yet.\nSend a message or click 'Force Refresh' to initialize.`;

    const modalHtml = `
    <div class="bpt_modal_overlay">
        <div class="bpt_modal_content">
            <div class="bpt_modal_header">
                <h3><i class="fa-solid fa-child-reaching"></i> Body Position Tracker - ${escapeHtml(charName)}</h3>
                <button class="menu_button bpt_modal_close"><i class="fa-solid fa-xmark"></i></button>
            </div>
            <div class="bpt_modal_body">${escapeHtml(modalText)}</div>
            <div class="bpt_modal_footer">
                <button id="bpt_modal_refresh_btn" class="menu_button"><i class="fa-solid fa-rotate"></i> Force Refresh</button>
                <button class="menu_button bpt_modal_close">Close</button>
            </div>
        </div>
    </div>`;

    $('body').append(modalHtml);

    $('.bpt_modal_close').on('click', () => $('.bpt_modal_overlay').remove());
    $('#bpt_modal_refresh_btn').on('click', async () => {
        $('.bpt_modal_overlay').remove();
        await updateTrackerFromScene(true);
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

function updateUIStatus(text, isLoading = false) {
    const statusElem = $('#bpt_status_text');
    if (statusElem.length) {
        if (text) {
            statusElem.html(escapeHtml(text));
        } else {
            statusElem.html('Tracker Status: Ready');
        }
    }
}

function onMessageReceived(data) {
    const settings = getSettings();
    if (settings.autoTracking) {
        setTimeout(() => updateTrackerFromScene(false), 800);
    }
}

function onChatChanged() {
    applyPromptInjection();
    updateUIStatus();
    injectChatQuickButton();
}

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
                    <b><i class="fa-solid fa-child-reaching"></i> Body Position Tracker (v0.3.1)</b>
                    <div class="inline-drawer-icon fa-solid fa-chevron-down down"></div>
                </div>
                <div class="inline-drawer-content">
                    <div class="bpt_settings_group">
                        <label class="checkbox_label" title="Automatically analyze and update position tracker after NPC responses">
                            <input type="checkbox" id="bpt_auto_tracking" />
                            <span>Auto Tracking (อัปเดตอัตโนมัติหลัง NPC ตอบ)</span>
                        </label>
                        <p class="bpt_help_text"><small>💡 Note: Uses background LLM calls to evaluate physical changes.</small></p>
                    </div>

                    <div class="bpt_settings_group">
                        <label class="checkbox_label" title="Inject tracker state into model context silently">
                            <input type="checkbox" id="bpt_hidden_injection" />
                            <span>Hidden Prompt Injection (แทรก Context ซ่อน)</span>
                        </label>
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
                        <input type="text" id="bpt_external_endpoint" class="text_pole" style="width: 100%;" placeholder="https://api.openai.com/v1/chat/completions" />
                        <label for="bpt_external_api_key" style="margin-top: 4px; display: block;"><small><b>API Key (ถ้ามี):</b></small></label>
                        <input type="password" id="bpt_external_api_key" class="text_pole" style="width: 100%;" placeholder="sk-..." />
                        <label for="bpt_external_model" style="margin-top: 4px; display: block;"><small><b>Model Name:</b></small></label>
                        <input type="text" id="bpt_external_model" class="text_pole" style="width: 100%;" placeholder="gpt-3.5-turbo" />
                    </div>

                    <div style="display: flex; gap: 6px; margin-top: 12px; flex-wrap: wrap;">
                        <button id="bpt_btn_test_api" class="menu_button" style="background: rgba(166, 227, 161, 0.2); border: 1px solid #a6e3a1;"><i class="fa-solid fa-bolt"></i> ⚡ Test API Connection</button>
                        <button id="bpt_btn_view" class="menu_button"><i class="fa-solid fa-eye"></i> View Tracker</button>
                        <button id="bpt_btn_refresh" class="menu_button"><i class="fa-solid fa-rotate"></i> Refresh Tracker</button>
                        <button id="bpt_btn_clear" class="menu_button"><i class="fa-solid fa-trash"></i> Clear Current Chat</button>
                    </div>

                    <div style="margin-top: 8px; font-size: 0.85em; opacity: 0.8;">
                        <span id="bpt_status_text">Tracker Status: Ready</span>
                    </div>
                </div>
            </div>
        </div>`;

        targetContainer.append(settingsHtml);
    }

    const settings = getSettings();
    $('#bpt_auto_tracking').prop('checked', settings.autoTracking).on('change', function() {
        updateSettings({ autoTracking: $(this).prop('checked') });
    });

    $('#bpt_hidden_injection').prop('checked', settings.hiddenInjection).on('change', function() {
        updateSettings({ hiddenInjection: $(this).prop('checked') });
        applyPromptInjection();
    });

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
    injectChatQuickButton();
    isInitialized = true;
    console.log('[BodyPositionTracker] Initialized successfully (v0.3.1).');
}

async function tryInit() {
    await loadSTModulesAsync();
    initExtension();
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
