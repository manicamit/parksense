"""
ParkSense AI — Stage 2: Mappls API Enrichment
Adds congestion quantification via Distance Matrix, Snap to Road, Nearby POIs, Reverse Geocoding.

Requires: MAPPLS_CLIENT_ID and MAPPLS_CLIENT_SECRET env vars (or set below)
"""

import pandas as pd
import numpy as np
import requests
import json
import os
import time
import sys

# =============================================================================
# CONFIG
# =============================================================================
BASE_DIR = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
OUTPUT_DIR = os.path.join(BASE_DIR, 'parksense', 'dashboard', 'output')
HOTSPOTS_FILE = os.path.join(OUTPUT_DIR, 'top_hotspots.json')

# Mappls API credentials — set via env or hardcode for hackathon
MAPPLS_CLIENT_ID = os.environ.get('MAPPLS_CLIENT_ID', '')
MAPPLS_CLIENT_SECRET = os.environ.get('MAPPLS_CLIENT_SECRET', '')
MAPPLS_API_KEY = os.environ.get('MAPPLS_API_KEY', '')

# API endpoints
TOKEN_URL = 'https://outpost.mappls.com/api/security/oauth/token'
REVGEOCODE_URL = 'https://search.mappls.com/search/address/rev-geocode'
NEARBY_URL = 'https://search.mappls.com/search/places/nearby/json'
AUTOSUGGEST_URL = 'https://search.mappls.com/search/places/autosuggest/json'
DISTANCE_MATRIX_URL = 'https://route.mappls.com/route/dm/distance_matrix/driving/'
DISTANCE_MATRIX_ETA_URL = 'https://route.mappls.com/route/dm/distance_matrix_eta/driving/'

# Rate limiting
API_DELAY = 0.3  # seconds between requests

print("=" * 60)
print("PARKSENSE AI — Stage 2: Mappls API Enrichment")
print("=" * 60)

# =============================================================================
# AUTH: Get access token
# =============================================================================
def get_mappls_token():
    """Get OAuth2 token or return static API key."""
    # 1. Use MAPPLS_API_KEY directly if provided
    if MAPPLS_API_KEY:
        print("✅ Using MAPPLS_API_KEY directly as static API key.")
        return MAPPLS_API_KEY
    
    # 2. Treat MAPPLS_CLIENT_ID as static API key if MAPPLS_CLIENT_SECRET is not set
    if MAPPLS_CLIENT_ID and not MAPPLS_CLIENT_SECRET:
        print("✅ Treating MAPPLS_CLIENT_ID as static API key (no secret provided).")
        return MAPPLS_CLIENT_ID

    # 3. Otherwise, fall back to OAuth2 token generation
    if not MAPPLS_CLIENT_ID or not MAPPLS_CLIENT_SECRET:
        print("⚠️  MAPPLS credentials not set. Run with:")
        print("    export MAPPLS_API_KEY='your_static_api_key'")
        print("  Or for OAuth2:")
        print("    export MAPPLS_CLIENT_ID='your_id'")
        print("    export MAPPLS_CLIENT_SECRET='your_secret'")
        return None
    
    try:
        resp = requests.post(TOKEN_URL, data={
            'grant_type': 'client_credentials',
            'client_id': MAPPLS_CLIENT_ID,
            'client_secret': MAPPLS_CLIENT_SECRET,
        }, timeout=10)
        
        if resp.status_code == 200:
            data = resp.json()
            token = data.get('access_token')
            print(f"✅ Mappls token obtained (expires in {data.get('expires_in', '?')}s)")
            return token
        else:
            print(f"❌ Token request failed: {resp.status_code} {resp.text}")
            return None
    except Exception as e:
        print(f"❌ Token request error: {e}")
        return None


# =============================================================================
# API FUNCTIONS
# =============================================================================
def reverse_geocode(lat, lng, token):
    """Get structured address from coordinates."""
    try:
        is_static = '.' not in token
        params = {'lat': lat, 'lng': lng}
        headers = {}
        if is_static:
            params['access_token'] = token
        else:
            headers['Authorization'] = f'Bearer {token}'
            
        resp = requests.get(REVGEOCODE_URL, params=params, headers=headers, timeout=10)
        if resp.status_code == 200:
            data = resp.json()
            results = data.get('results', [{}])
            if results:
                r = results[0]
                return {
                    'formatted_address': r.get('formatted_address', ''),
                    'locality': r.get('locality', ''),
                    'sub_locality': r.get('subLocality', r.get('sub_locality', '')),
                    'district': r.get('district', ''),
                    'city': r.get('city', r.get('state', '')),
                    'area': r.get('area', ''),
                }
        return None
    except Exception as e:
        return None


