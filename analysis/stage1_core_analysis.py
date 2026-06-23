"""
ParkSense AI — Parking Intelligence & Enforcement Prioritization Engine
Gridlock 2.0 Hackathon | PS1: Poor Visibility on Parking-Induced Congestion

Stage 1: Data Preprocessing + DBSCAN Clustering + Temporal Analysis
"""

import pandas as pd
import numpy as np
from sklearn.cluster import DBSCAN
from sklearn.preprocessing import MinMaxScaler
from collections import Counter
import json
import os
import warnings
warnings.filterwarnings('ignore')

# =============================================================================
# CONFIG
# =============================================================================
BASE_DIR = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
VIOLATION_CSV = os.path.join(BASE_DIR, 'jan to may police violation_anonymized791b166.csv')
EVENT_CSV = os.path.join(BASE_DIR, 'Astram event data_anonymized - Astram event data_anonymizedb40ac87.csv')
OUTPUT_DIR = os.path.join(BASE_DIR, 'parksense', 'dashboard', 'output')
os.makedirs(OUTPUT_DIR, exist_ok=True)

# DBSCAN params (haversine: eps in radians, ~50m = 0.0005 degrees ≈ 8.7e-6 radians)
DBSCAN_EPS_DEGREES = 0.0005  # ~55 meters
DBSCAN_MIN_SAMPLES = 15
TOP_N_HOTSPOTS = 50

print("=" * 60)
print("PARKSENSE AI — Stage 1: Core Analysis Pipeline")
print("=" * 60)

# =============================================================================
# STAGE 1A: Load & Preprocess Violation Data
# =============================================================================
print("\n[1/5] Loading violation data...")
df = pd.read_csv(VIOLATION_CSV, low_memory=False)
print(f"  Raw records: {len(df):,}")
print(f"  Columns: {list(df.columns)}")

# Parse datetime
if 'created_datetime' in df.columns:
    df['created_datetime'] = pd.to_datetime(df['created_datetime'], errors='coerce')
    df['hour'] = df['created_datetime'].dt.hour
    df['day_of_week'] = df['created_datetime'].dt.dayofweek  # 0=Mon, 6=Sun
    df['month'] = df['created_datetime'].dt.month
    df['date'] = df['created_datetime'].dt.date
    df['is_weekend'] = df['day_of_week'].isin([5, 6]).astype(int)
    # Peak hours: 8-10 AM, 5-8 PM
    df['is_peak_hour'] = df['hour'].isin([8, 9, 10, 17, 18, 19, 20]).astype(int)

# Drop rows without coordinates
before = len(df)
df = df.dropna(subset=['latitude', 'longitude'])
print(f"  After dropping null coords: {len(df):,} (removed {before - len(df):,})")

# Filter for Bengaluru bounding box (rough)
df = df[(df['latitude'] > 12.7) & (df['latitude'] < 13.2) &
        (df['longitude'] > 77.4) & (df['longitude'] < 77.8)]
print(f"  After Bengaluru bbox filter: {len(df):,}")

# =============================================================================
# STAGE 1B: Violation Type Analysis
# =============================================================================
print("\n[2/5] Analyzing violation types...")
if 'violation_type' in df.columns:
    vtype_counts = df['violation_type'].value_counts()
    print(f"  Unique violation types: {len(vtype_counts)}")
    print("  Top 10 violation types:")
    for vt, count in vtype_counts.head(10).items():
        print(f"    {vt}: {count:,}")
    
    # Identify parking-related violations
    parking_keywords = ['parking', 'park', 'no parking', 'standing', 'halt',
                         'obstruct', 'double', 'wrong side', 'footpath']
    parking_mask = df['violation_type'].str.lower().str.contains(
        '|'.join(parking_keywords), na=False
    )
    parking_count = parking_mask.sum()
    print(f"\n  Parking-related violations: {parking_count:,} ({parking_count/len(df)*100:.1f}%)")
    
    # If parking violations are a significant subset, flag them
    df['is_parking_violation'] = parking_mask.astype(int)
