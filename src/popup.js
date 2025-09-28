import internetIdentityAuth from './auth.js';
import canisterService from './canister.js';

let currentData = null;
let previewWindow = null;
let isInternetIdentityReady = false;

// DOM elements
const videoTitle = document.getElementById('video-title');
const wordCount = document.getElementById('word-count');
const statusElement = document.getElementById('status');
const statusText = document.getElementById('status-text');
const slurpBtn = document.getElementById('slurp-btn');
const previewBtn = document.getElementById('preview-btn');
const summarizeBtn = document.getElementById('summarize-btn');
const viewSavedBtn = document.getElementById('view-saved-btn');
const viewSavedBtnStandalone = document.getElementById('view-saved-btn-standalone');
const clearBtn = document.getElementById('clear-btn');
const autoCleanCheckbox = document.getElementById('auto-clean-ai');
const aiProviderSelect = document.getElementById('ai-provider');
const claudeApiKeyInput = document.getElementById('claude-api-key');
const groqApiKeyInput = document.getElementById('groq-api-key');
const claudeSettings = document.getElementById('claude-settings');
const groqSettings = document.getElementById('groq-settings');
const debugLogsCheckbox = document.getElementById('debug-logs');
const hideCaptionsCheckbox = document.getElementById('hide-captions');
const noVideoElement = document.getElementById('no-video');
const mainContent = document.getElementById('main-content');
const summarySection = document.getElementById('summary-section');
const summaryContent = document.getElementById('summary-content');
const copySummaryBtn = document.getElementById('copy-summary-btn');
const closeSummaryBtn = document.getElementById('close-summary-btn');
const loginBtn = document.getElementById('login-btn');
const logoutBtn = document.getElementById('logout-btn');
const userInfo = document.getElementById('user-info');
const principalSpan = document.getElementById('principal');

function updateUI(data) {
  currentData = data;

  if (!data || !data.videoId) {
    noVideoElement.style.display = 'block';
    mainContent.style.display = 'none';

    // Still show View Saved button even when not on YouTube
    viewSavedBtn.style.display = 'block';
    return;
  }

  noVideoElement.style.display = 'none';
  mainContent.style.display = 'block';

  videoTitle.textContent = data.title || 'Unknown Title';

  const cleanedText = cleanCaptions(data.captions);
  const totalWords = cleanedText ? cleanedText.split(' ').length : 0;

  wordCount.textContent = totalWords;

  // Update preview window if it's open
  updatePreviewWindow(data);

  if (data.isRecording && totalWords > 0) {
    statusElement.className = 'status recording';
    statusText.textContent = 'Recording captions';
    slurpBtn.disabled = false;
    clearBtn.textContent = '🗑️ Clear';
  } else if (data.isRecording) {
    statusElement.className = 'status recording';
    statusText.textContent = 'Waiting for captions...';
    slurpBtn.disabled = true;
    clearBtn.textContent = '🗑️ Clear';
  } else {
    statusElement.className = 'status idle';
    statusText.textContent = totalWords > 0 ? 'Recording stopped (AI cleaned)' : 'Not recording';
    slurpBtn.disabled = totalWords === 0;

    // Update clear button text based on state
    if (totalWords > 0) {
      clearBtn.textContent = '🔄 Resume Recording';
    } else {
      clearBtn.textContent = '🗑️ Clear';
    }
  }
}

function getCurrentTabData() {
  chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
    if (tabs[0] && tabs[0].url.includes('youtube.com/watch')) {
      chrome.tabs.sendMessage(tabs[0].id, { type: 'GET_CURRENT_DATA' }, (response) => {
        if (chrome.runtime.lastError) {
          console.log('Content script not ready yet');
          setTimeout(getCurrentTabData, 1000);
          return;
        }
        updateUI(response);
      });
    } else {
      updateUI(null);
    }
  });
}

// Button event listeners
async function cleanWithAI(text) {
  console.log('🎯 cleanWithAI called with text length:', text.length);

  const provider = aiProviderSelect.value;
  console.log('🔧 Selected provider:', provider);

  let apiKey;

  if (provider === 'claude') {
    apiKey = claudeApiKeyInput.value.trim();
    console.log('🔑 Claude API key check:', !!apiKey);
    if (!apiKey) throw new Error('Claude API key not provided');
    console.log('➡️ Calling cleanWithClaude...');
    return await cleanWithClaude(text, apiKey);
  } else if (provider === 'groq') {
    apiKey = groqApiKeyInput.value.trim();
    console.log('🔑 Groq API key check:', !!apiKey);
    console.log('🔑 Groq API key preview:', apiKey.substring(0, 10) + '...');
    if (!apiKey) throw new Error('Groq API key not provided');
    console.log('➡️ Calling cleanWithGroq...');
    return await cleanWithGroq(text, apiKey);
  } else {
    throw new Error('Unknown AI provider');
  }
}

async function summarizeWithAI(text) {
  console.log('📝 summarizeWithAI called with text length:', text.length);

  const provider = aiProviderSelect.value;
  console.log('🔧 Selected provider:', provider);

  let apiKey;

  if (provider === 'claude') {
    apiKey = claudeApiKeyInput.value.trim();
    if (!apiKey) throw new Error('Claude API key not provided');
    return await summarizeWithClaude(text, apiKey);
  } else if (provider === 'groq') {
    apiKey = groqApiKeyInput.value.trim();
    if (!apiKey) throw new Error('Groq API key not provided');
    return await summarizeWithGroq(text, apiKey);
  } else {
    throw new Error('Unknown AI provider');
  }
}

async function cleanWithClaude(text, apiKey) {
  const chunks = splitIntoChunks(text, 3000);
  const cleanedChunks = [];

  for (const chunk of chunks) {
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
          content: `Clean up this YouTube caption transcript by removing duplicates and progressive building while preserving all content and natural flow. Just return the cleaned text, no explanation:

${chunk}`
        }]
      })
    });

    if (!response.ok) {
      throw new Error(`Claude API error: ${response.status}`);
    }

    const data = await response.json();
    cleanedChunks.push(data.content[0].text.trim());
  }

  return cleanedChunks.join(' ');
}