def nearby_places(lat, lng, keyword, token, radius=500):
    """Find nearby POIs around a location."""
    try:
        is_static = '.' not in token
        params = {
            'keywords': keyword,
            'refLocation': f'{lat},{lng}',
            'radius': radius,
        }
        headers = {}
        if is_static:
            params['access_token'] = token
        else:
            headers['Authorization'] = f'Bearer {token}'
            
        resp = requests.get(NEARBY_URL, params=params, headers=headers, timeout=10)
        if resp.status_code == 200:
            data = resp.json()
            places = data.get('suggestedLocations', [])
            return len(places), places[:3]  # count + top 3
        return 0, []
    except Exception as e:
        return 0, []


def autosuggest_landmark(lat, lng, token):
    """Get nearest recognizable landmark name for a coordinate."""
    try:
        is_static = '.' not in token
        params = {
            'bridge': '',
            'query': 'landmark',
            'location': f'{lat},{lng}',
        }
        headers = {}
        if is_static:
            params['access_token'] = token
        else:
            headers['Authorization'] = f'Bearer {token}'

        resp = requests.get(AUTOSUGGEST_URL, params=params, headers=headers, timeout=10)
        if resp.status_code == 200:
            data = resp.json()
            suggestions = data.get('suggestedLocations', [])
            if suggestions:
                return suggestions[0].get('placeName', '')
        return None
    except Exception:
        return None


def _distance_matrix_call(url_base, origin_lat, origin_lng, dest_points, token):
    """Internal helper for distance matrix calls (static or ETA)."""
    try:
        is_static = '.' not in token
        coords = f"{origin_lng},{origin_lat}"
        for dlat, dlng in dest_points:
            coords += f";{dlng},{dlat}"

        url = url_base + coords
        params = {}
        headers = {}
        if is_static:
            params['access_token'] = token
        else:
            headers['Authorization'] = f'Bearer {token}'

        resp = requests.get(url, params=params, headers=headers, timeout=15)
        if resp.status_code == 200:
            data = resp.json()
            results = data.get('results', {})
            durations = results.get('durations', [[]])[0] if 'durations' in results else []
            distances = results.get('distances', [[]])[0] if 'distances' in results else []
            return {'durations': durations, 'distances': distances}
        return None
    except Exception:
        return None


def distance_matrix_static(origin_lat, origin_lng, dest_points, token):
    """Get free-flow (no traffic) travel times."""
    return _distance_matrix_call(DISTANCE_MATRIX_URL, origin_lat, origin_lng, dest_points, token)


def distance_matrix_eta(origin_lat, origin_lng, dest_points, token):
    """Get live-traffic-aware travel times."""
    return _distance_matrix_call(DISTANCE_MATRIX_ETA_URL, origin_lat, origin_lng, dest_points, token)


