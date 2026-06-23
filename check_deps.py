#!/usr/bin/env python3
pkgs = ['folium', 'requests', 'seaborn', 'plotly', 'geopandas', 'shapely']
for p in pkgs:
    try:
        m = __import__(p)
        print(f"{p} {getattr(m, '__version__', 'OK')}")
    except ImportError:
        print(f"{p} MISSING")
