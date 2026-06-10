/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  Globe, 
  Code, 
  Trash2, 
  Plus, 
  Copy, 
  Check, 
  Play, 
  Clock, 
  Activity, 
  RefreshCw, 
  Monitor, 
  Search, 
  HelpCircle,
  Eye,
  AlertTriangle,
  ArrowRight,
  ShieldCheck,
  Server
} from 'lucide-react';
import { TrackingHit, AnalyticsStats } from './types.js';

const getInlineScriptCode = (code: string, baseUrl: string) => {
  return `<!-- Adblocker Analytics (Inline) -->
<script>
(function(code, targetUrl) {
  if (window.__adblockTrackerLoaded) return;
  window.__adblockTrackerLoaded = true;

  function detect() {
    return new Promise(function(resolve) {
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
          
          if (!blocked && navigator.brave && navigator.brave.isBrave) {
            navigator.brave.isBrave().then(function(isBrave) {
              resolve(isBrave);
            }).catch(function() { resolve(false); });
            return;
          }
          resolve(blocked);
        }
      }, 50);
    });
  }

  function send() {
    var query = [
      'code=' + encodeURIComponent(code),
      'url=' + encodeURIComponent(window.location.href),
      'title=' + encodeURIComponent(document.title || ''),
      'referrer=' + encodeURIComponent(document.referrer || ''),
      'screen=' + encodeURIComponent(window.screen ? (window.screen.width + 'x' + window.screen.height) : 'unknown'),
      'cb=' + new Date().getTime() // cache buster
    ].join('&');
    var pixel = new Image();
    pixel.src = targetUrl + '?' + query;
  }

  function init() {
    detect().then(function(isBlocked) {
      if (isBlocked) {
        console.log('[AdblockTracker] Adblock detected. Beacon sent.');
        send();
      } else {
        console.log('[AdblockTracker] No adblock detected. Beacon skipped.');
      }
    });
  }

  if (document.readyState === 'complete' || document.readyState === 'interactive') init();
  else window.addEventListener('DOMContentLoaded', init);
})('${code}', '${baseUrl}/api/beacon');
</script>`;
};