else:
    df['is_parking_violation'] = 1  # Assume all are relevant

# =============================================================================
# STAGE 1C: Vehicle Type Analysis
# =============================================================================
print("\n[3/5] Analyzing vehicle types...")
if 'vehicle_type' in df.columns:
    veh_counts = df['vehicle_type'].value_counts()
    print(f"  Unique vehicle types: {len(veh_counts)}")
    for vt, count in veh_counts.head(10).items():
        print(f"    {vt}: {count:,}")

# =============================================================================
# STAGE 1D: DBSCAN Spatial Clustering
# =============================================================================
print("\n[4/5] Running DBSCAN spatial clustering...")
print(f"  Parameters: eps={DBSCAN_EPS_DEGREES} (~55m), min_samples={DBSCAN_MIN_SAMPLES}")

coords = df[['latitude', 'longitude']].values

# Use DBSCAN with haversine would need radians, but for small areas
# euclidean on degrees works well enough (~55m ≈ 0.0005 degrees at this latitude)
db = DBSCAN(eps=DBSCAN_EPS_DEGREES, min_samples=DBSCAN_MIN_SAMPLES, 
            algorithm='ball_tree', metric='euclidean')
df['cluster_id'] = db.fit_predict(coords)

n_clusters = len(set(df['cluster_id'])) - (1 if -1 in df['cluster_id'].values else 0)
n_noise = (df['cluster_id'] == -1).sum()
print(f"  Clusters found: {n_clusters:,}")
print(f"  Noise points: {n_noise:,} ({n_noise/len(df)*100:.1f}%)")

# =============================================================================
# STAGE 1E: Hotspot Analysis & Ranking
# =============================================================================
print("\n[5/5] Analyzing and ranking hotspots...")

# Only look at clustered points
clustered = df[df['cluster_id'] != -1].copy()

