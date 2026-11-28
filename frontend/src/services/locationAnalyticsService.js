import { getApiUrl } from '../utils/apiUrl.js';

const LOCATION_CONSENT_KEY = 'loopra_location_consent_v1';
const SELECTED_REGION_KEY = 'loopra_selected_region_v1';

export const LOOPRA_REGIONS = [
  'All India (Hindi)',
  'Uttar Pradesh',
  'Bihar',
  'Uttarakhand',
  'Himachal Pradesh',
  'Jharkhand',
  'Punjab',
  'Maharashtra',
  'Tamil Nadu',
  'Telangana',
  'Karnataka',
  'Kerala',
  'West Bengal',
  'Gujarat',
  'Rajasthan',
  'Madhya Pradesh',
  'Odisha',
  'Assam',
  'Haryana',
  'Chhattisgarh',
  'Delhi',
  'Global'
];

export const REGION_ID_TO_LABEL = {
  'all-india': 'All India (Hindi)',
  'state-uttar-pradesh': 'Uttar Pradesh',
  'state-bihar': 'Bihar',
  'state-uttarakhand': 'Uttarakhand',
  'state-himachal-pradesh': 'Himachal Pradesh',
  'state-jharkhand': 'Jharkhand',
  'state-punjab': 'Punjab',
  'state-maharashtra': 'Maharashtra',
  'state-tamil-nadu': 'Tamil Nadu',
  'state-telangana': 'Telangana',
  'state-karnataka': 'Karnataka',
  'state-kerala': 'Kerala',
  'state-west-bengal': 'West Bengal',
  'state-gujarat': 'Gujarat',
  'state-rajasthan': 'Rajasthan',
  'state-madhya-pradesh': 'Madhya Pradesh',
  'state-odisha': 'Odisha',
  'state-assam': 'Assam',
  'state-haryana': 'Haryana',
  'state-chhattisgarh': 'Chhattisgarh',
  'state-delhi': 'Delhi',
  'global': 'Global',
  // Backward-compatibility aliases for existing stored selections
  'in-hindi': 'All India (Hindi)',
  'in-bhojpuri': 'Bihar',
  'in-maithili': 'Bihar',
  'in-magahi': 'Bihar',
  'in-angika': 'Bihar',
  'in-garhwali': 'Uttarakhand',
  'in-kumaoni': 'Uttarakhand',
  'in-himachali': 'Himachal Pradesh',
  'in-jharkhand': 'Jharkhand',
  'in-punjab': 'Punjab',
  'in-maharashtra': 'Maharashtra',
  'in-tamil': 'Tamil Nadu',
  'in-telugu': 'Telangana',
  'in-karnataka': 'Karnataka',
  'in-kerala': 'Kerala',
  'in-bengal': 'West Bengal',
  'in-gujarat': 'Gujarat'
};

