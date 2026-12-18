// Body Position Tracker v0.2.3 - SillyTavern UI Extension

// Robust ES Module imports with fallbacks
let getContext, extension_settings, saveSettingsDebounced, setExtensionPrompt;
let eventSource, event_types, saveChatDebounced, generateQuietPrompt;

try {
    const extModule = await import('/scripts/extensions.js');
    getContext = extModule.getContext;
    extension_settings = extModule.extension_settings;
    saveSettingsDebounced = extModule.saveSettingsDebounced;
    setExtensionPrompt = extModule.setExtensionPrompt;
} catch (e) {
    console.warn('[BodyPositionTracker] Root import /scripts/extensions.js failed, trying relative import', e);
    try {
        const extModuleRel = await import('../../../extensions.js');
        getContext = extModuleRel.getContext;
        extension_settings = extModuleRel.extension_settings;
        saveSettingsDebounced = extModuleRel.saveSettingsDebounced;
        setExtensionPrompt = extModuleRel.setExtensionPrompt;
    } catch (e2) {
        console.warn('[BodyPositionTracker] Relative import fallback failed', e2);
    }
}

try {
    const scriptModule = await import('/script.js');
    eventSource = scriptModule.eventSource;
    event_types = scriptModule.event_types;
    saveChatDebounced = scriptModule.saveChatDebounced;
    generateQuietPrompt = scriptModule.generateQuietPrompt;
} catch (e) {
    console.warn('[BodyPositionTracker] Root import /script.js failed, trying relative import', e);
    try {
        const scriptModuleRel = await import('../../../../script.js');
        eventSource = scriptModuleRel.eventSource;
        event_types = scriptModuleRel.event_types;
        saveChatDebounced = scriptModuleRel.saveChatDebounced;
        generateQuietPrompt = scriptModuleRel.generateQuietPrompt;
    } catch (e2) {
        console.warn('[BodyPositionTracker] Relative import fallback failed', e2);
    }
}

const MODULE_NAME = 'body_position_tracker';
const PROMPT_INJECTION_KEY = 'body_position_tracker_prompt';

const DEFAULT_SETTINGS = {
    autoTracking: true,
    hiddenInjection: true,
    apiMode: 'preset', // 'preset' | 'select_preset' | 'external'
    selectedPreset: '',
    externalEndpoint: 'https://api.openai.com/v1/chat/completions',
    externalApiKey: '',
    externalModel: 'gpt-4o-mini',
};

const DEFAULT_TRACKER_TEMPLATE = `==={{char}} Body Position Tracker===
Overall position & state of clothing: Standing in neutral posture, clothing intact and neat.
Head: Facing towards {{user}}, neutral expression.
Left arm/hand: Resting naturally at side.
Right arm/hand: Resting naturally at side.
Torso/chest/back: Upright posture, torso facing {{user}}.
Left leg/foot: Weight evenly distributed, standing firm.
Right leg/foot: Weight evenly distributed, standing firm.
===END {{char}} Body Position Tracker===`;

// Helper: Safely resolve SillyTavern Context across versions
function getSTContext() {
    if (typeof window.SillyTavern !== 'undefined' && window.SillyTavern.getContext) {
        return window.SillyTavern.getContext();
    }
    if (typeof getContext === 'function') {
        try { return getContext(); } catch (e) {}
    }
    if (typeof window.getContext === 'function') {
        try { return window.getContext(); } catch (e) {}
    }
    return {};
}

// Get Extension Settings
function getSettings() {
    const context = getSTContext();
    const settingsObj = context.extensionSettings || window.extension_settings || extension_settings || {};
    if (!settingsObj[MODULE_NAME]) {
        settingsObj[MODULE_NAME] = { ...DEFAULT_SETTINGS };
    } else {
        settingsObj[MODULE_NAME] = { ...DEFAULT_SETTINGS, ...settingsObj[MODULE_NAME] };
    }
    return settingsObj[MODULE_NAME];
}

// Save Extension Settings
function updateSettings(newSettings) {
    const settings = getSettings();
    Object.assign(settings, newSettings);
    const saveFn = saveSettingsDebounced || window.saveSettingsDebounced;
    if (typeof saveFn === 'function') {
        saveFn();
    } else {
        const context = getSTContext();
        if (context.saveSettingsDebounced) context.saveSettingsDebounced();
    }
}