# Compute per-cluster statistics
hotspots = []
for cid in clustered['cluster_id'].unique():
    cluster_df = clustered[clustered['cluster_id'] == cid]
    
    centroid_lat = cluster_df['latitude'].mean()
    centroid_lng = cluster_df['longitude'].mean()
    
    # Core metrics
    violation_count = len(cluster_df)
    unique_dates = cluster_df['date'].nunique() if 'date' in cluster_df.columns else 1
    avg_daily = violation_count / max(unique_dates, 1)
    
    # Temporal concentration
    peak_ratio = cluster_df['is_peak_hour'].mean() if 'is_peak_hour' in cluster_df.columns else 0.5
    weekend_ratio = cluster_df['is_weekend'].mean() if 'is_weekend' in cluster_df.columns else 0.3
    
    # Hour distribution entropy (lower = more concentrated in specific hours)
    if 'hour' in cluster_df.columns:
        hour_dist = cluster_df['hour'].value_counts(normalize=True)
        hour_entropy = -(hour_dist * np.log2(hour_dist + 1e-10)).sum()
        peak_hour = cluster_df['hour'].mode().values[0] if len(cluster_df['hour'].mode()) > 0 else 0
    else:
        hour_entropy = 4.0
        peak_hour = 0
    
    # Spatial spread (smaller = more concentrated = more problematic)
    lat_std = cluster_df['latitude'].std()
    lng_std = cluster_df['longitude'].std()
    spatial_spread = np.sqrt(lat_std**2 + lng_std**2) * 111000  # rough meters
    
    # Vehicle diversity
    if 'vehicle_type' in cluster_df.columns:
        n_vehicle_types = cluster_df['vehicle_type'].nunique()
        top_vehicle = cluster_df['vehicle_type'].mode().values[0] if len(cluster_df['vehicle_type'].mode()) > 0 else 'Unknown'
        vehicle_breakdown = cluster_df['vehicle_type'].value_counts().head(6).to_dict()
    else:
        n_vehicle_types = 0
        top_vehicle = 'Unknown'
        vehicle_breakdown = {}
    
    # Per-cluster hourly breakdown (for dashboard charts)
    if 'hour' in cluster_df.columns:
        hourly_breakdown = cluster_df['hour'].value_counts().sort_index().to_dict()
        # Convert keys to strings for JSON compatibility
        hourly_breakdown = {str(k): v for k, v in hourly_breakdown.items()}
    else:
        hourly_breakdown = {}
    
    # Parking violation ratio in cluster
    parking_ratio = cluster_df['is_parking_violation'].mean()
    
    # Junction info
    if 'junction_name' in cluster_df.columns:
        junctions = cluster_df['junction_name'].dropna().unique()
        junction_name = junctions[0] if len(junctions) > 0 else 'Unknown'
    else:
        junction_name = 'Unknown'
    
    # Police station
    if 'police_station' in cluster_df.columns:
        police_stations = cluster_df['police_station'].dropna().unique()
        police_station = police_stations[0] if len(police_stations) > 0 else 'Unknown'
    else:
        police_station = 'Unknown'
    
    # Location text
    if 'location' in cluster_df.columns:
        locations = cluster_df['location'].dropna().value_counts()
        top_location = locations.index[0] if len(locations) > 0 else 'Unknown'
    else:
        top_location = 'Unknown'
    
    hotspots.append({
        'cluster_id': cid,
        'centroid_lat': centroid_lat,
        'centroid_lng': centroid_lng,
        'violation_count': violation_count,
        'unique_dates': unique_dates,
        'avg_daily_violations': round(avg_daily, 2),
        'peak_hour_ratio': round(peak_ratio, 3),
        'weekend_ratio': round(weekend_ratio, 3),
        'peak_hour': peak_hour,
        'hour_entropy': round(hour_entropy, 3),
        'spatial_spread_m': round(spatial_spread, 1),
        'n_vehicle_types': n_vehicle_types,
        'top_vehicle_type': top_vehicle,
        'vehicle_type_breakdown': vehicle_breakdown,
        'hourly_breakdown': hourly_breakdown,
        'parking_violation_ratio': round(parking_ratio, 3),
        'junction_name': junction_name,
        'police_station': police_station,
        'top_location': top_location,
    })

hotspots_df = pd.DataFrame(hotspots)

# =============================================================================
# COMPUTE ENFORCEMENT PRIORITY SCORE (without Mappls enrichment — base score)
# =============================================================================
scaler = MinMaxScaler()

# Normalize key features
if len(hotspots_df) > 1:
    hotspots_df['norm_violation_density'] = scaler.fit_transform(
        hotspots_df[['violation_count']]
    )
    hotspots_df['norm_peak_concentration'] = scaler.fit_transform(
        hotspots_df[['peak_hour_ratio']]
    )
    # Inverse spatial spread — tighter clusters are more problematic
    hotspots_df['norm_spatial_tightness'] = 1 - scaler.fit_transform(
        hotspots_df[['spatial_spread_m']]
    )
    hotspots_df['norm_parking_ratio'] = scaler.fit_transform(
        hotspots_df[['parking_violation_ratio']]
    )
    
    # Base priority score (will be enhanced with Mappls data in Stage 2)
    hotspots_df['base_priority_score'] = (
        0.40 * hotspots_df['norm_violation_density'] +
        0.25 * hotspots_df['norm_peak_concentration'] +
        0.20 * hotspots_df['norm_spatial_tightness'] +
        0.15 * hotspots_df['norm_parking_ratio']
    )
else:
    hotspots_df['base_priority_score'] = 1.0

# Sort by priority
hotspots_df = hotspots_df.sort_values('base_priority_score', ascending=False).reset_index(drop=True)
hotspots_df['rank'] = hotspots_df.index + 1

