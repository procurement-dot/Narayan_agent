import { env } from '../../config/env.js';

export interface LiveFlightOffer {
  airline: string;
  airlineCode: string;
  flightNumber: string;
  departureTime: string;
  arrivalTime: string;
  duration: string;
  stops: number;
  fareInr: number;
  fareFormatted: string;
  perks: string;
  bookingUrl: string;
  isLive: boolean;
}

export interface LiveFlightsResponse {
  isLive: boolean;
  source: 'amadeus' | 'fallback';
  originCity: string;
  destinationCity: string;
  originCode: string;
  destinationCode: string;
  departureDate: string;
  offers: LiveFlightOffer[];
  note?: string;
}

const CITY_TO_IATA: Record<string, string> = {
  pune: 'PNQ',
  mumbai: 'BOM',
  bombay: 'BOM',
  delhi: 'DEL',
  'new delhi': 'DEL',
  bengaluru: 'BLR',
  bangalore: 'BLR',
  goa: 'GOI',
  hyderabad: 'HYD',
  udaipur: 'UDR',
  vadodara: 'BDQ',
  chennai: 'MAA',
  kolkata: 'CCU',
  jaipur: 'JAI',
  ahmedabad: 'AMD',
  kochi: 'COK',
  cochin: 'COK',
  nagpur: 'NAG',
  indore: 'IDR',
  lucknow: 'LKO',
  chandigarh: 'IXC',
  srinagar: 'SXR',
  dubai: 'DXB',
  singapore: 'SIN',
  london: 'LON',
  bangkok: 'BKK',
};

const CARRIER_META: Record<string, { name: string; url: string }> = {
  '6E': { name: 'IndiGo', url: 'https://www.goindigo.in/' },
  AI: { name: 'Air India', url: 'https://www.airindia.com/' },
  IX: { name: 'Air India Express', url: 'https://www.airindiaexpress.com/' },
  QP: { name: 'Akasa Air', url: 'https://www.akasaair.com/' },
  SG: { name: 'SpiceJet', url: 'https://www.spicejet.com/' },
  UK: { name: 'Vistara', url: 'https://www.airvistara.com/' },
  EK: { name: 'Emirates', url: 'https://www.emirates.com/' },
  SQ: { name: 'Singapore Airlines', url: 'https://www.singaporeair.com/' },
  BA: { name: 'British Airways', url: 'https://www.britishairways.com/' },
};

function resolveIata(cityOrCode: string): string {
  const cleaned = cityOrCode.trim();
  if (/^[A-Z]{3}$/.test(cleaned)) return cleaned;
  const lower = cleaned.toLowerCase();
  if (CITY_TO_IATA[lower]) return CITY_TO_IATA[lower];
  for (const [key, code] of Object.entries(CITY_TO_IATA)) {
    if (lower.includes(key)) return code;
  }
  return 'BOM';
}

function formatIsoTime(isoStr?: string): string {
  if (!isoStr) return '--:--';
  const d = new Date(isoStr);
  if (Number.isNaN(d.getTime())) return isoStr;
  return d.toLocaleTimeString('en-US', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });
}

function formatIsoDuration(isoDur?: string): string {
  if (!isoDur) return '';
  // e.g. PT1H25M -> 1h 25m
  const hMatch = isoDur.match(/(\d+)H/);
  const mMatch = isoDur.match(/(\d+)M/);
  const parts: string[] = [];
  if (hMatch) parts.push(`${hMatch[1]}h`);
  if (mMatch) parts.push(`${mMatch[1]}m`);
  return parts.join(' ') || isoDur;
}

class AmadeusFlightService {
  private cachedToken: string | null = null;
  private tokenExpiresAt = 0;

  private async getAccessToken(): Promise<string | null> {
    if (!env.AMADEUS_CLIENT_ID || !env.AMADEUS_CLIENT_SECRET) {
      return null;
    }

    if (this.cachedToken && Date.now() < this.tokenExpiresAt) {
      return this.cachedToken;
    }

    const body = new URLSearchParams({
      grant_type: 'client_credentials',
      client_id: env.AMADEUS_CLIENT_ID,
      client_secret: env.AMADEUS_CLIENT_SECRET,
    });

    const res = await fetch(`${env.AMADEUS_BASE_URL}/v1/security/oauth2/token`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: body.toString(),
    });