export default function App() {
  // Session / Tracking Code State
  const [activeCode, setActiveCode] = useState<string>(() => {
    return localStorage.getItem('ab_tracker_code') || '';
  });
  const [websiteName, setWebsiteName] = useState('');
  const [customInputCode, setCustomInputCode] = useState('');
  const [stats, setStats] = useState<AnalyticsStats | null>(null);
  
  // UI Helpers
  const [loading, setLoading] = useState(false);
  const [statsLoading, setStatsLoading] = useState(false);
  const [activeTab, setActiveTab] = useState<'overview' | 'pages' | 'referrers' | 'logs'>('overview');
  const [copied, setCopied] = useState(false);
  const [simulating, setSimulating] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' } | null>(null);
  const [isLive, setIsLive] = useState(true);

  // Auto-polling interval reference
  const pollingRef = useRef<NodeJS.Timeout | null>(null);

  // Resolve application base URL
  const appBaseUrl = window.location.origin;

  // Set up toast manager helper
  const showToast = (message: string, type: 'success' | 'error' = 'success') => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 3000);
  };

  // Keep code stored in client localStorage for convenience
  useEffect(() => {
    if (activeCode) {
      localStorage.setItem('ab_tracker_code', activeCode);
      fetchStats(activeCode, true);
    } else {
      localStorage.removeItem('ab_tracker_code');
      setStats(null);
    }
  }, [activeCode]);

  // Live polling for count updates
  useEffect(() => {
    if (activeCode && isLive) {
      // Fetch stats immediately, then every 4 seconds for immediate live reaction
      pollingRef.current = setInterval(() => {
        fetchStats(activeCode, false);
      }, 4000);
    } else {
      if (pollingRef.current) {
        clearInterval(pollingRef.current);
      }
    }

    return () => {
      if (pollingRef.current) {
        clearInterval(pollingRef.current);
      }
    };
  }, [activeCode, isLive]);

  // Retrieve statistics from API
  const fetchStats = async (code: string, showIndicator = false) => {
    if (showIndicator) {
      setStatsLoading(true);
    }
    try {
      const res = await fetch(`${appBaseUrl}/api/analytics/${code}`);
      if (!res.ok) {
        if (res.status === 404) {
          // Code does not exist anymore
          setActiveCode('');
          showToast('Tracking code not found or deleted.', 'error');
        } else {
          throw new Error('API server returned error');
        }
      } else {
        const data = await res.json();
        setStats(data);
      }
    } catch (err) {
      console.error('Error loading statistics:', err);
    } finally {
      if (showIndicator) {
        setStatsLoading(false);
      }
    }
  };

  // Register a new tracking code
  const handleRegisterCode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!websiteName.trim()) {
      showToast('Please enter a website name.', 'error');
      return;
    }

    setLoading(true);
    try {
      const res = await fetch(`${appBaseUrl}/api/register-code`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          websiteName: websiteName.trim(),
          code: customInputCode.trim() ? customInputCode.trim().toUpperCase() : undefined
        })
      });

      if (!res.ok) {
        throw new Error('Failed to create code');
      }

      const data = await res.json();
      setActiveCode(data.code);
      setWebsiteName('');
      setCustomInputCode('');
      showToast('Successfully registered website tracking profile!');
    } catch (err) {
      showToast('Could not register tracking code.', 'error');
    } finally {
      setLoading(false);
    }
  };

  // Use pre-existing tracking code
  const handleAccessCode = async (e: React.FormEvent) => {
    e.preventDefault();
    const queryCode = customInputCode.trim().toUpperCase();
    if (!queryCode) {
      showToast('Please provide a valid tracking code.', 'error');
      return;
    }

    setLoading(true);
    try {
      const res = await fetch(`${appBaseUrl}/api/analytics/${queryCode}`);
      if (!res.ok) {
        if (res.status === 404) {
          showToast('Tracking code does not exist.', 'error');
        } else {
          throw new Error('Connection failed');
        }
      } else {
        setActiveCode(queryCode);
        setCustomInputCode('');
        showToast('Dashboard workspace loaded!');
      }
    } catch (err) {
      showToast('Connection to server failed. Please try again.', 'error');
    } finally {
      setLoading(false);
    }
  };

  // Copy embed snippet to clipboard
  const handleCopyToClipboard = () => {
    const embedCode = getInlineScriptCode(activeCode, appBaseUrl);
    navigator.clipboard.writeText(embedCode)
      .then(() => {
        setCopied(true);
        showToast('Tracking script copied to clipboard!');
        setTimeout(() => setCopied(false), 2000);
      })
      .catch(() => {
        showToast('Failed to copy to clipboard.', 'error');
      });
  };

  // Purely browser-based mock hit simulation to make testing incredibly fun and real-time
  const handleSimulateHit = async () => {
    if (!activeCode) return;
    setSimulating(true);
    try {
      const query = new URLSearchParams({
        code: activeCode,
        url: `${appBaseUrl}/mock-publisher-page/sub-folder/article-1`,
        title: 'Mock Article: Why Adblockers are awesome',
        referrer: 'https://news.ycombinator.com/',
        screen: `${window.screen.width}x${window.screen.height}`
      }).toString();

      const res = await fetch(`${appBaseUrl}/api/beacon?${query}`, {
        method: 'GET'
      });

      if (res.ok) {
        showToast('Simulated adblocker hit beacon fired!');
        // Instantly fetch stats to reflect change
        fetchStats(activeCode, false);
      } else {
        showToast('Failed to register mock hit.', 'error');
      }
    } catch (err) {
      showToast('Error sending mock beacon.', 'error');
    } finally {
      setSimulating(false);
    }
  };

  // Purge code and trackings
  const handleDeleteCode = async () => {
    if (!activeCode) return;
    setDeleting(true);
    try {
      const res = await fetch(`${appBaseUrl}/api/analytics/${activeCode}`, {
        method: 'DELETE'
      });

      if (res.ok) {
        showToast('Your tracking configuration and all hits were permanently deleted.', 'success');
        setActiveCode('');
        setStats(null);
        setShowDeleteConfirm(false);
      } else {
        showToast('Failed to delete configurations.', 'error');
      }
    } catch (err) {
      showToast('Communication error with purger server.', 'error');
    } finally {
      setDeleting(false);
    }
  };

  // Parse User Agent string into readable human-friendly OS/Browser definitions
  const parseUA = (uaString: string) => {
    if (!uaString || uaString === 'unknown') return 'Unknown Device';
    const ua = uaString.toLowerCase();
    
    let browser = 'Unknown Browser';
    if (ua.includes('firefox')) browser = 'Firefox';
    else if (ua.includes('chrome') && !ua.includes('edge')) browser = 'Chrome';
    else if (ua.includes('safari') && !ua.includes('chrome')) browser = 'Safari';
    else if (ua.includes('edge')) browser = 'Edge';
    else if (ua.includes('opera') || ua.includes('opr')) browser = 'Opera';

    let os = 'Unknown OS';
    if (ua.includes('windows')) os = 'Windows';
    else if (ua.includes('macintosh') || ua.includes('mac os')) os = 'macOS';
    else if (ua.includes('iphone') || ua.includes('ipad')) os = 'iOS';
    else if (ua.includes('android')) os = 'Android';
    else if (ua.includes('linux')) os = 'Linux';

    return `${browser} on ${os}`;
  };

  // Process data for rendering custom responsive canvas charts
  const getDailyChartData = () => {
    if (!stats) return [];
    
    // Last 7 days helper list
    const days = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      const isoStr = d.toISOString().split('T')[0];
      days.push(isoStr);
    }

    return days.map(day => {
      const parts = day.split('-');
      const label = `${parts[1]}/${parts[2]}`; // MM/DD
      return {
        date: day,
        label,
        count: stats.hitsByDay[day] || 0
      };
    });
  };

  const cData = getDailyChartData();
  const maxHitCount = Math.max(...cData.map(d => d.count), 5); // Fallback scale of 5

  return (
    <div className="relative min-h-screen font-sans bg-slate-50 text-slate-900 selection:bg-slate-900 selection:text-white pb-16">
      
      {/* Toast Alert Portal */}
      <AnimatePresence>
        {toast && (
          <motion.div
            initial={{ opacity: 0, y: -20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -20 }}
            className="fixed top-5 left-1/2 -translate-x-1/2 z-50 flex items-center gap-2.5 px-4 py-3 rounded-xl shadow-lg border border-slate-100 bg-white"
          >
            {toast.type === 'success' ? (
              <div className="flex items-center justify-center w-5 h-5 rounded-full bg-emerald-500 text-white">
                <Check className="w-3.5 h-3.5" />
              </div>
            ) : (
              <div className="flex items-center justify-center w-5 h-5 rounded-full bg-red-500 text-white">
                <AlertTriangle className="w-3.5 h-3.5" />
              </div>
            )}
            <p className="text-sm font-medium text-slate-800">{toast.message}</p>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Main Header */}
      <header className="sticky top-0 z-40 w-full bg-white border-b border-slate-200/80 backdrop-blur-md">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="flex items-center justify-center p-1.5 bg-sky-50 border border-sky-100/50 rounded-xl w-10 h-10">
              <img src="/logo.svg" alt="Adblocker Tracker Logo" className="w-7 h-7 object-contain" referrerPolicy="no-referrer" />
            </div>
            <div>
              <h1 className="font-display font-bold text-lg tracking-tight text-slate-900 leading-none">
                Adblocker Analytics
              </h1>
              <p className="text-[11px] font-mono font-medium text-slate-400 mt-0.5">
                BEACON PROTOCOL v1.0
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            {activeCode && (
              <>
                <button
                  type="button"
                  id="action-sim-beacon"
                  onClick={handleSimulateHit}
                  disabled={simulating}
                  className="hidden sm:flex items-center gap-2 text-xs font-semibold px-3.5 py-2 rounded-xl bg-slate-900 text-white hover:bg-slate-800 transition disabled:opacity-50"
                >
                  <Play className="w-3.5 h-3.5 fill-current" />
                  Simulate Adblock Visitor
                </button>

                <div className="flex items-center gap-1.5 bg-slate-100/80 p-1 rounded-xl">
                  <button
                    type="button"
                    onClick={() => setIsLive(!isLive)}
                    className={`flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-medium transition ${isLive ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-950'}`}
                  >
                    <span className={`w-1.5 h-1.5 rounded-full ${isLive ? 'bg-emerald-500 animate-pulse' : 'bg-slate-300'}`} />
                    Live counter
                  </button>
                  <button
                    type="button"
                    onClick={() => fetchStats(activeCode, true)}
                    disabled={statsLoading}
                    className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-white rounded-lg transition disabled:opacity-50"
                    title="Manual refresh"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${statsLoading ? 'animate-spin' : ''}`} />
                  </button>
                </div>

                <button
                  type="button"
                  id="action-log-out"
                  onClick={() => {
                    setActiveCode('');
                    setStats(null);
                    showToast('Returned to main setup screen');
                  }}
                  className="text-xs text-slate-500 hover:text-slate-900 px-3 py-2 font-medium bg-slate-50 border border-slate-200 rounded-xl transition"
                >
                  Exit Profile
                </button>
              </>
            )}
          </div>
        </div>
      </header>

      {/* Main Container */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 mt-8">
        
        {!activeCode ? (
          /* SETUP & CODE GENERATION SCREEN */
          <div className="max-w-3xl mx-auto space-y-8">
            <div className="text-center space-y-3 py-6">
              <h2 className="text-4xl sm:text-5xl font-display font-extrabold tracking-tight text-slate-900">
                Track Adblock Users on Your Site
              </h2>
              <p className="text-base text-slate-500 max-w-xl mx-auto leading-relaxed">
                Most analytics scripts get blocked by adblockers. Install this lightweight javascript tracker to catch pageviews exclusively from visitors browsing with active adblockers.
              </p>
              <div className="flex flex-wrap justify-center gap-2 pt-2">
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-sky-50 text-sky-700 border border-sky-100">
                  <span className="w-1.5 h-1.5 rounded-full bg-sky-500" />
                  100% Cookie-free (Like Lakazad)
                </span>
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-100">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                  No Directly Identifiable User Data
                </span>
              </div>
            </div>

            <div className="grid md:grid-cols-2 gap-6">
              
              {/* Register Code Card */}
              <div id="card-register" className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 shadow-sm space-y-6">
                <div>
                  <h3 className="font-display font-bold text-xl text-slate-900">Create Private Profile</h3>
                  <p className="text-xs text-slate-400 mt-1">Generate a unique key to host statistics for your website</p>
                </div>

                <form onSubmit={handleRegisterCode} className="space-y-4">
                  <div className="space-y-2">
                    <label htmlFor="website-name" className="text-xs font-semibold text-slate-700 uppercase tracking-wider block">
                      Website URL or Name
                    </label>
                    <div className="relative">
                      <Globe className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                      <input
                        id="website-name"
                        type="text"
                        value={websiteName}
                        onChange={(e) => setWebsiteName(e.target.value)}
                        placeholder="example.com"
                        required
                        className="w-full bg-slate-50 border border-slate-200 focus:border-slate-900 focus:bg-white rounded-xl py-2.5 pl-10 pr-4 text-sm font-medium outline-none transition"
                      />
                    </div>
                  </div>

                  <div className="space-y-2">
                    <label htmlFor="custom-code" className="text-xs font-semibold text-slate-700 uppercase tracking-wider block">
                      Custom Tracking ID <span className="text-slate-400 font-normal">(Optional)</span>
                    </label>
                    <div className="relative">
                      <Code className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                      <input
                        id="custom-code"
                        type="text"
                        value={customInputCode}
                        onChange={(e) => setCustomInputCode(e.target.value)}
                        placeholder="e.g. PORTAL-X"
                        className="w-full bg-slate-50 border border-slate-200 focus:border-slate-900 focus:bg-white rounded-xl py-2.5 pl-10 pr-4 text-sm font-mono tracking-widest uppercase outline-none transition"
                      />
                    </div>
                  </div>

                  <button
                    type="submit"
                    id="btn-register"
                    disabled={loading}
                    className="w-full bg-slate-900 hover:bg-slate-800 text-white py-3 rounded-xl text-sm font-semibold transition shadow-sm disabled:opacity-50 flex items-center justify-center gap-2"
                  >
                    <Plus className="w-4 h-4" />
                    {loading ? 'Creating...' : 'Register Website Profile'}
                  </button>
                </form>
              </div>

              {/* Enter Existing Code Card */}
              <div id="card-access" className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 shadow-sm space-y-6 flex flex-col justify-between">
                <div className="space-y-6">
                  <div>
                    <h3 className="font-display font-bold text-xl text-slate-900">Access Existing Dashboard</h3>
                    <p className="text-xs text-slate-400 mt-1">Load dashboard using your previously generated tracker code</p>
                  </div>

                  <form onSubmit={handleAccessCode} className="space-y-4">
                    <div className="space-y-2">
                      <label htmlFor="lookup-code" className="text-xs font-semibold text-slate-700 uppercase tracking-wider block">
                        Your Tracking Code
                      </label>
                      <div className="relative">
                        <Code className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                        <input
                          id="lookup-code"
                          type="text"
                          value={customInputCode}
                          onChange={(e) => setCustomInputCode(e.target.value)}
                          placeholder="e.g. ADB-F83AD2"
                          className="w-full bg-slate-50 border border-slate-200 focus:border-slate-900 focus:bg-white rounded-xl py-2.5 pl-10 pr-4 text-sm font-mono tracking-widest uppercase outline-none transition"
                        />
                      </div>
                    </div>

                    <button
                      type="submit"
                      id="btn-access"
                      disabled={loading}
                      className="w-full bg-white hover:bg-slate-50 text-slate-950 border border-slate-200 py-3 rounded-xl text-sm font-semibold transition disabled:opacity-50 flex items-center justify-center gap-2"
                    >
                      <Eye className="w-4 h-4 text-slate-600" />
                      {loading ? 'Validating...' : 'Load Dashboard'}
                    </button>
                  </form>
                </div>

                <div className="space-y-3 bg-slate-50 rounded-xl p-4 border border-slate-100 mt-4">
                  <div className="flex items-start gap-3">
                    <Server className="w-5 h-5 text-indigo-500 shrink-0 mt-0.5" />
                    <div className="text-slate-600 text-xs leading-relaxed">
                      <strong>Zero Trackers Required:</strong> All analytics are completely private and client data are cleared instantly at your command.
                    </div>
                  </div>
                  
                  {/* 
                  <div className="h-[1px] bg-slate-200/60 my-2" />
                  
                  <div className="space-y-2 text-xs">
                    <div className="flex items-center gap-2 text-slate-700 font-semibold">
                      <span className="w-1.5 h-1.5 rounded-full bg-indigo-500 animate-pulse" />
                      Cookie-Free Guarantee
                    </div>
                    <p className="text-slate-500 pl-3.5 leading-normal">
                      Consistent with the Lakazad design philosophy, no browser cookies are set or stored, and no client-side state is persisted on dynamic page loads.
                    </p>
                  </div>
                  

                  <div className="space-y-2 text-xs pt-1">
                    <div className="flex items-center gap-2 text-slate-700 font-semibold">
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                      Anonymized Processing
                    </div>
                    <p className="text-slate-500 pl-3.5 leading-normal">
                      Absolutely NO directly identifiable user data is stored. IP addresses, fingerprinted hashes, or locations are never recorded, keeping the tracking purely lightweight and aggregate.
                    </p>
                  </div>
                */}
                </div>

              </div>

            </div>

            {/* Quick Mechanics Guide */}
            <div className="bg-white border border-slate-100 rounded-2xl p-6 sm:p-8 shadow-sm space-y-4">
              <div className="flex items-center gap-2">
                <HelpCircle className="w-5 h-5 text-slate-500" />
                <h4 className="font-display font-semibold text-base text-slate-900">How does this work?</h4>
              </div>
              <div className="grid sm:grid-cols-3 gap-6 text-sm text-slate-500">
                <div className="space-y-1">
                  <div className="font-medium text-slate-800 flex items-center gap-2">
                    <span className="flex items-center justify-center w-5 h-5 rounded-full bg-slate-100 text-xs font-semibold text-slate-700">1</span>
                    Insert Script
                  </div>
                  <p className="text-xs leading-normal">
                    Generate your key, and copy the inline script onto your web pages. No external requests made!
                  </p>
                </div>
                <div className="space-y-1">
                  <div className="font-medium text-slate-800 flex items-center gap-2">
                    <span className="flex items-center justify-center w-5 h-5 rounded-full bg-slate-100 text-xs font-semibold text-slate-700">2</span>
                    Bait & Detect
                  </div>
                  <p className="text-xs leading-normal">
                    When visitors arrive, the script silently runs network and DOM test baits to identify active ad-blocking.
                  </p>
                </div>
                <div className="space-y-1">
                  <div className="font-medium text-slate-800 flex items-center gap-2">
                    <span className="flex items-center justify-center w-5 h-5 rounded-full bg-slate-100 text-xs font-semibold text-slate-700">3</span>
                    Secure Beacon
                  </div>
                  <p className="text-xs leading-normal">
                    If blocked, a privacy-first web beacon aggregates page hits for you to view in your dashboard.
                  </p>
                </div>
              </div>
            </div>

            {/* Privacy Compliance & Cookie-less Banner */}
            <div className="bg-gradient-to-br from-sky-50/50 to-indigo-50/50 border border-slate-200/60 rounded-2xl p-6 sm:p-8 shadow-2xs flex flex-col md:flex-row items-stretch md:items-center justify-between gap-6">
              <div className="space-y-2.5 max-w-xl">
                <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-semibold bg-white text-sky-700 border border-sky-100 shadow-3xs leading-none">
                  Privacy-first Ethos
                </div>
                <h4 className="font-display font-bold text-lg text-slate-900 leading-tight">
                  Cookie-less Tracking Consistent with Lakazad Principles
                </h4>
                <p className="text-xs text-slate-600 leading-relaxed">
                  We care deeply about your privacy and the privacy of your users. Our tracking tool operates completely <strong>without cookies</strong>, tracking pixels that write to disk, or active browser storage. We only capture lightweight aggregate statistics.
                </p>
              </div>
              <div className="flex flex-col gap-2 w-full md:w-auto shrink-0 bg-white/75 p-5 rounded-xl border border-slate-200/50 shadow-3xs justify-center">
                <div className="flex items-center gap-2.5 text-xs font-medium text-slate-700">
                  <span className="flex items-center justify-center w-4 h-4 rounded-full bg-emerald-500 text-white text-[9px] font-bold">✓</span>
                  No cookies set, checked, or requested
                </div>
                <div className="flex items-center gap-2.5 text-xs font-medium text-slate-700">
                  <span className="flex items-center justify-center w-4 h-4 rounded-full bg-emerald-500 text-white text-[9px] font-bold">✓</span>
                  No digital browser fingerprinting
                </div>
                <div className="flex items-center gap-2.5 text-xs font-medium text-slate-700">
                  <span className="flex items-center justify-center w-4 h-4 rounded-full bg-emerald-500 text-white text-[9px] font-bold">✓</span>
                  No directly identifiable user metrics stored
                </div>
              </div>
            </div>

          </div>
        ) : (
          /* ACTIVE USER DASHBOARD PANEL */
          <div className="grid lg:grid-cols-4 gap-8">
            
            {/* LEFT PROFILE SIDEBAR */}
            <div className="lg:col-span-1 space-y-6">
              
              {/* Profile card */}
              <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm space-y-5">
                <div className="space-y-1">
                  <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest leading-none">ACTIVE PROFILE</p>
                  <h3 className="font-display font-extrabold text-xl text-slate-900 break-words">
                    {stats?.exists ? stats.code : activeCode}
                  </h3>
                  <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-600 border border-emerald-100 text-[11px] font-medium mt-1">
                    <Globe className="w-3 h-3 text-emerald-500" />
                    Tracking active
                  </div>
                </div>

                <div className="h-[1px] bg-slate-100" />

                <div className="space-y-3.5">
                  <div className="space-y-1">
                    <span className="text-[10px] font-semibold text-slate-400 uppercase block leading-none">Domain</span>
                    <span className="text-sm font-semibold text-slate-800 break-words">
                      {stats?.recentHits?.[0]?.referrer ? (
                        <span className="italic">{stats.recentHits[0].referrer.split('/')[2] || 'Registered Host'}</span>
                      ) : (
                        <span>Configured Website</span>
                      )}
                    </span>
                  </div>

                  <div className="space-y-1">
                    <span className="text-[10px] font-semibold text-slate-400 uppercase block leading-none">Total Blocked Pageviews</span>
                    <span className="text-2xl font-mono font-bold tracking-tight text-slate-900">
                      {stats ? stats.totalHits : 0}
                    </span>
                  </div>
                </div>
                
                {/* Mobile simulated beacon button inside profile */}
                <button
                  type="button"
                  id="action-sim-beacon-mobile"
                  onClick={handleSimulateHit}
                  disabled={simulating}
                  className="sm:hidden w-full flex items-center justify-center gap-2 text-xs font-semibold px-3 py-2.5 rounded-xl bg-slate-900 text-white hover:bg-slate-800 transition disabled:opacity-50"
                >
                  <Play className="w-3.5 h-3.5 fill-current" />
                  Simulating Beacon Hit
                </button>

              </div>

              {/* Install Tracking script instructions */}
              <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm space-y-4">
                <div className="flex items-center gap-2">
                  <Code className="w-4 h-4 text-slate-500 animate-pulse" />
                  <h4 className="font-display font-bold text-sm text-slate-900">Install Code on Your Site</h4>
                </div>
                <p className="text-xs text-slate-500 leading-normal">
                  Copy and paste this snippet onto your website. Place it inside the <code className="font-mono bg-slate-100 px-1 py-0.5 rounded text-slate-700">&lt;head&gt;</code> or bottom of the page before the body closes.
                </p>

                <div className="relative group">
                  <pre className="font-mono text-[10px] text-slate-600 bg-slate-50 p-3 rounded-lg border border-slate-100 overflow-x-auto whitespace-pre-wrap leading-relaxed select-all max-h-64 overflow-y-auto">
                    {getInlineScriptCode(activeCode, appBaseUrl)}
                  </pre>
                  <button
                    type="button"
                    onClick={handleCopyToClipboard}
                    className="absolute right-2 bottom-2 p-1.5 rounded-md bg-white border border-slate-200 text-slate-500 hover:text-slate-900 shadow-sm transition"
                    title="Copy to clipboard"
                  >
                    {copied ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
                  </button>
                </div>

                <div className="bg-indigo-50/50 p-3.5 rounded-xl border border-indigo-100 text-[11px] text-indigo-700 leading-normal flex gap-2">
                  <HelpCircle className="w-3.5 h-3.5 text-indigo-500 shrink-0 mt-0.5" />
                  <span>
                    When an adblocker prevents your standard script from loading, this custom beacon catches and stores the view securely.
                  </span>
                </div>
              </div>

              {/* Private Data Deletion / Purger panel */}
              <div className="bg-rose-50/60 border border-rose-200 rounded-2xl p-5 space-y-4 shadow-sm">
                <div className="flex items-center gap-2">
                  <Trash2 className="w-4 h-4 text-rose-600" />
                  <h4 className="font-display font-bold text-sm text-rose-900">Right to be Forgotten</h4>
                </div>
                <p className="text-[11px] text-rose-700 leading-normal">
                  You have absolute control over your analytics. Delete your code and wipe all historical adblock data from our servers instantly.
                </p>
                
                {showDeleteConfirm ? (
                  <div className="space-y-2 pt-1">
                    <p className="text-[10px] font-bold text-rose-800 uppercase block tracking-wider">Are you absolutely sure?</p>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        id="btn-delete-confirm"
                        onClick={handleDeleteCode}
                        disabled={deleting}
                        className="flex-1 text-center bg-rose-600 hover:bg-rose-700 text-white font-semibold text-xs py-2 rounded-lg transition"
                      >
                        {deleting ? 'Purging...' : 'Yes, Delete All'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setShowDeleteConfirm(false)}
                        className="flex-1 text-center bg-slate-100 hover:bg-slate-200 text-slate-800 font-semibold text-xs py-2 rounded-lg transition"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                ) : (
                  <button
                    type="button"
                    id="btn-delete-initiate"
                    onClick={() => setShowDeleteConfirm(true)}
                    className="w-full text-center bg-white hover:bg-rose-100 text-rose-750 border border-rose-200 font-semibold text-xs py-2 rounded-xl transition"
                  >
                    Delete Data & Code
                  </button>
                )}
              </div>

            </div>

            {/* RIGHT ANALYTICS BOARD */}
            <div className="lg:col-span-3 space-y-6">
              
              {/* Counter Statistics Overview Cards */}
              <div className="grid sm:grid-cols-3 gap-5">
                
                {/* Metric 1 - Total Blocked Hits */}
                <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm flex items-center justify-between">
                  <div className="space-y-1">
                    <span className="text-xs text-slate-400 font-semibold uppercase tracking-wider block">Total Blocked Views</span>
                    <span className="text-3xl font-mono font-bold text-slate-900">
                      {stats ? stats.totalHits : 0}
                    </span>
                  </div>
                  <div className="p-3 bg-indigo-50 text-indigo-600 rounded-xl">
                    <Eye className="w-6 h-6" />
                  </div>
                </div>

                {/* Metric 2 - Live Poller Frequency */}
                <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm flex items-center justify-between">
                  <div className="space-y-1">
                    <span className="text-xs text-slate-400 font-semibold uppercase tracking-wider block">Polling System Status</span>
                    <span className="text-sm font-semibold text-slate-900 flex items-center gap-2">
                      <span className={`w-2.5 h-2.5 rounded-full ${isLive ? 'bg-emerald-500 animate-pulse' : 'bg-amber-500'}`} />
                      {isLive ? 'Active (4s Intervals)' : 'Paused'}
                    </span>
                  </div>
                  <div className="p-3 bg-emerald-50 text-emerald-600 rounded-xl">
                    <Clock className="w-6 h-6" />
                  </div>
                </div>

                {/* Metric 3 - Active Pages */}
                <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm flex items-center justify-between">
                  <div className="space-y-1">
                    <span className="text-xs text-slate-400 font-semibold uppercase tracking-wider block">Blocked Path Metrics</span>
                    <span className="text-3xl font-mono font-bold text-slate-900">
                      {stats ? Object.keys(stats.hitsByPath).length : 0}
                    </span>
                  </div>
                  <div className="p-3 bg-teal-50 text-teal-600 rounded-xl">
                    <Activity className="w-6 h-6" />
                  </div>
                </div>

              </div>

              {/* TABS NAVIGATION */}
              <div className="border-b border-slate-200 flex items-center gap-6">
                <button
                  type="button"
                  id="tab-overview"
                  onClick={() => setActiveTab('overview')}
                  className={`pb-3 text-sm font-semibold tracking-tight transition-all relative ${activeTab === 'overview' ? 'text-slate-950 border-b-2 border-slate-950' : 'text-slate-400 hover:text-slate-600'}`}
                >
                  Daily Metrics
                </button>
                <button
                  type="button"
                  id="tab-pages"
                  onClick={() => setActiveTab('pages')}
                  className={`pb-3 text-sm font-semibold tracking-tight transition-all relative ${activeTab === 'pages' ? 'text-slate-950 border-b-2 border-slate-950' : 'text-slate-400 hover:text-slate-600'}`}
                >
                  Pages Tracked
                </button>
                <button
                  type="button"
                  id="tab-referrers"
                  onClick={() => setActiveTab('referrers')}
                  className={`pb-3 text-sm font-semibold tracking-tight transition-all relative ${activeTab === 'referrers' ? 'text-slate-950 border-b-2 border-slate-950' : 'text-slate-400 hover:text-slate-600'}`}
                >
                  Referrer Sources
                </button>
                <button
                  type="button"
                  id="tab-logs"
                  onClick={() => setActiveTab('logs')}
                  className={`pb-3 text-sm font-semibold tracking-tight transition-all relative ${activeTab === 'logs' ? 'text-slate-950 border-b-2 border-slate-950' : 'text-slate-400 hover:text-slate-600'}`}
                >
                  Real-time Beacon Log
                </button>
              </div>

              {/* TAB CONTENTS CONTAINER */}
              <div className="bg-white border border-slate-200 rounded-2xl shadow-sm p-6 overflow-hidden">
                
                {/* 1. OVERVIEW GRAPH TAB */}
                {activeTab === 'overview' && (
                  <div className="space-y-6">
                    <div>
                      <h4 className="font-display font-bold text-base text-slate-900">Daily Adblocker Pageviews</h4>
                      <p className="text-xs text-slate-400 mt-1">Traffic history showing pageviews where block rules were activated over the last 7 days</p>
                    </div>

                    <div className="h-64 flex items-end gap-3.5 sm:gap-6 pt-6 border-b border-slate-100 px-4">
                      {cData.map((d, index) => {
                        const pctHeight = (d.count / maxHitCount) * 100;
                        return (
                          <div key={d.date} className="flex-1 flex flex-col items-center justify-end h-full group">
                            
                            {/* Hover tooltip */}
                            <div className="opacity-0 group-hover:opacity-100 transition duration-150 transform -translate-y-1 bg-slate-900 text-white font-mono text-xs px-2 py-1 rounded shadow-md mb-2">
                              {d.count} views
                            </div>

                            {/* Bar item */}
                            <motion.div
                              initial={{ height: 0 }}
                              animate={{ height: `${pctHeight}%` }}
                              className="w-full bg-slate-900 hover:bg-slate-800 rounded-t-lg transition-colors cursor-pointer min-h-[4px]"
                              style={{ maxHeight: '100%' }}
                            />

                            <span className="text-[10px] font-mono font-medium text-slate-400 mt-3 mb-1 uppercase">
                              {d.label}
                            </span>
                          </div>
                        );
                      })}
                    </div>

                    <div className="flex items-center justify-between text-xs text-slate-500">
                      <span>Last 7 Days Tracker</span>
                      <span className="flex items-center gap-1.5 font-medium text-indigo-600">
                        <span className="w-1.5 h-1.5 rounded-full bg-indigo-500" />
                        Dynamic tracking visual
                      </span>
                    </div>
                  </div>
                )}

                {/* 2. PAGES TRACKED TAB */}
                {activeTab === 'pages' && (
                  <div className="space-y-6">
                    <div className="flex items-center justify-between">
                      <div>
                        <h4 className="font-display font-bold text-base text-slate-900">Highest Block Frequency Paths</h4>
                        <p className="text-xs text-slate-400 mt-1">Which paths or pages are browsed most by visitors using adblockers</p>
                      </div>
                      <span className="text-xs text-slate-500 font-mono bg-slate-100 px-2 py-1 rounded">
                        Total: {stats ? Object.keys(stats.hitsByPath).length : 0} paths
                      </span>
                    </div>

                    {!stats || Object.keys(stats.hitsByPath).length === 0 ? (
                      <div className="text-center py-12 text-slate-400 space-y-2">
                        <Search className="w-10 h-10 mx-auto text-slate-300" />
                        <p className="text-sm font-medium">No path metrics captured yet.</p>
                        <p className="text-xs">Once adblock hits trigger, they will be mapped here.</p>
                      </div>
                    ) : (
                      <div className="space-y-4">
                        {(Object.entries(stats.hitsByPath) as [string, number][])
                          .sort((a, b) => b[1] - a[1])
                          .slice(0, 10)
                          .map(([pathStr, count], idx) => {
                            const totalHits = stats.totalHits || 1;
                            const sharePct = Math.round((count / totalHits) * 100);
                            return (
                              <div key={pathStr} className="space-y-1.5">
                                <div className="flex items-center justify-between text-sm">
                                  <span className="font-mono text-xs text-slate-700 bg-slate-50 border border-slate-100 px-2 py-0.5 rounded max-w-lg truncate block">
                                    {pathStr}
                                  </span>
                                  <span className="font-mono text-xs font-bold text-slate-900 shrink-0">
                                    {count} views ({sharePct}%)
                                  </span>
                                </div>
                                <div className="w-full bg-slate-100 h-2 rounded-full overflow-hidden">
                                  <div 
                                    className="bg-slate-900 h-full rounded-full" 
                                    style={{ width: `${sharePct}%` }} 
                                  />
                                </div>
                              </div>
                            );
                          })}
                      </div>
                    )}
                  </div>
                )}

                {/* 3. REFERRER SOURCES TAB */}
                {activeTab === 'referrers' && (
                  <div className="space-y-6">
                    <div className="flex items-center justify-between">
                      <div>
                        <h4 className="font-display font-bold text-base text-slate-900">Traffic Referrer Sources</h4>
                        <p className="text-xs text-slate-400 mt-1">Origins or web domains where your adblock views originated from</p>
                      </div>
                      <span className="text-xs text-slate-500 font-mono bg-slate-100 px-2 py-1 rounded">
                        Total: {stats ? Object.keys(stats.hitsByReferrer).length : 0} domains
                      </span>
                    </div>

                    {!stats || Object.keys(stats.hitsByReferrer).length === 0 ? (
                      <div className="text-center py-12 text-slate-400 space-y-2">
                        <Search className="w-10 h-10 mx-auto text-slate-300" />
                        <p className="text-sm font-medium">No referrers mapped yet.</p>
                        <p className="text-xs">Origins will show up when visitors load your tracks.</p>
                      </div>
                    ) : (
                      <div className="space-y-4">
                        {(Object.entries(stats.hitsByReferrer) as [string, number][])
                          .sort((a, b) => b[1] - a[1])
                          .slice(0, 10)
                          .map(([hostStr, count]) => {
                            const totalHits = stats.totalHits || 1;
                            const sharePct = Math.round((count / totalHits) * 100);
                            return (
                              <div key={hostStr} className="space-y-1.5">
                                <div className="flex items-center justify-between text-sm">
                                  <span className="font-semibold text-slate-700 truncate max-w-sm">
                                    {hostStr}
                                  </span>
                                  <span className="font-mono text-xs font-bold text-slate-900 shrink-0">
                                    {count} views ({sharePct}% = {sharePct}%)
                                  </span>
                                </div>
                                <div className="w-full bg-slate-100 h-2 rounded-full overflow-hidden">
                                  <div 
                                    className="bg-indigo-600 h-full rounded-full" 
                                    style={{ width: `${sharePct}%` }} 
                                  />
                                </div>
                              </div>
                            );
                          })}
                      </div>
                    )}
                  </div>
                )}

                {/* 4. REAL-TIME LOGS TAB */}
                {activeTab === 'logs' && (
                  <div className="space-y-6">
                    <div>
                      <h4 className="font-display font-bold text-base text-slate-900">Real-time Beacon Stream</h4>
                      <p className="text-xs text-slate-400 mt-1">Incoming telemetry logs received from visitors playing our script with adblockers active</p>
                    </div>

                    {!stats || stats.recentHits.length === 0 ? (
                      <div className="text-center py-12 text-slate-400 space-y-2">
                        <Activity className="w-10 h-10 mx-auto text-slate-300 animate-pulse" />
                        <p className="text-sm font-medium">Listening for active beacons...</p>
                        <p className="text-xs">No entries in the current system. Use the "Simulate Adblock Visitor" button in header to verify!</p>
                      </div>
                    ) : (
                      <div className="overflow-x-auto">
                        <table className="w-full text-left text-xs text-slate-600">
                          <thead>
                            <tr className="border-b border-slate-100 text-slate-400 font-semibold uppercase tracking-wider">
                              <th className="py-3 px-2">Path / Title</th>
                              <th className="py-3 px-2">Origin Referrer</th>
                              <th className="py-3 px-2">User Device</th>
                              <th className="py-3 px-2">Resolution</th>
                              <th className="py-3 px-2 whitespace-nowrap">Timestamp</th>
                            </tr>
                          </thead>
                          <tbody>
                            {stats.recentHits.map((hit) => (
                              <tr key={hit.id} className="border-b border-slate-50 hover:bg-slate-50/50 transition duration-150">
                                <td className="py-3.5 px-2 font-medium text-slate-900 max-w-xs">
                                  <div className="truncate font-mono text-[11px]" title={hit.url}>
                                    {hit.url.replace(appBaseUrl, '') || '/home'}
                                  </div>
                                  {hit.title && (
                                    <div className="text-[10px] text-slate-400 truncate mt-0.5" title={hit.title}>
                                      {hit.title}
                                    </div>
                                  )}
                                </td>
                                <td className="py-3.5 px-2 max-w-xs truncate" title={hit.referrer}>
                                  {hit.referrer ? (
                                    <span className="font-mono font-medium text-slate-500 break-all">{hit.referrer}</span>
                                  ) : (
                                    <span className="text-slate-400 italic">Direct Entry</span>
                                  )}
                                </td>
                                <td className="py-3.5 px-2">
                                  <div className="flex items-center gap-1.5">
                                    <Monitor className="w-3.5 h-3.5 text-slate-400" />
                                    <span className="truncate max-w-[120px] block" title={hit.userAgent}>
                                      {parseUA(hit.userAgent)}
                                    </span>
                                  </div>
                                </td>
                                <td className="py-3.5 px-2 font-mono text-slate-500">
                                  {hit.screen}
                                </td>
                                <td className="py-3.5 px-2 text-slate-400 whitespace-nowrap font-mono">
                                  {new Date(hit.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                )}

              </div>

            </div>

          </div>
        )}

      </main>

      {/* Modern, Polished Footer */}
      <footer className="w-full bg-white border-t border-slate-200/80 py-8 mt-12">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-500">
          <div className="flex items-center gap-2">
            <img src="/logo.svg" alt="Adblocker Tracker Logo" className="w-5 h-5 object-contain" referrerPolicy="no-referrer" />
            <span>
              Provided by{' '}
              <a 
                href="https://www.lakazad.com" 
                target="_blank" 
                rel="noopener noreferrer" 
                className="font-semibold text-slate-700 hover:text-slate-900 transition underline underline-offset-4 decoration-sky-300 hover:decoration-sky-500"
              >
                www.lakazad.com
              </a>
            </span>
          </div>
          <div className="flex items-center gap-1.5 text-center sm:text-right">
            <span>
              Public repository for this project is found at{' '}
              <a 
                href="https://github.com/Lakazad/AdblockerTracker" 
                target="_blank" 
                rel="noopener noreferrer" 
                className="font-mono font-semibold text-slate-600 hover:text-indigo-600 transition underline underline-offset-4 decoration-indigo-200 hover:decoration-indigo-500"
              >
                https://github.com/Lakazad/AdblockerTracker
              </a>
            </span>
          </div>
        </div>
      </footer>

    </div>
  );
}