# =============================================================================
# MAIN ENRICHMENT PIPELINE
# =============================================================================
def main():
    # Load hotspots
    if not os.path.exists(HOTSPOTS_FILE):
        print(f"❌ Hotspots file not found: {HOTSPOTS_FILE}")
        print("   Run stage1_core_analysis.py first!")
        sys.exit(1)
    
    with open(HOTSPOTS_FILE) as f:
        hotspots = json.load(f)
    
    print(f"\n📍 Loaded {len(hotspots)} hotspots for enrichment")
    
    # Get Mappls token
    token = get_mappls_token()
    if not token:
        print("\n⚠️  Running in OFFLINE mode — generating synthetic enrichment data")
        print("   (Set MAPPLS credentials and re-run for real API data)")
        generate_synthetic_enrichment(hotspots)
        return
    
    # Enrich each hotspot
    enriched = []
    poi_categories = ['metro station', 'school', 'hospital', 'mall', 'market', 'bus stop',
                      'parking', 'traffic signal']
    
    for i, h in enumerate(hotspots):
        print(f"\n  [{i+1}/{len(hotspots)}] Enriching cluster {h['cluster_id']} "
              f"({h['centroid_lat']:.4f}, {h['centroid_lng']:.4f})")
        
        lat, lng = h['centroid_lat'], h['centroid_lng']
        
        # 1. Reverse Geocode
        geo = reverse_geocode(lat, lng, token)
        if geo:
            h.update({f'geo_{k}': v for k, v in geo.items()})
            print(f"    📍 {geo.get('formatted_address', '')[:60]}")
        time.sleep(API_DELAY)
        
        # 1b. Autosuggest Landmark Name
        landmark = autosuggest_landmark(lat, lng, token)
        if landmark:
            h['landmark_name'] = landmark
            print(f"    🏛️  Landmark: {landmark[:50]}")
        else:
            h['landmark_name'] = ''
        time.sleep(API_DELAY)
        
        # 2. Nearby POIs (expanded with parking + traffic signals)
        total_pois = 0
        poi_details = {}
        for cat in poi_categories:
            count, places = nearby_places(lat, lng, cat, token, radius=500)
            poi_details[f'nearby_{cat.replace(" ", "_")}'] = count
            total_pois += count
            time.sleep(API_DELAY)
        
        h['total_nearby_pois'] = total_pois
        h.update(poi_details)
        has_parking = poi_details.get('nearby_parking', 0)
        has_signal = poi_details.get('nearby_traffic_signal', 0)
        print(f"    🏪 {total_pois} POIs | 🅿️  {has_parking} parking | 🚦 {has_signal} signals")
        
        # Flag: no legal parking nearby → explains why illegal parking happens
        h['no_legal_parking'] = 1 if has_parking == 0 else 0
        
        # 3. Distance Matrix — STATIC (free-flow) routing
        offsets = [
            (lat + 0.002, lng),       # ~220m North
            (lat - 0.002, lng),       # ~220m South
            (lat, lng + 0.002),       # ~180m East
            (lat, lng - 0.002),       # ~180m West
        ]
        dm_static = distance_matrix_static(lat, lng, offsets, token)
        time.sleep(API_DELAY)
        
        # 4. Distance Matrix — LIVE TRAFFIC ETA
        dm_live = distance_matrix_eta(lat, lng, offsets, token)
        time.sleep(API_DELAY)
        
        # Compute CDI from static baseline
        if dm_static and dm_static['durations']:
            static_dur = np.mean([d for d in dm_static['durations'] if d and d > 0])
            static_dist = np.mean([d for d in dm_static['distances'] if d and d > 0]) if dm_static['distances'] else 0
            h['static_approach_time_sec'] = round(static_dur, 1)
            h['avg_approach_distance_m'] = round(static_dist, 1)
        else:
            static_dur = 25  # fallback baseline
            h['static_approach_time_sec'] = None
            h['avg_approach_distance_m'] = None
        
        # Compute live traffic CDI
        if dm_live and dm_live['durations']:
            live_dur = np.mean([d for d in dm_live['durations'] if d and d > 0])
            h['live_approach_time_sec'] = round(live_dur, 1)
            # CDI = live traffic time / static free-flow time
            cdi = live_dur / max(static_dur, 1)
            h['congestion_delay_index'] = round(cdi, 3)
            h['avg_approach_time_sec'] = round(live_dur, 1)
            print(f"    🚗 Static: {static_dur:.0f}s | Live: {live_dur:.0f}s | CDI: {cdi:.2f}x")
        elif dm_static and dm_static['durations']:
            # If live failed, fall back to static vs baseline
            h['live_approach_time_sec'] = None
            cdi = static_dur / 25.0
            h['congestion_delay_index'] = round(cdi, 3)
            h['avg_approach_time_sec'] = round(static_dur, 1)
            print(f"    🚗 Static only: {static_dur:.0f}s, CDI: {cdi:.2f}x")
        else:
            h['static_approach_time_sec'] = None
            h['live_approach_time_sec'] = None
            h['avg_approach_time_sec'] = None
            h['avg_approach_distance_m'] = None
            h['congestion_delay_index'] = 1.0
        
        enriched.append(h)
    
    # Save enriched data
    save_enriched(enriched)


def generate_synthetic_enrichment(hotspots):
    """Generate plausible synthetic enrichment when API is unavailable."""
    np.random.seed(42)
    
    for h in hotspots:
        # Synthetic POI counts (correlated with violation density)
        density_factor = min(h['violation_count'] / 1000, 5)
        h['total_nearby_pois'] = int(np.random.poisson(3 + density_factor))
        h['nearby_metro_station'] = int(np.random.binomial(1, 0.3))
        h['nearby_school'] = int(np.random.poisson(1.5))
        h['nearby_hospital'] = int(np.random.poisson(0.8))
        h['nearby_mall'] = int(np.random.poisson(0.5 + density_factor * 0.2))
        h['nearby_market'] = int(np.random.poisson(1.0 + density_factor * 0.3))
        h['nearby_bus_stop'] = int(np.random.poisson(2.0))
        
        # Synthetic congestion delay index (1.0 = free flow, >2.0 = severe)
        # Higher for clusters with more violations
        base_cdi = 1.2 + (h['violation_count'] / max(h['violation_count'] for h2 in hotspots)) * 2.5
        h['congestion_delay_index'] = round(base_cdi + np.random.normal(0, 0.3), 3)
        h['avg_approach_time_sec'] = round(25 * h['congestion_delay_index'] + np.random.normal(0, 5), 1)
        h['avg_approach_distance_m'] = round(200 + np.random.normal(0, 30), 1)
        
        # Synthetic reverse geocode
        h['geo_locality'] = h.get('top_location', 'Unknown').split(',')[0] if h.get('top_location') else 'Unknown'
    
    save_enriched(hotspots)