export const mapGeoToLoopraRegionId = ({ state = '', country = '', city = '', district = '' } = {}) => {
  const s = ` ${city} ${district} ${state} ${country} `.toLowerCase();

  // 1. Delhi / NCR
  if (/(delhi|new delhi|\bncr\b)/i.test(s)) return 'state-delhi';

  // 2. Uttarakhand
  if (/(uttarakhand|uttaranchal|dehradun|haridwar|rishikesh|roorkee|nainital|haldwani|almora|pithoragarh|chamoli|tehri|pauri|uttarkashi|rudrapur|kashipur|bageshwar|champawat|garhwal|kumaon)/i.test(s)) return 'state-uttarakhand';

  // 3. Himachal Pradesh
  if (/(himachal|shimla|manali|kullu|kangra|dharamshala|mandi|solan|chamba|hamirpur|una|bilaspur|kinnaur|lahaul|spiti|baddi)/i.test(s)) return 'state-himachal-pradesh';

  // 4. Uttar Pradesh
  if (/(uttar pradesh|lucknow|kanpur|varanasi|gorakhpur|noida|ghaziabad|prayagraj|allahabad|agra|meerut|bareilly|aligarh|moradabad|saharanpur|ayodhya|faizabad|jhansi|muzaffarnagar|mathura|azamgarh|ballia|ghazipur|jaunpur|deoria|\bmau\b|basti|mirzapur|purvanchal|awadh|braj)/i.test(s)) return 'state-uttar-pradesh';

  // 5. Bihar
  if (/(bihar|patna|gaya|bhagalpur|muzaffarpur|darbhanga|purnia|bihar sharif|arrah|\bara\b|begusarai|katihar|munger|chhapra|danapur|bettiah|saharsa|sasaram|hajipur|siwan|motihari|nawada|madhubani|samastipur|buxar|kishanganj|sitamarhi|champaran|mithila|magadh|\banga\b)/i.test(s)) return 'state-bihar';

  // 6. Jharkhand
  if (/(jharkhand|ranchi|jamshedpur|dhanbad|bokaro|deoghar|hazaribagh|giridih|ramgarh|medininagar|dumka|chaibasa|singhbhum|palamu)/i.test(s)) return 'state-jharkhand';

  // 7. Punjab / Chandigarh
  if (/(punjab|chandigarh|ludhiana|amritsar|jalandhar|patiala|bathinda|mohali|hoshiarpur|batala|pathankot|moga|abohar)/i.test(s)) return 'state-punjab';

  // 8. Haryana
  if (/(haryana|faridabad|gurugram|gurgaon|panipat|ambala|yamunanagar|rohtak|hisar|karnal|sonipat|panchkula|bhiwani|sirsa|rewari)/i.test(s)) return 'state-haryana';

  // 9. Rajasthan
  if (/(rajasthan|jaipur|jodhpur|kota|bikaner|ajmer|udaipur|bhilwara|alwar|bharatpur|sikar|pali|ganganagar|kishangarh|marwar|mewar)/i.test(s)) return 'state-rajasthan';

  // 10. Madhya Pradesh
  if (/(madhya pradesh|bhopal|indore|jabalpur|gwalior|ujjain|sagar|dewas|satna|ratlam|rewa|katni|singrauli|burhanpur|khandwa|malwa|bundelkhand)/i.test(s)) return 'state-madhya-pradesh';

  // 11. Chhattisgarh
  if (/(chhattisgarh|raipur|bhilai|bilaspur|korba|rajnandgaon|raigarh|jagdalpur|ambikapur|dhamtari|bastar)/i.test(s)) return 'state-chhattisgarh';

  // 12. Maharashtra
  if (/(maharashtra|mumbai|pune|nagpur|thane|nashik|kalyan|aurangabad|chhatrapati sambhajinagar|solapur|amravati|navi mumbai|kolhapur|nanded|sangli|jalgaon)/i.test(s)) return 'state-maharashtra';

  // 13. Gujarat
  if (/(gujarat|ahmedabad|surat|vadodara|rajkot|bhavnagar|jamnagar|junagadh|gandhinagar|anand|navsari|morbi|nadiad|bharuch|kutch)/i.test(s)) return 'state-gujarat';

  // 14. Karnataka (Checked before Bengal to avoid Bengaluru substring collision)
  if (/(karnataka|bengaluru|bangalore|mysuru|mysore|hubballi|dharwad|mangaluru|mangalore|belagavi|kalaburagi|gulbarga|davanagere|udupi)/i.test(s)) return 'state-karnataka';

  // 15. West Bengal
  if (/(west bengal|\bbengal\b|kolkata|howrah|durgapur|asansol|siliguri|bardhaman|malda|kharagpur|darjeeling|jalpaiguri|cooch behar)/i.test(s)) return 'state-west-bengal';

  // 15. Odisha
  if (/(odisha|orissa|bhubaneswar|cuttack|rourkela|berhampur|sambalpur|puri|balasore|bhadrak|baripada)/i.test(s)) return 'state-odisha';

  // 16. Assam
  if (/(assam|guwahati|silchar|dibrugarh|jorhat|nagaon|tinsukia|tezpur|bongaigaon|dhubri|barpeta)/i.test(s)) return 'state-assam';

  // 17. Tamil Nadu
  if (/(tamil nadu|tamilnadu|chennai|coimbatore|madurai|tiruchirappalli|salem|tiruppur|erode|vellore|thoothukudi|dindigul|thanjavur)/i.test(s)) return 'state-tamil-nadu';

  // 18. Telangana / Andhra Pradesh
  if (/(telangana|andhra|hyderabad|visakhapatnam|vijayawada|guntur|warangal|nizamabad|khammam|karimnagar|nellore|kurnool|tirupati)/i.test(s)) return 'state-telangana';

  // 19. Karnataka
  if (/(karnataka|bengaluru|bangalore|mysuru|mysore|hubballi|dharwad|mangaluru|mangalore|belagavi|kalaburagi|gulbarga|davanagere|udupi)/i.test(s)) return 'state-karnataka';

  // 20. Kerala
  if (/(kerala|thiruvananthapuram|trivandrum|kochi|cochin|kozhikode|calicut|kollam|thrissur|kannur|alappuzha|kottayam|palakkad)/i.test(s)) return 'state-kerala';

  // 21. Global fallback for non-India
  if (country && !s.includes('india')) return 'global';

  return 'all-india';
};

