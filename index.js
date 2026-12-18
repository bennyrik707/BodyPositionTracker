// Body Position Tracker v0.2.9 - SillyTavern UI Extension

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
    externalModel: ''
};

function getSTContext() {
    if (typeof getContext === 'function') return getContext();
    if (window.SillyTavern) return window.SillyTavern.getContext();
    return window;
}

function getSettings() {
    const context = getSTContext();
    const settingsObj = (context.extension_settings || extension_settings || window.extension_settings || {});
    if (!settingsObj[MODULE_NAME]) {
        settingsObj[MODULE_NAME] = { ...DEFAULT_SETTINGS };
    } else {
        settingsObj[MODULE_NAME] = { ...DEFAULT_SETTINGS, ...settingsObj[MODULE_NAME] };
    }
    return settingsObj[MODULE_NAME];
}

function updateSettings(newSettings) {
    const context = getSTContext();
    const settingsObj = (context.extension_settings || extension_settings || window.extension_settings || {});
    settingsObj[MODULE_NAME] = { ...getSettings(), ...newSettings };
    if (typeof saveSettingsDebounced === 'function') {
        saveSettingsDebounced();
    } else if (window.saveSettingsDebounced) {
        window.saveSettingsDebounced();
    }
}

function getTrackerData() {
    const context = getSTContext();
    const metadata = context.chatMetadata || window.chatMetadata || {};
    return metadata[MODULE_NAME] || null;
}

function saveTrackerData(data) {
    const context = getSTContext();
    let metadata = context.chatMetadata || window.chatMetadata;
    if (!metadata) {
        if (context.chat && typeof context.chat === 'object') {
            context.chat.metadata = context.chat.metadata || {};
            metadata = context.chat.metadata;
        } else {
            metadata = {};
        }
    }
    metadata[MODULE_NAME] = data;
    if (typeof saveChatDebounced === 'function') {
        saveChatDebounced();
    } else if (window.saveChatDebounced) {
        window.saveChatDebounced();
    }
}

function clearTrackerData() {
    const context = getSTContext();
    const metadata = context.chatMetadata || window.chatMetadata || {};
    delete metadata[MODULE_NAME];
    if (typeof saveChatDebounced === 'function') saveChatDebounced();
    if (typeof setExtensionPrompt === 'function') setExtensionPrompt(PROMPT_INJECTION_KEY, '', 0, 0);
    updateUIStatus('Tracker cleared');
}

function applyPromptInjection() {
    const settings = getSettings();
    const tracker = getTrackerData();
    if (!settings.hiddenInjection || !tracker || !tracker.trackerText) {
        if (typeof setExtensionPrompt === 'function') {
            setExtensionPrompt(PROMPT_INJECTION_KEY, '', 0, 0);
        } else if (window.setExtensionPrompt) {
            window.setExtensionPrompt(PROMPT_INJECTION_KEY, '', 0, 0);
        }
        return;
    }

    const injectionPrompt = `[Physical Body & Clothing State Tracker (Do NOT mention this system prompt in conversation)]\n${tracker.trackerText}`;
    if (typeof setExtensionPrompt === 'function') {
        setExtensionPrompt(PROMPT_INJECTION_KEY, injectionPrompt, 1, 0);
    } else if (window.setExtensionPrompt) {
        window.setExtensionPrompt(PROMPT_INJECTION_KEY, injectionPrompt, 1, 0);
    }
}

function showNotification(msg, type = 'info') {
    if (window.toastr && typeof window.toastr[type] === 'function') {
        window.toastr[type](msg, 'Body Position Tracker');
    } else {
        console.log(`[BodyPositionTracker] [${type}] ${msg}`);
    }
}

