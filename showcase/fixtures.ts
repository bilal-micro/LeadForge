/**
 * Domain-authentic offline lead fixtures & dedup key helpers mirroring
 * `core/dedup.py` and `scrapers/gmaps/scraper.py`.
 */

import { LeadRecord, SOURCE_CATALOG, ScraperSourceKey } from './types';

const ARABIC_DIGIT_MAP: Record<string, string> = {
  '٠': '0', '١': '1', '٢': '2', '٣': '3', '٤': '4',
  '٥': '5', '٦': '6', '٧': '7', '٨': '8', '٩': '9',
};

export interface FixtureItem {
  lead: LeadRecord;
  duplicateKey?: string;
}

export function normalizePhone(raw: string): string {
  if (!raw) return '';
  const translated = raw.replace(/[٠-٩]/g, (d) => ARABIC_DIGIT_MAP[d] ?? d);
  let digits = translated.replace(/\D/g, '');
  if (digits.startsWith('00')) digits = digits.slice(2);
  return digits.length >= 7 ? digits : '';
}

export function buildPrimaryDedupKey(record: Partial<LeadRecord>): string {
  if (record.place_id && record.place_id.trim()) {
    return `place_id:${record.place_id.trim().toLowerCase()}`;
  }
  if (record.source_record_id && record.source_record_id.trim()) {
    return `source_id:${(record.source ?? 'src').toLowerCase()}:${record.source_record_id.trim().toLowerCase()}`;
  }
  const phone = normalizePhone(record.phone ?? '');
  if (phone) return `phone:${phone}`;
  if (record.url && record.url.trim()) {
    return `url:${record.url.trim().split('?')[0].replace(/\/$/, '').toLowerCase()}`;
  }
  return `composite:${(record.source ?? 'src').toLowerCase()}|${(record.title ?? '').trim().toLowerCase()}`;
}

export function makeLead(
  source: ScraperSourceKey,
  partial: Partial<LeadRecord> & { title: string; category: string },
): LeadRecord {
  const catalog = SOURCE_CATALOG.find((s) => s.key === source);
  return {
    source,
    record_type: partial.record_type ?? catalog?.recordType ?? 'business',
    title: partial.title,
    category: partial.category,
    phone: partial.phone ?? '',
    email: partial.email ?? '',
    website: partial.website ?? '',
    url: partial.url ?? '',
    place_id: partial.place_id ?? '',
    source_record_id: partial.source_record_id ?? '',
    address: partial.address ?? '',
    city: partial.city ?? '',
    region: partial.region ?? '',
    country: partial.country ?? '',
    lat: partial.lat ?? null,
    lon: partial.lon ?? null,
    rating: partial.rating ?? null,
    reviews_count: partial.reviews_count ?? null,
    budget: partial.budget ?? '',
    skills: partial.skills ?? [],
    scraped_at: new Date().toISOString(),
    raw_metadata: partial.raw_metadata ?? { simulated: true },
  };
}

