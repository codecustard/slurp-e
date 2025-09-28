let captionsData = {
  videoId: null,
  title: '',
  url: '',
  captions: [],
  isRecording: false
};

let observer = null;
let debugMode = false;
let captionsHidden = false;

// Get settings - default to FALSE
chrome.storage.sync.get(['debugLogs', 'hideCaptions'], (result) => {
  debugMode = result.debugLogs === true; // Explicitly check for true
  captionsHidden = result.hideCaptions === true;
  if (captionsHidden) {
    hideCaptions();
  }
});

// Listen for setting changes
chrome.storage.onChanged.addListener((changes, namespace) => {
  if (changes.debugLogs) {
    debugMode = changes.debugLogs.newValue;
  }
  if (changes.hideCaptions) {
    captionsHidden = changes.hideCaptions.newValue;
    if (captionsHidden) {
      hideCaptions();
    } else {
      showCaptions();
    }
  }
});

function debugLog(...args) {
  if (debugMode) {
    console.log(...args);
  }
}

function hideCaptions() {
  // Hide the caption window
  const captionWindow = document.querySelector('.ytp-caption-window-bottom');
  if (captionWindow) {
    captionWindow.style.display = 'none';
    debugLog('Captions hidden');
  }

  // Also hide the caption segment container
  const captionSegmentContainer = document.querySelector('.caption-window');
  if (captionSegmentContainer) {
    captionSegmentContainer.style.display = 'none';
  }
}

function showCaptions() {
  // Show the caption window
  const captionWindow = document.querySelector('.ytp-caption-window-bottom');
  if (captionWindow) {
    captionWindow.style.display = '';
    debugLog('Captions shown');
  }

  // Also show the caption segment container
  const captionSegmentContainer = document.querySelector('.caption-window');
  if (captionSegmentContainer) {
    captionSegmentContainer.style.display = '';
  }
}

function getVideoId() {
  const urlParams = new URLSearchParams(window.location.search);
  return urlParams.get('v');
}

function getVideoTitle() {
  const titleElement = document.querySelector('h1.ytd-watch-metadata yt-formatted-string');
  return titleElement ? titleElement.textContent.trim() : 'Unknown Title';
}

function startCaptionCapture() {
  const videoId = getVideoId();
  if (!videoId) return;

  // Reset data for new video
  if (captionsData.videoId !== videoId) {
    captionsData = {
      videoId: videoId,
      title: getVideoTitle(),
      url: window.location.href,
      captions: [],
      isRecording: true
    };
  }

  const captionContainer = document.querySelector('.ytp-caption-window-bottom');
  if (!captionContainer) {
    // Try again in a moment
    setTimeout(startCaptionCapture, 1000);
    return;
  }

  // Find the actual caption span element
  const captionSpan = captionContainer.querySelector('span');
  if (!captionSpan) {
    setTimeout(startCaptionCapture, 1000);
    return;
  }

  if (observer) {
    observer.disconnect();
  }

  let lastSeenText = '';
  let captionCheckInterval;

  // Use interval to check for caption changes
  function checkCaptions() {
    if (!captionsData.isRecording) {
      debugLog('Not recording, skipping caption check');
      return;
    }

    // Re-find the caption span each time (in case it changes)
    const currentCaptionSpan = document.querySelector('#caption-window-1 > span');
    if (!currentCaptionSpan) {
      debugLog('Caption span not found');
      return;
    }

    const currentText = currentCaptionSpan.textContent.trim();

    if (currentText && currentText.length > 0 && currentText !== lastSeenText) {
      debugLog('Caption changed:', currentText);

      // Simple collection - let popup handle deduplication
      captionsData.captions.push({
        text: currentText,
        timestamp: Date.now()
      });

      debugLog('📝 Collected caption:', currentText, 'Total segments:', captionsData.captions.length);

      // Update storage - check for extension context first
      try {
        chrome.storage.local.set({
          [`temp_${videoId}`]: captionsData
        });

        // Notify popup of update
        chrome.runtime.sendMessage({
          type: 'CAPTION_UPDATE',
          data: captionsData
        }).catch(err => debugLog('Popup not open'));
      } catch (error) {
        if (error.message.includes('Extension context invalidated')) {
          console.log('🔄 Extension context invalidated - please reload the extension');
          // Stop trying to use extension APIs
          captionsData.isRecording = false;
          if (captionCheckInterval) {
            clearInterval(captionCheckInterval);
          }
          return;
        }
        debugLog('Storage error:', error);
      }

      lastSeenText = currentText;
    }
  }

  // Check every 500ms for caption changes
  captionCheckInterval = setInterval(checkCaptions, 500);

  // Also use MutationObserver as backup
  observer = new MutationObserver(() => {
    checkCaptions();
  });

  observer.observe(captionSpan, {
    childList: true,
    subtree: true,
    characterData: true
  });

  captionsData.isRecording = true;
}

