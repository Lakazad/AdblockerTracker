/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import express from 'express';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import { HitsDatabase } from './src/server/db.js';

async function startServer() {
  const app = express();
  const PORT = 3000;
  const db = HitsDatabase.getInstance();

  // Parse JSON and text bodies
  app.use(express.json());
  app.use(express.text({ type: ['text/plain', 'text/*', '*/*'] }));

  // Set up custom permissive CORS headers manually to support remote beacons and dynamic script loading
  app.use((req, res, next) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, DELETE, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, x-requested-with');
    
    // Handle OPTIONS preflight requests
    if (req.method === 'OPTIONS') {
      res.sendStatus(200);
    } else {
      next();
    }
  });

  // Serve the tracking script
  app.get('/tracker.js', (req, res) => {
    // Determine the base URL dynamically based on environment or host header
    const protocol = req.headers['x-forwarded-proto'] || req.protocol;
    const host = req.get('host');
    const appUrl = process.env.APP_URL || `${protocol}://${host}`;

    res.setHeader('Content-Type', 'application/javascript');
    res.setHeader('Cache-Control', 'private, no-cache, no-store, must-revalidate');

    // The tracker script checks for adblockers via DOM baiting and fetch baiting
    const scriptCode = `(function() {
      // Avoid tracking double page views
      if (window.__adblockTrackerLoaded) return;
      window.__adblockTrackerLoaded = true;

      // Extract tracking code from script tag or fallback to global
      const currentScript = document.currentScript || document.querySelector('script[data-code]');
      const trackingCode = currentScript ? currentScript.getAttribute('data-code') : null;

      if (!trackingCode) {
        console.warn('[Adblock Tracker] Missing data-code attribute on the script tag.');
        return;
      }

      function detectAdblocker() {
        return new Promise((resolve) => {
          var bait = document.createElement('div');
          bait.innerHTML = '&nbsp;';
          bait.className = 'ad-banner adsbox ad-placement pub_300x250 pub_728x90 text-ad';
          bait.id = 'adsbox';
          bait.style.position = 'fixed';
          bait.style.top = '0';
          bait.style.left = '0';
          bait.style.width = '1px';
          bait.style.height = '1px';
          bait.style.opacity = '0.01';
          bait.style.pointerEvents = 'none';
          bait.style.zIndex = '-9999';
          document.body.appendChild(bait);

          var checks = 0;
          var maxChecks = 6;
          var timer = setInterval(function() {
            checks++;
            var blocked = false;
            if (!document.body.contains(bait)) {
              blocked = true;
            } else {
              var style = window.getComputedStyle(bait);
              if (bait.offsetHeight === 0 || bait.clientHeight === 0 || style.display === 'none' || style.visibility === 'hidden') {
                blocked = true;
              }
            }

            if (blocked || checks >= maxChecks) {
              clearInterval(timer);
              if (document.body.contains(bait)) document.body.removeChild(bait);
              
              const nav = navigator as any;
              if (!blocked && nav.brave && nav.brave.isBrave) {
                nav.brave.isBrave().then(function(isBrave: boolean) {
                  resolve(isBrave);
                }).catch(function() { resolve(false); });
                return;
              }
              resolve(blocked);
            }
          }, 50);
        });
      }

      function sendBeacon() {
        var query = [
          'code=' + encodeURIComponent(trackingCode || ''),
          'url=' + encodeURIComponent(window.location.href),
          'title=' + encodeURIComponent(document.title || ''),
          'referrer=' + encodeURIComponent(document.referrer || ''),
          'screen=' + encodeURIComponent(window.screen ? (window.screen.width + 'x' + window.screen.height) : 'unknown'),
          'cb=' + new Date().getTime() // cache buster
        ].join('&');

        var pixel = new Image();
        pixel.src = '${appUrl}/api/beacon?' + query;
      }

      function init() {
        detectAdblocker().then((isBlocked) => {
          if (isBlocked) {
            console.log('[AdblockTracker] Adblock detected. Beacon sent.');
            sendBeacon();
          } else {
            console.log('[AdblockTracker] No adblock detected. Beacon skipped.');
          }
        });
      }

      // Run detection when page is interactive/loaded
      if (document.readyState === 'complete' || document.readyState === 'interactive') {
        init();
      } else {
        window.addEventListener('DOMContentLoaded', init);
      }
    })();`;

    res.send(scriptCode);
  });

  // API Route: Register a new code
  app.post('/api/register-code', (req, res) => {
    const { websiteName, code } = req.body;
    
    // Generate a secure, unique tracking code if none is provided
    let finalCode = code?.trim().toUpperCase();
    if (!finalCode) {
      const randStr = Math.random().toString(36).substring(2, 8).toUpperCase();
      finalCode = `ADB-${randStr}`;
    }

    // Ensure safe text
    const cleanWebsite = websiteName?.trim() || 'My Website';

    const registered = db.registerCode(finalCode, cleanWebsite);
    res.status(201).json(registered);
  });

  // API Route: Delete tracking code and hits (Data privacy right to be forgotten)
  app.delete('/api/analytics/:code', (req, res) => {
    const { code } = req.params;
    if (!code) {
      res.status(400).json({ error: 'Code is required' });
      return;
    }

    const cleanedCode = code.trim().toUpperCase();
    const deleted = db.deleteCodeAndHits(cleanedCode);
    if (deleted) {
      res.json({ success: true, message: 'All analytics and the tracking code have been deleted.' });
    } else {
      res.status(404).json({ error: 'Tracking code not found.' });
    }
  });

  // API Route: Retrieve analytics statistics
  app.get('/api/analytics/:code', (req, res) => {
    const { code } = req.params;
    if (!code) {
      res.status(400).json({ error: 'Code is required' });
      return;
    }

    const cleanedCode = code.trim().toUpperCase();
    const stats = db.getStats(cleanedCode);
    if (!stats.exists) {
      res.status(404).json({ error: 'Tracking code not registered.', exists: false });
    } else {
      res.json(stats);
    }
  });

  // API Route: Track hit beacon
  app.all('/api/beacon', (req, res) => {
    let bodyData = req.body;
    if (typeof bodyData === 'string') {
      try {
        bodyData = JSON.parse(bodyData);
      } catch (e) {
        // Silently ignore parse errors for text payloads to allow graceful fallback
      }
    }
    
    // Support GET requests where payloads might be encoded in query parameters if a redirect stripped the body
    const code = bodyData?.code || req.query.code;
    const url = bodyData?.url || req.query.url;
    const title = bodyData?.title || req.query.title;
    const referrer = bodyData?.referrer || req.query.referrer;
    const screen = bodyData?.screen || req.query.screen;
    
    if (!code) {
      res.status(400).json({ error: 'Tracking code is required' });
      return;
    }

    const cleanedCode = code.trim().toUpperCase();
    const uAgent = req.headers['user-agent'] || 'unknown';

    // Save page hit
    const hit = db.addHit({
      code: cleanedCode,
      url: url || '',
      title: title || '',
      referrer: referrer || '',
      userAgent: uAgent,
      screen: screen || 'unknown'
    });

    // Return a 1x1 transparent GIF
    const pixel = Buffer.from('R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7', 'base64');
    res.writeHead(200, {
      'Content-Type': 'image/gif',
      'Content-Length': pixel.length,
      'Cache-Control': 'no-store, no-cache, must-revalidate, private',
    });
    res.end(pixel);
  });

  // Vite Integration (Dev vs Prod mode)
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server starting on port ${PORT}...`);
  });
}

startServer().catch((err) => {
  console.error('Failed to launch application server:', err);
});
