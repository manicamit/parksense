#!/bin/bash
source ~/Desktop/AI/.venv/bin/activate
pip install folium geopandas shapely -q 2>&1 | tail -5
echo "---DONE---"
python3 -c "import folium, geopandas, shapely; print('ALL OK')"
