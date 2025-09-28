import { Actor, HttpAgent } from '@dfinity/agent';
import { idlFactory } from './declarations/slurp_backend/slurp_backend.did.js';

// Configuration
const isDevelopment = process.env.NODE_ENV !== 'production';
const LOCAL_CANISTER_ID = 'uxrrr-q7777-77774-qaaaq-cai'; // Your local canister ID
const LOCAL_HOST = 'http://127.0.0.1:4943';

class CanisterService {
  constructor() {
    this.actor = null;
    this.agent = null;
  }

  async init(identity = null) {
    try {
      // Create agent
      this.agent = new HttpAgent({
        host: isDevelopment ? LOCAL_HOST : 'https://ic0.app',
        identity: identity
      });

      // Fetch root key for local development
      if (isDevelopment) {
        await this.agent.fetchRootKey();
      }

      // Create actor
      const canisterId = isDevelopment ? LOCAL_CANISTER_ID : 'your-production-canister-id';

      this.actor = Actor.createActor(idlFactory, {
        agent: this.agent,
        canisterId: canisterId,
      });

      console.log('Canister service initialized', { isDevelopment, canisterId });
      return true;
    } catch (error) {
      console.error('Failed to initialize canister service:', error);
      return false;
    }
  }

  async saveCaption(captionData) {
    if (!this.actor) {
      throw new Error('Canister service not initialized');
    }

    try {
      const request = {
        videoId: captionData.videoId,
        title: captionData.title,
        url: captionData.url,
        cleanedText: captionData.cleanedText,
        wordCount: BigInt(captionData.wordCount),
        wasAiCleaned: captionData.wasAiCleaned,
        summary: captionData.summary ? [captionData.summary] : [],
      };

      const result = await this.actor.saveCaption(request);

      if ('ok' in result) {
        console.log('Caption saved successfully:', result.ok);
        return { success: true, id: result.ok };
      } else {
        throw new Error(result.err);
      }
    } catch (error) {
      console.error('Failed to save caption:', error);
      throw error;
    }
  }

  async getUserCaptions() {
    if (!this.actor) {
      throw new Error('Canister service not initialized');
    }

    try {
      const captions = await this.actor.getUserCaptions();

      // Convert BigInt values to regular numbers for frontend use
      // Note: IC timestamps are in nanoseconds, JS needs milliseconds
      const processedCaptions = captions.map(caption => ({
        ...caption,
        wordCount: Number(caption.wordCount),
        savedAt: Number(caption.savedAt) / 1_000_000, // Convert nanoseconds to milliseconds
        summarizedAt: caption.summarizedAt ? [Number(caption.summarizedAt[0]) / 1_000_000] : [],
      }));

      console.log('Retrieved user captions:', processedCaptions.length);
      return processedCaptions;
    } catch (error) {
      console.error('Failed to get user captions:', error);
      throw error;
    }
  }

  async deleteCaption(captionId) {
    if (!this.actor) {
      throw new Error('Canister service not initialized');
    }

    try {
      const result = await this.actor.deleteCaption(captionId);

      if ('ok' in result) {
        console.log('Caption deleted successfully');
        return { success: true };
      } else {
        throw new Error(result.err);
      }
    } catch (error) {
      console.error('Failed to delete caption:', error);
      throw error;
    }
  }

  async updateCaptionSummary(captionId, summary) {
    if (!this.actor) {
      throw new Error('Canister service not initialized');
    }

    try {
      const result = await this.actor.updateCaptionSummary(captionId, summary);

      if ('ok' in result) {
        console.log('Caption summary updated successfully');
        return { success: true };
      } else {
        throw new Error(result.err);
      }
    } catch (error) {
      console.error('Failed to update caption summary:', error);
      throw error;
    }
  }

  async whoami() {
    if (!this.actor) {
      throw new Error('Canister service not initialized');
    }

    try {
      const principal = await this.actor.whoami();
      return principal.toString();
    } catch (error) {
      console.error('Failed to get principal:', error);
      throw error;
    }
  }
}

// Create singleton instance
const canisterService = new CanisterService();

export default canisterService;