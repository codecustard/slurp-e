// Background service worker for Slurp extension

// Import the modules needed for slurping
import internetIdentityAuth from './auth.js';
import canisterService from './canister.js';

// Helper function to clean captions (same as popup)
function cleanCaptions(captions) {
  if (!captions || captions.length === 0) return '';

  const sorted = [...captions].sort((a, b) => a.timestamp - b.timestamp);
  const finalCaptions = [];

  for (let i = 0; i < sorted.length; i++) {
    const current = sorted[i].text.trim();
    const next = sorted[i + 1]?.text.trim() || '';

    if (!next.includes(current) || i === sorted.length - 1) {
      finalCaptions.push(current);
    }
  }

  return finalCaptions.join(' ');
}

// AI cleaning functions (copied from popup.js)
async function cleanWithGroqAPI(text, apiKey) {
  const response = await fetch('https://api.groq.com/openai/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${apiKey}`
    },
    body: JSON.stringify({
      model: 'llama-3.1-8b-instant',
      messages: [{
        role: 'user',
        content: `Clean up this YouTube caption transcript by removing duplicates and progressive building while preserving all content and natural flow. Just return the cleaned text, no explanation:\n\n${text}`
      }],
      max_tokens: 2000,
      temperature: 0.1
    })
  });

  if (!response.ok) {
    throw new Error(`Groq API error: ${response.status}`);
  }

  const data = await response.json();
  return data.choices[0].message.content.trim();
}

async function cleanWithClaudeAPI(text, apiKey) {
  const response = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-api-key': apiKey,
      'anthropic-version': '2023-06-01'
    },
    body: JSON.stringify({
      model: 'claude-3-haiku-20240307',
      max_tokens: 2000,
      messages: [{
        role: 'user',
        content: `Clean up this YouTube caption transcript by removing duplicates and progressive building while preserving all content and natural flow. Just return the cleaned text, no explanation:\n\n${text}`
      }]
    })
  });

  if (!response.ok) {
    throw new Error(`Claude API error: ${response.status}`);
  }

  const data = await response.json();
  return data.content[0].text.trim();
}

chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (request.type === 'SLURP_FROM_YOUTUBE') {
    // Handle slurp request from YouTube button
    handleSlurpFromYoutube(request.data).then(response => {
      sendResponse(response);
    }).catch(error => {
      console.error('Background slurp error:', error);
      sendResponse({ success: false, error: error.message });
    });
    return true; // Keep message channel open for async response
  }

  // Handle messages between content script and popup
  return true; // Keep message channel open for async responses
});

async function handleSlurpFromYoutube(captionsData) {
  try {
    // Initialize Internet Identity if not already done
    await internetIdentityAuth.init();

    // Check if user is authenticated
    if (!internetIdentityAuth.isLoggedIn()) {
      throw new Error('Please login with Internet Identity first using the extension popup');
    }

    // Initialize canister service
    await canisterService.init(internetIdentityAuth.getIdentity());

    // Get settings for AI cleaning
    const settings = await chrome.storage.sync.get(['autoCleanAI', 'aiProvider', 'claudeApiKey', 'groqApiKey']);

    let finalText = cleanCaptions(captionsData.captions);

    // If auto-clean is enabled, clean with AI (same as popup)
    if (settings.autoCleanAI) {
      if (settings.aiProvider === 'groq' && settings.groqApiKey) {
        finalText = await cleanWithGroqAPI(finalText, settings.groqApiKey);
      } else if (settings.aiProvider === 'claude' && settings.claudeApiKey) {
        finalText = await cleanWithClaudeAPI(finalText, settings.claudeApiKey);
      }
    }

    // Save to ICP canister (same logic as popup)
    const savedData = {
      videoId: captionsData.videoId,
      title: captionsData.title,
      url: captionsData.url,
      cleanedText: finalText,
      wordCount: finalText.split(' ').length,
      wasAiCleaned: settings.autoCleanAI,
      summary: null
    };

    const saveResult = await canisterService.saveCaption(savedData);
    console.log('Caption saved to ICP from YouTube button:', saveResult);

    // Clear temporary data
    await chrome.storage.local.remove(`temp_${captionsData.videoId}`);

    return { success: true, id: saveResult.id };

  } catch (error) {
    console.error('Failed to save from YouTube button:', error);
    throw error;
  }
}

// Clean up old temporary data on startup
chrome.runtime.onStartup.addListener(() => {
  cleanupOldTempData();
});

chrome.runtime.onInstalled.addListener(() => {
  cleanupOldTempData();
});

async function cleanupOldTempData() {
  try {
    const items = await chrome.storage.local.get();
    const now = Date.now();
    const oneHour = 60 * 60 * 1000;

    const keysToRemove = [];

    for (const [key, value] of Object.entries(items)) {
      // Remove temp data older than 1 hour
      if (key.startsWith('temp_') && value.timestamp) {
        if (now - value.timestamp > oneHour) {
          keysToRemove.push(key);
        }
      }
    }

    if (keysToRemove.length > 0) {
      await chrome.storage.local.remove(keysToRemove);
      console.log(`Cleaned up ${keysToRemove.length} old temp files`);
    }
  } catch (error) {
    console.error('Error cleaning up temp data:', error);
  }
}