    if (!res.ok) {
      throw new Error(`Amadeus auth failed (${res.status})`);
    }

    const data = (await res.json()) as { access_token?: string; expires_in?: number };
    if (!data.access_token) {
      throw new Error('Amadeus auth response missing access_token');
    }

    this.cachedToken = data.access_token;
    const ttlMs = Math.max(60, (data.expires_in || 1799) - 60) * 1000;
    this.tokenExpiresAt = Date.now() + ttlMs;
    return this.cachedToken;
  }

  async searchLiveFlights(
    originCity: string,
    destinationCity: string,
    departureDate?: string
  ): Promise<LiveFlightsResponse> {
    const originCode = resolveIata(originCity);
    const destinationCode = resolveIata(destinationCity);

    // Default to 3 days from today if no date provided (Amadeus requires future date)
    const targetDate =
      departureDate && /^\d{4}-\d{2}-\d{2}$/.test(departureDate)
        ? departureDate
        : new Date(Date.now() + 3 * 86400000).toISOString().split('T')[0];

    try {
      const token = await this.getAccessToken();
      if (!token) {
        return {
          isLive: false,
          source: 'fallback',
          originCity,
          destinationCity,
          originCode,
          destinationCode,
          departureDate: targetDate,
          offers: [],
          note: 'AMADEUS_CLIENT_ID / AMADEUS_CLIENT_SECRET not configured yet.',
        };
      }

      const url = new URL(`${env.AMADEUS_BASE_URL}/v2/shopping/flight-offers`);
      url.searchParams.set('originLocationCode', originCode);
      url.searchParams.set('destinationLocationCode', destinationCode);
      url.searchParams.set('departureDate', targetDate);
      url.searchParams.set('adults', '1');
      url.searchParams.set('currencyCode', 'INR');
      url.searchParams.set('max', '6');

      const res = await fetch(url.toString(), {
        headers: { Authorization: `Bearer ${token}` },
      });

      if (!res.ok) {
        throw new Error(`Amadeus flight-offers failed (${res.status})`);
      }

      const payload = (await res.json()) as { data?: any[] };
      const rawOffers = Array.isArray(payload.data) ? payload.data : [];

      const offers: LiveFlightOffer[] = rawOffers.map((item) => {
        const itinerary = item.itineraries?.[0];
        const segments = itinerary?.segments || [];
        const firstSeg = segments[0] || {};
        const lastSeg = segments[segments.length - 1] || firstSeg;

        const carrierCode = firstSeg.carrierCode || item.validatingAirlineCodes?.[0] || '6E';
        const flightNum = `${carrierCode}-${firstSeg.number || '101'}`;
        const carrierInfo = CARRIER_META[carrierCode] || {
          name: carrierCode,
          url: `https://www.google.com/travel/flights?q=${originCode}+to+${destinationCode}`,
        };

        const fareNum = Math.round(parseFloat(item.price?.total || '3800'));

        return {
          airline: carrierInfo.name,
          airlineCode: carrierCode,
          flightNumber: flightNum,
          departureTime: formatIsoTime(firstSeg.departure?.at),
          arrivalTime: formatIsoTime(lastSeg.arrival?.at),
          duration: formatIsoDuration(itinerary?.duration),
          stops: Math.max(0, segments.length - 1),
          fareInr: fareNum,
          fareFormatted: `₹${fareNum.toLocaleString('en-IN')}`,
          perks: segments.length <= 1 ? 'Nonstop · Cabin + Check-in baggage' : `${segments.length - 1} stop(s)`,
          bookingUrl: carrierInfo.url,
          isLive: true,
        };
      });

      return {
        isLive: true,
        source: 'amadeus',
        originCity,
        destinationCity,
        originCode,
        destinationCode,
        departureDate: targetDate,
        offers,
      };
    } catch (err: any) {
      console.warn('[AmadeusFlightService] Live search fallback:', err?.message || err);
      return {
        isLive: false,
        source: 'fallback',
        originCity,
        destinationCity,
        originCode,
        destinationCode,
        departureDate: targetDate,
        offers: [],
        note: err?.message || 'Amadeus request failed',
      };
    }
  }
}

export const amadeusFlightService = new AmadeusFlightService();