# =============================================================================
# SAVE OUTPUTS
# =============================================================================
# Top N hotspots
top_hotspots = hotspots_df.head(TOP_N_HOTSPOTS)
top_hotspots.to_csv(os.path.join(OUTPUT_DIR, 'top_hotspots.csv'), index=False)
top_hotspots.to_json(os.path.join(OUTPUT_DIR, 'top_hotspots.json'), orient='records', indent=2)

# All hotspots
hotspots_df.to_csv(os.path.join(OUTPUT_DIR, 'all_hotspots.csv'), index=False)

# Temporal analysis summary
temporal_summary = {
    'hourly_distribution': df['hour'].value_counts().sort_index().to_dict() if 'hour' in df.columns else {},
    'day_of_week_distribution': df['day_of_week'].value_counts().sort_index().to_dict() if 'day_of_week' in df.columns else {},
    'monthly_distribution': df['month'].value_counts().sort_index().to_dict() if 'month' in df.columns else {},
    'total_violations': len(df),
    'total_clusters': n_clusters,
    'clustered_violations': len(clustered),
    'noise_violations': n_noise,
    'top_hotspots_count': len(top_hotspots),
}

with open(os.path.join(OUTPUT_DIR, 'temporal_summary.json'), 'w') as f:
    json.dump(temporal_summary, f, indent=2, default=str)

# Vehicle type summary
if 'vehicle_type' in df.columns:
    veh_summary = df['vehicle_type'].value_counts().to_dict()
    with open(os.path.join(OUTPUT_DIR, 'vehicle_summary.json'), 'w') as f:
        json.dump(veh_summary, f, indent=2)

# Violation type summary
if 'violation_type' in df.columns:
    viol_summary = df['violation_type'].value_counts().head(20).to_dict()
    with open(os.path.join(OUTPUT_DIR, 'violation_type_summary.json'), 'w') as f:
        json.dump(viol_summary, f, indent=2)

# Save clustered data for dashboard
# Save a sampled version for the dashboard (full data too large)
dashboard_sample = clustered.sample(min(50000, len(clustered)), random_state=42) if len(clustered) > 50000 else clustered
dashboard_cols = ['latitude', 'longitude', 'cluster_id', 'hour', 'day_of_week', 
                  'is_peak_hour', 'is_weekend', 'is_parking_violation']
available_cols = [c for c in dashboard_cols if c in dashboard_sample.columns]
if 'vehicle_type' in dashboard_sample.columns:
    available_cols.append('vehicle_type')
if 'violation_type' in dashboard_sample.columns:
    available_cols.append('violation_type')
if 'junction_name' in dashboard_sample.columns:
    available_cols.append('junction_name')

dashboard_sample[available_cols].to_csv(
    os.path.join(OUTPUT_DIR, 'dashboard_violations.csv'), index=False
)

# =============================================================================
# PRINT RESULTS
# =============================================================================
print(f"\n{'=' * 60}")
print("TOP 20 ENFORCEMENT PRIORITY ZONES")
print(f"{'=' * 60}")
print(f"{'Rank':<6}{'Violations':<12}{'Daily Avg':<10}{'Peak%':<8}{'Location':<35}{'Score':<8}")
print("-" * 79)

for _, row in top_hotspots.head(20).iterrows():
    loc = str(row['top_location'])[:33]
    print(f"{row['rank']:<6}{row['violation_count']:<12}{row['avg_daily_violations']:<10}"
          f"{row['peak_hour_ratio']*100:<8.1f}{loc:<35}{row['base_priority_score']:<8.3f}")

print(f"\n✅ Analysis complete!")
print(f"   Outputs saved to: {OUTPUT_DIR}")
print(f"   - top_hotspots.csv/json ({len(top_hotspots)} hotspots)")
print(f"   - all_hotspots.csv ({len(hotspots_df)} clusters)")
print(f"   - temporal_summary.json")
print(f"   - dashboard_violations.csv ({len(dashboard_sample):,} points)")
print(f"\n   Next: Run stage2_mappls_enrichment.py to add congestion metrics")