async function cleanWithGroq(text, apiKey) {
  console.log('🤖 Calling Groq API with text length:', text.length);
  console.log('🔑 API key starts with:', apiKey.substring(0, 10) + '...');

  const chunks = splitIntoChunks(text, 6000); // Groq has higher limits
  console.log('📦 Split into chunks:', chunks.length);

  const cleanedChunks = [];

  for (let i = 0; i < chunks.length; i++) {
    const chunk = chunks[i];
    console.log(`🧩 Processing chunk ${i + 1}/${chunks.length}, length:`, chunk.length);

    const requestBody = {
      model: 'llama-3.1-8b-instant',
      messages: [{
        role: 'user',
        content: `Clean up this YouTube caption transcript by removing duplicates and progressive building while preserving all content and natural flow. Just return the cleaned text, no explanation:

${chunk}`
      }],
      max_tokens: 2000,
      temperature: 0.1
    };

    console.log('📤 Sending request to Groq:', requestBody);

    const response = await fetch('https://api.groq.com/openai/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${apiKey}`
      },
      body: JSON.stringify(requestBody)
    });

    console.log('📥 Groq response status:', response.status);

    if (!response.ok) {
      const errorText = await response.text();
      console.error('❌ Groq API error:', errorText);
      throw new Error(`Groq API error: ${response.status} - ${errorText}`);
    }

    const data = await response.json();
    console.log('✅ Groq response data:', data);

    const cleanedText = data.choices[0].message.content.trim();
    console.log('🧹 Cleaned text length:', cleanedText.length);

    cleanedChunks.push(cleanedText);
  }

  const finalResult = cleanedChunks.join(' ');
  console.log('🎉 Final result length:', finalResult.length);
  console.log('📝 Final result preview:', finalResult.substring(0, 200) + '...');

  return finalResult;
}

async function summarizeWithClaude(text, apiKey) {
  const response = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-api-key': apiKey,
      'anthropic-version': '2023-06-01'
    },
    body: JSON.stringify({
      model: 'claude-3-haiku-20240307',
      max_tokens: 1000,
      messages: [{
        role: 'user',
        content: `Summarize this YouTube video transcript in 3-5 key bullet points. Focus on the main topics, insights, and conclusions:

${text}`
      }]
    })
  });

  if (!response.ok) {
    throw new Error(`Claude API error: ${response.status}`);
  }

  const data = await response.json();
  return data.content[0].text.trim();
}

async function summarizeWithGroq(text, apiKey) {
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
        content: `Summarize this YouTube video transcript in 3-5 key bullet points. Focus on the main topics, insights, and conclusions:

${text}`
      }],
      max_tokens: 1000,
      temperature: 0.3
    })
  });

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(`Groq API error: ${response.status} - ${errorText}`);
  }

  const data = await response.json();
  return data.choices[0].message.content.trim();
}

function splitIntoChunks(text, maxChars) {
  const chunks = [];

  if (text.length <= maxChars) {
    chunks.push(text);
  } else {
    const sentences = text.split(/\.\s+/);
    let currentChunk = '';

    for (const sentence of sentences) {
      if ((currentChunk + sentence).length <= maxChars) {
        currentChunk += sentence + '. ';
      } else {
        if (currentChunk) chunks.push(currentChunk.trim());
        currentChunk = sentence + '. ';
      }
    }
    if (currentChunk) chunks.push(currentChunk.trim());
  }

  return chunks;
}

slurpBtn.addEventListener('click', async () => {
  if (!currentData || currentData.captions.length === 0) return;

  // Check authentication first
  const isAuthenticated = await requireAuthentication();
  if (!isAuthenticated) {
    return;
  }

  slurpBtn.disabled = true;
  slurpBtn.textContent = '🚀 Slurping...';

  try {
    // Get the cleaned text
    let finalText = cleanCaptions(currentData.captions);

    // If auto-clean is enabled, clean with AI
    if (autoCleanCheckbox.checked) {
      slurpBtn.textContent = '✨ AI Cleaning...';
      finalText = await cleanWithAI(finalText);
    }

    // Save to ICP canister
    const savedData = {
      videoId: currentData.videoId,
      title: currentData.title,
      url: currentData.url,
      cleanedText: finalText,
      wordCount: finalText.split(' ').length,
      wasAiCleaned: autoCleanCheckbox.checked,
      summary: null
    };

    const saveResult = await canisterService.saveCaption(savedData);
    console.log('Caption saved to ICP:', saveResult);

    // Clear temporary data
    await chrome.storage.local.remove(`temp_${currentData.videoId}`);

    // Clear current captions
    chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
      if (tabs[0]) {
        chrome.tabs.sendMessage(tabs[0].id, { type: 'CLEAR_CURRENT' });
      }
    });

    slurpBtn.textContent = '✅ Slurped!';
    setTimeout(() => {
      slurpBtn.textContent = '🧠 Slurp-E to ICP';
      slurpBtn.disabled = false;
      getCurrentTabData();
    }, 2000);

  } catch (error) {
    console.error('Error saving:', error);
    slurpBtn.textContent = '❌ Error';
    setTimeout(() => {
      slurpBtn.textContent = '🧠 Slurp-E to ICP';
      slurpBtn.disabled = false;
    }, 2000);
  }
});

function cleanCaptions(captions) {
  if (!captions || captions.length === 0) return '';

  // Sort by timestamp
  const sorted = [...captions].sort((a, b) => a.timestamp - b.timestamp);

  const finalCaptions = [];

  for (let i = 0; i < sorted.length; i++) {
    const current = sorted[i].text.trim();
    const next = sorted[i + 1]?.text.trim() || '';

    // If next caption doesn't include current caption, current is "final"
    // OR if it's the last caption
    if (!next.includes(current) || i === sorted.length - 1) {
      finalCaptions.push(current);
    }
  }

  return finalCaptions.join(' ');
}

function updatePreviewWindow(data) {
  if (!previewWindow || previewWindow.closed) return;

  if (!data || data.captions.length === 0) return;

  const fullText = cleanCaptions(data.captions);
  const wordCount = fullText.split(' ').length;

  const doc = previewWindow.document;

  // Get existing elements
  const wordCountSpan = doc.getElementById('wordCount');
  const textContainer = doc.getElementById('textContainer');

  if (!wordCountSpan || !textContainer) {
    // First time setup - create the structure
    setupPreviewWindow(data);
    return;
  }

  // Update word count
  wordCountSpan.textContent = wordCount;

  // Only update text if it's different
  if (textContainer.textContent !== fullText) {
    // Check if user has scrolled up manually
    const isScrolledToBottom = textContainer.scrollTop >= (textContainer.scrollHeight - textContainer.clientHeight - 20);

    // Update text content
    textContainer.textContent = fullText;

    // Auto-scroll to bottom only if user was already at bottom
    if (isScrolledToBottom) {
      textContainer.scrollTop = textContainer.scrollHeight;
    }
  }
}