// Start capture when page loads
function init() {
  // Wait for YouTube to load
  setTimeout(() => {
    startCaptionCapture();
  }, 2000);
}

// Handle navigation within YouTube (SPA)
let currentUrl = window.location.href;
const urlObserver = new MutationObserver(() => {
  if (window.location.href !== currentUrl) {
    currentUrl = window.location.href;
    if (currentUrl.includes('/watch')) {
      setTimeout(startCaptionCapture, 2000);
      setTimeout(ensureSlurpButton, 3000);
    } else {
      // Remove button when not on watch page
      const existingBtn = document.getElementById('slurp-menu-btn');
      if (existingBtn) {
        existingBtn.remove();
      }
    }
  }
});

urlObserver.observe(document, { subtree: true, childList: true });

// Listen for messages from popup
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (request.type === 'GET_CURRENT_DATA') {
    sendResponse(captionsData);
  } else if (request.type === 'CLEAR_CURRENT') {
    const videoId = captionsData.videoId;
    captionsData.captions = [];
    captionsData.isRecording = true; // Restart recording after clear
    if (videoId) {
      chrome.storage.local.remove(`temp_${videoId}`);
    }
    // Restart caption capture
    startCaptionCapture();
    debugLog('Cleared captions, restarting recording');
    sendResponse({ success: true });
  } else if (request.type === 'STOP_RECORDING') {
    captionsData.isRecording = false;
    if (request.cleanedText) {
      captionsData.captions = [{
        text: request.cleanedText,
        timestamp: Date.now()
      }];
    }
    debugLog('Stopped recording after AI cleaning');
    sendResponse({ success: true });
  } else if (request.type === 'RESUME_RECORDING') {
    captionsData.isRecording = true;
    startCaptionCapture();
    debugLog('Resumed recording');
    sendResponse({ success: true });
  } else if (request.type === 'TOGGLE_CAPTIONS') {
    captionsHidden = request.hide;
    if (captionsHidden) {
      hideCaptions();
    } else {
      showCaptions();
    }
    sendResponse({ success: true });
  }
});