def save_enriched(hotspots):
    """Save enriched hotspots and compute final priority score."""
    df = pd.DataFrame(hotspots)
    
    # Compute final priority score with Mappls enrichment
    from sklearn.preprocessing import MinMaxScaler
    scaler = MinMaxScaler()
    
    if len(df) > 1:
        # Normalize new features
        df['norm_violation_density'] = scaler.fit_transform(df[['violation_count']])
        
        cdi_col = df['congestion_delay_index'].fillna(1.0).clip(0.5, 5.0)
        df['norm_congestion_delay'] = scaler.fit_transform(cdi_col.values.reshape(-1, 1))
        
        poi_col = df['total_nearby_pois'].fillna(0)
        df['norm_poi_proximity'] = scaler.fit_transform(poi_col.values.reshape(-1, 1))
        
        peak_col = df['peak_hour_ratio'].fillna(0.5)
        df['norm_peak_concentration'] = scaler.fit_transform(peak_col.values.reshape(-1, 1))
        
        # FINAL WEIGHTED PRIORITY SCORE
        df['final_priority_score'] = (
            0.30 * df['norm_violation_density'] +
            0.25 * df['norm_congestion_delay'] +
            0.20 * df['norm_poi_proximity'] +
            0.15 * df['norm_peak_concentration'] +
            0.10 * df.get('norm_event_correlation', 0)
        )
    else:
        df['final_priority_score'] = 1.0
    
    # Re-rank
    df = df.sort_values('final_priority_score', ascending=False).reset_index(drop=True)
    df['final_rank'] = df.index + 1
    
    # Enforcement recommendation
    def get_recommendation(row):
        cdi = row.get('congestion_delay_index', 1.0)
        violations = row.get('violation_count', 0)
        peak_ratio = row.get('peak_hour_ratio', 0.5)
        
        if cdi > 2.5 and violations > 100:
            return 'CRITICAL — Deploy permanent enforcement team + towing'
        elif cdi > 2.0 or violations > 500:
            return 'HIGH — Dedicated patrol + CCTV monitoring'
        elif cdi > 1.5 or violations > 100:
            return 'MEDIUM — Regular patrol + signage improvement'
        else:
            return 'LOW — Periodic checks + awareness campaign'
    
    df['enforcement_recommendation'] = df.apply(get_recommendation, axis=1)
    
    # Best enforcement window
    def get_window(row):
        peak = row.get('peak_hour', 9)
        if 7 <= peak <= 10:
            return 'Morning Rush (7:00-10:00 AM)'
        elif 11 <= peak <= 15:
            return 'Midday (11:00 AM - 3:00 PM)'
        elif 16 <= peak <= 20:
            return 'Evening Rush (4:00-8:00 PM)'
        else:
            return 'Night/Early Morning'
    
    df['best_enforcement_window'] = df.apply(get_window, axis=1)
    
    # Save
    df.to_csv(os.path.join(OUTPUT_DIR, 'enriched_hotspots.csv'), index=False)
    df.to_json(os.path.join(OUTPUT_DIR, 'enriched_hotspots.json'), orient='records', indent=2)
    
    # Print final rankings
    print(f"\n{'=' * 70}")
    print("FINAL ENFORCEMENT PRIORITY RANKINGS (with Congestion Impact)")
    print(f"{'=' * 70}")
    print(f"{'Rank':<5}{'Violations':<11}{'CDI':<6}{'POIs':<5}{'Score':<7}{'Recommendation'}")
    print("-" * 70)
    
    for _, row in df.head(20).iterrows():
        rec = str(row['enforcement_recommendation'])[:30]
        print(f"{row['final_rank']:<5}{row['violation_count']:<11}"
              f"{row.get('congestion_delay_index', 0):<6.2f}"
              f"{row.get('total_nearby_pois', 0):<5}"
              f"{row['final_priority_score']:<7.3f}{rec}")
    
    print(f"\n✅ Enrichment complete!")
    print(f"   Saved: enriched_hotspots.csv/json ({len(df)} hotspots)")
    print(f"   Next: Run stage3_event_correlation.py")


if __name__ == '__main__':
    main()
