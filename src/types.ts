/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export interface TrackingCode {
  code: string;
  createdAt: string;
  websiteName?: string;
}

export interface TrackingHit {
  id: string;
  code: string;
  timestamp: string;
  url: string;
  title?: string;
  referrer: string;
  userAgent: string;
  screen: string;
}

export interface AnalyticsStats {
  code: string;
  exists: boolean;
  totalHits: number;
  hitsByDay: { [date: string]: number };
  hitsByReferrer: { [referrer: string]: number };
  hitsByPath: { [path: string]: number };
  recentHits: TrackingHit[];
}