// Create Slurp button in YouTube menu
function createSlurpButton() {
  console.log('🥤 createSlurpButton called');

  // Remove existing button if any
  const existingBtn = document.getElementById('slurp-menu-btn');
  if (existingBtn) {
    console.log('🗑️ Removing existing Slurp button');
    existingBtn.remove();
  }

  // Wait for the like button area to be available
  const topLevelButtons = document.querySelector('#top-level-buttons-computed');
  if (!topLevelButtons) {
    console.log('❌ #top-level-buttons-computed not found');
    console.log('Available elements:', document.querySelector('ytd-menu-renderer'), document.querySelector('#menu'));
    setTimeout(createSlurpButton, 2000);
    return;
  }

  console.log('✅ Found #top-level-buttons-computed:', topLevelButtons);

  debugLog('Found top level buttons, creating Slurp button');

  // Create button that matches YouTube's exact button structure
  const buttonContainer = document.createElement('yt-button-view-model');
  buttonContainer.className = 'ytd-menu-renderer';
  buttonContainer.id = 'slurp-menu-btn';
  buttonContainer.style.marginRight = '8px';

  const buttonViewModelWrapper = document.createElement('button-view-model');
  buttonViewModelWrapper.className = 'ytSpecButtonViewModelHost style-scope ytd-menu-renderer';

  const slurpBtn = document.createElement('button');
  slurpBtn.className = 'yt-spec-button-shape-next yt-spec-button-shape-next--tonal yt-spec-button-shape-next--mono yt-spec-button-shape-next--size-m yt-spec-button-shape-next--icon-leading yt-spec-button-shape-next--enable-backdrop-filter-experiment';
  slurpBtn.setAttribute('title', '');
  slurpBtn.setAttribute('aria-label', 'Slurp captions');
  slurpBtn.setAttribute('aria-disabled', 'false');
  slurpBtn.style.cssText = '';

  slurpBtn.innerHTML = `
    <div aria-hidden="true" class="yt-spec-button-shape-next__icon">
      <span style="font-size: 20px; display: flex; align-items: center; justify-content: center; height: 24px;">🥤</span>
    </div>
    <div class="yt-spec-button-shape-next__button-text-content">Slurp</div>
    <yt-touch-feedback-shape aria-hidden="true" class="yt-spec-touch-feedback-shape yt-spec-touch-feedback-shape--touch-response">
      <div class="yt-spec-touch-feedback-shape__stroke"></div>
      <div class="yt-spec-touch-feedback-shape__fill"></div>
    </yt-touch-feedback-shape>
  `;

  debugLog('Created Slurp button');

  // Click handler - trigger the main slurp functionality
  slurpBtn.addEventListener('click', async () => {
    if (!captionsData || captionsData.captions.length === 0) {
      alert('No captions to slurp! Start playing a video with captions.');
      return;
    }

    slurpBtn.disabled = true;
    slurpBtn.innerHTML = `
      <div aria-hidden="true" class="yt-spec-button-shape-next__icon">
        <span style="font-size: 20px; display: flex; align-items: center; justify-content: center; height: 24px;">🚀</span>
      </div>
      <div class="yt-spec-button-shape-next__button-text-content">Slurping...</div>
      <yt-touch-feedback-shape aria-hidden="true" class="yt-spec-touch-feedback-shape yt-spec-touch-feedback-shape--touch-response">
        <div class="yt-spec-touch-feedback-shape__stroke"></div>
        <div class="yt-spec-touch-feedback-shape__fill"></div>
      </yt-touch-feedback-shape>
    `;

    try {
      // Send message to popup/background to handle the slurping
      const response = await chrome.runtime.sendMessage({
        type: 'SLURP_FROM_YOUTUBE',
        data: captionsData
      });

      if (response && response.success) {
        slurpBtn.innerHTML = `
          <div aria-hidden="true" class="yt-spec-button-shape-next__icon">
            <span style="font-size: 20px; display: flex; align-items: center; justify-content: center; height: 24px;">✅</span>
          </div>
          <div class="yt-spec-button-shape-next__button-text-content">Slurped!</div>
          <yt-touch-feedback-shape aria-hidden="true" class="yt-spec-touch-feedback-shape yt-spec-touch-feedback-shape--touch-response">
            <div class="yt-spec-touch-feedback-shape__stroke"></div>
            <div class="yt-spec-touch-feedback-shape__fill"></div>
          </yt-touch-feedback-shape>
        `;

        // Clear captions after successful save
        captionsData.captions = [];
        captionsData.isRecording = true;
      } else {
        throw new Error(response?.error || 'Unknown error');
      }

    } catch (error) {
      console.error('Slurp error:', error);
      slurpBtn.innerHTML = `
        <div aria-hidden="true" class="yt-spec-button-shape-next__icon">
          <span style="font-size: 20px; display: flex; align-items: center; justify-content: center; height: 24px;">❌</span>
        </div>
        <div class="yt-spec-button-shape-next__button-text-content">Error</div>
        <yt-touch-feedback-shape aria-hidden="true" class="yt-spec-touch-feedback-shape yt-spec-touch-feedback-shape--touch-response">
          <div class="yt-spec-touch-feedback-shape__stroke"></div>
          <div class="yt-spec-touch-feedback-shape__fill"></div>
        </yt-touch-feedback-shape>
      `;
    }

    setTimeout(() => {
      slurpBtn.innerHTML = `
        <div aria-hidden="true" class="yt-spec-button-shape-next__icon">
          <span style="font-size: 20px; display: flex; align-items: center; justify-content: center; height: 24px;">🥤</span>
        </div>
        <div class="yt-spec-button-shape-next__button-text-content">Slurp</div>
        <yt-touch-feedback-shape aria-hidden="true" class="yt-spec-touch-feedback-shape yt-spec-touch-feedback-shape--touch-response">
          <div class="yt-spec-touch-feedback-shape__stroke"></div>
          <div class="yt-spec-touch-feedback-shape__fill"></div>
        </yt-touch-feedback-shape>
      `;
      slurpBtn.disabled = false;
    }, 2000);
  });

  buttonViewModelWrapper.appendChild(slurpBtn);
  buttonContainer.appendChild(buttonViewModelWrapper);

  // Insert before the like button (first child of top-level-buttons)
  topLevelButtons.insertBefore(buttonContainer, topLevelButtons.firstChild);
  console.log('🎉 Slurp button inserted into DOM!');
  return buttonContainer;
}