export const mapGeoToLoopraRegion = (geo = {}) => {
  const id = mapGeoToLoopraRegionId(geo);
  return REGION_ID_TO_LABEL[id] || 'All India (Hindi)';
};

export const resolveSubregionName = ({ state = '', country = '', city = '', district = '' } = {}) => {
  const s = `${city} ${district} ${state} ${country}`.toLowerCase();
  if (/(dehradun|rishikesh|haridwar|tehri|pauri|chamoli|uttarkashi|rudraprayag|garhwal)/i.test(s)) return 'Garhwal';
  if (/(nainital|haldwani|almora|pithoragarh|bageshwar|champawat|udham singh nagar|kumaon)/i.test(s)) return 'Kumaon';
  if (/(himachal|shimla|manali|kullu|kangra|dharamshala|mandi|solan|chamba)/i.test(s)) return 'Himachal (Pahadi)';
  if (/(varanasi|gorakhpur|azamgarh|ballia|ghazipur|jaunpur|deoria|mau|basti|mirzapur|prayagraj|purvanchal)/i.test(s)) return 'Purvanchal / Bhojpuri';
  if (/(darbhanga|madhubani|samastipur|begusarai|saharsa|supaul|mithila)/i.test(s)) return 'Mithilanchal';
  if (/(patna|gaya|nalanda|nawada|aurangabad|jehanabad|magadh)/i.test(s)) return 'Magadh';
  if (/(bhagalpur|munger|banka|jamui|lakhisarai|anga)/i.test(s)) return 'Anga';
  if (/(champaran|motihari|bettiah|saran|chhapra|siwan|gopalganj|bhojpur|ara|buxar)/i.test(s)) return 'West Bihar / Bhojpuri';
  if (/(jharkhand|ranchi|jamshedpur|dhanbad|bokaro)/i.test(s)) return 'Jharkhand';
  if (/(siliguri|darjeeling|jalpaiguri|north bengal)/i.test(s)) return 'North Bengal';
  if (district) return district;
  if (state) return state;
  return '';
};