export function buildSourceFixtures(source: ScraperSourceKey, query: string): FixtureItem[] {
  const tsNote = query.trim() || 'default';
  if (source === 'gmaps') {
    return [
      {
        lead: makeLead(source, {
          title: 'Al-Nile Dental Clinic',
          category: 'Dental clinic',
          phone: '+20 100 123 4567',
          city: 'Cairo',
          country: 'EG',
          rating: 4.8,
          reviews_count: 142,
          place_id: '0x14583fa60b21beeb:0x79dfb296e8423bba',
          url: 'https://www.google.com/maps/place/Al-Nile/@30.0444,31.2357',
        }),
      },
      {
        lead: makeLead(source, {
          title: 'Al-Nile Dental Clinic (Duplicate Phone)',
          category: 'Dental clinic',
          phone: '0020-100-123-4567',
          city: 'Cairo',
          country: 'EG',
          url: 'https://www.google.com/maps/place/Al-Nile-Dup/?utm_source=maps',
        }),
        duplicateKey: 'phone:201001234567',
      },
      {
        lead: makeLead(source, {
          title: 'Zamalek Care Medical Center',
          category: 'Medical clinic',
          phone: '+20 2 2735 8899',
          city: 'Cairo',
          country: 'EG',
          rating: 4.6,
          reviews_count: 89,
          place_id: '0x145840c5b4a1f001:0x1a2b3c4d5e6f7788',
        }),
      },
      {
        lead: makeLead(source, {
          title: 'Maadi Vision Eye Institute',
          category: 'Ophthalmology',
          phone: '+20 122 440 1920',
          city: 'Cairo',
          country: 'EG',
          rating: 4.9,
          reviews_count: 214,
          place_id: '0x14583892ab11c402:0x9f00112233445566',
        }),
      },
      {
        lead: makeLead(source, {
          title: 'Zamalek Care Medical (Dup Place ID)',
          category: 'Medical clinic',
          phone: '+20 2 2735 8800',
          city: 'Cairo',
          country: 'EG',
          place_id: '0x145840c5b4a1f001:0x1a2b3c4d5e6f7788',
        }),
        duplicateKey: 'place_id:0x145840c5b4a1f001:0x1a2b3c4d5e6f7788',
      },
      {
        lead: makeLead(source, {
          title: 'Heliopolis Ortho & Rehab Hub',
          category: 'Orthopedics',
          phone: '+20 109 887 6543',
          city: 'Cairo',
          country: 'EG',
          rating: 4.7,
          reviews_count: 118,
          place_id: '0x14581522de008811:0x44aa77bb99cc1100',
        }),
      },
    ];
  }

  if (source === 'freelancer' || source === 'mostaql' || source === 'truelancer' || source === 'workana') {
    const cityMap: Record<string, string> = {
      freelancer: 'Remote (Global)',
      mostaql: 'Riyadh / Remote',
      truelancer: 'Remote (India/EU)',
      workana: 'São Paulo / Remote',
    };
    const isArabic = source === 'mostaql';
    return [
      {
        lead: makeLead(source, {
          title: isArabic ? `بناء خط جمع بيانات - ${tsNote}` : `Build Resilient ETL Scraper (${tsNote})`,
          category: 'Data Extraction',
          source_record_id: `${source}-9012`,
          city: cityMap[source],
          budget: '$850 – $1,200',
          skills: ['Python', 'httpx', 'PostgreSQL'],
        }),
      },
      {
        lead: makeLead(source, {
          title: isArabic ? 'أتمتة سحب متاجر إلكترونية' : 'Playwright Lead Harvester + Webhook',
          category: 'Automation',
          source_record_id: `${source}-9044`,
          city: cityMap[source],
          budget: '$500 – $750',
          skills: ['Playwright', 'TypeScript', 'JSON'],
        }),
      },
      {
        lead: makeLead(source, {
          title: isArabic ? 'بناء خط جمع بيانات (مكرر)' : 'Build Resilient ETL Scraper (Mirror)',
          category: 'Data Extraction',
          source_record_id: `${source}-9012`,
          city: cityMap[source],
          budget: '$850 – $1,200',
        }),
        duplicateKey: `source_id:${source}:${source}-9012`,
      },
      {
        lead: makeLead(source, {
          title: isArabic ? 'تنظيف وتوحيد بيانات العملاء' : 'Deduplicate CRM Contact Pipeline',
          category: 'Data Engineering',
          source_record_id: `${source}-9081`,
          city: cityMap[source],
          budget: '$1,100',
          skills: ['Python', 'CSV', 'Regex'],
        }),
      },
      {
        lead: makeLead(source, {
          title: 'Scheduled API Sync + Slack Alerts',
          category: 'Backend API',
          source_record_id: `${source}-9107`,
          city: cityMap[source],
          budget: '$620',
          skills: ['Click', 'HMAC', 'Docker'],
        }),
      },
    ];
  }

  if (source === 'woocommerce_admin') {
    return [
      {
        lead: makeLead(source, {
          record_type: 'order',
          title: 'Order #4821 — Tariq Al-Harbi',
          category: 'Completed',
          phone: '+966 55 310 4421',
          city: 'Riyadh',
          budget: 'SAR 1,420.00',
          source_record_id: 'wc-4821',
        }),
      },
      {
        lead: makeLead(source, {
          record_type: 'order',
          title: 'Order #4822 — Mona El-Sayed',
          category: 'Processing',
          phone: '+20 100 778 9012',
          city: 'Alexandria',
          budget: 'SAR 685.00',
          source_record_id: 'wc-4822',
        }),
      },
      {
        lead: makeLead(source, {
          record_type: 'order',
          title: 'Order #4821 — Duplicate Sync Row',
          category: 'Completed',
          phone: '+966 55 310 4421',
          city: 'Riyadh',
          source_record_id: 'wc-4821',
        }),
        duplicateKey: 'source_id:woocommerce_admin:wc-4821',
      },
      {
        lead: makeLead(source, {
          record_type: 'order',
          title: 'Order #4825 — Khalid Mansour',
          category: 'Completed',
          phone: '+966 50 911 2248',
          city: 'Jeddah',
          budget: 'SAR 2,150.00',
          source_record_id: 'wc-4825',
        }),
      },
    ];
  }

  const dirCities: Record<string, [string, string, string]> = {
    thiqah_ksa: ['Riyadh', '+966 11 450 88', 'SA'],
    opensooq: ['Jeddah', '+966 12 661 33', 'SA'],
    dalylak: ['Damascus', '+963 11 221 55', 'SY'],
    syrtelephone: ['Aleppo', '+963 21 312 77', 'SY'],
  };
  const [city, phonePrefix, country] = dirCities[source] ?? ['Cairo', '+20 100 500 11', 'EG'];
  return [
    {
      lead: makeLead(source, {
        title: `Al-Sharq Service Center (${city})`,
        category: 'Automotive',
        phone: `${phonePrefix}10`,
        city,
        country,
        rating: 4.5,
        reviews_count: 64,
        source_record_id: `${source}-101`,
      }),
    },
    {
      lead: makeLead(source, {
        title: 'Noor Motors Workshop',
        category: 'Maintenance',
        phone: `${phonePrefix}24`,
        city,
        country,
        rating: 4.7,
        reviews_count: 91,
        source_record_id: `${source}-102`,
      }),
    },
    {
      lead: makeLead(source, {
        title: 'Al-Sharq Service Center (Dup Phone)',
        category: 'Automotive',
        phone: `${phonePrefix}10`,
        city,
        country,
      }),
      duplicateKey: `phone:${normalizePhone(`${phonePrefix}10`)}`,
    },
    {
      lead: makeLead(source, {
        title: 'United Inspection Hub',
        category: 'Inspection',
        phone: `${phonePrefix}88`,
        city,
        country,
        rating: 4.4,
        reviews_count: 47,
        source_record_id: `${source}-104`,
      }),
    },
    {
      lead: makeLead(source, {
        title: 'Al-Ameen Auto Agencies',
        category: 'Showroom',
        phone: `${phonePrefix}92`,
        city,
        country,
        rating: 4.8,
        reviews_count: 133,
        source_record_id: `${source}-105`,
      }),
    },
  ];
}