// Get Tracker Data from Chat Metadata
function getTrackerData() {
    const context = getSTContext();
    const chatMetadata = context.chatMetadata || (context.chatId ? context.chat_metadata : null) || window.chat_metadata;
    if (!chatMetadata) return null;
    return chatMetadata[MODULE_NAME] || null;
}

// Save Tracker Data to Chat Metadata
function saveTrackerData(data) {
    const context = getSTContext();
    const chatMetadata = context.chatMetadata || (context.chatId ? context.chat_metadata : null) || window.chat_metadata;
    if (!chatMetadata) return;

    chatMetadata[MODULE_NAME] = {
        trackerText: data.trackerText || DEFAULT_TRACKER_TEMPLATE,
        charName: data.charName || context.name2 || 'NPC',
        lastUpdated: new Date().toISOString(),
        updatedAtMessageId: data.updatedAtMessageId || 0,
    };

    const saveFn = saveChatDebounced || window.saveChatDebounced || context.saveChatDebounced;
    if (typeof saveFn === 'function') {
        saveFn();
    }
}

// Clear Tracker Data for current chat
function clearTrackerData() {
    const context = getSTContext();
    const chatMetadata = context.chatMetadata || (context.chatId ? context.chat_metadata : null) || window.chat_metadata;
    if (chatMetadata && chatMetadata[MODULE_NAME]) {
        delete chatMetadata[MODULE_NAME];
        const saveFn = saveChatDebounced || window.saveChatDebounced || context.saveChatDebounced;
        if (typeof saveFn === 'function') saveFn();
    }
    applyPromptInjection();
    updateUIStatus();
}

// Apply Hidden Prompt Injection into Model Context
function applyPromptInjection() {
    const settings = getSettings();
    const trackerData = getTrackerData();
    const context = getSTContext();

    const setPromptFn = setExtensionPrompt || window.setExtensionPrompt || context.setExtensionPrompt;
    if (typeof setPromptFn !== 'function') {
        return;
    }

    if (!settings.hiddenInjection || !trackerData || !trackerData.trackerText) {
        setPromptFn(PROMPT_INJECTION_KEY, '', 1, 0);
        return;
    }

    const charName = context.name2 || trackerData.charName || 'NPC';
    const userName = context.name1 || 'Player';

    let formattedTracker = trackerData.trackerText;
    formattedTracker = formattedTracker.replace(/\{\{char\}\}/g, charName);
    formattedTracker = formattedTracker.replace(/\{\{user\}\}/g, userName);

    const injectionString = `[Scene Tracking Context - Hidden System Injection]
The following is the live physical position & clothing tracker for ${charName}.
Maintain strict physical continuity with these positions, posture, and clothing status unless explicit scene events alter them.
Do NOT mention, modify, or generate actions/speech/thoughts for ${userName}.

${formattedTracker}
[===END Scene Tracking Context===]`;

    setPromptFn(PROMPT_INJECTION_KEY, injectionString, 1, 0);
}

// UI Notification Helper
function showNotification(msg, type = 'info') {
    if (typeof toastr !== 'undefined') {
        if (type === 'success') toastr.success(msg, 'Body Position Tracker');
        else if (type === 'warning') toastr.warning(msg, 'Body Position Tracker');
        else if (type === 'error') toastr.error(msg, 'Body Position Tracker');
        else toastr.info(msg, 'Body Position Tracker');
    } else {
        console.log(`[BodyPositionTracker][${type.toUpperCase()}] ${msg}`);
    }
}

