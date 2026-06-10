/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import fs from 'fs';
import path from 'path';
import { TrackingCode, TrackingHit, AnalyticsStats } from '../types.js';

const DB_DIR = path.join(process.cwd(), 'data');
const DB_FILE = path.join(DB_DIR, 'hits-db.json');

interface Schema {
  codes: { [code: string]: TrackingCode };
  hits: TrackingHit[];
}

export class HitsDatabase {
  private static instance: HitsDatabase;
  private data: Schema = { codes: {}, hits: [] };

  private constructor() {
    this.ensureInitialized();
  }

  public static getInstance(): HitsDatabase {
    if (!this.instance) {
      this.instance = new HitsDatabase();
    }
    return this.instance;
  }

  private ensureInitialized() {
    try {
      if (!fs.existsSync(DB_DIR)) {
        fs.mkdirSync(DB_DIR, { recursive: true });
      }

      if (fs.existsSync(DB_FILE)) {
        const raw = fs.readFileSync(DB_FILE, 'utf-8');
        this.data = JSON.parse(raw);
      } else {
        this.save();
      }
    } catch (e) {
      console.error('Failed to initialize local file database', e);
      this.data = { codes: {}, hits: [] };
    }
  }

  private save() {
    try {
      const tempFile = `${DB_FILE}.tmp`;
      fs.writeFileSync(tempFile, JSON.stringify(this.data, null, 2), 'utf-8');
      fs.renameSync(tempFile, DB_FILE);
    } catch (e) {
      console.error('Failed to write database file', e);
    }
  }

  public registerCode(code: string, websiteName?: string): TrackingCode {
    this.ensureInitialized();
    if (this.data.codes[code]) {
      return this.data.codes[code];
    }

    const newCode: TrackingCode = {
      code,
      createdAt: new Date().toISOString(),
      websiteName: websiteName || 'My Website'
    };

    this.data.codes[code] = newCode;
    this.save();
    return newCode;
  }

  public verifyCode(code: string): boolean {
    this.ensureInitialized();
    return !!this.data.codes[code];
  }

  public addHit(hit: Omit<TrackingHit, 'id' | 'timestamp'>): TrackingHit {
    this.ensureInitialized();
    
    // Auto-register code if doesn't exist, just in case
    if (!this.data.codes[hit.code]) {
      this.registerCode(hit.code);
    }

    const newHit: TrackingHit = {
      ...hit,
      id: Math.random().toString(36).substring(2, 15),
      timestamp: new Date().toISOString()
    };

    this.data.hits.push(newHit);
    this.save();
    return newHit;
  }

  public getStats(code: string): AnalyticsStats {
    this.ensureInitialized();
    const exists = this.verifyCode(code);
    const codeHits = this.data.hits.filter(h => h.code === code);

    // Group hits by day (last 30 days)
    const hitsByDay: { [date: string]: number } = {};
    const hitsByReferrer: { [referrer: string]: number } = {};
    const hitsByPath: { [path: string]: number } = {};

    codeHits.forEach(hit => {
      // Date grouping (YYYY-MM-DD)
      const dateStr = hit.timestamp.split('T')[0];
      hitsByDay[dateStr] = (hitsByDay[dateStr] || 0) + 1;

      // Referrer grouping (clean up referrer to just domain if possible or represent raw)
      let ref = hit.referrer.trim();
      if (!ref) {
        ref = 'Direct / Bookmark';
      } else {
        try {
          const url = new URL(ref);
          ref = url.hostname;
        } catch (_) {
          // Fallback to substring or shortened string if not a valid URL
          ref = ref.substring(0, 50);
        }
      }
      hitsByReferrer[ref] = (hitsByReferrer[ref] || 0) + 1;

      // Path / URL grouping
      let pathStr = hit.url.trim();
      try {
        const url = new URL(pathStr);
        pathStr = url.pathname + url.search;
      } catch (_) {
        pathStr = pathStr.substring(0, 80);
      }
      hitsByPath[pathStr] = (hitsByPath[pathStr] || 0) + 1;
    });

    // Get 50 most recent hits
    const recentHits = [...codeHits]
      .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime())
      .slice(0, 50);

    return {
      code,
      exists,
      totalHits: codeHits.length,
      hitsByDay,
      hitsByReferrer,
      hitsByPath,
      recentHits
    };
  }

  public deleteCodeAndHits(code: string): boolean {
    this.ensureInitialized();
    if (!this.data.codes[code]) {
      return false;
    }

    delete this.data.codes[code];
    this.data.hits = this.data.hits.filter(h => h.code !== code);
    this.save();
    return true;
  }
}