// Helper functions for AI cleaning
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

// Function to continuously try creating button until successful
function ensureSlurpButton() {
  let attempts = 0;
  const maxAttempts = 20; // Try for about 40 seconds
  console.log('🔄 ensureSlurpButton called');

  function tryCreateButton() {
    attempts++;
    console.log(`🎯 Attempt ${attempts} to create Slurp button`);

    // Check if we're still on a watch page
    if (!window.location.href.includes('/watch')) {
      debugLog('No longer on watch page, stopping button creation attempts');
      return;
    }

    // Check if button already exists and is visible
    const existingBtn = document.getElementById('slurp-menu-btn');
    if (existingBtn && existingBtn.offsetParent !== null) {
      debugLog('Slurp button already exists and is visible');
      return;
    }

    // Check if we're in an ad or if the main video UI is loaded
    const adModule = document.querySelector('.ad-showing');
    const videoAd = document.querySelector('.video-ads');
    let topLevelButtons = document.querySelector('#top-level-buttons-computed');

    if (adModule || videoAd) {
      debugLog('Ad is playing, waiting for main video...');
      if (attempts < maxAttempts) {
        setTimeout(tryCreateButton, 2000);
      }
      return;
    }

    if (!topLevelButtons) {
      debugLog('Video UI not ready yet, retrying...');
      if (attempts < maxAttempts) {
        setTimeout(tryCreateButton, 2000);
      }
      return;
    }

    // Try to create the button
    createSlurpButton();

    // Verify it was created successfully
    setTimeout(() => {
      const newBtn = document.getElementById('slurp-menu-btn');
      if (!newBtn && attempts < maxAttempts) {
        debugLog('Button creation failed, retrying...');
        setTimeout(tryCreateButton, 2000);
      } else if (newBtn) {
        debugLog('Slurp button created successfully!');
      }
    }, 500);
  }

  tryCreateButton();
}

// Initialize
if (window.location.href.includes('/watch')) {
  init();
  // Use the robust button creation function
  setTimeout(ensureSlurpButton, 2000);
  // Apply caption hiding if enabled
  setTimeout(() => {
    if (captionsHidden) {
      hideCaptions();
    }
  }, 4000);
}