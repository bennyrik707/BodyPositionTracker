import {
    getContext,
    extension_settings,
    saveSettingsDebounced,
    setExtensionPrompt,
} from '../../../extensions.js';
import {
    eventSource,
    event_types,
    saveChatDebounced,
    generateQuietPrompt,
} from '../../../../script.js';

const MODULE_NAME = 'body_position_tracker';
const PROMPT_INJECTION_KEY = 'body_position_tracker_prompt';

const DEFAULT_SETTINGS = {
    autoTracking: true,
    hiddenInjection: true,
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
    if (typeof SillyTavern !== 'undefined' && SillyTavern.getContext) {
        return SillyTavern.getContext();
    }
    try {
        return getContext();
    } catch (e) {
        return {};
    }
}

// Get Extension Settings
function getSettings() {
    const context = getSTContext();
    const settingsObj = context.extensionSettings || extension_settings || {};
    if (!settingsObj[MODULE_NAME]) {
        settingsObj[MODULE_NAME] = { ...DEFAULT_SETTINGS };
    }
    return settingsObj[MODULE_NAME];
}

// Save Extension Settings
function updateSettings(newSettings) {
    const settings = getSettings();
    Object.assign(settings, newSettings);
    if (typeof saveSettingsDebounced === 'function') {
        saveSettingsDebounced();
    } else {
        const context = getSTContext();
        if (context.saveSettingsDebounced) context.saveSettingsDebounced();
    }
}

// Get Tracker Data from Chat Metadata
function getTrackerData() {
    const context = getSTContext();
    const chatMetadata = context.chatMetadata || (context.chatId ? context.chat_metadata : null);
    if (!chatMetadata) return null;
    return chatMetadata[MODULE_NAME] || null;
}

// Save Tracker Data to Chat Metadata
function saveTrackerData(data) {
    const context = getSTContext();
    const chatMetadata = context.chatMetadata || (context.chatId ? context.chat_metadata : null);
    if (!chatMetadata) return;

    chatMetadata[MODULE_NAME] = {
        trackerText: data.trackerText || DEFAULT_TRACKER_TEMPLATE,
        charName: data.charName || context.name2 || 'NPC',
        lastUpdated: new Date().toISOString(),
        updatedAtMessageId: data.updatedAtMessageId || 0,
    };

    if (typeof saveChatDebounced === 'function') {
        saveChatDebounced();
    } else if (context.saveChatDebounced) {
        context.saveChatDebounced();
    }
}

// Clear Tracker Data for current chat
function clearTrackerData() {
    const context = getSTContext();
    const chatMetadata = context.chatMetadata || (context.chatId ? context.chat_metadata : null);
    if (chatMetadata && chatMetadata[MODULE_NAME]) {
        delete chatMetadata[MODULE_NAME];
        if (typeof saveChatDebounced === 'function') saveChatDebounced();
        else if (context.saveChatDebounced) context.saveChatDebounced();
    }
    applyPromptInjection();
    updateUIStatus();
}

