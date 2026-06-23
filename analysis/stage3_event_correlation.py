"""
ParkSense AI — Stage 3: Event Correlation + Final Scoring
Cross-correlates parking violation hotspots with ASTraM event data
to measure parking-congestion impact.
"""

import pandas as pd
import numpy as np
import json
import os
import sys

# =============================================================================
# CONFIG
# =============================================================================
BASE_DIR = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
EVENT_CSV = os.path.join(BASE_DIR, 'Astram event data_anonymized - Astram event data_anonymizedb40ac87.csv')
OUTPUT_DIR = os.path.join(BASE_DIR, 'parksense', 'dashboard', 'output')
ENRICHED_FILE = os.path.join(OUTPUT_DIR, 'enriched_hotspots.json')

# Spatial proximity threshold in degrees (~200m)
SPATIAL_THRESHOLD = 0.002
# Temporal proximity threshold in hours
TEMPORAL_THRESHOLD = 2

print("=" * 60)
print("PARKSENSE AI — Stage 3: Event Correlation")
print("=" * 60)

# =============================================================================
# Load Data
# =============================================================================
if not os.path.exists(ENRICHED_FILE):
    print(f"❌ Enriched hotspots not found: {ENRICHED_FILE}")
    print("   Run stage2_mappls_enrichment.py first!")
    sys.exit(1)

with open(ENRICHED_FILE) as f:
    hotspots = json.load(f)
hotspots_df = pd.DataFrame(hotspots)
print(f"\n📍 Loaded {len(hotspots_df)} enriched hotspots")

# Load event data
print(f"📋 Loading event data...")
events_df = pd.read_csv(EVENT_CSV, low_memory=False)
print(f"   Raw event records: {len(events_df):,}")
print(f"   Event columns: {list(events_df.columns)}")

# Parse event datetime
datetime_cols = [c for c in events_df.columns if 'date' in c.lower() or 'time' in c.lower() or 'created' in c.lower()]
if datetime_cols:
    events_df['event_datetime'] = pd.to_datetime(events_df[datetime_cols[0]], errors='coerce')
    print(f"   Using datetime column: {datetime_cols[0]}")

# Filter events with coordinates
events_df = events_df.dropna(subset=['latitude', 'longitude'])
# Bengaluru bbox
events_df = events_df[(events_df['latitude'] > 12.7) & (events_df['latitude'] < 13.2) &
                      (events_df['longitude'] > 77.4) & (events_df['longitude'] < 77.8)]
print(f"   Events with valid Bengaluru coords: {len(events_df):,}")

# =============================================================================
# Event Type Analysis
# =============================================================================
print(f"\n📊 Event type distribution:")
event_type_col = None
for col in ['event_type', 'type', 'category', 'sub_event_type', 'incident_type']:
    if col in events_df.columns:
        event_type_col = col
        break

if event_type_col:
    evt_counts = events_df[event_type_col].value_counts()
    for et, count in evt_counts.head(10).items():
        print(f"   {et}: {count:,}")
    
    # Identify congestion-related events
    congestion_keywords = ['congestion', 'slow', 'jam', 'block', 'breakdown',
                           'accident', 'construction', 'crowd', 'rally', 'protest']
    congestion_mask = events_df[event_type_col].str.lower().str.contains(
        '|'.join(congestion_keywords), na=False
    )
    events_df['is_congestion_event'] = congestion_mask.astype(int)
    print(f"\n   Congestion-related events: {congestion_mask.sum():,}")

# Also check sub_event_type or description columns
for col in ['sub_event_type', 'description', 'remarks']:
    if col in events_df.columns:
        print(f"\n   Sample {col} values:")
        for v in events_df[col].dropna().unique()[:5]:
            print(f"     - {v}")

# =============================================================================
# Spatial Cross-Correlation
# =============================================================================
print(f"\n🔗 Computing spatial cross-correlation...")
print(f"   Threshold: {SPATIAL_THRESHOLD} degrees (~{SPATIAL_THRESHOLD * 111000:.0f}m)")

event_correlations = []

for idx, hotspot in hotspots_df.iterrows():
    h_lat = hotspot['centroid_lat']
    h_lng = hotspot['centroid_lng']
    
    # Find nearby events
    lat_diff = np.abs(events_df['latitude'] - h_lat)
    lng_diff = np.abs(events_df['longitude'] - h_lng)
    nearby_mask = (lat_diff < SPATIAL_THRESHOLD) & (lng_diff < SPATIAL_THRESHOLD)
    nearby_events = events_df[nearby_mask]
    
    n_events = len(nearby_events)
    n_congestion_events = nearby_events['is_congestion_event'].sum() if 'is_congestion_event' in nearby_events.columns else 0
    
    # Event type breakdown
    if event_type_col and len(nearby_events) > 0:
        event_types = nearby_events[event_type_col].value_counts().to_dict()
    else:
        event_types = {}
    
    event_correlations.append({
        'cluster_id': hotspot['cluster_id'],
        'nearby_events': n_events,
        'congestion_events': n_congestion_events,
        'event_types': json.dumps(event_types),
    })

corr_df = pd.DataFrame(event_correlations)

# Merge with hotspots
hotspots_df = hotspots_df.merge(corr_df, on='cluster_id', how='left')
hotspots_df['nearby_events'] = hotspots_df['nearby_events'].fillna(0)
hotspots_df['congestion_events'] = hotspots_df['congestion_events'].fillna(0)

# =============================================================================
# Recalculate Final Priority Score with Event Correlation
# =============================================================================
print(f"\n📐 Recalculating final priority scores with event correlation...")

from sklearn.preprocessing import MinMaxScaler
scaler = MinMaxScaler()