function setupPreviewWindow(data) {
  const fullText = cleanCaptions(data.captions);
  const wordCount = fullText.split(' ').length;

  previewWindow.document.body.innerHTML = `
    <div style="font-family: monospace; padding: 20px; line-height: 1.6;">
      <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 10px;">
        <h3 style="margin: 0;">${data.title}</h3>
        <div style="display: flex; gap: 8px;">
          <button id="cleanAiBtn" style="padding: 8px 12px; background: #4caf50; color: white; border: none; border-radius: 4px; cursor: pointer; font-size: 12px;">✨ Clean with AI</button>
          <button id="copyBtn" style="padding: 8px 12px; background: #ff6b6b; color: white; border: none; border-radius: 4px; cursor: pointer; font-size: 12px;">📋 Copy All</button>
        </div>
      </div>
      <p><strong>URL:</strong> ${data.url}</p>
      <p><strong>Words:</strong> <span id="wordCount" style="color: #ff6b6b; font-weight: bold;">${wordCount}</span> (live updating)</p>
      <hr>
      <div id="textContainer" style="white-space: pre-wrap; background: #f8f8f8; padding: 15px; border-radius: 5px; max-height: 300px; overflow-y: auto; border: 1px solid #ddd; user-select: text;">${fullText}</div>
      <p style="color: #666; font-size: 12px; margin-top: 20px;">📍 Auto-scrolls to bottom with new captions. Scroll up to read manually.</p>
    </div>
  `;

  // Add AI clean button functionality - inject the logic into the preview window
  const cleanAiBtn = previewWindow.document.getElementById('cleanAiBtn');
  // Test if button exists
  if (!cleanAiBtn) {
    console.error('❌ Clean AI button not found!');
    return;
  }

  // Inject directly into button onclick
  cleanAiBtn.onclick = async function() {
    const textContainer = previewWindow.document.getElementById('textContainer');
    const wordCountSpan = previewWindow.document.getElementById('wordCount');
    const originalText = textContainer.textContent;

    // Get FRESH settings each time button is clicked
    const currentProvider = aiProviderSelect.value;
    const currentGroqKey = groqApiKeyInput.value;
    const currentClaudeKey = claudeApiKeyInput.value;

    console.log('🔧 Provider:', currentProvider, 'Has Groq key:', !!currentGroqKey);
    previewWindow.console.log('🔧 PREVIEW: Provider:', currentProvider, 'Has Groq key:', !!currentGroqKey);

    this.disabled = true;
    this.textContent = '✨ Cleaning...';
    this.style.background = '#999';

    try {
      if (currentProvider === 'groq' && currentGroqKey) {

        const response = await fetch('https://api.groq.com/openai/v1/chat/completions', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${currentGroqKey}`
          },
          body: JSON.stringify({
            model: 'llama-3.1-8b-instant',
            messages: [{
              role: 'user',
              content: `Clean up this YouTube caption transcript by removing duplicates and progressive building while preserving all content and natural flow. Just return the cleaned text, no explanation:\n\n${originalText}`
            }],
            max_tokens: 2000,
            temperature: 0.1
          })
        });

        if (!response.ok) {
          const errorText = await response.text();
          throw new Error(`Groq API error: ${response.status}`);
        }

        const data = await response.json();
        const cleanedText = data.choices[0].message.content.trim();

        // Update preview
        textContainer.textContent = cleanedText;
        wordCountSpan.textContent = cleanedText.split(' ').length;

        // Update the current data context to prevent live updates from overwriting
        if (currentData) {
          // Replace captions with a single cleaned caption
          currentData.captions = [{
            text: cleanedText,
            timestamp: Date.now()
          }];

          // Mark as not recording to stop live updates
          currentData.isRecording = false;

          // Update storage with cleaned data
          chrome.storage.local.set({
            [`temp_${currentData.videoId}`]: currentData
          });

          // Tell content script to stop recording to prevent overwriting
          chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
            if (tabs[0]) {
              chrome.tabs.sendMessage(tabs[0].id, {
                type: 'STOP_RECORDING',
                cleanedText: cleanedText
              });
            }
          });
        }

        this.textContent = '✅ Cleaned!';
        this.style.background = '#4caf50';

      } else {
        throw new Error('Groq not configured properly');
      }

    } catch (error) {
      console.error('❌ Error:', error);
      alert(`Error: ${error.message}`);
      this.textContent = '❌ Error';
      this.style.background = '#f44336';
    }

    setTimeout(() => {
      this.textContent = '✨ Clean with AI';
      this.style.background = '#4caf50';
      this.disabled = false;
    }, 3000);
  };

  // Add copy button functionality
  const copyBtn = previewWindow.document.getElementById('copyBtn');
  copyBtn.addEventListener('click', () => {
    const textContainer = previewWindow.document.getElementById('textContainer');

    // Create temporary textarea to copy text
    const tempTextArea = previewWindow.document.createElement('textarea');
    tempTextArea.value = textContainer.textContent;
    previewWindow.document.body.appendChild(tempTextArea);

    // Select and copy
    tempTextArea.select();
    previewWindow.document.execCommand('copy');

    // Clean up
    previewWindow.document.body.removeChild(tempTextArea);

    // Show feedback
    const originalText = copyBtn.textContent;
    copyBtn.textContent = '✅ Copied!';
    copyBtn.style.background = '#4caf50';

    setTimeout(() => {
      copyBtn.textContent = originalText;
      copyBtn.style.background = '#ff6b6b';
    }, 2000);
  });

  // Auto-scroll to bottom initially
  const textContainer = previewWindow.document.getElementById('textContainer');
  textContainer.scrollTop = textContainer.scrollHeight;
}

previewBtn.addEventListener('click', () => {
  if (!currentData || currentData.captions.length === 0) return;

  // Close existing preview window if open
  if (previewWindow && !previewWindow.closed) {
    previewWindow.close();
  }

  // Open new preview window (centered)
  const width = 700;
  const height = 500;
  const left = (screen.width - width) / 2;
  const top = (screen.height - height) / 2;
  previewWindow = window.open('', '_blank', `width=${width},height=${height},left=${left},top=${top},scrollbars=yes`);
  previewWindow.document.write(`
    <html>
      <head>
        <title>Live Caption Preview - ${currentData.title}</title>
        <style>
          body { margin: 0; font-family: monospace; }
          .content { padding: 20px; line-height: 1.6; }
        </style>
      </head>
      <body class="content">
        <div>Loading...</div>
      </body>
    </html>
  `);

  // Initial setup
  setupPreviewWindow(currentData);
});

summarizeBtn.addEventListener('click', async () => {
  console.log('🎯 MAIN POPUP: Summarize button clicked');
  if (!currentData || currentData.captions.length === 0) return;

  // Check if we have an API key configured
  const provider = aiProviderSelect.value;
  const hasApiKey = provider === 'claude' ? claudeApiKeyInput.value.trim() : groqApiKeyInput.value.trim();

  if (!hasApiKey) {
    alert(`Please configure your ${provider === 'claude' ? 'Claude' : 'Groq'} API key in the settings first.`);
    return;
  }

  summarizeBtn.disabled = true;
  summarizeBtn.textContent = '📝 Summarizing...';

  try {
    // Get the cleaned text
    const finalText = cleanCaptions(currentData.captions);

    if (finalText.split(' ').length < 50) {
      alert('Not enough content to summarize. Capture more captions first.');
      summarizeBtn.disabled = false;
      summarizeBtn.textContent = '📝 Summarize';
      return;
    }

    // Generate summary
    const summary = await summarizeWithAI(finalText);

    // Show summary inline
    console.log('📝 Showing summary inline, elements found:', !!summaryContent, !!summarySection);
    summaryContent.textContent = summary;
    summarySection.style.display = 'block';

    summarizeBtn.textContent = '✅ Summarized!';
    setTimeout(() => {
      summarizeBtn.textContent = '📝 Summarize';
      summarizeBtn.disabled = false;
    }, 2000);

  } catch (error) {
    console.error('Error summarizing:', error);
    alert(`Error generating summary: ${error.message}`);
    summarizeBtn.textContent = '❌ Error';
    setTimeout(() => {
      summarizeBtn.textContent = '📝 Summarize';
      summarizeBtn.disabled = false;
    }, 2000);
  }
});

function openSavedCaptionsViewer() {
  // Open saved captions viewer (centered)
  const width = 800;
  const height = 600;
  const left = (screen.width - width) / 2;
  const top = (screen.height - height) / 2;
  const viewerWindow = window.open('', '_blank', `width=${width},height=${height},left=${left},top=${top},scrollbars=yes`);
  viewerWindow.document.write(`
    <html>
      <head>
        <title>Saved Captions - Slurp</title>
        <style>
          body {
            margin: 0;
            font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
            background: #f5f5f5;
          }
          .header {
            background: #ff6b6b;
            color: white;
            padding: 20px;
            text-align: center;
          }
          .logo {
            font-size: 24px;
            font-weight: bold;
          }
          .container {
            max-width: 1000px;
            margin: 0 auto;
            padding: 20px;
          }
          .caption-item {
            background: white;
            margin: 16px 0;
            padding: 20px;
            border-radius: 8px;
            box-shadow: 0 2px 4px rgba(0,0,0,0.1);
          }
          .caption-header {
            display: flex;
            justify-content: space-between;
            align-items: flex-start;
            margin-bottom: 12px;
            gap: 16px;
          }
          .caption-title {
            font-weight: 600;
            font-size: 16px;
            color: #333;
            flex: 1;
            line-height: 1.4;
          }
          .caption-meta {
            font-size: 12px;
            color: #666;
            text-align: right;
            white-space: nowrap;
          }
          .caption-stats {
            display: flex;
            gap: 16px;
            margin: 8px 0;
            font-size: 12px;
            color: #666;
          }
          .caption-text {
            background: #f8f8f8;
            padding: 16px;
            border-radius: 6px;
            border-left: 4px solid #ff6b6b;
            line-height: 1.6;
            margin: 12px 0;
            max-height: 200px;
            overflow-y: auto;
          }
          .caption-actions {
            display: flex;
            gap: 8px;
            margin-top: 12px;
          }
          .action-btn {
            padding: 6px 12px;
            border: none;
            border-radius: 4px;
            cursor: pointer;
            font-size: 12px;
            font-weight: 500;
          }
          .copy-btn {
            background: #4caf50;
            color: white;
          }
          .delete-btn {
            background: #f44336;
            color: white;
          }
          .open-btn {
            background: #2196f3;
            color: white;
          }
          .summarize-btn {
            background: #ff9800;
            color: white;
          }
          .replace-btn {
            background: #9c27b0;
            color: white;
          }
          .no-saves {
            text-align: center;
            color: #666;
            padding: 40px;
          }
          .loading {
            text-align: center;
            padding: 40px;
            color: #666;
          }
          .video-group {
            background: white;
            margin: 20px 0;
            border-radius: 12px;
            box-shadow: 0 4px 8px rgba(0,0,0,0.1);
            overflow: hidden;
          }
          .video-group-header {
            background: linear-gradient(135deg, #ff6b6b, #ff8e8e);
            color: white;
            padding: 20px;
          }
          .video-group-title a {
            color: white !important;
            text-decoration: none;
          }
          .video-group-title a:hover {
            text-decoration: underline;
          }
          .video-group-meta {
            margin-top: 12px;
          }
          .video-group-meta > div {
            color: rgba(255,255,255,0.9);
          }
          .video-group-captions {
            background: #f8f8f8;
          }
          .video-group .caption-item {
            background: white;
            margin: 0;
            border-bottom: 1px solid #eee;
            box-shadow: none;
            border-radius: 0;
          }
          .video-group .caption-item:last-child {
            border-bottom: none;
          }
        </style>
      </head>
      <body>
        <div class="header">
          <div class="logo">🥤 Slurp-E - Saved Captions</div>
        </div>
        <div class="container">
          <div class="loading">Loading saved captions...</div>
        </div>
      </body>
    </html>
  `);

  // Load and display saved captions
  loadSavedCaptions(viewerWindow);
}

viewSavedBtn.addEventListener('click', openSavedCaptionsViewer);
viewSavedBtnStandalone.addEventListener('click', openSavedCaptionsViewer);

// Make loadSavedCaptions globally accessible for viewer window callbacks
window.loadSavedCaptions = loadSavedCaptions;

async function loadSavedCaptions(viewerWindow) {
  try {
    // Check if user is authenticated and canister service is ready
    if (!internetIdentityAuth.isLoggedIn()) {
      const container = viewerWindow.document.querySelector('.container');
      container.innerHTML = `
        <div class="no-saves">
          <h3>Please log in with Internet Identity</h3>
          <p>You need to be authenticated to view your saved captions.</p>
        </div>
      `;
      return;
    }

    // Get all saved captions from ICP canister
    const savedCaptions = await canisterService.getUserCaptions();

    // Add key for compatibility with existing code
    savedCaptions.forEach((caption, index) => {
      caption.key = caption.id;
    });

    // Group by video ID
    const groupedCaptions = {};
    savedCaptions.forEach(caption => {
      if (!groupedCaptions[caption.videoId]) {
        groupedCaptions[caption.videoId] = {
          videoInfo: {
            title: caption.title,
            url: caption.url,
            videoId: caption.videoId
          },
          captions: []
        };
      }
      groupedCaptions[caption.videoId].captions.push(caption);
    });

    // Sort captions within each group by save date (newest first)
    Object.values(groupedCaptions).forEach(group => {
      group.captions.sort((a, b) => new Date(b.savedAt) - new Date(a.savedAt));
    });

    // Sort groups by most recent caption in each group
    const sortedGroups = Object.values(groupedCaptions).sort((a, b) => {
      const latestA = new Date(a.captions[0].savedAt);
      const latestB = new Date(b.captions[0].savedAt);
      return latestB - latestA;
    });

    const container = viewerWindow.document.querySelector('.container');

    if (savedCaptions.length === 0) {
      container.innerHTML = `
        <div class="no-saves">
          <h3>No saved captions yet</h3>
          <p>Start slurping some YouTube videos to see your saved captions here!</p>
        </div>
      `;
      return;
    }

    // Generate HTML for grouped captions
    let globalIndex = 0;
    const captionsHTML = sortedGroups.map(group => {
      const videoInfo = group.videoInfo;
      const totalCaptions = group.captions.length;
      const totalWords = group.captions.reduce((sum, cap) => sum + cap.wordCount, 0);
      const latestDate = new Date(group.captions[0].savedAt).toLocaleString();

      const captionsInGroup = group.captions.map(caption => {
        const savedDate = new Date(caption.savedAt).toLocaleString();
        const aiCleaned = caption.wasAiCleaned ? '✨ AI Cleaned' : '🔧 Manual Clean';
        const currentIndex = globalIndex++;

        return `
          <div class="caption-item" data-key="${caption.key}" data-index="${currentIndex}">
            <div class="caption-header">
              <div class="caption-meta">
                <div>${savedDate}</div>
                <div style="margin-top: 4px;">${aiCleaned}</div>
              </div>
            </div>
            <div class="caption-stats">
              <span>📝 ${caption.wordCount} words</span>
            </div>
            <div class="caption-text">${caption.cleanedText}</div>
            ${caption.summary ? `
              <div class="inline-summary">
                <div style="background: #f0f8ff; border: 1px solid #ddd; border-radius: 8px; padding: 16px; margin-top: 12px; border-left: 4px solid #ff6b6b;">
                  <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px;">
                    <h5 style="margin: 0; color: #333; font-size: 13px;">📝 Summary (saved ${new Date(caption.summarizedAt).toLocaleDateString()})</h5>
                    <div>
                      <button class="copy-summary-btn" style="padding: 4px 8px; background: #4caf50; color: white; border: none; border-radius: 4px; font-size: 10px; cursor: pointer; margin-right: 4px;">📋 Copy</button>
                      <button class="close-summary-btn" style="padding: 4px 8px; background: #999; color: white; border: none; border-radius: 4px; font-size: 10px; cursor: pointer;">✕</button>
                    </div>
                  </div>
                  <div style="font-size: 12px; line-height: 1.4; white-space: pre-wrap; color: #333;">${caption.summary}</div>
                </div>
              </div>
            ` : ''}
            <div class="caption-actions">
              <button class="action-btn copy-btn" data-index="${currentIndex}">📋 Copy</button>
              <button class="action-btn summarize-btn" data-index="${currentIndex}">${caption.summary ? '📝 Re-summarize' : '📝 Summarize'}</button>
              ${caption.summary ? `<button class="action-btn replace-btn" data-index="${currentIndex}">🔄 Replace with Summary</button>` : ''}
              <button class="action-btn delete-btn" data-key="${caption.key}">🗑️ Delete</button>
            </div>
          </div>
        `;
      }).join('');

      return `
        <div class="video-group">
          <div class="video-group-header">
            <div class="video-group-title">
              <a href="${videoInfo.url}" target="_blank" style="color: #ff6b6b; text-decoration: none; font-size: 18px; font-weight: 600;">
                ${videoInfo.title}
              </a>
            </div>
            <div class="video-group-meta">
              <div style="color: #666; font-size: 14px; margin-top: 8px;">
                <span>📹 ${totalCaptions} caption${totalCaptions > 1 ? 's' : ''}</span>
                <span style="margin-left: 16px;">📝 ${totalWords} total words</span>
                <span style="margin-left: 16px;">🕒 Latest: ${latestDate}</span>
              </div>
              <div style="margin-top: 8px;">
                <button class="action-btn open-btn" data-url="${videoInfo.url}" style="background: #2196f3;">🎥 Open Video</button>
                <button class="action-btn video-summarize-btn" data-video-id="${videoInfo.videoId}" style="background: #ff6b6b; margin-left: 8px;">📝 Summarize All</button>
              </div>
            </div>
          </div>
          <div class="video-group-captions">
            ${captionsInGroup}
          </div>
        </div>
      `;
    }).join('');

    container.innerHTML = captionsHTML;

    // Store caption data in viewer window
    viewerWindow.captionData = savedCaptions;

    // Add event listeners directly to the buttons after they're created
    setTimeout(() => {
      // Copy buttons
      viewerWindow.document.querySelectorAll('.copy-btn').forEach(btn => {
        btn.addEventListener('click', async () => {
          const index = btn.getAttribute('data-index');
          const text = savedCaptions[index].cleanedText;

          try {
            // Try modern clipboard API first
            if (viewerWindow.navigator.clipboard) {
              await viewerWindow.navigator.clipboard.writeText(text);
              alert('Text copied to clipboard!');
            } else {
              // Fallback to execCommand
              const textArea = viewerWindow.document.createElement('textarea');
              textArea.value = text;
              textArea.style.position = 'fixed';
              textArea.style.left = '-999999px';
              textArea.style.top = '-999999px';
              viewerWindow.document.body.appendChild(textArea);
              textArea.focus();
              textArea.select();
              const successful = viewerWindow.document.execCommand('copy');
              viewerWindow.document.body.removeChild(textArea);

              if (successful) {
                alert('Text copied to clipboard!');
              } else {
                alert('Failed to copy text');
              }
            }
          } catch (err) {
            console.error('Copy failed:', err);
            alert('Failed to copy text to clipboard');
          }
        });
      });

      // Summarize buttons
      viewerWindow.document.querySelectorAll('.summarize-btn').forEach(btn => {
        btn.addEventListener('click', async () => {
          console.log('🎯 SAVED CAPTIONS: Summarize button clicked');
          const index = btn.getAttribute('data-index');
          const caption = savedCaptions[index];

          // Check if we have an API key configured
          const provider = aiProviderSelect.value;
          const hasApiKey = provider === 'claude' ? claudeApiKeyInput.value.trim() : groqApiKeyInput.value.trim();

          if (!hasApiKey) {
            alert(`Please configure your ${provider === 'claude' ? 'Claude' : 'Groq'} API key in the extension settings first.`);
            return;
          }

          if (caption.cleanedText.split(' ').length < 50) {
            alert('Not enough content to summarize. This caption is too short.');
            return;
          }

          btn.disabled = true;
          btn.textContent = '📝 Summarizing...';

          try {
            // Generate summary
            const summary = await summarizeWithAI(caption.cleanedText);

            // Save summary to the caption data
            caption.summary = summary;
            caption.summarizedAt = new Date().toISOString();

            // Update summary in canister
            await canisterService.updateCaptionSummary(caption.id, summary);

            // Find the caption item and show summary inline
            const captionItem = btn.closest('.caption-item');

            // Check if summary already exists, remove it first
            const existingSummary = captionItem.querySelector('.inline-summary');
            if (existingSummary) {
              existingSummary.remove();
            }

            // Create inline summary element
            const summaryDiv = viewerWindow.document.createElement('div');
            summaryDiv.className = 'inline-summary';
            summaryDiv.innerHTML = `
              <div style="background: #f0f8ff; border: 1px solid #ddd; border-radius: 8px; padding: 16px; margin-top: 12px; border-left: 4px solid #ff6b6b;">
                <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px;">
                  <h5 style="margin: 0; color: #333; font-size: 13px;">📝 Summary</h5>
                  <div>
                    <button class="copy-summary-btn" style="padding: 4px 8px; background: #4caf50; color: white; border: none; border-radius: 4px; font-size: 10px; cursor: pointer; margin-right: 4px;">📋 Copy</button>
                    <button class="close-summary-btn" style="padding: 4px 8px; background: #999; color: white; border: none; border-radius: 4px; font-size: 10px; cursor: pointer;">✕</button>
                  </div>
                </div>
                <div style="font-size: 12px; line-height: 1.4; white-space: pre-wrap; color: #333;">${summary}</div>
              </div>
            `;

            // Insert after the caption text
            const captionText = captionItem.querySelector('.caption-text');
            captionText.parentNode.insertBefore(summaryDiv, captionText.nextSibling);

            // Add event listeners for the inline summary buttons
            const copySummaryBtn = summaryDiv.querySelector('.copy-summary-btn');
            const closeSummaryBtn = summaryDiv.querySelector('.close-summary-btn');

            copySummaryBtn.addEventListener('click', async () => {
              try {
                await viewerWindow.navigator.clipboard.writeText(summary);
                copySummaryBtn.textContent = '✅ Copied!';
                setTimeout(() => {
                  copySummaryBtn.textContent = '📋 Copy';
                }, 2000);
              } catch (err) {
                // Fallback
                const textArea = viewerWindow.document.createElement('textarea');
                textArea.value = summary;
                viewerWindow.document.body.appendChild(textArea);
                textArea.select();
                viewerWindow.document.execCommand('copy');
                viewerWindow.document.body.removeChild(textArea);
                copySummaryBtn.textContent = '✅ Copied!';
                setTimeout(() => {
                  copySummaryBtn.textContent = '📋 Copy';
                }, 2000);
              }
            });

            closeSummaryBtn.addEventListener('click', () => {
              summaryDiv.remove();
            });

            btn.textContent = '✅ Summarized!';
            setTimeout(() => {
              btn.textContent = '📝 Summarize';
              btn.disabled = false;
            }, 2000);

          } catch (error) {
            console.error('Error summarizing:', error);
            alert(`Error generating summary: ${error.message}`);
            btn.textContent = '❌ Error';
            setTimeout(() => {
              btn.textContent = '📝 Summarize';
              btn.disabled = false;
            }, 2000);
          }
        });
      });

      // Open video buttons
      viewerWindow.document.querySelectorAll('.open-btn').forEach(btn => {
        btn.addEventListener('click', () => {
          const url = btn.getAttribute('data-url');
          window.open(url, '_blank');
        });
      });

      // Delete buttons
      viewerWindow.document.querySelectorAll('.delete-btn').forEach(btn => {
        btn.addEventListener('click', async () => {
          const key = btn.getAttribute('data-key');
          if (confirm('Are you sure you want to delete this saved caption?')) {
            try {
              await canisterService.deleteCaption(key);
              loadSavedCaptions(viewerWindow);
            } catch (error) {
              alert(`Failed to delete caption: ${error.message}`);
            }
          }
        });
      });

      // Replace with summary buttons
      viewerWindow.document.querySelectorAll('.replace-btn').forEach(btn => {
        btn.addEventListener('click', async () => {
          const index = btn.getAttribute('data-index');
          const caption = savedCaptions[index];

          if (confirm('Replace the original caption text with the summary? This cannot be undone.')) {
            // Replace cleanedText with summary
            caption.cleanedText = caption.summary;
            caption.wordCount = caption.summary.split(' ').length;
            caption.replacedWithSummary = true;
            caption.replacedAt = new Date().toISOString();

            // Save updated caption
            await chrome.storage.local.set({
              [caption.key]: caption
            });

            // Reload the viewer to show updated content
            loadSavedCaptions(viewerWindow);
          }
        });
      });

      // Pre-existing summary copy/close buttons
      viewerWindow.document.querySelectorAll('.copy-summary-btn').forEach(btn => {
        btn.addEventListener('click', async () => {
          const summaryDiv = btn.closest('.inline-summary');
          const summaryText = summaryDiv.querySelector('div:last-child').textContent;

          try {
            await viewerWindow.navigator.clipboard.writeText(summaryText);
            btn.textContent = '✅ Copied!';
            setTimeout(() => {
              btn.textContent = '📋 Copy';
            }, 2000);
          } catch (err) {
            // Fallback
            const textArea = viewerWindow.document.createElement('textarea');
            textArea.value = summaryText;
            viewerWindow.document.body.appendChild(textArea);
            textArea.select();
            viewerWindow.document.execCommand('copy');
            viewerWindow.document.body.removeChild(textArea);
            btn.textContent = '✅ Copied!';
            setTimeout(() => {
              btn.textContent = '📋 Copy';
            }, 2000);
          }
        });
      });

      viewerWindow.document.querySelectorAll('.close-summary-btn').forEach(btn => {
        btn.addEventListener('click', () => {
          btn.closest('.inline-summary').style.display = 'none';
        });
      });

      // Video-level summarize buttons
      viewerWindow.document.querySelectorAll('.video-summarize-btn').forEach(btn => {
        btn.addEventListener('click', async () => {
          const videoId = btn.getAttribute('data-video-id');
          const videoCaptions = savedCaptions.filter(cap => cap.videoId === videoId);

          // Check if we have an API key configured
          const provider = aiProviderSelect.value;
          const hasApiKey = provider === 'claude' ? claudeApiKeyInput.value.trim() : groqApiKeyInput.value.trim();

          if (!hasApiKey) {
            alert(`Please configure your ${provider === 'claude' ? 'Claude' : 'Groq'} API key in the extension settings first.`);
            return;
          }

          btn.disabled = true;
          btn.textContent = '📝 Summarizing...';

          try {
            let textToSummarize = '';

            // Check if we have individual summaries, use those first
            const withSummaries = videoCaptions.filter(cap => cap.summary);
            if (withSummaries.length > 0) {
              // Use existing summaries
              textToSummarize = withSummaries.map(cap => cap.summary).join('\n\n');
            } else {
              // Use original caption texts
              textToSummarize = videoCaptions.map(cap => cap.cleanedText).join('\n\n');
            }

            if (textToSummarize.split(' ').length < 100) {
              alert('Not enough content to create a video summary.');
              btn.disabled = false;
              btn.textContent = '📝 Summarize All';
              return;
            }

            // Generate ultimate summary
            const ultimateSummary = await summarizeWithAI(`Create an ultimate summary of this video content:\n\n${textToSummarize}`);

            // Show ultimate summary inline in the video header
            const videoGroup = btn.closest('.video-group');
            let existingUltimateSummary = videoGroup.querySelector('.video-ultimate-summary');
            if (existingUltimateSummary) {
              existingUltimateSummary.remove();
            }

            const ultimateSummaryDiv = viewerWindow.document.createElement('div');
            ultimateSummaryDiv.className = 'video-ultimate-summary';
            ultimateSummaryDiv.innerHTML = `
              <div style="background: #fff3e0; border: 2px solid #ff9800; border-radius: 12px; padding: 20px; margin: 16px;">
                <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 12px;">
                  <h4 style="margin: 0; color: #333; font-size: 16px;">🎯 Ultimate Video Summary</h4>
                  <div>
                    <button class="copy-ultimate-btn" style="padding: 6px 12px; background: #4caf50; color: white; border: none; border-radius: 6px; font-size: 12px; cursor: pointer; margin-right: 8px;">📋 Copy</button>
                    <button class="close-ultimate-btn" style="padding: 6px 12px; background: #999; color: white; border: none; border-radius: 6px; font-size: 12px; cursor: pointer;">✕</button>
                  </div>
                </div>
                <div style="font-size: 14px; line-height: 1.5; white-space: pre-wrap; color: #333;">${ultimateSummary}</div>
                <div style="margin-top: 12px; font-size: 11px; color: #666; font-style: italic;">
                  ${withSummaries.length > 0 ? `Based on ${withSummaries.length} individual summaries` : `Based on ${videoCaptions.length} caption(s)`}
                </div>
              </div>
            `;

            // Insert after video header
            const videoHeader = videoGroup.querySelector('.video-group-header');
            videoHeader.parentNode.insertBefore(ultimateSummaryDiv, videoHeader.nextSibling);

            // Add event listeners for ultimate summary buttons
            const copyUltimateBtn = ultimateSummaryDiv.querySelector('.copy-ultimate-btn');
            const closeUltimateBtn = ultimateSummaryDiv.querySelector('.close-ultimate-btn');

            copyUltimateBtn.addEventListener('click', async () => {
              try {
                await viewerWindow.navigator.clipboard.writeText(ultimateSummary);
                copyUltimateBtn.textContent = '✅ Copied!';
                setTimeout(() => {
                  copyUltimateBtn.textContent = '📋 Copy';
                }, 2000);
              } catch (err) {
                // Fallback
                const textArea = viewerWindow.document.createElement('textarea');
                textArea.value = ultimateSummary;
                viewerWindow.document.body.appendChild(textArea);
                textArea.select();
                viewerWindow.document.execCommand('copy');
                viewerWindow.document.body.removeChild(textArea);
                copyUltimateBtn.textContent = '✅ Copied!';
                setTimeout(() => {
                  copyUltimateBtn.textContent = '📋 Copy';
                }, 2000);
              }
            });

            closeUltimateBtn.addEventListener('click', () => {
              ultimateSummaryDiv.remove();
            });

            btn.textContent = '✅ Summarized!';
            setTimeout(() => {
              btn.textContent = '📝 Summarize All';
              btn.disabled = false;
            }, 2000);

          } catch (error) {
            console.error('Error creating video summary:', error);
            alert(`Error generating video summary: ${error.message}`);
            btn.textContent = '❌ Error';
            setTimeout(() => {
              btn.textContent = '📝 Summarize All';
              btn.disabled = false;
            }, 2000);
          }
        });
      });
    }, 100);

  } catch (error) {
    console.error('Error loading saved captions:', error);
    const container = viewerWindow.document.querySelector('.container');
    container.innerHTML = `
      <div class="no-saves">
        <h3>Error loading saved captions</h3>
        <p>There was an error retrieving your saved captions. Please try again.</p>
      </div>
    `;
  }
}

// Provider switching logic
function updateProviderSettings() {
  const provider = aiProviderSelect.value;
  if (provider === 'claude') {
    claudeSettings.style.display = 'block';
    groqSettings.style.display = 'none';
  } else if (provider === 'groq') {
    claudeSettings.style.display = 'none';
    groqSettings.style.display = 'block';
  }
}

// Load saved settings
chrome.storage.sync.get(['autoCleanAI', 'aiProvider', 'claudeApiKey', 'groqApiKey', 'debugLogs', 'hideCaptions'], (result) => {
  autoCleanCheckbox.checked = result.autoCleanAI || false;
  aiProviderSelect.value = result.aiProvider || 'claude';
  claudeApiKeyInput.value = result.claudeApiKey || '';
  groqApiKeyInput.value = result.groqApiKey || '';
  debugLogsCheckbox.checked = result.debugLogs || false;
  hideCaptionsCheckbox.checked = result.hideCaptions || false;
  updateProviderSettings();
});

// Save settings when changed
autoCleanCheckbox.addEventListener('change', () => {
  chrome.storage.sync.set({ autoCleanAI: autoCleanCheckbox.checked });
});

aiProviderSelect.addEventListener('change', () => {
  chrome.storage.sync.set({ aiProvider: aiProviderSelect.value });
  updateProviderSettings();
});

claudeApiKeyInput.addEventListener('input', () => {
  chrome.storage.sync.set({ claudeApiKey: claudeApiKeyInput.value });
});

groqApiKeyInput.addEventListener('input', () => {
  chrome.storage.sync.set({ groqApiKey: groqApiKeyInput.value });
});

debugLogsCheckbox.addEventListener('change', () => {
  chrome.storage.sync.set({ debugLogs: debugLogsCheckbox.checked });
});

hideCaptionsCheckbox.addEventListener('change', () => {
  chrome.storage.sync.set({ hideCaptions: hideCaptionsCheckbox.checked });

  // Send message to content script to toggle caption visibility
  chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
    if (tabs[0]) {
      chrome.tabs.sendMessage(tabs[0].id, {
        type: 'TOGGLE_CAPTIONS',
        hide: hideCaptionsCheckbox.checked
      });
    }
  });
});

clearBtn.addEventListener('click', () => {
  // If not recording and has captions, offer to resume recording
  if (currentData && !currentData.isRecording && currentData.captions.length > 0) {
    if (confirm('Resume recording new captions? (This will keep existing captions)')) {
      chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
        if (tabs[0]) {
          chrome.tabs.sendMessage(tabs[0].id, { type: 'RESUME_RECORDING' }, () => {
            getCurrentTabData();
          });
        }
      });
    }
  } else {
    // Normal clear behavior
    if (!confirm('Clear captured captions for this video?')) return;

    chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
      if (tabs[0]) {
        chrome.tabs.sendMessage(tabs[0].id, { type: 'CLEAR_CURRENT' }, () => {
          getCurrentTabData();
        });
      }
    });
  }
});

// Listen for updates from content script
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (request.type === 'CAPTION_UPDATE') {
    updateUI(request.data);
  }
});

// Summary section event listeners
copySummaryBtn.addEventListener('click', async () => {
  const summaryText = summaryContent.textContent;

  try {
    if (navigator.clipboard) {
      await navigator.clipboard.writeText(summaryText);
      copySummaryBtn.textContent = '✅ Copied!';
    } else {
      // Fallback
      const textArea = document.createElement('textarea');
      textArea.value = summaryText;
      document.body.appendChild(textArea);
      textArea.select();
      document.execCommand('copy');
      document.body.removeChild(textArea);
      copySummaryBtn.textContent = '✅ Copied!';
    }

    setTimeout(() => {
      copySummaryBtn.textContent = '📋 Copy';
    }, 2000);
  } catch (err) {
    console.error('Copy failed:', err);
    alert('Failed to copy summary to clipboard');
  }
});

closeSummaryBtn.addEventListener('click', () => {
  summarySection.style.display = 'none';
  summaryContent.textContent = '';
});

// Internet Identity initialization and functions
async function initInternetIdentity() {
  try {
    const isAuthenticated = await internetIdentityAuth.init();
    isInternetIdentityReady = true;
    updateAuthUI(isAuthenticated);
  } catch (error) {
    console.error('Failed to initialize Internet Identity:', error);
    updateAuthUI(false);
  }
}

function updateAuthUI(isAuthenticated) {
  if (isAuthenticated) {
    const principal = internetIdentityAuth.getPrincipal();
    loginBtn.style.display = 'none';
    logoutBtn.style.display = 'block';
    userInfo.style.display = 'block';
    principalSpan.textContent = principal ? principal.substring(0, 20) + '...' : 'Unknown';

    // Update the slurp button to show authenticated state
    slurpBtn.textContent = '🧠 Slurp-E to ICP (Authenticated)';
  } else {
    loginBtn.style.display = 'block';
    logoutBtn.style.display = 'none';
    userInfo.style.display = 'none';

    // Update the slurp button to show not authenticated state
    slurpBtn.textContent = '🧠 Slurp-E to ICP (Login Required)';
  }
}

// Login button event listener
loginBtn.addEventListener('click', async () => {
  if (!isInternetIdentityReady) {
    alert('Internet Identity is not ready. Please try again.');
    return;
  }

  loginBtn.disabled = true;
  loginBtn.textContent = 'Logging in...';

  try {
    await internetIdentityAuth.login();
    updateAuthUI(true);
  } catch (error) {
    console.error('Login failed:', error);

    let errorMessage = 'Login failed. ';
    if (error.message && error.message.includes('Connection closed')) {
      errorMessage += 'Connection to Internet Identity failed. This might be due to popup blocking or network issues.';
    } else {
      errorMessage += `Error: ${error.message || 'Unknown error'}`;
    }

    alert(errorMessage);
  } finally {
    loginBtn.disabled = false;
    loginBtn.textContent = '🔐 Login with Internet Identity';
  }
});

// Logout button event listener
logoutBtn.addEventListener('click', async () => {
  logoutBtn.disabled = true;
  logoutBtn.textContent = 'Logging out...';

  try {
    await internetIdentityAuth.logout();
    updateAuthUI(false);
  } catch (error) {
    console.error('Logout failed:', error);
  } finally {
    logoutBtn.disabled = false;
    logoutBtn.textContent = '🚪 Logout';
  }
});

// Update slurp function to require authentication
async function requireAuthentication() {
  if (!internetIdentityAuth.isLoggedIn()) {
    if (confirm('You need to login with Internet Identity to save to ICP. Would you like to login now?')) {
      try {
        await internetIdentityAuth.login();
        updateAuthUI(true);
        return true;
      } catch (error) {
        alert('Login failed. Cannot save to ICP without authentication.');
        return false;
      }
    }
    return false;
  }
  return true;
}

// Initialize
initInternetIdentity();
getCurrentTabData();

// Refresh data every few seconds
setInterval(getCurrentTabData, 3000);