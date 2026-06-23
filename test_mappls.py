import requests
import json

key = "gmhsovkaucyrsgasognbjhvigpfwqhrqvnww"

print("1. Testing Autosuggest API...")
url_auto = "https://search.mappls.com/search/places/autosuggest/json"
try:
    resp = requests.get(url_auto, params={
        'bridge': '',
        'query': 'mapmyindia',
        'location': '28.627133913995547,77.23553525204144',
        'access_token': key
    })
    print(f"Status Code: {resp.status_code}")
    print(f"Response: {resp.text[:300]}...")
except Exception as e:
    print(f"Error: {e}")

print("\n2. Testing Nearby Places API...")
url_nearby = "https://search.mappls.com/search/places/nearby/json"
try:
    resp = requests.get(url_nearby, params={
        'keywords': 'metro station',
        'refLocation': '12.9716,77.5946',
        'radius': 500,
        'access_token': key
    })
    print(f"Status Code: {resp.status_code}")
    print(f"Response: {resp.text[:300]}...")
except Exception as e:
    print(f"Error: {e}")

print("\n3. Testing Reverse Geocode API...")
url_rev = "https://search.mappls.com/search/address/rev-geocode"
try:
    resp = requests.get(url_rev, params={
        'lat': 12.9716,
        'lng': 77.5946,
        'access_token': key
    })
    print(f"Status Code: {resp.status_code}")
    print(f"Response: {resp.text[:300]}...")
except Exception as e:
    print(f"Error: {e}")

print("\n4. Testing Distance Matrix API...")
# Format: lon,lat;lon,lat;...
url_dm = f"https://route.mappls.com/route/dm/distance_matrix/driving/77.5946,12.9716;77.5966,12.9736"
try:
    resp = requests.get(url_dm, params={
        'access_token': key
    })
    print(f"Status Code: {resp.status_code}")
    print(f"Response: {resp.text[:300]}...")
except Exception as e:
    print(f"Error: {e}")