// Apply Hidden Prompt Injection into Model Context
function applyPromptInjection() {
    const settings = getSettings();
    const trackerData = getTrackerData();
    const context = getSTContext();

    const setPromptFn = setExtensionPrompt || context.setExtensionPrompt;
    if (typeof setPromptFn !== 'function') {
        return;
    }

    if (!settings.hiddenInjection || !trackerData || !trackerData.trackerText) {
        // Clear injection if disabled or no data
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

    // Inject into IN_CHAT context (Position 1, Depth 0)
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

let isUpdating = false;

// Trigger Background Model Update for Tracker
async function updateTrackerFromScene(isManualTrigger = false) {
    if (isUpdating) return;
    const settings = getSettings();
    if (!isManualTrigger && !settings.autoTracking) return;

    const context = getSTContext();
    const chat = context.chat || [];
    if (!chat.length) {
        if (isManualTrigger) showNotification('No chat messages found to analyze.', 'warning');
        return;
    }

    const charName = context.name2 || 'NPC';
    const userName = context.name1 || 'Player';

    // Extract recent chat history (up to last 6 messages)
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
    updateUIStatus('Updating background tracker via AI model...', true);
    if (isManualTrigger) showNotification('Requesting background model update...', 'info');

    try {
        const quietPromptFn = generateQuietPrompt || context.generateQuietPrompt;
        let response = '';

        if (typeof quietPromptFn === 'function') {
            response = await quietPromptFn(systemExtractionPrompt, true, false);
        } else if (context.Api && typeof context.Api.generateQuiet === 'function') {
            response = await context.Api.generateQuiet(systemExtractionPrompt);
        } else {
            throw new Error('generateQuietPrompt API is not available in current SillyTavern version');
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
    if (match) {
        return match[0].trim();
    }

    const fallbackRegex = /===[^=]+Body Position Tracker===([\s\S]*?)===END [^=]+Body Position Tracker===/i;
    const fallbackMatch = responseText.match(fallbackRegex);
    if (fallbackMatch) {
        return fallbackMatch[0].trim();
    }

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
    const chat = context.chat || [];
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

// Initialize Extension Settings UI
function initExtension() {
    const context = getSTContext();
    const eventBus = context.eventSource || eventSource;
    const events = context.event_types || event_types;

    // Inject settings panel into SillyTavern extensions tab
    if ($('#body_position_tracker_settings').length === 0) {
        const settingsHtml = `
        <div id="body_position_tracker_settings" class="bpt_settings_container">
            <div class="inline-drawer">
                <div class="inline-drawer-toggle inline-drawer-header">
                    <b><i class="fa-solid fa-child-reaching"></i> Body Position Tracker (v0.2.0)</b>
                    <div class="inline-drawer-icon fa-solid fa-chevron-down down"></div>
                </div>
                <div class="inline-drawer-content">
                    <div class="bpt_settings_group">
                        <label class="checkbox_label" title="Automatically analyze and update position tracker after NPC responses">
                            <input type="checkbox" id="bpt_auto_tracking" />
                            <span>Auto Tracking (อัปเดตอัตโนมัติหลัง NPC ตอบ)</span>
                        </label>
                        <p class="bpt_help_text"><small>💡 Note: Uses background LLM calls (generateQuietPrompt) to evaluate physical changes.</small></p>
                    </div>

                    <div class="bpt_settings_group">
                        <label class="checkbox_label" title="Inject tracker state into model context silently">
                            <input type="checkbox" id="bpt_hidden_injection" />
                            <span>Hidden Prompt Injection (แทรก Context ซ่อน)</span>
                        </label>
                    </div>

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

        $('#extensions_settings2').append(settingsHtml);
    }

    const settings = getSettings();
    $('#bpt_auto_tracking').prop('checked', settings.autoTracking).on('change', function() {
        updateSettings({ autoTracking: $(this).prop('checked') });
    });

    $('#bpt_hidden_injection').prop('checked', settings.hiddenInjection).on('change', function() {
        updateSettings({ hiddenInjection: $(this).prop('checked') });
        applyPromptInjection();
    });

    $('#bpt_btn_view').on('click', showTrackerModal);
    $('#bpt_btn_refresh').on('click', () => updateTrackerFromScene(true));
    $('#bpt_btn_clear').on('click', () => {
        if (confirm('คุณต้องการล้างข้อมูล Body Position Tracker ของแชทปัจจุบันใช่หรือไม่?')) {
            clearTrackerData();
            showNotification('ล้างข้อมูล Tracker เรียบร้อยแล้ว', 'info');
        }
    });

    // Event Subscriptions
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
    console.log('Body Position Tracker v0.2.0 loaded successfully.');
}

// ST Module Init Hook
$(document).ready(() => {
    setTimeout(initExtension, 800);
});
