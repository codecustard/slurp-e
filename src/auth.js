import { AuthClient } from '@dfinity/auth-client';
import canisterService from './canister.js';

// Configuration for local development
const isDevelopment = process.env.NODE_ENV !== 'production';
const LOCAL_II_URL = 'http://rdmx6-jaaaa-aaaaa-aaadq-cai.localhost:4943';
const PROD_II_URL = 'https://identity.ic0.app';

class InternetIdentityAuth {
  constructor() {
    this.authClient = null;
    this.identity = null;
    this.isAuthenticated = false;
  }

  async init() {
    try {
      this.authClient = await AuthClient.create({
        idleOptions: {
          disableIdle: true,
          disableDefaultIdleCallback: true
        }
      });
      this.isAuthenticated = await this.authClient.isAuthenticated();

      if (this.isAuthenticated) {
        this.identity = this.authClient.getIdentity();
        console.log('User already authenticated with Internet Identity');

        // Initialize canister service with the authenticated identity
        await canisterService.init(this.identity);
      }

      return this.isAuthenticated;
    } catch (error) {
      console.error('Failed to initialize Internet Identity:', error);
      return false;
    }
  }

  async login() {
    if (!this.authClient) {
      await this.init();
    }

    return new Promise((resolve, reject) => {
      const identityProvider = isDevelopment ? LOCAL_II_URL : PROD_II_URL;
      console.log('Using Identity Provider:', identityProvider);

      this.authClient.login({
        identityProvider: identityProvider,
        maxTimeToLive: BigInt(7 * 24 * 60 * 60 * 1000 * 1000 * 1000), // 7 days in nanoseconds
        windowOpenerFeatures: "width=525,height=525",
        onSuccess: async () => {
          this.isAuthenticated = true;
          this.identity = this.authClient.getIdentity();
          console.log('Internet Identity login successful');

          // Initialize canister service with the authenticated identity
          await canisterService.init(this.identity);

          resolve(this.identity);
        },
        onError: (error) => {
          console.error('Internet Identity login failed:', error);
          reject(error);
        }
      });
    });
  }

  async logout() {
    if (this.authClient) {
      await this.authClient.logout();
      this.isAuthenticated = false;
      this.identity = null;
      console.log('Logged out from Internet Identity');
    }
  }

  getPrincipal() {
    if (this.identity) {
      return this.identity.getPrincipal().toString();
    }
    return null;
  }

  getIdentity() {
    return this.identity;
  }

  isLoggedIn() {
    return this.isAuthenticated;
  }
}

// Create a singleton instance
const internetIdentityAuth = new InternetIdentityAuth();

export default internetIdentityAuth;