# ParkSense AI — Parking Intelligence & Enforcement Prioritization Engine

**Gridlock 2.0 Hackathon | Problem Statement 1**
*Theme: Poor Visibility on Parking-Induced Congestion*

## Project Overview

ParkSense AI is an intelligence engine that identifies illegal parking hotspots and **quantifies their impact on traffic flow** using a combination of Bengaluru Traffic Police violation data, ASTraM event data, and MapMyIndia (Mappls) APIs.

It shifts enforcement from being patrol-based and reactive to **AI-driven and targeted**, providing the Traffic Police with a ranked list of "Critical Enforcement Zones" based on actual congestion impact.

### How We Solve the "Quantification" Gap
The core challenge of PS1 is quantifying the *impact* of parking on traffic flow, but the provided datasets lack traffic speed data. 

We solve this by integrating the **Mappls Distance Matrix API** to compute a **Congestion Delay Index (CDI)**. We measure the travel time through a hotspot zone during peak vs. off-peak hours to determine the exact delay caused by the parking bottleneck.

## Priority Scoring Engine

Our `Enforcement Priority Score` (0 to 1) is a weighted combination of 5 factors:
1. **Violation Density (30%)**: Spatial clustering (DBSCAN) of 298k+ violations.
2. **Congestion Delay Index (25%)**: `Peak ETA / Off-Peak ETA` via Mappls Distance Matrix.
3. **POI Proximity (20%)**: Count of nearby Metro stations, hospitals, and schools via Mappls Nearby API (measures "spillover" parking risk).
4. **Peak Concentration (15%)**: Ratio of violations occurring during rush hours.
5. **Event Correlation (10%)**: Proximity to known congestion/breakdown events from ASTraM data.

## Project Structure

```text
parksense/
├── analysis/
│   ├── stage1_core_analysis.py       # DBSCAN spatial clustering
│   ├── stage2_mappls_enrichment.py   # Mappls API integration (CDI, POIs)
│   └── stage3_event_correlation.py   # ASTraM event cross-correlation
├── dashboard/
│   ├── index.html                    # Interactive UI
│   ├── style.css                     # Premium dark-mode glassmorphism styling
│   ├── script.js                     # Leaflet + Heatmap logic
│   └── output/                       # Generated JSON/CSV reports
└── README.md                         # This file
```

## Instructions to Run (Reproducibility)

### Prerequisites
- Python 3.10+
- A modern web browser

### 1. Setup Environment
```bash
# Clone/unzip the repository
cd parksense

# Install dependencies
pip install pandas numpy scikit-learn requests folium geopandas shapely
```

### 2. Configure Mappls API
To get actual real-time congestion data, set your Mappls API credentials. The engine supports both a static API key or OAuth2 client credentials. (If not set, Stage 2 will run in "offline" mode using synthetic fallback data for demonstration purposes).

```bash
# Option A: If you have a single static API key
export MAPPLS_API_KEY="your_static_api_key"

# Option B: If you have OAuth2 credentials
export MAPPLS_CLIENT_ID="your_client_id"
export MAPPLS_CLIENT_SECRET="your_client_secret"
```

### 3. Run the Analysis Pipeline
Ensure the two provided datasets are in the parent directory (`../`), then run the pipeline sequentially:

```bash
# Stage 1: Process 298k violations into DBSCAN clusters
python analysis/stage1_core_analysis.py

# Stage 2: Enrich clusters with Mappls API data (CDI, POIs)
python analysis/stage2_mappls_enrichment.py

# Stage 3: Cross-correlate with ASTraM events and compute final scores
python analysis/stage3_event_correlation.py
```

### 4. Launch the Dashboard
Open the `dashboard/index.html` file in any modern web browser to interact with the map and priority rankings.

```bash
# Optional: serve locally
cd dashboard
python -m http.server 8000
# Open http://localhost:8000
```

## Built With
* Python (Pandas, Scikit-learn) for Data Engineering
* Mappls API (Distance Matrix, Reverse Geocoding, Nearby Places)
* Leaflet.js & HTML/CSS for the Interactive Web Dashboard