export const locationAnalyticsService = {
  getConsentStatus() {
    if (typeof window === 'undefined' || !window.localStorage) return null;
    try {
      return localStorage.getItem(LOCATION_CONSENT_KEY);
    } catch (_) {
      return null;
    }
  },

  setConsentStatus(status) {
    if (typeof window === 'undefined' || !window.localStorage) return;
    try {
      localStorage.setItem(LOCATION_CONSENT_KEY, status);
    } catch (_) {}
  },

  getSavedRegion() {
    if (typeof window === 'undefined' || !window.localStorage) return 'India (Hindi)';
    try {
      return localStorage.getItem(SELECTED_REGION_KEY) || 'India (Hindi)';
    } catch (_) {
      return 'India (Hindi)';
    }
  },

  setSavedRegion(region) {
    if (typeof window === 'undefined' || !window.localStorage) return;
    try {
      localStorage.setItem(SELECTED_REGION_KEY, region || 'India (Hindi)');
    } catch (_) {}
  },

  async getPermissionState() {
    try {
      if (typeof navigator !== 'undefined' && navigator.permissions?.query) {
        const status = await navigator.permissions.query({ name: 'geolocation' });
        return status?.state || 'prompt'; // 'prompt' | 'granted' | 'denied'
      }
    } catch (_) {}
    const saved = this.getConsentStatus();
    if (saved === 'granted') return 'granted';
    if (saved === 'denied') return 'denied';
    return 'prompt';
  },

  async reverseGeocode(lat, lng) {
    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 6000);
      const res = await fetch(
        `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${encodeURIComponent(lat)}&lon=${encodeURIComponent(lng)}`,
        {
          headers: { 'Accept': 'application/json' },
          signal: controller.signal
        }
      );
      clearTimeout(timeoutId);
      if (!res.ok) {
        return {
          city: '',
          district: '',
          state: '',
          country: '',
          subregion: '',
          formattedAddress: ''
        };
      }
      const data = await res.json();
      const addr = data?.address || {};
      const city = addr.city || addr.town || addr.village || addr.suburb || addr.municipality || addr.hamlet || '';
      const district = addr.state_district || addr.county || addr.district || '';
      const state = addr.state || addr.region || addr.province || '';
      const country = addr.country || '';
      const subregion = resolveSubregionName({ state, country, city, district });
      return {
        city,
        district,
        state,
        country,
        subregion,
        formattedAddress: data?.display_name || [city, district, state, country].filter(Boolean).join(', ')
      };
    } catch (_) {
      return { city: '', district: '', state: '', country: '', subregion: '', formattedAddress: '' };
    }
  },

  /**
   * Called on every app open or resume if location permission has already been granted.
   * Silently captures fresh high-accuracy position and syncs to backend + Admin Dashboard.
   */
  async checkAndSyncExactLocation({ token = null, sessionId = null } = {}) {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      return { success: false, reason: 'unavailable' };
    }

    const consent = this.getConsentStatus();
    const permState = await this.getPermissionState();

    const isPermitted = permState === 'granted' || consent === 'granted';
    if (!isPermitted) {
      return { success: false, reason: 'unpermitted', permState };
    }

    return new Promise((resolve) => {
      navigator.geolocation.getCurrentPosition(
        async (position) => {
          try {
            const { latitude, longitude, accuracy } = position.coords || {};
            this.setConsentStatus('granted');

            const geo = await this.reverseGeocode(latitude, longitude);
            const regionId = mapGeoToLoopraRegionId(geo);
            const regionLabel = REGION_ID_TO_LABEL[regionId] || 'India (Hindi)';
            this.setSavedRegion(regionLabel);

            // Save region metadata for RegionalMusicSection and notify via custom event
            const displayLabel = geo.city
              ? `${geo.city}${geo.district ? ` (${geo.district})` : ''}, ${geo.state || geo.country}`
              : (geo.district || geo.state || geo.country);

            const regionMeta = {
              regionId,
              source: 'gps',
              label: displayLabel,
              coords: { lat: latitude, lng: longitude }
            };

            try {
              localStorage.setItem('loopra_user_region_v2', JSON.stringify(regionMeta));
              localStorage.setItem('loopra_user_region', regionId);
            } catch (_) {}

            if (typeof window !== 'undefined') {
              window.dispatchEvent(new CustomEvent('loopra:region:detected', {
                detail: { regionId, label: displayLabel, source: 'gps', coords: { lat: latitude, lng: longitude } }
              }));
            }

            // Report exact location to backend / Socket.io for Admin Dashboard
            const headers = { 'Content-Type': 'application/json' };
            if (token) headers['Authorization'] = `Bearer ${token}`;

            const res = await fetch(getApiUrl('/api/analytics/location'), {
              method: 'POST',
              headers,
              body: JSON.stringify({
                latitude,
                longitude,
                accuracyMeters: accuracy,
                city: geo.city,
                district: geo.district,
                state: geo.state,
                country: geo.country,
                subregion: geo.subregion,
                formattedAddress: geo.formattedAddress,
                consentGiven: true,
                sessionId
              })
            });
            const data = await res.json().catch(() => ({}));
            resolve({
              success: Boolean(res.ok && data.success),
              location: data.location || geo,
              region: regionLabel,
              regionId,
              coordinates: { latitude, longitude, accuracy }
            });
          } catch (err) {
            resolve({ success: false, reason: 'sync_failed' });
          }
        },
        (err) => {
          if (err?.code === err?.PERMISSION_DENIED || err?.code === 1) {
            this.setConsentStatus('denied');
            resolve({ success: false, reason: 'denied', permissionState: 'denied' });
          } else if (err?.code === err?.TIMEOUT || err?.code === 3) {
            resolve({ success: false, reason: 'timeout' });
          } else {
            resolve({ success: false, reason: 'unavailable' });
          }
        },
        { enableHighAccuracy: true, timeout: 12000, maximumAge: 0 }
      );
    });
  },

  async requestAndSaveLocation({ token = null, sessionId = null } = {}) {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      return { success: false, reason: 'unavailable' };
    }

    const permState = await this.getPermissionState();
    if (import.meta.env?.DEV) {
      console.debug('[Loopra Geolocation] Permission state:', permState);
    }

    if (permState === 'denied') {
      this.setConsentStatus('denied');
      return { success: false, reason: 'denied', permissionState: 'denied' };
    }

    return new Promise((resolve) => {
      navigator.geolocation.getCurrentPosition(
        async (position) => {
          try {
            const { latitude, longitude, accuracy } = position.coords || {};
            this.setConsentStatus('granted');
            const geo = await this.reverseGeocode(latitude, longitude);
            const regionId = mapGeoToLoopraRegionId(geo);
            const regionLabel = REGION_ID_TO_LABEL[regionId] || 'India (Hindi)';
            this.setSavedRegion(regionLabel);

            const displayLabel = geo.city
              ? `${geo.city}${geo.district ? ` (${geo.district})` : ''}, ${geo.state || geo.country}`
              : (geo.district || geo.state || geo.country);

            const regionMeta = {
              regionId,
              source: 'gps',
              label: displayLabel,
              coords: { lat: latitude, lng: longitude }
            };

            try {
              localStorage.setItem('loopra_user_region_v2', JSON.stringify(regionMeta));
              localStorage.setItem('loopra_user_region', regionId);
            } catch (_) {}

            if (typeof window !== 'undefined') {
              window.dispatchEvent(new CustomEvent('loopra:region:detected', {
                detail: { regionId, label: displayLabel, source: 'gps', coords: { lat: latitude, lng: longitude } }
              }));
            }

            const headers = { 'Content-Type': 'application/json' };
            if (token) headers['Authorization'] = `Bearer ${token}`;

            const res = await fetch(getApiUrl('/api/analytics/location'), {
              method: 'POST',
              headers,
              body: JSON.stringify({
                latitude,
                longitude,
                accuracyMeters: accuracy,
                city: geo.city,
                district: geo.district,
                state: geo.state,
                country: geo.country,
                subregion: geo.subregion,
                formattedAddress: geo.formattedAddress,
                consentGiven: true,
                sessionId
              })
            });
            const data = await res.json().catch(() => ({}));
            resolve({
              success: Boolean(res.ok && data.success),
              location: data.location || geo,
              region: regionLabel,
              regionId
            });
          } catch (err) {
            resolve({ success: false, reason: 'save_failed' });
          }
        },
        (err) => {
          if (err?.code === err?.PERMISSION_DENIED || err?.code === 1) {
            if (import.meta.env?.DEV) {
              console.debug('[Loopra Geolocation] Permission denied by user/browser.');
            }
            this.setConsentStatus('denied');
            resolve({ success: false, reason: 'denied', permissionState: 'denied' });
          } else if (err?.code === err?.TIMEOUT || err?.code === 3) {
            if (import.meta.env?.DEV) {
              console.debug('[Loopra Geolocation] Request timed out.');
            }
            resolve({ success: false, reason: 'timeout' });
          } else {
            if (import.meta.env?.DEV) {
              console.debug('[Loopra Geolocation] Position unavailable:', err?.message);
            }
            resolve({ success: false, reason: 'unavailable' });
          }
        },
        { enableHighAccuracy: true, timeout: 12000, maximumAge: 0 }
      );
    });
  }
};