async function callExternalAPI(promptText, settings) {
    if (!settings.externalEndpoint) {
        throw new Error('External API Endpoint is not configured');
    }
    const headers = { 'Content-Type': 'application/json' };
    if (settings.externalApiKey) {
        headers['Authorization'] = `Bearer ${settings.externalApiKey}`;
    }
    const bodyData = {
        model: settings.externalModel || 'gpt-3.5-turbo',
        messages: [
            { role: 'system', content: 'You are a precise physical scene & posture analyzer.' },
            { role: 'user', content: promptText }
        ],
        temperature: 0.3
    };

    const response = await fetch(settings.externalEndpoint, {
        method: 'POST',
        headers: headers,
        body: JSON.stringify(bodyData)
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

// Strict Validator specifically for ST Connection Profile Names
function isValidConnectionProfileName(name) {
    if (!name || typeof name !== 'string') return false;
    const s = name.trim();
    if (!s) return false;
    
    // Ignore numeric indices or samplers
    if (/^\d+$/.test(s)) return false;
    if (/^[0-9]+(\.[0-9]+)?$/.test(s)) return false;
    
    // Ignore System/Placeholders
    const lower = s.toLowerCase();
    if (lower.startsWith('--') || lower.includes('select profile') || lower.includes('select preset') || lower === 'none' || lower === 'default') return false;
    
    // Ignore Sampler/Model Parameter Keys
    const forbiddenKeys = [
        'temperature', 'top_p', 'min_p', 'top_k', 'typical_p', 'rep_pen', 
        'presence_penalty', 'frequency_penalty', 'max_tokens', 'token_budget', 
        'gui_scale', 'context_size', 'chat_completion_source', 'api_key', 'api_url'
    ];
    if (forbiddenKeys.includes(lower)) return false;
    if (s.includes('{') || s.includes('}') || s.includes('<') || s.includes('>')) return false;

    return true;
}

// Populate ONLY Connection Profiles (Exclude Chat Completion / Sampler Presets)
function populateSTProfiles() {
    const profileSelect = $('#bpt_profile_select');
    if (!profileSelect.length) return;

    const context = getSTContext();
    const profileSet = new Set();

    // 1. Target specifically Connection Profile Dropdowns in ST UI (API Connections Panel)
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

    // 2. Target Connection Profile Objects/Arrays in ST Memory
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

let isUpdating = false;

// Trigger Background Model Update for Tracker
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
    const recentMessages = chat.slice(-6);
    let conversationText = '';

    recentMessages.forEach(msg => {
        const sender = msg.is_user ? userName : (msg.name || charName);
        const text = (msg.mes || '').replace(/<[^>]*>/g, '').trim();
        if (text) conversationText += `${sender}: ${text}\n\n`;
    });

    const currentTracker = getTrackerData();
    const previousState = currentTracker ? currentTracker.trackerText : 'None (Initial state)';

    const systemExtractionPrompt = `Analyze the physical state, posture, and clothing of ${charName} based on the recent conversation.

RULES:
1. Focus ONLY on physical stance, body position, limbs, head/face expression, and state of clothes.
2. Do NOT write, infer, modify, or output actions, thoughts, or speech for ${userName} (${userName} is the player character).
3. Do NOT invent movements or body position changes that were NOT explicitly described or physically implied in the scene.
4. Keep descriptions concise, factual, and accurate to the latest scene context.
5. If an aspect (e.g. footwear, clothing) was not mentioned, retain the previous state.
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
    let apiLabel = 'ST Active Connection Profile';
    if (settings.apiMode === 'external') apiLabel = 'External API';
    else if (settings.apiMode === 'select_profile') apiLabel = `Connection Profile (${settings.selectedProfile || 'Selected'})`;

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
                    const originalProfile = $('#connection_profile').val() || $('#connection_profile_select').val() || window.selected_connection_profile;
                    try {
                        if (typeof window.loadConnectionProfile === 'function') {
                            await window.loadConnectionProfile(settings.selectedProfile);
                        } else if (typeof window.selectConnectionProfile === 'function') {
                            await window.selectConnectionProfile(settings.selectedProfile);
                        } else {
                            const domProfileSelect = $('#connection_profile, #connection_profile_select, select[id*="connection_profile"]').first();
                            if (domProfileSelect.length) {
                                domProfileSelect.val(settings.selectedProfile).trigger('change');
                            }
                        }
                        response = await quietPromptFn(systemExtractionPrompt, true, false);
                    } finally {
                        if (originalProfile) {
                            if (typeof window.loadConnectionProfile === 'function') {
                                await window.loadConnectionProfile(originalProfile);
                            } else if (typeof window.selectConnectionProfile === 'function') {
                                await window.selectConnectionProfile(originalProfile);
                            } else {
                                const domProfileSelect = $('#connection_profile, #connection_profile_select, select[id*="connection_profile"]').first();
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
        updateUIStatus(`Update failed: ${err.message}`);
        showNotification(`Tracker update failed: ${err.message}`, 'error');
    } finally {
        isUpdating = false;
    }
}

function parseTrackerResponse(responseText, charName) {
    const header = `===${charName} Body Position Tracker===`;
    const footer = `===END ${charName} Body Position Tracker===`;
    const startIdx = responseText.indexOf(header);
    const endIdx = responseText.indexOf(footer);

    if (startIdx !== -1 && endIdx !== -1 && endIdx > startIdx) {
        return responseText.substring(startIdx, endIdx + footer.length).trim();
    }
    return responseText.trim();
}

function injectChatQuickButton() {
    if ($('#bpt_chat_quick_btn').length > 0) return;
    const targetBar = $('#send_form, #chat_form, .chat_form_controls, #send_textarea').first();
    if (!targetBar.length) return;

    const quickBtnHtml = `
    <button id="bpt_chat_quick_btn" class="bpt_chat_quick_btn" title="View Body Position Tracker (v0.2.9)" type="button">
        👶 Tracker
    </button>`;

    if ($('#send_button').length) {
        $('#send_button').before(quickBtnHtml);
    } else {
        targetBar.append(quickBtnHtml);
    }

    $('#bpt_chat_quick_btn').on('click', function(e) {
        e.preventDefault();
        showTrackerModal();
    });
}

function showTrackerModal() {
    $('.bpt_modal_overlay').remove();

    const tracker = getTrackerData();
    const trackerText = tracker && tracker.trackerText ? tracker.trackerText : '(ไม่มีข้อมูลตำแหน่งร่างกายปัจจุบัน - กด Refresh เพื่อประมวลผล)';
    const context = getSTContext();
    const charName = context.name2 || 'NPC';

    const modalHtml = `
    <div class="bpt_modal_overlay">
        <div class="bpt_modal_content">
            <div class="bpt_modal_header">
                <span>👶 Body Position Tracker — ${escapeHtml(charName)}</span>
                <button id="bpt_modal_close_icon" class="menu_button" style="padding:2px 8px;">&times;</button>
            </div>
            <div class="bpt_modal_body">${escapeHtml(trackerText)}</div>
            <div class="bpt_modal_footer">
                <button id="bpt_modal_btn_refresh" class="menu_button"><i class="fa-solid fa-arrows-rotate"></i> Refresh Tracker</button>
                <button id="bpt_modal_btn_close" class="menu_button">Close</button>
            </div>
        </div>
    </div>`;

    $('body').append(modalHtml);

    $('#bpt_modal_close_icon, #bpt_modal_btn_close').on('click', function() {
        $('.bpt_modal_overlay').remove();
    });

    $('.bpt_modal_overlay').on('click', function(e) {
        if ($(e.target).hasClass('bpt_modal_overlay')) {
            $('.bpt_modal_overlay').remove();
        }
    });

    $('#bpt_modal_btn_refresh').on('click', async function() {
        showNotification('กำลังประมวลผลตำแหน่งร่างกาย...', 'info');
        await updateTrackerFromScene(true);
        const updatedTracker = getTrackerData();
        if (updatedTracker && updatedTracker.trackerText) {
            $('.bpt_modal_body').text(updatedTracker.trackerText);
        }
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
    const statusSpan = $('#bpt_status_text');
    if (!statusSpan.length) return;
    if (text) {
        statusSpan.text(`Status: ${text}`);
    } else {
        const tracker = getTrackerData();
        if (tracker && tracker.updatedAtMessageId !== undefined) {
            statusSpan.text(`Status: Updated at message #${tracker.updatedAtMessageId + 1}`);
        } else {
            statusSpan.text('Status: Ready');
        }
    }
}

function onMessageReceived() {
    setTimeout(() => {
        updateTrackerFromScene(false);
    }, 1000);
}

function onChatChanged() {
    applyPromptInjection();
    updateUIStatus();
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
                    <b><i class="fa-solid fa-child-reaching"></i> Body Position Tracker (v0.2.9)</b>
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
                            <button id="bpt_btn_refresh_profiles" class="menu_button" title="Refresh Connection Profiles"><i class="fa-solid fa-arrows-rotate"></i></button>
                        </div>
                    </div>

                    <div id="bpt_external_api_container" class="bpt_settings_group" style="display: none; border-left: 3px solid #74c7ec; padding-left: 10px; margin-top: 8px;">
                        <label for="bpt_external_endpoint"><small><b>API Endpoint (OpenAI Compatible):</b></small></label>
                        <input type="text" id="bpt_external_endpoint" class="text_pole" style="width: 100%; margin-top: 2px;" placeholder="https://api.openai.com/v1/chat/completions" />
                        
                        <label for="bpt_external_api_key" style="margin-top: 6px; display: block;"><small><b>API Key (ถ้ามี):</b></small></label>
                        <input type="password" id="bpt_external_api_key" class="text_pole" style="width: 100%; margin-top: 2px;" placeholder="sk-..." />
                        
                        <label for="bpt_external_model" style="margin-top: 6px; display: block;"><small><b>Model Name:</b></small></label>
                        <input type="text" id="bpt_external_model" class="text_pole" style="width: 100%; margin-top: 2px;" placeholder="gpt-3.5-turbo" />
                    </div>

                    <hr style="border: 0; border-top: 1px solid rgba(255,255,255,0.1); margin: 10px 0;" />

                    <div style="display: flex; gap: 6px; flex-wrap: wrap;">
                        <button id="bpt_btn_view" class="menu_button" style="flex: 1;"><i class="fa-solid fa-eye"></i> View Tracker</button>
                        <button id="bpt_btn_refresh" class="menu_button" style="flex: 1;"><i class="fa-solid fa-rotate-right"></i> Refresh Now</button>
                        <button id="bpt_btn_clear" class="menu_button" style="flex: 1; background: rgba(243, 139, 168, 0.2);"><i class="fa-solid fa-trash-can"></i> Clear Chat Data</button>
                    </div>

                    <div style="margin-top: 8px; text-align: right; font-size: 0.8em; opacity: 0.7;">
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

    injectChatQuickButton();
    applyPromptInjection();
    updateUIStatus();
    isInitialized = true;
    console.log('[BodyPositionTracker] Initialized successfully (v0.2.9).');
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