// Call External OpenAI-compatible Chat Completions API
async function callExternalAPI(promptText, settings) {
    let endpoint = (settings.externalEndpoint || '').trim();
    if (!endpoint) {
        endpoint = 'https://api.openai.com/v1/chat/completions';
    }

    const apiKey = (settings.externalApiKey || '').trim();
    const model = (settings.externalModel || 'gpt-4o-mini').trim();

    const headers = { 'Content-Type': 'application/json' };
    if (apiKey) {
        headers['Authorization'] = `Bearer ${apiKey}`;
    }

    const payload = {
        model: model,
        messages: [
            { role: 'system', content: 'You are a precise physical scene state tracker for character roleplay.' },
            { role: 'user', content: promptText }
        ],
        temperature: 0.3
    };

    const response = await fetch(endpoint, {
        method: 'POST',
        headers: headers,
        body: JSON.stringify(payload)
    });

    if (!response.ok) {
        const errBody = await response.text().catch(() => '');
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

// Helper: Populate ST Presets Dropdown
function populateSTPresets() {
    const presetSelect = $('#bpt_preset_select');
    if (!presetSelect.length) return;

    const context = getSTContext();
    let presets = [];

    if (context.presets && typeof context.presets === 'object') {
        presets = Object.keys(context.presets);
    } else if (window.preset_names && Array.isArray(window.preset_names)) {
        presets = window.preset_names;
    } else if (context.preset_names && Array.isArray(context.preset_names)) {
        presets = context.preset_names;
    }

    const currentSettings = getSettings();
    presetSelect.empty();
    presetSelect.append('<option value="">-- เลือก Preset ใน SillyTavern --</option>');

    if (presets.length === 0) {
        presetSelect.append('<option value="" disabled>(ไม่พบ Preset หรือใช้ API ที่ไม่มี Preset)</option>');
    } else {
        presets.forEach(p => {
            const name = typeof p === 'string' ? p : (p.name || p.id);
            if (name) {
                const selected = name === currentSettings.selectedPreset ? 'selected' : '';
                presetSelect.append(`<option value="${escapeHtml(name)}" ${selected}>${escapeHtml(name)}</option>`);
            }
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
    const conversationText = recentMessages.map(m => `${m.name}: ${m.mes}`).join('\n\n');

    const currentTracker = getTrackerData();
    const previousState = currentTracker ? currentTracker.trackerText : 'Initial state (Not yet analyzed)';

    const systemExtractionPrompt = `You are a strict physical scene state tracker for character roleplay continuity.

TASK:
Analyze the recent roleplay interaction between ${charName} (NPC) and ${userName} (Player character).
Update ${charName}'s body position, limb postures, head/face state, and clothing status.

CRITICAL RULES:
1. Track ONLY ${charName} (the active NPC interacting with ${userName}).
2. Do NOT write, infer, modify, or output actions, thoughts, or speech for ${userName} (${userName} is the player character).
3. Do NOT invent movements or body position changes that were NOT explicitly described or physically implied in the scene.
4. Maintain physical continuity: keep existing posture, clothing state, and held items unless scene events explicitly changed them.
5. Respect physical plausibility (limbs, stance, clothes condition).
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
    let apiLabel = 'ST Active Preset';
    if (settings.apiMode === 'external') apiLabel = 'External API';
    else if (settings.apiMode === 'select_preset') apiLabel = `Preset (${settings.selectedPreset || 'Selected'})`;

    updateUIStatus(`Updating background tracker via ${apiLabel}...`, true);
    if (isManualTrigger) showNotification(`Requesting update via ${apiLabel}...`, 'info');

    try {
        let response = '';

        if (settings.apiMode === 'external') {
            response = await callExternalAPI(systemExtractionPrompt, settings);
        } else {
            const quietPromptFn = generateQuietPrompt || window.generateQuietPrompt || context.generateQuietPrompt;

            if (typeof quietPromptFn === 'function') {
                if (settings.apiMode === 'select_preset' && settings.selectedPreset) {
                    const originalPreset = context.preset || window.amount_gen;
                    try {
                        if (typeof window.selectPreset === 'function') {
                            await window.selectPreset(settings.selectedPreset);
                        }
                        response = await quietPromptFn(systemExtractionPrompt, true, false);
                    } finally {
                        if (originalPreset && typeof window.selectPreset === 'function') {
                            await window.selectPreset(originalPreset);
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
        updateUIStatus('Update failed: ' + err.message);
        showNotification('Tracker update failed: ' + err.message, 'error');
    } finally {
        isUpdating = false;
    }
}

// Fallback regex parser for tracker output block
function parseTrackerResponse(responseText, charName) {
    const exactRegex = new RegExp(`===${charName}\\s+Body Position Tracker===([\\s\\S]*?)===END\\s+${charName}\\s+Body Position Tracker===`, 'i');
    const match = responseText.match(exactRegex);
    if (match) return match[0].trim();

    const fallbackRegex = /===[^=]+Body Position Tracker===([\s\S]*?)===END [^=]+Body Position Tracker===/i;
    const fallbackMatch = responseText.match(fallbackRegex);
    if (fallbackMatch) return fallbackMatch[0].trim();

    if (responseText.includes('Overall position') && responseText.includes('Head:')) {
        return `===${charName} Body Position Tracker===\n` + responseText.trim() + `\n===END ${charName} Body Position Tracker===`;
    }

    return responseText.trim();
}

// Show View Tracker Modal
function showTrackerModal() {
    const trackerData = getTrackerData();
    const context = getSTContext();
    const charName = context.name2 || (trackerData ? trackerData.charName : 'NPC');
    const trackerText = trackerData ? trackerData.trackerText : DEFAULT_TRACKER_TEMPLATE.replace(/\{\{char\}\}/g, charName);
    const lastUpdate = trackerData ? new Date(trackerData.lastUpdated).toLocaleString() : 'Not updated yet';

    $('#bpt_modal_overlay').remove();

    const modalHtml = `
    <div id="bpt_modal_overlay" class="bpt_modal_overlay">
        <div class="bpt_modal_dialog">
            <div class="bpt_modal_header">
                <span><i class="fa-solid fa-user-gear"></i> Body Position Tracker - ${charName}</span>
                <button class="bpt_close_btn" id="bpt_modal_close">&times;</button>
            </div>
            <div class="bpt_modal_body">
                <p style="margin-top:0; font-size:0.85em; opacity:0.8;">Last updated: ${lastUpdate}</p>
                <pre class="bpt_tracker_code">${escapeHtml(trackerText)}</pre>
            </div>
            <div class="bpt_modal_footer">
                <button id="bpt_modal_refresh" class="menu_button"><i class="fa-solid fa-rotate"></i> Refresh</button>
                <button id="bpt_modal_copy" class="menu_button"><i class="fa-solid fa-copy"></i> Copy</button>
                <button id="bpt_modal_ok" class="menu_button primary">Close</button>
            </div>
        </div>
    </div>`;

    $('body').append(modalHtml);

    $('#bpt_modal_close, #bpt_modal_ok, #bpt_modal_overlay').on('click', function(e) {
        if (e.target === this || this.id === 'bpt_modal_close' || this.id === 'bpt_modal_ok') {
            $('#bpt_modal_overlay').remove();
        }
    });

    $('#bpt_modal_copy').on('click', function() {
        navigator.clipboard.writeText(trackerText);
        showNotification('Tracker text copied to clipboard!', 'success');
    });

    $('#bpt_modal_refresh').on('click', async function() {
        $('#bpt_modal_overlay').remove();
        await updateTrackerFromScene(true);
        showTrackerModal();
    });
}

function escapeHtml(str) {
    return String(str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
}

// Update UI Status Text
function updateUIStatus(text = null, isSpinner = false) {
    const trackerData = getTrackerData();
    const statusEl = $('#bpt_status_text');
    if (!statusEl.length) return;

    if (text) {
        statusEl.html(isSpinner ? `<i class="fa-solid fa-spinner fa-spin"></i> ${text}` : text);
        return;
    }

    if (trackerData) {
        const dateStr = new Date(trackerData.lastUpdated).toLocaleTimeString();
        statusEl.html(`<i class="fa-solid fa-circle-check" style="color:#a6e3a1;"></i> Tracker Active (${trackerData.charName}) - Updated at ${dateStr}`);
    } else {
        statusEl.html('<i class="fa-solid fa-circle-info"></i> Tracker Initialized (No chat state recorded yet)');
    }
}

// Event Listeners
function onMessageReceived(messageId) {
    const context = getSTContext();
    const chat = context.chat || window.chat || [];
    if (!chat.length) return;
    const lastMsg = chat[chat.length - 1];

    if (lastMsg && lastMsg.is_user === false) {
        updateTrackerFromScene(false);
    }
}

function onChatChanged() {
    applyPromptInjection();
    updateUIStatus();
}

let isInitialized = false;

// Initialize Extension Settings UI
function initExtension() {
    if (isInitialized && $('#body_position_tracker_settings').length > 0) return;

    // Multi-container selector fallback for ST UI
    let targetContainer = $('#extensions_settings2');
    if (!targetContainer.length) targetContainer = $('#extensions_settings');
    if (!targetContainer.length) targetContainer = $('#extensions_settings_content');
    if (!targetContainer.length) targetContainer = $('.extension_settings');

    if (!targetContainer.length) {
        console.warn('[BodyPositionTracker] Target extensions container not found in DOM yet.');
        return;
    }

    if ($('#body_position_tracker_settings').length === 0) {
        const settingsHtml = `
        <div id="body_position_tracker_settings" class="bpt_settings_container">
            <div class="inline-drawer">
                <div class="inline-drawer-toggle inline-drawer-header">
                    <b><i class="fa-solid fa-child-reaching"></i> Body Position Tracker (v0.2.3)</b>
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
                        <label for="bpt_api_mode"><b>เลือกแหล่ง API / Preset สำหรับ Scene Tracking:</b></label>
                        <select id="bpt_api_mode" class="text_pole" style="width: 100%; margin-top: 4px;">
                            <option value="preset">ใช้ Active Preset ปัจจุบันใน SillyTavern</option>
                            <option value="select_preset">เลือกจาก Preset ที่มีใน SillyTavern (Select Preset)</option>
                            <option value="external">External API (ใช้ API นอก / Custom Endpoint)</option>
                        </select>
                    </div>

                    <div id="bpt_preset_select_container" class="bpt_settings_group" style="display: none; border-left: 3px solid #a6e3a1; padding-left: 10px; margin-top: 8px;">
                        <label for="bpt_preset_select"><small><b>เลือก Preset สำหรับ Tracking:</b></small></label>
                        <div style="display: flex; gap: 6px; margin-top: 4px;">
                            <select id="bpt_preset_select" class="text_pole" style="flex: 1;">
                                <option value="">-- กำลังโหลด Presets --</option>
                            </select>
                            <button id="bpt_btn_refresh_presets" class="menu_button" title="Refresh Preset List"><i class="fa-solid fa-arrows-rotate"></i></button>
                        </div>
                    </div>

                    <div id="bpt_external_api_container" class="bpt_settings_group" style="display: none; border-left: 3px solid #74c7ec; padding-left: 10px; margin-top: 8px;">
                        <label for="bpt_external_endpoint"><small><b>API Endpoint (OpenAI Compatible):</b></small></label>
                        <input type="text" id="bpt_external_endpoint" class="text_pole" style="width: 100%; margin-bottom: 6px;" placeholder="https://api.openai.com/v1/chat/completions" />

                        <label for="bpt_external_api_key"><small><b>API Key:</b></small></label>
                        <input type="password" id="bpt_external_api_key" class="text_pole" style="width: 100%; margin-bottom: 6px;" placeholder="sk-..." />

                        <label for="bpt_external_model"><small><b>Model Name:</b></small></label>
                        <input type="text" id="bpt_external_model" class="text_pole" style="width: 100%;" placeholder="gpt-4o-mini" />
                    </div>

                    <hr style="border: 0; border-top: 1px solid rgba(255,255,255,0.1); margin: 10px 0;" />

                    <div class="bpt_button_row">
                        <button id="bpt_btn_view" class="menu_button">
                            <i class="fa-solid fa-eye"></i> View Tracker
                        </button>
                        <button id="bpt_btn_refresh" class="menu_button">
                            <i class="fa-solid fa-rotate"></i> Refresh Tracker
                        </button>
                        <button id="bpt_btn_clear" class="menu_button danger">
                            <i class="fa-solid fa-trash"></i> Clear Current Chat
                        </button>
                    </div>

                    <div class="bpt_status_box">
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
            $('#bpt_preset_select_container').slideUp(200);
        } else if (mode === 'select_preset') {
            $('#bpt_external_api_container').slideUp(200);
            $('#bpt_preset_select_container').slideDown(200);
            populateSTPresets();
        } else {
            $('#bpt_external_api_container').slideUp(200);
            $('#bpt_preset_select_container').slideUp(200);
        }
    }

    updateAPIModeUI(settings.apiMode || 'preset');

    $('#bpt_preset_select').on('change', function() {
        updateSettings({ selectedPreset: $(this).val() });
    });

    $('#bpt_btn_refresh_presets').on('click', function(e) {
        e.preventDefault();
        populateSTPresets();
        showNotification('รีเฟรชรายชื่อ Preset เรียบร้อยแล้ว', 'info');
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

    applyPromptInjection();
    updateUIStatus();
    isInitialized = true;
    console.log('[BodyPositionTracker] Initialized successfully (v0.2.3).');
}

// Multi-stage Initialization Hook
function tryInit() {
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