if len(hotspots_df) > 1:
    hotspots_df['norm_violation_density'] = scaler.fit_transform(
        hotspots_df[['violation_count']]
    )
    
    cdi = hotspots_df['congestion_delay_index'].fillna(1.0).clip(0.5, 5.0)
    hotspots_df['norm_congestion_delay'] = scaler.fit_transform(cdi.values.reshape(-1, 1))
    
    poi = hotspots_df['total_nearby_pois'].fillna(0)
    hotspots_df['norm_poi_proximity'] = scaler.fit_transform(poi.values.reshape(-1, 1))
    
    peak = hotspots_df['peak_hour_ratio'].fillna(0.5)
    hotspots_df['norm_peak_concentration'] = scaler.fit_transform(peak.values.reshape(-1, 1))
    
    events = hotspots_df['nearby_events'].fillna(0)
    if events.max() > 0:
        hotspots_df['norm_event_correlation'] = scaler.fit_transform(events.values.reshape(-1, 1))
    else:
        hotspots_df['norm_event_correlation'] = 0
    
    # FINAL SCORE with all 5 components
    hotspots_df['final_priority_score'] = (
        0.30 * hotspots_df['norm_violation_density'] +
        0.25 * hotspots_df['norm_congestion_delay'] +
        0.20 * hotspots_df['norm_poi_proximity'] +
        0.15 * hotspots_df['norm_peak_concentration'] +
        0.10 * hotspots_df['norm_event_correlation']
    )

# Re-rank
hotspots_df = hotspots_df.sort_values('final_priority_score', ascending=False).reset_index(drop=True)
hotspots_df['final_rank'] = hotspots_df.index + 1

# =============================================================================
# Generate Summary Statistics
# =============================================================================
summary = {
    'total_hotspots': len(hotspots_df),
    'critical_zones': len(hotspots_df[hotspots_df['final_priority_score'] > 0.7]),
    'high_zones': len(hotspots_df[(hotspots_df['final_priority_score'] > 0.4) & 
                                   (hotspots_df['final_priority_score'] <= 0.7)]),
    'medium_zones': len(hotspots_df[(hotspots_df['final_priority_score'] > 0.2) & 
                                     (hotspots_df['final_priority_score'] <= 0.4)]),
    'low_zones': len(hotspots_df[hotspots_df['final_priority_score'] <= 0.2]),
    'total_events_correlated': int(hotspots_df['nearby_events'].sum()),
    'avg_congestion_delay_index': round(float(hotspots_df['congestion_delay_index'].mean()), 3),
    'max_congestion_delay_index': round(float(hotspots_df['congestion_delay_index'].max()), 3),
    'avg_pois_per_hotspot': round(float(hotspots_df['total_nearby_pois'].mean()), 1),
    'score_weights': {
        'violation_density': 0.30,
        'congestion_delay': 0.25,
        'poi_proximity': 0.20,
        'peak_concentration': 0.15,
        'event_correlation': 0.10,
    }
}

# =============================================================================
# Save Final Outputs
# =============================================================================
# Drop columns that can't be serialized cleanly
save_cols = [c for c in hotspots_df.columns if c not in ['event_types']]
hotspots_df[save_cols].to_csv(os.path.join(OUTPUT_DIR, 'final_ranked_hotspots.csv'), index=False)

# JSON for dashboard
records = hotspots_df[save_cols].to_dict(orient='records')
# Clean up any NaN values for JSON
for r in records:
    for k, v in r.items():
        if isinstance(v, float) and np.isnan(v):
            r[k] = None
with open(os.path.join(OUTPUT_DIR, 'final_ranked_hotspots.json'), 'w') as f:
    json.dump(records, f, indent=2, default=str)

with open(os.path.join(OUTPUT_DIR, 'analysis_summary.json'), 'w') as f:
    json.dump(summary, f, indent=2)

# Save event data summary for dashboard
event_summary = {
    'total_events': len(events_df),
    'event_locations': events_df[['latitude', 'longitude']].to_dict(orient='records')[:200],
}
if event_type_col:
    event_summary['type_distribution'] = events_df[event_type_col].value_counts().to_dict()
with open(os.path.join(OUTPUT_DIR, 'event_summary.json'), 'w') as f:
    json.dump(event_summary, f, indent=2, default=str)

# =============================================================================
# Print Final Results
# =============================================================================
print(f"\n{'=' * 75}")
print("FINAL ENFORCEMENT PRIORITY RANKINGS")
print(f"{'=' * 75}")
print(f"{'Rank':<5}{'Violations':<11}{'CDI':<6}{'Events':<7}{'POIs':<5}{'Score':<7}{'Location'}")
print("-" * 75)

for _, row in hotspots_df.head(20).iterrows():
    loc = str(row.get('top_location', ''))[:25]
    print(f"{row['final_rank']:<5}{row['violation_count']:<11}"
          f"{row.get('congestion_delay_index', 0):<6.2f}"
          f"{int(row.get('nearby_events', 0)):<7}"
          f"{int(row.get('total_nearby_pois', 0)):<5}"
          f"{row['final_priority_score']:<7.3f}{loc}")

print(f"\n📊 Summary:")
print(f"   Critical zones (>0.7): {summary['critical_zones']}")
print(f"   High zones (0.4-0.7): {summary['high_zones']}")
print(f"   Medium zones (0.2-0.4): {summary['medium_zones']}")
print(f"   Low zones (<0.2): {summary['low_zones']}")
print(f"   Avg CDI: {summary['avg_congestion_delay_index']}")
print(f"   Events correlated: {summary['total_events_correlated']}")

print(f"\n✅ All stages complete!")
print(f"   Final outputs in: {OUTPUT_DIR}")
print(f"   Next: Open dashboard/index.html to visualize results")
